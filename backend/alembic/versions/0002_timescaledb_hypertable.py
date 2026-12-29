"""Convert historical_candles to a TimescaleDB hypertable on PostgreSQL.

Revision ID: 0002_timescaledb_hypertable
Revises: 0001_initial_schema
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op
from sqlalchemy import text

# revision identifiers, used by Alembic.
revision: str = "0002_timescaledb_hypertable"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def apply_timescaledb_hypertable(connection) -> bool:
    """Promote historical_candles to a TimescaleDB hypertable when running on PostgreSQL with TimescaleDB.

    Returns True when the hypertable is created or already present, False on SQLite or plain PostgreSQL.
    """
    if connection.dialect.name != "postgresql":
        return False

    ext_available = connection.execute(
        text("SELECT 1 FROM pg_available_extensions WHERE name = 'timescaledb'")
    ).first()
    if not ext_available:
        return False

    connection.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb"))

    already_hypertable = connection.execute(
        text(
            "SELECT 1 FROM timescaledb_information.hypertables "
            "WHERE hypertable_name = 'historical_candles'"
        )
    ).first()
    if already_hypertable:
        return True

    # TimescaleDB requires the partitioning column (timestamp) inside every unique/PK constraint.
    pk_row = connection.execute(
        text(
            "SELECT conname FROM pg_constraint "
            "WHERE conrelid = 'historical_candles'::regclass AND contype = 'p'"
        )
    ).first()
    if pk_row and pk_row[0]:
        pk_name = str(pk_row[0]).replace('"', '""')
        connection.execute(text(f'ALTER TABLE historical_candles DROP CONSTRAINT "{pk_name}"'))

    connection.execute(
        text(
            "ALTER TABLE historical_candles "
            "ADD CONSTRAINT historical_candles_pkey PRIMARY KEY (id, timestamp)"
        )
    )
    connection.execute(
        text(
            "SELECT create_hypertable("
            "'historical_candles', 'timestamp', if_not_exists => TRUE, migrate_data => TRUE"
            ")"
        )
    )
    return True


def upgrade() -> None:
    apply_timescaledb_hypertable(op.get_bind())


def downgrade() -> None:
    # Intentionally non-destructive: reverting a populated TimescaleDB hypertable drops partitioning metadata.
    pass
