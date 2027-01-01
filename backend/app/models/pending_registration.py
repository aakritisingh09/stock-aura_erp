from sqlalchemy import (
    Column, Integer, String, DateTime, ForeignKey,
    CheckConstraint, Index, func,
)
from app.db.base import Base


class PendingRegistration(Base):
    __tablename__ = "pending_registrations"

    __table_args__ = (
        CheckConstraint(
            "role_name IN ('super_admin', 'organization_admin', 'sales_counter')",
            name="ck_pending_registrations_role_name",
        ),
        Index("ix_pending_registrations_expires_at", "expires_at"),
    )

    id = Column(Integer, primary_key=True, index=True)

    organization_id = Column(
        Integer,
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )

    full_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    phone = Column(String(30), nullable=True)
    role_name = Column(String(30), nullable=False)

    registration_token_hash = Column(String(64), nullable=False, unique=True)
    otp_hash = Column(String(64), nullable=False)

    expires_at = Column(DateTime(timezone=True), nullable=False)
    otp_expires_at = Column(DateTime(timezone=True), nullable=False)
    last_sent_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)

    verified_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
