#!/bin/sh
set -e

CID="${DB_GESTION_CLIENT_ID:-${CLIENT_ID:-}}"
if [ -n "$CID" ]; then
  printf '{"clientId": %s}\n' "$CID" > /usr/share/nginx/html/runtime-config.json
else
  printf '{"clientId": null}\n' > /usr/share/nginx/html/runtime-config.json
fi
