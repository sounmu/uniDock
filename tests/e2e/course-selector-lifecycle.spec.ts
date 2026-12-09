import { expect, test, type BrowserContext } from "@playwright/test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";
import { playbackBuild } from "./build-shape";

const extensionPath = path.resolve(".output/chrome-mv3");
const origin = "https://mylms.korea.ac.kr";

test("duplicate and redacted course names open the right course while a second LMS tab is active", async ({
  playwright,
}) => {
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(
    path.join(tmpdir(), "unidock-course-selectors-"),
  );
  const server = await syntheticServer(profile, { selectorCourses: true });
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

    const issuingLms = await context.newPage();
    await issuingLms.goto(origin);
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const extensionId = new URL(worker.url()).host;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await issuingLms.bringToFront();

    await panel.getByRole("button", { name: "내 과목", exact: true }).click();
    await expect(panel.getByText("조회 완료 · 4개 과목")).toBeVisible();
    await expect(
      panel.getByRole("button", { name: /Duplicate Course/ }),
    ).toHaveCount(2);
    await expect(
      panel.getByRole("button", { name: /\[REDACTED\]/ }),
    ).toBeVisible();
    await expect(
      panel.getByRole("button", { name: /이름 없는 과목/ }),
    ).toBeVisible();

    const otherLms = await context.newPage();
    await otherLms.goto(`${origin}/?active=other`);
    await otherLms.bringToFront();
    await panel
      .getByRole("button", { name: /Duplicate Course/ })
      .nth(1)
      .click();
    await expect(
      panel.getByText("Second duplicate assignment", { exact: true }),
    ).toBeVisible();
    await expect(panel.getByText("First duplicate assignment")).toHaveCount(0);

    await panel.getByRole("button", { name: "강의 자료", exact: true }).click();
    await expect(
      panel.getByRole("heading", { name: "강의 자료 1개" }),
    ).toBeVisible();
    await expect(panel.getByText("second-duplicate.pdf")).toBeVisible();

    await otherLms.close();
    await issuingLms.bringToFront();
    // Release builds omit playback; its picker is covered by test:e2e:playback.
    if (playbackBuild()) {
      await panel.getByRole("button", { name: "홈", exact: true }).click();
      await panel
        .getByRole("button", { name: "자동 재생", exact: true })
        .click();
      const playback = panel.getByRole("region", { name: "자동 재생" });
      const pickerButton = playback.getByRole("button", { name: "영상 선택" });
      await expect(pickerButton).toBeEnabled();
      await pickerButton.click();
      const select = panel.getByLabel("과목 선택");
      const secondDuplicateValue = await select
        .locator("option", { hasText: "Duplicate Course" })
        .nth(1)
        .getAttribute("value");
      await select.selectOption(secondDuplicateValue!);
      await expect(
        panel.getByText("Second duplicate recording", { exact: true }),
      ).toBeVisible();
    }

    expect(server.requests.every(({ method }) => method === "GET")).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
