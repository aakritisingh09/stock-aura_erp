import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.routers import auth
from app.db.base import Base
from app.models import User, PendingRegistration, AuthAuditLog
from app.core.email_otp import registration_token_digest, otp_digest
from app.core.security import verify_password


@pytest.fixture
def isolated_app():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    Base.metadata.create_all(bind=engine)

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[auth.get_db] = override_get_db
    client = TestClient(app)

    yield client, TestingSessionLocal

    client.close()
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_super_admin_registration_end_to_end(isolated_app, monkeypatch):
    client, SessionLocal = isolated_app
    delivered = {}

    def fake_send_registration_otp(**kwargs):
        delivered.update(kwargs)

    monkeypatch.setattr(
        auth,
        "send_registration_otp",
        fake_send_registration_otp,
    )

    # Start registration.
    response = client.post(
        "/api/v1/auth/bootstrap",
        json={
            "full_name": "Test Super Admin",
            "email": "test.superadmin@example.test",
        },
    )

    assert response.status_code == 202, response.text
    assert response.json()["success"] is True
    assert delivered["email"] == "test.superadmin@example.test"

    token = delivered["registration_token"]
    otp = delivered["otp"]

    # Confirm that only hashes are stored.
    with SessionLocal() as db:
        pending = db.query(PendingRegistration).filter_by(
            email="test.superadmin@example.test"
        ).one()

        assert pending.registration_token_hash == registration_token_digest(token)
        assert pending.registration_token_hash != token
        assert pending.otp_hash == otp_digest(otp)
        assert pending.otp_hash != otp
        assert db.query(User).count() == 0

    # Password setup must be blocked before OTP verification.
    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={"token": token, "password": "SecureTestPassword123!"},
    )
    assert response.status_code == 403

    # Verify the email.
    response = client.post(
        "/api/v1/auth/registrations/verify-otp",
        json={"token": token, "otp": otp},
    )

    assert response.status_code == 200, response.text
    assert response.json()["is_verified"] is True

    # Complete registration.
    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={"token": token, "password": "SecureTestPassword123!"},
        headers={"User-Agent": "STOCK-AURA-Isolated-Test"},
    )

    assert response.status_code == 201, response.text
    assert response.json()["success"] is True

    # Verify account, password hash, pending cleanup, and audit record.
    with SessionLocal() as db:
        user = db.query(User).filter_by(
            email="test.superadmin@example.test"
        ).one()

        assert user.role_name == "super_admin"
        assert user.is_active is True
        assert user.is_verified is True
        assert user.hashed_password != "SecureTestPassword123!"
        assert verify_password(
            "SecureTestPassword123!",
            user.hashed_password,
        )

        assert db.query(PendingRegistration).filter_by(
            email="test.superadmin@example.test"
        ).count() == 0

        audit = db.query(AuthAuditLog).filter_by(
            user_id=user.id,
            event_type="register",
        ).one()

        assert audit.user_email == user.email
        assert audit.user_role == "super_admin"
        assert audit.user_agent == "STOCK-AURA-Isolated-Test"

        print("PASSED: Registration email was mocked")
        print("PASSED: Registration token and OTP are stored as hashes")
        print("PASSED: Completion blocked before email verification")
        print("PASSED: OTP verification")
        print("PASSED: Super Admin account creation")
        print("PASSED: Password hashing and verification")
        print("PASSED: Pending registration cleanup")
        print("PASSED: Registration audit event")

def _start_test_registration(client, monkeypatch, delivered):
    def fake_send_registration_otp(**kwargs):
        delivered.update(kwargs)

    monkeypatch.setattr(
        auth,
        "send_registration_otp",
        fake_send_registration_otp,
    )

    response = client.post(
        "/api/v1/auth/bootstrap",
        json={
            "full_name": "Security Test Admin",
            "email": "security.test@example.test",
        },
    )
    assert response.status_code == 202, response.text
    return delivered["registration_token"], delivered["otp"]


def test_registration_rejects_wrong_otp_after_five_attempts(isolated_app, monkeypatch):
    client, SessionLocal = isolated_app
    delivered = {}
    token, correct_otp = _start_test_registration(
        client, monkeypatch, delivered
    )

    wrong_otp = "999999" if correct_otp != "999999" else "000000"

    for attempt in range(5):
        response = client.post(
            "/api/v1/auth/registrations/verify-otp",
            json={"token": token, "otp": wrong_otp},
        )
        assert response.status_code == 400, (
            f"Attempt {attempt + 1}: {response.text}"
        )

    with SessionLocal() as db:
        pending = db.query(PendingRegistration).one()
        assert pending.attempts == 5

    response = client.post(
        "/api/v1/auth/registrations/verify-otp",
        json={"token": token, "otp": correct_otp},
    )
    assert response.status_code == 429

    with SessionLocal() as db:
        assert db.query(User).count() == 0

    print("PASSED: Five incorrect OTP attempts are recorded")
    print("PASSED: Further verification is blocked after five attempts")


def test_registration_rejects_expired_otp(isolated_app, monkeypatch):
    from datetime import datetime, timedelta, timezone

    client, SessionLocal = isolated_app
    delivered = {}
    token, otp = _start_test_registration(
        client, monkeypatch, delivered
    )

    with SessionLocal() as db:
        pending = db.query(PendingRegistration).one()
        pending.otp_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    response = client.post(
        "/api/v1/auth/registrations/verify-otp",
        json={"token": token, "otp": otp},
    )

    assert response.status_code == 400
    assert "expired" in response.json()["detail"].lower()

    with SessionLocal() as db:
        assert db.query(PendingRegistration).one().verified_at is None
        assert db.query(User).count() == 0

    print("PASSED: Expired OTP is rejected")


def test_registration_resend_cooldown_and_reset(isolated_app, monkeypatch):
    from datetime import datetime, timedelta, timezone

    client, SessionLocal = isolated_app
    delivered = {}
    token, original_otp = _start_test_registration(
        client, monkeypatch, delivered
    )

    # Immediate resend must be blocked by the 60-second cooldown.
    response = client.post(
        "/api/v1/auth/registrations/resend-otp",
        json={"token": token},
    )
    assert response.status_code == 429
    assert len(delivered) == 5

    # Simulate the passage of time and existing failed attempts.
    with SessionLocal() as db:
        pending = db.query(PendingRegistration).one()
        pending.last_sent_at = datetime.now(timezone.utc) - timedelta(seconds=61)
        pending.attempts = 2
        db.commit()

    response = client.post(
        "/api/v1/auth/registrations/resend-otp",
        json={"token": token},
    )
    assert response.status_code == 200, response.text

    assert delivered["otp"] != original_otp

    with SessionLocal() as db:
        pending = db.query(PendingRegistration).one()
        assert pending.attempts == 0
        assert pending.otp_hash == otp_digest(delivered["otp"])

    print("PASSED: OTP resend cooldown blocks immediate requests")
    print("PASSED: Resend succeeds after cooldown")
    print("PASSED: Resend resets failed-attempt counter")


def test_registration_rejects_invalid_token(isolated_app):
    client, SessionLocal = isolated_app

    response = client.post(
        "/api/v1/auth/registrations/verify-otp",
        json={"token": "invalid-registration-token", "otp": "123456"},
    )
    assert response.status_code == 400

    response = client.post(
        "/api/v1/auth/registrations/resend-otp",
        json={"token": "invalid-registration-token"},
    )
    assert response.status_code == 400

    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={
            "token": "invalid-registration-token",
            "password": "SecureTestPassword123!",
        },
    )
    assert response.status_code == 400

    with SessionLocal() as db:
        assert db.query(User).count() == 0
        assert db.query(PendingRegistration).count() == 0

    print("PASSED: Invalid registration tokens are rejected by all public registration endpoints")
from datetime import datetime, timedelta, timezone

from app.models import Organization


def _create_verified_pending_registration(
    SessionLocal,
    *,
    email,
    role_name,
    organization_id,
):
    token = f"isolated-test-token-{email}"
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        pending = PendingRegistration(
            organization_id=organization_id,
            full_name="Role Test User",
            email=email,
            phone="9876543210",
            role_name=role_name,
            registration_token_hash=registration_token_digest(token),
            otp_hash=otp_digest("123456"),
            expires_at=now + timedelta(hours=1),
            otp_expires_at=now + timedelta(minutes=5),
            last_sent_at=now,
            attempts=0,
            verified_at=now,
        )
        db.add(pending)
        db.commit()

    return token


def test_sales_counter_registration_generates_login_id(isolated_app):
    client, SessionLocal = isolated_app

    with SessionLocal() as db:
        organization = Organization(
            name="Isolated Test Organization",
            code="TEST-ORG-001",
            business_type="general",
            is_active=True,
        )
        db.add(organization)
        db.commit()
        db.refresh(organization)
        organization_id = organization.id

    token = _create_verified_pending_registration(
        SessionLocal,
        email="sales.counter@example.test",
        role_name="sales_counter",
        organization_id=organization_id,
    )

    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={
            "token": token,
            "password": "SecureSalesPassword123!",
        },
    )

    assert response.status_code == 201, response.text

    result = response.json()
    assert result["success"] is True
    assert result["role_name"] == "sales_counter"
    assert result["login_id"].startswith("SC-")
    assert len(result["login_id"]) == 13

    with SessionLocal() as db:
        user = db.query(User).filter_by(
            email="sales.counter@example.test"
        ).one()

        assert user.login_id == result["login_id"]
        assert user.organization_id == organization_id
        assert user.is_active is True
        assert user.is_verified is True

        assert db.query(AuthAuditLog).filter_by(
            user_id=user.id,
            event_type="register",
        ).count() == 1

        assert db.query(PendingRegistration).filter_by(
            email="sales.counter@example.test"
        ).count() == 0

    print("PASSED: Sales Counter registration")
    print("PASSED: Generated SC login ID")
    print("PASSED: Organization association")
    print("PASSED: Sales Counter registration audit")


def test_registration_rejected_for_inactive_organization(isolated_app):
    client, SessionLocal = isolated_app

    with SessionLocal() as db:
        organization = Organization(
            name="Inactive Test Organization",
            code="TEST-ORG-002",
            business_type="general",
            is_active=False,
        )
        db.add(organization)
        db.commit()
        db.refresh(organization)
        organization_id = organization.id

    token = _create_verified_pending_registration(
        SessionLocal,
        email="inactive.org.user@example.test",
        role_name="sales_counter",
        organization_id=organization_id,
    )

    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={
            "token": token,
            "password": "SecureSalesPassword123!",
        },
    )

    assert response.status_code == 409
    assert "no longer active" in response.json()["detail"].lower()

    with SessionLocal() as db:
        assert db.query(User).filter_by(
            email="inactive.org.user@example.test"
        ).count() == 0

        assert db.query(PendingRegistration).filter_by(
            email="inactive.org.user@example.test"
        ).count() == 1

        assert db.query(AuthAuditLog).count() == 0

    print("PASSED: Inactive organization registration is rejected")
    print("PASSED: No account or audit record created")
    print("PASSED: Pending registration remains available")

def test_organization_admin_registration(isolated_app):
    client, SessionLocal = isolated_app

    with SessionLocal() as db:
        organization = Organization(
            name="Admin Test Organization",
            code="TEST-ORG-003",
            business_type="general",
            is_active=True,
        )
        db.add(organization)
        db.commit()
        db.refresh(organization)
        organization_id = organization.id

    token = _create_verified_pending_registration(
        SessionLocal,
        email="organization.admin@example.test",
        role_name="organization_admin",
        organization_id=organization_id,
    )

    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={
            "token": token,
            "password": "SecureAdminPassword123!",
        },
    )

    assert response.status_code == 201, response.text
    assert response.json()["role_name"] == "organization_admin"

    with SessionLocal() as db:
        user = db.query(User).filter_by(
            email="organization.admin@example.test"
        ).one()

        assert user.organization_id == organization_id
        assert user.is_verified is True
        assert user.is_active is True
        assert user.login_id is None

        assert db.query(AuthAuditLog).filter_by(
            user_id=user.id,
            event_type="register",
        ).count() == 1

    print("PASSED: Organization Admin registration")
    print("PASSED: Organization association and audit")


def test_duplicate_email_rejected_case_insensitively(isolated_app, monkeypatch):
    client, SessionLocal = isolated_app

    with SessionLocal() as db:
        existing = User(
            full_name="Existing User",
            email="duplicate@example.test",
            hashed_password="existing-test-hash",
            role_name="super_admin",
            is_active=True,
            is_verified=True,
        )
        db.add(existing)
        db.commit()

    delivered = {}

    def fake_send_registration_otp(**kwargs):
        delivered.update(kwargs)

    monkeypatch.setattr(
        auth,
        "send_registration_otp",
        fake_send_registration_otp,
    )

    response = client.post(
        "/api/v1/auth/bootstrap",
        json={
            "full_name": "Duplicate User",
            "email": "DUPLICATE@example.test",
        },
    )

    assert response.status_code == 409

    with SessionLocal() as db:
        assert db.query(User).count() == 1
        assert db.query(PendingRegistration).count() == 0

    assert delivered == {}

    print("PASSED: Case-insensitive duplicate email rejected")
    print("PASSED: No duplicate pending registration created")


def test_second_super_admin_bootstrap_is_rejected(isolated_app, monkeypatch):
    client, SessionLocal = isolated_app
    delivered = {}

    token, otp = _start_test_registration(
        client,
        monkeypatch,
        delivered,
    )

    response = client.post(
        "/api/v1/auth/registrations/verify-otp",
        json={"token": token, "otp": otp},
    )
    assert response.status_code == 200

    response = client.post(
        "/api/v1/auth/registrations/complete",
        json={
            "token": token,
            "password": "SecureFirstAdminPassword123!",
        },
    )
    assert response.status_code == 201

    response = client.post(
        "/api/v1/auth/bootstrap",
        json={
            "full_name": "Second Super Admin",
            "email": "second.superadmin@example.test",
        },
    )

    assert response.status_code == 409

    with SessionLocal() as db:
        assert db.query(User).filter_by(
            role_name="super_admin"
        ).count() == 1

        assert db.query(PendingRegistration).count() == 0

    print("PASSED: Second Super Admin bootstrap rejected")
    print("PASSED: Only one Super Admin account exists")
