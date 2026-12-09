import { expect, test, type BrowserContext } from "@playwright/test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";

const extensionPath = path.resolve(".output/chrome-mv3");

declare global {
  interface Window {
    captionCancellationGate?: {
      initial(): Promise<void>;
      drained(): Promise<void>;
      release(): void;
    };
  }
}

for (const change of ["navigation", "close"] as const) {
test(`source ${change} during caption capture shows no stale result`, async ({
  playwright,
}) => {
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-caption-cancel-"));
  const server = await syntheticServer(profile);
  let context: BrowserContext | undefined;
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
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
      lms
        .frameLocator('iframe[src*="caption-fixture"]')
        .getByText("Iframe caption text"),
    ).toBeVisible();

    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const panel = await context.newPage();
    // Hold the first all-frames capture so the source tab changes mid-capture.
    await panel.addInitScript(() => {
      type Execute = typeof chrome.scripting.executeScript;
      const scripting = chrome.scripting as unknown as {
        executeScript: Execute;
      };
      const execute = scripting.executeScript.bind(chrome.scripting);
      let finishInitial!: () => void;
      let release!: () => void;
      let finishDrained!: () => void;
      let held = false;
      const initial = new Promise<void>((resolve) => {
        finishInitial = resolve;
      });
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const drained = new Promise<void>((resolve) => {
        finishDrained = resolve;
      });
      scripting.executeScript = (async (injection) => {
        const result = await execute(injection);
        if (!held && injection.target.allFrames) {
          held = true;
          finishInitial();
          await gate;
          finishDrained();
        }
        return result;
      }) as Execute;
      window.captionCancellationGate = {
        initial: () => initial,
        drained: () => drained,
        release,
      };
    });
    await panel.goto(
      `chrome-extension://${new URL(worker.url()).host}/sidepanel.html`,
    );
    await lms.bringToFront();
    await panel.getByRole("button", { name: "자막 추출", exact: true }).click();
    await panel.getByRole("button", { name: "자막 감지" }).click();
    await panel.evaluate(() => window.captionCancellationGate!.initial());

    if (change === "navigation") await lms.goto("https://mylms.korea.ac.kr/?changed=1");
    else await lms.close();
    // Wait for the panel's invalidation handler before releasing stale work.
    await expect(panel.getByRole("button", { name: "자막 감지", exact: true })).toBeVisible();
    await panel.evaluate(() => window.captionCancellationGate!.release());
    await panel.evaluate(() => window.captionCancellationGate!.drained());
    await expect(panel.getByText("자막 1개 · 5분 동안 메모리에 보관")).toHaveCount(0);
    await expect(panel.getByRole("alert")).toHaveCount(0);
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
}
