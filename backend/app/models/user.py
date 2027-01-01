
from sqlalchemy import (
    Column, Integer, String, Boolean, DateTime, ForeignKey,
    CheckConstraint, Index, func,
)
from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    __table_args__ = (
        CheckConstraint(
            "role_name IN ('super_admin', 'organization_admin', 'sales_counter')",
            name="ck_users_role_name",
        ),
        Index("ix_users_organization_role", "organization_id", "role_name"),
    )

    id = Column(Integer, primary_key=True, index=True)

    organization_id = Column(
        Integer,
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )

    full_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=True, unique=True, index=True)
    login_id = Column(String(50), nullable=True, unique=True, index=True)
    phone = Column(String(30), nullable=True)

    hashed_password = Column(String(255), nullable=False)
    role_name = Column(String(30), nullable=False, default="organization_admin")

    is_active = Column(Boolean, nullable=False, default=True)
    is_verified = Column(Boolean, nullable=False, default=False)

    last_login_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


# Prevent duplicate email addresses regardless of letter casing.
Index("uq_users_email_lower", func.lower(User.email), unique=True)
