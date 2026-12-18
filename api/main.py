import re
from datetime import date
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, ValidationError
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from auth import DB, DEV, ORIGIN, Owner, router
from db import Category, Subscription
from forecast import annual, next_due, summary, today, upcoming

app = FastAPI(title="SubManager", docs_url=None, redoc_url=None,
              openapi_url="/api/openapi.json" if DEV else None)
app.include_router(router)


@app.middleware("http")
async def protect(req: Request, call_next):
    if req.method not in ("GET", "HEAD") and req.headers.get("origin") != ORIGIN:
        return JSONResponse({"detail": "Origen no vàlid."}, status_code=403)
    response = await call_next(req)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return JSONResponse({"detail": "Revisa els camps i la longitud dels textos."}, status_code=422)


@app.get("/api/health")
def health(db: DB):
    db.execute(text("SELECT 1 FROM accounts LIMIT 1"))
    return {"ok": True}


class Rule(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    cadence: Literal["monthly", "yearly"]
    day: int = Field(ge=1, le=31, strict=True)
    month: int | None = Field(default=None, ge=1, le=12, strict=True)

    def validate_rule(self):
        if (self.cadence == "yearly") != bool(self.month):
            raise HTTPException(422, "Indica el mes només per a les quotes anuals.")
        if self.month:
            try:
                date(2000, self.month, self.day)
            except ValueError:
                raise HTTPException(422, "Aquest dia no existeix al mes triat.")


class NewSubscription(Rule):
    service: str = Field(min_length=1, max_length=120)
    amount: str = Field(description="Euros, fins a dos decimals, amb coma o punt")
    first: date = Field(description="Primer venciment, YYYY-MM-DD")
    category_id: int | None = Field(default=None, ge=1, strict=True)
    new_category: str | None = Field(default=None, min_length=1, max_length=60)
    website: str | None = Field(default=None, max_length=1024)
    notes: str = Field(default="", max_length=2000)


def parse_cents(raw):
    if not re.fullmatch(r"[0-9]{1,9}([.,][0-9]{1,2})?", raw):
        raise HTTPException(422, "Escriu un import en euros amb un màxim de dos decimals.")
    whole, _, fraction = raw.replace(",", ".").partition(".")
    cents = int(whole) * 100 + int(fraction.ljust(2, "0"))
    if cents <= 0:
        raise HTTPException(422, "L’import ha de ser superior a zero.")
    return cents


def view(sub, category, ref):
    return {
        "id": sub.id, "service": sub.service, "category": category,
        "cents": sub.cents, "annual": annual(sub), "day": sub.day,
        "cadence": sub.cadence, "month": sub.month, "first": sub.first,
        "next": upcoming(sub, ref), "cancelled": sub.cancelled,
        "website": sub.website, "notes": sub.notes,
    }


def owned(uid):
    return select(Subscription, Category.name).join(Category, (
        (Category.id == Subscription.category_id) & (Category.owner == uid)
    )).where(Subscription.owner == uid)


@app.get("/api/dashboard")
def dashboard(db: DB, uid: Owner):
    ref = today()
    rows = db.execute(owned(uid).where(
        (Subscription.cancelled.is_(None)) | (Subscription.cancelled > ref)
    )).all()
    items = [view(sub, category, ref) for sub, category in rows]
    items.sort(key=lambda s: (s["next"] or date.max, s["service"].casefold(), s["id"]))
    categories = db.scalars(select(Category).where(Category.owner == uid).order_by(
        Category.fallback.desc(), Category.name))
    return {
        **summary([row[0] for row in rows], ref), "items": items,
        "categories": [{"id": c.id, "name": c.name} for c in categories],
    }


@app.get("/api/subscriptions/{sub_id}")
def detail(sub_id: int, db: DB, uid: Owner):
    row = db.execute(owned(uid).where(Subscription.id == sub_id)).first()
    if not row:
        raise HTTPException(404, "No s’ha trobat la subscripció.")
    return view(*row, today())


@app.post("/api/preview")
def preview(data: Rule, uid: Owner):
    data.validate_rule()
    return {"first": next_due(data.day, data.month, today())}


@app.post("/api/subscriptions", status_code=201)
def create(data: NewSubscription, db: DB, uid: Owner):
    data.validate_rule()
    ref = today()
    if (data.first < ref or data.first.year > 9998 or
            next_due(data.day, data.month, data.first) != data.first):
        raise HTTPException(422, "Tria un venciment vàlid a partir d’avui.")
    cents = parse_cents(data.amount)
    if data.website:
        try:
            url = HttpUrl(data.website)
            if url.scheme != "https" or url.username or url.password or len(str(url)) > 1024:
                raise ValueError
            data.website = str(url)
        except (ValidationError, ValueError):
            raise HTTPException(422, "Indica una adreça HTTPS sense credencials.")
    if data.new_category and data.category_id is not None:
        raise HTTPException(422, "Tria una sola categoria.")
    if data.new_category:
        category = Category(owner=uid, name=data.new_category)
        db.add(category)
        try:
            db.flush()
        except IntegrityError:
            raise HTTPException(409, "La categoria ja existeix. Tria-la a la llista.")
    else:
        criterion = (Category.id == data.category_id if data.category_id
                     else Category.fallback.is_(True))
        category = db.scalar(select(Category).where(Category.owner == uid, criterion))
        if not category:
            raise HTTPException(404, "No s’ha trobat la categoria.")
    sub = Subscription(owner=uid, category_id=category.id, service=data.service,
                       cents=cents, cadence=data.cadence, day=data.day, month=data.month,
                       first=data.first, notes=data.notes, website=data.website or None)
    db.add(sub)
    db.commit()
    return view(sub, category.name, ref)
