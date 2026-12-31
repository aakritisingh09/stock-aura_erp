from datetime import datetime
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.purchase import Purchase
from app.models.purchase_item import PurchaseItem
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.stock_movement import StockMovement
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/purchases", tags=["Purchases"])

READ = require_roles("super_admin", "organization_admin")
WRITE = require_roles("super_admin", "organization_admin")


def serialize_purchase(purchase, db):
    items = db.query(PurchaseItem).filter(
        PurchaseItem.purchase_id == purchase.id
    ).all()

    return {
        "id": purchase.id,
        "organization_id": purchase.organization_id,
        "supplier_id": purchase.supplier_id,
        "reference_number": purchase.reference_number,
        "status": purchase.status,
        "subtotal": float(purchase.subtotal or 0),
        "tax_amount": float(purchase.tax_amount or 0),
        "total_amount": float(purchase.total_amount or 0),
        "notes": purchase.notes,
        "created_at": purchase.created_at,
        "received_at": purchase.received_at,
        "items": [
            {
                "id": item.id,
                "product_id": item.product_id,
                "quantity": item.quantity,
                "unit_cost": float(item.unit_cost or 0),
                "tax_rate": float(item.tax_rate or 0),
                "line_total": float(item.line_total or 0),
            }
            for item in items
        ],
    }


@router.get("/")
def list_purchases(
    organization_id: int | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    user=Depends(READ),
):
    org_id = get_user_organization_id(user, organization_id)
    query = db.query(Purchase)

    if org_id is not None:
        query = query.filter(Purchase.organization_id == org_id)
    if search:
        query = query.filter(Purchase.reference_number.ilike(f"%{search}%"))

    total = query.count()
    rows = query.order_by(Purchase.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    return {
        "items": [serialize_purchase(row, db) for row in rows],
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit,
    }


@router.get("/{purchase_id}")
def get_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    user=Depends(READ),
):
    org_id = get_user_organization_id(user)
    query = db.query(Purchase).filter(Purchase.id == purchase_id)
    if org_id is not None:
        query = query.filter(Purchase.organization_id == org_id)

    purchase = query.first()
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    return serialize_purchase(purchase, db)


@router.post("/", status_code=201)
def create_purchase(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    user=Depends(WRITE),
):
    org_id = get_user_organization_id(user, payload.get("organization_id"))
    if org_id is None:
        raise HTTPException(400, "Select an organization before creating a purchase")

    lines = payload.get("items") or []
    if not lines:
        raise HTTPException(400, "A purchase must contain at least one product")

    supplier_id = payload.get("supplier_id")
    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id,
        Supplier.organization_id == org_id,
        Supplier.is_active == True
    ).first()
    if not supplier:
        raise HTTPException(404, "Supplier not found or inactive in this organization")

    prepared = []
    subtotal = Decimal("0")
    tax_total = Decimal("0")

    try:
        for line in lines:
            product_id = int(line.get("product_id"))
            quantity = int(line.get("quantity", 0))
            if quantity <= 0:
                raise HTTPException(400, "Product quantity must be greater than zero")

            product = db.query(Product).filter(
                Product.id == product_id,
                Product.organization_id == org_id,
                Product.is_active == True
            ).first()
            if not product:
                raise HTTPException(404, f"Product {product_id} not found or inactive")

            unit_cost = Decimal(str(line.get("unit_cost", product.cost_price)))
            tax_rate = Decimal(str(line.get("tax_rate", product.tax_rate or 0)))
            if unit_cost < 0 or tax_rate < 0:
                raise HTTPException(400, "Cost and tax rate cannot be negative")

            base = unit_cost * quantity
            tax = base * tax_rate / Decimal("100")
            subtotal += base
            tax_total += tax
            prepared.append((product, quantity, unit_cost, tax_rate, base + tax))

        purchase = Purchase(
            organization_id=org_id,
            supplier_id=supplier_id,
            reference_number=payload.get("reference_number") or f"PO-{org_id}-{datetime.utcnow():%Y%m%d%H%M%S}",
            status="draft",
            subtotal=subtotal,
            tax_amount=tax_total,
            total_amount=subtotal + tax_total,
            notes=payload.get("notes"),
        )
        db.add(purchase)
        db.flush()

        for product, quantity, unit_cost, tax_rate, line_total in prepared:
            db.add(PurchaseItem(
                purchase_id=purchase.id,
                product_id=product.id,
                quantity=quantity,
                unit_cost=unit_cost,
                tax_rate=tax_rate,
                line_total=line_total,
            ))

        db.commit()
        db.refresh(purchase)
        return serialize_purchase(purchase, db)

    except HTTPException:
        db.rollback()
        raise
    except (InvalidOperation, ValueError, TypeError) as exc:
        db.rollback()
        raise HTTPException(400, f"Invalid purchase data: {exc}")
    except Exception:
        db.rollback()
        raise


@router.post("/{purchase_id}/receive")
def receive_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    user=Depends(WRITE),
):
    org_id = get_user_organization_id(user)

    query = db.query(Purchase).filter(Purchase.id == purchase_id)
    if org_id is not None:
        query = query.filter(Purchase.organization_id == org_id)

    purchase = query.with_for_update().first()
    if not purchase:
        raise HTTPException(404, "Purchase not found")

    if purchase.status == "received":
        raise HTTPException(409, "This purchase has already been received")
    if purchase.status != "draft":
        raise HTTPException(400, f"Cannot receive purchase with status: {purchase.status}")

    items = db.query(PurchaseItem).filter(
        PurchaseItem.purchase_id == purchase.id
    ).all()
    if not items:
        raise HTTPException(400, "This purchase has no items")

    try:
        for item in items:
            product_query = db.query(Product).filter(
                Product.id == item.product_id,
                Product.organization_id == purchase.organization_id
            ).with_for_update()

            product = product_query.first()
            if not product:
                raise HTTPException(404, f"Product {item.product_id} no longer exists")

            previous = int(product.quantity or 0)
            received_quantity = int(item.quantity)
            product.quantity = previous + received_quantity

            db.add(StockMovement(
                organization_id=purchase.organization_id,
                product_id=product.id,
                movement_type="purchase",
                quantity_change=received_quantity,
                previous_quantity=previous,
                new_quantity=previous + received_quantity,
                reference_type="purchase",
                reference_id=purchase.id,
                notes=f"Stock received for purchase {purchase.reference_number}",
            ))

        purchase.status = "received"
        purchase.received_at = datetime.utcnow()

        db.commit()
        db.refresh(purchase)
        return serialize_purchase(purchase, db)

    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
