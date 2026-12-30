"""Alembic revision 0005: widen user_mfa.totp_secret to String(255) for enc:v1: encrypted storage."""

from alembic import op
import sqlalchemy as sa

revision = "0005_widen_totp_secret"
down_revision = "0004_api_keys"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "user_mfa" in inspector.get_table_names():
        with op.batch_alter_table("user_mfa") as batch_op:
            batch_op.alter_column(
                "totp_secret",
                existing_type=sa.String(length=64),
                type_=sa.String(length=255),
                existing_nullable=False,
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "user_mfa" in inspector.get_table_names():
        with op.batch_alter_table("user_mfa") as batch_op:
            batch_op.alter_column(
                "totp_secret",
                existing_type=sa.String(length=255),
                type_=sa.String(length=64),
                existing_nullable=False,
            )
