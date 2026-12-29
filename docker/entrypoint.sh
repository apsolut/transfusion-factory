#!/bin/sh
# Transfusion Factory container entrypoint.
#   mcp [flags]      stdio MCP server (default)
#   http             MCP over Streamable HTTP via supergateway, bearer token required
#   run|approve|unblock|resume|demo ...   passed straight to blood_factory
#   anything else    executed as a shell command (e.g. `claude --version`)
set -eu

mode="${1:-mcp}"
[ $# -gt 0 ] && shift || true

case "$mode" in
  mcp)
    exec /app/blood_factory mcp "$@"
    ;;
  http)
    if [ -z "${MCP_AUTH_TOKEN:-}" ]; then
      echo "transfusion-factory: refusing to start HTTP mode: MCP_AUTH_TOKEN is not set" >&2
      exit 2
    fi
    if [ "${#MCP_AUTH_TOKEN}" -lt 16 ]; then
      echo "transfusion-factory: refusing to start HTTP mode: MCP_AUTH_TOKEN must be at least 16 characters" >&2
      exit 2
    fi
    # supergateway accepts the key as `Authorization: Bearer <key>` or `X-API-Key: <key>`.
    SUPERGATEWAY_API_KEY="$MCP_AUTH_TOKEN"
    export SUPERGATEWAY_API_KEY
    unset MCP_AUTH_TOKEN
    exec supergateway --config /app/docker/supergateway.json "$@"
    ;;
  run|approve|unblock|resume|demo|help|--help|-h|--version)
    exec /app/blood_factory "$mode" "$@"
    ;;
  *)
    exec "$mode" "$@"
    ;;
esac
