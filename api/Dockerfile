FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py alembic.ini ./
COPY migrations migrations
USER 10001
CMD ["sh", "-ec", "python wait_db.py && alembic upgrade head && exec uvicorn main:app --no-proxy-headers --no-access-log --host 0.0.0.0"]
COPY tests tests
