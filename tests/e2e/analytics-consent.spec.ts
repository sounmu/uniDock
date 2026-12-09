import { test, expect, type BrowserContext } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";

const COLLECTOR = "https://stats.test";

test("aggregate statistics: first-run notice, closed payloads, OFF across panels and clear-data", async ({
  playwright,
}) => {
  // The first report is sealed one minute after the first counted activity.
  test.setTimeout(180_000);
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-analytics-"));
  const server = await syntheticServer(profile);
  const extensionPath = path.resolve(".output/chrome-mv3");
  let context: BrowserContext | undefined;
  const errors: string[] = [];
  const bodies: string[] = [];
  const paths: string[] = [];
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      ignoreHTTPSErrors: true,
      viewport: { width: 420, height: 800 },
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        `--host-resolver-rules=MAP mylms.korea.ac.kr 127.0.0.1:${server.port}, MAP * ~NOTFOUND`,
        "--no-proxy-server",
        "--ignore-certificate-errors",
      ],
    });
    await context.route(`${COLLECTOR}/**`, async (route) => {
      const request = route.request();
      paths.push(new URL(request.url()).pathname);
      if (request.method() === "POST") bodies.push(request.postData() ?? "");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: '{"status":"accepted"}',
      });
    });
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    worker.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const id = new URL(worker.url()).host;
    const lms = await context.newPage();
    await lms.goto("https://mylms.korea.ac.kr/");
    const panel = await context.newPage();
    panel.on("pageerror", (error) => errors.push(error.message));
    await panel.goto(`chrome-extension://${id}/sidepanel.html`);

    const status = await panel.evaluate(() =>
      chrome.runtime.sendMessage({ version: 1, type: "ANALYTICS_STATUS" }),
    );
    const notice = panel.getByLabel("사용 통계 안내");
    if (process.env.UNIDOCK_STATS_SERVER) expect(status.available).toBe(true);
    if (!status.available) {
      // A build without a collector stays a working, non-collecting app.
      await panel.getByRole("button", { name: "설정", exact: true }).click();
      await expect(
        panel.getByText("이 빌드는 통계를 보내지 않습니다."),
      ).toBeVisible();
      await expect(
        panel.getByRole("switch", { name: "사용 통계 보내기" }),
      ).toHaveAttribute("aria-disabled", "true");
      await expect(notice).toHaveCount(0);
      expect(bodies).toHaveLength(0);
      return;
    }
    await expect(notice).toBeVisible();
    await panel.getByRole("button", { name: "확인", exact: true }).click();
    await expect(notice).toBeHidden();

    // The LMS tab must be active for queries; panel re-entries happen on return.
    await lms.bringToFront();
    await panel.getByRole("button", { name: "내 과목", exact: true }).click();
    await expect(panel.getByText("조회 완료 · 2개 과목")).toBeVisible();
    await panel
      .getByRole("button", { name: /Synthetic Operating Systems/ })
      .click();
    await expect(
      panel.getByText("Synthetic Final Project", { exact: true }),
    ).toBeVisible();
    await panel.bringToFront();
    await panel
      .getByRole("button", { name: "일정", exact: true })
      .click();
    await panel.getByRole("button", { name: "내 과목", exact: true }).click();

    await expect
      .poll(() => bodies.length, { timeout: 150_000 })
      .toBeGreaterThan(0);
    const encoded = bodies.join("\n");
    for (const forbidden of [
      "Synthetic",
      "mylms",
      "korea.ac.kr",
      "chrome-extension",
      "courseSelector",
      "filename",
      "client_id",
      "session",
    ])
      expect(encoded).not.toContain(forbidden);
    expect(new Set(paths)).toEqual(new Set(["/v1/reports"]));

    // A second panel follows OFF made in the first.
    const other = await context.newPage();
    other.on("pageerror", (error) => errors.push(error.message));
    await other.goto(`chrome-extension://${id}/sidepanel.html`);
    await other.getByRole("button", { name: "설정", exact: true }).click();
    await panel.getByRole("button", { name: "설정", exact: true }).click();
    const toggle = panel.getByRole("switch", { name: "사용 통계 보내기" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(
      other.getByRole("switch", { name: "사용 통계 보내기" }),
    ).toHaveAttribute("aria-checked", "false");

    // Clear-data must never turn an earlier OFF back into default ON.
    await panel
      .getByRole("button", { name: "로컬 데이터 모두 삭제", exact: true })
      .click();
    await panel.getByRole("button", { name: "삭제 확인", exact: true }).click();
    await expect(panel.getByText("로컬 데이터를 삭제했습니다.")).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(errors).toEqual([]);
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
