from datetime import datetime
from decimal import Decimal, InvalidOperation
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.session import get_db
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.product import Product
from app.models.customer import Customer
from app.models.user import User
from app.models.stock_movement import StockMovement
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/sales", tags=["Sales"])

READ = require_roles("super_admin", "organization_admin", "sales_counter")
WRITE = require_roles("super_admin", "organization_admin", "sales_counter")


def serialize_sale(sale, db):
    items = db.query(SaleItem).filter(SaleItem.sale_id == sale.id).all()
    return {
        "id": sale.id,
        "organization_id": sale.organization_id,
        "customer_id": sale.customer_id,
        "created_by_user_id": sale.created_by_user_id,
        "invoice_number": sale.invoice_number,
        "status": sale.status,
        "payment_status": sale.payment_status,
        "payment_method": sale.payment_method,
        "subtotal": float(sale.subtotal or 0),
        "tax_amount": float(sale.tax_amount or 0),
        "discount_amount": float(sale.discount_amount or 0),
        "total_amount": float(sale.total_amount or 0),
        "notes": sale.notes,
        "created_at": sale.created_at,
        "items": [
            {
                "id": item.id,
                "product_id": item.product_id,
                "quantity": item.quantity,
                "unit_price": float(item.unit_price or 0),
                "tax_rate": float(item.tax_rate or 0),
                "line_total": float(item.line_total or 0),
            }
            for item in items
        ],
    }


@router.get("/")
def list_sales(
    organization_id: int | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    user=Depends(READ),
):
    org_id = get_user_organization_id(user, organization_id)
    query = db.query(Sale)

    if org_id is not None:
        query = query.filter(Sale.organization_id == org_id)

    if search:
        query = query.filter(Sale.invoice_number.ilike(f"%{search}%"))

    total = query.count()
    rows = query.order_by(Sale.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    return {
        "items": [serialize_sale(row, db) for row in rows],
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit,
    }




@router.get("/counters/{counter_id}/activity")
def get_counter_activity(
    counter_id: int,
    start_date: str | None = None,
    end_date: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=100),
    db: Session = Depends(get_db),
    user=Depends(require_roles("organization_admin")),
):
    from datetime import date, datetime, time, timedelta, timezone
    from zoneinfo import ZoneInfo

    # A counter can only be inspected by the admin of the same organization.
    counter = db.query(User).filter(
        User.id == counter_id,
        User.organization_id == user.organization_id,
        User.role_name == "sales_counter",
    ).first()

    if not counter:
        raise HTTPException(404, "Sales Counter not found in your organization")

    try:
        local_tz = ZoneInfo("Asia/Kolkata")
        start_value = date.fromisoformat(start_date) if start_date else date.today()
        end_value = date.fromisoformat(end_date) if end_date else start_value

        if end_value < start_value:
            raise HTTPException(400, "End date cannot be earlier than start date")

        start_at = datetime.combine(start_value, time.min, tzinfo=local_tz).astimezone(timezone.utc)
        end_at = datetime.combine(end_value + timedelta(days=1), time.min, tzinfo=local_tz).astimezone(timezone.utc)
    except ValueError:
        raise HTTPException(400, "Dates must use YYYY-MM-DD format")

    query = db.query(Sale).filter(
        Sale.organization_id == user.organization_id,
        Sale.created_by_user_id == counter.id,
        Sale.status == "completed",
        Sale.created_at >= start_at,
        Sale.created_at < end_at,
    )

    total_bills = query.count()

    totals = db.query(
        func.coalesce(func.sum(Sale.total_amount), 0),
        func.count(func.distinct(Sale.customer_id)),
    ).filter(
        Sale.organization_id == user.organization_id,
        Sale.created_by_user_id == counter.id,
        Sale.status == "completed",
        Sale.created_at >= start_at,
        Sale.created_at < end_at,
    ).first()

    total_items = db.query(
        func.coalesce(func.sum(SaleItem.quantity), 0)
    ).join(Sale, Sale.id == SaleItem.sale_id).filter(
        Sale.organization_id == user.organization_id,
        Sale.created_by_user_id == counter.id,
        Sale.status == "completed",
        Sale.created_at >= start_at,
        Sale.created_at < end_at,
    ).scalar() or 0

    rows = query.order_by(Sale.created_at.desc()).offset(
        (page - 1) * limit
    ).limit(limit).all()

    invoices = []
    for sale in rows:
        customer = db.query(Customer).filter(Customer.id == sale.customer_id).first() if sale.customer_id else None
        sale_items = db.query(SaleItem).filter(SaleItem.sale_id == sale.id).all()

        item_details = []
        for item in sale_items:
            product = db.query(Product).filter(Product.id == item.product_id).first()
            item_details.append({
                "product_id": item.product_id,
                "product_name": getattr(product, "name", None) or "Product",
                "sku": getattr(product, "sku", None),
                "quantity": item.quantity,
                "unit_price": float(item.unit_price or 0),
                "tax_rate": float(item.tax_rate or 0),
                "line_total": float(item.line_total or 0),
            })

        invoices.append({
            "id": sale.id,
            "invoice_number": sale.invoice_number,
            "created_at": sale.created_at,
            "customer_name": getattr(customer, "name", None) if customer else "Walk-in customer",
            "customer_phone": getattr(customer, "phone", None) if customer else None,
            "subtotal": float(sale.subtotal or 0),
            "tax_amount": float(sale.tax_amount or 0),
            "discount_amount": float(sale.discount_amount or 0),
            "total_amount": float(sale.total_amount or 0),
            "payment_method": sale.payment_method,
            "payment_status": sale.payment_status,
            "items": item_details,
        })

    revenue = float(totals[0] or 0)
    customer_count = int(totals[1] or 0)

    return {
        "counter": {
            "id": counter.id,
            "full_name": counter.full_name,
            "email": counter.email,
            "phone": counter.phone,
        },
        "summary": {
            "total_bills": total_bills,
            "customers_purchased": customer_count,
            "total_items": int(total_items),
            "total_revenue": revenue,
            "average_bill_value": round(revenue / total_bills, 2) if total_bills else 0,
        },
        "invoices": invoices,
        "total": total_bills,
        "page": page,
        "limit": limit,
    }


@router.get("/{sale_id}")
def get_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    user=Depends(READ),
):
    org_id = get_user_organization_id(user)
    query = db.query(Sale).filter(Sale.id == sale_id)
    if org_id is not None:
        query = query.filter(Sale.organization_id == org_id)

    sale = query.first()
    if not sale:
        raise HTTPException(404, "Sale not found")
    return serialize_sale(sale, db)


@router.post("/", status_code=201)
def create_sale(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    user=Depends(WRITE),
):
    org_id = get_user_organization_id(user, payload.get("organization_id"))
    if org_id is None:
        raise HTTPException(400, "Select an organization before creating a sale")

    lines = payload.get("items") or []
    if not lines:
        raise HTTPException(400, "A sale must contain at least one product")

    customer_id = payload.get("customer_id")
    if customer_id:
        customer = db.query(Customer).filter(
            Customer.id == customer_id,
            Customer.organization_id == org_id
        ).first()
        if not customer:
            raise HTTPException(404, "Customer not found in this organization")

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
            ).with_for_update().first()

            if not product:
                raise HTTPException(404, f"Product {product_id} not found or inactive")

            if int(product.quantity or 0) < quantity:
                raise HTTPException(
                    400,
                    f"Insufficient stock for {product.name}. Available: {product.quantity}"
                )

            unit_price = Decimal(str(line.get("unit_price", product.selling_price)))
            tax_rate = Decimal(str(line.get("tax_rate", product.tax_rate or 0)))
            if unit_price < 0 or tax_rate < 0:
                raise HTTPException(400, "Price and tax rate cannot be negative")

            base = unit_price * quantity
            tax = base * tax_rate / Decimal("100")
            subtotal += base
            tax_total += tax
            prepared.append((product, quantity, unit_price, tax_rate, base + tax))

        discount = Decimal(str(payload.get("discount_amount", 0)))
        if discount < 0 or discount > subtotal + tax_total:
            raise HTTPException(400, "Invalid discount amount")

        total = subtotal + tax_total - discount
        payment_status = payload.get("payment_status", "paid")
        if payment_status not in ("paid", "unpaid", "partial"):
            raise HTTPException(400, "Invalid payment status")

        sale = Sale(
            organization_id=org_id,
            customer_id=customer_id,
            created_by_user_id=user.id,
            invoice_number=f"INV-{org_id}-{datetime.utcnow():%Y%m%d}-{uuid4().hex[:8].upper()}",
            status="completed",
            payment_status=payment_status,
            payment_method=payload.get("payment_method"),
            subtotal=subtotal,
            tax_amount=tax_total,
            discount_amount=discount,
            total_amount=total,
            notes=payload.get("notes"),
        )
        db.add(sale)
        db.flush()

        for product, quantity, unit_price, tax_rate, line_total in prepared:
            previous = int(product.quantity or 0)
            product.quantity = previous - quantity

            db.add(SaleItem(
                sale_id=sale.id,
                product_id=product.id,
                quantity=quantity,
                unit_price=unit_price,
                tax_rate=tax_rate,
                line_total=line_total,
            ))
            db.add(StockMovement(
                organization_id=org_id,
                product_id=product.id,
                movement_type="sale",
                quantity_change=-quantity,
                previous_quantity=previous,
                new_quantity=previous - quantity,
                reference_type="sale",
                reference_id=sale.id,
                notes=f"Stock deducted for invoice {sale.invoice_number}",
            ))

        db.commit()
        db.refresh(sale)
        return serialize_sale(sale, db)

    except HTTPException:
        db.rollback()
        raise
    except (InvalidOperation, ValueError, TypeError) as exc:
        db.rollback()
        raise HTTPException(400, f"Invalid sale data: {exc}")
    except Exception:
        db.rollback()
        raise
