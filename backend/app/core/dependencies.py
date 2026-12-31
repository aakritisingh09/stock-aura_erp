from fastapi import Depends, HTTPException
from app.models.user import User
from app.routers.auth import get_current_user


def require_roles(*allowed_roles):
    def role_dependency(user: User = Depends(get_current_user)):
        if user.role_name not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to perform this action."
            )
        return user
    return role_dependency


def get_user_organization_id(user: User, requested_id=None):
    if user.role_name == "super_admin":
        return requested_id

    if user.organization_id is None:
        raise HTTPException(status_code=403, detail="Organization assignment is missing.")

    if requested_id is not None and requested_id != user.organization_id:
        raise HTTPException(status_code=403, detail="Access to another organization is forbidden.")

    return user.organization_id
