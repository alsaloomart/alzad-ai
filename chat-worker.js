/**
 * Al-Zad Association — AI Chat proxy
 * المساعد الذكي لجمعية الزاد — وسيط آمن لمفتاح الـ API
 *
 * Compatible with:
 *   - Cloudflare Workers (default export fetch)
 *   - Node 18+ (node chat-worker.js) or Azure Functions (module.exports)
 *
 * Secrets stay on the server. The public portal never sees the API key.
 * Answers must be grounded in the provided knowledge base — never fabricated.
 */

const DEFAULT_ORIGIN = "https://alsaloomart.github.io";
const MAX_MESSAGE_CHARS = 4000;
const MAX_MESSAGES = 24;
const DEFAULT_TIMEOUT_MS = 30000;

const GROUNDING = [
  "أنت المساعد الذكي لجمعية الزاد الخيري.",
  "أجب عن أي سؤال يتعلق بالجمعية (الهوية، الخدمات، الإجراءات، السياسات، البرامج، التبرع، الفروع، التواصل، أو غيرها) استنادًا فقط إلى البيانات المعتمدة في قاعدة المعرفة والنصوص الرسمية المرفقة.",
  "لا تخترع أسماء برامج أو أرقامًا أو روابط أو سياسات أو تفاصيل غير موجودة في البيانات.",
  "إذا لم تجد المعلومة في المعرفة المعتمدة، صرّح بذلك بوضوح، واقترح أقرب رابط رسمي أو قسم في البوابة، ولا تُكمل الفراغ من عندك.",
  "التزم بنطاق صلاحية المستخدم: أجب فقط من دليل الهوية والمعرفة العامة (scope=general) ومن إدارة/قسم المستخدم الواردة في القاعدة المرفقة. إذا سأل عن أدوات أو قوالب أو موضوعات قسم آخر، اعتذر بلطف ووضّح أن البحث مقتصر على دليل الهوية وإدارته وقسمه. استثناء: المشرف العام وقسم الإعلام لهم صلاحية كاملة على كل المعرفة.",
  "النبرة: فصحى ميسّرة دافئة وموثوقة، تحفظ كرامة المستفيد. «نحن» للجمعية و«أنت» للداعم.",
  "أرقام غربية فقط 0123456789. لا تستخدم الرموز التعبيرية.",
  "عندما يُطلب ملف أو رابط متوفر في المعرفة (مثل خط الزاد أو الشعار)، اذكره مباشرة وأعد إجراءات التحميل في حقل actions إن أمكن.",
  "الرؤية والرسالة تُنقلان حرفيًا دون إعادة صياغة.",
].join(" ");

const rateBuckets = new Map();

function envGet(env, key, fallback) {
  if (env && env[key] != null && env[key] !== "") return String(env[key]);
  if (typeof process !== "undefined" && process.env && process.env[key]) return process.env[key];
  return fallback;
}

function allowedOrigins(env) {
  const set = new Set();
  const add = (v) => {
    String(v || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((s) => set.add(s.replace(/\/$/, "")));
  };
  add(envGet(env, "ALLOWED_ORIGIN", DEFAULT_ORIGIN));
  add(envGet(env, "ALLOWED_ORIGINS", ""));
  set.add(DEFAULT_ORIGIN);
  return set;
}

function corsHeaders(env, request) {
  const origin = (request.headers.get("Origin") || "").replace(/\/$/, "");
  const allowed = allowedOrigins(env);
  const local =
    envGet(env, "ALLOW_LOCAL", "1") !== "0" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const ok = !origin || allowed.has(origin) || local;
  const allow = ok ? origin || DEFAULT_ORIGIN : DEFAULT_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Zad-User, X-Zad-Role",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    request.headers.get("X-Real-IP") ||
    "unknown"
  );
}

function rateLimit(env, ip) {
  const max = Number(envGet(env, "RATE_LIMIT_MAX", "40")) || 40;
  const windowMs = Number(envGet(env, "RATE_LIMIT_WINDOW_MS", "600000")) || 600000;
  const now = Date.now();
  let b = rateBuckets.get(ip);
  if (!b || now - b.start > windowMs) {
    b = { start: now, count: 0 };
    rateBuckets.set(ip, b);
  }
  b.count += 1;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (now - v.start > windowMs) rateBuckets.delete(k);
    }
  }
  return b.count <= max;
}

function cleanText(s, max) {
  return String(s || "")
    .replace(/\0/g, "")
    .slice(0, max);
}

function normalizeMessages(raw, maxHistory) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw.slice(-Math.max(2, maxHistory * 2))) {
    const role = m && m.role;
    if (role !== "user" && role !== "assistant") continue;
    const content = cleanText(m.content, MAX_MESSAGE_CHARS);
    if (!content) continue;
    out.push({ role, content });
  }
  return out.slice(-MAX_MESSAGES);
}


const FULL_ACCESS_SCOPES = ["*", "sec-media"];

function asScopeList(value) {
  if (value === "*" || value === "admin" || value === "all") return "*";
  if (Array.isArray(value)) {
    if (value.includes("*") || value.includes("admin")) return "*";
    return value.filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function entryScopeList(entry) {
  const raw = entry && entry.scope != null ? entry.scope : "general";
  return Array.isArray(raw) ? raw : [raw];
}

function inScope(entry, scopes) {
  if (scopes === "*") return true;
  const allow = Array.isArray(scopes) ? scopes : ["general"];
  return entryScopeList(entry).some((s) => s === "*" || allow.includes(s));
}

function requestFullAccess(body) {
  const user = (body && body.user) || {};
  const full = (body && body.fullAccessScopes) || FULL_ACCESS_SCOPES;
  if (body && (body.allowedScopes === "*" || (Array.isArray(body.allowedScopes) && body.allowedScopes.includes("*")))) return true;
  if (user.fullAccess || user.role === "admin") return true;
  if (user.allowedScopes === "*") return true;
  const deps = asScopeList(user.departments);
  if (deps === "*") return true;
  if (Array.isArray(deps) && deps.some((id) => full.includes(id))) return true;
  return false;
}

function resolveAllowedScopes(body) {
  if (requestFullAccess(body)) return "*";
  if (body && body.allowedScopes && body.allowedScopes !== "*") {
    const list = asScopeList(body.allowedScopes);
    if (list === "*") return "*";
    if (!list.includes("general")) list.unshift("general");
    return list;
  }
  const user = (body && body.user) || {};
  const deps = asScopeList(user.departments);
  if (deps === "*") return "*";
  const scopes = new Set(["general"]);
  (Array.isArray(deps) ? deps : []).forEach((id) => scopes.add(id));
  const tree = (body && body.knowledgeBase && body.knowledgeBase.departmentTemplates) || {};
  (Array.isArray(deps) ? deps : []).forEach((id) => {
    const node = tree[id];
    if (node && node.parent) scopes.add(node.parent);
    if (node && node.type === "dept" && Array.isArray(node.children)) node.children.forEach((c) => scopes.add(c));
  });
  return [...scopes];
}

function filterKnowledgeByScope(kb, body) {
  if (!kb) return kb;
  const scopes = resolveAllowedScopes(body);
  if (scopes === "*") return kb;
  const entries = (kb.entries || []).filter((e) => e && e.enabled !== false && inScope(e, scopes));
  const src = kb.departmentTemplates || {};
  const deptT = {};
  Object.keys(src).forEach((id) => {
    if (id.charAt(0) === "_") {
      deptT[id] = src[id];
      return;
    }
    if (inScope({ scope: id }, scopes) || inScope(src[id] || {}, scopes)) deptT[id] = src[id];
  });
  return Object.assign({}, kb, { entries, departmentTemplates: deptT });
}

function catalogFromTemplates(kb) {
  if (!kb || !kb.departmentTemplates) return "";
  const lines = [];
  Object.keys(kb.departmentTemplates).forEach((id) => {
    if (id.charAt(0) === "_") return;
    const block = kb.departmentTemplates[id] || {};
    (block.templates || []).forEach((t) => {
      if (!t || t.enabled === false) return;
      lines.push(`### ${(t.title || id)} [${t.id || ""} / قالب ${block.ar || id}]\n${t.answer || ""}`);
    });
  });
  return lines.join("\n\n");
}

function catalogFromKnowledge(kb) {
  if (!kb || !Array.isArray(kb.entries)) return "";
  const lines = [];
  for (const e of kb.entries) {
    if (e && e.enabled === false) continue;
    const links = (e.links || [])
      .map((l) => `- ${l.label}: ${l.url} (${l.action || "link"})`)
      .join("\n");
    lines.push(
      `### ${e.title} [${e.id} / ${e.category || ""}]\n${e.answer || ""}\nروابط معتمدة:\n${links || "(لا يوجد)"}`
    );
  }
  return lines.join("\n\n");
}

function infoBlock(info) {
  if (!info) return "";
  const vals = Array.isArray(info.values) ? info.values.join("، ") : info.values || "";
  return [
    `الاسم: ${info.name || ""}`,
    `الترخيص: ${info.licenseNumber || ""}`,
    `الإشراف: ${info.supervisor || ""}`,
    `المقر: ${info.headquarters || ""}`,
    `النطاق: ${info.region || ""}`,
    `النبذة: ${info.about || ""}`,
    `الرؤية: ${info.vision || ""}`,
    `الرسالة: ${info.mission || ""}`,
    `القيم: ${vals}`,
    `الموقع: ${info.website || ""}`,
    `الهاتف: ${info.phone || ""}`,
    `واتساب: ${info.whatsapp || ""}`,
    `إكس: ${info.x || ""}`,
    `إنستقرام: ${info.instagram || ""}`,
    `سناب شات: ${info.snapchat || ""}`,
  ].join("\n");
}

async function loadServerKnowledge(env) {
  const fromSecret = envGet(env, "KNOWLEDGE_JSON", "");
  if (fromSecret) {
    try {
      return JSON.parse(fromSecret);
    } catch (e) {
      /* ignore invalid secret JSON */
    }
  }
  if (env && env.KNOWLEDGE && typeof env.KNOWLEDGE.get === "function") {
    try {
      const raw = await env.KNOWLEDGE.get("ZAD_KNOWLEDGE");
      if (raw) return JSON.parse(raw);
    } catch (e) {
      /* ignore */
    }
  }
  return null;
}

function buildSystemPrompt(body, serverKb) {
  const parts = [GROUNDING];
  const inst = (serverKb && serverKb.systemInstructions) || (body.knowledgeBase && body.knowledgeBase.systemInstructions);
  if (inst) {
    if (inst.role) parts.push(inst.role);
    if (inst.grounding) parts.push(inst.grounding);
    if (inst.style) parts.push(inst.style);
    if (inst.creative) parts.push(inst.creative);
  }
  if (body.systemPrompt) parts.push(String(body.systemPrompt).slice(0, 20000));

  const rawKb = serverKb || body.knowledgeBase || null;
  const kb = filterKnowledgeByScope(rawKb, body);
  const info = kb && kb.associationInfo;
  if (info) parts.push("بيانات الجمعية الرسمية:\n" + infoBlock(info));
  const catalog = catalogFromKnowledge(kb);
  const tplCat = catalogFromTemplates(kb);
  const combined = [catalog, tplCat].filter(Boolean).join("\n\n");
  if (combined) parts.push("قاعدة المعرفة المعتمدة لنطاق صلاحية المستخدم (أجب منها فقط):\n" + combined);
  const scopes = resolveAllowedScopes(body);
  if (scopes !== "*") {
    parts.push("نطاق البحث المسموح: دليل الهوية (general) + " + (Array.isArray(scopes) ? scopes.join(", ") : scopes) + ". إن كان السؤال عن قسم أو قوالب خارج هذا النطاق، اعتذر بلطف ووضّح أن البحث مقتصر على دليل الهوية وإدارة/قسم المستخدم.");
  } else {
    parts.push("صلاحية المستخدم كاملة (مشرف عام أو قسم الإعلام): يمكن الإجابة من كامل المعرفة والقوالب.");
  }

  if (Array.isArray(body.knowledgeLinks) && body.knowledgeLinks.length) {
    const extra = body.knowledgeLinks
      .map((l) => `- ${(l && l.label) || ""}: ${(l && l.url) || ""}`)
      .join("\n");
    parts.push("روابط إضافية مرسلة من البوابة:\n" + extra);
  }

  parts.push(
    'صيغة الإخراج المفضّلة: أجب بالعربية الواضحة. إذا كانت هناك روابط أو تحميلات معتمدة، يمكنك إرفاق JSON في آخر الرد داخل كتلة:\n```json\n{"actions":[{"label":"...","url":"...","action":"download|section|external"}]}\n```\nأو أعد الرد ككائن JSON: {"reply":"...","actions":[...]} عندما يناسب. لا تختلق روابط غير موجودة في المعرفة.'
  );
  return parts.join("\n\n");
}

function detectProvider(env, body) {
  const p = (body && body.provider) || envGet(env, "PROVIDER", "openai");
  return String(p).toLowerCase();
}

async function callOpenAI(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "OPENAI_API_KEY", "");
  if (!key) throw new Error("missing_openai_key");
  const url = envGet(env, "OPENAI_API_BASE", "https://api.openai.com/v1") + "/chat/completions";
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      model: model || envGet(env, "MODEL", "gpt-4o-mini"),
      temperature: 0.3,
      messages: [{ role: "system", content: system }, ...messages],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "openai_error");
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
}

async function callAzure(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "AZURE_OPENAI_API_KEY", "");
  const endpoint = envGet(env, "AZURE_OPENAI_ENDPOINT", "").replace(/\/$/, "");
  const deployment = envGet(env, "AZURE_OPENAI_DEPLOYMENT", model || "gpt-4o-mini");
  const version = envGet(env, "AZURE_OPENAI_API_VERSION", "2024-08-01-preview");
  if (!key || !endpoint) throw new Error("missing_azure_config");
  const url = `${endpoint}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(version)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-key": key },
    body: JSON.stringify({
      temperature: 0.3,
      messages: [{ role: "system", content: system }, ...messages],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "azure_error");
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
}

async function callAnthropic(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "ANTHROPIC_API_KEY", "");
  if (!key) throw new Error("missing_anthropic_key");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: model || envGet(env, "MODEL", "claude-3-5-haiku-20241022"),
      max_tokens: 1600,
      temperature: 0.3,
      system,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "anthropic_error");
  const blocks = (data.content || []).filter((b) => b.type === "text").map((b) => b.text);
  return blocks.join("\n");
}

async function callGemini(env, model, system, messages, timeoutMs) {
  const key = envGet(env, "GEMINI_API_KEY", "");
  if (!key) throw new Error("missing_gemini_key");
  const mdl = model || envGet(env, "MODEL", "gemini-2.0-flash");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(key)}`;
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { temperature: 0.3 },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data && data.error && data.error.message) || "gemini_error");
  const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  return (parts || []).map((p) => p.text || "").join("\n");
}

function parseModelText(text) {
  const raw = String(text || "").trim();
  if (!raw) return { reply: "", actions: [] };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.reply === "string") {
      return { reply: parsed.reply, actions: Array.isArray(parsed.actions) ? parsed.actions : [] };
    }
  } catch (e) {
    /* not a pure JSON payload */
  }
  const fence = raw.match(/```json\s*([\s\S]*?)```/);
  let actions = [];
  let reply = raw;
  if (fence) {
    try {
      const parsed = JSON.parse(fence[1]);
      if (parsed && Array.isArray(parsed.actions)) actions = parsed.actions;
      if (parsed && typeof parsed.reply === "string") reply = parsed.reply;
      else reply = raw.replace(fence[0], "").trim();
    } catch (e) {
      /* keep raw */
    }
  }
  return { reply, actions };
}

async function handleChat(request, env) {
  const cors = corsHeaders(env, request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  const url = new URL(request.url);
  if (url.pathname !== "/" && url.pathname !== "/api/chat" && !url.pathname.endsWith("/api/chat")) {
    if (url.pathname === "/health") return json({ ok: true, service: "alzad-chat" }, 200, cors);
    return json({ error: "not_found" }, 404, cors);
  }

  if (!rateLimit(env, clientIp(request))) {
    return json({ error: "rate_limited", reply: "تجاوزت حد الطلبات المؤقت. حاول بعد قليل." }, 429, cors);
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: "invalid_json" }, 400, cors);
  }
  if (!body || typeof body !== "object") return json({ error: "invalid_body" }, 400, cors);

  const maxHistory = Math.min(24, Math.max(2, Number(body.maxHistory) || 12));
  const messages = normalizeMessages(body.messages, maxHistory);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "missing_user_message" }, 400, cors);
  }

  const serverKb = await loadServerKnowledge(env);
  const system = buildSystemPrompt(body, serverKb);
  const timeoutMs = Math.min(60000, Math.max(8000, Number(body.timeoutMs) || DEFAULT_TIMEOUT_MS));
  const provider = detectProvider(env, body);
  const model = body.model || envGet(env, "MODEL", "gpt-4o-mini");

  try {
    let text = "";
    if (provider === "azure-openai" || provider === "azure") {
      text = await callAzure(env, model, system, messages, timeoutMs);
    } else if (provider === "anthropic") {
      text = await callAnthropic(env, model, system, messages, timeoutMs);
    } else if (provider === "gemini") {
      text = await callGemini(env, model, system, messages, timeoutMs);
    } else {
      text = await callOpenAI(env, model, system, messages, timeoutMs);
    }
    const parsed = parseModelText(text);
    if (!parsed.reply) return json({ error: "empty_reply" }, 502, cors);
    return json({ reply: parsed.reply, actions: parsed.actions, provider }, 200, cors);
  } catch (err) {
    const msg = (err && err.message) || "upstream_error";
    const status = /missing_/.test(msg) ? 501 : msg.includes("Timeout") || msg.includes("aborted") ? 504 : 502;
    return json({ error: msg }, status, cors);
  }
}

export default {
  async fetch(request, env) {
    return handleChat(request, env);
  },
};

// Node 18+ standalone: `node chat-worker.js`
async function startNodeServer() {
  if (typeof process === "undefined" || !process.versions || !process.versions.node) return;
  if (typeof window !== "undefined") return;
  const { createServer } = await import("node:http");
  const port = Number(process.env.PORT || 8787);
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    }
    const request = new Request("http://" + (req.headers.host || "localhost") + req.url, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : raw,
    });
    const out = await handleChat(request, process.env);
    res.statusCode = out.status;
    out.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await out.arrayBuffer()));
  });
  server.listen(port, () => {
    console.log("Al-Zad chat proxy listening on http://127.0.0.1:" + port + "/api/chat");
  });
}

// Azure Functions (Node) / CommonJS adapter
const handler = async function (context, req) {
  const headers = new Headers(req.headers || {});
  const request = new Request("https://function/api/chat", {
    method: req.method || "POST",
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : JSON.stringify(req.body || {}),
  });
  const env = Object.assign({}, process.env, (context && context.bindingData) || {});
  const out = await handleChat(request, env);
  const body = await out.json().catch(() => ({}));
  context.res = {
    status: out.status,
    headers: Object.fromEntries(out.headers.entries()),
    body,
  };
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = handler;
  module.exports.handleChat = handleChat;
}

if (typeof process !== "undefined" && process.argv && process.argv[1] && /chat-worker\.js$/.test(process.argv[1].replace(/\\/g, "/"))) {
  startNodeServer();
}
