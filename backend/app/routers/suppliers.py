from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy import or_

from app.db.session import get_db
from app.models.supplier import Supplier
from app.core.dependencies import require_roles, get_user_organization_id

router = APIRouter(prefix="/suppliers", tags=["Suppliers"])

READ = ("super_admin", "organization_admin", "sales_counter")
WRITE = ("super_admin", "organization_admin")

FIELDS = {
    "name", "company_name", "email", "phone", "address",
    "city", "state", "pincode", "gst_number", "notes", "is_active"
}

def serialize(item):
    return {
        "id": item.id,
        "organization_id": item.organization_id,
        "name": item.name,
        "company_name": item.company_name,
        "email": item.email,
        "phone": item.phone,
        "address": item.address,
        "city": item.city,
        "state": item.state,
        "pincode": item.pincode,
        "gst_number": item.gst_number,
        "notes": item.notes,
        "is_active": item.is_active,
        "created_at": item.created_at
    }

@router.get("/")
def list_suppliers(
    organization_id: int | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db=Depends(get_db),
    user=Depends(require_roles(*READ))
):
    org_id = get_user_organization_id(user, organization_id)
    q = db.query(Supplier)
    if org_id is not None:
        q = q.filter(Supplier.organization_id == org_id)
    if search:
        term = f"%{search}%"
        q = q.filter(or_(
            Supplier.name.ilike(term),
            Supplier.company_name.ilike(term),
            Supplier.phone.ilike(term),
            Supplier.gst_number.ilike(term)
        ))
    total = q.count()
    items = q.order_by(Supplier.created_at.desc()).offset((page-1)*limit).limit(limit).all()
    return {"items": [serialize(x) for x in items], "total": total, "page": page, "pages": (total+limit-1)//limit}

@router.post("/")
def create_supplier(payload: dict = Body(...), db=Depends(get_db), user=Depends(require_roles(*WRITE))):
    org_id = get_user_organization_id(user, payload.get("organization_id"))
    if org_id is None:
        raise HTTPException(400, "Select an organization.")
    if not payload.get("name"):
        raise HTTPException(422, "Supplier name is required.")
    item = Supplier(
        organization_id=org_id,
        **{k:v for k,v in payload.items() if k in FIELDS}
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize(item)

@router.get("/{supplier_id}")
def get_supplier(supplier_id: int, db=Depends(get_db), user=Depends(require_roles(*READ))):
    org_id = get_user_organization_id(user)
    q = db.query(Supplier).filter(Supplier.id == supplier_id)
    if org_id is not None:
        q = q.filter(Supplier.organization_id == org_id)
    item = q.first()
    if not item:
        raise HTTPException(404, "Supplier not found.")
    return serialize(item)

@router.put("/{supplier_id}")
def update_supplier(supplier_id: int, payload: dict = Body(...), db=Depends(get_db), user=Depends(require_roles(*WRITE))):
    org_id = get_user_organization_id(user, payload.get("organization_id"))
    q = db.query(Supplier).filter(Supplier.id == supplier_id)
    if org_id is not None:
        q = q.filter(Supplier.organization_id == org_id)
    item = q.first()
    if not item:
        raise HTTPException(404, "Supplier not found.")
    for key, value in payload.items():
        if key in FIELDS:
            setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return serialize(item)

@router.patch("/{supplier_id}/status")
def supplier_status(supplier_id: int, is_active: bool = Body(..., embed=True), db=Depends(get_db), user=Depends(require_roles(*WRITE))):
    org_id = get_user_organization_id(user)
    q = db.query(Supplier).filter(Supplier.id == supplier_id)
    if org_id is not None:
        q = q.filter(Supplier.organization_id == org_id)
    item = q.first()
    if not item:
        raise HTTPException(404, "Supplier not found.")
    item.is_active = is_active
    db.commit()
    return serialize(item)
