// Same-origin proxy + Sanctum cookie/CSRF integration tests.
// Runs against a running frontend (Next.js) with DENTORA_API_ORIGIN pointing to
// the Laravel API. All browser-facing requests go through the frontend origin,
// exactly like the deployed Netlify + Render architecture.

const WEB = process.env.PROXY_BASE_URL ?? "http://localhost:3000";
const PASSWORD = "Dentora!2026Secure";

const results = [];
const stamp = Date.now();
const email = `proxy.test.${stamp}@example.com`;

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

// Minimal browser-like cookie jar (host-only cookies for the frontend origin).
function makeJar() {
  const cookies = new Map();
  return {
    store(setCookieHeaders) {
      for (const header of setCookieHeaders) {
        const [pair] = header.split(";");
        const index = pair.indexOf("=");
        if (index > 0) {
          cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
        }
      }
    },
    header() {
      return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    },
    get(name) {
      return cookies.get(name) ?? null;
    },
    hasDomain() {
      return [...cookies.keys()].some((k) => k.startsWith("__"));
    },
  };
}

function readCookieValue(jar, name) {
  const raw = jar.get(name);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function request(jar, path, { method = "GET", body, headers = {}, csrf = false } = {}) {
  const finalHeaders = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
    // Browsers send these; Sanctum uses them to decide stateful SPA requests.
    Origin: new URL(WEB).origin,
    Referer: `${WEB}/`,
    ...headers,
  };

  if (jar.header()) finalHeaders.Cookie = jar.header();
  if (csrf) {
    const xsrf = readCookieValue(jar, "XSRF-TOKEN");
    if (xsrf) finalHeaders["X-XSRF-TOKEN"] = xsrf;
  }
  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders["Content-Type"] = "application/json";
  }

  const response = await fetch(`${WEB}${path}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    redirect: "manual",
  });

  const setCookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  jar.store(setCookies);

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  return { response, payload, setCookies };
}

const jar = makeJar();

await step("health: frontend /healthz is available", async () => {
  const { response, payload } = await request(jar, "/healthz");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  assert(payload?.status === "ok" && payload?.service === "dentora-web", "unexpected healthz payload");
});

await step("health: /healthz/proxy reports API and database reachable", async () => {
  const { response, payload } = await request(jar, "/healthz/proxy");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  assert(payload?.status === "ok" && payload?.api === "ok", `unexpected proxy health payload: ${JSON.stringify(payload)}`);
});

await step("health: proxied API health exposes no environment details", async () => {
  const { response, payload } = await request(jar, "/api/v1/health");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  assert(payload?.data?.status === "ok" && payload?.data?.database === "ok", "health status wrong");
  assert(!("environment" in (payload?.data ?? {})), "environment leaked in health payload");
  assert((response.headers.get("cache-control") ?? "").includes("no-store"), "health not marked no-store");
  assert(!JSON.stringify(payload).includes("DB_"), "health payload leaks env names");
});

await step("proxy: CSRF cookie sets two independent cookies without Domain", async () => {
  const { response, setCookies } = await request(jar, "/sanctum/csrf-cookie");
  assert(response.status === 204, `expected 204, got ${response.status}`);
  assert(setCookies.length >= 2, `expected >=2 Set-Cookie headers, got ${setCookies.length}`);
  assert(setCookies.every((c) => !/;\s*domain=/i.test(c)), "Domain attribute was not stripped from Set-Cookie");
  assert(jar.get("XSRF-TOKEN"), "XSRF-TOKEN cookie missing");
  assert(jar.get("dentora-session"), "session cookie missing");
});

await step("CSRF: state-changing request without token is rejected with 419 envelope", async () => {
  const { response, payload } = await request(jar, "/api/v1/auth/register", {
    method: "POST",
    body: {
      full_name: "No Token",
      email: `no-csrf.${stamp}@example.com`,
      password: PASSWORD,
      password_confirmation: PASSWORD,
      account_type: "student",
      country: "Iraq",
      city: "Erbil",
      university: "University of Sulaimani",
      academic_year: 2,
    },
  });
  assert(response.status === 419, `expected 419, got ${response.status}`);
  assert(payload?.success === false && payload?.error?.code === "CSRF_TOKEN_MISMATCH", "unexpected 419 envelope");
});

await step("auth: registration works through the proxy with CSRF + session cookie", async () => {
  const { response, payload } = await request(jar, "/api/v1/auth/register", {
    method: "POST",
    csrf: true,
    body: {
      full_name: "Proxy Tester",
      email,
      password: PASSWORD,
      password_confirmation: PASSWORD,
      account_type: "student",
      country: "Iraq",
      city: "Sulaymaniyah",
      university: "University of Sulaimani",
      academic_year: 3,
    },
  });
  assert(response.status === 201, `expected 201, got ${response.status}: ${JSON.stringify(payload)}`);
  assert(payload?.data?.email === email, "registered email mismatch");
  assert(jar.get("dentora-session"), "session cookie not set after registration");
});

await step("auth: authenticated /me works and session persists across requests (refresh)", async () => {
  for (let i = 0; i < 2; i += 1) {
    const { response, payload } = await request(jar, "/api/v1/me");
    assert(response.status === 200, `expected 200, got ${response.status}`);
    assert(payload?.data?.email === email, "session user mismatch after refresh");
    assert((response.headers.get("cache-control") ?? "").includes("no-store"), "auth response is cacheable");
  }
});

await step("proxy: PATCH with JSON body and query string is forwarded", async () => {
  const { response, payload } = await request(jar, "/api/v1/preferences/language?source=proxy-test", {
    method: "PATCH",
    csrf: true,
    body: { locale: "en" },
  });
  assert(response.status === 200, `expected 200, got ${response.status}: ${JSON.stringify(payload)}`);
  assert(payload?.data?.locale === "en", "language preference was not updated");
});

await step("authz: student receives 403 on admin API, anonymous receives 401", async () => {
  const authed = await request(jar, "/api/v1/admin/overview");
  assert(authed.response.status === 403, `expected 403, got ${authed.response.status}`);
  assert(authed.payload?.error?.code === "FORBIDDEN", "403 envelope mismatch");

  const anonymousJar = makeJar();
  const anonymous = await request(anonymousJar, "/api/v1/admin/overview");
  assert(anonymous.response.status === 401, `expected 401, got ${anonymous.response.status}`);
  assert(anonymous.payload?.error?.code === "UNAUTHENTICATED", "401 envelope mismatch");
});

await step("proxy: unknown API route returns Laravel 404 envelope, wrong path shape rejected", async () => {
  const notFound = await request(jar, "/api/v1/does-not-exist");
  assert(notFound.response.status === 404, `expected 404, got ${notFound.response.status}`);
  assert(notFound.payload?.error?.code === "NOT_FOUND", "404 envelope mismatch");

  const traversal = await request(jar, "/api/..%2f..%2fadmin");
  assert([400, 404].includes(traversal.response.status), `encoded traversal returned ${traversal.response.status}`);
});

await step("auth: logout invalidates the session", async () => {
  const { response } = await request(jar, "/api/v1/auth/logout", { method: "POST", csrf: true });
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const after = await request(jar, "/api/v1/me");
  assert(after.response.status === 401, `expected 401 after logout, got ${after.response.status}`);
});

await step("auth: login works through the proxy and sessions are re-established", async () => {
  const fresh = makeJar();
  await request(fresh, "/sanctum/csrf-cookie");
  const login = await request(fresh, "/api/v1/auth/login", {
    method: "POST",
    csrf: true,
    body: { email, password: PASSWORD, remember: false },
  });
  assert(login.response.status === 200, `expected 200, got ${login.response.status}: ${JSON.stringify(login.payload)}`);
  const me = await request(fresh, "/api/v1/me");
  assert(me.response.status === 200 && me.payload?.data?.email === email, "login session not established");
});

await step("auth: wrong credentials return 422 validation envelope through proxy", async () => {
  const fresh = makeJar();
  await request(fresh, "/sanctum/csrf-cookie");
  const login = await request(fresh, "/api/v1/auth/login", {
    method: "POST",
    csrf: true,
    body: { email, password: "WrongPassword!2026", remember: false },
  });
  assert(login.response.status === 422, `expected 422, got ${login.response.status}`);
  assert(login.payload?.success === false, "expected error envelope");
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} proxy checks passed`);
if (failed.length) process.exit(1);
