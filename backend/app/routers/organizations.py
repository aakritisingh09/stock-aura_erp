from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Organization
from sqlalchemy import func
from app.models.user import User
from app.models.category import Category
from app.models.product import Product
from app.models.customer import Customer
from app.models.supplier import Supplier
from app.models.sale import Sale
from app.models.purchase import Purchase

from app.schemas import OrganizationCreate, OrganizationUpdate, OrganizationResponse
from app.core.dependencies import require_roles

router = APIRouter(prefix="/organizations", tags=["Organizations"])
super_admin_only = require_roles("super_admin")

organization_admin_only = require_roles("organization_admin")


@router.get("/my-shop", response_model=OrganizationResponse)
def get_my_shop(
    db: Session = Depends(get_db),
    current_user=Depends(organization_admin_only),
):
    if not current_user.organization_id:
        raise HTTPException(403, "Organization assignment is missing.")

    organization = db.get(Organization, current_user.organization_id)
    if not organization:
        raise HTTPException(404, "Your organization was not found.")

    return organization


@router.put("/my-shop", response_model=OrganizationResponse)
def update_my_shop(
    payload: OrganizationUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(organization_admin_only),
):
    if not current_user.organization_id:
        raise HTTPException(403, "Organization assignment is missing.")

    organization = db.get(Organization, current_user.organization_id)
    if not organization:
        raise HTTPException(404, "Your organization was not found.")

    # Shop admins may edit business details, but not code or active status.
    allowed_fields = {
        "name", "email", "phone", "address",
        "city", "state", "pincode", "business_type",
    }

    changes = payload.model_dump(exclude_unset=True)

    for key, value in changes.items():
        if key in allowed_fields:
            setattr(organization, key, value)

    db.commit()
    db.refresh(organization)
    return organization



@router.post("/", response_model=OrganizationResponse, status_code=201)
def create_organization(
    payload: OrganizationCreate,
    db: Session = Depends(get_db),
    current_user=Depends(super_admin_only),
):
    organization = Organization(**payload.model_dump())
    db.add(organization)
    try:
        db.commit()
        db.refresh(organization)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Organization code already exists.")
    return organization


@router.get("/")
def get_organizations(
    search: str = Query("", max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    is_active: bool | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(super_admin_only),
):
    query = db.query(Organization)

    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(
            Organization.name.ilike(term),
            Organization.code.ilike(term),
            Organization.email.ilike(term),
            Organization.city.ilike(term),
        ))

    if is_active is not None:
        query = query.filter(Organization.is_active == is_active)

    total = query.count()
    items = query.order_by(Organization.id.desc()).offset(
        (page - 1) * page_size
    ).limit(page_size).all()

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }




@router.get("/{organization_id}/profile")
def get_organization_profile(
    organization_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(super_admin_only),
):
    organization = db.get(Organization, organization_id)
    if not organization:
        raise HTTPException(404, "Organization not found.")

    admin_rows = (
        db.query(User)
        .filter(
            User.organization_id == organization_id,
            User.role_name.in_(["organization_admin", "sales_counter"]),
        )
        .order_by(User.role_name, User.created_at)
        .all()
    )

    def count(model, *conditions):
        query = db.query(func.count(model.id)).filter(
            model.organization_id == organization_id
        )
        if conditions:
            query = query.filter(*conditions)
        return query.scalar() or 0

    product_count = count(Product)
    category_count = count(Category)
    customer_count = count(Customer)
    supplier_count = count(Supplier)
    sales_count = count(Sale)
    purchase_count = count(Purchase)

    return {
        "organization": organization,
        "admins": [
            {
                "id": admin.id,
                "full_name": admin.full_name,
                "email": admin.email,
                "phone": admin.phone,
                "role_name": admin.role_name,
                "is_active": admin.is_active,
                "is_verified": admin.is_verified,
                "created_at": admin.created_at,
            }
            for admin in admin_rows
        ],
        "stats": {
            "total_admins": len(admin_rows),
            "active_admins": sum(1 for a in admin_rows if a.is_active),
            "inactive_admins": sum(1 for a in admin_rows if not a.is_active),
            "organization_admins": sum(
                1 for a in admin_rows if a.role_name == "organization_admin"
            ),
            "sales_counters": sum(
                1 for a in admin_rows if a.role_name == "sales_counter"
            ),
            "categories": category_count,
            "active_categories": count(Category, Category.is_active.is_(True)),
            "products": product_count,
            "active_products": count(Product, Product.is_active.is_(True)),
            "low_stock_products": count(
                Product,
                Product.is_active.is_(True),
                Product.quantity <= Product.reorder_level,
            ),
            "out_of_stock_products": count(
                Product,
                Product.is_active.is_(True),
                Product.quantity <= 0,
            ),
            "customers": customer_count,
            "active_customers": count(Customer, Customer.is_active.is_(True)),
            "suppliers": supplier_count,
            "active_suppliers": count(Supplier, Supplier.is_active.is_(True)),
            "sales": sales_count,
            "purchases": purchase_count,
        },
    }


@router.get("/{organization_id}", response_model=OrganizationResponse)
def get_organization(
    organization_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(super_admin_only),
):
    organization = db.get(Organization, organization_id)
    if not organization:
        raise HTTPException(404, "Organization not found.")
    return organization


@router.put("/{organization_id}", response_model=OrganizationResponse)
def update_organization(
    organization_id: int,
    payload: OrganizationUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(super_admin_only),
):
    organization = db.get(Organization, organization_id)
    if not organization:
        raise HTTPException(404, "Organization not found.")

    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(organization, key, value)

    try:
        db.commit()
        db.refresh(organization)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Organization code already exists.")
    return organization


@router.patch("/{organization_id}/deactivate")
def deactivate_organization(
    organization_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(super_admin_only),
):
    organization = db.get(Organization, organization_id)
    if not organization:
        raise HTTPException(404, "Organization not found.")

    organization.is_active = False
    db.commit()
    return {"message": "Organization deactivated successfully."}
