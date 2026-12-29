"""Alembic revision 0003: add user_mfa table for RFC 6238 TOTP 2FA."""

from alembic import op
import sqlalchemy as sa

revision = "0003_user_mfa"
down_revision = "0002_timescaledb_hypertable"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "user_mfa" not in inspector.get_table_names():
        op.create_table(
            "user_mfa",
            sa.Column("user_id", sa.String(length=64), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("totp_secret", sa.String(length=64), nullable=False),
            sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("recovery_code_hashes", sa.JSON(), nullable=False),
            sa.Column("enabled_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "user_mfa" in inspector.get_table_names():
        op.drop_table("user_mfa")
