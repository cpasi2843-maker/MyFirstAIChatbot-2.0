import express from "express";
import { GoogleGenAI } from "@google/genai";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, "data");
const CHATS_FILE = path.join(DATA_DIR, "chats.json");

const MODEL_CATALOG = [
  {
    id: "gemini-helium",
    label: "Gemini Helium",
    shortLabel: "Helium",
    description: "Balanced default for everyday chat & coding",
    speedHint: "Balanced",
    badge: "Default",
    thinkingLevel: "low",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    shortLabel: "Flash-Lite",
    description: "Fastest responses for quick questions",
    speedHint: "~4s",
    badge: "Fast",
    thinkingLevel: null,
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
  : "gemini-helium";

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

  // Anchor calendar arithmetic to UTC noon of the user's LOCAL calendar date (immune to DST & midnight drift)
  const localTodayUtcNoon = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0));
  const addDays = (days) => new Date(localTodayUtcNoon.getTime() + days * 86_400_000);

  const yesterday = addDays(-1);
  const tomorrow = addDays(1);
  const nextWeek = addDays(7);

  // Also include the upcoming New Year date so queries like "1 January 2027" have an exact verified anchor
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

const MAX_MESSAGE_LENGTH = 16000;
const CHAT_ID_PATTERN = /^[a-f0-9-]{8,64}$/i;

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

  // Never leak accidental secret fragments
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
// Persistent JSON chat store (atomic writes inside ./data/chats.json)
// ---------------------------------------------------------------------------
let storeQueue = Promise.resolve();

async function ensureStore() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  if (!fs.existsSync(CHATS_FILE)) {
    await fsp.writeFile(CHATS_FILE, JSON.stringify({ chats: [] }, null, 2), "utf8");
  }
}

async function readStore() {
  await ensureStore();
  try {
    const raw = await fsp.readFile(CHATS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.chats) ? parsed : { chats: [] };
  } catch {
    return { chats: [] };
  }
}

async function writeStore(data) {
  await ensureStore();
  const tmpPath = `${CHATS_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await fsp.rename(tmpPath, CHATS_FILE);
}

function mutateStore(fn) {
  const run = storeQueue.then(async () => {
    const store = await readStore();
    const result = await fn(store);
    await writeStore(store);
    return result;
  });
  storeQueue = run.catch(() => {});
  return run;
}

function summarizeChat(chat) {
  const lastMsg = chat.messages[chat.messages.length - 1];
  return {
    id: chat.id,
    title: chat.title,
    model: chat.model || DEFAULT_MODEL,
    pinned: Boolean(chat.pinned),
    messageCount: chat.messages.length,
    preview: lastMsg ? lastMsg.content.slice(0, 90).replace(/\s+/g, " ") : "",
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
  };
}

function sanitizeFilename(title) {
  const base = String(title || "chat")
    .replace(/[^a-z0-9-_ ]+/gi, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return base || "chat";
}

function formatChatAsMarkdown(chat) {
  const lines = [
    `# ${chat.title || "Conversation"}`,
    "",
    `- **Exported:** ${new Date().toISOString()}`,
    `- **Model:** ${chat.model || DEFAULT_MODEL}`,
    `- **Messages:** ${chat.messages.length}`,
    "",
    "---",
    "",
  ];
  for (const m of chat.messages) {
    const speaker = m.role === "user" ? "User" : `Assistant (${m.model || chat.model || DEFAULT_MODEL})`;
    const ts = m.createdAt ? ` — ${m.createdAt}` : "";
    lines.push(`### ${speaker}${ts}`, "", m.content, "", "---", "");
  }
  return lines.join("\n");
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

function buildTitleFromMessage(text) {
  const cleaned = text.trim().replace(/\s+/g, " ");
  if (!cleaned) return "New Chat";
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
}

function formatFallbackContext(messages, latestUserText) {
  const recent = messages.slice(-10);
  if (recent.length === 0) return latestUserText;
  const transcript = recent
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");
  return `Previous conversation context:\n${transcript}\n\nUser: ${latestUserText}`;
}

function writeSse(res, event, payload) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

// ---------------------------------------------------------------------------
// Express app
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
    maxAge: isProduction ? "1h" : 0,
    etag: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  })
);

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    app: "MyFirstAIChatbot 2.0",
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

app.get("/api/chats", async (req, res) => {
  const store = await readStore();
  const chats = [...store.chats]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .map(summarizeChat);
  res.json({ chats });
});

app.post("/api/chats", async (req, res) => {
  const requestedModel = req.body?.model;
  const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;
  const now = new Date().toISOString();
  const chat = {
    id: crypto.randomUUID(),
    title: "New Chat",
    model,
    pinned: false,
    lastInteractionId: null,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  await mutateStore((store) => {
    store.chats.push(chat);
  });
  res.status(201).json({ chat });
});

app.delete("/api/chats", async (req, res) => {
  const removed = await mutateStore((store) => {
    const count = store.chats.length;
    store.chats = [];
    return count;
  });
  res.json({ ok: true, deletedCount: removed });
});

app.get("/api/chats/:id", async (req, res) => {
  const { id } = req.params;
  if (!CHAT_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid chat ID." });
  }
  const store = await readStore();
  const chat = store.chats.find((c) => c.id === id);
  if (!chat) {
    return res.status(404).json({ error: "Chat not found." });
  }
  res.json({
    chat: {
      ...chat,
      pinned: Boolean(chat.pinned),
    },
  });
});

app.get("/api/chats/:id/export", async (req, res) => {
  const { id } = req.params;
  if (!CHAT_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid chat ID." });
  }
  const format = String(req.query?.format || "md").toLowerCase();
  if (format !== "md" && format !== "json") {
    return res.status(400).json({ error: "Format must be 'md' or 'json'." });
  }
  const store = await readStore();
  const chat = store.chats.find((c) => c.id === id);
  if (!chat) {
    return res.status(404).json({ error: "Chat not found." });
  }

  const baseName = sanitizeFilename(chat.title);
  if (format === "json") {
    const safeExport = {
      id: chat.id,
      title: chat.title,
      model: chat.model || DEFAULT_MODEL,
      pinned: Boolean(chat.pinned),
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
      exportedAt: new Date().toISOString(),
      messages: chat.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        ...(m.model ? { model: m.model } : {}),
        createdAt: m.createdAt,
      })),
    };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${baseName}.json"`);
    return res.send(JSON.stringify(safeExport, null, 2));
  }

  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${baseName}.md"`);
  return res.send(formatChatAsMarkdown(chat));
});

app.patch("/api/chats/:id", async (req, res) => {
  const { id } = req.params;
  if (!CHAT_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid chat ID." });
  }
  const hasTitle = Object.prototype.hasOwnProperty.call(req.body || {}, "title");
  const hasPinned = Object.prototype.hasOwnProperty.call(req.body || {}, "pinned");
  if (!hasTitle && !hasPinned) {
    return res.status(400).json({ error: "Provide 'title' or 'pinned' to update." });
  }

  let nextTitle;
  if (hasTitle) {
    nextTitle = typeof req.body.title === "string" ? req.body.title.trim() : "";
    if (!nextTitle || nextTitle.length > 100) {
      return res.status(400).json({ error: "Title must be between 1 and 100 characters." });
    }
  }
  if (hasPinned && typeof req.body.pinned !== "boolean") {
    return res.status(400).json({ error: "'pinned' must be a boolean." });
  }

  const updated = await mutateStore((store) => {
    const chat = store.chats.find((c) => c.id === id);
    if (!chat) return null;
    if (hasTitle) {
      chat.title = nextTitle;
      chat.updatedAt = new Date().toISOString();
    }
    if (hasPinned) {
      chat.pinned = req.body.pinned;
    }
    return summarizeChat(chat);
  });
  if (!updated) {
    return res.status(404).json({ error: "Chat not found." });
  }
  res.json({ chat: updated });
});

app.delete("/api/chats/:id", async (req, res) => {
  const { id } = req.params;
  if (!CHAT_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid chat ID." });
  }
  const deleted = await mutateStore((store) => {
    const idx = store.chats.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    store.chats.splice(idx, 1);
    return true;
  });
  if (!deleted) {
    return res.status(404).json({ error: "Chat not found." });
  }
  res.json({ ok: true });
});

// Truncate conversation from a specific message (used by Edit & resend)
app.post("/api/chats/:id/truncate", async (req, res) => {
  const { id } = req.params;
  const messageId = typeof req.body?.messageId === "string" ? req.body.messageId : "";
  if (!CHAT_ID_PATTERN.test(id) || !CHAT_ID_PATTERN.test(messageId)) {
    return res.status(400).json({ error: "Invalid chat or message ID." });
  }
  const updated = await mutateStore((store) => {
    const chat = store.chats.find((c) => c.id === id);
    if (!chat) return null;
    const idx = chat.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return "MESSAGE_NOT_FOUND";
    chat.messages = chat.messages.slice(0, idx);
    chat.lastInteractionId = null;
    chat.updatedAt = new Date().toISOString();
    return chat;
  });
  if (!updated) return res.status(404).json({ error: "Chat not found." });
  if (updated === "MESSAGE_NOT_FOUND") return res.status(404).json({ error: "Message not found." });
  res.json({ chat: updated });
});

// Shared SSE streaming helper for both normal turns and Regenerate
async function streamGeminiTurn({
  req,
  res,
  chatId,
  ai,
  chatSnapshot,
  priorMessages,
  content,
  timeZone,
  mode,
}) {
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

  writeSse(res, "meta", {
    chatId,
    title: chatSnapshot.title,
    model: chatSnapshot.model,
    userMessage: chatSnapshot.userMessage,
  });

  let assistantText = "";
  let newInteractionId = null;
  let usage = null;

  async function runStream(usePreviousId) {
    const modelMeta = ALLOWED_MODELS.get(chatSnapshot.model);
    const dynamicInstruction = buildSystemInstruction(timeZone, new Date(), mode);
    const params = {
      model: chatSnapshot.model,
      input: usePreviousId ? content : formatFallbackContext(priorMessages, content),
      system_instruction: dynamicInstruction,
      stream: true,
    };
    if (modelMeta?.thinkingLevel) {
      params.generation_config = { thinking_level: modelMeta.thinkingLevel };
    }
    if (usePreviousId && chatSnapshot.lastInteractionId) {
      params.previous_interaction_id = chatSnapshot.lastInteractionId;
    }

    const stream = await ai.interactions.create(params);
    for await (const event of stream) {
      if (clientClosed) break;

      if (event.event_type === "interaction.created" && event.interaction?.id) {
        newInteractionId = event.interaction.id;
      } else if (event.event_type === "step.delta") {
        if (event.delta?.type === "text" && typeof event.delta.text === "string") {
          assistantText += event.delta.text;
          writeSse(res, "delta", { text: event.delta.text });
        }
      } else if (event.event_type === "interaction.completed") {
        if (event.interaction?.id) {
          newInteractionId = event.interaction.id;
        }
        if (event.interaction?.usage) {
          usage = event.interaction.usage;
        }
      } else if (event.event_type === "error") {
        const errObj = new Error(event.error?.message || "Streaming error from Gemini API.");
        errObj.code = event.error?.code || "STREAM_ERROR";
        throw errObj;
      }
    }
  }

  try {
    try {
      await runStream(Boolean(chatSnapshot.lastInteractionId));
    } catch (firstErr) {
      const msg = String(firstErr?.message || "");
      const expiredInteraction =
        Boolean(chatSnapshot.lastInteractionId) &&
        assistantText.length === 0 &&
        (firstErr?.status === 404 || /interaction.*not found|previous_interaction_id|expired/i.test(msg));

      if (expiredInteraction) {
        await runStream(false);
      } else {
        throw firstErr;
      }
    }

    const now = new Date().toISOString();
    const assistantMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: assistantText || (clientClosed ? "" : "I didn't generate a response. Please try again."),
      model: chatSnapshot.model,
      usage,
      createdAt: now,
    };

    if (assistantMessage.content) {
      await mutateStore((store) => {
        const chat = store.chats.find((c) => c.id === chatId);
        if (!chat) return;
        chat.messages.push(assistantMessage);
        if (newInteractionId) {
          chat.lastInteractionId = newInteractionId;
        }
        chat.updatedAt = now;
      });
    }

    writeSse(res, "done", {
      chatId,
      title: chatSnapshot.title,
      assistantMessage,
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
}

// Regenerate the last assistant response via SSE
app.post("/api/chats/:id/regenerate", chatStreamLimiter, async (req, res) => {
  const { id } = req.params;
  if (!CHAT_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid chat ID." });
  }

  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = classifyGeminiError(err);
    return res.status(info.status).json({ error: info.message, code: info.code });
  }

  const requestedModel = req.body?.model;
  let chatSnapshot;
  let priorMessages;

  try {
    const result = await mutateStore((store) => {
      const chat = store.chats.find((c) => c.id === id);
      if (!chat) return null;
      if (chat.messages.length > 0 && chat.messages[chat.messages.length - 1].role === "assistant") {
        chat.messages.pop();
      }
      const lastUser = chat.messages[chat.messages.length - 1];
      if (!lastUser || lastUser.role !== "user") {
        return "NO_USER_MESSAGE";
      }
      if (ALLOWED_MODELS.has(requestedModel)) {
        chat.model = requestedModel;
      }
      chat.lastInteractionId = null;
      priorMessages = chat.messages.slice(0, -1);
      return {
        model: chat.model || DEFAULT_MODEL,
        title: chat.title,
        lastInteractionId: null,
        userMessage: lastUser,
      };
    });
    if (!result) return res.status(404).json({ error: "Chat not found." });
    if (result === "NO_USER_MESSAGE") {
      return res.status(400).json({ error: "No user message found to regenerate." });
    }
    chatSnapshot = result;
  } catch {
    return res.status(500).json({ error: "Failed to prepare regeneration." });
  }

  await streamGeminiTurn({
    req,
    res,
    chatId: id,
    ai,
    chatSnapshot,
    priorMessages,
    content: chatSnapshot.userMessage.content,
    timeZone: req.body?.timezone,
    mode: req.body?.mode,
  });
});

// Real-time SSE streaming chat endpoint
app.post("/api/chats/:id/messages", chatStreamLimiter, async (req, res) => {
  const { id } = req.params;
  if (!CHAT_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid chat ID." });
  }

  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content) {
    return res.status(400).json({ error: "Message content cannot be empty." });
  }
  if (content.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Message is too long (maximum ${MAX_MESSAGE_LENGTH} characters).`,
    });
  }

  const requestedModel = req.body?.model;
  const retryMessageId =
    typeof req.body?.retryMessageId === "string" && CHAT_ID_PATTERN.test(req.body.retryMessageId)
      ? req.body.retryMessageId
      : null;

  // Validate Gemini API key before opening SSE stream
  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = classifyGeminiError(err);
    return res.status(info.status).json({ error: info.message, code: info.code });
  }

  // Load chat and append user message (or reuse on retry to prevent duplicates)
  let chatSnapshot;
  let priorMessages;
  let isFirstMessage = false;
  try {
    const result = await mutateStore((store) => {
      const chat = store.chats.find((c) => c.id === id);
      if (!chat) return null;
      if (ALLOWED_MODELS.has(requestedModel)) {
        chat.model = requestedModel;
      }

      const lastMsg = chat.messages[chat.messages.length - 1];
      const isRetryOfLastUser =
        Boolean(retryMessageId) &&
        lastMsg &&
        lastMsg.role === "user" &&
        lastMsg.id === retryMessageId;

      let userMessage;
      if (isRetryOfLastUser) {
        priorMessages = chat.messages.slice(0, -1);
        userMessage = lastMsg;
        isFirstMessage = priorMessages.length === 0;
      } else {
        priorMessages = [...chat.messages];
        isFirstMessage = chat.messages.length === 0;
        if (isFirstMessage) {
          chat.title = buildTitleFromMessage(content);
        }
        userMessage = {
          id: crypto.randomUUID(),
          role: "user",
          content,
          createdAt: new Date().toISOString(),
        };
        chat.messages.push(userMessage);
        chat.updatedAt = userMessage.createdAt;
      }

      return {
        model: chat.model || DEFAULT_MODEL,
        title: chat.title,
        lastInteractionId: chat.lastInteractionId || null,
        userMessage,
      };
    });
    if (!result) {
      return res.status(404).json({ error: "Chat not found." });
    }
    chatSnapshot = result;
  } catch {
    return res.status(500).json({ error: "Failed to save your message." });
  }

  await streamGeminiTurn({
    req,
    res,
    chatId: id,
    ai,
    chatSnapshot,
    priorMessages,
    content,
    timeZone: req.body?.timezone,
    mode: req.body?.mode,
  });
});

// Fallback for SPA navigation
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
  console.log(`Default model: ${DEFAULT_MODEL}`);
  console.log(`GEMINI_API_KEY configured: ${hasApiKey() ? "YES" : "NO"}`);
});

function gracefulShutdown(signal) {
  console.log(`Received ${signal}; shutting down cleanly...`);
  server.close(async () => {
    await storeQueue.catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
