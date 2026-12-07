#!/bin/sh
set -eu
umask 077

if [ "$#" -ne 1 ] || [ ! -d "$1" ]; then
  echo "Вкажіть наявну приватну директорію резервних копій." >&2
  exit 2
fi
directory=$(cd "$1" && pwd)
stamp=$(date -u +%Y%m%dT%H%M%SZ)
partial=$(mktemp "$directory/.vovkun-$stamp.XXXXXXXX")
trap 'rm -f "$partial"' EXIT HUP INT TERM

docker compose exec -T db sh -eu -c 'pg_dump -Fc --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >"$partial"
test -s "$partial"
docker compose exec -T db pg_restore --list <"$partial" >/dev/null
file="$directory/vovkun-$stamp.dump"
ln "$partial" "$file"
printf '%s\n' "$file"
