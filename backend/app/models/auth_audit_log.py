from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, func
from app.db.base import Base


class AuthAuditLog(Base):
    __tablename__ = "auth_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    user_name = Column(String(150), nullable=False)
    user_email = Column(String(255), nullable=True)
    user_role = Column(String(30), nullable=False)
    event_type = Column(String(20), nullable=False, index=True)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(String(500), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
