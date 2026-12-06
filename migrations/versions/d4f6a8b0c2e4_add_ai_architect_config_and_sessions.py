"""Add AI agent configuration and AI Architect chat session tables.

Revision ID: d4f6a8b0c2e4
Revises: c2d4e6f8a0b1
Create Date: 2026-12-06 21:55:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = 'd4f6a8b0c2e4'
down_revision = 'c2d4e6f8a0b1'
branch_labels = None
depends_on = None


def _table_indexes(inspector, table_name):
    if not inspector.has_table(table_name):
        return set()
    return {idx['name'] for idx in inspector.get_indexes(table_name)}


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table('ai_agent_config'):
        op.create_table(
            'ai_agent_config',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('slug', sa.String(length=60), nullable=False),
            sa.Column('is_enabled', sa.Boolean(), nullable=False),
            sa.Column('display_name', sa.String(length=120), nullable=False),
            sa.Column('welcome_message', sa.Text(), nullable=False),
            sa.Column('system_prompt', sa.Text(), nullable=False),
            sa.Column('render_style_prompt', sa.Text(), nullable=False),
            sa.Column('chat_model', sa.String(length=120), nullable=False),
            sa.Column('image_model', sa.String(length=120), nullable=False),
            sa.Column('temperature', sa.Float(), nullable=False),
            sa.Column('max_output_tokens', sa.Integer(), nullable=False),
            sa.Column('image_aspect_ratio', sa.String(length=20), nullable=False),
            sa.Column('image_size', sa.String(length=20), nullable=False),
            sa.Column('daily_limit', sa.Integer(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('updated_by', sa.Integer(), nullable=True),
            sa.ForeignKeyConstraint(['updated_by'], ['user.id'], ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id'),
        )
    if 'ix_ai_agent_config_slug' not in _table_indexes(inspector, 'ai_agent_config'):
        op.create_index('ix_ai_agent_config_slug', 'ai_agent_config', ['slug'], unique=True)

    if not inspector.has_table('architect_chat_session'):
        op.create_table(
            'architect_chat_session',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(length=220), nullable=False),
            sa.Column('status', sa.String(length=40), nullable=False),
            sa.Column('brief_json', sa.Text(), nullable=False),
            sa.Column('messages_json', sa.Text(), nullable=False),
            sa.Column('progress_pct', sa.Integer(), nullable=False),
            sa.Column('last_interaction_id', sa.String(length=200), nullable=True),
            sa.Column('generated_project_id', sa.Integer(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['generated_project_id'], ['generated_project.id'], ondelete='SET NULL'),
            sa.ForeignKeyConstraint(['user_id'], ['user.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
    if 'ix_architect_chat_session_user_id' not in _table_indexes(inspector, 'architect_chat_session'):
        op.create_index('ix_architect_chat_session_user_id', 'architect_chat_session', ['user_id'], unique=False)
    if 'ix_architect_chat_session_generated_project_id' not in _table_indexes(inspector, 'architect_chat_session'):
        op.create_index(
            'ix_architect_chat_session_generated_project_id',
            'architect_chat_session',
            ['generated_project_id'],
            unique=False,
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tbl in ('architect_chat_session', 'ai_agent_config'):
        if inspector.has_table(tbl):
            op.drop_table(tbl)
