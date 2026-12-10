#!/bin/sh
set -eu

if [ "$#" -ne 1 ] || [ -e "$1" ]; then
  echo "Вкажіть новий каталог для пакета ARMv7." >&2
  exit 2
fi
case "$1" in
  /*) output=$1 ;;
  *) output=$PWD/$1 ;;
esac

cd "$(dirname "$0")/.."
standalone=.next/standalone
if [ ! -f "$standalone/server.js" ] || [ ! -d "$standalone/node_modules/.prisma/client" ] || [ ! -d .next/static ]; then
  echo "Спочатку виконайте npm run build на машині збірки." >&2
  exit 1
fi

mkdir "$output"
cp deploy/Dockerfile.armv7 "$output/Dockerfile"
cp package.json package-lock.json "$standalone/server.js" "$output/"
cp -R "$standalone/.next" "$output/.next"
cp -R .next/static/. "$output/.next/static"
cp -R "$standalone/node_modules/.prisma/client" "$output/prisma-client"
