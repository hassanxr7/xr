"""give every existing size a SKU (if it had none) and a Rio QR code

Revision ID: 0010
Revises: 0009
"""
from alembic import op
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

revision = '0010'
down_revision = '0009'
branch_labels = None
depends_on = None


def upgrade() -> None:
    from rio import codes
    from rio.models import Product

    db = Session(bind=op.get_bind())
    for p in db.scalars(select(Product).options(selectinload(Product.variants))).all():
        codes.ensure_item_codes(db, p, None)
    db.flush()


def downgrade() -> None:
    pass  # SKUs and labels people may have printed are kept
