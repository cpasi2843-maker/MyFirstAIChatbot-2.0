# MyFirstAIChatbot 2.0

An original, voice-enabled AI assistant web application built with **Node.js**, **Express**, and **Google's Gemini API** (`@google/genai` Interactions API + `gemini-transcribe-1`), featuring the **Aurora Dark** & **Obsidian** design system.

## Highlights

- **Original Aurora Dark & Obsidian UI** — Ambient lighting, subtle grain texture, frosted glass surfaces, bespoke seamless 3D glowing orbs, and a live ticking futuristic digital clock (`IST` / local timezone)
- **Soft Aurora Voice Experience** — **No harsh red recording glow**; soft cyan/lavender breathing halo + real live Web Audio API waveform (`AnalyserNode`)
- **Reliable Voice Input (STT)** — `MediaRecorder` → `POST /api/transcribe` (`gemini-transcribe-1`, supports **English, Hindi & Hinglish**) with legacy Web Speech API fallback
- **Text-to-Speech (TTS)** — Browser `speechSynthesis` with sentence chunking for long replies, `All`/`EN`/`HI` voice filter, `Listen` / `Pause` / `Resume` / `Stop`, and active-response glow
- **Date & Time Intelligence** — Fresh live system clock injected per Gemini request (`Asia/Kolkata` default + browser timezone) with verified Yesterday/Today/Tomorrow/Next-Week anchors and `GET /api/time`
- **4 Gemini Models + 4 Personality Modes** — `gemini-helium`, `gemini-3.5-flash-lite`, `gemini-4-neon`, `gemini-4-carbon`; **Buddy**, **Architect**, **Coach**, and **Concise** modes
- **Full Chat Workspace** — SSE real-time streaming, Stop, Regenerate, Edit & Resend, Retry deduplication, `?chat=<id>` reload restore, Pin/Unpin, Search, Inline Rename, Delete modal, Clear all history, `.md`/`.json` Export, GFM tables, offline syntax highlighting, Wrap/Save/Copy
- **Production & Security Hardened** — Server-only `GEMINI_API_KEY`, exact-string + regex secret redaction, strict CSP, HSTS (on HTTPS prod), `Permissions-Policy`, same-origin `403` guard, rate limiting, `90s` upstream timeout, graceful shutdown, and zero `npm audit` vulnerabilities

## Quick Start (Local Development)

### Prerequisites
- **Node.js >= 20.0.0**
- Existing **`GEMINI_API_KEY`** set in your environment secrets (never commit keys)

### Windows PowerShell
```powershell
cd c:\Users\ITCELL\Downloads\MyFirstAIChatbot-2.0
npm.cmd install
npm.cmd run check
npm.cmd run verify-api:win
npm.cmd run start:win
```

### Linux / macOS / Cloud
```bash
npm ci --omit=dev
npm run check
npm run verify-api
npm start
```

Open **http://127.0.0.1:3000**.

## Documentation Package

- [Deployment & Operations Guide (Staging & Production)](./docs/DEPLOYMENT.md)
- [External Tester Checklist & Feedback Template](./docs/EXTERNAL_TESTING.md)
- [Environment Variables Template](./.env.example)
- [Render Blueprint Config](./render.yaml) & [Dockerfile](./Dockerfile)

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+O` / `Cmd+Shift+O` | New Chat |
| `Ctrl+K` / `Cmd+K` | Focus Search Chats |
| `Enter` | Send message (`Shift+Enter` for newline) |
| `Escape` | Stop recording / close popover, modal, or drawer |

## API Endpoints

- `GET /api/health` — Readiness check, model/mode catalog, boolean `apiKeyConfigured` (never exposes keys)
- `GET /api/time?tz=Asia/Kolkata` — Live formatted date/time context and relative-date anchors
- `POST /api/verify` — Live Gemini API connectivity check (rate-limited: `6/min`)
- `POST /api/transcribe` — Audio transcription via `gemini-transcribe-1` (rate-limited: `15/min`, `16mb` body limit)
- `GET /api/chats` / `POST /api/chats` / `DELETE /api/chats` — List, create, or clear all conversations
- `GET /api/chats/:id` / `PATCH /api/chats/:id` / `DELETE /api/chats/:id` — Read, rename/pin, or delete one conversation
- `GET /api/chats/:id/export?format=md|json` — Export conversation (omits internal interaction IDs)
- `POST /api/chats/:id/truncate` — Truncate before message ID (used by Edit & resend)
- `POST /api/chats/:id/regenerate` — Regenerate last assistant reply over SSE (rate-limited: `25/min`)
- `POST /api/chats/:id/messages` — Stream Gemini response over SSE (supports `retryMessageId`, `mode`, `timezone`, rate-limited: `25/min`)
