#!/bin/sh
set -eu
if [ "$#" -ne 2 ] || [ ! -f "$1" ]; then
  echo "Вкажіть файл дампа й нову тестову базу з префіксом vovkun_restore_." >&2
  exit 2
fi
case "$2" in
  vovkun_restore_*) ;;
  *) exit 2 ;;
esac
case "$2" in
  *[!a-z0-9_]*|vovkun_restore_) exit 2 ;;
esac
if [ "${#2}" -gt 63 ]; then exit 2; fi

# createdb must succeed. An existing database is never replaced.
docker compose exec -T db sh -eu -c 'test "$1" != "$POSTGRES_DB"; createdb -U "$POSTGRES_USER" "$1"' sh "$2"
docker compose exec -T db sh -eu -c 'pg_restore --no-owner --no-acl --exit-on-error --single-transaction -U "$POSTGRES_USER" -d "$1"' sh "$2" <"$1"
docker compose exec -T db sh -eu -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "SELECT count(*) AS migrations FROM _prisma_migrations"' sh "$2"
