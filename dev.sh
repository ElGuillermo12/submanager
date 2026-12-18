#!/bin/sh
# Desa els secrets al directori privat de la VM, fora del repositori.
set -eu
dest="${XDG_CONFIG_HOME:-$HOME/.config}/submanager"
umask 077
mkdir -p "$dest"
if [ ! -f "$dest/.env" ]; then
  sh dev-init.sh "$dest/.env"
fi
compose_dev() {
  docker compose --env-file "$dest/.env" "$@"
}
if [ "${1:-}" = seed-dev ]; then
  set -C
  if [ -e "$dest/.env.accounts" ]; then echo "Ja existeix $dest/.env.accounts" >&2; exit 1; fi
  tmp=$(mktemp -d)
  trap 'rm -f "$tmp/accounts"; rmdir "$tmp"' EXIT
  compose_dev exec -T api python manage.py seed-dev > "$tmp/accounts"
  cat "$tmp/accounts" > "$dest/.env.accounts"
  echo "Credencials de DEV a $dest/.env.accounts"
else
  compose_dev "$@"
fi
