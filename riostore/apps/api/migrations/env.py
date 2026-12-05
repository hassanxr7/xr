from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine

from rio import models  # noqa: F401  (registers the tables)
from rio.config import get_settings
from rio.db import Base

if context.config.config_file_name:
    fileConfig(context.config.config_file_name)


def run() -> None:
    url = context.config.get_main_option("sqlalchemy.url") or get_settings().database_url
    engine = create_engine(url)
    with engine.connect() as conn:
        context.configure(connection=conn, target_metadata=Base.metadata, compare_type=True)
        with context.begin_transaction():
            context.run_migrations()


run()
