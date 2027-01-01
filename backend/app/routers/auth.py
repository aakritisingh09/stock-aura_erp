from uuid import uuid4
import secrets
from datetime import datetime, timedelta, timezone
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status, Request, Query
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db.session import get_db
from app.core.config import settings
from app.models import User, Organization, AdminEmailOTP, AuthAuditLog, PendingRegistration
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
    RegistrationTokenRequest,
    RegistrationOTPVerify,
    RegistrationComplete,
)
from app.core.email_otp import (
    generate_otp, otp_digest, send_admin_otp, verify_otp_hash,
    registration_token_digest, send_registration_otp,
)
from app.core.security import (
    bearer_scheme,
    decode_access_token,
    create_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

def _utc(value):
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _start_pending_registration(
    db,
    *,
    full_name,
    email,
    role_name,
    organization_id=None,
    phone=None,
):
    email = email.strip().lower()

    if db.query(User.id).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    now = datetime.now(timezone.utc)

    existing = db.query(PendingRegistration).filter(
        PendingRegistration.email == email
    ).first()

    if existing:
        if _utc(existing.expires_at) > now:
            raise HTTPException(
                status_code=409,
                detail="Registration is already pending for this email. Use the registration email or wait for it to expire."
            )
        db.delete(existing)
        db.flush()

    if role_name == "super_admin":
        pending_super_admin = db.query(PendingRegistration.id).filter(
            PendingRegistration.role_name == "super_admin",
            PendingRegistration.expires_at > now,
        ).first()
        if pending_super_admin:
            raise HTTPException(
                status_code=409,
                detail="A Super Admin registration is already pending."
            )

    raw_token = secrets.token_urlsafe(32)
    otp = generate_otp()

    pending = PendingRegistration(
        organization_id=organization_id,
        full_name=full_name.strip(),
        email=email,
        phone=phone,
        role_name=role_name,
        registration_token_hash=registration_token_digest(raw_token),
        otp_hash=otp_digest(otp),
        expires_at=now + timedelta(hours=24),
        otp_expires_at=now + timedelta(minutes=5),
        last_sent_at=now,
        attempts=0,
    )

    try:
        db.add(pending)
        db.commit()
        db.refresh(pending)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An account or registration with this email already exists. Please use the existing registration link or contact your administrator."
        )
    except Exception:
        db.rollback()
        raise

    try:
        send_registration_otp(
            email=email,
            name=full_name.strip(),
            otp=otp,
            registration_token=raw_token,
            role_name=role_name,
        )
    except Exception:
        try:
            db.delete(pending)
            db.commit()
        except Exception:
            db.rollback()
        raise

    return {
        "success": True,
        "message": "Registration email sent. Verify your email and create your password using the secure link.",
        "email": email,
        "role_name": role_name,
        "is_verified": False,
    }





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
    exists = db.query(User.id).filter(
        User.role_name == "super_admin"
    ).first() is not None

    pending = db.query(PendingRegistration.id).filter(
        PendingRegistration.role_name == "super_admin",
        PendingRegistration.expires_at > datetime.now(timezone.utc),
    ).first() is not None

    return {"setup_required": not exists, "registration_pending": pending}


@router.post("/bootstrap", status_code=status.HTTP_202_ACCEPTED)
def bootstrap_first_super_admin(
    payload: SuperAdminBootstrapRequest,
    db: Session = Depends(get_db),
):
    if db.query(User.id).filter(User.role_name == "super_admin").first():
        raise HTTPException(
            status_code=409,
            detail="Initial setup has already been completed. Please sign in.",
        )

    return _start_pending_registration(
        db,
        full_name=payload.full_name,
        email=payload.email,
        role_name="super_admin",
    )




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



@router.post("/team", status_code=status.HTTP_202_ACCEPTED)
def create_team_member(
    payload: TeamMemberCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_organization_admin),
):
    organization = db.query(Organization).filter(
        Organization.id == current_user.organization_id,
        Organization.is_active.is_(True),
    ).first()

    if not organization:
        raise HTTPException(status_code=404, detail="Active organization not found.")

    return _start_pending_registration(
        db,
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        role_name="sales_counter",
        organization_id=organization.id,
    )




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



@router.post("/admins", status_code=status.HTTP_202_ACCEPTED)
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
        raise HTTPException(status_code=404, detail="Active organization not found.")

    return _start_pending_registration(
        db,
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        role_name=payload.role_name,
        organization_id=organization.id,
    )


@router.post("/registrations/status")
def registration_status(
    payload: RegistrationTokenRequest,
    db: Session = Depends(get_db),
):
    digest = registration_token_digest(payload.token)

    pending = db.query(PendingRegistration).filter(
        PendingRegistration.registration_token_hash == digest
    ).first()

    if not pending:
        raise HTTPException(status_code=400, detail="Invalid registration link.")

    if _utc(pending.expires_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Registration link has expired.")

    return {
        "success": True,
        "is_verified": pending.verified_at is not None,
    }


@router.post("/registrations/verify-otp")
def verify_registration_otp(
    payload: RegistrationOTPVerify,
    db: Session = Depends(get_db),
):
    digest = registration_token_digest(payload.token)

    pending = db.query(PendingRegistration).filter(
        PendingRegistration.registration_token_hash == digest
    ).with_for_update().first()

    if not pending:
        raise HTTPException(status_code=400, detail="Invalid registration link.")

    now = datetime.now(timezone.utc)

    if _utc(pending.expires_at) <= now:
        raise HTTPException(status_code=400, detail="Registration link has expired.")

    if pending.verified_at:
        return {"success": True, "message": "Email already verified.", "is_verified": True}

    if _utc(pending.otp_expires_at) <= now:
        raise HTTPException(status_code=400, detail="OTP expired. Request a new OTP.")

    if pending.attempts >= 5:
        raise HTTPException(status_code=429, detail="Maximum OTP attempts reached. Request a new OTP.")

    if not verify_otp_hash(payload.otp, pending.otp_hash):
        pending.attempts += 1
        remaining = max(0, 5 - pending.attempts)
        db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"Invalid OTP. {remaining} attempts remaining."
        )

    pending.verified_at = now
    pending.expires_at = now + timedelta(minutes=30)
    db.commit()

    return {
        "success": True,
        "message": "Email verified. You can now create your password.",
        "is_verified": True,
    }


@router.post("/registrations/resend-otp")
def resend_registration_otp(
    payload: RegistrationTokenRequest,
    db: Session = Depends(get_db),
):
    digest = registration_token_digest(payload.token)

    pending = db.query(PendingRegistration).filter(
        PendingRegistration.registration_token_hash == digest
    ).with_for_update().first()

    if not pending:
        raise HTTPException(status_code=400, detail="Invalid registration link.")

    now = datetime.now(timezone.utc)

    if _utc(pending.expires_at) <= now:
        raise HTTPException(status_code=400, detail="Registration link has expired.")

    if pending.verified_at:
        raise HTTPException(status_code=400, detail="Email is already verified.")

    wait = 60 - int((now - _utc(pending.last_sent_at)).total_seconds())
    if wait > 0:
        raise HTTPException(
            status_code=429,
            detail=f"Please wait {wait} seconds before requesting another OTP."
        )

    otp = generate_otp()

    pending.otp_hash = otp_digest(otp)
    pending.otp_expires_at = now + timedelta(minutes=5)
    pending.last_sent_at = now
    pending.attempts = 0

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    try:
        send_registration_otp(
            email=pending.email,
            name=pending.full_name,
            otp=otp,
            registration_token=payload.token,
            role_name=pending.role_name,
        )
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="The verification email could not be delivered. Please try again after 60 seconds."
        )

    return {"success": True, "message": "A new verification code has been sent."}


@router.post("/registrations/complete", status_code=status.HTTP_201_CREATED)
def complete_registration(
    payload: RegistrationComplete,
    request: Request,
    db: Session = Depends(get_db),
):
    digest = registration_token_digest(payload.token)

    pending = db.query(PendingRegistration).filter(
        PendingRegistration.registration_token_hash == digest
    ).with_for_update().first()

    if not pending:
        raise HTTPException(status_code=400, detail="Invalid registration link.")

    now = datetime.now(timezone.utc)

    if _utc(pending.expires_at) <= now:
        raise HTTPException(status_code=400, detail="Registration link has expired.")

    if not pending.verified_at:
        raise HTTPException(status_code=403, detail="Verify your email before creating your account.")

    # Serialize first Super Admin creation across PostgreSQL workers.
    if pending.role_name == "super_admin" and db.bind.dialect.name == "postgresql":
        db.execute(
            text("SELECT pg_advisory_xact_lock(:lock_key)"),
            {"lock_key": 731904202701},
        )
        db.expire_all()
        pending = db.query(PendingRegistration).filter(
            PendingRegistration.registration_token_hash == digest
        ).first()

        if not pending or not pending.verified_at or _utc(pending.expires_at) <= now:
            raise HTTPException(status_code=400, detail="Registration is no longer valid.")

    if pending.role_name == "super_admin":
        existing_super_admin = db.query(User.id).filter(
            User.role_name == "super_admin"
        ).first()
        if existing_super_admin:
            raise HTTPException(status_code=409, detail="Initial Super Admin setup has already been completed.")

    if pending.role_name in ("organization_admin", "sales_counter"):
        organization = db.query(Organization).filter(
            Organization.id == pending.organization_id,
            Organization.is_active.is_(True),
        ).first()

        if not organization:
            raise HTTPException(
                status_code=409,
                detail="The organization is no longer active. Contact your administrator."
            )

    if db.query(User.id).filter(User.email == pending.email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    login_id = None
    if pending.role_name == "sales_counter":
        login_id = "SC-" + uuid4().hex[:10].upper()

    user = User(
        organization_id=pending.organization_id,
        full_name=pending.full_name,
        email=pending.email,
        login_id=login_id,
        phone=pending.phone,
        hashed_password=hash_password(payload.password),
        role_name=pending.role_name,
        is_active=True,
        is_verified=True,
    )

    try:
        db.add(user)
        db.flush()

        db.add(AuthAuditLog(
            user_id=user.id,
            user_name=user.full_name,
            user_email=user.email,
            user_role=user.role_name,
            event_type="register",
            ip_address=request.client.host if request.client else None,
            user_agent=request.headers.get("user-agent", "")[:500] or None,
        ))

        db.delete(pending)
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Account could not be created because an email or login ID is already in use."
        )
    except Exception:
        db.rollback()
        raise

    return {
        "success": True,
        "message": "Your STOCK-AURA account has been created successfully.",
        "user_id": user.id,
        "email": user.email,
        "login_id": user.login_id,
        "role_name": user.role_name,
        "is_verified": user.is_verified,
    }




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
