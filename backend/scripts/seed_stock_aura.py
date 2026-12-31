import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from pathlib import Path
from decimal import Decimal
import csv
import secrets

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import engine, SessionLocal
from app.core.security import hash_password
from app.models.organization import Organization
from app.models.category import Category
from app.models.product import Product
from app.models.user import User

# --------------------------------------------------
# 1. SAFE DATABASE MIGRATION
# --------------------------------------------------

with engine.begin() as conn:
    conn.execute(text("""
        ALTER TABLE organizations
        ADD COLUMN IF NOT EXISTS business_type VARCHAR(50)
        NOT NULL DEFAULT 'general'
    """))

    conn.execute(text("""
        ALTER TABLE products
        ADD COLUMN IF NOT EXISTS emoji VARCHAR(16)
        NOT NULL DEFAULT '📦'
    """))

print("Database migration completed.")

# --------------------------------------------------
# 2. SHOP CATALOG TEMPLATES
# Each category has four products.
# --------------------------------------------------

CATALOG = {
    "fashion": {
        "Women Wear": [
            ("Cotton Kurti", "👗", 350, 699, 35),
            ("Designer Saree", "🥻", 850, 1599, 20),
            ("Women's Top", "👚", 250, 499, 40),
            ("Denim Jeans", "👖", 550, 999, 25),
        ],
        "Men Wear": [
            ("Casual Shirt", "👔", 450, 899, 30),
            ("Men's T-Shirt", "👕", 220, 449, 50),
            ("Formal Trousers", "👖", 650, 1199, 20),
            ("Cotton Kurta", "🥻", 500, 999, 25),
        ],
        "Footwear": [
            ("Running Shoes", "👟", 900, 1799, 20),
            ("Casual Sneakers", "👟", 750, 1499, 25),
            ("Women's Sandals", "🩴", 350, 699, 30),
            ("Formal Shoes", "👞", 1100, 2199, 15),
        ],
        "Accessories": [
            ("Leather Handbag", "👜", 700, 1399, 15),
            ("Wrist Watch", "⌚", 850, 1699, 20),
            ("Fashion Sunglasses", "🕶️", 250, 599, 35),
            ("Wallet", "👛", 300, 649, 30),
        ],
    },

    "grocery": {
        "Fruits & Vegetables": [
            ("Fresh Apples", "🍎", 90, 130, 100),
            ("Bananas", "🍌", 30, 50, 100),
            ("Tomatoes", "🍅", 25, 40, 100),
            ("Potatoes", "🥔", 20, 35, 100),
        ],
        "Staples & Grains": [
            ("Basmati Rice 1kg", "🍚", 65, 95, 60),
            ("Wheat Flour 1kg", "🌾", 28, 42, 70),
            ("Toor Dal 1kg", "🫘", 100, 145, 50),
            ("Sugar 1kg", "🍬", 38, 50, 60),
        ],
        "Dairy & Bakery": [
            ("Milk 1L", "🥛", 50, 60, 60),
            ("Butter 100g", "🧈", 42, 55, 35),
            ("Bread", "🍞", 25, 40, 30),
            ("Cheese 200g", "🧀", 85, 115, 25),
        ],
        "Snacks & Beverages": [
            ("Potato Chips", "🥔", 10, 20, 100),
            ("Chocolate Bar", "🍫", 20, 35, 60),
            ("Orange Juice", "🧃", 35, 55, 40),
            ("Green Tea", "🍵", 90, 140, 25),
        ],
    },

    "electronics": {
        "Mobiles & Tablets": [
            ("Android Smartphone", "📱", 8500, 10999, 12),
            ("Tablet 10 Inch", "📱", 9500, 12999, 8),
            ("Phone Case", "📱", 80, 199, 50),
            ("Screen Protector", "🛡️", 40, 99, 60),
        ],
        "Computers & Laptops": [
            ("Business Laptop", "💻", 32000, 38999, 8),
            ("Wireless Mouse", "🖱️", 250, 499, 30),
            ("Mechanical Keyboard", "⌨️", 900, 1499, 20),
            ("Laptop Stand", "💻", 450, 799, 20),
        ],
        "Audio Devices": [
            ("Bluetooth Headphones", "🎧", 850, 1499, 20),
            ("Wireless Earbuds", "🎧", 650, 1199, 25),
            ("Bluetooth Speaker", "🔊", 750, 1399, 15),
            ("Wired Earphones", "🎵", 120, 249, 40),
        ],
        "Electronic Accessories": [
            ("Fast Charger", "🔌", 250, 499, 30),
            ("USB Cable", "🔌", 70, 149, 50),
            ("Power Bank", "🔋", 600, 1099, 20),
            ("HDMI Cable", "🔗", 150, 299, 25),
        ],
    },

    "pharmacy": {
        "Personal Care": [
            ("Hand Wash", "🧴", 55, 85, 35),
            ("Face Wash", "🧼", 90, 145, 25),
            ("Toothpaste", "🪥", 45, 75, 40),
            ("Moisturizer", "🧴", 110, 179, 20),
        ],
        "First Aid": [
            ("Adhesive Bandages", "🩹", 25, 40, 50),
            ("Antiseptic Solution", "🧴", 55, 85, 25),
            ("Cotton Roll", "🩺", 30, 50, 35),
            ("Gauze Dressing", "🩹", 35, 60, 30),
        ],
        "Health Devices": [
            ("Digital Thermometer", "🌡️", 150, 249, 15),
            ("Blood Pressure Monitor", "🩺", 950, 1399, 8),
            ("Pulse Oximeter", "🫁", 650, 999, 10),
            ("Digital Weighing Scale", "⚖️", 450, 699, 12),
        ],
        "Wellness & Hygiene": [
            ("Sanitizer", "🧴", 35, 55, 40),
            ("Face Masks", "😷", 30, 50, 50),
            ("Disposable Gloves", "🧤", 45, 75, 30),
            ("Hot Water Bag", "♨️", 110, 179, 15),
        ],
    },

    "furniture": {
        "Living Room": [
            ("Three Seater Sofa", "🛋️", 12000, 17999, 5),
            ("Coffee Table", "🪑", 2200, 3499, 8),
            ("TV Unit", "📺", 4500, 6999, 6),
            ("Lounge Chair", "🪑", 3500, 5499, 5),
        ],
        "Bedroom": [
            ("Queen Bed", "🛏️", 14000, 20999, 5),
            ("Bedside Table", "🪑", 1800, 2799, 8),
            ("Wardrobe", "🚪", 9000, 13999, 5),
            ("Dressing Table", "🪞", 4500, 6999, 5),
        ],
        "Office Furniture": [
            ("Office Desk", "🪑", 4500, 6999, 8),
            ("Executive Chair", "💺", 3500, 5499, 10),
            ("Bookshelf", "📚", 2500, 3999, 7),
            ("Filing Cabinet", "🗄️", 3200, 4999, 5),
        ],
        "Home Decor": [
            ("Table Lamp", "💡", 450, 799, 15),
            ("Wall Clock", "🕒", 350, 599, 15),
            ("Decorative Vase", "🏺", 250, 449, 20),
            ("Floor Rug", "🧶", 900, 1499, 10),
        ],
    },
}

# --------------------------------------------------
# 3. FIFTY DIFFERENT SHOP ORGANIZATIONS
# --------------------------------------------------

SHOP_NAMES = {
    "fashion": [
        "Aarohi Fashion House", "Urban Loom Boutique",
        "Style Avenue Store", "Royal Threads Fashion",
        "Vastra Collection", "The Modern Wardrobe",
        "Elegance Fashion Hub", "Trend Basket",
        "Classic Attire Studio", "The Style Gallery",
    ],
    "grocery": [
        "FreshKart Supermarket", "Daily Harvest Grocery",
        "Green Basket Mart", "Nature's Pantry",
        "Daily Needs Store", "Fresh Fields Market",
        "Family Grocery Hub", "Value Basket Store",
        "Harvest Corner", "Everyday Essentials Mart",
    ],
    "electronics": [
        "TechNova Electronics", "Digital World Store",
        "Gadget Galaxy", "NextGen Electronics",
        "SmartTech Hub", "Pixel Point Electronics",
        "Future Devices Store", "ElectroMart",
        "The Gadget House", "Circuit City Store",
    ],
    "pharmacy": [
        "WellCare Pharmacy", "MediPlus Health Store",
        "LifeLine Medicals", "CareFirst Pharmacy",
        "HealthyLife Medical Store", "MedZone Pharmacy",
        "CityCare Wellness", "Prime Health Pharmacy",
        "TrustMed Medicals", "VitalCare Store",
    ],
    "furniture": [
        "WoodCraft Furniture", "Comfort Living Studio",
        "HomeNest Furniture", "Urban Wood Gallery",
        "DreamSpace Furnishings", "Classic Home Interiors",
        "Royal Furniture House", "Cozy Corner Furniture",
        "Modern Living Gallery", "Oak & Olive Furniture",
    ],
}

LOCATIONS = [
    ("Indore", "Madhya Pradesh", "452001"),
    ("Bhopal", "Madhya Pradesh", "462001"),
    ("Ujjain", "Madhya Pradesh", "456001"),
    ("Pune", "Maharashtra", "411001"),
    ("Mumbai", "Maharashtra", "400001"),
    ("Jaipur", "Rajasthan", "302001"),
    ("Ahmedabad", "Gujarat", "380001"),
    ("New Delhi", "Delhi", "110001"),
    ("Lucknow", "Uttar Pradesh", "226001"),
    ("Hyderabad", "Telangana", "500001"),
]

TYPE_CODES = {
    "fashion": "FAS",
    "grocery": "GRO",
    "electronics": "ELE",
    "pharmacy": "PHA",
    "furniture": "FUR",
}

# --------------------------------------------------
# 4. CREATE ORGANIZATIONS, EMPLOYEES, CATEGORIES,
#    AND PRODUCTS
# --------------------------------------------------

db: Session = SessionLocal()
new_credentials = []
created_orgs = 0
created_categories = 0
created_products = 0
created_accounts = 0

try:
    for business_type, names in SHOP_NAMES.items():
        categories = CATALOG[business_type]
        type_code = TYPE_CODES[business_type]

        for index, shop_name in enumerate(names, start=1):
            serial = (
                list(SHOP_NAMES.keys()).index(business_type) * 10
                + index
            )

            code = f"SA-{type_code}-{index:03d}"
            city, state, pincode = LOCATIONS[(serial - 1) % len(LOCATIONS)]
            slug = f"{type_code.lower()}{index:03d}"

            organization = db.query(Organization).filter(
                Organization.code == code
            ).first()

            if not organization:
                organization = Organization(
                    name=shop_name,
                    code=code,
                    business_type=business_type,
                    email=f"contact.{slug}@example.com",
                    phone=f"900000{serial:04d}",
                    address=f"Shop No. {serial}, Main Market Road",
                    city=city,
                    state=state,
                    pincode=pincode,
                    is_active=True,
                )
                db.add(organization)
                db.flush()
                created_orgs += 1
            else:
                # Update the new classification field without
                # overwriting existing organization information.
                organization.business_type = business_type

            # ADMIN AND COUNTER ACCOUNTS
            account_specs = [
                (
                    f"admin.{slug}@example.com",
                    f"{shop_name} Admin",
                    "organization_admin",
                ),
                (
                    f"counter.{slug}@example.com",
                    f"{shop_name} Counter",
                    "sales_counter",
                ),
            ]

            for email, full_name, role in account_specs:
                existing_user = db.query(User).filter(
                    User.email == email
                ).first()

                if not existing_user:
                    password = secrets.token_urlsafe(15)

                    employee = User(
                        organization_id=organization.id,
                        full_name=full_name,
                        email=email,
                        phone=None,
                        hashed_password=hash_password(password),
                        role_name=role,
                        is_active=True,
                        is_verified=True,
                    )

                    db.add(employee)
                    created_accounts += 1

                    new_credentials.append({
                        "organization": shop_name,
                        "organization_code": code,
                        "role": role,
                        "name": full_name,
                        "email": email,
                        "password": password,
                    })

            # ORGANIZATION-SPECIFIC CATEGORIES
            for category_index, (category_name, products) in enumerate(
                categories.items(), start=1
            ):
                category = db.query(Category).filter(
                    Category.organization_id == organization.id,
                    Category.name == category_name,
                ).first()

                if not category:
                    category = Category(
                        organization_id=organization.id,
                        name=category_name,
                        description=f"{category_name} for {shop_name}",
                        is_active=True,
                    )
                    db.add(category)
                    db.flush()
                    created_categories += 1

                # PRODUCTS
                for product_index, product_data in enumerate(
                    products, start=1
                ):
                    product_name, emoji, cost, selling, quantity = product_data

                    sku = (
                        f"{code}-C{category_index:02d}"
                        f"-P{product_index:02d}"
                    )

                    existing_product = db.query(Product).filter(
                        Product.organization_id == organization.id,
                        Product.sku == sku,
                    ).first()

                    if existing_product:
                        continue

                    multiplier = Decimal("1") + (
                        Decimal(serial % 7) / Decimal("100")
                    )

                    product = Product(
                        organization_id=organization.id,
                        category_id=category.id,
                        name=product_name,
                        emoji=emoji,
                        sku=sku,
                        barcode=None,
                        description=f"{emoji} {product_name} - {shop_name}",
                        unit="piece",
                        cost_price=(
                            Decimal(str(cost)) * multiplier
                        ).quantize(Decimal("0.01")),
                        selling_price=(
                            Decimal(str(selling)) * multiplier
                        ).quantize(Decimal("0.01")),
                        tax_rate=Decimal("5.00"),
                        quantity=quantity + (serial % 12),
                        reorder_level=5,
                        is_active=True,
                    )

                    db.add(product)
                    created_products += 1

    db.commit()

    # Credentials only for accounts created in this execution.
    # Never overwrite a previously existing account password.
    if new_credentials:
        credentials_path = Path(
            "seeded_shop_accounts.csv"
        ).resolve()

        with credentials_path.open(
            "w", newline="", encoding="utf-8-sig"
        ) as file:
            writer = csv.DictWriter(
                file,
                fieldnames=[
                    "organization",
                    "organization_code",
                    "role",
                    "name",
                    "email",
                    "password",
                ],
            )
            writer.writeheader()
            writer.writerows(new_credentials)
    else:
        credentials_path = None

    print("\n" + "=" * 60)
    print("STOCK-AURA SEED COMPLETED")
    print("=" * 60)
    print("New organizations:", created_orgs)
    print("New employee accounts:", created_accounts)
    print("New categories:", created_categories)
    print("New products:", created_products)

    print("\nFINAL DATABASE COUNTS:")
    print("Organizations:", db.query(Organization).count())
    print("Organization Admins:", db.query(User).filter(
        User.role_name == "organization_admin"
    ).count())
    print("Shop Counters:", db.query(User).filter(
        User.role_name == "sales_counter"
    ).count())
    print("Categories:", db.query(Category).count())
    print("Products:", db.query(Product).count())

    if credentials_path:
        print("\nNEW ACCOUNT CREDENTIALS:")
        print(credentials_path)
        print("Keep this file private. It contains employee passwords.")
    else:
        print("\nNo new accounts needed credentials.")

except Exception:
    db.rollback()
    raise
finally:
    db.close()
