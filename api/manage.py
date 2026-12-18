"""Alta inicial i dades de desenvolupament."""

import argparse
import getpass
import json
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import DEV, hasher, normalize
from db import Account, Category, Subscription, engine
from forecast import next_due, today

CATEGORIES = ["Sense categoria", "Entreteniment", "Programari", "Núvol i allotjament",
              "Educació", "Comunicacions", "Altres"]


def register(db, username, name, surname, password, role):
    username = normalize(username)
    if not username or len(username) > 100 or len(password) not in range(12, 257):
        raise SystemExit("Revisa l’usuari i la contrasenya (12–256 caràcters).")
    account = Account(username=username, name=name, surname=surname,
                      password_hash=hasher.hash(password), role=role)
    db.add(account)
    db.flush()
    if role == "titular":
        for i, label in enumerate(CATEGORIES):
            db.add(Category(owner=account.id, name=label, fallback=i == 0))
        db.flush()
    return account


def seed(db):
    if not DEV or db.scalar(select(Account.id).limit(1)):
        raise SystemExit("La sembra només s’admet en una base de DEV buida.")
    passwords = {}
    for user, surname, role in [
        ("mar", "Vidal", "titular"), ("pau", "Serra", "titular"),
        ("ona", "Roca", "consultor"), ("nil", "Puig", "admin"),
    ]:
        passwords[user] = secrets.token_urlsafe(18)
        register(db, user, user.title(), surname, passwords[user], role)

    mar = db.scalar(select(Account).where(Account.username == "mar"))
    cats = {c.name: c.id for c in db.scalars(select(Category).where(Category.owner == mar.id))}
    for service, cents, day, month, category in [
        ("Spotify", 1199, 18, None, 1), ("Netflix", 1399, 21, None, 1),
        ("Figma", 1500, 25, None, 2), ("Notion", 9600, 29, 12, 2),
        ("iCloud+", 299, 2, None, 3), ("Filmin", 999, 6, None, 1),
        ("Duolingo", 8999, 8, 3, 4), ("Dropbox", 11988, 10, 7, 3),
        ("Strava", 5999, 12, 10, 6),
    ]:
        db.add(Subscription(owner=mar.id, category_id=cats[CATEGORIES[category]],
                            service=service, cents=cents, day=day, month=month,
                            cadence="yearly" if month else "monthly",
                            first=next_due(day, month, today())))
    db.commit()
    print(json.dumps(passwords, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["seed-dev", "create-admin"])
    with Session(engine) as db:
        if parser.parse_args().command == "seed-dev":
            seed(db)
        else:
            username = input("Usuari: ")
            name = input("Nom: ").strip()
            surname = input("Cognom: ").strip()
            password = getpass.getpass("Contrasenya: ")
            if not name or not surname or password != getpass.getpass("Repeteix-la: "):
                raise SystemExit("Dades incorrectes.")
            register(db, username, name, surname, password, "admin")
            db.commit()
