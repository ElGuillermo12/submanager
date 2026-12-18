"""Comptes, sessions i quotes per titular."""

import sqlalchemy as sa
from alembic import op

revision = "001"
down_revision = None


def upgrade():
    op.create_table(
        "accounts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("username", sa.String(100, collation="utf8mb4_bin"), nullable=False, unique=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("surname", sa.String(80), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("active", sa.Boolean, nullable=False),
    )
    op.create_table(
        "sessions",
        sa.Column("digest", sa.String(64), primary_key=True),
        sa.Column("account_id", sa.Integer, sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("created", sa.DateTime, nullable=False),
        sa.Column("last_seen", sa.DateTime, nullable=False),
    )
    op.create_table(
        "categories",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("owner", sa.Integer, sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("fallback", sa.Boolean, nullable=False),
        sa.UniqueConstraint("owner", "name"),
        sa.UniqueConstraint("owner", "id"),
    )
    op.create_table(
        "subscriptions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("owner", sa.Integer, sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("category_id", sa.Integer, nullable=False),
        sa.Column("service", sa.String(120), nullable=False),
        sa.Column("cents", sa.BigInteger, nullable=False),
        sa.Column("cadence", sa.String(10), nullable=False),
        sa.Column("day", sa.Integer, nullable=False),
        sa.Column("month", sa.Integer),
        sa.Column("first", sa.Date, nullable=False),
        sa.Column("cancelled", sa.Date),
        sa.Column("website", sa.String(1024)),
        sa.Column("notes", sa.String(2000), nullable=False),
        sa.ForeignKeyConstraint(["owner", "category_id"], ["categories.owner", "categories.id"]),
        sa.CheckConstraint("cents > 0 AND day BETWEEN 1 AND 31"),
        sa.CheckConstraint("(cadence='monthly' AND month IS NULL) OR "
                           "(cadence='yearly' AND month IS NOT NULL AND month BETWEEN 1 AND 12)"),
    )


def downgrade():
    for table in ("subscriptions", "categories", "sessions", "accounts"):
        op.drop_table(table)
