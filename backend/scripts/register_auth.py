from pathlib import Path

path = Path("app/main.py")
content = path.read_text(encoding="utf-8-sig")

if "from app.routers import auth" not in content:
    content = content.replace(
        "from app.routers import organizations, categories, products",
        "from app.routers import organizations, categories, products, auth"
    )

if 'app.include_router(auth.router, prefix="/api/v1")' not in content:
    content = content.replace(
        'app.include_router(products.router, prefix="/api/v1")',
        'app.include_router(products.router, prefix="/api/v1")\napp.include_router(auth.router, prefix="/api/v1")'
    )

path.write_text(content, encoding="utf-8")
print("Authentication router registered.")
