# Getting Started with Transfusion Factory (True Beginner Guide)

Welcome! This guide assumes you have **never used Docker, Git, PowerShell, or MCP before**. Follow the steps in order on Windows (macOS and Linux equivalents are noted along the way). Every step ends with a **"You should see..."** checkpoint so you always know it worked.

> **New to the concept?** Read [HOW.md](HOW.md) for a visual tour of what the factory does, or try the live browser simulator at [drop.apsolut.dev/transfusion-factory](https://drop.apsolut.dev/transfusion-factory/).

---

## Which path should I pick?

Pick the AI tool you already use, then follow **Steps 1–5** once and jump to your tool's section in **Step 6**:

| Your AI tool | Recommended mode | Jump to | Verified? |
|---|---|---|---|
| **Claude Code** (terminal) | **Mode A (stdio)** for 1 window, or **Mode B (HTTP)** for multiple | [Step 6A: Claude Code](#6a-claude-code) | Live-verified (stdio & HTTP) |
| **OpenAI Codex CLI** (terminal) | **Mode A (stdio)** or **Mode B (HTTP)** | [Step 6B: OpenAI Codex CLI](#6b-openai-codex-cli) | CLI & config live-verified |
| **Agy** (Google Antigravity CLI) | **Mode A (stdio)** or **Mode B (HTTP)** | [Step 6C: Agy (Google Antigravity CLI)](#6c-agy-google-antigravity-cli) | CLI & config live-verified |
| **Grok CLI** (official xAI CLI) | **Mode A (stdio)** or **Mode B (HTTP)** | [Step 6D: Grok CLI (xAI)](#6d-grok-cli-official-xai-cli) | Verified from official xAI docs |
| **Grok Bot** (cloud app) | **Mode B (HTTP)** + secure tunnel (advanced) | [Step 6E: Grok Bot (Cloud)](#6e-grok-bot-cloud-app--advanced) | Verified from official docs |

> **Plain-English cheat sheet (jargon explained once):**
> - **PowerShell:** The blue/black text window on Windows where you type commands instead of clicking buttons.
> - **Git:** A tool that downloads code folders ("repositories" or "repos") and tracks every change safely.
> - **Docker:** A lightweight "box" (container) that runs Linux software on Windows so you do not have to install compilers or Linux tools by hand.
> - **MCP (Model Context Protocol):** A standard plug that lets an AI assistant call external tools — like Transfusion Factory's 12 gate tools.
> - **stdio vs. HTTP:** Two ways to plug in. **stdio** means your AI tool starts a private Docker container when you open it and stops it when you close it. **HTTP** means you start one Docker container in the background and any number of AI tools connect to it at `http://127.0.0.1:8765/transfusion-factory/mcp` with a secret password (**bearer token**).

---

## Wait: two different directions (don't mix these up!)

People often confuse who is driving whom. Transfusion Factory has **two separate plugs**:

```mermaid
flowchart LR
    subgraph A["Direction A: Your AI tool drives the factory (MCP)"]
        CC["Claude Code / Codex / Agy / Grok"] -->|"Calls 12 MCP tools<br/>(create story, submit gates, check status)"| TF["Transfusion Factory<br/>(Docker container)"]
    end

    subgraph B["Direction B: The factory drives AI CLIs (factory.toml)"]
        TF -->|"Spawns headless CLIs<br/>during autonomous builds"| R1["discovery / reuse / architect / coder<br/>default: claude"]
        TF -->|"Spawns different model<br/>for adversarial review"| R2["reviewer<br/>default: agy"]
    end
```

- **Direction A (MCP client → Factory):** **You** chat in Claude Code, Codex, Agy, or Grok. That tool calls Transfusion Factory's 12 MCP tools to create stories, pass the gates, and check status. **You do NOT need any API keys inside `.env` for Direction A** — your AI tool uses its own login.
- **Direction B (Factory → Agent CLIs):** When you ask the factory to run an autonomous build (`run` or `factory_build_start`), the factory itself launches headless AI CLIs defined in `factory.toml` (by default: `claude` to plan and code, `agy` to review). **That** is when `.env` needs API keys (or mounted logins).

Start with **Direction A** first. You can add Direction B anytime in [Step 8](#step-8-optional-let-the-factory-drive-ai-tools-factorytoml).

---

## Step 1: Install Docker Desktop (Windows)

Docker runs the Linux container that holds Transfusion Factory.

1. Go to [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/) and click **Download for Windows (AMD64)** (or ARM64 if you have a Snapdragon PC).
2. Double-click the downloaded installer.
3. When it asks **"Use WSL 2 instead of Hyper-V (recommended)"**, leave it **checked**.
   - *What is WSL 2?* Windows Subsystem for Linux — a tiny built-in Linux engine from Microsoft that Docker uses under the hood.
4. Click **Close and restart** when the installer finishes.
5. After Windows restarts, open **Docker Desktop** from the Start menu, accept the terms, and wait until the bottom-left bar says **Engine running** (green).
   - If Docker asks to update WSL 2, follow its prompt or run `wsl --update` in PowerShell (see [Troubleshooting](#troubleshooting)).

> **macOS / Linux:** Install Docker Desktop for Mac (Apple Silicon or Intel), or Docker Engine on Linux.

### Checkpoint — open PowerShell and test Docker

1. Press the **Windows key**, type `PowerShell`, and press **Enter**.
2. Copy the command below, **right-click** inside the PowerShell window (or press `Ctrl+V`) to paste, and press **Enter**:

```powershell
docker --version
docker run --rm hello-world
```

**You should see:**
- A version line like `Docker version 27.x.x, build ...`
- A message saying `Hello from Docker! This message shows that your installation appears to be working correctly.`

---

## Step 2: Install Git for Windows

Git lets you download the Transfusion Factory folder and keeps track of your code projects.

1. Go to [git-scm.com/download/win](https://git-scm.com/download/win) and download **64-bit Git for Windows Setup**.
2. Run the installer and click **Next** through all screens — the default options are great.
3. **Close and reopen PowerShell** so Windows picks up the new `git` command.

### Checkpoint

```powershell
git --version
```

**You should see:** `git version 2.xx.x.windows.1` (any version 2.x is fine).

---

## Step 3: Get the Transfusion Factory files

First, create a clean folder at `C:\code` to hold your projects (short paths without spaces avoid headaches on Windows):

```powershell
mkdir C:\code -Force
cd C:\code
```

> **Note about repo access:** `apsolut/transfusion-factory` is currently a **private** GitHub repository.
> - **If you have GitHub access** (or once the repo is made public), clone it with `git clone`:
>   ```powershell
>   git clone https://github.com/apsolut/transfusion-factory.git
>   cd C:\code\transfusion-factory
>   ```
>   If Git pops up a GitHub sign-in window, sign in with the account that was invited.
> - **If you were given a ZIP file instead:** Unzip it to `C:\code\transfusion-factory` so that `docker-compose.yml` is directly inside `C:\code\transfusion-factory`, then run `cd C:\code\transfusion-factory`.

### Checkpoint

```powershell
dir docker-compose.yml
```

**You should see:** A single file entry for `docker-compose.yml`.

---

## Step 4: Create your settings file (`.env`)

`.env` is a small private text file on your PC that holds your secret token and folder path. It is listed in `.gitignore` so it is never uploaded to GitHub.

1. Copy the template file:

```powershell
copy .env.example .env
```

2. Generate a random 64-character secret token (used as the password for HTTP mode):

```powershell
[Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLower()
```

   *(macOS / Linux: run `openssl rand -hex 32`)*

3. Copy the long random string PowerShell printed.
4. Open `.env` in Notepad:

```powershell
notepad .env
```

5. Fill in at least these three lines, then save (`Ctrl+S`) and close Notepad:

```ini
MCP_AUTH_TOKEN=paste_your_64_char_random_token_here
MCP_HTTP_PORT=8765
REPOS_DIR=C:\code
```

> **What about `ANTHROPIC_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, and `GEMINI_API_KEY`?**
> - Leave them blank for now if you only want **Direction A** (your AI tool calling the factory's 12 MCP tools).
> - Fill them in when you want **Direction B** (the factory running autonomous builds itself):
>   - `ANTHROPIC_API_KEY` (from [console.anthropic.com](https://console.anthropic.com/)) **or** `CLAUDE_CODE_OAUTH_TOKEN` (run `claude setup-token` once) — used by `claude` inside the container.
>   - `GEMINI_API_KEY` (from [aistudio.google.com](https://aistudio.google.com/)) — used by `agy` inside the container.
>   - Alternatively, in `docker-compose.yml`, you can uncomment the `~/.claude` / `~/.gemini` volume mounts to reuse logins you already have on your PC.

### Checkpoint

```powershell
Select-String -Path .env -Pattern "REPOS_DIR"
```

**You should see:** `.env:...:REPOS_DIR=C:\code`. (Never share or paste your `MCP_AUTH_TOKEN` in screenshots or chat.)

---

## Step 5: Build and start the factory in Docker

Inside `C:\code\transfusion-factory`, run:

```powershell
docker compose --profile http up -d --build
```

- **First time only:** Docker downloads Linux base packages, compiles Blood, and installs the CLIs. This takes **3–6 minutes** and produces a ~1.1 GB image named `transfusion-factory`.
- **Every time after:** It starts in ~2 seconds.

### Checkpoint — verify the factory is alive

```powershell
Invoke-RestMethod http://127.0.0.1:8765/healthz
```

*(macOS / Linux: `curl http://127.0.0.1:8765/healthz`)*

**You should see:** `ok`

Let's also check that unauthorized requests are blocked:

```powershell
curl.exe -s -o NUL -w "%{http_code}`n" http://127.0.0.1:8765/transfusion-factory/mcp
```

**You should see:** `401` (good — that means your bearer token lock is working!).

> **Note:** If you only plan to use **Mode A (stdio)** where your AI tool starts the container automatically, you can stop the background HTTP container later with `docker compose --profile http down`. The `transfusion-factory` image stays built and ready.

---

## Step 6: Connect your AI tool

Choose the section for your tool below. Ready-to-copy files for every tool also live in [`examples/mcp-clients/`](examples/mcp-clients/).

> **Important path rule:** Inside Docker, your Windows folder `C:\code` is mounted as `/repos`. So when your AI tool asks for a `repo_path`, pass `/repos/my-project` (not `C:\code\my-project`).
>
> **Important JSON rule:** In `.json` files on Windows, every backslash must be doubled: `C:\\code` (two backslashes). In `.toml` files, use single quotes `'C:\code:/repos'` so you only need one backslash.

---

### 6A. Claude Code

> **Verified live** against `claude` 2.x and the real `transfusion-factory` Docker image (both stdio and HTTP showed `✔ Connected`).

#### Option 1 — Easiest: HTTP mode (recommended if Step 5 is running)

Replace `YOUR_TOKEN` with the `MCP_AUTH_TOKEN` from your `.env` file:

```powershell
claude mcp add --transport http transfusion-factory http://127.0.0.1:8765/transfusion-factory/mcp --header "Authorization: Bearer YOUR_TOKEN"
```

#### Option 2 — Stdio mode (Claude Code starts & stops Docker automatically)

```powershell
claude mcp add transfusion-factory -- docker run -i --rm -v C:\code:/repos -v factory-data:/data transfusion-factory mcp --db /data/factory.db --pack /app/packs/default.toml --config /app/factory.toml
```

*(Add `--env-file C:\code\transfusion-factory\.env` right before `transfusion-factory` if you want autonomous builds inside stdio mode.)*

#### Option 3 — Project file (`.mcp.json`)

Copy [`examples/mcp-clients/claude-code/mcp-stdio.json`](examples/mcp-clients/claude-code/mcp-stdio.json) or [`mcp-http.json`](examples/mcp-clients/claude-code/mcp-http.json) to `.mcp.json` in your project folder. On first launch, Claude Code will ask you to approve the project MCP server — accept it.

#### Checkpoint

```powershell
claude mcp list
```

**You should see:** `transfusion-factory: ... - ✔ Connected`.

---

### 6B. OpenAI Codex CLI

> **CLI & config syntax verified live** with `codex-cli 0.180.0` (`codex mcp add` + `codex mcp list`).

Codex stores its MCP settings in `%USERPROFILE%\.codex\config.toml` on Windows (`~/.codex/config.toml` on macOS/Linux).

#### Option 1 — HTTP mode (recommended)

First, set `MCP_AUTH_TOKEN` in your PowerShell environment (Codex reads the token from an environment variable so it stays out of `config.toml`):

```powershell
$env:MCP_AUTH_TOKEN = "YOUR_TOKEN"
codex mcp add transfusion-factory --url http://127.0.0.1:8765/transfusion-factory/mcp --bearer-token-env-var MCP_AUTH_TOKEN
```

To keep `MCP_AUTH_TOKEN` set permanently on Windows: `setx MCP_AUTH_TOKEN "YOUR_TOKEN"` (then reopen PowerShell).

#### Option 2 — Stdio mode

```powershell
codex mcp add transfusion-factory -- docker run -i --rm -v C:\code:/repos -v factory-data:/data transfusion-factory mcp --db /data/factory.db --pack /app/packs/default.toml --config /app/factory.toml
```

#### Or paste into `%USERPROFILE%\.codex\config.toml`

See [`examples/mcp-clients/codex/config-http.toml`](examples/mcp-clients/codex/config-http.toml) and [`config-stdio.toml`](examples/mcp-clients/codex/config-stdio.toml):

```toml
[mcp_servers.transfusion-factory]
url = "http://127.0.0.1:8765/transfusion-factory/mcp"
bearer_token_env_var = "MCP_AUTH_TOKEN"
```

#### Checkpoint

```powershell
codex mcp list
```

**You should see:** `transfusion-factory` listed with status `enabled` (and `Auth: Bearer token` for HTTP mode).

---

### 6C. Agy (Google Antigravity CLI)

> **CLI & JSON schema verified live** with `agy` (`agy mcp add` + `agy mcp list` + inspecting the generated `mcp_config.json`).
>
> **Note:** Agy (Google Antigravity CLI) stores global MCP servers in `%USERPROFILE%\.gemini\config\mcp_config.json` (`~/.gemini/config/mcp_config.json` on macOS/Linux) and uses the key `"serverUrl"`. *(If you instead use the separate open-source Google Gemini CLI `@google/gemini-cli`, its file is `~/.gemini/settings.json` and its key is `"httpUrl"`.)*

#### Option 1 — HTTP mode (flags must come BEFORE the server name)

```powershell
agy mcp add --type http -H "Authorization: Bearer YOUR_TOKEN" transfusion-factory http://127.0.0.1:8765/transfusion-factory/mcp
```

#### Option 2 — Stdio mode

```powershell
agy mcp add transfusion-factory -- docker run -i --rm -v C:\code:/repos -v factory-data:/data transfusion-factory mcp --db /data/factory.db --pack /app/packs/default.toml --config /app/factory.toml
```

#### Or edit `%USERPROFILE%\.gemini\config\mcp_config.json` directly

See [`examples/mcp-clients/agy/mcp_config-http.json`](examples/mcp-clients/agy/mcp_config-http.json) and [`mcp_config-stdio.json`](examples/mcp-clients/agy/mcp_config-stdio.json):

```json
{
  "mcpServers": {
    "transfusion-factory": {
      "disabled": false,
      "serverUrl": "http://127.0.0.1:8765/transfusion-factory/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

#### Checkpoint

```powershell
agy mcp list
```

**You should see:** `transfusion-factory` with status `enabled`. Inside an interactive `agy` session, type `/mcp` and press Enter to see `✓` connected and all 12 tools.

---

### 6D. Grok CLI (official xAI CLI)

> **Verified from official xAI docs** ([x.ai/docs/build/features/mcp-servers](https://x.ai/docs/build/features/mcp-servers)). Not executed live because `grok` CLI is not installed on the build box.

The official xAI `grok` CLI stores MCP servers in `%USERPROFILE%\.grok\config.toml` (`~/.grok/config.toml` on macOS/Linux) and also auto-loads project `.mcp.json` files.

#### Option 1 — HTTP mode

```powershell
$env:MCP_AUTH_TOKEN = "YOUR_TOKEN"
grok mcp add --transport http transfusion-factory http://127.0.0.1:8765/transfusion-factory/mcp --header "Authorization: Bearer ${MCP_AUTH_TOKEN}"
```

#### Option 2 — Stdio mode

```powershell
grok mcp add transfusion-factory -- docker run -i --rm -v C:\code:/repos -v factory-data:/data transfusion-factory mcp --db /data/factory.db --pack /app/packs/default.toml --config /app/factory.toml
```

See [`examples/mcp-clients/grok/cli-config.toml`](examples/mcp-clients/grok/cli-config.toml) for the exact TOML file format.

#### Checkpoint

```powershell
grok mcp list
grok mcp doctor transfusion-factory
```

**You should see:** `transfusion-factory` listed and healthy in `grok mcp doctor`.

---

### 6E. Grok Bot (Cloud App — Advanced)

> **Important limitation:** Grok Bot runs in the cloud, **not** on your Windows PC. A `http://127.0.0.1:8765` address only exists inside your own computer, so Grok Bot cannot reach it directly.

To connect Grok Bot (or xAI's Remote MCP API) to Transfusion Factory, you must expose the HTTP endpoint over HTTPS with **two layers of protection**:

1. **Keep `docker-compose.yml` bound to `127.0.0.1:8765`** (never expose port 8765 directly to the internet).
2. **Use a Cloudflare Tunnel (`cloudflared`)** pointing at `http://127.0.0.1:8765` **behind Cloudflare Access** (service token or identity policy), OR run the container on a private VPS behind HTTPS + reverse proxy.
3. **Keep `MCP_AUTH_TOKEN` enabled** (minimum 32+ random characters) and configure Grok Bot's remote MCP connector with:
   - **Server URL:** `https://<your-tunnel-domain>/transfusion-factory/mcp`
   - **Authorization header:** `Bearer <your MCP_AUTH_TOKEN>`

> **Security warning:** Transfusion Factory's coder role runs with full write permissions inside mounted `/repos`. **Never** expose `/transfusion-factory/mcp` to the public internet without HTTPS, Cloudflare Access (or IP allowlist), and a strong bearer token. Mount only a dedicated sandbox repo folder, not your whole drive. See [`examples/mcp-clients/grok/grok-bot-remote-notes.md`](examples/mcp-clients/grok/grok-bot-remote-notes.md) for the step-by-step tunnel checklist.

---

## Step 7: Try your first factory command!

Open your connected AI tool (Claude Code, Codex, Agy, or Grok CLI) and type:

> *"Call `factory_pack_get` on transfusion-factory and tell me what gates are active, then create a test story `HELLO-1` for `/repos/my-test-repo` with request `Add a --version flag that prints 1.0.0`."*

**You should see:**
- Your AI tool calls `factory_pack_get` and receives the methodology pack (`default.toml`: G0 Discovery, G1 Reuse Audit, G2 Architecture, Plan Gate, Build).
- Your AI tool calls `factory_story_create` and gets back `HELLO-1` in state `Intake` (or `G0`), recorded in the SQLite ledger at `/data/factory.db`.
- Remember: **only a human** can approve the Plan Gate (in `human` mode) or unblock a `Blocked` story. By default, the MCP server refuses human-only calls from AI agents — you approve from your terminal with:

```powershell
docker compose run --rm stdio approve --db /data/factory.db --story-id HELLO-1 --actor human
```

---

## Step 8 (Optional): Let the factory drive AI tools (`factory.toml`)

This is **Direction B** — when the factory itself runs agents during `run` or `factory_build_start`.

### How `factory.toml` works

Open [`factory.toml`](factory.toml). Each of the 5 roles (`discovery`, `reuse_audit`, `architect`, `coder`, `reviewer`) just names a command (`cli`) and its flags (`args`). In `src/agents.blood`, the factory runs:

```
<cli> <...args> "<prompt>"
```

and extracts the ```json ... ``` block from stdout. Because that adapter is **completely generic**, you can swap in **any CLI** that accepts a prompt as its last argument and prints text to stdout — **no Blood code changes required**:

| CLI | Works as a `factory.toml` role? | Pre-installed in Docker image? | Env var needed |
|---|---|---|---|
| **`claude`** (Claude Code) | Yes (default for discovery, reuse_audit, architect, coder) | **Yes** | `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` |
| **`agy`** (Antigravity CLI) | Yes (default for reviewer) | **Yes** | `GEMINI_API_KEY` |
| **`codex`** (OpenAI Codex CLI) | **Yes** via `codex exec` (flags verified via `codex exec --help`, v0.180.0) | No (add `npm install -g @openai/codex` to Dockerfile or run natively/WSL) | `OPENAI_API_KEY` |
| **`grok`** (Official xAI CLI) | **Yes** via `grok --no-auto-update --output-format plain -p` (verified from xAI docs) | No (install `grok` in Dockerfile or run natively/WSL) | `XAI_API_KEY` |

See [`examples/mcp-clients/factory-roles/factory-codex.toml`](examples/mcp-clients/factory-roles/factory-codex.toml) for a ready-to-use `factory.toml` that uses **Codex as coder** and **Agy (or Claude) as adversarial reviewer**, plus the 2-line Dockerfile addition to bake `@openai/codex` into your container.

---

## Troubleshooting

### 1. "Cannot connect to the Docker daemon" / "error during connect: ... docker_engine"
- **Cause:** Docker Desktop is not running.
- **Fix:** Open **Docker Desktop** from the Windows Start menu and wait until the bottom-left indicator turns green (**Engine running**), then retry your command.

### 2. "WSL 2 installation is incomplete" / virtualization error
- **Cause:** Windows needs WSL 2 enabled or updated.
- **Fix:** Open PowerShell **as Administrator** (right-click PowerShell → *Run as administrator*) and run:
  ```powershell
  wsl --install
  wsl --update
  ```
  Restart your PC. If it still complains about virtualization, enable **Intel VT-x** or **AMD-V (SVM)** in your PC's BIOS/UEFI settings.

### 3. "Bind for 127.0.0.1:8765 failed: port is already allocated"
- **Cause:** Another program (or an older factory container) is already using port 8765.
- **Fix:** Either stop the old container (`docker compose --profile http down`) or change `MCP_HTTP_PORT=8766` in `.env`, restart with `docker compose --profile http up -d`, and use port `8766` in your AI tool's URL.

### 4. `401 Unauthorized` when connecting over HTTP
- **Cause:** Missing or mismatched `Authorization: Bearer <token>` header, or `MCP_AUTH_TOKEN` in `.env` is shorter than 16 characters.
- **Fix:**
  1. Check `docker compose logs http` — if the token was too short, the container prints why it refused to start.
  2. Make sure the token in your AI tool config matches `MCP_AUTH_TOKEN` in `.env` **character for character**, with no trailing spaces or quotes.
  3. After editing `.env`, restart the container: `docker compose --profile http up -d --force-recreate`.

### 5. Git says `fatal: detected dubious ownership in repository`
- **Cause:** On Windows, files mounted into Linux containers look like they belong to a different user.
- **Fix:** Our Docker image already runs `git config --system safe.directory '*'` automatically. If you ever see this running natively or in WSL, run:
  ```bash
  git config --global --add safe.directory '*'
  ```

### 6. "Permission denied" on mounted `/repos` or Docker socket
- **Windows:** Open **Docker Desktop → Settings → Resources → File Sharing** (when using Hyper-V) or make sure your repo is in a normal folder like `C:\code` (not inside `C:\Windows` or a OneDrive-locked folder).
- **Linux:** Your user is not in the `docker` group. Either run `sudo usermod -aG docker $USER` and log out/back in, or prefix Docker commands with `sudo`.

### 7. My AI tool does not see the 12 factory tools
1. **Restart** your AI tool after adding the MCP config.
2. **Check connection health:**
   - Claude Code: `claude mcp list` (if using `.mcp.json`, make sure you approved the server prompt).
   - Codex: `codex mcp list` (for HTTP mode, verify `echo $env:MCP_AUTH_TOKEN` is not empty!).
   - Agy: `agy mcp list` and `/mcp` inside Agy.
   - Grok CLI: `grok mcp doctor transfusion-factory`.
3. **Check Windows JSON backslashes:** In `.json` files, `C:\code` is invalid JSON — it **must** be `C:\\code`.
4. **Check that only one stdio client uses the ledger at a time:** If you want Claude Code and Agy open at the same time, use **Mode B (HTTP)** so one container owns `/data/factory.db`.
