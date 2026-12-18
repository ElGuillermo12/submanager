#!/bin/sh
# Entorn de prova efímer independent del de DEV. Executa des de l'arrel.
set -eu
work=$(mktemp -d)
project=submanager-check-$(openssl rand -hex 5)
WEB_PORT=8082 DEV_DATE=2027-01-20 sh dev-init.sh "$work/vars"
compose_test() {
  docker compose -p "$project" --env-file "$work/vars" "$@"
}
cleanup() {
  compose_test down -v --rmi local
  rm -f "$work/accounts.json" "$work/vars"
  rmdir "$work"
}
trap cleanup EXIT
compose_test up -d --wait --build
compose_test exec -T api python manage.py seed-dev > "$work/accounts.json"
compose_test exec -T api python -m unittest discover -s tests -v
compose_test exec -T api alembic upgrade head
compose_test exec -T api alembic check
docker build -q -t submanager-e2e e2e
mkdir -p docs
docker run --rm --network host -v "$work/accounts.json:/run/accounts.json:ro" \
  -v "$PWD/docs:/screens" submanager-e2e
compose_test restart
compose_test up -d --wait || { compose_test logs --tail 50 api; exit 1; }
docker run --rm --network host -v "$work/accounts.json:/run/accounts.json:ro" \
  submanager-e2e npx playwright test persistence.spec.js --reporter=list
