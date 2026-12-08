from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, inspect, text

from rio import models  # noqa: F401  (registers the tables)
from rio.config import get_settings
from rio.db import Base

if context.config.config_file_name:
    fileConfig(context.config.config_file_name)


def _adopt_server_fork(conn) -> None:
    """The live server once ran its own migrations 0002-0004 (partner requests, size charts, phone codes) on top of 0001.
    Those numbers clash with ours, so such a database is marked as 0001 again: our 0002-0007 then run, and 0008 keeps
    the server's own tables. Recognised by its phone_codes table without our wallet_tx table."""
    insp = inspect(conn)
    tables = set(insp.get_table_names())
    if {"alembic_version", "phone_codes"} <= tables and "wallet_tx" not in tables:
        if conn.execute(text("select version_num from alembic_version")).scalar() == "0004":
            conn.execute(text("update alembic_version set version_num = '0001'"))
    conn.commit()  # end the inspection transaction so the migrations below run in (and commit) their own


def run() -> None:
    url = context.config.get_main_option("sqlalchemy.url") or get_settings().database_url
    engine = create_engine(url)
    with engine.connect() as conn:
        _adopt_server_fork(conn)
        context.configure(connection=conn, target_metadata=Base.metadata, compare_type=True)
        with context.begin_transaction():
            context.run_migrations()


run()
