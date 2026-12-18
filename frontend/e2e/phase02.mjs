import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const BACKEND = path.resolve(__dirname, "../../backend");
const SHOTS = process.env.E2E_PHASE02_SHOTS ?? "/tmp/dentora-phase02-shots";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const stamp = Date.now();
const PASSWORD = "Dentora!2026Secure";
const ADMIN_EMAIL = "admin@dentora.test";
const ADMIN_PASSWORD = "DentoraAdmin!2026Strong";
const instructorEmail = `phase02.instructor.${stamp}@example.com`;
const studentEmail = `phase02.student.${stamp}@example.com`;
const reporterEmail = `phase02.reporter.${stamp}@example.com`;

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

// Admin setup command (first Super Admin, manual process preserved).
const setup = spawnSync(
  "php",
  ["artisan", "dentora:setup-super-admin", "--name=Platform Owner", "--email=" + ADMIN_EMAIL],
  { cwd: BACKEND, env: { ...process.env, DENTORA_SETUP_PASSWORD: ADMIN_PASSWORD }, encoding: "utf8" },
);
if (setup.status !== 0) {
  console.error("Admin setup failed:", setup.stderr || setup.stdout);
  process.exit(1);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

// ---------------------------------------------------------------- instructor
const instructorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await instructorCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const instructorPage = await instructorCtx.newPage();
instructorPage.setDefaultTimeout(15000);
instructorPage.on("dialog", (dialog) => dialog.accept());

await step("instructor: register, role-aware dashboard nav and teaching panels", async () => {
  await registerAccount(instructorPage, { type: "instructor", email: instructorEmail, fullName: "Dr Hiwa Instructor" });
  await instructorPage.getByText("Teaching statistics").first().waitFor();
  assert((await instructorPage.locator('aside a[href="/academy/manage"]').count()) > 0, "instructor management nav missing");
  assert((await instructorPage.locator('aside a[href="/quizzes/manage"]').count()) > 0, "quiz management nav missing");
  assert((await instructorPage.locator('aside a[href="/admin"]').count()) === 0, "instructor should not see admin nav");
  await instructorPage.screenshot({ path: path.join(SHOTS, "01-instructor-dashboard.png"), fullPage: true });
});

await step("instructor: create course, section, text lesson and publish", async () => {
  await instructorPage.goto(`${WEB}/academy/manage`, { waitUntil: "networkidle" });
  await instructorPage.fill("#course-title", "Phase 02 E2E Course");
  await instructorPage.fill("#course-summary", "An end-to-end academy course");
  await instructorPage.getByRole("button", { name: "Create course" }).click();
  await instructorPage.waitForURL(/\/academy\/manage\/\d+$/, { timeout: 15000 });
  await instructorPage.getByText("Course editor").first().waitFor();
  await instructorPage.fill("#new-section-title", "Module 1");
  await instructorPage.getByRole("button", { name: "Add section" }).click();
  await instructorPage.getByText("Section added.").waitFor();
  await instructorPage.getByRole("button", { name: /Add lesson/ }).click();
  await instructorPage.locator('input[id^="lesson-title-"]').fill("Lesson 1");
  await instructorPage.locator('textarea[id^="lesson-body-"]').fill("Lesson body for the end to end test.");
  await instructorPage.locator('form button[type="submit"]').filter({ hasText: "Add lesson" }).click();
  await instructorPage.getByText("Lesson 1").first().waitFor();
  await instructorPage.getByRole("button", { name: "Publish", exact: true }).click();
  await instructorPage.getByText("Course published.").waitFor();
  await instructorPage.screenshot({ path: path.join(SHOTS, "02-course-editor.png"), fullPage: true });
});

await step("instructor: create quiz, add question and publish", async () => {
  await instructorPage.goto(`${WEB}/quizzes/manage`, { waitUntil: "networkidle" });
  await instructorPage.fill("#quiz-title", "Phase 02 E2E Quiz");
  await instructorPage.getByRole("button", { name: "Create quiz" }).click();
  await instructorPage.waitForURL(/\/quizzes\/manage\/\d+$/, { timeout: 15000 });
  await instructorPage.locator('textarea[id^="q-text-"]').fill("Which tissue is the hardest in the human body?");
  const options = instructorPage.getByPlaceholder("Option text");
  await options.nth(0).fill("Enamel");
  await options.nth(1).fill("Dentin");
  await instructorPage.getByRole("button", { name: "Add question" }).click();
  await instructorPage.getByText("Question added.").waitFor();
  await instructorPage.getByRole("button", { name: "Publish", exact: true }).click();
  await instructorPage.getByText("Quiz published.").waitFor();
  await instructorPage.screenshot({ path: path.join(SHOTS, "03-quiz-editor.png"), fullPage: true });
});

// ------------------------------------------------------------------- student
const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await studentCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const studentPage = await studentCtx.newPage();
studentPage.setDefaultTimeout(15000);
studentPage.on("dialog", (dialog) => dialog.accept());

await step("student: register, dashboard panels and learning navigation", async () => {
  await registerAccount(studentPage, { type: "student", email: studentEmail, fullName: "Lana Student" });
  await studentPage.getByText("Enrolled courses").first().waitFor();
  assert((await studentPage.locator('aside a[href="/academy"]').count()) > 0, "academy nav missing");
  assert((await studentPage.locator('aside a[href="/academy/my"]').count()) > 0, "my courses nav missing");
  assert((await studentPage.locator('aside a[href="/quizzes"]').count()) > 0, "quizzes nav missing");
  assert((await studentPage.locator('aside a[href="/community"]').count()) > 0, "community nav missing");
  assert((await studentPage.locator('aside a[href="/dashboard/notifications"]').count()) > 0, "notifications nav missing");
  assert((await studentPage.locator('aside a[href="/academy/manage"]').count()) === 0, "student should not see course management");
  assert((await studentPage.locator('aside a[href="/admin"]').count()) === 0, "student should not see admin nav");
});

await step("student: browse catalog, enroll and complete a lesson", async () => {
  await studentPage.goto(`${WEB}/academy/courses`, { waitUntil: "networkidle" });
  await studentPage.getByText("Phase 02 E2E Course").first().click();
  await studentPage.waitForURL(/\/academy\/courses\//, { timeout: 15000 });
  await studentPage.getByRole("button", { name: "Enroll in course" }).click();
  await studentPage.getByText("You are enrolled").first().waitFor();
  await studentPage.getByRole("link", { name: "Continue learning" }).click();
  await studentPage.waitForURL(/\/academy\/learn\//, { timeout: 15000 });
  await studentPage.getByText("Lesson 1").first().waitFor();
  await studentPage.getByRole("button", { name: "Mark as complete" }).click();
  await studentPage.getByText("Lesson marked as complete.").waitFor();
  const learnText = await studentPage.locator("main").innerText();
  assert(learnText.includes("100%"), "course progress did not reach 100%");
  await studentPage.screenshot({ path: path.join(SHOTS, "04-learn-course.png"), fullPage: true });
});

await step("student: take quiz, answer and see backend-graded result", async () => {
  await studentPage.goto(`${WEB}/quizzes`, { waitUntil: "networkidle" });
  await studentPage.getByText("Phase 02 E2E Quiz").first().click();
  await studentPage.waitForURL(/\/quizzes\//, { timeout: 15000 });
  await studentPage.getByRole("button", { name: "Start attempt" }).click();
  await studentPage.waitForURL(/\/quizzes\/attempts\/\d+/, { timeout: 15000 });
  await studentPage.getByText("Which tissue is the hardest in the human body?").first().waitFor();
  const detail = await studentPage.locator("main").innerText();
  assert(!detail.includes("Explanation") && !detail.includes("isCorrect"), "answers leaked before submission");
  await studentPage.getByRole("button", { name: /Enamel/ }).click();
  await studentPage.getByRole("button", { name: "Submit answers" }).click();
  await studentPage.getByRole("dialog").getByRole("button", { name: "Submit answers" }).click();
  await studentPage.getByText("Passed", { exact: true }).first().waitFor();
  const resultText = await studentPage.locator("main").innerText();
  assert(resultText.includes("100%"), "graded percentage missing");
  assert(resultText.includes("Explanation") || resultText.includes("Because") || resultText.includes("Correct"), "review missing");
  await studentPage.screenshot({ path: path.join(SHOTS, "05-quiz-result.png"), fullPage: true });
});

await step("student: publish community post, like and comment", async () => {
  await studentPage.goto(`${WEB}/community`, { waitUntil: "networkidle" });
  await studentPage.getByPlaceholder("Share a case, a question or an insight...").fill("First Phase 02 community post");
  await studentPage.getByRole("button", { name: "Post", exact: true }).click();
  await studentPage.getByText("Post published.").waitFor();
  const card = studentPage.locator("article").filter({ hasText: "First Phase 02 community post" }).first();
  await card.getByRole("button", { name: /Like/ }).click();
  await card.locator("span.ltr-numeric").first().waitFor();
  await card.getByRole("link", { name: /Comment/ }).click();
  await studentPage.waitForURL(/\/community\/\d+/, { timeout: 15000 });
  await studentPage.getByPlaceholder("Write a comment...").fill("First comment from E2E");
  await studentPage.getByRole("button", { name: "Send comment" }).click();
  await studentPage.getByText("Comment posted.").waitFor();
  await studentPage.getByText("First comment from E2E").first().waitFor();
  await studentPage.screenshot({ path: path.join(SHOTS, "06-community-post.png"), fullPage: true });
});

// ---------------------------------------------------------------- reporter
const reporterCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await reporterCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const reporterPage = await reporterCtx.newPage();
reporterPage.setDefaultTimeout(15000);
reporterPage.on("dialog", (dialog) => dialog.accept());

await step("reporter: register and report a community post", async () => {
  await registerAccount(reporterPage, { type: "student", email: reporterEmail, fullName: "Ramy Reporter" });
  await reporterPage.goto(`${WEB}/community`, { waitUntil: "networkidle" });
  const card = reporterPage.locator("article").filter({ hasText: "First Phase 02 community post" }).first();
  await card.getByRole("button", { name: "Report" }).click();
  await card.getByRole("button", { name: "Send report" }).click();
  await card.getByText("Report submitted. Thank you.").waitFor();
});

// ------------------------------------------------------------------- admin
const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await adminCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
const adminPage = await adminCtx.newPage();
adminPage.setDefaultTimeout(15000);
adminPage.on("dialog", (dialog) => dialog.accept());

await step("admin: login, Phase 02 overview panels and verification queue", async () => {
  await signIn(adminPage, ADMIN_EMAIL, ADMIN_PASSWORD);
  await adminPage.goto(`${WEB}/admin`, { waitUntil: "networkidle" });
  await adminPage.getByText("Admin overview").first().waitFor();
  await adminPage.getByText("Role distribution").first().waitFor();
  const overview = (await adminPage.locator("main").innerText()).toLowerCase();
  for (const label of ["academy", "quizzes", "community moderation", "role distribution", "total users"]) {
    assert(overview.includes(label), `admin overview missing ${label}`);
  }
  await adminPage.goto(`${WEB}/admin/verifications`, { waitUntil: "networkidle" });
  await adminPage.getByText("Verification requests").first().waitFor();
  await adminPage.screenshot({ path: path.join(SHOTS, "07-admin-overview.png"), fullPage: true });
});

await step("admin: moderation dashboard hides and restores reported post, records actions", async () => {
  await adminPage.goto(`${WEB}/admin/moderation`, { waitUntil: "networkidle" });
  await adminPage.getByText("Community moderation").first().waitFor();
  await adminPage.getByText("First Phase 02 community post").first().waitFor();
  await adminPage.getByRole("button", { name: "Hide content" }).first().click();
  await adminPage.getByText("Content hidden.").waitFor();
  await adminPage.getByRole("button", { name: "Restore content" }).first().click();
  await adminPage.getByText("Content restored.").waitFor();
  await adminPage.getByRole("tab", { name: "Moderation actions" }).click();
  await adminPage.getByText("post_hidden").first().waitFor();
  await adminPage.getByText("post_restored").first().waitFor();
  await adminPage.screenshot({ path: path.join(SHOTS, "08-admin-moderation.png"), fullPage: true });
});

await step("admin: suspend and reactivate a user through confirmation dialogs", async () => {
  await adminPage.goto(`${WEB}/admin/users`, { waitUntil: "networkidle" });
  await adminPage.getByPlaceholder("Search by name or email").fill(reporterEmail);
  await adminPage.getByRole("button", { name: "Search", exact: true }).click();
  await adminPage.getByText(reporterEmail).first().waitFor();
  await adminPage.getByRole("button", { name: "Suspend", exact: true }).first().click();
  await adminPage.getByRole("dialog").getByText("Suspend this account?").waitFor();
  await adminPage.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
  await adminPage.getByText("Account status updated.").waitFor();
  const rowText = await adminPage.locator("main").innerText();
  assert(rowText.includes("Suspended"), "suspended status not shown");
  await adminPage.getByRole("button", { name: "Reactivate", exact: true }).first().click();
  await adminPage.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
  await adminPage.getByText("Account status updated.").waitFor();
});

// ----------------------------------------------------------- notifications
await step("notifications: list, mark all read and unread filter", async () => {
  await studentPage.goto(`${WEB}/dashboard/notifications`, { waitUntil: "networkidle" });
  await studentPage.getByText("Enrollment").first().waitFor();
  await studentPage.getByText("Quiz result").first().waitFor();
  await studentPage.getByRole("button", { name: "Mark all as read" }).click();
  await studentPage.getByText("All notifications marked as read.").waitFor();
  await studentPage.getByRole("tab", { name: "Unread" }).click();
  await studentPage.getByText("No notifications yet").first().waitFor();
  await studentPage.screenshot({ path: path.join(SHOTS, "09-notifications.png"), fullPage: true });
});

// --------------------------------------------------------------- profile/public
await step("profile: extended fields, privacy controls and public profile page", async () => {
  await studentPage.goto(`${WEB || ""}/dashboard/profile`, { waitUntil: "networkidle" }).catch(() => undefined);
  await studentPage.goto(`${WEB}/dashboard/profile`, { waitUntil: "networkidle" });
  await studentPage.fill("#profile-username", "lana.e2e");
  await studentPage.fill("#profile-contact_email", "lana.public@example.com");
  await studentPage.locator('input[type="checkbox"]').first().check();
  await studentPage.locator('form button[type="submit"]').click();
  await studentPage.getByText("Profile saved successfully.").waitFor();
  await studentPage.getByRole("link", { name: "View public profile" }).click();
  await studentPage.waitForURL(/\/u\/lana\.e2e/, { timeout: 15000 });
  await studentPage.getByText("Lana Student").first().waitFor();
  await studentPage.getByText("lana.public@example.com").first().waitFor();
  await studentPage.screenshot({ path: path.join(SHOTS, "10-public-profile.png"), fullPage: true });
});

// ----------------------------------------------- responsive + RTL / LTR
await step("responsive: dashboard, academy, quizzes, community, notifications at 360/768/1280", async () => {
  const routes = ["/dashboard", "/academy/courses", "/quizzes", "/community", "/dashboard/notifications"];
  for (const route of routes) {
    await studentPage.goto(`${WEB}${route}`, { waitUntil: "networkidle" });
    for (const [w, h] of [[360, 800], [768, 1024], [1280, 800]]) {
      await studentPage.setViewportSize({ width: w, height: h });
      await studentPage.waitForTimeout(120);
      await checkNoOverflow(studentPage, `${route}@${w}`);
    }
  }
  await studentPage.setViewportSize({ width: 1440, height: 900 });
});

await step("rtl/ltr: Kurdish and Arabic RTL, English LTR across Phase 02 pages", async () => {
  await studentPage.goto(`${WEB}/dashboard`, { waitUntil: "networkidle" });
  await switchLanguage(studentPage, "العربية");
  assert((await studentPage.getAttribute("html", "dir")) === "rtl", "Arabic should be RTL");
  await studentPage.goto(`${WEB}/academy/courses`, { waitUntil: "networkidle" });
  assert((await studentPage.getAttribute("html", "dir")) === "rtl", "Arabic academy should be RTL");
  const arBody = await studentPage.locator("main").innerText();
  assert(/[\u0600-\u06FF]/.test(arBody), "Arabic translations not rendered on academy catalog");
  await checkNoOverflow(studentPage, "academy-ar-1440");

  await switchLanguage(studentPage, "کوردی");
  assert((await studentPage.getAttribute("html", "dir")) === "rtl", "Kurdish should be RTL");
  assert((await studentPage.getAttribute("html", "lang")) === "ku", "Kurdish lang missing");
  await studentPage.goto(`${WEB}/community`, { waitUntil: "networkidle" });
  await studentPage.getByText("کۆمەڵگا").first().waitFor();
  await checkNoOverflow(studentPage, "community-ku-1440");

  await switchLanguage(studentPage, "English");
  assert((await studentPage.getAttribute("html", "dir")) === "ltr", "English should be LTR");
  await studentPage.goto(`${WEB}/quizzes`, { waitUntil: "networkidle" });
  const enBody = await studentPage.locator("main").innerText();
  assert(enBody.includes("Quizzes") || enBody.includes("Quizzes"), "English quiz page text missing");
  await checkNoOverflow(studentPage, "quizzes-en-1440");
});

await step("public: academy landing and catalog are accessible when signed out", async () => {
  const publicCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await publicCtx.addCookies([{ name: "dentora_locale", value: "en", url: WEB }]);
  const publicPage = await publicCtx.newPage();
  publicPage.setDefaultTimeout(15000);
  await publicPage.goto(`${WEB}/academy`, { waitUntil: "networkidle" });
  await publicPage.getByText("DENTORA Academy").first().waitFor();
  await publicPage.getByText("Phase 02 E2E Course").first().waitFor();
  await publicPage.goto(`${WEB}/academy/courses`, { waitUntil: "networkidle" });
  await publicPage.getByText("Phase 02 E2E Course").first().waitFor();
  await checkNoOverflow(publicPage, "academy-public-1280");
  await publicCtx.close();
});

await instructorCtx.close();
await studentCtx.close();
await reporterCtx.close();
await adminCtx.close();
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Phase 02 E2E checks passed`);
if (failed.length) {
  fs.writeFileSync(path.join(SHOTS, "phase02-failures.json"), JSON.stringify(failed, null, 2));
  process.exit(1);
}
