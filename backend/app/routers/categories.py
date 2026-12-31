from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Category, Organization
from app.schemas import CategoryCreate, CategoryUpdate, CategoryResponse
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/categories", tags=["Product Categories"])
read_roles = require_roles("super_admin", "organization_admin", "sales_counter")
write_roles = require_roles("super_admin", "organization_admin")


def scoped_category(db, category_id, user):
    query = db.query(Category).filter(Category.id == category_id)
    if user.role_name != "super_admin":
        query = query.filter(Category.organization_id == user.organization_id)
    category = query.first()
    if not category:
        raise HTTPException(404, "Category not found.")
    return category


@router.post("/", response_model=CategoryResponse, status_code=201)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    current_user=Depends(write_roles),
):
    organization_id = get_user_organization_id(current_user, payload.organization_id)
    organization = db.get(Organization, organization_id)

    if not organization or not organization.is_active:
        raise HTTPException(404, "Active organization not found.")

    data = payload.model_dump()
    data["organization_id"] = organization_id
    category = Category(**data)
    db.add(category)

    try:
        db.commit()
        db.refresh(category)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Category already exists in this organization.")
    return category


@router.get("/")
def get_categories(
    organization_id: int | None = None,
    search: str = Query("", max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    is_active: bool | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(read_roles),
):
    scoped_id = get_user_organization_id(current_user, organization_id)
    query = db.query(Category)

    if scoped_id is not None:
        query = query.filter(Category.organization_id == scoped_id)

    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(
            Category.name.ilike(term),
            Category.description.ilike(term),
        ))

    if is_active is not None:
        query = query.filter(Category.is_active == is_active)

    total = query.count()
    items = query.order_by(Category.id.desc()).offset(
        (page - 1) * page_size
    ).limit(page_size).all()

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }


@router.get("/{category_id}", response_model=CategoryResponse)
def get_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(read_roles),
):
    return scoped_category(db, category_id, current_user)


@router.put("/{category_id}", response_model=CategoryResponse)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(write_roles),
):
    category = scoped_category(db, category_id, current_user)

    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(category, key, value)

    try:
        db.commit()
        db.refresh(category)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Category name already exists.")
    return category


@router.delete("/{category_id}")
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(write_roles),
):
    category = scoped_category(db, category_id, current_user)

    if category.products:
        raise HTTPException(
            409,
            "Category contains products. Deactivate it instead."
        )

    db.delete(category)
    db.commit()
    return {"message": "Category deleted successfully."}
