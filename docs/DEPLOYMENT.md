# Deployment & Operations Guide — MyFirstAIChatbot 2.0

## Why Render / Railway (Not Static-Only Hosting)

MyFirstAIChatbot 2.0 uses a persistent **Node.js + Express** backend that provides:
- Real-time **Server-Sent Events (SSE)** streaming
- Server-only **`GEMINI_API_KEY`** protection
- Audio uploads (`POST /api/transcribe` via `gemini-transcribe-1`)
- File-based chat persistence (`data/chats.json` / configurable `DATA_DIR`)

Because of SSE streaming, audio transcription latency, and server-side secrets, a **long-running Node.js Web Service** (such as **Render** or **Railway**) fits much better than static-only hosting.

---

## 1. Prerequisites

1. Install **Git** ([https://git-scm.com/downloads](https://git-scm.com/downloads)) and create a **private GitHub repository**.
2. Push this project folder to GitHub — verify `.gitignore` excludes `node_modules/`, `data/`, and `.env*`:
   ```powershell
   cd c:\Users\ITCELL\Downloads\MyFirstAIChatbot-2.0
   git init
   git add .
   git status   # Confirm NO .env or data/chats.json files appear!
   git commit -m "Prepare MyFirstAIChatbot 2.0 for staging"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-private-repo>.git
   git push -u origin main
   ```

---

## 2. Staging Deployment (Render — Recommended)

1. Sign in to [https://render.com](https://render.com) with GitHub.
2. Click **New → Blueprint** (uses [render.yaml](../render.yaml)) *or* **New → Web Service**.
3. Select your private repository.
4. Confirm settings:
   - **Service name:** `myfirstaichatbot-staging`
   - **Runtime:** Node (`>=20.0.0`)
   - **Build command:** `npm ci --omit=dev`
   - **Start command:** `npm start`
   - **Health Check Path:** `/api/health`
5. Under **Environment Variables**, add:
   - `GEMINI_API_KEY` = *(your staging Gemini API key — ideally a separate restricted key from production)*
   - `NODE_ENV` = `production`
   - `HOST` = `0.0.0.0`
   - `TRUST_PROXY` = `1`
   - `DEFAULT_TIMEZONE` = `Asia/Kolkata`
   - `GEMINI_MODEL` = `gemini-helium`
6. Click **Create Web Service / Apply** and wait for status **Live**.
7. Verify your staging URL (`https://myfirstaichatbot-staging.onrender.com`):
   - `https://<staging-url>/api/health` → returns `"ok": true, "apiKeyConfigured": true` (no secret!)
   - Open `https://<staging-url>/` in desktop & mobile browsers and run the [External Testing Checklist](./EXTERNAL_TESTING.md).

### Alternative: Docker / Railway
- The included [Dockerfile](../Dockerfile) builds a non-root `node:22-alpine` image (`PORT=3000`, `HOST=0.0.0.0`, `HEALTHCHECK` on `/api/health`).
- Set the same environment variables in Railway's **Variables** tab and deploy from the repo or `Dockerfile`.

---

## 3. Production Deployment (Do NOT Publish Until Staging Passes)

Once external testers approve staging and all reported issues are resolved:

1. Create a **separate** production Web Service (e.g., `myfirstaichatbot-prod`) using a **separate production `GEMINI_API_KEY`** with billing/quota alerts configured in Google AI Studio / Cloud Console.
2. On paid Render/Railway tiers, attach a **Persistent Disk** (e.g., mounted at `/var/data`) and set `DATA_DIR=/var/data` so chat history survives redeploys.
3. Verify:
   - HTTPS is enforced automatically (`Strict-Transport-Security` activates behind HTTPS proxy)
   - `NODE_ENV=production`, `HOST=0.0.0.0`, `TRUST_PROXY=1`
   - `/api/health` returns `ok: true` and `apiKeyConfigured: true`
   - Cross-origin `POST` tests return `403`
   - Run `npm run check` and `npm run verify-api` before tagging a release.

---

## 4. Known Limitations

- **No user accounts / multi-user isolation:** The app intentionally has no authentication, so anyone with the staging/production URL shares the same server-side `data/chats.json` chat list. For private external testing, keep the staging URL unlisted or use platform access controls (e.g., Render/Cloudflare Access) until per-user accounts or client-side storage are added.
- **Ephemeral filesystem on free tiers:** Free cloud containers reset `data/chats.json` on redeploy/sleep unless `DATA_DIR` points to a mounted persistent disk.
- **Web Speech TTS browser differences:** Voice output (`speechSynthesis`) voice quality and Hindi/English voice availability depend on the visitor's OS/browser.
- **Mic recording size limit:** Audio uploads for `/api/transcribe` are capped at `120s` / `14 MB` base64.
- **In-memory rate limiting:** Resets when the server restarts; sufficient for single-instance staging/small deployments.

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| --- | --- |
| `API key missing` / HTTP `503` | `GEMINI_API_KEY` not set in hosting environment variables or local Windows User Env; set it and restart/redeploy. |
| `UNABLE_TO_VERIFY_LEAF_SIGNATURE` on Windows corporate network | Use `npm.cmd run start:win` (uses Node's `--use-system-ca` flag). Do **not** use `--use-system-ca` on older Linux Node 20 hosts — `npm start` uses plain `node server.js`. |
| `429 Rate limit reached` | Either app rate limit (`25` msgs/min, `15` transcriptions/min, `6` verify/min) or Gemini API quota limit; wait a minute and retry. |
| `403 Cross-origin request rejected` | Mutating API call came from a different `Origin` than the server `Host`; open the app directly from its own URL. |
| Mic button shows permission denied | Allow Microphone permission for the HTTPS site URL in Chrome/Edge/Safari settings and reload. |
| Chats vanish after redeploy on Render free tier | Expected without a persistent disk — mount a disk at `/var/data` and set `DATA_DIR=/var/data`. |
