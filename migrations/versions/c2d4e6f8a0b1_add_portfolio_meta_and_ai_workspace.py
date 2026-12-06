"""Add portfolio metadata columns and AI workspace tables.

Revision ID: c2d4e6f8a0b1
Revises: f8b0c1d2e3f4
Create Date: 2026-12-06 19:15:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = 'c2d4e6f8a0b1'
down_revision = 'f8b0c1d2e3f4'
branch_labels = None
depends_on = None


def _table_columns(inspector, table_name):
    if not inspector.has_table(table_name):
        return set()
    return {col['name'] for col in inspector.get_columns(table_name)}


def _table_indexes(inspector, table_name):
    if not inspector.has_table(table_name):
        return set()
    return {idx['name'] for idx in inspector.get_indexes(table_name)}


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # 1. Extend Project with portfolio metadata columns (idempotent)
    project_cols = _table_columns(inspector, 'project')
    project_additions = [
        ('title', sa.Column('title', sa.String(length=200), nullable=True)),
        ('category', sa.Column('category', sa.String(length=50), nullable=True)),
        ('location', sa.Column('location', sa.String(length=150), nullable=True)),
        ('year', sa.Column('year', sa.Integer(), nullable=True)),
        ('description', sa.Column('description', sa.Text(), nullable=True)),
        ('display_order', sa.Column('display_order', sa.Integer(), nullable=True)),
    ]
    for col_name, col_def in project_additions:
        if col_name not in project_cols:
            op.add_column('project', col_def)

    # 2. Extend User with CRM metadata columns (idempotent)
    user_cols = _table_columns(inspector, 'user')
    user_additions = [
        ('created_at', sa.Column('created_at', sa.DateTime(), nullable=True)),
        ('admin_note', sa.Column('admin_note', sa.Text(), nullable=True)),
        ('ai_daily_limit', sa.Column('ai_daily_limit', sa.Integer(), nullable=True)),
    ]
    for col_name, col_def in user_additions:
        if col_name not in user_cols:
            op.add_column('user', col_def)

    # 3. Create ConsultationSession table
    if not inspector.has_table('consultation_session'):
        op.create_table(
            'consultation_session',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(length=220), nullable=False),
            sa.Column('topics_json', sa.Text(), nullable=False),
            sa.Column('status', sa.String(length=40), nullable=False),
            sa.Column('architect_note', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['user_id'], ['user.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
    if 'ix_consultation_session_user_id' not in _table_indexes(inspector, 'consultation_session'):
        op.create_index('ix_consultation_session_user_id', 'consultation_session', ['user_id'], unique=False)

    # 4. Create ConsultationMessage table
    if not inspector.has_table('consultation_message'):
        op.create_table(
            'consultation_message',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('session_id', sa.Integer(), nullable=False),
            sa.Column('role', sa.String(length=20), nullable=False),
            sa.Column('content', sa.Text(), nullable=False),
            sa.Column('citations_json', sa.Text(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['session_id'], ['consultation_session.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
    if 'ix_consultation_message_session_id' not in _table_indexes(inspector, 'consultation_message'):
        op.create_index('ix_consultation_message_session_id', 'consultation_message', ['session_id'], unique=False)

    # 5. Create GeneratedProject table
    if not inspector.has_table('generated_project'):
        op.create_table(
            'generated_project',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(length=220), nullable=False),
            sa.Column('brief_json', sa.Text(), nullable=False),
            sa.Column('render_1_url', sa.String(length=300), nullable=True),
            sa.Column('render_2_url', sa.String(length=300), nullable=True),
            sa.Column('floorplans_json', sa.Text(), nullable=False),
            sa.Column('ai_summary', sa.Text(), nullable=True),
            sa.Column('status', sa.String(length=40), nullable=False),
            sa.Column('architect_note', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['user_id'], ['user.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
    if 'ix_generated_project_user_id' not in _table_indexes(inspector, 'generated_project'):
        op.create_index('ix_generated_project_user_id', 'generated_project', ['user_id'], unique=False)

    # 6. Create KnowledgeDocument table
    if not inspector.has_table('knowledge_document'):
        op.create_table(
            'knowledge_document',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('code', sa.String(length=60), nullable=False),
            sa.Column('title', sa.String(length=250), nullable=False),
            sa.Column('filename', sa.String(length=250), nullable=False),
            sa.Column('stored_path', sa.String(length=350), nullable=False),
            sa.Column('file_size', sa.Integer(), nullable=False),
            sa.Column('chunks_count', sa.Integer(), nullable=False),
            sa.Column('is_active', sa.Boolean(), nullable=False),
            sa.Column('uploaded_by', sa.Integer(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['uploaded_by'], ['user.id'], ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id'),
        )
    if 'ix_knowledge_document_code' not in _table_indexes(inspector, 'knowledge_document'):
        op.create_index('ix_knowledge_document_code', 'knowledge_document', ['code'], unique=False)


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    for tbl in ('knowledge_document', 'generated_project', 'consultation_message', 'consultation_session'):
        if inspector.has_table(tbl):
            op.drop_table(tbl)

    user_cols = _table_columns(inspector, 'user')
    with op.batch_alter_table('user') as batch_op:
        for col in ('ai_daily_limit', 'admin_note', 'created_at'):
            if col in user_cols:
                batch_op.drop_column(col)

    project_cols = _table_columns(inspector, 'project')
    with op.batch_alter_table('project') as batch_op:
        for col in ('display_order', 'description', 'year', 'location', 'category', 'title'):
            if col in project_cols:
                batch_op.drop_column(col)
