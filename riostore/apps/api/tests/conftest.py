import os
import tempfile

os.environ.setdefault("RIO_DATABASE_URL", "postgresql+psycopg://rio@127.0.0.1:5433/rio_test")
os.environ["RIO_MEDIA_DIR"] = tempfile.mkdtemp(prefix="rio-media-")

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from rio.db import engine, session_factory
from rio.main import app
from rio import store_settings
from rio.models import Staff
from rio.security import hash_password

HERE = os.path.dirname(os.path.dirname(__file__))


@pytest.fixture(scope="session", autouse=True)
def database():
    with engine().begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    cfg = Config(os.path.join(HERE, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(HERE, "migrations"))
    command.upgrade(cfg, "head")
    from rio.cli import seed_demo
    seed_demo()
    with session_factory()() as db:
        store_settings.save(db, {"pay_evc_number": "615000000", "pay_zaad_number": "634000000"})
        for email, role in (("admin@riostore.net", "admin"), ("cash@riostore.net", "cashier")):
            db.add(Staff(name=role, email=email, role=role, password_hash=hash_password("staff-password-1")))
        db.commit()
    yield


def make_client() -> TestClient:
    c = TestClient(app)
    c.headers.update({"x-rio": "1"})
    return c


@pytest.fixture
def client():
    return make_client()


@pytest.fixture
def admin():
    c = make_client()
    assert c.post("/api/admin/login", json={"email": "admin@riostore.net", "password": "staff-password-1"}).status_code == 200
    return c


@pytest.fixture
def cashier():
    c = make_client()
    assert c.post("/api/admin/login", json={"email": "cash@riostore.net", "password": "staff-password-1"}).status_code == 200
    return c


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    from rio.security import _hits
    _hits.clear()
    yield
