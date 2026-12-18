import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const BACKEND = path.resolve(__dirname, "../../backend");
const LOG = process.env.E2E_API_LOG ?? path.join(BACKEND, "storage/logs/laravel.log");
const SHOTS = process.env.E2E_SHOTS ?? "/tmp/dentora-shots";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const stamp = Date.now();
const studentEmail = `e2e.student.${stamp}@example.com`;
const dentistEmail = `e2e.dentist.${stamp}@example.com`;
const adminEmail = "admin@dentora.test";
const PASSWORD = "Dentora!2026Secure";
const NEW_PASSWORD = "Dentora!2026Updated";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function waitForLog(pattern, from = 0) {
  const started = Date.now();
  while (Date.now() - started < 12000) {
    const content = fs.readFileSync(LOG, "utf8").slice(from);
    const match = content.match(pattern);
    if (match) return match[0].replaceAll("&amp;", "&").replaceAll("=\r\n", "").replaceAll("=\n", "");
    await sleep(200);
  }
  throw new Error(`Log pattern not found: ${pattern}`);
}

const logSize = () => fs.statSync(LOG).size;

async function checkNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    docScroll: document.documentElement.scrollWidth,
    docClient: document.documentElement.clientWidth,
    bodyScroll: document.body.scrollWidth,
  }));
  assert(
    metrics.docScroll <= metrics.docClient + 1,
    `${label}: horizontal overflow ${metrics.docScroll} > ${metrics.docClient}`,
  );
  assert(metrics.bodyScroll <= metrics.docClient + 2, `${label}: body overflow ${metrics.bodyScroll} > ${metrics.docClient}`);
}

async function switchLanguage(page, label) {
  const button = page.locator('button[aria-haspopup="listbox"]:visible').first();
  await button.click();
  await page.getByRole("option", { name: new RegExp(label) }).click();
}

async function signOut(page) {
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(`${WEB}/`, { timeout: 10000 });
}

async function signIn(page, email, password) {
  await page.goto(`${WEB}/sign-in`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(`${WEB}/dashboard`, { timeout: 15000 });
}

async function registerAccount(page, { type, email, fullName }) {
  await page.goto(`${WEB}/sign-up?type=${type}`, { waitUntil: "networkidle" });
  await page.fill("#full_name", fullName);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.fill("#password_confirmation", PASSWORD);
  await page.fill("#country", "Iraq");
  await page.fill("#city", "Sulaymaniyah");
  if (type === "student") {
    await page.fill("#university", "University of Sulaimani");
    await page.selectOption("#academic_year", "3");
  } else {
    await page.fill("#specialisation", "Endodontics");
    await page.fill("#university", "Hawler Medical University");
    await page.fill("#qualifications", "BDS, MSc Endodontics");
  }
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(`${WEB}/dashboard`, { timeout: 15000 });
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(15000);

// ---------------------------------------------------------------------------
await step("landing: Kurdish default, RTL, hero and sections render", async () => {
  await page.goto(`${WEB}/`, { waitUntil: "networkidle" });
  const lang = await page.getAttribute("html", "lang");
  const dir = await page.getAttribute("html", "dir");
  assert(lang === "ku", `expected lang=ku, got ${lang}`);
  assert(dir === "rtl", `expected dir=rtl, got ${dir}`);
  const h1 = await page.locator("h1").innerText();
  assert(h1.includes("ستاندەردێکی نوێ"), `unexpected hero: ${h1.slice(0, 60)}`);
  await page.screenshot({ path: path.join(SHOTS, "01-landing-ku-desktop.png"), fullPage: false });
});

await step("language switcher: ku -> ar -> en updates dir and persists", async () => {
  await switchLanguage(page, "العربية");
  assert((await page.getAttribute("html", "dir")) === "rtl", "ar should be rtl");
  assert((await page.getAttribute("html", "lang")) === "ar", "ar lang missing");
  await switchLanguage(page, "English");
  assert((await page.getAttribute("html", "dir")) === "ltr", "en should be ltr");
  assert((await page.getAttribute("html", "lang")) === "en", "en lang missing");
  const h1 = await page.locator("h1").innerText();
  assert(h1.includes("A new standard for"), `unexpected English hero: ${h1}`);
  await page.reload({ waitUntil: "networkidle" });
  assert((await page.getAttribute("html", "lang")) === "en", "language preference did not persist across reload");
  const cookie = (await context.cookies()).find((c) => c.name === "dentora_locale");
  assert(cookie?.value === "en", "dentora_locale cookie missing");
  await page.screenshot({ path: path.join(SHOTS, "02-landing-en-desktop.png"), fullPage: true });
});

await step("landing: sections, links and footer present", async () => {
  for (const id of ["platform", "students", "dentists", "capabilities"]) {
    assert((await page.locator(`#${id}`).count()) > 0, `section #${id} missing`);
  }
  const footer = await page.locator("footer").innerText();
  assert(footer.includes("DENTORA"), "footer brand missing");
  const links = await page.locator('a[href^="#"]').count();
  assert(links >= 4, "anchor navigation links missing");
});

await step("landing: responsive 360 / 768 / 1280 with no horizontal overflow", async () => {
  for (const [w, h] of [
    [360, 800],
    [768, 1024],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    await checkNoOverflow(page, `landing@${w}`);
    if (w === 360) {
      await page.screenshot({ path: path.join(SHOTS, "03-landing-mobile.png"), fullPage: false });
      await page.getByRole("button", { name: "Open menu" }).click();
      assert(await page.locator("#mobile-menu").isVisible(), "mobile menu did not open");
      await page.getByRole("button", { name: "Close menu" }).click();
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
});

await step("sign-up: client validation blocks empty form", async () => {
  await page.goto(`${WEB}/sign-up?type=student`, { waitUntil: "networkidle" });
  await page.locator('button[type="submit"]').click();
  const text = await page.locator("form").innerText();
  assert(text.includes("Please enter your full name."), "name validation message missing");
  assert(page.url().includes("/sign-up"), "should stay on sign-up page");
  await page.screenshot({ path: path.join(SHOTS, "04-signup.png") });
});

await step("sign-up: student account created, redirected to dashboard", async () => {
  await page.goto(`${WEB}/sign-up?type=student`, { waitUntil: "networkidle" });
  await registerAccount(page, { type: "student", email: studentEmail, fullName: "Lana Hassan" });
  const heading = await page.locator("h2").first().innerText();
  assert(heading.includes("Welcome back"), `unexpected dashboard heading: ${heading}`);
  const body = await page.locator("main").innerText();
  assert(body.includes("Verify your email address"), "email verification banner missing");
  assert(body.includes("Lana") || body.includes("Hassan"), "user name not shown");
  await page.screenshot({ path: path.join(SHOTS, "05-dashboard-desktop.png"), fullPage: true });
});

await step("email verification: link from mail log verifies account", async () => {
  const link = await waitForLog(/http:\/\/localhost:3000\/verify-email\?[^\s"'<>]+/);
  const verifyPage = await context.newPage();
  await verifyPage.goto(link, { waitUntil: "networkidle" });
  await verifyPage.getByText("Email verified", { exact: false }).first().waitFor();
  await verifyPage.close();
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const body = await page.locator("main").innerText();
  assert(!body.includes("Verify your email address"), "verification banner still shown after verification");
});

await step("profile: edit, save, reload persistence", async () => {
  await page.locator('aside a[href="/dashboard/profile"]').first().click();
  await page.waitForURL(`${WEB}/dashboard/profile`);
  await page.fill("#profile-city", "Halabja");
  await page.locator('form button[type="submit"]').click();
  await page.getByText("Profile saved successfully.").waitFor();
  await page.reload({ waitUntil: "networkidle" });
  assert((await page.inputValue("#profile-city")) === "Halabja", "profile update did not persist");
});

await step("profile: avatar upload via file input", async () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAF0lEQVR42mNk+M9QzwAEjDAGNzYwAAwGAAH7pQpZAAAAAElFTkSuQmCC",
    "base64",
  );
  await page.locator('input[type="file"]').setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: png });
  await page.locator('img[alt="Profile photo"]').waitFor({ timeout: 10000 });
  assert(await page.locator('img[alt="Profile photo"]').isVisible(), "avatar preview not visible");
});

await step("protected route: signed-out /dashboard redirects to /sign-in", async () => {
  await signOut(page);
  await page.goto(`${WEB}/dashboard`, { waitUntil: "networkidle" });
  await page.waitForURL(`${WEB}/sign-in`, { timeout: 10000 });
});

await step("sign-in: validation and wrong credentials", async () => {
  await page.locator('button[type="submit"]').click();
  await page.getByText("Email address is required.").waitFor();
  await page.fill("#email", studentEmail);
  await page.fill("#password", "WrongPassword!2026");
  await page.locator('button[type="submit"]').click();
  await page.locator('[role="alert"]').first().waitFor({ timeout: 10000 });
  const alertText = await page.locator('[role="alert"]').first().innerText();
  assert(alertText.length > 0, "no error alert shown");
  await page.screenshot({ path: path.join(SHOTS, "06-signin.png") });
});

await step("password reset: forgot -> link from log -> reset -> sign in", async () => {
  await page.goto(`${WEB}/forgot-password`, { waitUntil: "networkidle" });
  const before = logSize();
  await page.fill("#email", studentEmail);
  await page.locator('button[type="submit"]').click();
  await page.getByText("Check your inbox").waitFor();
  const link = await waitForLog(/http:\/\/localhost:3000\/reset-password\?[^\s"'<>]+/, before);
  await page.goto(link, { waitUntil: "networkidle" });
  await page.fill("#password", NEW_PASSWORD);
  await page.fill("#password_confirmation", NEW_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.getByText("Password updated").waitFor();
  await page.getByRole("link", { name: "Sign in with new password" }).click();
  await page.waitForURL(`${WEB}/sign-in`);
  await page.fill("#email", studentEmail);
  await page.fill("#password", NEW_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(`${WEB}/dashboard`, { timeout: 15000 });
});

await step("dashboard: responsive + mobile navigation", async () => {
  for (const [w, h] of [
    [360, 800],
    [768, 1024],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    await checkNoOverflow(page, `dashboard@${w}`);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.locator('a[href="/dashboard/notifications"]:visible').first().click();
  await page.waitForURL(`${WEB}/dashboard/notifications`);
  assert(page.url().endsWith("/notifications"), "mobile navigation failed");
  await page.getByText("No notifications yet").first().waitFor();
  const body = await page.locator("main").innerText();
  assert(body.includes("Notifications"), "notifications page heading missing");
  await page.setViewportSize({ width: 1440, height: 900 });
});

await step("role guard: student cannot open /admin", async () => {
  await page.goto(`${WEB}/admin`, { waitUntil: "networkidle" });
  await page.getByText("Administrator access required").waitFor();
  assert(page.url().includes("/admin"), "student was redirected away from admin view");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await page.waitForURL(`${WEB}/dashboard`);
});

await step("super admin setup command provisions first Super Admin securely", async () => {
  const result = spawnSync(
    "php",
    ["artisan", "dentora:setup-super-admin", "--name=Platform Owner", "--email=" + adminEmail],
    { cwd: BACKEND, env: { ...process.env, DENTORA_SETUP_PASSWORD: "DentoraAdmin!2026Strong" }, encoding: "utf8" },
  );
  assert(result.status === 0, `setup command failed: ${result.stderr || result.stdout}`);
  const second = spawnSync(
    "php",
    ["artisan", "dentora:setup-super-admin", "--name=Second Owner", "--email=admin2@dentora.test"],
    { cwd: BACKEND, env: { ...process.env, DENTORA_SETUP_PASSWORD: "DentoraAdmin!2026Strong" }, encoding: "utf8" },
  );
  assert(second.status !== 0, "second super admin setup should be refused");
});

await step("admin: login, overview, users, roles and audit pages", async () => {
  await signOut(page);
  await signIn(page, adminEmail, "DentoraAdmin!2026Strong");
  await page.goto(`${WEB}/admin`, { waitUntil: "networkidle" });
  await page.getByText("Admin overview").first().waitFor();
  await page.getByText("Total users").first().waitFor();
  const overview = await page.locator("main").innerText();
  assert(overview.toLowerCase().includes("total users"), "overview stats missing");
  await page.locator('aside a[href="/admin/users"]').first().click();
  await page.waitForURL(`${WEB}/admin/users`);
  await page.getByPlaceholder("Search by name or email").fill(studentEmail);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByText(studentEmail).first().waitFor();
  await page.screenshot({ path: path.join(SHOTS, "07-admin-users.png"), fullPage: true });
  await page.goto(`${WEB}/admin/roles`, { waitUntil: "networkidle" });
  await page.getByText("Roles & permissions").first().waitFor();
  const rolesText = await page.locator("main").innerText();
  for (const role of ["Super Admin", "Admin", "Moderator", "Instructor", "Student", "Dentist"]) {
    assert(rolesText.includes(role), `role ${role} missing from roles page`);
  }
  await page.goto(`${WEB}/admin/audit-logs`, { waitUntil: "networkidle" });
  await page.getByText("Audit log").first().waitFor();
  const auditText = await page.locator("main").innerText();
  assert(auditText.includes("auth."), "audit entries missing");
});

await step("admin: responsive 360 / 768 / 1280 without overflow", async () => {
  for (const [w, h] of [
    [360, 800],
    [768, 1024],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    await checkNoOverflow(page, `audit@${w}`);
    await page.goto(`${WEB}/admin/users`, { waitUntil: "networkidle" });
    await checkNoOverflow(page, `admin-users@${w}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
});

await step("dentist flow: registration, verification request and admin approval", async () => {
  await signOut(page);
  const dentistContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await dentistContext.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
  const dentistPage = await dentistContext.newPage();
  await registerAccount(dentistPage, { type: "dentist", email: dentistEmail, fullName: "Dr Karwan Ali" });
  await dentistPage.getByRole("button", { name: "Request verification" }).first().click();
  await dentistPage.getByText("Pending review").first().waitFor();
  await dentistContext.close();

  await signIn(page, adminEmail, "DentoraAdmin!2026Strong");
  await page.goto(`${WEB}/admin/users`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("Search by name or email").fill(dentistEmail);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByText(dentistEmail).first().waitFor();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await page.getByText("Verification status updated.").waitFor();
  const usersText = await page.locator("main").innerText();
  assert(usersText.includes("Verified"), "approved dentist not shown as verified");
});

await step("admin: responsive dashboard after dentist approval", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/admin`, { waitUntil: "networkidle" });
  await checkNoOverflow(page, "admin-overview@390");
  await page.getByRole("button", { name: "Open navigation" }).click();
  assert(await page.locator('a[href="/admin/users"]:visible').count() > 0, "admin nav missing in mobile drawer");
  await page.screenshot({ path: path.join(SHOTS, "08-admin-mobile-drawer.png") });
});

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} E2E checks passed`);
if (failed.length) {
  fs.writeFileSync(path.join(SHOTS, "e2e-failures.json"), JSON.stringify(failed, null, 2));
  process.exit(1);
}
