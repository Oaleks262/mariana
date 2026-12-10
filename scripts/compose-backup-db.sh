#!/bin/sh
set -eu
umask 077

if [ "$#" -ne 1 ] || [ ! -d "$1" ]; then
  echo "Вкажіть наявну приватну директорію резервних копій." >&2
  exit 2
fi
directory=$(cd "$1" && pwd)
retention=${VOVKUN_BACKUP_RETENTION_DAYS:-0}
valid_retention() {
  case "$1" in ""|0[0-9]*|*[!0-9]*) return 1 ;; esac
  [ "${#1}" -le 3 ] && [ "$1" -le 365 ]
}
if ! valid_retention "$retention"; then
  echo "Строк зберігання має бути від 0 до 365 днів." >&2
  exit 2
fi
stamp=$(date -u +%Y%m%dT%H%M%SZ)
partial=$(mktemp "$directory/.vovkun-$stamp.XXXXXXXX")
media_partial=
trap 'rm -f "$partial"; if [ -n "$media_partial" ]; then rm -f "$media_partial"; fi' EXIT HUP INT TERM

docker compose exec -T db sh -eu -c 'pg_dump -Fc --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >"$partial"
test -s "$partial"
docker compose exec -T db pg_restore --list <"$partial" >/dev/null
if [ "${VOVKUN_BACKUP_MEDIA:-0}" = 1 ]; then
  media_partial=$(mktemp "$directory/.vovkun-media-$stamp.XXXXXXXX")
  docker compose exec -T app sh -eu -c '
    test "$STORAGE_BACKEND" = filesystem
    tar -czf - -C "$STORAGE_DIRECTORY" .
  ' >"$media_partial"
  tar -tzf "$media_partial" >/dev/null
  ln "$media_partial" "$directory/vovkun-media-$stamp.tar.gz"
fi
file="$directory/vovkun-$stamp.dump"
ln "$partial" "$file"
if [ "$retention" -gt 0 ]; then
  find "$directory" -maxdepth 1 -type f \( \
    -name 'vovkun-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z.dump' -o \
    -name 'vovkun-media-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z.tar.gz' \) \
    -mtime "+$((retention - 1))" -exec rm -- {} +
fi
printf '%s\n' "$file"
