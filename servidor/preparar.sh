#!/bin/sh
# Montaje mínimo en un directorio temporal, sin el sitio web ni los datos.
set -eu
cd "$(dirname "$0")"
dest=$(mktemp -d)
mkdir "$dest/relay" "$dest/api"
cp ../relay/worker.js ../relay/nap-rt.js "$dest/relay/"
cp index.mjs "$dest/api/"
cp package.json vercel.json "$dest/"
printf '%s\n' "$dest"
