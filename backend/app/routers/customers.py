from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy import or_

from app.db.session import get_db
from app.models.customer import Customer
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/customers", tags=["Customers"])

READ = ("super_admin", "organization_admin", "sales_counter")
WRITE = ("super_admin", "organization_admin")

FIELDS = {
    "name", "email", "phone", "address",
    "city", "state", "pincode", "notes", "is_active"
}

def serialize(item):
    return {
        "id": item.id,
        "organization_id": item.organization_id,
        "name": item.name,
        "email": item.email,
        "phone": item.phone,
        "address": item.address,
        "city": item.city,
        "state": item.state,
        "pincode": item.pincode,
        "notes": item.notes,
        "is_active": item.is_active,
        "created_at": item.created_at
    }

@router.get("/")
def list_customers(
    organization_id: int | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db=Depends(get_db),
    user=Depends(require_roles(*READ))
):
    org_id = get_user_organization_id(user, organization_id)
    q = db.query(Customer)
    if org_id is not None:
        q = q.filter(Customer.organization_id == org_id)
    if search:
        term = f"%{search}%"
        q = q.filter(or_(
            Customer.name.ilike(term),
            Customer.phone.ilike(term),
            Customer.email.ilike(term)
        ))
    total = q.count()
    items = q.order_by(Customer.created_at.desc()).offset((page-1)*limit).limit(limit).all()
    return {"items": [serialize(x) for x in items], "total": total, "page": page, "pages": (total+limit-1)//limit}

@router.post("/")
def create_customer(
    payload: dict = Body(...),
    db=Depends(get_db),
    user=Depends(require_roles(*WRITE))
):
    org_id = get_user_organization_id(user, payload.get("organization_id"))
    if org_id is None:
        raise HTTPException(400, "Select an organization.")
    if not payload.get("name"):
        raise HTTPException(422, "Customer name is required.")
    item = Customer(
        organization_id=org_id,
        **{k:v for k,v in payload.items() if k in FIELDS}
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize(item)

@router.get("/{customer_id}")
def get_customer(customer_id: int, db=Depends(get_db), user=Depends(require_roles(*READ))):
    org_id = get_user_organization_id(user)
    q = db.query(Customer).filter(Customer.id == customer_id)
    if org_id is not None:
        q = q.filter(Customer.organization_id == org_id)
    item = q.first()
    if not item:
        raise HTTPException(404, "Customer not found.")
    return serialize(item)

@router.put("/{customer_id}")
def update_customer(customer_id: int, payload: dict = Body(...), db=Depends(get_db), user=Depends(require_roles(*WRITE))):
    org_id = get_user_organization_id(user, payload.get("organization_id"))
    q = db.query(Customer).filter(Customer.id == customer_id)
    if org_id is not None:
        q = q.filter(Customer.organization_id == org_id)
    item = q.first()
    if not item:
        raise HTTPException(404, "Customer not found.")
    for key, value in payload.items():
        if key in FIELDS:
            setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return serialize(item)

@router.patch("/{customer_id}/status")
def customer_status(customer_id: int, is_active: bool = Body(..., embed=True), db=Depends(get_db), user=Depends(require_roles(*WRITE))):
    org_id = get_user_organization_id(user)
    q = db.query(Customer).filter(Customer.id == customer_id)
    if org_id is not None:
        q = q.filter(Customer.organization_id == org_id)
    item = q.first()
    if not item:
        raise HTTPException(404, "Customer not found.")
    item.is_active = is_active
    db.commit()
    return serialize(item)
