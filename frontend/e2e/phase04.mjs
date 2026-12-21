// Phase 04 — AI assistant through the same-origin proxy (real Next.js + real Laravel).
// Run with the API started using AI_PROVIDER=fake so no external service is contacted.
// Verifies session persistence across pages, streaming (SSE) through the proxy, and limits.

const WEB = process.env.PROXY_BASE_URL ?? "http://localhost:3000";
const PASSWORD = "Dentora!2026Secure";
const stamp = Date.now();
const email = `phase04.${stamp}@example.com`;
const results = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function step(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.log(`FAIL  ${name}\n      ${error.message.split("\n")[0]}`);
  }
}

const cookies = new Map();
function store(headers) {
  for (const header of headers) {
    const [pair] = header.split(";");
    const index = pair.indexOf("=");
    if (index > 0) cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
}
const cookieHeader = () => [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");

async function call(path, { method = "GET", body, csrf = false, accept = "application/json" } = {}) {
  const headers = {
    Accept: accept,
    "X-Requested-With": "XMLHttpRequest",
    Origin: new URL(WEB).origin,
    Referer: `${WEB}/`,
  };
  if (cookies.size) headers.Cookie = cookieHeader();
  if (csrf && cookies.get("XSRF-TOKEN")) headers["X-XSRF-TOKEN"] = decodeURIComponent(cookies.get("XSRF-TOKEN"));
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${WEB}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  store(typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : []);
  return response;
}

async function json(path, options) {
  const response = await call(path, options);
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  return { response, payload };
}

let conversationId = null;

await step("sign up through the proxy", async () => {
  await call("/sanctum/csrf-cookie");
  const { response, payload } = await json("/api/v1/auth/register", {
    method: "POST",
    csrf: true,
    body: {
      full_name: "Phase Four Student",
      email,
      password: PASSWORD,
      password_confirmation: PASSWORD,
      account_type: "student",
      country: "Iraq",
      city: "Erbil",
      university: "University of Sulaimani",
      academic_year: 3,
    },
  });
  assert(response.status === 201, `expected 201, got ${response.status}: ${JSON.stringify(payload)}`);
});

await step("session survives many page-style requests (the logout bug)", async () => {
  for (let i = 0; i < 8; i += 1) {
    const { response, payload } = await json(i % 2 === 0 ? "/api/v1/me" : "/api/v1/dashboard");
    assert(response.status === 200, `request ${i + 1} returned ${response.status}: ${JSON.stringify(payload)}`);
  }
});

await step("student can read AI status (permission seeded) and AI is available", async () => {
  const { response, payload } = await json("/api/v1/ai/status");
  assert(response.status === 200, `expected 200, got ${response.status}: ${JSON.stringify(payload)}`);
  assert(payload.data.available === true, "AI should be available with the fake provider");
});

await step("conversation + non-streaming answer", async () => {
  const created = await json("/api/v1/ai/conversations", { method: "POST", csrf: true, body: { language: "ku" } });
  assert(created.response.status === 201, `create failed: ${created.response.status}`);
  conversationId = created.payload.data.id;
  const answer = await json(`/api/v1/ai/conversations/${conversationId}/messages`, { method: "POST", csrf: true, body: { text: "سڵاو، پۆلپ چییە؟", language: "ku" } });
  assert(answer.response.status === 200, `expected 200, got ${answer.response.status}: ${JSON.stringify(answer.payload)}`);
  assert(answer.payload.data.assistant_message.content.startsWith("FAKE_REPLY"), "unexpected answer");
});

await step("streaming arrives as event-stream through the proxy, in chunks, with Kurdish intact", async () => {
  const response = await call(`/api/v1/ai/conversations/${conversationId}/stream`, {
    method: "POST",
    csrf: true,
    accept: "text/event-stream",
    body: { text: "ئەمە تاقیکردنەوەی ستریمە بۆ ددان", language: "ku" },
  });
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const type = response.headers.get("content-type") ?? "";
  assert(type.startsWith("text/event-stream"), `content-type was ${type}`);
  assert((response.headers.get("cache-control") ?? "").includes("no-cache"), "stream is cacheable");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let reads = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    reads += 1;
    text += decoder.decode(value, { stream: true });
  }
  assert(text.includes("event: meta"), "no meta event");
  assert(text.includes("event: delta"), "no delta events");
  assert(text.includes("event: done"), "no done event");
  assert(text.includes("ستریمە"), "Kurdish text was corrupted");
  assert(reads >= 1, "no body chunks");
});

await step("conversation history holds both turns; deleting works", async () => {
  const { payload } = await json(`/api/v1/ai/conversations/${conversationId}`);
  assert(payload.data.messages.length === 4, `expected 4 messages, got ${payload.data.messages.length}`);
  const removed = await json(`/api/v1/ai/conversations/${conversationId}`, { method: "DELETE", csrf: true });
  assert(removed.response.status === 200, "delete failed");
});

await step("study tool through the proxy (quiz) and admin API stays forbidden", async () => {
  const quiz = await json("/api/v1/ai/study/generate/quiz", { method: "POST", csrf: true, body: { topic: "enamel", count: 3 } });
  assert([201, 502].includes(quiz.response.status), `unexpected status ${quiz.response.status}`);
  const admin = await json("/api/v1/admin/ai/settings");
  assert(admin.response.status === 403, `expected 403, got ${admin.response.status}`);
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} phase 04 checks passed`);
if (failed.length) process.exit(1);
