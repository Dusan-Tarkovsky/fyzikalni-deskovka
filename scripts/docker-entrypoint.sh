#!/bin/sh
# Persistent volumes (Fly.io, Render, docker -v) are often mounted root-owned: hand the data directory to the
# unprivileged "node" user, then run the server as that user.
set -e
mkdir -p "$DATA_DIR"
chown -R node:node "$DATA_DIR"
exec su-exec node "$@"
