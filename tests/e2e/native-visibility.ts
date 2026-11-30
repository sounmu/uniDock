import { test, type Browser } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

function killProcessGroup(child: ChildProcess) {
  // Kill the group even after the main process exits: its helpers can outlive it.
  if (child.pid === undefined) return;
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  }
}

// Playwright's normal page session enables focus emulation. A second CDP
// session cannot undo that session's override, so these tests connect without
// default overrides to an isolated browser and observe real tab visibility.
export const nativeVisibilityTest = test.extend<{ nativeExtension: string | null }>({
  nativeExtension: [null, { option: true }],
  context: async ({ playwright, nativeExtension }, use) => {
    const { chromium } = playwright;
    const profile = await mkdtemp(path.join(tmpdir(), "unidock-visibility-"));
    const endpoint = Promise.withResolvers<string>();
    const child = spawn(chromium.executablePath(), [
      "--headless=new",
      "--no-sandbox",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-component-extensions-with-background-pages",
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      ...(nativeExtension ? [
        `--disable-extensions-except=${nativeExtension}`,
        `--load-extension=${nativeExtension}`,
      ] : []),
      "about:blank",
    ], { stdio: ["ignore", "ignore", "pipe"], detached: true });
    // Wait for the main process to exit, not for "close": Chrome's helper
    // processes inherit stderr and can hold the pipe open after it exits.
    const exited = new Promise<void>((resolve) => {
      child.once("exit", () => {
        endpoint.reject(new Error("Visibility browser exited before connecting"));
        resolve();
      });
      child.once("error", (error) => {
        endpoint.reject(error);
        resolve();
      });
    });
    let stderr = "";
    child.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
      const address = /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/\S+)/.exec(stderr)?.[1];
      if (address) endpoint.resolve(address);
    });
    const timeout = setTimeout(() => endpoint.reject(new Error("Visibility browser did not start")), 15000);
    let browser: Browser | undefined;
    try {
      const address = await endpoint.promise;
      clearTimeout(timeout);
      browser = await chromium.connectOverCDP(address, { noDefaults: true });
      const context = browser.contexts()[0];
      if (!context) throw new Error("Missing native browser context");
      await context.route("**/*", (route) =>
        nativeExtension && route.request().url().startsWith("chrome-extension://")
          ? route.continue()
          : route.abort("blockedbyclient"),
      );
      await use(context);
    } finally {
      clearTimeout(timeout);
      // The profile is thrown away, so skip a graceful shutdown that waits on
      // Chrome. Kill its whole process group, helpers included, and only
      // then drop the CDP connection, which no longer has a peer to wait on.
      killProcessGroup(child);
      await exited;
      child.stderr.destroy();
      await browser?.close();
      await rm(profile, { recursive: true, force: true });
    }
  },
});
