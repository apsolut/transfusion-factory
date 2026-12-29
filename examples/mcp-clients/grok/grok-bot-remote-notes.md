# Connecting Grok Bot (Cloud App) to Transfusion Factory — Advanced

Grok Bot runs in the cloud, so it **cannot** reach `http://127.0.0.1:8765` on your Windows PC directly.
To connect Grok Bot (or xAI's Remote MCP API), expose the factory over HTTPS with defense in depth:

## Security Checklist (read first!)
- **Never** change `docker-compose.yml` from `127.0.0.1:8765` to `0.0.0.0:8765`.
- **Never** expose port 8765 directly in your router or firewall.
- Use a **32+ byte random `MCP_AUTH_TOKEN`** (64 hex chars).
- Mount only a dedicated sandbox folder (e.g. `REPOS_DIR=C:\code\sandbox`), because the coder role has write access inside `/repos`.
- Put **Cloudflare Access** (or an IP allowlist / mTLS proxy) in front of the tunnel URL so only your own account or service token can even reach the HTTP server.

## High-Level Steps (Cloudflare Tunnel)
1. Start the factory in HTTP mode locally:
   ```powershell
   docker compose --profile http up -d
   ```
2. Install `cloudflared` on Windows (`winget install Cloudflare.cloudflared`) and create a named tunnel in the Cloudflare Zero Trust dashboard.
3. Add a Public Hostname on your tunnel:
   - Hostname: `factory-mcp.yourdomain.com`
   - Service: `http://127.0.0.1:8765`
4. Add a **Cloudflare Access** application protecting `factory-mcp.yourdomain.com` (for example, requiring a Cloudflare Access Service Token or your identity).
5. In Grok Bot (or xAI Remote MCP `tools` config), register the remote MCP server:
   - **URL (`server_url`):** `https://factory-mcp.yourdomain.com/transfusion-factory/mcp`
   - **Header (`authorization`):** `Bearer <your MCP_AUTH_TOKEN>`
   - *(If using Cloudflare Access Service Tokens, also add `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers.)*
6. Test with `factory_pack_get` first. Turn off the tunnel when you are not actively using it.
