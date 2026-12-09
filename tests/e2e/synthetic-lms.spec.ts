import { expect, test, type BrowserContext } from "@playwright/test";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";
import { aiCaptionsBuild, playbackBuild } from "./build-shape";
declare global {
  interface Window {
    downloadEvidence?: Promise<chrome.downloads.DownloadItem[]>;
  }
}
const extensionPath = path.resolve(".output/chrome-mv3");
const origin = "https://mylms.korea.ac.kr";

test("loads the production MV3 and queries a synthetic LMS through real runtime messaging", async ({
  playwright,
}) => {
  // Given: isolated profile and real HTTPS bytes for the Chrome download manager.
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-playwright-"));
  const downloadDirectory = path.join(profile, "downloads");
  await mkdir(path.join(profile, "Default"));
  await writeFile(
    path.join(profile, "Default", "Preferences"),
    JSON.stringify({
      download: {
        default_directory: downloadDirectory,
        prompt_for_download: false,
      },
    }),
  );
  const server = await syntheticServer(profile);
  let context: BrowserContext | undefined;
  const errors: string[] = [];
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      acceptDownloads: true,
      ignoreHTTPSErrors: true,
      viewport: { width: 420, height: 800 },
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        `--host-resolver-rules=MAP mylms.korea.ac.kr 127.0.0.1:${server.port}, MAP chatgpt.com 127.0.0.1:${server.port}, MAP * ~NOTFOUND`,
        "--no-proxy-server",
        "--ignore-certificate-errors",
      ],
    });
    const browser = context.browser();
    if (!browser) throw new Error("Missing synthetic browser");
    const cdp = await browser.newBrowserCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
    await cdp.detach();
    context.on("page", (page) =>
      page.on("pageerror", (error) => errors.push(error.message)),
    );
    const lms = await context.newPage();
    await lms.goto(origin);
    await expect(
      lms.getByRole("heading", { name: "Synthetic LMS" }),
    ).toBeVisible();
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    worker.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const extensionId = new URL(worker.url()).host;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await lms.bringToFront();
    // When: the production panel sends through tabs -> content -> API/background.
    await panel.getByRole("button", { name: "내 과목", exact: true }).click();
    await expect(panel.getByText("조회 완료 · 2개 과목")).toBeVisible();
    await panel.getByRole("button", { name: "새로고침", exact: true }).click();
    await expect(panel.getByText("조회 완료 · 2개 과목")).toBeVisible();
    await panel
      .getByRole("button", { name: /Synthetic Operating Systems/ })
      .click();
    await panel
      .getByRole("button", { name: /Synthetic Final Project/ })
      .click();
    await expect(
      panel.getByRole("heading", { name: "Synthetic Final Project", exact: true }),
    ).toBeVisible();
    await panel.getByRole("button", { name: "← 목록" }).click();
    await panel.getByRole("button", { name: "강의 자료", exact: true }).click();
    await expect(
      panel.getByRole("heading", { name: "강의 자료 2개" }),
    ).toBeVisible();
    await panel.getByRole("button", { name: /lecture.pdf/ }).click();
    const opened = context.waitForEvent("page");
    await panel.getByRole("button", { name: "LMS에서 열기" }).click();
    const documentPage = await opened;
    await documentPage.waitForLoadState("domcontentloaded");
    expect(documentPage.url()).toBe(`${origin}/courses/101/modules/items/900`);
    await documentPage.close();
    await panel.getByRole("button", { name: "← 목록" }).click();
    await panel
      .getByRole("checkbox", { name: "전체 선택", exact: true })
      .check();
    // Subscribe before triggering; no sleeps or download-history polling.
    await panel.evaluate(() => {
      window.downloadEvidence = new Promise((resolve, reject) => {
        const items = new Map<number, chrome.downloads.DownloadItem>();
        const finish = () => {
          clearTimeout(timeout);
          chrome.downloads.onCreated.removeListener(created);
          chrome.downloads.onChanged.removeListener(changed);
        };
        const accept = (item: chrome.downloads.DownloadItem) => {
          items.set(item.id, item);
          if (item.state === "interrupted") {
            finish();
            reject(new Error(`Download interrupted: ${item.error}`));
          }
          if (
            items.size === 2 &&
            [...items.values()].every((value) => value.state === "complete")
          ) {
            finish();
            resolve([...items.values()]);
          }
        };
        const created = (item: chrome.downloads.DownloadItem) => accept(item);
        const changed = (delta: chrome.downloads.DownloadDelta) => {
          if (items.has(delta.id))
            void chrome.downloads.search({ id: delta.id }).then(
              (values) => {
                values.forEach(accept);
              },
              (error: unknown) => {
                finish();
                reject(error);
              },
            );
        };
        const timeout = setTimeout(() => {
          finish();
          reject(
            new Error(
              `Missing download completion event: ${JSON.stringify([...items.values()].map(({ id, byExtensionId, state, filename, mime }) => ({ id, byExtensionId, state, filename, mime })))}`,
            ),
          );
        }, 15000);
        chrome.downloads.onCreated.addListener(created);
        chrome.downloads.onChanged.addListener(changed);
      });
    });
    await panel.getByRole("button", { name: "선택 다운로드 (2)" }).click();
    const downloads = await panel.evaluate(() => window.downloadEvidence);
    // Then: actual completed files, bytes, paths, MIME and UI status agree.
    expect(downloads).toHaveLength(2);
    for (const item of downloads ?? []) {
      expect(item.byExtensionId).toBe(extensionId);
      expect(item.state).toBe("complete");
      expect(item.mime).toBe("application/pdf");
      expect(item.filename).toContain(
        "/uniDock/Synthetic Operating Systems/",
      );
      expect(item.filename.startsWith(downloadDirectory)).toBe(true);
      expect(await readFile(item.filename)).toEqual(server.pdf);
    }
    await expect(
      panel.locator(".status-chip").filter({ hasText: /^완료$/ }),
    ).toHaveCount(2);
    // Keep the handoff's clipboard write deterministic in headless Chromium.
    await panel.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.resolve() },
      });
    });
    const handoff = context.waitForEvent("page");
    await panel.getByRole("button", { name: "ChatGPT에서 질문하기" }).click();
    const chat = await handoff;
    await chat.waitForLoadState("domcontentloaded");
    expect(chat.url()).toBe("https://chatgpt.com/");
    expect(server.downloads).toEqual([
      "/courses/101/files/501/download",
      "/courses/101/files/502/download",
    ]);
    await chat.close();
    await lms.bringToFront();
    await panel.getByRole("button", { name: "일정", exact: true }).click();
    await expect(
      panel.getByText("조회 완료 · 3개 항목 · 한국 시간"),
    ).toBeVisible();
    await expect(panel.getByText("Synthetic Submitted Essay")).toHaveCount(0);
    await expect(panel.getByText("Synthetic Undated Reading")).toBeVisible();
    await expect(panel.getByText("Synthetic Early Deadline")).toBeVisible();
    await panel.getByRole("button", { name: "홈", exact: true }).click();
    await panel.getByRole("button", { name: "자막 추출", exact: true }).click();
    await panel.getByRole("button", { name: "자막 감지" }).click();
    // AI caption builds continue a missing caption into the AI caption card.
    await expect(
      aiCaptionsBuild()
        ? panel.getByRole("region", { name: "제공된 자막이 없어요" })
        : panel.getByRole("alert"),
    ).toBeVisible();
    await lms.evaluate(() => {
      const list = document.createElement("ul");
      list.id = "cs-script-list";
      const row = document.createElement("li");
      row.className = "cs-script-item";
      const time = document.createElement("span");
      time.className = "cs-script-item-time";
      time.textContent = "00:01";
      const text = document.createElement("span");
      text.className = "cs-script-item-text";
      text.textContent = "Synthetic caption";
      row.append(time, text);
      list.append(row);
      document.body.append(list);
    });
    await panel.getByRole("button", { name: "자막 감지" }).click();
    await expect(panel.locator(".list-row:visible")).toHaveCount(1);
    await panel.locator(".list-row:visible").click();
    await expect(
      panel.getByRole("button", { name: "TXT·JSON 다운로드" }),
    ).toBeVisible();
    await panel.getByRole("button", { name: "← 목록" }).click();
    await panel.getByRole("button", { name: "홈", exact: true }).click();
    await expect(
      panel.getByRole("button", { name: "자동 재생", exact: true }),
    ).toHaveCount(playbackBuild() ? 1 : 0);
    expect(errors).toEqual([]);
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
