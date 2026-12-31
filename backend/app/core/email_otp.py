import hashlib
import hmac
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from fastapi import HTTPException
from app.core.config import settings


def otp_digest(otp: str) -> str:
    return hashlib.sha256(
        f"{settings.SECRET_KEY}:{otp}".encode()
    ).hexdigest()


def send_admin_otp(email: str, name: str, otp: str):
    required = [
        settings.SMTP_HOST,
        settings.SMTP_USERNAME,
        settings.SMTP_PASSWORD,
        settings.SMTP_FROM_EMAIL,
    ]
    if not all(required):
        raise HTTPException(
            status_code=503,
            detail="Email service is not configured. Configure SMTP settings first."
        )

    message = EmailMessage()
    message["Subject"] = "STOCK-AURA - Verify administrator email"
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = email
    message.set_content(
        f"""Hello {name},

Your STOCK-AURA email verification code is: {otp}

This code expires in 5 minutes. Do not share it with anyone.

If you did not expect this email, please contact your system administrator.
"""
    )

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(message)
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Could not send verification email. Check SMTP configuration."
        )


def generate_otp():
    return f"{secrets.randbelow(1_000_000):06d}"


def verify_otp_hash(otp: str, stored_hash: str) -> bool:
    return hmac.compare_digest(otp_digest(otp), stored_hash)
