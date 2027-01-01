import hashlib
import hmac
import secrets
import smtplib
import logging
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from urllib.parse import quote
from fastapi import HTTPException
from app.core.config import settings

logger = logging.getLogger(__name__)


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

def registration_token_digest(token: str) -> str:
    return hashlib.sha256(
        f"{settings.SECRET_KEY}:{token}".encode()
    ).hexdigest()


def send_registration_otp(
    email: str,
    name: str,
    otp: str,
    registration_token: str,
    role_name: str,
):
    required = [
        settings.SMTP_HOST,
        settings.SMTP_USERNAME,
        settings.SMTP_PASSWORD,
        settings.SMTP_FROM_EMAIL,
        settings.FRONTEND_URL,
    ]

    if not all(required):
        raise HTTPException(
            status_code=503,
            detail="Email service or frontend URL is not configured."
        )

    registration_url = (
        settings.FRONTEND_URL.rstrip("/")
        + "/complete-registration?token="
        + quote(registration_token, safe="")
    )

    role_labels = {
        "super_admin": "Super Administrator",
        "organization_admin": "Organization Administrator",
        "sales_counter": "Sales Counter",
    }

    role_label = role_labels.get(role_name, "STOCK-AURA User")

    message = EmailMessage()
    message["Subject"] = "STOCK-AURA - Complete your account registration"
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = email

    message.set_content(f"""Hello {name},

A {role_label} account registration has been initiated for your email address.

Your email verification code is: {otp}

The verification code expires in 5 minutes.

Complete your registration using this secure link:
{registration_url}

After verifying your email, you will be asked to create your own password.

For your security:
- Never share your verification code or registration link.
- The registration link is personal and should only be used once.
- If you did not expect this registration, do not proceed.

Regards,
STOCK-AURA
""")

    try:
        with smtplib.SMTP(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=20
        ) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()

            server.login(
                settings.SMTP_USERNAME,
                settings.SMTP_PASSWORD
            )
            server.send_message(message)

    except Exception:
        logger.exception("STOCK-AURA registration email delivery failed")
        raise HTTPException(
            status_code=502,
            detail="Could not send registration email. Check SMTP configuration."
        )
