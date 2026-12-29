# Transfusion Factory — Claude Code MCP setup (Windows PowerShell)
# Run ONE of the two options below.

# --- Option A: HTTP mode (recommended; start container first with: docker compose --profile http up -d) ---
$TOKEN = "REPLACE_WITH_YOUR_MCP_AUTH_TOKEN"
claude mcp add --transport http transfusion-factory http://127.0.0.1:8765/transfusion-factory/mcp --header "Authorization: Bearer $TOKEN"

# --- Option B: Stdio mode (Claude Code starts & stops Docker automatically) ---
# claude mcp add transfusion-factory -- docker run -i --rm -v C:\code:/repos -v factory-data:/data transfusion-factory mcp --db /data/factory.db --pack /app/packs/default.toml --config /app/factory.toml

# Verify:
claude mcp list
