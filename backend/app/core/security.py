import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from jose import jwt, JWTError
from fastapi import HTTPException, status
from fastapi.security import HTTPBearer

from app.core.config import settings

ALGORITHM = "HS256"
bearer_scheme = HTTPBearer(auto_error=False)
ITERATIONS = 600000


def get_secret_key():
    key = settings.SECRET_KEY

    if not key or key == "CHANGE_THIS_TO_A_LONG_RANDOM_SECRET" or len(key) < 32:
        raise RuntimeError(
            "Set SECRET_KEY to a random secret of at least 32 characters in backend/.env"
        )

    return key


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    hashed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        ITERATIONS,
    ).hex()

    return f"pbkdf2_sha256${ITERATIONS}${salt}${hashed}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, stored_hash = encoded.split("$")

        if algorithm != "pbkdf2_sha256":
            return False

        calculated = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iterations),
        ).hex()

        return hmac.compare_digest(calculated, stored_hash)
    except (ValueError, TypeError):
        return False


def create_access_token(user):
    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(user.id),
        "role": user.role_name,
        "organization_id": user.organization_id,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }

    return jwt.encode(payload, get_secret_key(), algorithm=ALGORITHM)


def decode_access_token(token: str):
    try:
        return jwt.decode(
            token,
            get_secret_key(),
            algorithms=[ALGORITHM],
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )
