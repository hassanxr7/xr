"""partner requests, per-product size charts, phone verification codes (the features first built on the server)

Revision ID: 0008
Revises: 0007
"""
from alembic import op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    insp = sa.inspect(op.get_bind())
    tables = set(insp.get_table_names())  # the live server may already have these
    if 'partner_applications' not in tables:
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
    if 'partner_messages' not in tables:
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
    if 'product_size_charts' not in tables:
        op.create_table(
            'product_size_charts',
            sa.Column('product_id', sa.Integer(), sa.ForeignKey('products.id', ondelete='CASCADE'), primary_key=True),
            sa.Column('data', sa.Text(), nullable=False, server_default='{}'),
        )
    if 'phone_codes' not in tables:
        op.create_table(
            'phone_codes',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('phone', sa.String(32), nullable=False, index=True),
            sa.Column('code_hash', sa.String(64), nullable=False),
            sa.Column('attempts', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('used', sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('verified_at', sa.DateTime(timezone=True)),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
    if 'phone_verified' not in {c['name'] for c in insp.get_columns('users')}:
        op.add_column('users', sa.Column('phone_verified', sa.Boolean(), nullable=False, server_default=sa.false()))
    # The server stored its Hormuud SMS login under other names; the offers page uses hormuud_*.
    op.execute("""
        insert into settings (key, value)
        select replace(key, 'sms_hormuud_', 'hormuud_'), value from settings
        where key in ('sms_hormuud_username', 'sms_hormuud_password') and value <> ''
        on conflict (key) do nothing
    """)
    op.execute("""
        insert into settings (key, value) select 'hormuud_sender_id', value from settings
        where key = 'sms_sender_id' and value <> '' on conflict (key) do nothing
    """)


def downgrade() -> None:
    op.drop_column('users', 'phone_verified')
    op.drop_table('phone_codes')
    op.drop_table('product_size_charts')
    op.drop_table('partner_messages')
    op.drop_table('partner_applications')
