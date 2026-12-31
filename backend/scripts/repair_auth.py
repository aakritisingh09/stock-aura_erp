from pathlib import Path
import secrets
import re

path = Path(".env")
content = path.read_text(encoding="utf-8-sig") if path.exists() else ""

secret = secrets.token_urlsafe(48)

if re.search(r"(?m)^SECRET_KEY=.*$", content):
    content = re.sub(r"(?m)^SECRET_KEY=.*$", f"SECRET_KEY={secret}", content)
else:
    content = content.rstrip() + f"\nSECRET_KEY={secret}\n"

path.write_text(content.lstrip("\n"), encoding="utf-8")
print("Valid JWT secret saved.")
