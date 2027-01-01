
from pydantic import BaseModel, ConfigDict, Field, field_validator
import re


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=255)
    password: str

    @field_validator("identifier")
    @classmethod
    def normalize_identifier(cls, value):
        value = value.strip()
        return value.upper() if value.upper().startswith("SC-") else value.lower()


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: "UserResponse"


class UserResponse(BaseModel):
    id: int
    organization_id: int | None
    full_name: str
    email: str | None
    login_id: str | None = None
    phone: str | None
    role_name: str
    is_active: bool
    is_verified: bool

    model_config = ConfigDict(from_attributes=True)


class SuperAdminBootstrapRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(min_length=5, max_length=255)

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value):
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter your full name")
        return value

    @field_validator("email")
    @classmethod
    def normalize_bootstrap_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value


class AdminCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(min_length=5, max_length=255)
    phone: str | None = Field(default=None, max_length=30)
    organization_id: int
    role_name: str = "organization_admin"

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value):
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter the full name")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("role_name")
    @classmethod
    def validate_role(cls, value):
        if value not in ("organization_admin", "sales_counter"):
            raise ValueError("Invalid account role")
        return value


class RegistrationTokenRequest(BaseModel):
    token: str = Field(min_length=20, max_length=512)


class RegistrationOTPVerify(RegistrationTokenRequest):
    otp: str = Field(min_length=6, max_length=6, pattern=r"^[0-9]{6}$")


class RegistrationComplete(RegistrationTokenRequest):
    password: str = Field(min_length=12, max_length=128)


class AdminResponse(UserResponse):
    pass


class AdminListResponse(UserResponse):
    organization_name: str


class AdminUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    email: str | None = None
    phone: str | None = Field(default=None, max_length=30)
    organization_id: int | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        if value is None or not value.strip():
            return None

        value = value.strip().lower()

        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")

        return value


class AdminStatusUpdate(BaseModel):
    is_active: bool


class TeamMemberCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(min_length=5, max_length=255)
    phone: str | None = Field(default=None, max_length=30)

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value):
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter the full name")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value


class TeamMemberUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)


class TeamMemberPasswordUpdate(BaseModel):
    password: str = Field(min_length=12, max_length=128)
