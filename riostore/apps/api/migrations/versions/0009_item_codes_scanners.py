"""item codes (SKU, barcode, Rio QR all pointing at one size), phone scanners paired with a till, scans

Revision ID: 0009
Revises: 0008
"""
from alembic import op
import sqlalchemy as sa

revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'item_codes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('code', sa.String(80), nullable=False),
        sa.Column('variant_id', sa.Integer(), sa.ForeignKey('variants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('kind', sa.String(10), nullable=False, server_default='barcode'),
        sa.Column('created_by_id', sa.Integer(), sa.ForeignKey('staff.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('code', name='item_codes_code_key'),
    )
    op.create_index('ix_item_codes_variant_id', 'item_codes', ['variant_id'])
    op.create_table(
        'scanner_devices',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('token_hash', sa.String(64), nullable=False, unique=True),
        sa.Column('name', sa.String(80), nullable=False, server_default=''),
        sa.Column('target', sa.String(40), nullable=False),
        sa.Column('paired_by_id', sa.Integer(), sa.ForeignKey('staff.id', ondelete='CASCADE'), nullable=False),
        sa.Column('can_manage', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('last_seen', sa.DateTime(timezone=True)),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        'scanner_pairings',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('token_hash', sa.String(64), nullable=False, unique=True),
        sa.Column('target', sa.String(40), nullable=False),
        sa.Column('staff_id', sa.Integer(), sa.ForeignKey('staff.id', ondelete='CASCADE'), nullable=False),
        sa.Column('used', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        'scan_events',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('device_id', sa.Integer(), sa.ForeignKey('scanner_devices.id', ondelete='CASCADE'), nullable=False, index=True),
        sa.Column('code', sa.String(80), nullable=False),
        sa.Column('variant_id', sa.Integer(), sa.ForeignKey('variants.id', ondelete='SET NULL'), nullable=True),
        sa.Column('mode', sa.String(10), nullable=False),
        sa.Column('acked_at', sa.DateTime(timezone=True)),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('scan_events')
    op.drop_table('scanner_pairings')
    op.drop_table('scanner_devices')
    op.drop_table('item_codes')
