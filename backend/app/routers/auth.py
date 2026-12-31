from uuid import uuid4
from datetime import datetime, timedelta, timezone
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status, Request, Query
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db.session import get_db
from app.core.config import settings
from app.models import User, Organization, AdminEmailOTP, AuthAuditLog
from app.schemas.auth import (
    LoginRequest,
    SuperAdminBootstrapRequest,
    TokenResponse,
    UserResponse,
    AdminCreate,
    AdminUpdate,
    AdminResponse,
    AdminListResponse,
    AdminStatusUpdate,
    TeamMemberCreate,
    TeamMemberUpdate,
    TeamMemberPasswordUpdate,
)
from app.core.email_otp import generate_otp, otp_digest, send_admin_otp, verify_otp_hash
from app.core.security import (
    bearer_scheme,
    decode_access_token,
    create_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


class AdminOTPVerify(BaseModel):
    otp: str = Field(min_length=6, max_length=6, pattern=r"^[0-9]{6}$")



def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    user_id = payload.get("sub")

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid access token")

    user = db.query(User).filter(User.id == int(user_id)).first()

    if not user or not user.is_active or not user.is_verified:
        raise HTTPException(status_code=401, detail="User account is inactive or unverified")

    if user.role_name != "super_admin":
        if user.organization_id is None:
            raise HTTPException(status_code=403, detail="Organization assignment is missing")

        organization = db.query(Organization).filter(
            Organization.id == user.organization_id,
            Organization.is_active.is_(True),
        ).first()

        if not organization:
            raise HTTPException(status_code=403, detail="Organization is inactive")

    return user


def require_super_admin(user: User = Depends(get_current_user)):
    if user.role_name != "super_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin can perform this action",
        )
    return user


def require_organization_admin(user: User = Depends(get_current_user)):
    if user.role_name != "organization_admin":
        raise HTTPException(status_code=403, detail="Only Organization Admin can manage team members")
    return user


@router.get("/bootstrap-status")
def get_bootstrap_status(db: Session = Depends(get_db)):
    """Expose only whether the first Super Admin account still needs setup."""
    exists = db.query(User.id).filter(
        User.role_name == "super_admin"
    ).first() is not None

    return {"setup_required": not exists}


@router.post("/bootstrap")
def bootstrap_first_super_admin(
    payload: SuperAdminBootstrapRequest,
    db: Session = Depends(get_db),
):
    """Create the first Super Admin exactly once."""
    if db.bind.dialect.name != "postgresql":
        raise HTTPException(
            status_code=503,
            detail="First-account setup requires the PostgreSQL database.",
        )

    try:
        # Transaction-scoped lock serializes bootstrap attempts across workers.
        db.execute(
            text("SELECT pg_advisory_xact_lock(:lock_key)"),
            {"lock_key": 731904202701},
        )

        existing = db.query(User.id).filter(
            User.role_name == "super_admin"
        ).first()

        if existing:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail="Initial setup has already been completed. Please sign in.",
            )

        user = User(
            organization_id=None,
            full_name=payload.full_name,
            email=payload.email,
            login_id=None,
            phone=None,
            hashed_password=hash_password(payload.password),
            role_name="super_admin",
            is_active=True,
            is_verified=True,
        )

        db.add(user)
        db.commit()

        return {
            "success": True,
            "message": "Super Admin account created. You can now sign in.",
        }

    except HTTPException:
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists, or setup was completed. Please sign in.",
        )
    except Exception:
        db.rollback()
        raise


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    identifier = payload.identifier.strip()

    if identifier.upper().startswith("SC-"):
        user = db.query(User).filter(
            User.login_id == identifier.upper()
        ).first()
    else:
        user = db.query(User).filter(
            User.email == identifier.lower()
        ).first()

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid login ID or password")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Your account is inactive")

    if not user.is_verified:
        raise HTTPException(status_code=403, detail="Your account has not been verified")

    if user.role_name not in ("super_admin", "organization_admin", "sales_counter"):
        raise HTTPException(status_code=403, detail="Invalid account role")

    if user.role_name == "super_admin" and user.organization_id is not None:
        raise HTTPException(status_code=403, detail="Invalid Super Admin organization assignment")

    if user.role_name != "super_admin":
        organization = db.query(Organization).filter(
            Organization.id == user.organization_id,
            Organization.is_active.is_(True),
        ).first()

        if not organization:
            raise HTTPException(status_code=403, detail="Assigned organization is inactive or missing")

    from datetime import datetime, timezone
    user.last_login_at = datetime.now(timezone.utc)
    db.add(AuthAuditLog(
        user_id=user.id,
        user_name=user.full_name,
        user_email=user.email or user.login_id,
        user_role=user.role_name,
        event_type="login",
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get('user-agent', '')[:500] or None,
    ))
    db.commit()
    db.refresh(user)

    token = create_access_token(user)

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": 60 *  settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        "user": user,
    }


@router.get("/me", response_model=UserResponse)
def get_me(user: User = Depends(get_current_user)):
    return user



@router.post("/logout")
def logout(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.add(AuthAuditLog(
        user_id=current_user.id,
        user_name=current_user.full_name,
        user_email=current_user.email or current_user.login_id,
        user_role=current_user.role_name,
        event_type="logout",
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent", "")[:500] or None,
    ))
    db.commit()
    return {"message": "Logout recorded successfully"}


@router.get("/audit-logs")
def list_auth_audit_logs(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    event_type: str | None = Query(None, pattern="^(login|logout)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    query = db.query(AuthAuditLog)

    if event_type:
        query = query.filter(AuthAuditLog.event_type == event_type)

    total = query.count()
    records = (
        query.order_by(
            AuthAuditLog.created_at.desc(),
            AuthAuditLog.id.desc(),
        )
        .offset(skip)
        .limit(limit)
        .all()
    )

    return {
        "items": [
            {
                "id": row.id,
                "user_id": row.user_id,
                "user_name": row.user_name,
                "user_email": row.user_email,
                "user_role": row.user_role,
                "event_type": row.event_type,
                "ip_address": row.ip_address,
                "created_at": row.created_at,
            }
            for row in records
        ],
        "total": total,
        "skip": skip,
        "limit": limit,
    }


# Organization-scoped Sales Counter team management

@router.get("/team", response_model=list[AdminResponse])
def list_team_members(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_organization_admin),
):
    return (
        db.query(User)
        .filter(
            User.organization_id == current_user.organization_id,
            User.role_name == "sales_counter",
        )
        .order_by(User.created_at.desc())
        .all()
    )



@router.post("/team", response_model=AdminResponse, status_code=201)
def create_team_member(
    payload: TeamMemberCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_organization_admin),
):
    login_id = "SC-" + uuid4().hex[:10].upper()

    member = User(
        organization_id=current_user.organization_id,
        full_name=payload.full_name.strip(),
        email=None,
        login_id=login_id,
        phone=None,
        hashed_password=hash_password(payload.password),
        role_name="sales_counter",
        is_active=True,
        is_verified=True,
    )

    db.add(member)

    try:
        db.commit()
        db.refresh(member)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Could not generate a unique Counter ID. Please try again."
        )

    return member


@router.put("/team/{member_id}", response_model=AdminResponse)
def update_team_member(
    member_id: int,
    payload: TeamMemberUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_organization_admin),
):
    member = db.query(User).filter(
        User.id == member_id,
        User.organization_id == current_user.organization_id,
        User.role_name == "sales_counter",
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="Team member not found")

    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No changes supplied")

    if changes.get("email") is not None:
        changes["email"] = changes["email"].strip().lower()
        duplicate = db.query(User).filter(
            User.email == changes["email"],
            User.id != member.id,
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Email already in use")

    for field, value in changes.items():
        setattr(member, field, value)

    try:
        db.commit()
        db.refresh(member)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already in use")
    return member


@router.patch("/team/{member_id}/status", response_model=AdminResponse)
def update_team_member_status(
    member_id: int,
    payload: AdminStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_organization_admin),
):
    member = db.query(User).filter(
        User.id == member_id,
        User.organization_id == current_user.organization_id,
        User.role_name == "sales_counter",
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="Team member not found")

    member.is_active = payload.is_active
    db.commit()
    db.refresh(member)
    return member


@router.patch("/team/{member_id}/password", response_model=AdminResponse)
def reset_team_member_password(
    member_id: int,
    payload: TeamMemberPasswordUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_organization_admin),
):
    member = db.query(User).filter(
        User.id == member_id,
        User.organization_id == current_user.organization_id,
        User.role_name == "sales_counter",
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="Team member not found")

    member.hashed_password = hash_password(payload.password)
    db.commit()
    db.refresh(member)
    return member



@router.post("/admins", status_code=status.HTTP_201_CREATED)
def create_admin(
    payload: AdminCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    organization = db.query(Organization).filter(
        Organization.id == payload.organization_id,
        Organization.is_active.is_(True),
    ).first()

    if not organization:
        raise HTTPException(status_code=404, detail="Active organization not found")

    # Sales Counter: no email, phone, or OTP.
    if payload.role_name == "sales_counter":
        login_id = "SC-" + uuid4().hex[:10].upper()

        new_user = User(
            organization_id=organization.id,
            full_name=payload.full_name.strip(),
            email=None,
            login_id=login_id,
            phone=None,
            hashed_password=hash_password(payload.password),
            role_name="sales_counter",
            is_active=True,
            is_verified=True,
        )

        db.add(new_user)

        try:
            db.commit()
            db.refresh(new_user)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail="Could not generate a unique Counter ID. Please try again."
            )

        return {
            "message": "Sales Counter created successfully.",
            "admin_id": new_user.id,
            "login_id": new_user.login_id,
            "is_verified": True,
        }

    # Organization Admin: email and OTP remain mandatory.
    if not payload.email:
        raise HTTPException(
            status_code=422,
            detail="Email address is required for Organization Admin."
        )

    existing = db.query(User).filter(
        User.email == payload.email
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists"
        )

    now = datetime.now(timezone.utc)
    otp = generate_otp()

    new_user = User(
        organization_id=organization.id,
        full_name=payload.full_name.strip(),
        email=payload.email,
        login_id=None,
        phone=payload.phone,
        hashed_password=hash_password(payload.password),
        role_name="organization_admin",
        is_active=True,
        is_verified=False,
    )

    try:
        db.add(new_user)
        db.flush()

        db.add(AdminEmailOTP(
            user_id=new_user.id,
            otp_hash=otp_digest(otp),
            expires_at=now + timedelta(minutes=5),
            last_sent_at=now,
            attempts=0,
        ))

        send_admin_otp(new_user.email, new_user.full_name, otp)
        db.commit()
        db.refresh(new_user)

    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Could not create account or send verification email: {str(exc)}"
        )

    return {
        "message": "Verification OTP sent successfully.",
        "admin_id": new_user.id,
        "email": new_user.email,
        "is_verified": False,
    }

@router.post("/admins/{admin_id}/verify-otp")
def verify_admin_otp(
    admin_id: int,
    payload: AdminOTPVerify,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    admin = db.query(User).filter(
        User.id == admin_id,
        User.role_name.in_(["organization_admin", "sales_counter"]),
    ).first()

    if not admin:
        raise HTTPException(status_code=404, detail="Account not found")

    if admin.is_verified:
        return {"message": "Account already verified.", "is_verified": True}

    record = db.query(AdminEmailOTP).filter(
        AdminEmailOTP.user_id == admin.id
    ).first()

    if not record:
        raise HTTPException(status_code=400, detail="OTP not found. Please resend.")

    now = datetime.now(timezone.utc)
    expiry = record.expires_at

    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)

    if now > expiry:
        db.delete(record)
        db.commit()
        raise HTTPException(status_code=400, detail="OTP expired. Please resend.")

    if record.attempts >= 5:
        raise HTTPException(status_code=429, detail="Maximum attempts reached. Resend OTP.")

    if not verify_otp_hash(payload.otp, record.otp_hash):
        record.attempts += 1
        db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"Invalid OTP. {5 - record.attempts} attempts remaining."
        )

    admin.is_verified = True
    db.delete(record)
    db.commit()

    return {"message": "Email verified successfully.", "is_verified": True}


@router.post("/admins/{admin_id}/resend-otp")
def resend_admin_otp(
    admin_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    admin = db.query(User).filter(
        User.id == admin_id,
        User.role_name.in_(["organization_admin", "sales_counter"]),
    ).first()

    if not admin:
        raise HTTPException(status_code=404, detail="Account not found")

    if admin.is_verified:
        raise HTTPException(status_code=400, detail="Account already verified")

    now = datetime.now(timezone.utc)
    record = db.query(AdminEmailOTP).filter(
        AdminEmailOTP.user_id == admin.id
    ).first()

    if record:
        last_sent = record.last_sent_at
        if last_sent.tzinfo is None:
            last_sent = last_sent.replace(tzinfo=timezone.utc)

        wait = 60 - int((now - last_sent).total_seconds())
        if wait > 0:
            raise HTTPException(
                status_code=429,
                detail=f"Please wait {wait} seconds before resending."
            )

    otp = generate_otp()
    send_admin_otp(admin.email, admin.full_name, otp)

    if record:
        record.otp_hash = otp_digest(otp)
        record.expires_at = now + timedelta(minutes=5)
        record.last_sent_at = now
        record.attempts = 0
    else:
        db.add(AdminEmailOTP(
            user_id=admin.id,
            otp_hash=otp_digest(otp),
            expires_at=now + timedelta(minutes=5),
            last_sent_at=now,
            attempts=0,
        ))

    db.commit()
    return {"message": "New OTP sent successfully.", "email": admin.email}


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
            "login_id": user.login_id,
            "phone": user.phone,
            "role_name": user.role_name,
            "is_active": user.is_active,
            "is_verified": user.is_verified,
        }
        for user, organization_name in rows
    ]




@router.put("/admins/{admin_id}", response_model=AdminResponse)
def update_admin(
    admin_id: int,
    payload: AdminUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    admin = db.query(User).filter(
        User.id == admin_id,
        User.role_name.in_(["organization_admin", "sales_counter"]),
    ).first()

    if not admin:
        raise HTTPException(status_code=404, detail="Admin account not found")

    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No changes supplied")

    if "full_name" in changes:
        if not changes["full_name"] or not changes["full_name"].strip():
            raise HTTPException(status_code=422, detail="Full name cannot be empty")
        changes["full_name"] = changes["full_name"].strip()

    if "email" in changes:
        if not changes["email"]:
            raise HTTPException(status_code=422, detail="Email cannot be empty")
        duplicate = db.query(User).filter(
            User.email == changes["email"],
            User.id != admin.id,
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Email is already in use")

    if "organization_id" in changes:
        if changes["organization_id"] is None:
            raise HTTPException(status_code=422, detail="Organization is required")

        organization = db.query(Organization).filter(
            Organization.id == changes["organization_id"],
            Organization.is_active.is_(True),
        ).first()

        if not organization:
            raise HTTPException(status_code=404, detail="Active organization not found")

    for field, value in changes.items():
        setattr(admin, field, value)

    try:
        db.commit()
        db.refresh(admin)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not update account due to a conflicting value")

    return admin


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
