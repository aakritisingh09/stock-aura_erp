from sqlalchemy import Column, Integer, ForeignKey, Numeric
from app.db.base import Base


class PurchaseItem(Base):
    __tablename__ = "purchase_items"

    id = Column(Integer, primary_key=True, index=True)
    purchase_id = Column(Integer, ForeignKey("purchases.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)
    unit_cost = Column(Numeric(14, 2), nullable=False)
    tax_rate = Column(Numeric(6, 2), nullable=False, default=0)
    line_total = Column(Numeric(14, 2), nullable=False)
