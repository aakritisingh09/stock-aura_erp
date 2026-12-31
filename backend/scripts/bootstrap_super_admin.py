from pathlib import Path
import sys

# Add backend root to Python import path.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

import getpass
import re

from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.session import engine, SessionLocal
from app import models
from app.models.user import User
from app.core.security import hash_password, get_secret_key


def main():
    print("\n========== STOCK-AURA | SUPER ADMIN SETUP ==========\n")

    get_secret_key()
    Base.metadata.create_all(bind=engine)

    db: Session = SessionLocal()

    try:
        existing = db.query(User).filter(
            User.role_name == "super_admin"
        ).first()

        if existing:
            print("A Super Admin already exists.")
            print("No duplicate account was created.")
            return

        full_name = input("Super Admin full name: ").strip()
        email = input("Super Admin email: ").strip().lower()

        if len(full_name) < 2:
            print("Name must contain at least 2 characters.")
            return

        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            print("Invalid email address.")
            return

        if db.query(User).filter(User.email == email).first():
            print("This email is already registered.")
            return

        password = getpass.getpass("Create password (minimum 12 characters): ")
        confirm = getpass.getpass("Confirm password: ")

        if len(password) < 12:
            print("Password must contain at least 12 characters.")
            return

        if password != confirm:
            print("Passwords do not match.")
            return

        user = User(
            organization_id=None,
            full_name=full_name,
            email=email,
            hashed_password=hash_password(password),
            role_name="super_admin",
            is_active=True,
            is_verified=True,
        )

        db.add(user)
        db.commit()
        db.refresh(user)

        print("\nSuper Admin created successfully.")
        print(f"User ID: {user.id}")
        print(f"Name: {user.full_name}")
        print(f"Email: {user.email}")
        print(f"Role: {user.role_name}")
        print("Organization: Global")

    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
