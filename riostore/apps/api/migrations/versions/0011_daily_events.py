"""daily counts of what shoppers do (visits, searches, searches with no result, add to bag, checkout)

No personal data: one number per day, kind of event and key (search words or product id).

Revision ID: 0011
Revises: 0010
"""
from alembic import op
import sqlalchemy as sa

revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'daily_events',
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('kind', sa.String(20), nullable=False),
        sa.Column('key', sa.String(120), nullable=False, server_default=''),
        sa.Column('count', sa.Integer(), nullable=False, server_default='0'),
        sa.PrimaryKeyConstraint('day', 'kind', 'key'),
    )


def downgrade() -> None:
    op.drop_table('daily_events')
