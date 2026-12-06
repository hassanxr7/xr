"""partner applications and replies

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'partner_applications',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('kind', sa.String(20), nullable=False),
        sa.Column('company', sa.String(160), nullable=False),
        sa.Column('contact_name', sa.String(120), nullable=False),
        sa.Column('email', sa.String(190), nullable=False),
        sa.Column('phone', sa.String(40), nullable=False, server_default=''),
        sa.Column('country', sa.String(80), nullable=False),
        sa.Column('city', sa.String(80), nullable=False, server_default=''),
        sa.Column('website', sa.String(200), nullable=False, server_default=''),
        sa.Column('message', sa.Text(), nullable=False, server_default=''),
        sa.Column('status', sa.String(20), nullable=False, server_default='new'),
        sa.Column('lang', sa.String(2), nullable=False, server_default='en'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        'partner_messages',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('application_id', sa.Integer(), sa.ForeignKey('partner_applications.id', ondelete='CASCADE'), nullable=False),
        sa.Column('staff_id', sa.Integer(), sa.ForeignKey('staff.id', ondelete='SET NULL'), nullable=True),
        sa.Column('staff_name', sa.String(120), nullable=False, server_default=''),
        sa.Column('subject', sa.String(200), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('sent', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('error', sa.String(300), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_partner_messages_application_id', 'partner_messages', ['application_id'])


def downgrade() -> None:
    op.drop_table('partner_messages')
    op.drop_table('partner_applications')
