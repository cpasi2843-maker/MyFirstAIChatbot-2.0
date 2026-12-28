const CHATS_STORAGE_KEY = "myfirstaichatbot.chats.v1";
const DEFAULT_MODEL_STORAGE_KEY = "myfirstaichatbot.defaultModel";
const DEFAULT_MODE_STORAGE_KEY = "myfirstaichatbot.defaultMode";
const THEME_STORAGE_KEY = "myfirstaichatbot.theme";
const SIDEBAR_COLLAPSED_STORAGE_KEY = "myfirstaichatbot.sidebarCollapsed";
const TTS_VOICE_STORAGE_KEY = "myfirstaichatbot.ttsVoiceURI";
const TTS_LANG_FILTER_STORAGE_KEY = "myfirstaichatbot.ttsLangFilter";
const STT_LANG_STORAGE_KEY = "myfirstaichatbot.sttLang";

const TTS_SUPPORTED =
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance === "function";

const SpeechRecognitionCtor =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null;
const WEB_SPEECH_STT_SUPPORTED = typeof SpeechRecognitionCtor === "function";
const MEDIA_RECORDER_SUPPORTED =
  typeof window !== "undefined" &&
  typeof navigator !== "undefined" &&
  Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") &&
  typeof window.MediaRecorder === "function";
const STT_SUPPORTED = MEDIA_RECORDER_SUPPORTED || WEB_SPEECH_STT_SUPPORTED;

function getClientTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  } catch {
    return "Asia/Kolkata";
  }
}

const state = {
  chats: [],
  activeChatId: null,
  activeMessages: [],
  models: [
    {
      id: "gemini-3.5-flash-lite",
      label: "Gemini 3.5 Flash-Lite",
      shortLabel: "Flash-Lite",
      description: "Fastest responses for quick questions",
      speedHint: "~4s",
      badge: "Default",
    },
  ],
  defaultModel: "gemini-3.5-flash-lite",
  selectedModel: "gemini-3.5-flash-lite",
  modes: [
    { id: "buddy", label: "Buddy", icon: "✨", description: "Warm, friendly, easy-going AI companion" },
    { id: "architect", label: "Architect", icon: "⌘", description: "Precision engineering & crisp technical depth" },
    { id: "coach", label: "Coach", icon: "◈", description: "Step-by-step teacher that builds intuition" },
    { id: "concise", label: "Concise", icon: "▸", description: "Ultra-brief, direct answers with zero fluff" },
  ],
  selectedMode: "buddy",
  theme: "aurora",
  apiKeyConfigured: null,
  isStreaming: false,
  isSending: false,
  abortController: null,
  lastFailedPrompt: null,
  lastFailedRetryMessageId: null,
  searchQuery: "",
  editingChatId: null,
  editingMessageId: null,
  pendingDeleteChatId: null,
  pendingClearAll: false,
  sidebarCollapsed: false,
  codeWrapEnabled: false,
  ttsVoices: [],
  ttsSelectedVoiceURI: "",
  ttsLangFilter: "all",
  ttsMessageKey: null,
  ttsStatus: "idle", // "idle" | "playing" | "paused"
  ttsSessionId: 0,
  sttRecognizing: false,
  sttTranscribing: false,
  sttRecognition: null,
  sttMediaRecorder: null,
  sttMediaStream: null,
  sttChunks: [],
  sttCancelRequested: false,
  sttTimerId: null,
  sttStartedAt: 0,
  sttLang: "en-IN",
  audioCtx: null,
  audioAnalyser: null,
  audioRafId: null,
  clockTimerId: null,
};

const SPEAKER_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/><path d="M19.07 4.93a10 10 0 010 14.14"/></svg>`;
const PAUSE_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
const PLAY_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const STOP_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>`;

const PIN_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 01-1.11 1.79l-1.78.9A2 2 0 005 15.24V16h14v-.76a2 2 0 00-1.11-1.79l-1.78-.9A2 2 0 0115 10.76V6a1 1 0 011-1h.5V3h-9v2H8a1 1 0 011 1z"/></svg>`;
const PIN_FILLED_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 01-1.11 1.79l-1.78.9A2 2 0 005 15.24V16h14v-.76a2 2 0 00-1.11-1.79l-1.78-.9A2 2 0 0115 10.76V6a1 1 0 011-1h.5V3h-9v2H8a1 1 0 011 1z"/></svg>`;

const COPY_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`;
const CHECK_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>`;
const EDIT_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4Z"/></svg>`;
const REGEN_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 11-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`;
const WRAP_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h15a3 3 0 010 6h-4M3 18h7"/><path d="M16 15l-3 3 3 3"/></svg>`;
const DOWNLOAD_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/></svg>`;

let toastTimer = null;

const els = {
  appShell: document.querySelector(".app-shell"),
  sidebar: document.getElementById("sidebar"),
  backdrop: document.getElementById("sidebar-backdrop"),
  openSidebarBtn: document.getElementById("open-sidebar-btn"),
  closeSidebarBtn: document.getElementById("close-sidebar-btn"),
  collapseSidebarBtn: document.getElementById("collapse-sidebar-btn"),
  expandSidebarBtn: document.getElementById("expand-sidebar-btn"),
  newChatBtn: document.getElementById("new-chat-btn"),
  topbarNewChatBtn: document.getElementById("topbar-new-chat-btn"),
  historySearch: document.getElementById("history-search"),
  chatList: document.getElementById("chat-list"),
  statusDot: document.getElementById("status-dot"),
  statusLabel: document.getElementById("status-label"),
  testApiBtn: document.getElementById("test-api-btn"),
  clearAllBtn: document.getElementById("clear-all-btn"),
  voiceSettings: document.getElementById("voice-settings"),
  voiceLangFilter: document.getElementById("voice-lang-filter"),
  voiceSelect: document.getElementById("voice-select"),
  voiceInputStatus: document.getElementById("voice-input-status"),
  voiceWaveform: document.getElementById("voice-waveform"),
  voiceStatusText: document.getElementById("voice-status-text"),
  cancelRecBtn: document.getElementById("cancel-rec-btn"),
  stopRecBtn: document.getElementById("stop-rec-btn"),
  sttLangSelect: document.getElementById("stt-lang-select"),
  micWrap: document.querySelector(".mic-wrap"),
  micBtn: document.getElementById("mic-btn"),
  themeAuroraBtn: document.getElementById("theme-aurora-btn"),
  themeObsidianBtn: document.getElementById("theme-obsidian-btn"),
  welcomeHeading: document.getElementById("welcome-heading"),
  welcomeHeadingText: document.getElementById("welcome-heading-text"),
  clockHm: document.getElementById("clock-hm"),
  clockSec: document.getElementById("clock-sec"),
  clockAmPm: document.getElementById("clock-ampm"),
  clockWeekday: document.getElementById("clock-weekday"),
  clockDate: document.getElementById("clock-date"),
  clockTz: document.getElementById("clock-tz"),
  modeBar: document.getElementById("mode-bar"),
  themeMeta: document.querySelector('meta[name="theme-color"]'),
  exportMenuWrap: document.getElementById("export-menu-wrap"),
  exportBtn: document.getElementById("export-btn"),
  exportPopover: document.getElementById("export-popover"),
  configBanner: document.getElementById("config-banner"),
  chatTitle: document.getElementById("chat-title"),
  modelPicker: document.getElementById("model-picker"),
  modelPickerBtn: document.getElementById("model-picker-btn"),
  modelPickerLabel: document.getElementById("model-picker-label"),
  modelPickerBadge: document.getElementById("model-picker-badge"),
  modelPopover: document.getElementById("model-popover"),
  messagesContainer: document.getElementById("messages-container"),
  messagesInner: document.getElementById("messages-inner"),
  welcomeScreen: document.getElementById("welcome-screen"),
  scrollBottomBtn: document.getElementById("scroll-bottom-btn"),
  errorBanner: document.getElementById("error-banner"),
  errorBannerText: document.getElementById("error-banner-text"),
  retryBtn: document.getElementById("retry-btn"),
  dismissErrorBtn: document.getElementById("dismiss-error-btn"),
  chatForm: document.getElementById("chat-form"),
  messageInput: document.getElementById("message-input"),
  sendBtn: document.getElementById("send-btn"),
  stopBtn: document.getElementById("stop-btn"),
  confirmModal: document.getElementById("confirm-modal"),
  confirmModalTitle: document.getElementById("confirm-modal-title"),
  confirmModalDesc: document.getElementById("confirm-modal-desc"),
  confirmCancelBtn: document.getElementById("confirm-cancel-btn"),
  confirmDeleteBtn: document.getElementById("confirm-delete-btn"),
  toast: document.getElementById("toast"),
};

// ---------------------------------------------------------------------------
// Offline XSS-safe syntax highlighting & enhanced Markdown renderer
// ---------------------------------------------------------------------------
const LANG_EXT_MAP = {
  javascript: "js", js: "js", mjs: "js", cjs: "js", jsx: "jsx",
  typescript: "ts", ts: "ts", tsx: "tsx",
  python: "py", py: "py",
  html: "html", htm: "html", xml: "xml", svg: "svg",
  css: "css", scss: "scss",
  json: "json", yaml: "yml", yml: "yml",
  sql: "sql",
  bash: "sh", sh: "sh", shell: "sh", powershell: "ps1", ps1: "ps1",
  java: "java", c: "c", cpp: "cpp", cs: "cs", go: "go", rust: "rs", rs: "rs",
  markdown: "md", md: "md",
};

const CODE_KEYWORDS = new Set([
  "const", "let", "var", "function", "return", "async", "await", "if", "else", "for",
  "while", "do", "switch", "case", "break", "continue", "default", "try", "catch",
  "finally", "throw", "new", "class", "extends", "import", "from", "export", "of", "in",
  "typeof", "instanceof", "true", "false", "null", "undefined", "void", "this", "super",
  "def", "elif", "lambda", "pass", "with", "as", "yield", "and", "or", "not", "None",
  "True", "False", "SELECT", "FROM", "WHERE", "INSERT", "UPDATE", "DELETE", "CREATE",
  "TABLE", "JOIN", "LEFT", "RIGHT", "INNER", "ON", "GROUP", "BY", "ORDER", "LIMIT",
  "AS", "AND", "OR", "NOT", "NULL", "VALUES", "INTO", "SET", "public", "private",
  "static", "interface", "type", "fn", "mut", "pub", "struct", "impl", "package", "func",
  "echo", "sudo", "cd", "ls", "cat", "npm", "node", "git",
]);

function highlightCode(rawCode, lang) {
  const normalizedLang = String(lang || "").toLowerCase();
  if (!rawCode) return "";

  const tokenRegex =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|<\/?[a-zA-Z][\w:-]*|\b[a-zA-Z_]\w*\b)/g;

  let out = "";
  let lastIndex = 0;
  let match;
  while ((match = tokenRegex.exec(rawCode)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtml(rawCode.slice(lastIndex, match.index));
    }
    const tok = match[0];
    const escaped = escapeHtml(tok);

    if (tok.startsWith("//") || tok.startsWith("/*")) {
      out += `<span class="tok-comment">${escaped}</span>`;
    } else if (
      tok.startsWith("#") &&
      ["python", "py", "bash", "sh", "shell", "yaml", "yml", "powershell", "ps1", ""].includes(normalizedLang)
    ) {
      out += `<span class="tok-comment">${escaped}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")) {
      out += `<span class="tok-string">${escaped}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-number">${escaped}</span>`;
    } else if (tok.startsWith("<") && ["html", "htm", "xml", "svg", "jsx", "tsx", ""].includes(normalizedLang)) {
      out += `<span class="tok-tag">${escaped}</span>`;
    } else if (CODE_KEYWORDS.has(tok) || CODE_KEYWORDS.has(tok.toUpperCase())) {
      const isSqlKeyword = normalizedLang === "sql" && CODE_KEYWORDS.has(tok.toUpperCase());
      const isExactKeyword = CODE_KEYWORDS.has(tok);
      out += isExactKeyword || isSqlKeyword ? `<span class="tok-keyword">${escaped}</span>` : escaped;
    } else {
      out += escaped;
    }
    lastIndex = tokenRegex.lastIndex;
  }
  if (lastIndex < rawCode.length) {
    out += escapeHtml(rawCode.slice(lastIndex));
  }
  return out;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInlineMarkdown(escapedLine) {
  let out = escapedLine;
  const inlineCodes = [];
  out = out.replace(/`([^`]+)`/g, (_m, code) => {
    const idx = inlineCodes.push(`<code>${code}</code>`) - 1;
    return `@@IC_${idx}@@`;
  });
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  out = out.replace(/@@IC_(\d+)@@/g, (_m, idx) => inlineCodes[Number(idx)] || "");
  return out;
}

function parseTableCells(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = parseTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function getTableAlignments(separatorLine) {
  return parseTableCells(separatorLine).map((c) => {
    const left = c.startsWith(":");
    const right = c.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    return "left";
  });
}

function renderMarkdown(raw, { streaming = false } = {}) {
  if (!raw) return "";
  const codeBlocks = [];
  let normalized = String(raw).replace(/\r\n/g, "\n");

  // During streaming, gracefully close an odd trailing code fence to prevent flicker
  if (streaming) {
    const fenceMatches = normalized.match(/```/g);
    if (fenceMatches && fenceMatches.length % 2 === 1) {
      normalized += "\n```";
    }
  }

  // Extract fenced code blocks before escaping the rest
  const withPlaceholders = normalized.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_m, lang, code) => {
    const cleanLang = (lang || "text").trim();
    const safeLang = escapeHtml(cleanLang);
    const trimmedCode = code.replace(/\n$/, "");
    const highlighted = highlightCode(trimmedCode, cleanLang);
    const wrapClass = state.codeWrapEnabled ? " wrap" : "";
    const html = `
      <div class="code-block${wrapClass}" data-lang="${safeLang}">
        <div class="code-block-header">
          <span class="code-lang">${safeLang}</span>
          <div class="code-block-actions">
            <button class="code-tool-btn" type="button" data-toggle-wrap title="Toggle word wrap">${WRAP_ICON_SVG}<span>Wrap</span></button>
            <button class="code-tool-btn" type="button" data-download-code title="Download snippet">${DOWNLOAD_ICON_SVG}<span>Save</span></button>
            <button class="copy-code-btn" type="button" data-copy-code>${COPY_ICON_SVG}<span>Copy</span></button>
          </div>
        </div>
        <pre><code>${highlighted}</code></pre>
      </div>`;
    const idx = codeBlocks.push(html) - 1;
    return `\n@@CB_${idx}@@\n`;
  });

  const escaped = escapeHtml(withPlaceholders);
  const lines = escaped.split("\n");
  const out = [];
  const listStack = []; // [{ tag: 'ul'|'ol', indent: number }]

  const closeAllLists = () => {
    while (listStack.length > 0) {
      const top = listStack.pop();
      out.push(`</${top.tag}>`);
    }
  };

  const adjustListStack = (tag, indent) => {
    while (listStack.length > 0 && indent < listStack[listStack.length - 1].indent) {
      out.push(`</${listStack.pop().tag}>`);
    }
    const top = listStack[listStack.length - 1];
    if (!top || indent > top.indent) {
      out.push(`<${tag}>`);
      listStack.push({ tag, indent });
    } else if (top.tag !== tag) {
      out.push(`</${top.tag}>`);
      listStack.pop();
      out.push(`<${tag}>`);
      listStack.push({ tag, indent });
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^@@CB_\d+@@$/.test(trimmed)) {
      closeAllLists();
      const idx = Number(trimmed.slice(5, -2));
      out.push(codeBlocks[idx] || "");
      continue;
    }

    if (!trimmed) {
      closeAllLists();
      continue;
    }

    // GFM Tables
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      closeAllLists();
      const headers = parseTableCells(trimmed);
      const alignments = getTableAlignments(lines[i + 1]);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        bodyRows.push(parseTableCells(lines[i]));
        i += 1;
      }
      i -= 1;

      const thead = headers
        .map((h, idx) => `<th style="text-align:${alignments[idx] || "left"}">${formatInlineMarkdown(h)}</th>`)
        .join("");
      const tbody = bodyRows
        .map((row) => {
          const tds = headers
            .map(
              (_h, idx) =>
                `<td style="text-align:${alignments[idx] || "left"}">${formatInlineMarkdown(row[idx] ?? "")}</td>`
            )
            .join("");
          return `<tr>${tds}</tr>`;
        })
        .join("");
      out.push(`<div class="table-wrap"><table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`);
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      closeAllLists();
      out.push("<hr />");
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      closeAllLists();
      const level = heading[1].length;
      out.push(`<h${level}>${formatInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const quote = trimmed.match(/^&gt;\s?(.*)$/);
    if (quote) {
      closeAllLists();
      out.push(`<blockquote>${formatInlineMarkdown(quote[1])}</blockquote>`);
      continue;
    }

    // Task list item (- [ ] / - [x])
    const task = line.match(/^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (task) {
      const indent = task[1].replace(/\t/g, "  ").length;
      const checked = task[2].toLowerCase() === "x";
      adjustListStack("ul", indent);
      out.push(
        `<li class="task-item${checked ? " task-done" : ""}"><input type="checkbox" disabled${checked ? " checked" : ""} /><span>${formatInlineMarkdown(task[3])}</span></li>`
      );
      continue;
    }

    const ul = line.match(/^(\s*)[-*]\s+(.*)$/);
    if (ul) {
      const indent = ul[1].replace(/\t/g, "  ").length;
      adjustListStack("ul", indent);
      out.push(`<li>${formatInlineMarkdown(ul[2])}</li>`);
      continue;
    }

    const ol = line.match(/^(\s*)\d+\.\s+(.*)$/);
    if (ol) {
      const indent = ol[1].replace(/\t/g, "  ").length;
      adjustListStack("ol", indent);
      out.push(`<li>${formatInlineMarkdown(ol[2])}</li>`);
      continue;
    }

    closeAllLists();
    out.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  closeAllLists();
  return out.join("\n");
}

// ---------------------------------------------------------------------------
// Helpers & UI state
// ---------------------------------------------------------------------------
function showToast(message, durationMs = 2000) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, durationMs);
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

function setCopyButtonFeedback(btn, ok) {
  if (ok) {
    btn.classList.add("copied");
    btn.innerHTML = `${CHECK_ICON_SVG}<span>Copied</span>`;
    setTimeout(() => {
      btn.classList.remove("copied");
      btn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
    }, 1500);
  } else {
    showToast("Could not copy to clipboard.");
  }
}

function syncActiveChatUrl(chatId) {
  const url = new URL(window.location.href);
  if (chatId) {
    url.searchParams.set("chat", chatId);
  } else {
    url.searchParams.delete("chat");
  }
  window.history.replaceState({}, "", url);
}

function openSidebar() {
  els.sidebar.classList.add("open");
  els.backdrop.hidden = false;
}

function closeSidebar() {
  els.sidebar.classList.remove("open");
  els.backdrop.hidden = true;
}

function showError(message, retryPrompt = null, retryMessageId = null) {
  els.errorBannerText.textContent = message;
  state.lastFailedPrompt = retryPrompt;
  state.lastFailedRetryMessageId = retryMessageId;
  els.retryBtn.hidden = !retryPrompt;
  els.errorBanner.hidden = false;
}

function hideError() {
  els.errorBanner.hidden = true;
  state.lastFailedPrompt = null;
  state.lastFailedRetryMessageId = null;
}

function getModelMeta(modelId) {
  return (
    state.models.find((m) => m.id === modelId) || {
      id: modelId || state.defaultModel,
      label: modelId || "Gemini",
      shortLabel: modelId || "Gemini",
      description: "",
      speedHint: "",
      badge: "",
    }
  );
}

function updateModelPickerUI() {
  const meta = getModelMeta(state.selectedModel);
  els.modelPickerLabel.textContent = meta.shortLabel || meta.label;
  els.modelPickerBadge.textContent = meta.badge || "";
  els.modelPickerBadge.hidden = !meta.badge;
  renderModelPopover();
}

function renderModelPopover() {
  els.modelPopover.innerHTML = "";
  for (const m of state.models) {
    const selected = m.id === state.selectedModel;
    const option = document.createElement("button");
    option.type = "button";
    option.className = `model-option${selected ? " selected" : ""}`;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(selected));
    option.innerHTML = `
      <div class="model-option-main">
        <div class="model-option-title-row">
          <span class="model-option-name">${escapeHtml(m.label)}</span>
          ${m.speedHint ? `<span class="model-option-speed">${escapeHtml(m.speedHint)}</span>` : ""}
        </div>
        ${m.description ? `<span class="model-option-desc">${escapeHtml(m.description)}</span>` : ""}
      </div>
      <span class="model-option-check" aria-hidden="true">${selected ? CHECK_ICON_SVG : ""}</span>`;
    option.addEventListener("click", () => {
      state.selectedModel = m.id;
      updateModelPickerUI();
      closeModelPopover();
    });
    els.modelPopover.appendChild(option);
  }
}

function toggleModelPopover() {
  const willOpen = els.modelPopover.hidden;
  els.modelPopover.hidden = !willOpen;
  els.modelPickerBtn.setAttribute("aria-expanded", String(willOpen));
}

function closeModelPopover() {
  els.modelPopover.hidden = true;
  els.modelPickerBtn.setAttribute("aria-expanded", "false");
}

function setSidebarCollapsed(collapsed) {
  state.sidebarCollapsed = Boolean(collapsed);
  els.appShell.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
  els.expandSidebarBtn.hidden = !state.sidebarCollapsed;
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, state.sidebarCollapsed ? "1" : "0");
  } catch {
    // ignore
  }
}

function updateScrollBottomButton() {
  const c = els.messagesContainer;
  const distFromBottom = c.scrollHeight - c.scrollTop - c.clientHeight;
  els.scrollBottomBtn.hidden = distFromBottom < 160 || state.activeMessages.length === 0;
}

function scrollToBottom(force = false) {
  const c = els.messagesContainer;
  const nearBottom = c.scrollHeight - c.scrollTop - c.clientHeight < 140;
  if (force || nearBottom) {
    c.scrollTop = c.scrollHeight;
  }
  updateScrollBottomButton();
}

function autoResizeInput() {
  const el = els.messageInput;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  updateSendState();
}

function updateSendState() {
  const hasText = els.messageInput.value.trim().length > 0;
  els.sendBtn.disabled = state.isStreaming || !hasText;
  els.sendBtn.hidden = state.isStreaming;
  els.stopBtn.hidden = !state.isStreaming;
}

function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function getDateGroup(iso) {
  const d = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfChat = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.floor((startOfToday - startOfChat) / 86400000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays <= 7) return "Previous 7 Days";
  return "Older";
}

function createAssistantAvatar() {
  const div = document.createElement("div");
  div.className = "avatar";
  div.setAttribute("aria-hidden", "true");
  div.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      <path d="M12 2L14.6 8.6L21.5 11.2L14.6 13.8L12 20.5L9.4 13.8L2.5 11.2L9.4 8.6L12 2Z" fill="currentColor" />
    </svg>`;
  return div;
}

function createMessageElement(msg, { streaming = false, isLastAssistant = false } = {}) {
  const row = document.createElement("article");
  row.className = `message-row ${msg.role}`;
  if (msg.id) row.dataset.id = msg.id;
  if (msg.role === "assistant" && !streaming) {
    row.dataset.speechKey = getMessageSpeechKey(msg);
  }

  if (msg.role === "assistant") {
    row.appendChild(createAssistantAvatar());
  }

  const body = document.createElement("div");
  body.className = "message-body";

  // Inline Edit & Resend mode for user messages
  if (msg.role === "user" && msg.id && msg.id === state.editingMessageId) {
    const editBox = document.createElement("div");
    editBox.className = "message-edit-box";
    const ta = document.createElement("textarea");
    ta.className = "message-edit-textarea";
    ta.value = msg.content;
    ta.rows = Math.min(8, Math.max(2, msg.content.split("\n").length));
    const actions = document.createElement("div");
    actions.className = "message-edit-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "modal-btn modal-btn-secondary";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", () => {
      state.editingMessageId = null;
      renderMessages();
    });
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "modal-btn modal-btn-primary";
    saveBtn.textContent = "Save & Send";
    saveBtn.addEventListener("click", () => editAndResendMessage(msg.id, ta.value));

    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        editAndResendMessage(msg.id, ta.value);
      } else if (e.key === "Escape") {
        state.editingMessageId = null;
        renderMessages();
      }
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);
    editBox.appendChild(ta);
    editBox.appendChild(actions);
    body.appendChild(editBox);
    row.appendChild(body);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    });
    return { row, bubble: editBox, body };
  }

  const bubble = document.createElement("div");
  bubble.className = msg.role === "assistant" ? "message-bubble markdown" : "message-bubble";

  if (msg.role === "assistant") {
    if (streaming && !msg.content) {
      bubble.innerHTML = `
        <div class="waiting-indicator" aria-label="Thinking">
          <div class="typing-indicator">
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
          </div>
          <span class="waiting-label" data-waiting-label>Thinking…</span>
        </div>`;
    } else {
      bubble.innerHTML = renderMarkdown(msg.content, { streaming });
      if (streaming) bubble.classList.add("streaming-cursor");
    }
  } else {
    bubble.textContent = msg.content;
  }

  body.appendChild(bubble);

  if (!streaming && msg.content) {
    const meta = document.createElement("div");
    meta.className = `message-meta${msg.role === "user" ? " message-meta-user" : ""}`;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "msg-copy-btn";
    copyBtn.setAttribute("aria-label", msg.role === "user" ? "Copy prompt" : "Copy response");
    copyBtn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
    copyBtn.addEventListener("click", async () => {
      const ok = await copyToClipboard(msg.content);
      setCopyButtonFeedback(copyBtn, ok);
    });
    meta.appendChild(copyBtn);

    if (msg.role === "user" && msg.id && !state.isStreaming) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "msg-copy-btn";
      editBtn.setAttribute("aria-label", "Edit and resend prompt");
      editBtn.innerHTML = `${EDIT_ICON_SVG}<span>Edit</span>`;
      editBtn.addEventListener("click", () => {
        state.editingMessageId = msg.id;
        renderMessages();
      });
      meta.appendChild(editBtn);
    }

    if (msg.role === "assistant") {
      const ttsWrap = document.createElement("div");
      ttsWrap.className = "tts-controls";
      ttsWrap.setAttribute("data-tts-controls", "");

      const wave = document.createElement("span");
      wave.className = "tts-wave";
      wave.setAttribute("data-tts-wave", "");
      wave.setAttribute("aria-hidden", "true");
      wave.hidden = true;

      const listenBtn = document.createElement("button");
      listenBtn.type = "button";
      listenBtn.className = "tts-btn";
      listenBtn.setAttribute("data-tts-action", "play");
      listenBtn.setAttribute("aria-label", "Read response aloud");
      listenBtn.title = TTS_SUPPORTED ? "Read aloud" : "Text-to-speech unavailable in this browser";
      listenBtn.innerHTML = `${SPEAKER_ICON_SVG}<span>Listen</span>`;
      if (!TTS_SUPPORTED) {
        listenBtn.disabled = true;
      } else {
        listenBtn.addEventListener("click", () => speakMessage(msg));
      }

      const pauseResumeBtn = document.createElement("button");
      pauseResumeBtn.type = "button";
      pauseResumeBtn.className = "tts-btn";
      pauseResumeBtn.setAttribute("data-tts-action", "pause-resume");
      pauseResumeBtn.setAttribute("aria-label", "Pause reading");
      pauseResumeBtn.innerHTML = `${PAUSE_ICON_SVG}<span>Pause</span>`;
      pauseResumeBtn.hidden = true;
      pauseResumeBtn.addEventListener("click", togglePauseResumeSpeech);

      const stopTtsBtn = document.createElement("button");
      stopTtsBtn.type = "button";
      stopTtsBtn.className = "tts-btn stop-tts";
      stopTtsBtn.setAttribute("data-tts-action", "stop");
      stopTtsBtn.setAttribute("aria-label", "Stop reading");
      stopTtsBtn.innerHTML = `${STOP_ICON_SVG}<span>Stop</span>`;
      stopTtsBtn.hidden = true;
      stopTtsBtn.addEventListener("click", stopSpeech);

      ttsWrap.appendChild(wave);
      ttsWrap.appendChild(listenBtn);
      ttsWrap.appendChild(pauseResumeBtn);
      ttsWrap.appendChild(stopTtsBtn);
      meta.appendChild(ttsWrap);
    }

    if (msg.role === "assistant" && isLastAssistant && !state.isStreaming) {
      const regenBtn = document.createElement("button");
      regenBtn.type = "button";
      regenBtn.className = "msg-copy-btn";
      regenBtn.setAttribute("aria-label", "Regenerate response");
      regenBtn.innerHTML = `${REGEN_ICON_SVG}<span>Regenerate</span>`;
      regenBtn.addEventListener("click", () => regenerateLastResponse());
      meta.appendChild(regenBtn);
    }

    if (msg.role === "assistant" && msg.model) {
      const modelBadge = document.createElement("span");
      modelBadge.className = "msg-model-badge";
      modelBadge.textContent = getModelMeta(msg.model).shortLabel;
      meta.appendChild(modelBadge);
    }

    if (msg.createdAt) {
      const time = document.createElement("span");
      time.textContent = formatTime(msg.createdAt);
      meta.appendChild(time);
    }

    body.appendChild(meta);
  }

  row.appendChild(body);
  return { row, bubble, body };
}

function updateExportVisibility() {
  const canExport = Boolean(state.activeChatId && state.activeMessages.length > 0);
  els.exportMenuWrap.hidden = !canExport;
  if (!canExport) closeExportPopover();
}

function toggleExportPopover() {
  const willOpen = els.exportPopover.hidden;
  closeModelPopover();
  els.exportPopover.hidden = !willOpen;
  els.exportBtn.setAttribute("aria-expanded", String(willOpen));
}

function closeExportPopover() {
  if (!els.exportPopover) return;
  els.exportPopover.hidden = true;
  els.exportBtn?.setAttribute("aria-expanded", "false");
}

function generateLocalId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-${Math.random().toString(16).slice(2, 10)}`;
}

function readLocalChats() {
  try {
    const raw = localStorage.getItem(CHATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalChats(chats) {
  try {
    localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(chats));
    return true;
  } catch {
    showError("Browser storage is full. Please export or delete older chats.");
    return false;
  }
}

function summarizeLocalChat(chat) {
  const msgs = Array.isArray(chat.messages) ? chat.messages : [];
  const lastMsg = msgs[msgs.length - 1];
  return {
    id: chat.id,
    title: chat.title || "New Chat",
    model: chat.model || state.defaultModel,
    pinned: Boolean(chat.pinned),
    messageCount: msgs.length,
    preview: lastMsg ? String(lastMsg.content || "").slice(0, 90).replace(/\s+/g, " ") : "",
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
  };
}

function buildLocalChatTitle(text) {
  const cleaned = String(text || "").trim().replace(/\s+/g, " ");
  if (!cleaned) return "New Chat";
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
}

function sanitizeExportFilename(title) {
  const base = String(title || "chat")
    .replace(/[^a-z0-9-_ ]+/gi, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return base || "chat";
}

function formatLocalChatAsMarkdown(chat) {
  const msgs = Array.isArray(chat.messages) ? chat.messages : [];
  const lines = [
    `# ${chat.title || "Conversation"}`,
    "",
    `- **Exported:** ${new Date().toISOString()}`,
    `- **Model:** ${chat.model || state.defaultModel}`,
    `- **Messages:** ${msgs.length}`,
    "",
    "---",
    "",
  ];
  for (const m of msgs) {
    const speaker = m.role === "user" ? "User" : `Assistant (${m.model || chat.model || state.defaultModel})`;
    const ts = m.createdAt ? ` — ${m.createdAt}` : "";
    lines.push(`### ${speaker}${ts}`, "", m.content || "", "", "---", "");
  }
  return lines.join("\n");
}

function exportActiveChat(format) {
  closeExportPopover();
  if (!state.activeChatId) return;
  const chat = readLocalChats().find((c) => c.id === state.activeChatId);
  if (!chat) {
    showError("Conversation not found in this browser.");
    return;
  }
  const safeFormat = format === "json" ? "json" : "md";
  const baseName = sanitizeExportFilename(chat.title);
  let content;
  let mime;
  if (safeFormat === "json") {
    mime = "application/json;charset=utf-8";
    content = JSON.stringify(
      {
        id: chat.id,
        title: chat.title,
        model: chat.model || state.defaultModel,
        pinned: Boolean(chat.pinned),
        createdAt: chat.createdAt,
        updatedAt: chat.updatedAt,
        exportedAt: new Date().toISOString(),
        messages: (chat.messages || []).map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          ...(m.model ? { model: m.model } : {}),
          createdAt: m.createdAt,
        })),
      },
      null,
      2
    );
  } else {
    mime = "text/markdown;charset=utf-8";
    content = formatLocalChatAsMarkdown(chat);
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${baseName}.${safeFormat}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(`Exported chat as .${safeFormat}`, 1800);
}

// ---------------------------------------------------------------------------
// Text-to-Speech (Web Speech API) helper
// ---------------------------------------------------------------------------
function markdownToPlainSpeech(raw) {
  return String(raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^\|?[\s:|-]+\|?$/gm, " ")
    .replace(/\|/g, ", ")
    .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/^\s*[-*]\s+\[[ xX]\]\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSpeechChunks(text, maxLen = 190) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.match(/[^.!?।\n]+[.!?।\n]*/g) || [cleaned];
  const chunks = [];
  let current = "";
  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    if ((current + " " + piece).trim().length <= maxLen) {
      current = (current + " " + piece).trim();
    } else {
      if (current) chunks.push(current);
      if (piece.length <= maxLen) {
        current = piece;
      } else {
        for (let i = 0; i < piece.length; i += maxLen) {
          chunks.push(piece.slice(i, i + maxLen).trim());
        }
        current = "";
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.filter(Boolean);
}

function getMessageSpeechKey(msg) {
  return msg.id || `${msg.role}-${msg.createdAt || ""}`;
}

function populateVoiceSelectOptions() {
  if (!els.voiceSettings || !els.voiceSelect) return;
  const voices = state.ttsVoices || [];
  if (voices.length === 0) {
    els.voiceSettings.hidden = true;
    return;
  }
  const filter = state.ttsLangFilter || "all";
  const filtered = voices.filter((v) => {
    if (filter === "all") return true;
    return String(v.lang || "").toLowerCase().startsWith(filter);
  });
  const list = filtered.length > 0 ? filtered : voices;

  els.voiceSelect.innerHTML = "";
  const autoOpt = document.createElement("option");
  autoOpt.value = "";
  autoOpt.textContent = "System Default";
  els.voiceSelect.appendChild(autoOpt);

  for (const v of list) {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    els.voiceSelect.appendChild(opt);
  }

  const exists = list.some((v) => v.voiceURI === state.ttsSelectedVoiceURI);
  if (!exists) state.ttsSelectedVoiceURI = "";
  els.voiceSelect.value = state.ttsSelectedVoiceURI;
  els.voiceSettings.hidden = false;
}

function initTtsVoices() {
  if (!TTS_SUPPORTED || !els.voiceSettings || !els.voiceSelect) return;

  try {
    state.ttsSelectedVoiceURI = localStorage.getItem(TTS_VOICE_STORAGE_KEY) || "";
    state.ttsLangFilter = localStorage.getItem(TTS_LANG_FILTER_STORAGE_KEY) || "all";
  } catch {
    state.ttsSelectedVoiceURI = "";
    state.ttsLangFilter = "all";
  }
  if (els.voiceLangFilter) {
    els.voiceLangFilter.value = state.ttsLangFilter;
  }

  const load = () => {
    let voices = [];
    try {
      voices = window.speechSynthesis.getVoices() || [];
    } catch {
      voices = [];
    }
    state.ttsVoices = voices;
    populateVoiceSelectOptions();
  };

  load();
  if (typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", load);
  } else {
    window.speechSynthesis.onvoiceschanged = load;
  }
}

// ---------------------------------------------------------------------------
// Voice Input: MediaRecorder + Gemini Transcribe 1 (reliable everywhere),
// with Web Speech API fallback for legacy browsers
// ---------------------------------------------------------------------------
function getSttLangInfo(value) {
  if (value === "hi-IN") return { code: "hi-IN", label: "Hindi" };
  if (value === "hinglish") return { code: "hinglish", label: "Hinglish" };
  return { code: "en-IN", label: "English" };
}

function pickSupportedAudioMimeType() {
  if (typeof window.MediaRecorder?.isTypeSupported !== "function") return "";
  const preferred = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  return preferred.find((m) => window.MediaRecorder.isTypeSupported(m)) || "";
}

function formatRecDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

function appendTranscriptToInput(text) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return;
  const existing = els.messageInput.value;
  const needsSpace = existing.length > 0 && !/\s$/.test(existing);
  els.messageInput.value = `${existing}${needsSpace ? " " : ""}${cleaned}`;
  autoResizeInput();
  els.messageInput.focus();
}

function initSpeechInput() {
  if (!els.micBtn || !els.sttLangSelect) return;
  try {
    const saved = localStorage.getItem(STT_LANG_STORAGE_KEY);
    if (saved && ["en-IN", "hi-IN", "hinglish"].includes(saved)) {
      state.sttLang = saved;
      els.sttLangSelect.value = saved;
    }
  } catch {
    // ignore
  }
  if (!STT_SUPPORTED) {
    els.micBtn.disabled = true;
    els.micBtn.title = "Voice input is not supported in this browser";
    els.micBtn.setAttribute("aria-label", "Voice input unavailable in this browser");
    els.sttLangSelect.disabled = true;
  }
}

function stopAudioWaveform() {
  if (state.audioRafId) {
    cancelAnimationFrame(state.audioRafId);
    state.audioRafId = null;
  }
  if (state.audioCtx) {
    try {
      state.audioCtx.close();
    } catch {
      // ignore
    }
    state.audioCtx = null;
  }
  state.audioAnalyser = null;
  if (els.voiceWaveform) {
    els.voiceWaveform.classList.remove("live-audio");
    els.voiceWaveform.querySelectorAll(".wave-bar").forEach((bar) => {
      bar.style.height = "";
    });
  }
}

function startAudioWaveform(stream) {
  stopAudioWaveform();
  if (!els.voiceWaveform) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (typeof AudioCtx !== "function") return;
  try {
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.78;
    source.connect(analyser);

    state.audioCtx = ctx;
    state.audioAnalyser = analyser;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const bars = Array.from(els.voiceWaveform.querySelectorAll(".wave-bar"));
    els.voiceWaveform.classList.add("live-audio");

    const draw = () => {
      if (!state.audioAnalyser) return;
      state.audioAnalyser.getByteFrequencyData(data);
      const step = Math.max(1, Math.floor(data.length / bars.length));
      for (let i = 0; i < bars.length; i += 1) {
        const value = data[i * step] || 0;
        const height = 5 + Math.round((value / 255) * 15);
        bars[i].style.height = `${height}px`;
      }
      state.audioRafId = requestAnimationFrame(draw);
    };
    draw();
  } catch {
    stopAudioWaveform();
  }
}

function flashMicErrorState() {
  if (!els.micBtn) return;
  els.micBtn.classList.add("mic-error");
  setTimeout(() => els.micBtn?.classList.remove("mic-error"), 2200);
}

function applyTheme(theme) {
  const next = theme === "obsidian" ? "obsidian" : "aurora";
  state.theme = next;
  document.documentElement.setAttribute("data-theme", next);
  if (els.themeMeta) {
    els.themeMeta.setAttribute("content", next === "obsidian" ? "#09090c" : "#060a14");
  }
  const isAurora = next === "aurora";
  if (els.themeAuroraBtn) {
    els.themeAuroraBtn.classList.toggle("active", isAurora);
    els.themeAuroraBtn.setAttribute("aria-pressed", String(isAurora));
  }
  if (els.themeObsidianBtn) {
    els.themeObsidianBtn.classList.toggle("active", !isAurora);
    els.themeObsidianBtn.setAttribute("aria-pressed", String(!isAurora));
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore
  }
}

const MODE_ICONS_3D = {
  buddy: `<img src="/assets/spark-3d.jpg" alt="" width="19" height="19" decoding="async" class="mode-3d-icon" aria-hidden="true" />`,
  architect: `<svg class="mode-3d-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="m-arch" x1="2" y1="2" x2="22" y2="22"><stop stop-color="#67e8f9"/><stop offset="1" stop-color="#a78bfa"/></linearGradient></defs><polygon points="12 2 21 7 21 17 12 22 3 17 3 7" stroke="url(#m-arch)" stroke-width="1.8" fill="rgba(34,211,238,0.16)"/><polygon points="12 2 21 7 12 12 3 7" fill="rgba(167,139,250,0.34)"/><path d="M12 12v10" stroke="#67e8f9" stroke-width="1.5"/></svg>`,
  coach: `<svg class="mode-3d-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><radialGradient id="m-coach" cx="35%" cy="30%" r="70%"><stop stop-color="#fde68a"/><stop offset="0.55" stop-color="#a78bfa"/><stop offset="1" stop-color="#312e81"/></radialGradient></defs><circle cx="12" cy="12" r="9" fill="url(#m-coach)"/><ellipse cx="9.2" cy="8.2" rx="3" ry="1.8" fill="rgba(255,255,255,0.48)" transform="rotate(-24 9.2 8.2)"/></svg>`,
  concise: `<svg class="mode-3d-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="m-con" x1="4" y1="2" x2="20" y2="22"><stop stop-color="#22d3ee"/><stop offset="1" stop-color="#fbbf24"/></linearGradient></defs><polygon points="13 2 4 14 11 14 10 22 20 10 13 10" fill="url(#m-con)"/></svg>`,
};

function renderModeBar() {
  if (!els.modeBar) return;
  els.modeBar.innerHTML = "";
  for (const m of state.modes) {
    const active = m.id === state.selectedMode;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mode-pill${active ? " active" : ""}`;
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(active));
    btn.title = m.description || m.label;
    const iconHtml = MODE_ICONS_3D[m.id] || MODE_ICONS_3D.buddy;
    btn.innerHTML = `${iconHtml}<span>${escapeHtml(m.label)}</span>`;
    btn.addEventListener("click", () => {
      state.selectedMode = m.id;
      try {
        localStorage.setItem(DEFAULT_MODE_STORAGE_KEY, m.id);
      } catch {
        // ignore
      }
      renderModeBar();
      showToast(`${m.label} mode active`, 1400);
    });
    els.modeBar.appendChild(btn);
  }
}

let lastRenderedSecond = "";

function updateLiveGreetingAndClock() {
  const tz = getClientTimezone();
  const now = new Date();

  try {
    const parts = {};
    for (const p of new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).formatToParts(now)) {
      if (p.type !== "literal") parts[p.type] = p.value;
    }

    const hm = `${parts.hour || "00"}:${parts.minute || "00"}`;
    const sec = parts.second || "00";
    const ampm = (parts.dayPeriod || "").toUpperCase();
    const weekday = (parts.weekday || "").toUpperCase();
    const dateStr = `${parts.day || ""} ${(parts.month || "").toUpperCase()} ${parts.year || ""}`.trim();

    let tzShort = "IST";
    if (tz !== "Asia/Kolkata" && tz !== "Asia/Calcutta") {
      tzShort =
        new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
          .formatToParts(now)
          .find((p) => p.type === "timeZoneName")?.value || tz;
    }

    if (els.clockHm) els.clockHm.textContent = hm;
    if (els.clockSec && sec !== lastRenderedSecond) {
      lastRenderedSecond = sec;
      els.clockSec.textContent = sec;
      els.clockSec.classList.add("tick");
      setTimeout(() => els.clockSec?.classList.remove("tick"), 180);
    }
    if (els.clockAmPm) els.clockAmPm.textContent = ampm;
    if (els.clockWeekday) els.clockWeekday.textContent = weekday;
    if (els.clockDate) els.clockDate.textContent = dateStr;
    if (els.clockTz) els.clockTz.textContent = tzShort;
  } catch {
    if (els.clockHm) els.clockHm.textContent = now.toLocaleTimeString();
  }

  if (els.welcomeHeadingText) {
    let hour = now.getHours();
    try {
      const hPart = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour: "2-digit",
        hour12: false,
      })
        .formatToParts(now)
        .find((p) => p.type === "hour");
      if (hPart) hour = hPart.value === "24" ? 0 : Number(hPart.value);
    } catch {
      // fallback local hour
    }
    let greeting = "Welcome, bhai!";
    if (hour >= 5 && hour < 12) greeting = "Good morning, bhai!";
    else if (hour >= 12 && hour < 17) greeting = "Good afternoon, bhai!";
    else if (hour >= 17 && hour < 22) greeting = "Good evening, bhai!";
    else greeting = "Late-night grind, bhai?";
    els.welcomeHeadingText.textContent = greeting;
  }
}

function startLiveClock() {
  updateLiveGreetingAndClock();
  if (state.clockTimerId) clearInterval(state.clockTimerId);
  state.clockTimerId = setInterval(updateLiveGreetingAndClock, 1000);
}

function cleanupMicStream() {
  stopAudioWaveform();
  if (state.sttTimerId) {
    clearInterval(state.sttTimerId);
    state.sttTimerId = null;
  }
  if (state.sttMediaStream) {
    state.sttMediaStream.getTracks().forEach((t) => t.stop());
    state.sttMediaStream = null;
  }
  state.sttMediaRecorder = null;
}

function resetVoiceInputUI() {
  state.sttRecognizing = false;
  state.sttTranscribing = false;
  if (els.micWrap) {
    els.micWrap.classList.remove("is-recording", "is-processing");
  }
  if (els.micBtn) {
    els.micBtn.disabled = !STT_SUPPORTED;
    els.micBtn.classList.remove("recording", "processing");
    els.micBtn.setAttribute("aria-pressed", "false");
    els.micBtn.setAttribute("aria-label", "Start voice input");
  }
  if (els.voiceInputStatus) {
    els.voiceInputStatus.classList.remove("transcribing", "voice-error");
    els.voiceInputStatus.hidden = true;
  }
  if (els.stopRecBtn) els.stopRecBtn.hidden = false;
  if (els.cancelRecBtn) els.cancelRecBtn.hidden = false;
}

function stopVoiceInput({ cancel = false } = {}) {
  state.sttCancelRequested = Boolean(cancel);

  if (state.sttMediaRecorder) {
    try {
      if (state.sttMediaRecorder.state !== "inactive") {
        state.sttMediaRecorder.stop();
        return; // onstop handles cleanup + optional transcription
      }
    } catch {
      // fall through to cleanup
    }
    cleanupMicStream();
    resetVoiceInputUI();
    return;
  }

  if (state.sttRecognition) {
    try {
      state.sttRecognition.onresult = null;
      state.sttRecognition.onerror = null;
      state.sttRecognition.onend = null;
      state.sttRecognition.stop();
    } catch {
      // ignore
    }
    state.sttRecognition = null;
  }
  cleanupMicStream();
  resetVoiceInputUI();
}

async function transcribeRecordedBlob(blob, langMode) {
  state.sttRecognizing = false;
  state.sttTranscribing = true;
  if (els.micWrap) {
    els.micWrap.classList.remove("is-recording");
    els.micWrap.classList.add("is-processing");
  }
  if (els.micBtn) {
    els.micBtn.disabled = true;
    els.micBtn.classList.remove("recording");
    els.micBtn.classList.add("processing");
    els.micBtn.setAttribute("aria-pressed", "false");
  }
  if (els.voiceInputStatus) {
    els.voiceInputStatus.classList.add("transcribing");
    els.voiceInputStatus.hidden = false;
  }
  if (els.stopRecBtn) els.stopRecBtn.hidden = true;
  if (els.cancelRecBtn) els.cancelRecBtn.hidden = true;
  if (els.voiceStatusText) {
    els.voiceStatusText.textContent = "Transcribing with Gemini...";
  }

  try {
    const base64Audio = await blobToBase64(blob);
    const mimeType = (blob.type || "audio/webm").split(";")[0];
    const res = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audio: base64Audio,
        mimeType,
        lang: langMode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Transcription failed. Please try again.");
    }
    if (data.text) {
      appendTranscriptToInput(data.text);
      showToast("Voice transcribed! Review and click Send.", 2200);
    } else {
      showToast("No speech detected. Please speak clearly and try again.", 2600);
    }
  } catch (err) {
    flashMicErrorState();
    showError(err.message || "Could not transcribe voice recording.");
  } finally {
    resetVoiceInputUI();
  }
}

async function startMediaRecorderInput() {
  const langInfo = getSttLangInfo(state.sttLang);
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    flashMicErrorState();
    const name = err?.name || "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      showToast("Microphone permission denied. Allow mic access in browser settings.", 3600);
    } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      showToast("No microphone detected on this device.", 3000);
    } else if (name === "NotReadableError") {
      showToast("Microphone is busy in another app. Close it and try again.", 3200);
    } else {
      showToast("Could not access microphone. Check device permissions.", 3000);
    }
    return;
  }

  const chosenMime = pickSupportedAudioMimeType();
  let recorder;
  try {
    recorder = chosenMime
      ? new window.MediaRecorder(stream, { mimeType: chosenMime })
      : new window.MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    showToast("Audio recording isn't supported in this browser.", 2800);
    return;
  }

  const activeLang = state.sttLang;
  state.sttMediaStream = stream;
  state.sttMediaRecorder = recorder;
  state.sttChunks = [];
  state.sttCancelRequested = false;
  state.sttRecognizing = true;
  state.sttStartedAt = Date.now();

  if (els.micWrap) {
    els.micWrap.classList.remove("is-processing");
    els.micWrap.classList.add("is-recording");
  }
  els.micBtn.classList.remove("mic-error", "processing");
  els.micBtn.classList.add("recording");
  els.micBtn.setAttribute("aria-pressed", "true");
  els.micBtn.setAttribute("aria-label", "Finish voice input");
  els.voiceInputStatus.classList.remove("transcribing", "voice-error");
  els.voiceInputStatus.hidden = false;
  els.stopRecBtn.hidden = false;
  els.cancelRecBtn.hidden = false;
  startAudioWaveform(stream);

  const updateTimer = () => {
    const elapsed = formatRecDuration(Date.now() - state.sttStartedAt);
    els.voiceStatusText.textContent = `Listening (${langInfo.label}) — ${elapsed}`;
    if (Date.now() - state.sttStartedAt >= 120_000) {
      stopVoiceInput({ cancel: false });
    }
  };
  updateTimer();
  state.sttTimerId = setInterval(updateTimer, 500);

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) state.sttChunks.push(e.data);
  };

  recorder.onstop = async () => {
    const shouldCancel = state.sttCancelRequested;
    const chunks = state.sttChunks;
    const mimeType = recorder.mimeType || chosenMime || "audio/webm";
    state.sttChunks = [];
    cleanupMicStream();

    if (shouldCancel) {
      resetVoiceInputUI();
      showToast("Recording canceled.", 1400);
      return;
    }

    const blob = new Blob(chunks, { type: mimeType });
    if (blob.size < 400) {
      resetVoiceInputUI();
      showToast("Recording too short. Hold/speak a bit longer and try again.", 2400);
      return;
    }

    await transcribeRecordedBlob(blob, activeLang);
  };

  recorder.onerror = () => {
    cleanupMicStream();
    resetVoiceInputUI();
    showToast("Microphone recording failed. Please try again.", 2600);
  };

  try {
    recorder.start(250);
  } catch {
    cleanupMicStream();
    resetVoiceInputUI();
    showToast("Unable to start microphone recording.", 2600);
  }
}

function startWebSpeechFallback() {
  const langInfo = getSttLangInfo(state.sttLang);
  let recognition;
  try {
    recognition = new SpeechRecognitionCtor();
  } catch {
    showToast("Could not initialize speech recognition in this browser.", 2600);
    return;
  }

  recognition.lang = langInfo.code === "hinglish" ? "en-IN" : langInfo.code;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  state.sttRecognition = recognition;
  state.sttRecognizing = true;
  if (els.micWrap) els.micWrap.classList.add("is-recording");
  els.micBtn.classList.remove("mic-error", "processing");
  els.micBtn.classList.add("recording");
  els.micBtn.setAttribute("aria-pressed", "true");
  els.micBtn.setAttribute("aria-label", "Stop voice input");
  els.voiceStatusText.textContent = `Listening (${langInfo.label})... speak now`;
  els.voiceInputStatus.hidden = false;

  recognition.onresult = (event) => {
    let finalText = "";
    let interimText = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const res = event.results[i];
      const transcript = res[0]?.transcript || "";
      if (res.isFinal) finalText += transcript;
      else interimText += transcript;
    }
    if (finalText.trim()) appendTranscriptToInput(finalText);
    els.voiceStatusText.textContent = interimText.trim()
      ? `${langInfo.label}: "${interimText.trim()}"`
      : `Listening (${langInfo.label})...`;
  };

  recognition.onerror = (event) => {
    const code = event?.error || "";
    if (code === "not-allowed" || code === "service-not-allowed") {
      showToast("Microphone permission denied. Allow mic access in browser settings.", 3600);
    } else if (code === "audio-capture") {
      showToast("No microphone detected on this device.", 3000);
    } else if (code === "network") {
      showToast("Speech recognition network error. Try Chrome/Edge or reload.", 3000);
    } else if (code === "no-speech") {
      showToast("Didn't catch any speech. Try again.", 2200);
    }
    stopVoiceInput({ cancel: true });
  };

  recognition.onend = () => stopVoiceInput({ cancel: false });

  try {
    recognition.start();
  } catch {
    stopVoiceInput({ cancel: true });
    showToast("Unable to start microphone listening.", 2600);
  }
}

function toggleVoiceInput() {
  if (!STT_SUPPORTED) {
    showToast("Voice input isn't supported in this browser. Try Chrome or Edge.", 2800);
    return;
  }
  if (state.sttTranscribing) return;
  if (state.sttRecognizing) {
    stopVoiceInput({ cancel: false });
    return;
  }
  stopSpeech();
  if (MEDIA_RECORDER_SUPPORTED) {
    startMediaRecorderInput();
  } else {
    startWebSpeechFallback();
  }
}

function updateSpeechControlsUI() {
  const rows = els.messagesInner.querySelectorAll(".message-row.assistant");
  for (const row of rows) {
    const key = row.dataset.speechKey;
    const isActive = Boolean(key && key === state.ttsMessageKey && state.ttsStatus !== "idle");
    const isPlaying = isActive && state.ttsStatus === "playing";
    const isPaused = isActive && state.ttsStatus === "paused";

    row.classList.toggle("is-speaking", isPlaying);
    row.classList.toggle("is-paused", isPaused);

    const wrap = row.querySelector("[data-tts-controls]");
    if (!wrap) continue;

    const listenBtn = wrap.querySelector("[data-tts-action='play']");
    const pauseResumeBtn = wrap.querySelector("[data-tts-action='pause-resume']");
    const stopBtn = wrap.querySelector("[data-tts-action='stop']");
    const wave = wrap.querySelector("[data-tts-wave]");

    if (listenBtn) listenBtn.hidden = isActive;
    if (pauseResumeBtn) {
      pauseResumeBtn.hidden = !isActive;
      pauseResumeBtn.classList.toggle("active", isActive);
      pauseResumeBtn.setAttribute("aria-label", isPaused ? "Resume reading" : "Pause reading");
      pauseResumeBtn.innerHTML = isPaused
        ? `${PLAY_ICON_SVG}<span>Resume</span>`
        : `${PAUSE_ICON_SVG}<span>Pause</span>`;
    }
    if (stopBtn) stopBtn.hidden = !isActive;
    if (wave) wave.hidden = !isActive;
  }
}

let activeUtterance = null;

function stopSpeech() {
  state.ttsSessionId += 1;
  state.ttsMessageKey = null;
  state.ttsStatus = "idle";
  activeUtterance = null;
  if (TTS_SUPPORTED) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }
  updateSpeechControlsUI();
}

function togglePauseResumeSpeech() {
  if (!TTS_SUPPORTED || !state.ttsMessageKey || state.ttsStatus === "idle") return;
  try {
    if (state.ttsStatus === "playing") {
      window.speechSynthesis.pause();
      state.ttsStatus = "paused";
    } else if (state.ttsStatus === "paused") {
      window.speechSynthesis.resume();
      state.ttsStatus = "playing";
    }
  } catch {
    showToast("Could not pause or resume speech on this browser.");
  }
  updateSpeechControlsUI();
}

function speakMessage(msg) {
  if (!TTS_SUPPORTED) {
    showToast("Voice playback is not supported in this browser.", 2600);
    return;
  }

  const speechText = markdownToPlainSpeech(msg.content);
  if (!speechText) {
    showToast("No spoken text found (code blocks are skipped by default).");
    return;
  }

  const chunks = splitSpeechChunks(speechText, 190);
  if (chunks.length === 0) return;

  const key = getMessageSpeechKey(msg);
  const wasActive =
    TTS_SUPPORTED && (window.speechSynthesis.speaking || window.speechSynthesis.pending);

  // Stop any previously speaking response first (single-utterance guarantee)
  stopSpeech();
  const mySession = state.ttsSessionId;

  const selectedVoice =
    state.ttsSelectedVoiceURI && state.ttsVoices.length > 0
      ? state.ttsVoices.find((v) => v.voiceURI === state.ttsSelectedVoiceURI) || null
      : null;

  state.ttsMessageKey = key;
  state.ttsStatus = "playing";
  updateSpeechControlsUI();

  let chunkIdx = 0;

  const speakNextChunk = () => {
    if (state.ttsSessionId !== mySession) return;
    if (chunkIdx >= chunks.length) {
      activeUtterance = null;
      state.ttsMessageKey = null;
      state.ttsStatus = "idle";
      updateSpeechControlsUI();
      return;
    }

    const utterance = new window.SpeechSynthesisUtterance(chunks[chunkIdx]);
    activeUtterance = utterance;
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    }
    utterance.rate = 1;
    utterance.pitch = 1;

    utterance.onend = () => {
      if (state.ttsSessionId !== mySession) return;
      chunkIdx += 1;
      speakNextChunk();
    };

    utterance.onerror = (event) => {
      if (state.ttsSessionId !== mySession) return;
      activeUtterance = null;
      state.ttsMessageKey = null;
      state.ttsStatus = "idle";
      updateSpeechControlsUI();
      if (event?.error && event.error !== "canceled" && event.error !== "interrupted") {
        showToast("Voice playback encountered an error.", 2400);
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      activeUtterance = null;
      state.ttsMessageKey = null;
      state.ttsStatus = "idle";
      updateSpeechControlsUI();
      showToast("Unable to start voice playback on this device.", 2600);
    }
  };

  if (wasActive) {
    setTimeout(speakNextChunk, 60);
  } else {
    speakNextChunk();
  }
}

function renderMessages() {
  els.messagesInner.innerHTML = "";
  updateExportVisibility();
  if (state.activeMessages.length === 0) {
    els.messagesInner.appendChild(els.welcomeScreen);
    els.welcomeScreen.hidden = false;
    updateScrollBottomButton();
    return;
  }
  els.welcomeScreen.hidden = true;
  let lastAssistantIdx = -1;
  for (let i = state.activeMessages.length - 1; i >= 0; i -= 1) {
    if (state.activeMessages[i].role === "assistant") {
      lastAssistantIdx = i;
      break;
    }
  }
  state.activeMessages.forEach((msg, idx) => {
    const { row } = createMessageElement(msg, {
      isLastAssistant: idx === lastAssistantIdx && idx === state.activeMessages.length - 1,
    });
    els.messagesInner.appendChild(row);
  });
  updateSpeechControlsUI();
  scrollToBottom(true);
}

function renderChatList() {
  els.clearAllBtn.hidden = state.chats.length === 0;
  const query = state.searchQuery.trim().toLowerCase();
  const filtered = state.chats.filter((chat) => {
    if (!query) return true;
    return (
      chat.title.toLowerCase().includes(query) ||
      (chat.preview || "").toLowerCase().includes(query)
    );
  });

  els.chatList.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = query ? "No matching chats." : "Your conversations will appear here.";
    els.chatList.appendChild(empty);
    return;
  }

  const order = ["Pinned", "Today", "Yesterday", "Previous 7 Days", "Older"];
  const groups = new Map();
  for (const chat of filtered) {
    const g = chat.pinned ? "Pinned" : getDateGroup(chat.updatedAt);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(chat);
  }

  for (const groupName of order) {
    const items = groups.get(groupName);
    if (!items || items.length === 0) continue;

    const label = document.createElement("div");
    label.className = "history-group-label";
    label.textContent = groupName;
    els.chatList.appendChild(label);

    for (const chat of items) {
      const item = document.createElement("div");
      const isEditing = chat.id === state.editingChatId;
      item.className = `chat-item${chat.id === state.activeChatId ? " active" : ""}${isEditing ? " editing" : ""}`;

      if (isEditing) {
        const input = document.createElement("input");
        input.type = "text";
        input.className = "chat-rename-input";
        input.value = chat.title;
        input.maxLength = 100;
        input.setAttribute("aria-label", "New chat title");

        let finished = false;
        const finishRename = async (save) => {
          if (finished) return;
          finished = true;
          const trimmed = input.value.trim();
          state.editingChatId = null;
          if (save && trimmed && trimmed !== chat.title) {
            await commitRenameChat(chat.id, trimmed);
          } else {
            renderChatList();
          }
        };

        input.addEventListener("click", (e) => e.stopPropagation());
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            finishRename(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            finishRename(false);
          }
        });
        input.addEventListener("blur", () => finishRename(true));

        item.appendChild(input);
        els.chatList.appendChild(item);
        requestAnimationFrame(() => {
          input.focus();
          input.select();
        });
        continue;
      }

      item.setAttribute("role", "button");
      item.tabIndex = 0;

      const title = document.createElement("span");
      title.className = "chat-item-title";
      title.textContent = chat.title;
      title.title = chat.title;

      const actions = document.createElement("div");
      actions.className = "chat-item-actions";

      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = `chat-action-btn${chat.pinned ? " pinned" : ""}`;
      pinBtn.title = chat.pinned ? "Unpin chat" : "Pin chat";
      pinBtn.setAttribute("aria-label", `${chat.pinned ? "Unpin" : "Pin"} ${chat.title}`);
      pinBtn.innerHTML = chat.pinned ? PIN_FILLED_ICON_SVG : PIN_ICON_SVG;
      pinBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePinChat(chat);
      });

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "chat-action-btn";
      renameBtn.title = "Rename chat";
      renameBtn.setAttribute("aria-label", `Rename ${chat.title}`);
      renameBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4Z"/></svg>`;
      renameBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        startInlineRename(chat.id);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "chat-action-btn delete";
      deleteBtn.title = "Delete chat";
      deleteBtn.setAttribute("aria-label", `Delete ${chat.title}`);
      deleteBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`;
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDeleteModal(chat);
      });

      actions.appendChild(pinBtn);
      actions.appendChild(renameBtn);
      actions.appendChild(deleteBtn);

      item.appendChild(title);
      item.appendChild(actions);

      item.addEventListener("click", () => {
        selectChat(chat.id);
        closeSidebar();
      });
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectChat(chat.id);
          closeSidebar();
        }
      });

      els.chatList.appendChild(item);
    }
  }
}

// ---------------------------------------------------------------------------
// API calls
// ---------------------------------------------------------------------------
async function fetchHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    state.apiKeyConfigured = Boolean(data.apiKeyConfigured);
    state.defaultModel = data.defaultModel || "gemini-3.5-flash-lite";

  if (Array.isArray(data.modes) && data.modes.length > 0) {
      state.modes = data.modes;
    }
    let savedMode = null;
    try {
      savedMode = localStorage.getItem(DEFAULT_MODE_STORAGE_KEY);
    } catch {
      savedMode = null;
    }
    state.selectedMode =
      savedMode && state.modes.some((m) => m.id === savedMode)
        ? savedMode
        : data.defaultMode || "buddy";
    renderModeBar();

    if (Array.isArray(data.models) && data.models.length > 0) {
      state.models = data.models;
    }

    // Always default to backend default (Flash-Lite) on refresh / fresh session;
    // selecting a saved conversation via ?chat=<id> still restores that chat's model.
    try {
      localStorage.removeItem(DEFAULT_MODEL_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    state.selectedModel = state.defaultModel;
    updateModelPickerUI();

    if (state.apiKeyConfigured) {
      els.statusDot.className = "status-dot status-ok";
      els.statusLabel.textContent = "Gemini API ready";
      els.configBanner.hidden = true;
    } else {
      els.statusDot.className = "status-dot status-warn";
      els.statusLabel.textContent = "API key missing";
      els.configBanner.hidden = false;
    }
  } catch {
    els.statusDot.className = "status-dot status-warn";
    els.statusLabel.textContent = "Backend unreachable";
    showError("Unable to reach the backend server. Make sure Node.js server is running.");
  }
}

async function loadChats() {
  const chats = readLocalChats()
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .map(summarizeLocalChat);
  state.chats = chats;
  renderChatList();
}

async function createNewChat({ silent = false } = {}) {
  if (state.isStreaming) stopGeneration();
  hideError();
  if (!silent) {
    state.selectedModel = state.defaultModel;
    updateModelPickerUI();
  }
  const now = new Date().toISOString();
  const chat = {
    id: generateLocalId(),
    title: "New Chat",
    model: state.selectedModel,
    pinned: false,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  const chats = readLocalChats();
  chats.push(chat);
  if (!writeLocalChats(chats)) return null;

  state.activeChatId = chat.id;
  state.activeMessages = [];
  els.chatTitle.textContent = "New Chat";
  renderMessages();
  await loadChats();
  if (!silent) {
    closeSidebar();
    els.messageInput.focus();
  }
  return chat.id;
}

function startFreshView() {
  if (state.isStreaming) stopGeneration();
  stopSpeech();
  stopVoiceInput({ cancel: true });
  hideError();
  closeModelPopover();
  state.activeChatId = null;
  state.activeMessages = [];
  state.editingChatId = null;
  state.editingMessageId = null;
  state.selectedModel = state.defaultModel;
  updateModelPickerUI();
  syncActiveChatUrl(null);
  els.chatTitle.textContent = "New Chat";
  renderMessages();
  renderChatList();
  closeSidebar();
  els.messageInput.focus();
}

async function selectChat(chatId, { silentNotFound = false } = {}) {
  if (state.isStreaming) stopGeneration();
  stopSpeech();
  stopVoiceInput({ cancel: true });
  hideError();
  closeModelPopover();

  const chat = readLocalChats().find((c) => c.id === chatId);
  if (!chat) {
    if (silentNotFound) {
      syncActiveChatUrl(null);
      return false;
    }
    showError("That conversation was not found in this browser.");
    return false;
  }

  state.activeChatId = chat.id;
  state.activeMessages = Array.isArray(chat.messages) ? [...chat.messages] : [];
  state.editingMessageId = null;
  syncActiveChatUrl(chat.id);
  els.chatTitle.textContent = chat.title || "New Chat";
  if (chat.model && state.models.some((m) => m.id === chat.model)) {
    state.selectedModel = chat.model;
    updateModelPickerUI();
  }
  renderMessages();
  renderChatList();
  return true;
}

function startInlineRename(chatId) {
  state.editingChatId = chatId;
  renderChatList();
}

async function commitRenameChat(chatId, trimmed) {
  const chats = readLocalChats();
  const chat = chats.find((c) => c.id === chatId);
  if (!chat) {
    showError("Chat not found.");
    renderChatList();
    return;
  }
  chat.title = trimmed;
  chat.updatedAt = new Date().toISOString();
  if (!writeLocalChats(chats)) return;
  if (state.activeChatId === chatId) {
    els.chatTitle.textContent = trimmed;
  }
  showToast("Chat renamed.");
  await loadChats();
}

async function togglePinChat(chat) {
  const chats = readLocalChats();
  const target = chats.find((c) => c.id === chat.id);
  if (!target) {
    showError("Chat not found.");
    return;
  }
  const nextPinned = !Boolean(target.pinned);
  target.pinned = nextPinned;
  if (!writeLocalChats(chats)) return;
  showToast(nextPinned ? "Chat pinned." : "Chat unpinned.", 1500);
  await loadChats();
}

function openDeleteModal(chat) {
  state.pendingDeleteChatId = chat.id;
  state.pendingClearAll = false;
  els.confirmModalTitle.textContent = "Delete conversation?";
  els.confirmModalDesc.textContent = `Permanently delete "${chat.title}" from this browser? This action cannot be undone.`;
  els.confirmDeleteBtn.textContent = "Delete";
  els.confirmModal.hidden = false;
  els.confirmDeleteBtn.focus();
}

function openClearAllModal() {
  state.pendingDeleteChatId = null;
  state.pendingClearAll = true;
  els.confirmModalTitle.textContent = "Clear all conversations?";
  els.confirmModalDesc.textContent = `Permanently delete all ${state.chats.length} saved chat(s) from this browser? This cannot be undone.`;
  els.confirmDeleteBtn.textContent = "Clear all";
  els.confirmModal.hidden = false;
  els.confirmDeleteBtn.focus();
}

function closeDeleteModal() {
  state.pendingDeleteChatId = null;
  state.pendingClearAll = false;
  els.confirmModal.hidden = true;
}

async function confirmDeleteChat() {
  const clearAll = state.pendingClearAll;
  const chatId = state.pendingDeleteChatId;
  closeDeleteModal();

  if (clearAll) {
    writeLocalChats([]);
    startFreshView();
    showToast("All conversations cleared.");
    await loadChats();
    return;
  }

  if (!chatId) return;
  const chats = readLocalChats();
  const next = chats.filter((c) => c.id !== chatId);
  writeLocalChats(next);
  if (state.activeChatId === chatId) {
    startFreshView();
  }
  showToast("Conversation deleted.");
  await loadChats();
}

function persistLocalChatMessages(chatId, { title, model, messages }) {
  const chats = readLocalChats();
  const chat = chats.find((c) => c.id === chatId);
  if (!chat) return;
  if (title) chat.title = title;
  if (model) chat.model = model;
  chat.messages = messages;
  chat.updatedAt = new Date().toISOString();
  writeLocalChats(chats);
}

function deleteLocalChatSilently(chatId) {
  const next = readLocalChats().filter((c) => c.id !== chatId);
  writeLocalChats(next);
}

async function testApiConnection() {
  const btn = els.testApiBtn;
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const origText = btn.textContent;
  btn.textContent = "Testing…";
  try {
    const res = await fetch("/api/verify", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      els.statusDot.className = "status-dot status-warn";
      els.statusLabel.textContent = "API test failed";
      showError(data.error || "Live Gemini API verification failed.");
    } else {
      els.statusDot.className = "status-dot status-ok";
      els.statusLabel.textContent = "Gemini API ready";
      els.configBanner.hidden = true;
      showToast(`API connected (${data.model}, ${(data.latencyMs / 1000).toFixed(1)}s)`, 2600);
    }
  } catch {
    showError("Unable to reach /api/verify on the backend server.");
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
}

function stopGeneration() {
  if (state.abortController) {
    state.abortController.abort();
    state.abortController = null;
  }
  state.isStreaming = false;
  updateSendState();
}

async function consumeSseStream({ url, body, assistantBubble, streamingMsg, onMeta, onFirstDelta }) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: state.abortController.signal,
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const err = new Error(errData.error || `Request failed with status ${response.status}.`);
    err.preStream = true;
    throw err;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let streamError = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() || "";

    for (const frame of frames) {
      const lines = frame.split("\n");
      let eventType = "message";
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;

      let payload;
      try {
        payload = JSON.parse(dataLine);
      } catch {
        continue;
      }

      if (eventType === "meta") {
        onMeta?.(payload);
      } else if (eventType === "delta" && payload.text) {
        onFirstDelta?.();
        streamingMsg.content += payload.text;
        assistantBubble.innerHTML = renderMarkdown(streamingMsg.content, { streaming: true });
        assistantBubble.classList.add("streaming-cursor");
        scrollToBottom(false);
      } else if (eventType === "done") {
        if (typeof payload.content === "string" && payload.content) {
          streamingMsg.content = payload.content;
        }
        if (payload.model) {
          streamingMsg.model = payload.model;
        }
      } else if (eventType === "error") {
        streamError = new Error(payload.message || "Streaming error occurred.");
      }
    }
  }

  if (streamError) throw streamError;
}

async function editAndResendMessage(messageId, rawNewText) {
  const newText = rawNewText.trim();
  if (!newText || state.isStreaming || !state.activeChatId) return;
  stopSpeech();
  state.editingMessageId = null;

  const idx = state.activeMessages.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    showError("Message not found in this conversation.");
    renderMessages();
    return;
  }
  state.activeMessages = state.activeMessages.slice(0, idx);
  persistLocalChatMessages(state.activeChatId, {
    model: state.selectedModel,
    messages: state.activeMessages,
  });
  renderMessages();
  await sendMessage(newText);
}

async function regenerateLastResponse() {
  if (state.isStreaming || !state.activeChatId) return;
  stopSpeech();
  const chatId = state.activeChatId;

  if (
    state.activeMessages.length > 0 &&
    state.activeMessages[state.activeMessages.length - 1].role === "assistant"
  ) {
    state.activeMessages.pop();
  }
  const lastUser = state.activeMessages[state.activeMessages.length - 1];
  if (!lastUser || lastUser.role !== "user") return;

  const history = state.activeMessages.slice(0, -1).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  persistLocalChatMessages(chatId, {
    model: state.selectedModel,
    messages: state.activeMessages,
  });

  hideError();
  renderMessages();

  const streamingMsg = {
    id: generateLocalId(),
    role: "assistant",
    content: "",
    model: state.selectedModel,
    createdAt: new Date().toISOString(),
  };
  const { row: assistantRow, bubble: assistantBubble } = createMessageElement(streamingMsg, {
    streaming: true,
  });
  els.messagesInner.appendChild(assistantRow);
  scrollToBottom(true);

  const startedAt = Date.now();
  let firstDeltaReceived = false;
  const waitTimer = setInterval(() => {
    if (firstDeltaReceived) return;
    const label = assistantBubble.querySelector("[data-waiting-label]");
    if (!label) return;
    const secs = Math.floor((Date.now() - startedAt) / 1000);
    if (secs >= 6) label.textContent = `Still working (${secs}s)…`;
  }, 1000);

  state.isStreaming = true;
  state.abortController = new AbortController();
  updateSendState();

  try {
    await consumeSseStream({
      url: "/api/chat/stream",
      body: {
        message: lastUser.content,
        history,
        model: state.selectedModel,
        mode: state.selectedMode,
        timezone: getClientTimezone(),
      },
      assistantBubble,
      streamingMsg,
      onFirstDelta: () => {
        firstDeltaReceived = true;
      },
    });
    if (streamingMsg.content) {
      state.activeMessages.push(streamingMsg);
      persistLocalChatMessages(chatId, {
        model: state.selectedModel,
        messages: state.activeMessages,
      });
    }
    state.isStreaming = false;
    state.abortController = null;
    renderMessages();
    await loadChats();
  } catch (err) {
    state.isStreaming = false;
    state.abortController = null;
    if (err.name === "AbortError") {
      if (streamingMsg.content) {
        state.activeMessages.push(streamingMsg);
        persistLocalChatMessages(chatId, {
          model: state.selectedModel,
          messages: state.activeMessages,
        });
      }
      renderMessages();
      await loadChats();
    } else {
      assistantRow.remove();
      showError(err.message || "Failed to regenerate response.", lastUser.content, lastUser.id);
      renderMessages();
    }
  } finally {
    clearInterval(waitTimer);
    state.isStreaming = false;
    state.abortController = null;
    updateSendState();
    scrollToBottom(false);
  }
}

async function sendMessage(rawText, { retryMessageId = null } = {}) {
  const text = rawText.trim();
  if (!text || state.isStreaming || state.isSending) return;
  state.isSending = true;

  if (state.sttRecognizing) stopVoiceInput({ cancel: true });
  hideError();
  closeModelPopover();
  els.messageInput.value = "";
  autoResizeInput();

  let chatId = state.activeChatId;
  let createdJustNow = false;
  if (!chatId) {
    chatId = await createNewChat({ silent: true });
    if (!chatId) {
      els.messageInput.value = text;
      autoResizeInput();
      state.isSending = false;
      return;
    }
    createdJustNow = true;
    syncActiveChatUrl(chatId);
  }

  const isRetryOfLastUser =
    Boolean(retryMessageId) &&
    state.activeMessages.length > 0 &&
    state.activeMessages[state.activeMessages.length - 1].role === "user" &&
    state.activeMessages[state.activeMessages.length - 1].id === retryMessageId;

  const history = (isRetryOfLastUser ? state.activeMessages.slice(0, -1) : state.activeMessages).map(
    (m) => ({ role: m.role, content: m.content })
  );

  if (els.welcomeScreen && els.welcomeScreen.parentNode) {
    els.welcomeScreen.remove();
  }

  let userRow = null;
  let savedUserMessageId = retryMessageId;
  let chatTitle = els.chatTitle.textContent;
  const isFirstMessage = history.length === 0;
  if (isFirstMessage) {
    chatTitle = buildLocalChatTitle(text);
    els.chatTitle.textContent = chatTitle;
  }

  if (!isRetryOfLastUser) {
    const userMsg = {
      id: generateLocalId(),
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    savedUserMessageId = userMsg.id;
    state.activeMessages.push(userMsg);
    userRow = createMessageElement(userMsg).row;
    els.messagesInner.appendChild(userRow);
  }

  persistLocalChatMessages(chatId, {
    title: chatTitle,
    model: state.selectedModel,
    messages: state.activeMessages,
  });

  const streamingMsg = {
    id: generateLocalId(),
    role: "assistant",
    content: "",
    model: state.selectedModel,
    createdAt: new Date().toISOString(),
  };
  const { row: assistantRow, bubble: assistantBubble } = createMessageElement(streamingMsg, {
    streaming: true,
  });
  els.messagesInner.appendChild(assistantRow);
  scrollToBottom(true);

  const startedAt = Date.now();
  let firstDeltaReceived = false;
  const waitTimer = setInterval(() => {
    if (firstDeltaReceived) return;
    const label = assistantBubble.querySelector("[data-waiting-label]");
    if (!label) return;
    const secs = Math.floor((Date.now() - startedAt) / 1000);
    if (secs >= 6) label.textContent = `Still working (${secs}s)…`;
  }, 1000);

  state.isStreaming = true;
  state.abortController = new AbortController();
  updateSendState();

  try {
    await consumeSseStream({
      url: "/api/chat/stream",
      body: {
        message: text,
        history,
        model: state.selectedModel,
        mode: state.selectedMode,
        timezone: getClientTimezone(),
      },
      assistantBubble,
      streamingMsg,
      onFirstDelta: () => {
        firstDeltaReceived = true;
      },
    });

    if (streamingMsg.content) {
      state.activeMessages.push(streamingMsg);
      persistLocalChatMessages(chatId, {
        title: chatTitle,
        model: state.selectedModel,
        messages: state.activeMessages,
      });
    }
    state.isStreaming = false;
    state.abortController = null;
    renderMessages();
    await loadChats();
  } catch (err) {
    state.isStreaming = false;
    state.abortController = null;
    if (err.preStream) {
      if (userRow) {
        userRow.remove();
        state.activeMessages.pop();
        persistLocalChatMessages(chatId, {
          title: chatTitle,
          model: state.selectedModel,
          messages: state.activeMessages,
        });
      }
      if (createdJustNow) {
        deleteLocalChatSilently(chatId);
        state.activeChatId = null;
        syncActiveChatUrl(null);
        await loadChats();
      }
      if (state.activeMessages.length === 0) renderMessages();
      showError(err.message || "Failed to send message.", text, null);
    } else if (err.name === "AbortError") {
      if (streamingMsg.content) {
        state.activeMessages.push(streamingMsg);
        persistLocalChatMessages(chatId, {
          title: chatTitle,
          model: state.selectedModel,
          messages: state.activeMessages,
        });
      }
      renderMessages();
      await loadChats();
    } else {
      if (!streamingMsg.content) assistantRow.remove();
      showError(err.message || "Failed to get a response from Gemini.", text, savedUserMessageId);
      await loadChats();
    }
  } finally {
    clearInterval(waitTimer);
    state.isStreaming = false;
    state.isSending = false;
    state.abortController = null;
    updateSendState();
    scrollToBottom(false);
    els.messageInput.focus();
  }
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------
els.openSidebarBtn.addEventListener("click", openSidebar);
els.closeSidebarBtn.addEventListener("click", closeSidebar);
els.collapseSidebarBtn.addEventListener("click", () => setSidebarCollapsed(true));
els.expandSidebarBtn.addEventListener("click", () => setSidebarCollapsed(false));
els.backdrop.addEventListener("click", closeSidebar);

els.newChatBtn.addEventListener("click", startFreshView);
els.topbarNewChatBtn.addEventListener("click", startFreshView);

els.historySearch.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderChatList();
});

els.modelPickerBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  closeExportPopover();
  toggleModelPopover();
});
els.exportBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleExportPopover();
});
els.exportPopover.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-export-format]");
  if (btn) exportActiveChat(btn.dataset.exportFormat);
});
document.addEventListener("click", (e) => {
  if (!els.modelPicker.contains(e.target)) closeModelPopover();
  if (!els.exportMenuWrap.contains(e.target)) closeExportPopover();
});

els.clearAllBtn.addEventListener("click", openClearAllModal);

els.voiceLangFilter?.addEventListener("change", (e) => {
  state.ttsLangFilter = e.target.value;
  try {
    localStorage.setItem(TTS_LANG_FILTER_STORAGE_KEY, state.ttsLangFilter);
  } catch {
    // ignore
  }
  populateVoiceSelectOptions();
});

els.voiceSelect?.addEventListener("change", (e) => {
  state.ttsSelectedVoiceURI = e.target.value;
  try {
    localStorage.setItem(TTS_VOICE_STORAGE_KEY, state.ttsSelectedVoiceURI);
  } catch {
    // ignore
  }
});

els.themeAuroraBtn?.addEventListener("click", () => applyTheme("aurora"));
els.themeObsidianBtn?.addEventListener("click", () => applyTheme("obsidian"));

els.micBtn?.addEventListener("click", toggleVoiceInput);
els.cancelRecBtn?.addEventListener("click", () => stopVoiceInput({ cancel: true }));
els.stopRecBtn?.addEventListener("click", () => stopVoiceInput({ cancel: false }));
els.sttLangSelect?.addEventListener("change", (e) => {
  state.sttLang = e.target.value;
  try {
    localStorage.setItem(STT_LANG_STORAGE_KEY, state.sttLang);
  } catch {
    // ignore
  }
  if (state.sttRecognizing) {
    stopVoiceInput({ cancel: true });
    setTimeout(toggleVoiceInput, 80);
  }
});

window.addEventListener("beforeunload", () => {
  stopSpeech();
  stopVoiceInput({ cancel: true });
});

els.messagesContainer.addEventListener("scroll", updateScrollBottomButton, { passive: true });
els.scrollBottomBtn.addEventListener("click", () => scrollToBottom(true));

els.testApiBtn.addEventListener("click", testApiConnection);

els.confirmCancelBtn.addEventListener("click", closeDeleteModal);
els.confirmDeleteBtn.addEventListener("click", confirmDeleteChat);
els.confirmModal.addEventListener("click", (e) => {
  if (e.target === els.confirmModal) closeDeleteModal();
});

els.dismissErrorBtn.addEventListener("click", hideError);
els.retryBtn.addEventListener("click", () => {
  if (state.lastFailedPrompt) {
    const prompt = state.lastFailedPrompt;
    const retryMessageId = state.lastFailedRetryMessageId;
    hideError();
    sendMessage(prompt, { retryMessageId });
  }
});

els.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendMessage(els.messageInput.value);
});

els.stopBtn.addEventListener("click", stopGeneration);

els.messageInput.addEventListener("input", autoResizeInput);
els.messageInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    sendMessage(els.messageInput.value);
  }
});

// Starter prompts
els.messagesInner.addEventListener("click", (e) => {
  const card = e.target.closest(".starter-card");
  if (card && card.dataset.prompt) {
    sendMessage(card.dataset.prompt);
    return;
  }
  const wrapBtn = e.target.closest("[data-toggle-wrap]");
  if (wrapBtn) {
    state.codeWrapEnabled = !state.codeWrapEnabled;
    document.querySelectorAll(".code-block").forEach((block) => {
      block.classList.toggle("wrap", state.codeWrapEnabled);
    });
    showToast(state.codeWrapEnabled ? "Code wrap enabled." : "Code wrap disabled.", 1400);
    return;
  }
  const downloadBtn = e.target.closest("[data-download-code]");
  if (downloadBtn) {
    const block = downloadBtn.closest(".code-block");
    const codeEl = block?.querySelector("pre code");
    if (!codeEl) return;
    const lang = (block.dataset.lang || "text").toLowerCase();
    const ext = LANG_EXT_MAP[lang] || "txt";
    const blob = new Blob([codeEl.textContent || ""], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `snippet.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded snippet.${ext}`, 1600);
    return;
  }
  const copyCodeBtn = e.target.closest("[data-copy-code]");
  if (copyCodeBtn) {
    const codeEl = copyCodeBtn.closest(".code-block")?.querySelector("pre code");
    if (!codeEl) return;
    copyToClipboard(codeEl.textContent || "").then((ok) => {
      setCopyButtonFeedback(copyCodeBtn, ok);
    });
  }
});

// Global shortcuts:
//   Ctrl/Cmd + Shift + O -> New Chat
//   Ctrl/Cmd + K         -> Search chats
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
    e.preventDefault();
    startFreshView();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (window.matchMedia("(max-width: 820px)").matches) {
      openSidebar();
    } else if (state.sidebarCollapsed) {
      setSidebarCollapsed(false);
    }
    requestAnimationFrame(() => els.historySearch.focus());
    return;
  }
  if (e.key === "Escape") {
    if (state.sttRecognizing) {
      stopVoiceInput({ cancel: true });
    } else if (!els.exportPopover.hidden) {
      closeExportPopover();
    } else if (!els.modelPopover.hidden) {
      closeModelPopover();
    } else if (!els.confirmModal.hidden) {
      closeDeleteModal();
    } else if (els.sidebar.classList.contains("open")) {
      closeSidebar();
    }
  }
});

// Boot
async function init() {
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    applyTheme(savedTheme === "obsidian" ? "obsidian" : "aurora");
    if (localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1") {
      setSidebarCollapsed(true);
    }
  } catch {
    applyTheme("aurora");
  }
  renderModeBar();
  startLiveClock();
  updateSendState();
  initTtsVoices();
  initSpeechInput();
  await Promise.all([fetchHealth(), loadChats()]);
  const savedChatId = new URLSearchParams(window.location.search).get("chat");
  if (savedChatId) {
    await selectChat(savedChatId, { silentNotFound: true });
  }
  els.messageInput.focus();
}

init();
