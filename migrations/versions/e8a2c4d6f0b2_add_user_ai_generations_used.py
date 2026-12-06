"""Add persistent user.ai_generations_used counter for 1-free-variant quota.

Revision ID: e8a2c4d6f0b2
Revises: d4f6a8b0c2e4
Create Date: 2026-12-06 22:42:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = 'e8a2c4d6f0b2'
down_revision = 'd4f6a8b0c2e4'
branch_labels = None
depends_on = None


def _table_columns(inspector, table_name):
    if not inspector.has_table(table_name):
        return set()
    return {col['name'] for col in inspector.get_columns(table_name)}


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    user_cols = _table_columns(inspector, 'user')
    if 'ai_generations_used' not in user_cols:
        op.add_column(
            'user',
            sa.Column(
                'ai_generations_used',
                sa.Integer(),
                nullable=False,
                server_default='0',
            ),
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    user_cols = _table_columns(inspector, 'user')
    if 'ai_generations_used' in user_cols:
        with op.batch_alter_table('user') as batch_op:
            batch_op.drop_column('ai_generations_used')
