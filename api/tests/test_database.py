import unittest
from datetime import datetime, timedelta, UTC

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.requests import Request

from auth import authenticated, digest, normalize
from db import Account, Category, Login, Subscription, engine


class DatabaseTest(unittest.TestCase):
    def setUp(self):
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.mar = self.db.scalar(select(Account).filter_by(username="mar"))
        self.pau = self.db.scalar(select(Account).filter_by(username="pau"))

    def test_owner_constraint(self):
        sub = self.db.scalar(select(Subscription).filter_by(owner=self.mar.id))
        sub.category_id = self.db.scalar(select(Category.id).filter_by(owner=self.pau.id))
        with self.assertRaises(IntegrityError):
            self.db.flush()

    def test_unique(self):
        self.pau.username = normalize(" MAR ")
        with self.assertRaises(IntegrityError):
            self.db.flush()

    def test_expired_sessions(self):
        import secrets
        now = datetime.now(UTC).replace(tzinfo=None)
        for hours, minutes in [(13, 1), (1, 31)]:
            token = secrets.token_urlsafe(32)
            self.db.add(Login(digest=digest(token), account_id=self.mar.id,
                              created=now-timedelta(hours=hours),
                              last_seen=now-timedelta(minutes=minutes)))
            self.db.flush()
            request = Request({"type":"http", "method":"GET",
                               "headers":[(b"cookie", ("sm_session="+token).encode())]})
            with self.assertRaises(HTTPException) as error:
                authenticated(request, self.db)
            self.assertEqual(error.exception.status_code, 401)
            self.assertIsNone(self.db.get(Login, digest(token)))
