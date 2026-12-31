from datetime import datetime, timedelta
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.purchase import Purchase
from app.models.product import Product
from app.models.category import Category
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/reports", tags=["Reports"])
ACCESS = require_roles("super_admin", "organization_admin", "sales_counter")


@router.get("/overview")
def reports_overview(
    organization_id: int | None = None,
    db: Session = Depends(get_db),
    user=Depends(ACCESS),
):
    org_id = get_user_organization_id(user, organization_id)

    sales_query = db.query(Sale)
    purchases_query = db.query(Purchase)
    products_query = db.query(Product)

    if org_id is not None:
        sales_query = sales_query.filter(Sale.organization_id == org_id)
        purchases_query = purchases_query.filter(Purchase.organization_id == org_id)
        products_query = products_query.filter(Product.organization_id == org_id)

    now = datetime.utcnow()
    start = datetime(now.year - 1, now.month, 1)

    sales = sales_query.filter(Sale.created_at >= start).all()
    purchases = purchases_query.all()
    products = products_query.filter(Product.is_active == True).all()

    sale_ids = [s.id for s in sales]
    sale_items = []
    if sale_ids:
        sale_items = db.query(SaleItem).filter(
            SaleItem.sale_id.in_(sale_ids)
        ).all()

    product_map = {p.id: p for p in products}

    revenue = sum(float(s.total_amount or 0) for s in sales)
    purchase_value = sum(
        float(p.total_amount or 0)
        for p in purchases
        if p.status == "received"
    )

    stock_value = sum(
        float(p.quantity or 0) * float(p.cost_price or 0)
        for p in products
    )
    retail_value = sum(
        float(p.quantity or 0) * float(p.selling_price or 0)
        for p in products
    )

    low_stock = [
        p for p in products
        if int(p.quantity or 0) <= int(p.reorder_level or 0)
    ]
    out_of_stock = [p for p in products if int(p.quantity or 0) <= 0]

    monthly = defaultdict(float)
    for offset in range(12):
        month = (now.month - 1 - offset) % 12 + 1
        year = now.year - ((now.month - 1 - offset) // 12)
        monthly[f"{year}-{month:02d}"] = 0.0

    for sale in sales:
        if sale.created_at:
            key = sale.created_at.strftime("%Y-%m")
            if key in monthly:
                monthly[key] += float(sale.total_amount or 0)

    monthly_sales = [
        {"month": key, "revenue": round(value, 2)}
        for key, value in sorted(monthly.items())
    ]

    product_sales = defaultdict(lambda: {"quantity": 0, "revenue": 0.0})
    estimated_profit = 0.0

    for item in sale_items:
        product = product_map.get(item.product_id)
        key = item.product_id
        quantity = int(item.quantity or 0)
        line_revenue = float(item.line_total or 0)

        product_sales[key]["quantity"] += quantity
        product_sales[key]["revenue"] += line_revenue

        if product:
            estimated_profit += (
                float(item.unit_price or 0) - float(product.cost_price or 0)
            ) * quantity

    top_products = []
    for product_id, values in product_sales.items():
        product = product_map.get(product_id)
        if product:
            top_products.append({
                "product_id": product.id,
                "name": product.name,
                "sku": product.sku,
                "quantity_sold": values["quantity"],
                "revenue": round(values["revenue"], 2),
            })

    top_products.sort(key=lambda x: x["quantity_sold"], reverse=True)

    category_totals = defaultdict(float)
    for product_id, values in product_sales.items():
        product = product_map.get(product_id)
        if product and product.category_id:
            category_totals[product.category_id] += values["revenue"]

    category_ids = list(category_totals.keys())
    categories = {}
    if category_ids:
        category_query = db.query(Category).filter(Category.id.in_(category_ids))
        if org_id is not None:
            category_query = category_query.filter(Category.organization_id == org_id)
        categories = {c.id: c.name for c in category_query.all()}

    category_sales = [
        {"category": categories.get(category_id, "Other"), "revenue": round(value, 2)}
        for category_id, value in category_totals.items()
    ]
    category_sales.sort(key=lambda x: x["revenue"], reverse=True)

    return {
        "period": "Last 12 months",
        "summary": {
            "total_revenue": round(revenue, 2),
            "total_sales": len(sales),
            "average_order_value": round(revenue / len(sales), 2) if sales else 0,
            "received_purchase_value": round(purchase_value, 2),
            "stock_cost_value": round(stock_value, 2),
            "stock_retail_value": round(retail_value, 2),
            "estimated_gross_profit": round(estimated_profit, 2),
            "active_products": len(products),
            "low_stock_count": len(low_stock),
            "out_of_stock_count": len(out_of_stock),
        },
        "monthly_sales": monthly_sales,
        "top_products": top_products[:10],
        "category_sales": category_sales,
        "low_stock_products": [
            {
                "id": p.id,
                "name": p.name,
                "sku": p.sku,
                "quantity": p.quantity,
                "reorder_level": p.reorder_level,
            }
            for p in low_stock[:15]
        ],
    }
