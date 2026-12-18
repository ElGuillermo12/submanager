"""Dates de calendari. Cada venciment parteix del dia habitual."""

import os
from calendar import monthrange
from datetime import date, datetime
from zoneinfo import ZoneInfo


def madrid_today(instant=None):
    zone = ZoneInfo("Europe/Madrid")
    return (instant.astimezone(zone) if instant else datetime.now(zone)).date()


def today():
    if os.getenv("APP_ENV") == "dev" and os.getenv("DEV_DATE"):
        return date.fromisoformat(os.environ["DEV_DATE"])
    return madrid_today()


def month_start(ref, offset):
    years, index = divmod(ref.month - 1 + offset, 12)
    return date(ref.year + years, index + 1, 1)


def occurrence(year, month, day):
    return date(year, month, min(day, monthrange(year, month)[1]))


def next_due(day, month, start):
    candidate = occurrence(start.year, month or start.month, day)
    if candidate >= start:
        return candidate
    if month:
        return occurrence(start.year + 1, month, day)
    following = month_start(start, 1)
    return occurrence(following.year, following.month, day)


def upcoming(sub, ref):
    due = next_due(sub.day, sub.month, max(ref, sub.first))
    return due if not sub.cancelled or due < sub.cancelled else None


def annual(sub):
    return sub.cents * (1 if sub.month else 12)


def summary(subscriptions, ref):
    months = [
        {"start": month_start(ref, i), "monthly": 0, "yearly": 0}
        for i in range(12)
    ]
    active = [s for s in subscriptions if not s.cancelled or s.cancelled > ref]
    for sub in active:
        for i, bucket in enumerate(months):
            if sub.month and sub.month != bucket["start"].month:
                continue
            due = occurrence(bucket["start"].year, bucket["start"].month, sub.day)
            if due >= max(ref, sub.first) and (not sub.cancelled or due < sub.cancelled):
                bucket[sub.cadence] += sub.cents
    return {
        "today": ref, "until": month_start(ref, 12), "months": months,
        "annual": sum(map(annual, active)),
        "remaining": months[0]["monthly"] + months[0]["yearly"],
        "count": len(active),
    }
