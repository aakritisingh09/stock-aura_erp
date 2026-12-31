from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func

from app.db.session import get_db
from app.models.product import Product
from app.models.stock_movement import StockMovement
from app.core.dependencies import require_roles, get_user_organization_id


router = APIRouter(
    prefix="/inventory",
    tags=["Inventory"]
)


READ_ROLES = ("super_admin", "organization_admin", "sales_counter")
WRITE_ROLES = ("super_admin", "organization_admin")


class StockMovementInput(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    notes: str | None = None
    organization_id: int | None = None


class StockAdjustmentInput(BaseModel):
    product_id: int
    new_quantity: int = Field(ge=0)
    notes: str | None = None
    organization_id: int | None = None


def apply_organization_scope(query, organization_id):
    if organization_id is not None:
        query = query.filter(Product.organization_id == organization_id)
    return query


def record_movement(
    db,
    product,
    movement_type,
    quantity_change,
    notes=None
):
    previous_quantity = product.quantity
    new_quantity = previous_quantity + quantity_change

    if new_quantity < 0:
        raise HTTPException(
            status_code=400,
            detail="Insufficient stock. This operation would make stock negative."
        )

    product.quantity = new_quantity

    movement = StockMovement(
        organization_id=product.organization_id,
        product_id=product.id,
        movement_type=movement_type,
        quantity_change=quantity_change,
        previous_quantity=previous_quantity,
        new_quantity=new_quantity,
        reference_type="manual",
        reference_id=None,
        notes=notes
    )

    db.add(movement)
    db.commit()
    db.refresh(product)
    db.refresh(movement)

    return {
        "message": "Inventory updated successfully",
        "product_id": product.id,
        "product_name": product.name,
        "movement_type": movement.movement_type,
        "quantity_change": movement.quantity_change,
        "previous_quantity": movement.previous_quantity,
        "new_quantity": movement.new_quantity,
        "movement_id": movement.id
    }


def get_product_for_update(db, product_id, organization_id):
    query = db.query(Product).filter(
        Product.id == product_id,
        Product.is_active == True
    )

    if organization_id is not None:
        query = query.filter(Product.organization_id == organization_id)

    product = query.with_for_update().first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found in the selected organization"
        )

    return product


@router.get("/summary")
def inventory_summary(
    organization_id: int | None = Query(default=None),
    db=Depends(get_db),
    user=Depends(require_roles(*READ_ROLES))
):
    scoped_id = get_user_organization_id(user, organization_id)

    query = db.query(Product).filter(Product.is_active == True)

    if scoped_id is not None:
        query = query.filter(Product.organization_id == scoped_id)

    products = query.all()

    total_products = len(products)
    total_units = sum(p.quantity or 0 for p in products)

    low_stock = [
        p for p in products
        if (p.quantity or 0) > 0
        and (p.quantity or 0) <= (p.reorder_level or 0)
    ]

    out_of_stock = [
        p for p in products
        if (p.quantity or 0) <= 0
    ]

    stock_cost_value = sum(
        Decimal(str(p.cost_price or 0)) * Decimal(str(p.quantity or 0))
        for p in products
    )

    stock_selling_value = sum(
        Decimal(str(p.selling_price or 0)) * Decimal(str(p.quantity or 0))
        for p in products
    )

    return {
        "organization_id": scoped_id,
        "total_products": total_products,
        "total_units": total_units,
        "low_stock_count": len(low_stock),
        "out_of_stock_count": len(out_of_stock),
        "stock_cost_value": float(stock_cost_value),
        "stock_selling_value": float(stock_selling_value),
        "low_stock_products": [
            {
                "id": p.id,
                "name": p.name,
                "sku": p.sku,
                "quantity": p.quantity,
                "reorder_level": p.reorder_level,
                "emoji": p.emoji
            }
            for p in low_stock
        ],
        "out_of_stock_products": [
            {
                "id": p.id,
                "name": p.name,
                "sku": p.sku,
                "quantity": p.quantity,
                "reorder_level": p.reorder_level,
                "emoji": p.emoji
            }
            for p in out_of_stock
        ]
    }


@router.get("/movements")
def inventory_movements(
    organization_id: int | None = Query(default=None),
    product_id: int | None = Query(default=None),
    movement_type: str | None = Query(default=None),
    search: str | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db=Depends(get_db),
    user=Depends(require_roles(*READ_ROLES))
):
    scoped_id = get_user_organization_id(user, organization_id)

    query = db.query(StockMovement)

    if scoped_id is not None:
        query = query.filter(StockMovement.organization_id == scoped_id)

    if product_id is not None:
        query = query.filter(StockMovement.product_id == product_id)

    if movement_type:
        query = query.filter(StockMovement.movement_type == movement_type)

    if start_date:
        query = query.filter(StockMovement.created_at >= start_date)

    if end_date:
        query = query.filter(StockMovement.created_at <= end_date)

    if search:
        query = query.join(
            Product,
            StockMovement.product_id == Product.id
        ).filter(
            Product.name.ilike(f"%{search}%")
            | Product.sku.ilike(f"%{search}%")
        )

    total = query.count()

    movements = (
        query.order_by(StockMovement.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    result = []

    for movement in movements:
        product = db.query(Product).filter(
            Product.id == movement.product_id
        ).first()

        result.append({
            "id": movement.id,
            "organization_id": movement.organization_id,
            "product_id": movement.product_id,
            "product_name": product.name if product else "Unknown product",
            "product_sku": product.sku if product else None,
            "movement_type": movement.movement_type,
            "quantity_change": movement.quantity_change,
            "previous_quantity": movement.previous_quantity,
            "new_quantity": movement.new_quantity,
            "reference_type": movement.reference_type,
            "reference_id": movement.reference_id,
            "notes": movement.notes,
            "created_at": movement.created_at
        })

    return {
        "items": result,
        "total": total,
        "page": page,
        "limit": limit,
        "pages": (total + limit - 1) // limit
    }


@router.post("/stock-in")
def stock_in(
    payload: StockMovementInput,
    db=Depends(get_db),
    user=Depends(require_roles(*WRITE_ROLES))
):
    scoped_id = get_user_organization_id(user, payload.organization_id)

    try:
        product = get_product_for_update(
            db, payload.product_id, scoped_id
        )

        return record_movement(
            db=db,
            product=product,
            movement_type="stock_in",
            quantity_change=payload.quantity,
            notes=payload.notes
        )
    except Exception:
        db.rollback()
        raise


@router.post("/stock-out")
def stock_out(
    payload: StockMovementInput,
    db=Depends(get_db),
    user=Depends(require_roles(*WRITE_ROLES))
):
    scoped_id = get_user_organization_id(user, payload.organization_id)

    try:
        product = get_product_for_update(
            db, payload.product_id, scoped_id
        )

        return record_movement(
            db=db,
            product=product,
            movement_type="stock_out",
            quantity_change=-payload.quantity,
            notes=payload.notes
        )
    except Exception:
        db.rollback()
        raise


@router.post("/adjustments")
def adjust_stock(
    payload: StockAdjustmentInput,
    db=Depends(get_db),
    user=Depends(require_roles(*WRITE_ROLES))
):
    scoped_id = get_user_organization_id(user, payload.organization_id)

    try:
        product = get_product_for_update(
            db, payload.product_id, scoped_id
        )

        difference = payload.new_quantity - product.quantity

        if difference == 0:
            return {
                "message": "Stock is already at the requested quantity",
                "product_id": product.id,
                "new_quantity": product.quantity
            }

        return record_movement(
            db=db,
            product=product,
            movement_type="adjustment",
            quantity_change=difference,
            notes=payload.notes
        )
    except Exception:
        db.rollback()
        raise
