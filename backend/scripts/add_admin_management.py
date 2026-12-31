from pathlib import Path

p = Path("app/schemas/auth.py")
s = p.read_text(encoding="utf-8-sig")

if "class AdminListResponse" not in s:
    s += '''

class AdminListResponse(UserResponse):
    organization_name: str


class AdminStatusUpdate(BaseModel):
    is_active: bool
'''
p.write_text(s, encoding="utf-8")

p = Path("app/routers/auth.py")
s = p.read_text(encoding="utf-8-sig")

s = s.replace(
    "    AdminResponse,",
    "    AdminResponse,\\n    AdminListResponse,\\n    AdminStatusUpdate,"
)

if '@router.get("/admins"' not in s:
    s += '''


@router.get("/admins", response_model=list[AdminListResponse])
def list_admins(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    limit = min(max(limit, 1), 200)
    skip = max(skip, 0)

    rows = (
        db.query(User, Organization.name)
        .join(Organization, User.organization_id == Organization.id)
        .filter(User.role_name.in_(["organization_admin", "sales_counter"]))
        .order_by(User.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return [
        {
            "id": user.id,
            "organization_id": user.organization_id,
            "organization_name": organization_name,
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "role_name": user.role_name,
            "is_active": user.is_active,
            "is_verified": user.is_verified,
        }
        for user, organization_name in rows
    ]


@router.patch("/admins/{admin_id}/status", response_model=AdminResponse)
def update_admin_status(
    admin_id: int,
    payload: AdminStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    admin = db.query(User).filter(
        User.id == admin_id,
        User.role_name.in_(["organization_admin", "sales_counter"]),
    ).first()

    if not admin:
        raise HTTPException(status_code=404, detail="Admin account not found")

    admin.is_active = payload.is_active
    db.commit()
    db.refresh(admin)

    return admin
'''

p.write_text(s, encoding="utf-8")
print("Admin list and account status APIs added.")
