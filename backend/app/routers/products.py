from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Product, Category, Organization
from app.schemas import ProductCreate, ProductUpdate, ProductResponse
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/products", tags=["Products"])
read_roles = require_roles("super_admin", "organization_admin", "sales_counter")
write_roles = require_roles("super_admin", "organization_admin")


def scoped_product(db, product_id, user):
    query = db.query(Product).filter(Product.id == product_id)
    if user.role_name != "super_admin":
        query = query.filter(Product.organization_id == user.organization_id)
    product = query.first()
    if not product:
        raise HTTPException(404, "Product not found.")
    return product


def validate_relations(db, organization_id, category_id):
    organization = db.get(Organization, organization_id)
    if not organization or not organization.is_active:
        raise HTTPException(404, "Active organization not found.")

    category = db.query(Category).filter(
        Category.id == category_id,
        Category.organization_id == organization_id,
        Category.is_active.is_(True),
    ).first()

    if not category:
        raise HTTPException(400, "Invalid category for this organization.")


@router.post("/", response_model=ProductResponse, status_code=201)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    current_user=Depends(write_roles),
):
    organization_id = get_user_organization_id(current_user, payload.organization_id)
    validate_relations(db, organization_id, payload.category_id)

    data = payload.model_dump()
    data["organization_id"] = organization_id
    product = Product(**data)
    db.add(product)

    try:
        db.commit()
        db.refresh(product)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "SKU or barcode already exists in this organization.")
    return product


@router.get("/")
def get_products(
    organization_id: int | None = None,
    category_id: int | None = None,
    search: str = Query("", max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    is_active: bool | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(read_roles),
):
    scoped_id = get_user_organization_id(current_user, organization_id)
    query = db.query(Product)

    if scoped_id is not None:
        query = query.filter(Product.organization_id == scoped_id)

    if category_id is not None:
        query = query.filter(Product.category_id == category_id)

    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(
            Product.name.ilike(term),
            Product.sku.ilike(term),
            Product.barcode.ilike(term),
            Product.description.ilike(term),
        ))

    if is_active is not None:
        query = query.filter(Product.is_active == is_active)

    total = query.count()
    items = query.order_by(Product.id.desc()).offset(
        (page - 1) * page_size
    ).limit(page_size).all()

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }


@router.get("/{product_id}", response_model=ProductResponse)
def get_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(read_roles),
):
    return scoped_product(db, product_id, current_user)


@router.put("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(write_roles),
):
    product = scoped_product(db, product_id, current_user)
    changes = payload.model_dump(exclude_unset=True)

    # Stock must be adjusted through inventory endpoints so every
    # quantity change can be recorded in the stock movement ledger.
    if "quantity" in changes and changes["quantity"] != product.quantity:
        raise HTTPException(
            400,
            "Change stock through Inventory adjustments, not Product editing."
        )
    changes.pop("quantity", None)

    new_category_id = changes.get("category_id", product.category_id)
    validate_relations(db, product.organization_id, new_category_id)

    for key, value in changes.items():
        setattr(product, key, value)

    try:
        db.commit()
        db.refresh(product)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "SKU or barcode already exists in this organization.")
    return product


@router.delete("/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(write_roles),
):
    product = scoped_product(db, product_id, current_user)

    # Preserve products referenced by historical sales/purchases.
    product.is_active = False
    db.commit()
    return {"message": "Product deactivated successfully."}
