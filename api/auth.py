import logging
import os
import secrets
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from threading import BoundedSemaphore, Lock
from time import monotonic
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from db import Account, Login, database

DEV = os.getenv("APP_ENV") == "dev"
ORIGIN = os.environ["ORIGIN"]
COOKIE = "sm_session"
IDLE = timedelta(minutes=30)
LIFETIME = timedelta(hours=12)
hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
dummy = hasher.hash(secrets.token_urlsafe())
router = APIRouter(prefix="/api")
DB = Annotated[Session, Depends(database)]
attempts = defaultdict(deque)
lock = Lock()
slots = BoundedSemaphore(4)


def normalize(username):
    return username.strip().casefold()


def digest(token):
    return sha256(token.encode()).hexdigest()


def utcnow():
    return datetime.now(UTC).replace(tzinfo=None)


def throttle(request, username):
    # Nginx substitueix X-Real-IP i l'API no publica cap port.
    origin = request.headers.get("x-real-ip", request.client.host)
    with lock:
        now = monotonic()
        for key in list(attempts):
            queue = attempts[key]
            while queue and queue[0] <= now - 60:
                queue.popleft()
            if not queue:
                del attempts[key]
        ip = attempts["ip", origin]
        if len(ip) >= 30:
            raise HTTPException(429, "Espera un minut abans de tornar-ho a provar.")
        ip.append(now)
        account = attempts["user", digest(username)]
        if len(account) >= 8:
            raise HTTPException(429, "Espera un minut abans de tornar-ho a provar.")
        account.append(now)


def csrf(token):
    return digest("csrf:" + token)


def profile(account, token):
    return {"name": account.name, "surname": account.surname, "role": account.role,
            "csrf": csrf(token)}


def authenticated(request: Request, db: DB):
    token = request.cookies.get(COOKIE, "")
    login = db.get(Login, digest(token))
    now = utcnow()
    if login:
        account = db.get(Account, login.account_id)
        if account.active and now - login.created < LIFETIME and now - login.last_seen < IDLE:
            if request.method != "GET" and not secrets.compare_digest(
                request.headers.get("x-csrf-token", "").encode(), csrf(token).encode()
            ):
                raise HTTPException(403, "Torna a carregar la pàgina.")
            if now - login.last_seen >= timedelta(seconds=30):
                login.last_seen = now
                db.commit()
            return account
        db.delete(login)
        db.commit()
    raise HTTPException(401, "Cal iniciar la sessió.")


def owner(account: Annotated[Account, Depends(authenticated)]):
    if account.role != "titular":
        raise HTTPException(403, "Cal un compte de titular.")
    return account.id


Owner = Annotated[int, Depends(owner)]


class Credentials(BaseModel):
    username: str = Field(max_length=100)
    password: str = Field(max_length=256)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db: DB):
    username = normalize(data.username)
    throttle(request, username)
    account = db.scalar(select(Account).where(Account.username == username))
    with slots:
        try:
            valid = hasher.verify(account.password_hash if account else dummy, data.password)
        except VerificationError:
            valid = False
    if not valid or not account or not account.active:
        logging.warning("login_denied")
        raise HTTPException(401, "El nom d’usuari o la contrasenya són incorrectes.")
    now = utcnow()
    old = digest(request.cookies.get(COOKIE, ""))
    db.execute(delete(Login).where(
        (Login.digest == old) | (Login.last_seen <= now - IDLE) | (Login.created <= now - LIFETIME)
    ))
    token = secrets.token_urlsafe(32)
    db.add(Login(digest=digest(token), account_id=account.id, created=now, last_seen=now))
    db.commit()
    response.set_cookie(COOKIE, token, httponly=True, secure=not DEV, samesite="strict",
                        max_age=int(LIFETIME.total_seconds()))
    return profile(account, token)


@router.get("/session")
def current(request: Request, account: Annotated[Account, Depends(authenticated)]):
    return profile(account, request.cookies[COOKIE])


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB,
           account: Annotated[Account, Depends(authenticated)]):
    db.execute(delete(Login).where(Login.digest == digest(request.cookies[COOKIE])))
    db.commit()
    response.delete_cookie(COOKIE, httponly=True, secure=not DEV, samesite="strict")
