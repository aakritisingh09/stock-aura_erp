import hashlib
import hmac
from decimal import Decimal
from uuid import uuid4

import razorpay

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import require_roles, get_user_organization_id
from app.db.session import get_db
from app.models.sale import Sale
from app.models.payment_attempt import PaymentAttempt
from app.models.user import User


router = APIRouter(prefix="/payments", tags=["Payments"])

PAYMENT_ROLES = require_roles(
    "super_admin",
    "organization_admin",
    "sales_counter"
)


class CreateOrderRequest(BaseModel):
    sale_id: int = Field(gt=0)


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str = Field(min_length=1, max_length=100)
    razorpay_payment_id: str = Field(min_length=1, max_length=100)
    razorpay_signature: str = Field(min_length=1, max_length=256)


class FailedPaymentRequest(BaseModel):
    razorpay_order_id: str = Field(min_length=1, max_length=100)


def get_razorpay_client():
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(
            status_code=500,
            detail="Razorpay is not configured on the server."
        )

    return razorpay.Client(
        auth=(
            settings.RAZORPAY_KEY_ID,
            settings.RAZORPAY_KEY_SECRET
        )
    )


def check_attempt_access(attempt, user):
    organization_id = get_user_organization_id(
        user,
        attempt.organization_id
    )

    if organization_id != attempt.organization_id:
        raise HTTPException(status_code=403, detail="Access denied.")


@router.post("/create-order")
def create_payment_order(
    payload: CreateOrderRequest,
    db: Session = Depends(get_db),
    user: User = Depends(PAYMENT_ROLES)
):
    sale = db.query(Sale).filter(
        Sale.id == payload.sale_id
    ).first()

    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found.")

    organization_id = get_user_organization_id(
        user,
        sale.organization_id
    )

    if organization_id != sale.organization_id:
        raise HTTPException(status_code=403, detail="Access denied.")

    if sale.payment_status == "paid":
        raise HTTPException(
            status_code=400,
            detail="This sale has already been paid."
        )

    if sale.payment_status != "unpaid":
        raise HTTPException(
            status_code=400,
            detail="Only unpaid sales can be paid through Razorpay."
        )

    amount_paise = int(
        (Decimal(str(sale.total_amount)) * 100).quantize(Decimal("1"))
    )

    if amount_paise < 100:
        raise HTTPException(
            status_code=400,
            detail="Payment amount must be at least INR 1."
        )

    client = get_razorpay_client()

    try:
        order = client.order.create(
            data={
                "amount": amount_paise,
                "currency": "INR",
                "receipt": f"sale-{sale.id}-{uuid4().hex[:8]}",
                "notes": {
                    "sale_id": str(sale.id),
                    "organization_id": str(sale.organization_id)
                }
            }
        )
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to create Razorpay order. Please try again."
        )

    attempt = PaymentAttempt(
        sale_id=sale.id,
        organization_id=sale.organization_id,
        razorpay_order_id=order["id"],
        amount=amount_paise,
        currency="INR",
        status="created"
    )

    try:
        sale.payment_method = "Razorpay"
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to save payment order."
        )

    return {
        "key_id": settings.RAZORPAY_KEY_ID,
        "order_id": order["id"],
        "amount": amount_paise,
        "currency": "INR",
        "sale_id": sale.id,
        "attempt_id": attempt.id
    }


@router.post("/verify")
def verify_payment(
    payload: VerifyPaymentRequest,
    db: Session = Depends(get_db),
    user: User = Depends(PAYMENT_ROLES)
):
    attempt = db.query(PaymentAttempt).filter(
        PaymentAttempt.razorpay_order_id == payload.razorpay_order_id
    ).first()

    if not attempt:
        raise HTTPException(
            status_code=404,
            detail="Payment order not found."
        )

    check_attempt_access(attempt, user)

    if not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(
            status_code=500,
            detail="Razorpay is not configured on the server."
        )

    message = (
        f"{payload.razorpay_order_id}|{payload.razorpay_payment_id}"
    )

    expected_signature = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"),
        message.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(
        expected_signature,
        payload.razorpay_signature
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid Razorpay payment signature."
        )

    sale = db.query(Sale).filter(
        Sale.id == attempt.sale_id
    ).first()

    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found.")

    if sale.payment_status == "paid":
        if attempt.razorpay_payment_id == payload.razorpay_payment_id:
            return {
                "success": True,
                "message": "Payment already verified.",
                "sale_id": sale.id,
                "payment_status": sale.payment_status
            }

        raise HTTPException(
            status_code=400,
            detail="This sale has already been paid."
        )

    if attempt.amount != int(
        (Decimal(str(sale.total_amount)) * 100).quantize(Decimal("1"))
    ):
        raise HTTPException(
            status_code=400,
            detail="Payment amount does not match the sale."
        )

    try:
        attempt.razorpay_payment_id = payload.razorpay_payment_id
        attempt.status = "paid"

        sale.payment_status = "paid"
        sale.payment_method = "Razorpay"

        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to update payment status."
        )

    return {
        "success": True,
        "message": "Payment verified successfully.",
        "sale_id": sale.id,
        "payment_status": sale.payment_status
    }


@router.post("/failed")
def mark_payment_failed(
    payload: FailedPaymentRequest,
    db: Session = Depends(get_db),
    user: User = Depends(PAYMENT_ROLES)
):
    attempt = db.query(PaymentAttempt).filter(
        PaymentAttempt.razorpay_order_id == payload.razorpay_order_id
    ).first()

    if not attempt:
        raise HTTPException(
            status_code=404,
            detail="Payment order not found."
        )

    check_attempt_access(attempt, user)

    if attempt.status != "paid":
        attempt.status = "failed"
        db.commit()

    return {
        "success": True,
        "message": "Payment failure recorded."
    }
