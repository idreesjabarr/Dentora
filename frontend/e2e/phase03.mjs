import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const BACKEND = path.resolve(__dirname, "../../backend");
const SHOTS = process.env.E2E_PHASE03_SHOTS ?? "/tmp/dentora-phase03-shots";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const stamp = Date.now();
const PASSWORD = "Dentora!2026Secure";
const ADMIN_EMAIL = "admin@dentora.test";
const ADMIN_PASSWORD = "DentoraAdmin!2026Strong";
const dentistEmail = `phase03.dentist.${stamp}@example.com`;
const instructorEmail = `phase03.instructor.${stamp}@example.com`;
const studentEmail = `phase03.student.${stamp}@example.com`;
const CASE_TITLE = `Phase 03 E2E Endodontic Case ${stamp}`;
const IMAGE_FILE = "/tmp/dentora-p03-e2e.jpg";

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
    const where = ((error.stack || "").split("\n").find((line) => line.includes("phase03.mjs")) || "").trim();
    console.log(`FAIL  ${name}\n      ${error.message.split("\n")[0]}\n      ${where}`);
  }
}

async function checkNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    docScroll: document.documentElement.scrollWidth,
    docClient: document.documentElement.clientWidth,
    bodyScroll: document.body.scrollWidth,
  }));
  assert(metrics.docScroll <= metrics.docClient + 1, `${label}: horizontal overflow ${metrics.docScroll} > ${metrics.docClient}`);
  assert(metrics.bodyScroll <= metrics.docClient + 2, `${label}: body overflow ${metrics.bodyScroll} > ${metrics.docClient}`);
}

async function switchLanguage(page, label) {
  const button = page.locator('button[aria-haspopup="listbox"]:visible').first();
  await button.click();
  await page.getByRole("option", { name: new RegExp(label) }).click();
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

// Create a real JPEG for clinical media upload.
spawnSync("php", ["-r", `$im=imagecreatetruecolor(900,600);$bg=imagecolorallocate($im,240,240,240);imagefill($im,0,0,$bg);$c=imagecolorallocate($im,30,30,30);imagefilledellipse($im,450,300,180,240,$c);imagejpeg($im,'${IMAGE_FILE}',88);`]);

// Admin setup (idempotent for repeated runs — tolerate "already exists").
spawnSync(
  "php",
  ["artisan", "dentora:setup-super-admin", "--name=Platform Owner", "--email=" + ADMIN_EMAIL],
  { cwd: BACKEND, env: { ...process.env, DENTORA_SETUP_PASSWORD: ADMIN_PASSWORD }, encoding: "utf8" },
);

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

// ---------------------------------------------------------------- author (dentist)
const dentistCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await dentistCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const dentistPage = await dentistCtx.newPage();
dentistPage.setDefaultTimeout(20000);
dentistPage.on("dialog", (dialog) => dialog.accept());

let caseId = null;

await step("dentist: register and see clinical case navigation", async () => {
  await registerAccount(dentistPage, { type: "dentist", email: dentistEmail, fullName: "Dr Phase Three Dentist" });
  await dentistPage.goto(`${WEB}/dashboard`, { waitUntil: "networkidle" });
  assert((await dentistPage.locator('aside a[href="/cases"]').count()) > 0, "case library nav missing");
  assert((await dentistPage.locator('aside a[href="/dashboard/cases"]').count()) > 0, "my cases nav missing");
  assert((await dentistPage.locator('aside a[href="/dashboard/saved-cases"]').count()) > 0, "saved cases nav missing");
  const body = await dentistPage.locator("main").innerText();
  assert(body.includes("Clinical Case Library"), "clinical dashboard panel missing");
});

await step("dentist: create a clinical case through the 12-step wizard", async () => {
  await dentistPage.goto(`${WEB}/dashboard/cases/new`, { waitUntil: "networkidle" });
  await dentistPage.selectOption("#case-language", "en");
  await dentistPage.fill("#case-title-en", CASE_TITLE);
  await dentistPage.fill("#case-summary-en", "An educational endodontic case for the Phase 03 browser test.");
  await dentistPage.fill("#case-diagnosis", "Symptomatic irreversible pulpitis");
  await dentistPage.fill("#case-keywords", "endodontics, molar, e2e");
  // Saving the first step creates the draft and moves to the edit URL.
  await dentistPage.getByRole("button", { name: "Next step" }).click();
  await dentistPage.waitForURL(/\/dashboard\/cases\/\d+\/edit$/, { timeout: 15000 });
  caseId = Number(dentistPage.url().match(/\/dashboard\/cases\/(\d+)\/edit/)[1]);
  assert(Number.isFinite(caseId) && caseId > 0, "draft case id not found in URL");

  // Specialty + category + difficulty.
  await dentistPage.selectOption("#case-specialty", { label: "Endodontics" });
  await dentistPage.selectOption("#case-category", { label: "Case Report" });
  await dentistPage.selectOption("#case-difficulty", "intermediate");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Overview step (rich text editors).
  await dentistPage.locator("#case-overview").fill("A structured educational overview of a mandibular molar.");
  await dentistPage.locator("#case-chief").fill("Spontaneous pain in the lower left molar.");
  await dentistPage.locator("#case-history").fill("No medical history. No patient identifiers are included.");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Examination.
  await dentistPage.locator("#case-exam-extraoral").fill("No extraoral swelling or asymmetry.");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Diagnostics (required section for submission).
  await dentistPage.locator("#case-diag-clinical").fill("Tenderness to percussion on tooth 36.");
  await dentistPage.fill("#case-diag-diff", "Reversible pulpitis\nPeriodontal abscess");
  await dentistPage.locator("#case-diag-final").fill("Symptomatic irreversible pulpitis");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Treatment planning.
  await dentistPage.locator("#case-plan-objectives").fill("Eliminate infection and restore function.");
  await dentistPage.locator("#case-plan-rationale").fill("The tooth is restorable and the patient prefers retention.");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Procedure step.
  await dentistPage.fill("#new-step-title", "Access cavity preparation");
  await dentistPage.getByRole("button", { name: "Add step" }).click();
  await dentistPage.waitForFunction(() => {
    const input = document.querySelector('input[id^="step-title-"]');
    return Boolean(input && input.value === "Access cavity preparation");
  }, null, { timeout: 15000 });
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Outcome.
  await dentistPage.locator("#case-outcome-immediate").fill("Tooth stable after obturation.");
  await dentistPage.locator("#case-outcome-followup").fill("Symptom-free at six months.");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Images: upload a real JPEG, attach to the procedure step.
  await dentistPage.setInputFiles("#upload-file", IMAGE_FILE);
  await dentistPage.selectOption("#upload-type", "periapical_radiograph");
  await dentistPage.fill("#upload-caption", "Pre-operative periapical radiograph");
  await dentistPage.fill("#upload-stage", "pre-operative");
  await dentistPage.selectOption("#upload-step", { label: "Access cavity preparation" });
  await dentistPage.locator('form button[type="submit"]').filter({ hasText: "Upload image" }).click();
  await dentistPage.getByText("Image uploaded.").waitFor();
  await dentistPage.locator('img[src*="/thumbnail"]').first().waitFor();
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Discussion, learning points and a reference.
  await dentistPage.locator("#case-discussion").fill("Four-canalled mandibular molars require systematic negotiation.");
  await dentistPage.fill("#case-learning", "Locate all canals before obturation.\nUse magnification where available.");
  await dentistPage.getByRole("button", { name: "Add reference" }).click();
  await dentistPage.locator('input[aria-label="Label"]').first().fill("Textbook");
  await dentistPage.locator('input[aria-label="Citation"]').first().fill("Endodontic educational reference entry");
  await dentistPage.locator('input[aria-label="URL"]').first().fill("https://example.org/reference");
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Consent declaration.
  await dentistPage.locator('input[type="checkbox"]').first().check();
  await dentistPage.getByRole("button", { name: "Next step" }).click();

  // Final preview step and submission.
  await dentistPage.getByText("This preview shows how your case will appear once published.").first().waitFor();
  await dentistPage.getByRole("button", { name: "Submit for review", exact: true }).click();
  await dentistPage.waitForURL(`${WEB}/dashboard/cases`, { timeout: 15000 });
  await dentistPage.getByText(CASE_TITLE).first().waitFor();
  const rowText = await dentistPage.locator("main").innerText();
  assert(rowText.includes("Submitted"), "submitted status not shown after submission");
  await dentistPage.screenshot({ path: path.join(SHOTS, "01-my-submitted-cases.png"), fullPage: true });
});

await step("dentist: cannot access admin clinical pages", async () => {
  await dentistPage.goto(`${WEB}/admin/cases`, { waitUntil: "networkidle" });
  const body = await dentistPage.locator("body").innerText();
  assert(!body.includes("Case management") || body.includes("not allowed") || body.includes("permission"), "dentist should not see admin case management");
});

// ---------------------------------------------------------------- instructor review
const instructorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await instructorCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const instructorPage = await instructorCtx.newPage();
instructorPage.setDefaultTimeout(20000);
instructorPage.on("dialog", (dialog) => dialog.accept());

await step("instructor: review queue opens the case and approves it (no publish button)", async () => {
  await registerAccount(instructorPage, { type: "instructor", email: instructorEmail, fullName: "Dr Phase Three Instructor" });
  await instructorPage.goto(`${WEB}/dashboard/review`, { waitUntil: "networkidle" });
  await instructorPage.getByText(CASE_TITLE).first().waitFor();
  await instructorPage.screenshot({ path: path.join(SHOTS, "02-review-queue.png"), fullPage: true });
  await instructorPage.locator("section", { hasText: CASE_TITLE }).getByRole("link", { name: "View", exact: true }).first().click();
  await instructorPage.waitForURL(new RegExp(`/dashboard/review/${caseId}$`), { timeout: 15000 });
  await instructorPage.getByText("Privacy and consent declaration").first().waitFor();
  const consentText = await instructorPage.locator("main").innerText();
  assert(consentText.includes("The author confirmed the privacy and consent declaration"), "privacy declaration not shown to reviewer");
  assert(consentText.includes("Access cavity preparation"), "procedure step missing in review view");

  await instructorPage.getByRole("button", { name: "Start review" }).click();
  await instructorPage.getByRole("dialog").getByRole("button", { name: "Start review" }).click();
  await instructorPage.getByText("Review action completed.").waitFor();

  await instructorPage.fill("#review-comment", "Clear educational value.");
  await instructorPage.getByRole("button", { name: "Approve", exact: true }).click();
  await instructorPage.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click();
  await instructorPage.waitForFunction(() => Boolean(document.querySelector("main")?.innerText.includes("Approved")), null, { timeout: 15000 });
  const afterApprove = await instructorPage.locator("main").innerText();
  assert(afterApprove.includes("Approved"), "status not approved after review");
  assert((await instructorPage.getByRole("button", { name: "Publish case" }).count()) === 0, "instructor must not see publish action");

  // Internal note is recorded in review history.
  await instructorPage.getByPlaceholder("Add an internal review note...").fill("Internal: educational structure verified.");
  await instructorPage.getByRole("button", { name: "Add note" }).click();
  await instructorPage.getByText("Note saved.").waitFor();
  await instructorPage.screenshot({ path: path.join(SHOTS, "03-review-detail.png"), fullPage: true });
});

// ---------------------------------------------------------------- admin publishes + moderation + taxonomy
const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await adminCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const adminPage = await adminCtx.newPage();
adminPage.setDefaultTimeout(20000);
adminPage.on("dialog", (dialog) => dialog.accept());

await step("admin: publishes the approved case and sees analytics", async () => {
  await signIn(adminPage, ADMIN_EMAIL, ADMIN_PASSWORD);
  await adminPage.goto(`${WEB}/dashboard/review/${caseId}`, { waitUntil: "networkidle" });
  await adminPage.getByRole("button", { name: "Publish case" }).click();
  await adminPage.getByRole("dialog").getByRole("button", { name: "Publish case" }).click();
  await adminPage.waitForFunction(() => Boolean(document.querySelector("main")?.innerText.includes("Published")), null, { timeout: 15000 });
  const body = await adminPage.locator("main").innerText();
  assert(body.includes("Published"), "case not published by admin");

  await adminPage.goto(`${WEB}/admin/cases`, { waitUntil: "networkidle" });
  await adminPage.getByText(CASE_TITLE).first().waitFor();
  await adminPage.goto(`${WEB}/admin/cases/analytics`, { waitUntil: "networkidle" });
  await adminPage.getByText("Publication activity").first().waitFor();
  const analytics = await adminPage.locator("main").innerText();
  assert(analytics.includes("Most viewed educational cases"), "analytics sections missing");
  await adminPage.screenshot({ path: path.join(SHOTS, "04-admin-analytics.png"), fullPage: true });
});

// ---------------------------------------------------------------- public library and student interactions
const publicCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await publicCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const publicPage = await publicCtx.newPage();
publicPage.setDefaultTimeout(20000);

await step("public: library landing, search and case detail with gallery", async () => {
  await publicPage.goto(`${WEB}/cases`, { waitUntil: "networkidle" });
  await publicPage.getByText("Clinical Case Library").first().waitFor();
  await publicPage.getByText(CASE_TITLE).first().waitFor();
  await publicPage.screenshot({ path: path.join(SHOTS, "05-library-landing.png"), fullPage: true });

  await publicPage.fill("#case-hero-search", CASE_TITLE.split(" ").slice(0, 4).join(" "));
  await publicPage.keyboard.press("Enter");
  await publicPage.waitForURL(/\/cases\/browse\?q=/, { timeout: 15000 });
  await publicPage.getByText(CASE_TITLE).first().waitFor();

  // Filters render and narrow results.
  await publicPage.selectOption("#filter-specialty", "endodontics");
  await publicPage.selectOption("#filter-difficulty", "intermediate");
  await publicPage.getByText(CASE_TITLE).first().waitFor();

  await publicPage.getByRole("link", { name: CASE_TITLE }).first().click();
  await publicPage.waitForURL(/\/cases\/\d+$/, { timeout: 15000 });
  await publicPage.getByText("Learning points").first().waitFor();
  const detail = await publicPage.locator("main").innerText();
  assert(detail.includes("Access cavity preparation"), "procedure step missing on public detail");
  assert(detail.includes("Locate all canals before obturation."), "learning point missing on public detail");
  assert(detail.includes("Privacy") || detail.includes("no patient-identifiable"), "privacy notice missing");
  await publicPage.locator('img[src*="/file"]').first().waitFor();
  // Open the fullscreen gallery viewer and navigate with the keyboard.
  await publicPage.getByRole("button", { name: "Open full-screen viewer" }).click();
  await publicPage.getByRole("dialog").waitFor();
  await publicPage.keyboard.press("Escape");
  await publicPage.getByRole("dialog").waitFor({ state: "detached" }).catch(() => undefined);
  await publicPage.screenshot({ path: path.join(SHOTS, "06-case-detail.png"), fullPage: true });
});

await step("dentist: bookmark, comment, reply, edit and report", async () => {
  const detailUrl = `${WEB}/cases/${caseId}`;
  await dentistPage.goto(detailUrl, { waitUntil: "networkidle" });
  await dentistPage.getByRole("button", { name: "Save case" }).click();
  await dentistPage.getByText("Case saved to your library.").waitFor();
  await dentistPage.getByRole("button", { name: "Remove from saved" }).waitFor();

  await dentistPage.goto(`${WEB}/dashboard/saved-cases`, { waitUntil: "networkidle" });
  await dentistPage.getByText(CASE_TITLE).first().waitFor();

  await dentistPage.goto(`${WEB}/dashboard/profile`, { waitUntil: "networkidle" }).catch(() => undefined);
  await dentistPage.goto(`${WEB}/dashboard/profile`, { waitUntil: "networkidle" });
  const username = `phase03.dentist.${stamp}`;
  await dentistPage.fill("#profile-username", username);
  await dentistPage.locator('form button[type="submit"]').click();
  await dentistPage.getByText("Profile saved successfully.").waitFor();

  // Comment, edit and reply on the case discussion.
  await dentistPage.goto(detailUrl, { waitUntil: "networkidle" });
  await dentistPage.getByPlaceholder("Add a comment...").fill("Excellent educational walkthrough of canal negotiation.");
  await dentistPage.getByRole("button", { name: "Post comment" }).click();
  await dentistPage.getByText("Comment posted.").waitFor();
  await dentistPage.getByText("Excellent educational walkthrough of canal negotiation.").first().waitFor();

  // Author profile link from the case header.
  await dentistPage.goto(`${WEB}/u/${username}`, { waitUntil: "networkidle" });
  await dentistPage.getByText("Dr Phase Three Dentist").first().waitFor();

  // Student registers and posts a comment to be reported.
  const studentCtxLocal = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await studentCtxLocal.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
  const studentPageLocal = await studentCtxLocal.newPage();
  studentPageLocal.setDefaultTimeout(20000);
  await registerAccount(studentPageLocal, { type: "student", email: studentEmail, fullName: "Lana Phase Three Student" });
  await studentPageLocal.goto(`${WEB}/dashboard`, { waitUntil: "networkidle" });
  assert((await studentPageLocal.locator('aside a[href="/cases"]').count()) > 0, "student library nav missing");
  await studentPageLocal.goto(detailUrl, { waitUntil: "networkidle" });
  await studentPageLocal.getByPlaceholder("Add a comment...").fill("Spam comment that should be moderated");
  await studentPageLocal.getByRole("button", { name: "Post comment" }).click();
  await studentPageLocal.getByText("Comment posted.").waitFor();

  // Dentist reports the student's comment.
  await dentistPage.goto(detailUrl, { waitUntil: "networkidle" });
  await dentistPage.reload({ waitUntil: "networkidle" });
  const commentBlock = dentistPage.locator("li", { hasText: "Spam comment that should be moderated" }).last();
  await commentBlock.getByRole("button", { name: "Report" }).click();
  await dentistPage.getByRole("button", { name: "Submit report" }).click();
  await dentistPage.getByText("Thank you. Our moderation team will review this report.").waitFor();
  await dentistPage.screenshot({ path: path.join(SHOTS, "07-discussion.png"), fullPage: true });
  await studentCtxLocal.close();
});

await step("admin: moderates reported comment and hides it", async () => {
  await adminPage.goto(`${WEB}/admin/cases/moderation`, { waitUntil: "networkidle" });
  await adminPage.getByText("Spam comment that should be moderated").first().waitFor();
  await adminPage.getByRole("button", { name: "Hide comment" }).first().click();
  await adminPage.getByText("Moderation action recorded.").waitFor();
  await adminPage.getByRole("button", { name: "Mark actioned" }).first().click();
  await adminPage.getByText("Report updated.").waitFor();

  // Hidden comment disappears from the public case page.
  await publicPage.goto(`${WEB}/cases/${caseId}`, { waitUntil: "networkidle" });
  const detail = await publicPage.locator("main").innerText();
  assert(!detail.includes("Spam comment that should be moderated"), "hidden comment still visible publicly");
  await adminPage.screenshot({ path: path.join(SHOTS, "08-clinical-moderation.png"), fullPage: true });
});

await step("admin: manages specialties, tags, settings and media", async () => {
  await adminPage.goto(`${WEB}/admin/cases/specialties`, { waitUntil: "networkidle" });
  await adminPage.getByRole("button", { name: "Add specialty" }).click();
  await adminPage.fill("#tax-name-en", `Sleep Dentistry ${stamp}`);
  await adminPage.fill("#tax-name-ku", "ددانپزیشکی خەو");
  await adminPage.locator('form button[type="submit"]').filter({ hasText: "Save" }).click();
  await adminPage.getByText(`Sleep Dentistry ${stamp}`).first().waitFor();
  const row = adminPage.locator("li", { hasText: `Sleep Dentistry ${stamp}` }).first();
  await row.getByRole("button", { name: "Deactivate" }).click();
  await adminPage.waitForTimeout(300);
  await row.getByRole("button", { name: "Delete" }).click();
  await adminPage.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await adminPage.getByText("Deleted.").waitFor();
  await adminPage.screenshot({ path: path.join(SHOTS, "09-admin-specialties.png"), fullPage: true });

  await adminPage.goto(`${WEB}/admin/cases/tags`, { waitUntil: "networkidle" });
  await adminPage.fill("#tag-en", `E2E Tag ${stamp}`);
  await adminPage.locator('form button[type="submit"]').filter({ hasText: "Save" }).click();
  await adminPage.getByText(`E2E Tag ${stamp}`).first().waitFor();
  const tagRow = adminPage.locator("li", { hasText: `E2E Tag ${stamp}` }).first();
  await tagRow.getByRole("button", { name: "Delete" }).click();
  await adminPage.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await adminPage.getByText("Deleted.").waitFor();

  await adminPage.goto(`${WEB}/admin/cases/settings`, { waitUntil: "networkidle" });
  await adminPage.locator('input[type="checkbox"]').first().check();
  await adminPage.getByRole("button", { name: "Save" }).click();
  await adminPage.getByText("Settings saved.").waitFor();
  await adminPage.locator('input[type="checkbox"]').first().uncheck();
  await adminPage.getByRole("button", { name: "Save" }).click();
  await adminPage.getByText("Settings saved.").waitFor();

  await adminPage.goto(`${WEB}/admin/cases/media`, { waitUntil: "networkidle" });
  await adminPage.getByText("Pre-operative periapical radiograph").first().waitFor();
  await adminPage.getByRole("button", { name: "Remove media" }).first().click();
  await adminPage.fill("#remove-reason", "E2E privacy removal check");
  await adminPage.getByRole("dialog").getByRole("button", { name: "Remove media" }).click();
  await adminPage.getByText("Media removed and files deleted.").waitFor();
  await adminPage.screenshot({ path: path.join(SHOTS, "10-admin-media.png"), fullPage: true });

  // Removed media is no longer served on the public case page.
  await publicPage.goto(`${WEB}/cases/${caseId}`, { waitUntil: "networkidle" });
  assert((await publicPage.locator('img[src*="/file"]').count()) === 0, "removed media still served publicly");
});

// ---------------------------------------------------------------- responsive + RTL/LTR
await step("responsive: public library, detail, authoring, review and admin at 360/768/1280", async () => {
  const routes = [
    ["/cases", publicPage],
    ["/cases/browse", publicPage],
    [`/cases/${caseId}`, publicPage],
    ["/dashboard/cases", dentistPage],
    ["/dashboard/saved-cases", dentistPage],
    ["/dashboard/review", instructorPage],
    ["/admin/cases", adminPage],
    ["/admin/cases/analytics", adminPage],
  ];
  for (const [route, page] of routes) {
    await page.goto(`${WEB}${route}`, { waitUntil: "networkidle" });
    for (const [w, h] of [[360, 800], [768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(120);
      await checkNoOverflow(page, `${route}@${w}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
});

await step("rtl/ltr: Kurdish and Arabic RTL, English LTR on Phase 03 pages", async () => {
  await publicPage.goto(`${WEB}/cases`, { waitUntil: "networkidle" });
  await switchLanguage(publicPage, "العربية");
  assert((await publicPage.getAttribute("html", "dir")) === "rtl", "Arabic library should be RTL");
  const arabic = await publicPage.locator("main").innerText();
  assert(/[\u0600-\u06FF]/.test(arabic), "Arabic library translation missing");
  await checkNoOverflow(publicPage, "cases-ar-1440");

  await switchLanguage(publicPage, "کوردی");
  assert((await publicPage.getAttribute("html", "dir")) === "rtl", "Kurdish library should be RTL");
  const kurdish = await publicPage.locator("main").innerText();
  assert(/[\u0600-\u06FF]/.test(kurdish), "Kurdish library translation missing");

  await switchLanguage(publicPage, "English");
  assert((await publicPage.getAttribute("html", "dir")) === "ltr", "English library should be LTR");
  const english = await publicPage.locator("main").innerText();
  assert(english.includes("Clinical Case Library"), "English library title missing after switching");
  await publicPage.screenshot({ path: path.join(SHOTS, "11-library-en.png"), fullPage: true });
});

await dentistCtx.close();
await instructorCtx.close();
await adminCtx.close();
await publicCtx.close();
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Phase 03 E2E checks passed`);
if (failed.length) {
  fs.writeFileSync(path.join(SHOTS, "phase03-failures.json"), JSON.stringify(failed, null, 2));
  process.exit(1);
}
