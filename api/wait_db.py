"""Compose restart pot engegar l'API abans que MariaDB accepti connexions."""

from time import sleep

from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from db import engine

for attempt in range(30):
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        break
    except OperationalError:
        if attempt == 29:
            raise
        sleep(2)
