import { expect, test, type BrowserContext } from "@playwright/test";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";

const extensionPath = path.resolve(".output/chrome-mv3");

declare global {
  interface Window {
    captionDownloads?: {
      files(): Promise<{ filename: string; id: number; mime: string; state: string }[]>;
      requested(): string[];
    };
  }
}

test("a double-clicked caption export produces one matching TXT/JSON pair with real bytes", async ({
  playwright,
}) => {
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-caption-export-"));
  const server = await syntheticServer(profile);
  let context: BrowserContext | undefined;
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      acceptDownloads: true,
      ignoreHTTPSErrors: true,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        `--host-resolver-rules=MAP mylms.korea.ac.kr 127.0.0.1:${server.port}, MAP kucom.korea.ac.kr 127.0.0.1:${server.port}, MAP * ~NOTFOUND`,
        "--no-proxy-server",
        "--ignore-certificate-errors",
      ],
    });
    const lms = await context.newPage();
    await lms.goto("https://mylms.korea.ac.kr/");
    await lms.evaluate((port) => {
      const iframe = document.createElement("iframe");
      iframe.src = `https://kucom.korea.ac.kr:${port}/em/caption-fixture?stable=1`;
      document.body.append(iframe);
    }, server.port);
    await expect(
      lms.frameLocator("iframe").getByText("Iframe caption text"),
    ).toBeVisible();
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const panel = await context.newPage();
    // Observe the real downloads the panel requests, without changing them.
    await panel.addInitScript(() => {
      const original = chrome.downloads.download.bind(chrome.downloads);
      const ids: number[] = [];
      const requested: string[] = [];
      chrome.downloads.download = (async (options) => {
        requested.push(options.filename ?? "");
        const id = await original(options);
        ids.push(id);
        return id;
      }) as typeof chrome.downloads.download;
      window.captionDownloads = {
        files: async () =>
          (await Promise.all(ids.map((id) => chrome.downloads.search({ id }))))
            .flat()
            .map(({ filename, id, mime, state }) => ({ filename, id, mime, state })),
        requested: () => requested,
      };
    });
    await panel.goto(
      `chrome-extension://${new URL(worker.url()).host}/sidepanel.html`,
    );
    await lms.bringToFront();
    await panel.getByRole("button", { name: "자막 추출", exact: true }).click();
    await panel.getByRole("button", { name: "자막 감지" }).click();
    await expect(
      panel.getByText("자막 1개 · 5분 동안 메모리에 보관"),
    ).toBeVisible();
    await panel.locator(".list-row").click();

    await panel
      .getByRole("button", { name: "TXT·JSON 다운로드" })
      .dblclick();
    await expect(
      panel.getByText(/TXT·JSON 다운로드를 요청했습니다/),
    ).toBeVisible();
    await expect
      .poll(() =>
        panel.evaluate(
          async () =>
            (await window.captionDownloads!.files()).filter(
              ({ state }) => state === "complete",
            ).length,
        ),
      )
      .toBe(2);
    const files = await panel.evaluate(() => window.captionDownloads!.files());
    expect(files.map(({ mime }) => mime).sort()).toEqual([
      "application/json",
      "text/plain",
    ]);
    const requested = await panel.evaluate(() =>
      window.captionDownloads!.requested(),
    );
    expect(requested).toHaveLength(2);
    expect(requested.every((filename) => filename.startsWith("uniDock/"))).toBe(
      true,
    );
    const stems = requested.map((filename) =>
      path.basename(filename, path.extname(filename)),
    );
    expect(stems[0]).toBe(stems[1]);
    const [json, text] = await Promise.all([
      readFile(files.find(({ mime }) => mime === "application/json")!.filename, "utf8"),
      readFile(files.find(({ mime }) => mime === "text/plain")!.filename, "utf8"),
    ]);
    expect(text).toBe("00:00 Iframe caption text\n");
    expect(JSON.parse(json)).toMatchObject({
      itemCount: 1,
      items: [{ index: 0, time: "00:00", text: "Iframe caption text" }],
    });
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
