from datetime import datetime, timedelta, timezone
from collections import defaultdict

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.session import get_db
from app.models.user import User
from app.models.customer import Customer
from app.models.organization import Organization
from app.models.category import Category
from app.models.product import Product
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.purchase import Purchase
from app.models.purchase_item import PurchaseItem
from app.routers.auth import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def money(value):
    return round(float(value or 0), 2)


@router.get("/overview")
def dashboard_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    is_super_admin = current_user.role_name == "super_admin"
    organization_id = current_user.organization_id

    if not is_super_admin and not organization_id:
        from fastapi import HTTPException
        raise HTTPException(status_code=403, detail="Organization assignment is missing")

    # Every query is scoped to the current user's organization,
    # except Super Admin, who can view all organizations.
    def scoped(query, model):
        if not is_super_admin:
            query = query.filter(model.organization_id == organization_id)
        return query

    now = datetime.now(timezone.utc)
    six_months_ago = now - timedelta(days=183)

    organizations_query = db.query(Organization)
    if not is_super_admin:
        organizations_query = organizations_query.filter(
            Organization.id == organization_id
        )

    organizations = organizations_query.all()

    # Shop status and active organization administrators.
    total_shops = len(organizations)
    open_shops = sum(1 for org in organizations if org.is_active)
    closed_shops = total_shops - open_shops

    admin_query = db.query(User).filter(
        User.role_name == "organization_admin",
        User.is_active == True,
    )
    if not is_super_admin:
        admin_query = admin_query.filter(
            User.organization_id == organization_id
        )
    active_admins = admin_query.count()

    # Daily customer activity: distinct customers with completed sales.
    today = now.date()
    seven_days_ago = today - timedelta(days=6)
    trend_start = datetime.combine(
        seven_days_ago, datetime.min.time(), tzinfo=timezone.utc
    )
    today_start = datetime.combine(
        today, datetime.min.time(), tzinfo=timezone.utc
    )
    tomorrow_start = today_start + timedelta(days=1)

    customer_sales_query = db.query(Sale).filter(
        Sale.status == "completed",
        Sale.customer_id.isnot(None),
        Sale.created_at >= trend_start,
        Sale.created_at < tomorrow_start,
    )
    customer_sales_query = scoped(customer_sales_query, Sale)
    customer_sales = customer_sales_query.all()

    daily_customer_counts = {
        (seven_days_ago + timedelta(days=i)).isoformat(): set()
        for i in range(7)
    }

    for sale in customer_sales:
        if sale.created_at and sale.customer_id:
            sale_day = sale.created_at.date().isoformat()
            if sale_day in daily_customer_counts:
                daily_customer_counts[sale_day].add(sale.customer_id)

    daily_customers = [
        {
            "date": day,
            "day": datetime.fromisoformat(day).strftime("%a"),
            "customers": len(customer_ids),
        }
        for day, customer_ids in daily_customer_counts.items()
    ]

    customers_today = next(
        (item["customers"] for item in daily_customers if item["date"] == today.isoformat()),
        0,
    )

    new_customers_query = db.query(Customer).filter(
        Customer.created_at >= today_start,
        Customer.created_at < tomorrow_start,
    )
    if not is_super_admin:
        new_customers_query = new_customers_query.filter(
            Customer.organization_id == organization_id
        )
    new_customers_today = new_customers_query.count()


    categories_query = db.query(Category)
    products_query = db.query(Product)

    if not is_super_admin:
        categories_query = categories_query.filter(
            Category.organization_id == organization_id
        )
        products_query = products_query.filter(
            Product.organization_id == organization_id
        )

    categories = categories_query.all()
    products = products_query.all()

    active_products = [p for p in products if p.is_active]
    low_stock = [
        p for p in active_products
        if int(p.quantity or 0) > 0
        and int(p.quantity or 0) <= int(p.reorder_level or 0)
    ]
    out_of_stock = [
        p for p in active_products if int(p.quantity or 0) <= 0
    ]

    total_stock_units = sum(max(0, int(p.quantity or 0)) for p in products)
    inventory_cost_value = sum(
        money(p.cost_price) * max(0, int(p.quantity or 0))
        for p in products
    )
    inventory_selling_value = sum(
        money(p.selling_price) * max(0, int(p.quantity or 0))
        for p in products
    )

    # Completed sales only.
    sales_query = db.query(Sale).filter(
        Sale.status == "completed",
        Sale.created_at >= six_months_ago,
    )
    sales_query = scoped(sales_query, Sale)
    sales = sales_query.all()

    # Received purchases only.
    purchases_query = db.query(Purchase).filter(
        Purchase.status.in_(["received", "completed"]),
        Purchase.created_at >= six_months_ago,
    )
    purchases_query = scoped(purchases_query, Purchase)
    purchases = purchases_query.all()

    revenue = sum(money(s.total_amount) for s in sales)
    purchase_total = sum(money(p.total_amount) for p in purchases)

    # Six calendar-month buckets.
    month_buckets = {}
    for offset in range(5, -1, -1):
        month_date = (now.replace(day=1) - timedelta(days=offset * 28)).replace(day=1)
        key = month_date.strftime("%Y-%m")
        month_buckets[key] = {
            "month": month_date.strftime("%b"),
            "revenue": 0,
            "purchases": 0,
        }

    for sale in sales:
        if sale.created_at:
            key = sale.created_at.strftime("%Y-%m")
            if key in month_buckets:
                month_buckets[key]["revenue"] += money(sale.total_amount)

    for purchase in purchases:
        if purchase.created_at:
            key = purchase.created_at.strftime("%Y-%m")
            if key in month_buckets:
                month_buckets[key]["purchases"] += money(purchase.total_amount)

    monthly = [
        {
            **item,
            "revenue": round(item["revenue"], 2),
            "purchases": round(item["purchases"], 2),
        }
        for item in month_buckets.values()
    ]

    # Top-selling products and category-wise sales.
    sales_scope = db.query(
        Product.id.label("product_id"),
        Product.name.label("product_name"),
        Product.emoji.label("emoji"),
        Category.name.label("category_name"),
        func.sum(SaleItem.quantity).label("units"),
        func.sum(SaleItem.line_total).label("amount"),
    ).join(
        SaleItem, SaleItem.product_id == Product.id
    ).join(
        Sale, Sale.id == SaleItem.sale_id
    ).join(
        Category, Category.id == Product.category_id
    ).filter(
        Sale.status == "completed",
        Sale.created_at >= six_months_ago,
    )

    if not is_super_admin:
        sales_scope = sales_scope.filter(
            Sale.organization_id == organization_id,
            Product.organization_id == organization_id,
        )

    grouped_products = sales_scope.group_by(
        Product.id, Product.name, Product.emoji, Category.name
    ).all()

    top_products = [
        {
            "name": row.product_name,
            "emoji": row.emoji or "📦",
            "units": int(row.units or 0),
            "amount": money(row.amount),
        }
        for row in sorted(
            grouped_products,
            key=lambda row: int(row.units or 0),
            reverse=True,
        )[:7]
    ]

    category_totals = defaultdict(float)
    for row in grouped_products:
        category_totals[row.category_name] += money(row.amount)

    category_sales = [
        {"name": name, "value": round(amount, 2)}
        for name, amount in sorted(
            category_totals.items(),
            key=lambda item: item[1],
            reverse=True,
        )[:7]
    ]

    # Stock distribution.
    healthy_count = max(
        0, len(active_products) - len(low_stock) - len(out_of_stock)
    )
    stock_distribution = [
        {"name": "Healthy", "value": healthy_count},
        {"name": "Low Stock", "value": len(low_stock)},
        {"name": "Out of Stock", "value": len(out_of_stock)},
    ]

    # Latest completed sales.
    recent_query = db.query(Sale, Organization.name).join(
        Organization, Organization.id == Sale.organization_id
    ).filter(
        Sale.status == "completed"
    ).order_by(Sale.created_at.desc()).limit(8)

    if not is_super_admin:
        recent_query = recent_query.filter(
            Sale.organization_id == organization_id
        )

    recent_rows = recent_query.all()
    recent_sales = [
        {
            "invoice_number": sale.invoice_number,
            "organization": org_name,
            "amount": money(sale.total_amount),
            "payment_status": sale.payment_status,
            "created_at": sale.created_at.isoformat() if sale.created_at else None,
        }
        for sale, org_name in recent_rows
    ]

    low_stock_items = [
        {
            "id": p.id,
            "name": p.name,
            "sku": p.sku,
            "quantity": int(p.quantity or 0),
            "reorder_level": int(p.reorder_level or 0),
            "organization": next(
                (o.name for o in organizations if o.id == p.organization_id),
                "",
            ),
        }
        for p in sorted(
            low_stock + out_of_stock,
            key=lambda item: int(item.quantity or 0),
        )[:8]
    ]

    return {
        "scope": "all_organizations" if is_super_admin else "organization",
        "organizations": {
            "total": len(organizations),
            "active": sum(1 for o in organizations if o.is_active),
        },
        "shops": {
            "total": total_shops,
            "open": open_shops,
            "closed": closed_shops,
        },
        "admins": {
            "active": active_admins,
        },
        "customers": {
            "today": customers_today,
            "new_today": new_customers_today,
            "daily_trend": daily_customers,
        },
        "categories": {
            "total": len(categories),
            "active": sum(1 for c in categories if c.is_active),
        },
        "products": {
            "total": len(products),
            "active": len(active_products),
        },
        "inventory": {
            "total_units": total_stock_units,
            "cost_value": round(inventory_cost_value, 2),
            "selling_value": round(inventory_selling_value, 2),
            "low_stock": len(low_stock),
            "out_of_stock": len(out_of_stock),
            "stock_distribution": stock_distribution,
        },
        "sales": {
            "revenue": round(revenue, 2),
            "count": len(sales),
        },
        "purchases": {
            "total": round(purchase_total, 2),
            "count": len(purchases),
        },
        "monthly": monthly,
        "top_products": top_products,
        "category_sales": category_sales,
        "recent_sales": recent_sales,
        "low_stock_items": low_stock_items,
        "generated_at": now.isoformat(),
    }

