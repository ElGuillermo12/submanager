#!/bin/sh
set -eu
umask 077
set -C
{
  echo "DB_PASSWORD=$(openssl rand -hex 32)"
  echo "DB_ROOT_PASSWORD=$(openssl rand -hex 32)"
  echo "WEB_PORT=${WEB_PORT:-8081}"
  echo "DEV_DATE=${DEV_DATE:-}"
} > "${1:-.env}"
