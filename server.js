import express from "express";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");

const MODEL_CATALOG = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    shortLabel: "Flash-Lite",
    description: "Fastest responses for quick questions",
    speedHint: "~4s",
    badge: "Default",
    thinkingLevel: null,
  },
  {
    id: "gemini-helium",
    label: "Gemini Helium",
    shortLabel: "Helium",
    description: "Balanced model for everyday chat & coding",
    speedHint: "Balanced",
    badge: "Balanced",
    thinkingLevel: "low",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    shortLabel: "4 Neon",
    description: "Stronger intelligence for complex tasks",
    speedHint: "Smart",
    badge: "Advanced",
    thinkingLevel: "medium",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    shortLabel: "4 Carbon",
    description: "Deepest reasoning for hard coding & analysis",
    speedHint: "Deep",
    badge: "Pro",
    thinkingLevel: "medium",
  },
];

const ALLOWED_MODELS = new Map(MODEL_CATALOG.map((m) => [m.id, m]));
const DEFAULT_MODEL = ALLOWED_MODELS.has(process.env.GEMINI_MODEL)
  ? process.env.GEMINI_MODEL
  : "gemini-3.5-flash-lite";

const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || "Asia/Kolkata";

const PERSONALITY_MODES = [
  {
    id: "buddy",
    label: "Buddy",
    icon: "✨",
    description: "Warm, friendly, easy-going AI companion",
    instruction:
      "Speak warmly like a sharp, approachable AI buddy. Keep explanations natural, clear, and encouraging.",
  },
  {
    id: "architect",
    label: "Architect",
    icon: "⌘",
    description: "Precision engineering & crisp technical depth",
    instruction:
      "Respond like a senior software architect. Prioritize clean structure, edge cases, performance, and production-ready code.",
  },
  {
    id: "coach",
    label: "Coach",
    icon: "◈",
    description: "Step-by-step teacher that builds intuition",
    instruction:
      "Respond like a patient, structured coach. Break concepts into clear numbered steps with simple analogies.",
  },
  {
    id: "concise",
    label: "Concise",
    icon: "▸",
    description: "Ultra-brief, direct answers with zero fluff",
    instruction:
      "Be extremely concise and direct. Lead with the exact answer in as few words as needed.",
  },
];

const ALLOWED_MODES = new Map(PERSONALITY_MODES.map((m) => [m.id, m]));
const DEFAULT_MODE = "buddy";

const BASE_SYSTEM_INSTRUCTION =
  "You are MyFirstAIChatbot 2.0, an original, intelligent, and reliable AI assistant. " +
  "Format responses clearly using Markdown when appropriate (headings, bullet lists, tables, and fenced code blocks with language tags).";

const MAX_MESSAGE_LENGTH = 16000;
const MAX_HISTORY_TURNS = 20;
const MAX_HISTORY_ITEM_LENGTH = 8000;
const MAX_TOTAL_HISTORY_LENGTH = 32000;

// ---------------------------------------------------------------------------
// Live Date & Time Intelligence (authoritative per-request system clock)
// ---------------------------------------------------------------------------
function resolveSafeTimezone(tz) {
  const candidate = typeof tz === "string" && tz.trim().length > 0 ? tz.trim() : DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function getDatePartsInTz(date, timeZone) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const map = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const hourNum = map.hour === "24" ? 0 : Number(map.hour);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    weekday: map.weekday,
    hour: hourNum,
    minute: Number(map.minute),
    second: Number(map.second),
    isoDate: `${map.year}-${map.month}-${map.day}`,
  };
}

function formatCalendarDate(utcNoonDate) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(utcNoonDate);
}

function buildDateTimeContext(nowDate = new Date(), requestedTimeZone = DEFAULT_TIMEZONE) {
  const timeZone = resolveSafeTimezone(requestedTimeZone);
  const p = getDatePartsInTz(nowDate, timeZone);

  const time12 = new Intl.DateTimeFormat("en-IN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(nowDate);

  const time24 = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}:${String(p.second).padStart(2, "0")}`;

  const localTodayUtcNoon = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0));
  const addDays = (days) => new Date(localTodayUtcNoon.getTime() + days * 86_400_000);

  const yesterday = addDays(-1);
  const tomorrow = addDays(1);
  const nextWeek = addDays(7);
  const jan1NextYear = new Date(Date.UTC(p.year + 1, 0, 1, 12, 0, 0));

  const tzLabel =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
      .formatToParts(nowDate)
      .find((part) => part.type === "timeZoneName")?.value || timeZone;

  return {
    timeZone,
    tzOffset: tzLabel,
    isoDate: p.isoDate,
    weekday: p.weekday,
    today: formatCalendarDate(localTodayUtcNoon),
    yesterday: formatCalendarDate(yesterday),
    tomorrow: formatCalendarDate(tomorrow),
    nextWeek: formatCalendarDate(nextWeek),
    nextNewYear: formatCalendarDate(jan1NextYear),
    time12,
    time24,
    year: p.year,
    month: p.month,
    day: p.day,
  };
}

function buildSystemInstruction(timeZone, nowDate = new Date(), modeId = DEFAULT_MODE) {
  const ctx = buildDateTimeContext(nowDate, timeZone);
  const mode = ALLOWED_MODES.get(modeId) || ALLOWED_MODES.get(DEFAULT_MODE);
  return (
    `${BASE_SYSTEM_INSTRUCTION}\n` +
    `Active personality mode (${mode.label}): ${mode.instruction}\n\n` +
    `LIVE SYSTEM CLOCK (Authoritative — always use this instead of training data):\n` +
    `- Timezone: ${ctx.timeZone} (${ctx.tzOffset})\n` +
    `- Current Date: ${ctx.today} (${ctx.isoDate})\n` +
    `- Current Day of Week: ${ctx.weekday}\n` +
    `- Current Time: ${ctx.time12} (${ctx.time24} 24-hour)\n` +
    `- Yesterday: ${ctx.yesterday}\n` +
    `- Tomorrow: ${ctx.tomorrow}\n` +
    `- Same day next week (+7 days): ${ctx.nextWeek}\n` +
    `- 1 January ${ctx.year + 1}: ${ctx.nextNewYear}\n` +
    `Rules: Never guess or invent today's date, day, or current time. Always answer date/time/relative-date questions (today, tomorrow, yesterday, next week, upcoming dates) using the live clock above and exact Gregorian calendar arithmetic.`
  );
}

// ---------------------------------------------------------------------------
// Gemini Client (strictly reads process.env.GEMINI_API_KEY; never exposes it)
// ---------------------------------------------------------------------------
function hasApiKey() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

let cachedClient = null;
let cachedBetaClient = null;

function getGeminiClient() {
  if (!hasApiKey()) {
    const err = new Error(
      "GEMINI_API_KEY is not configured in the server environment. Set the GEMINI_API_KEY secret and restart the server."
    );
    err.statusCode = 503;
    err.code = "API_KEY_MISSING";
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      httpOptions: { timeout: 90_000 },
    });
  }
  return cachedClient;
}

function getGeminiBetaClient() {
  if (!hasApiKey()) {
    const err = new Error(
      "GEMINI_API_KEY is not configured in the server environment. Set the GEMINI_API_KEY secret and restart the server."
    );
    err.statusCode = 503;
    err.code = "API_KEY_MISSING";
    throw err;
  }
  if (!cachedBetaClient) {
    cachedBetaClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      httpOptions: { apiVersion: "v1beta", timeout: 60_000 },
    });
  }
  return cachedBetaClient;
}

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/aac",
  "audio/flac",
]);

function normalizeAudioMimeType(rawMime) {
  const base = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (base === "audio/x-wav") return "audio/wav";
  if (base === "audio/mp3") return "audio/mpeg";
  return ALLOWED_AUDIO_MIME_TYPES.has(base) ? base : null;
}

function redactSecrets(text) {
  let out = String(text || "");
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey.length >= 8) {
    out = out.split(envKey).join("[REDACTED]");
  }
  out = out.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]");
  return out;
}

function classifyGeminiError(err) {
  const rawMessage = String(err?.message || "Unexpected Gemini API error.");
  const status = Number(err?.status || err?.statusCode || 0);
  const safeMessage = redactSecrets(rawMessage);

  if (err?.code === "API_KEY_MISSING") {
    return { status: 503, code: "API_KEY_MISSING", message: safeMessage };
  }
  if (status === 401 || /api key|unauthenticated|invalid.*key/i.test(safeMessage)) {
    return {
      status: 401,
      code: "INVALID_API_KEY",
      message: "Authentication failed with the Gemini API. Please verify your GEMINI_API_KEY secret is valid and active.",
    };
  }
  if (status === 403 || /permission|forbidden/i.test(safeMessage)) {
    return {
      status: 403,
      code: "PERMISSION_DENIED",
      message: "Access denied by the Gemini API. Check that your API key has permission to access the selected model.",
    };
  }
  if (status === 429 || /quota|rate limit|resource_exhausted/i.test(safeMessage)) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message: "Rate limit or quota reached on the Gemini API. Please wait a moment and try again.",
    };
  }
  if (status === 404 || /not found/i.test(safeMessage)) {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: "Requested Gemini resource or model was not found.",
    };
  }
  if (/fetch failed|enotfound|econnrefused|etimedout|network/i.test(safeMessage)) {
    return {
      status: 502,
      code: "NETWORK_ERROR",
      message: "Unable to reach Google's Gemini API. Please check your internet connection and try again.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: err?.code || "GEMINI_ERROR",
    message: safeMessage,
  };
}

// ---------------------------------------------------------------------------
// Stateless request helpers (NO visitor conversation history stored on server)
// ---------------------------------------------------------------------------
function sanitizeClientHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const valid = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_TURNS)) {
    if (!item || (item.role !== "user" && item.role !== "assistant")) continue;
    if (typeof item.content !== "string") continue;
    const trimmed = item.content.trim();
    if (!trimmed) continue;
    valid.push({
      role: item.role,
      content: trimmed.slice(0, MAX_HISTORY_ITEM_LENGTH),
    });
  }
  // Enforce total character budget from newest backward
  const kept = [];
  let total = 0;
  for (let i = valid.length - 1; i >= 0; i -= 1) {
    const len = valid[i].content.length;
    if (total + len > MAX_TOTAL_HISTORY_LENGTH) break;
    kept.unshift(valid[i]);
    total += len;
  }
  return kept;
}

function formatConversationPrompt(history, latestUserText) {
  if (!history || history.length === 0) return latestUserText;
  const transcript = history
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");
  return `Previous conversation context (for this visitor only):\n${transcript}\n\nUser: ${latestUserText}`;
}

function createRateLimiter({ maxRequests, windowMs, message }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || "local";
    const cutoff = now - windowMs;
    const timestamps = (buckets.get(key) || []).filter((t) => t > cutoff);
    if (timestamps.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        error: message || "Too many requests. Please wait a moment and try again.",
        code: "RATE_LIMITED",
      });
    }
    timestamps.push(now);
    buckets.set(key, timestamps);
    if (buckets.size > 500) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((t) => t <= cutoff)) buckets.delete(k);
      }
    }
    next();
  };
}

const verifyLimiter = createRateLimiter({
  maxRequests: 6,
  windowMs: 60_000,
  message: "Too many API verification attempts. Please wait a minute.",
});

const chatStreamLimiter = createRateLimiter({
  maxRequests: 25,
  windowMs: 60_000,
  message: "Message rate limit reached. Please slow down and try again shortly.",
});

const transcribeLimiter = createRateLimiter({
  maxRequests: 15,
  windowMs: 60_000,
  message: "Too many voice transcription requests. Please wait a moment and try again.",
});

function writeSse(res, event, payload) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

// ---------------------------------------------------------------------------
// Express app (strictly stateless — zero shared visitor chat storage)
// ---------------------------------------------------------------------------
const app = express();
app.disable("x-powered-by");

if (isProduction || process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), geolocation=(), microphone=(self)");
  if (isProduction && (req.secure || req.headers["x-forwarded-proto"] === "https")) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
  );
  next();
});

// Same-origin guard for mutating API routes when an Origin header is sent
app.use("/api", (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    const originHost = new URL(origin).host;
    if (originHost && req.headers.host && originHost !== req.headers.host) {
      return res.status(403).json({ error: "Cross-origin request rejected." });
    }
  } catch {
    return res.status(403).json({ error: "Invalid Origin header." });
  }
  next();
});

// Dedicated larger JSON limit only for base64 audio transcription (keeps 256kb strict everywhere else)
app.post(
  "/api/transcribe",
  transcribeLimiter,
  express.json({ limit: "16mb" }),
  async (req, res) => {
    const audioBase64 = typeof req.body?.audio === "string" ? req.body.audio.trim() : "";
    if (!audioBase64) {
      return res.status(400).json({ error: "No audio data received." });
    }
    if (audioBase64.length > 14_000_000) {
      return res.status(413).json({ error: "Recording is too large. Please keep voice clips under 2 minutes." });
    }
    const cleanMime = normalizeAudioMimeType(req.body?.mimeType);
    if (!cleanMime) {
      return res.status(400).json({ error: "Unsupported audio format." });
    }

    const langMode = typeof req.body?.lang === "string" ? req.body.lang : "en-IN";
    let languageCodes = [];
    if (langMode === "hi-IN") {
      languageCodes = ["hi-IN"];
    } else if (langMode === "en-IN") {
      languageCodes = ["en-IN"];
    } else if (langMode === "hinglish") {
      languageCodes = ["hi-IN", "en-IN"];
    }

    try {
      const aiBeta = getGeminiBetaClient();
      const interaction = await aiBeta.interactions.create({
        model: "gemini-transcribe-1",
        store: false,
        input: [
          {
            type: "audio",
            data: audioBase64,
            mime_type: cleanMime,
          },
        ],
        generation_config: {
          transcription_config: {
            mode: "smart",
            ...(languageCodes.length > 0 ? { language_codes: languageCodes } : {}),
          },
        },
      });
      const text = String(interaction.output_text || "").trim();
      return res.json({ ok: true, text, model: "gemini-transcribe-1" });
    } catch (err) {
      const info = classifyGeminiError(err);
      console.error(`[Transcribe Error] ${info.code}: ${info.message}`);
      return res.status(info.status).json({ error: info.message, code: info.code });
    }
  }
);

app.use(express.json({ limit: "256kb" }));
app.use(
  "/assets",
  express.static(path.join(__dirname, "public", "assets"), {
    maxAge: isProduction ? "7d" : 0,
    etag: true,
  })
);
app.use(
  express.static(path.join(__dirname, "public"), {
    maxAge: 0,
    etag: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".html") || filePath.endsWith(".js") || filePath.endsWith(".css")) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  })
);

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    app: "MyFirstAIChatbot 2.0",
    storageMode: "client-local",
    apiKeyConfigured: hasApiKey(),
    defaultModel: DEFAULT_MODEL,
    defaultMode: DEFAULT_MODE,
    defaultTimezone: DEFAULT_TIMEZONE,
    modes: PERSONALITY_MODES.map(({ id, label, icon, description }) => ({
      id,
      label,
      icon,
      description,
    })),
    models: MODEL_CATALOG.map(({ id, label, shortLabel, description, speedHint, badge }) => ({
      id,
      label,
      shortLabel,
      description,
      speedHint,
      badge,
    })),
  });
});

app.get("/api/time", (req, res) => {
  const requestedTz = typeof req.query?.tz === "string" ? req.query.tz : DEFAULT_TIMEZONE;
  res.json(buildDateTimeContext(new Date(), requestedTz));
});

app.post("/api/verify", verifyLimiter, async (req, res) => {
  const started = Date.now();
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: DEFAULT_MODEL,
      store: false,
      input: "Reply with exactly: OK",
      system_instruction: "Respond concisely with OK.",
      ...(DEFAULT_MODEL === "gemini-helium"
        ? { generation_config: { thinking_level: "low" } }
        : {}),
    });
    res.json({
      ok: true,
      model: DEFAULT_MODEL,
      latencyMs: Date.now() - started,
      reply: (interaction.output_text || "").trim(),
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ ok: false, error: info.message, code: info.code });
  }
});

// Stateless SSE streaming endpoint — receives only this visitor's local history
// and never stores, caches, or logs visitor conversations on the server.
app.post("/api/chat/stream", chatStreamLimiter, async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) {
    return res.status(400).json({ error: "Message content cannot be empty." });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Message is too long (maximum ${MAX_MESSAGE_LENGTH} characters).`,
    });
  }

  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = classifyGeminiError(err);
    return res.status(info.status).json({ error: info.message, code: info.code });
  }

  const requestedModel = req.body?.model;
  const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;
  const modelMeta = ALLOWED_MODELS.get(model);
  const requestedMode = req.body?.mode;
  const mode = ALLOWED_MODES.has(requestedMode) ? requestedMode : DEFAULT_MODE;
  const history = sanitizeClientHistory(req.body?.history);
  const promptInput = formatConversationPrompt(history, message);
  const dynamicInstruction = buildSystemInstruction(req.body?.timezone, new Date(), mode);

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  writeSse(res, "meta", { model, mode });

  let assistantText = "";
  let usage = null;

  try {
    const params = {
      model,
      store: false,
      input: promptInput,
      system_instruction: dynamicInstruction,
      stream: true,
    };
    if (modelMeta?.thinkingLevel) {
      params.generation_config = { thinking_level: modelMeta.thinkingLevel };
    }

    const stream = await ai.interactions.create(params);
    for await (const event of stream) {
      if (clientClosed) break;

      if (event.event_type === "step.delta") {
        if (event.delta?.type === "text" && typeof event.delta.text === "string") {
          assistantText += event.delta.text;
          writeSse(res, "delta", { text: event.delta.text });
        }
      } else if (event.event_type === "interaction.completed") {
        if (event.interaction?.usage) {
          usage = event.interaction.usage;
        }
      } else if (event.event_type === "error") {
        const errObj = new Error(event.error?.message || "Streaming error from Gemini API.");
        errObj.code = event.error?.code || "STREAM_ERROR";
        throw errObj;
      }
    }

    writeSse(res, "done", {
      model,
      content: assistantText || (clientClosed ? "" : "I didn't generate a response. Please try again."),
      usage,
      aborted: clientClosed,
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    console.error(`[Gemini Error] ${info.code}: ${info.message}`);
    writeSse(res, "error", {
      code: info.code,
      message: info.message,
      status: info.status,
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Explicitly block any legacy shared /api/chats endpoints
app.use("/api/chats", (_req, res) => {
  res.status(404).json({ error: "Not found. Chat history is stored privately in each visitor's browser." });
});

app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api/")) {
    return res.sendFile(path.join(__dirname, "public", "index.html"));
  }
  next();
});

app.use((err, req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request payload is too large." });
  }
  console.error("[Server Error]", redactSecrets(err?.message || err));
  res.status(500).json({ error: "Internal server error." });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`MyFirstAIChatbot 2.0 running at http://${HOST}:${PORT}`);
  console.log(`Environment: ${isProduction ? "production" : "development"}`);
  console.log(`Storage mode: client-local (strict per-browser isolation)`);
  console.log(`Default model: ${DEFAULT_MODEL}`);
  console.log(`GEMINI_API_KEY configured: ${hasApiKey() ? "YES" : "NO"}`);
});

function gracefulShutdown(signal) {
  console.log(`Received ${signal}; shutting down cleanly...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
