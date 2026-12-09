import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";

const extensionPath = path.resolve(".output/chrome-mv3");
const origin = "https://mylms.korea.ac.kr";

async function openCourseRecordings(panel: Page, lms: Page) {
  await lms.bringToFront();
  await panel.getByRole("button", { name: "내 과목", exact: true }).click();
  await expect(panel.getByText("조회 완료 · 2개 과목")).toBeVisible();
  await panel
    .getByRole("button", { name: /Synthetic Operating Systems/ })
    .click();
  await panel.getByRole("button", { name: "녹화 강의", exact: true }).click();
  await expect(panel.getByRole("heading", { name: "녹화 강의 2개", exact: true })).toBeVisible();
}

async function openRecording(
  panel: Page,
  context: BrowserContext,
  title: string,
) {
  return test.step(`open recording: ${title}`, async () => {
    await panel.locator("button.list-row", { hasText: title }).click();
    const opened = context.waitForEvent("page");
    await panel.getByRole("button", { name: "강의 열기 (새 탭)" }).click();
    const page = await opened;
    await page.waitForLoadState("domcontentloaded");
    return page;
  });
}

test("two open panels keep working when one of them refreshes", async ({
  playwright,
}) => {
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-scoped-panels-"));
  const server = await syntheticServer(profile);
  let context: BrowserContext | undefined;
  const errors: string[] = [];
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      ignoreHTTPSErrors: true,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        `--host-resolver-rules=MAP mylms.korea.ac.kr 127.0.0.1:${server.port}, MAP * ~NOTFOUND`,
        "--no-proxy-server",
        "--ignore-certificate-errors",
      ],
    });
    context.on("page", (page) => {
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
    });
    const lms = await context.newPage();
    await lms.goto(origin);
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const extensionId = new URL(worker.url()).host;
    const panelA = await context.newPage();
    const panelB = await context.newPage();
    await Promise.all([
      panelA.goto(`chrome-extension://${extensionId}/sidepanel.html`),
      panelB.goto(`chrome-extension://${extensionId}/sidepanel.html`),
    ]);

    await openCourseRecordings(panelA, lms);
    await openCourseRecordings(panelB, lms);

    const openedA = await openRecording(panelA, context, "Synthetic Lecture A");
    expect(openedA.url()).toBe(`${origin}/courses/101/modules/items/902`);
    await openedA.close();
    const openedB = await openRecording(panelB, context, "Synthetic Lecture A");
    expect(openedB.url()).toBe(`${origin}/courses/101/modules/items/902`);
    await openedB.close();

    await lms.bringToFront();
    await panelB.getByRole("button", { name: "← 목록" }).click();
    await panelB
      .getByRole("button", { name: "강의 자료", exact: true })
      .click();
    await expect(
      panelB.getByRole("heading", { name: "강의 자료 2개" }),
    ).toBeVisible();
    await panelB
      .getByRole("button", { name: "강의 자료 새로고침", exact: true })
      .click();
    await expect(
      panelB.getByRole("heading", { name: "강의 자료 2개" }),
    ).toBeVisible();

    await panelA.getByRole("button", { name: "← 목록" }).click();
    const survivingA = await openRecording(
      panelA,
      context,
      "Synthetic Lecture B",
    );
    expect(survivingA.url()).toBe(`${origin}/courses/101/modules/items/903`);
    await survivingA.close();
    expect(errors).toEqual([]);
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
