# Ready-to-Use MCP Client & Role Configs

Copy-paste configs for connecting your AI tool to **Transfusion Factory**. See [`GETTING-STARTED.md`](../../GETTING-STARTED.md) for the full beginner walkthrough.

| Folder | What's inside |
|---|---|
| [`claude-code/`](claude-code/) | PowerShell `claude mcp add` commands + `.mcp.json` templates (stdio & HTTP) |
| [`codex/`](codex/) | `%USERPROFILE%\.codex\config.toml` snippets for OpenAI Codex CLI (stdio & HTTP) |
| [`agy/`](agy/) | `%USERPROFILE%\.gemini\config\mcp_config.json` snippets for Google Antigravity CLI (stdio & HTTP) |
| [`grok/`](grok/) | `%USERPROFILE%\.grok\config.toml` for xAI Grok CLI + Grok Bot cloud tunnel notes |
| [`factory-roles/`](factory-roles/) | Sample `factory.toml` showing how to plug in OpenAI Codex (`codex exec`) as a factory role |

**Before using any HTTP file:** replace `REPLACE_WITH_YOUR_MCP_AUTH_TOKEN` with the `MCP_AUTH_TOKEN` from your `.env` file. Never commit real tokens.
