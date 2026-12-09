import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PLAYBACK_SKIP_REASON, playbackBuild } from "./build-shape";

const extensionPath = path.resolve(".output/chrome-mv3");

test.skip(!playbackBuild(), PLAYBACK_SKIP_REASON);
const origin = "https://mylms.korea.ac.kr";
const kuPlayer = "https://kucom.korea.ac.kr";

function playerHtml(id: string, withIntro = false): string {
  return `<!doctype html><html><meta charset="utf-8"><title>Synthetic Player ${id}</title><body>
    <script>
      const video = document.createElement("video");
      for (let i = 0; i < 10; i++) {
        const placeholder = document.createElement("video");
        placeholder.style.display = "none";
        document.body.append(placeholder);
      }
      video.id = "lecture";
      video.className = "vc-vplay-video1";
      const main = document.createElement("div");
      main.className = "vc-vplay-container non-selectable";
      document.body.append(main);
      // KU may keep the native video at zero width until playback initializes.
      video.style.width = "0px";
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      const isIntro = () => video.currentSrc.endsWith("/settings/viewer/uniplayer/intro.mp4");
      for (const type of ["playing", "pause", "ended", "ratechange", "error"])
        video.addEventListener(type, () => {
          if (!isIntro()) console.log("UNIDOCK_QA_" + type.toUpperCase() + ":${id}");
        });
      const canvas = document.createElement("canvas");
      canvas.width = 64; canvas.height = 48;
      const paint = canvas.getContext("2d");
      const stream = canvas.captureStream(24);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
      const parts = [];
      recorder.ondataavailable = (event) => parts.push(event.data);
      recorder.onstop = () => {
        const blob = new Blob(parts, { type: "video/webm" });
        video.src = URL.createObjectURL(blob);
        const start = document.createElement("button");
        start.className = "vc-front-screen-play-btn";
        start.textContent = "Start lecture";
        start.onclick = () => {
          start.style.display = "none";
          video.src = ${withIntro} ? "/settings/viewer/uniplayer/intro.mp4" : URL.createObjectURL(blob);
          video.load();
          void video.play();
        };
        video.addEventListener("ended", () => {
          if (!isIntro()) return;
          const prompt = document.createElement("div");
          prompt.className = "confirm-msg-box";
          prompt.innerHTML = '<div class="confirm-msg-text">이전에 시청했던 00:00부터 이어서 보시겠습니까?</div><div class="confirm-ok-btn" role="button">예</div><div class="confirm-cancel-btn" role="button">아니오</div>';
          const proceed = prompt.querySelector(".confirm-ok-btn");
          proceed.onclick = () => {
            video.dataset.resumeAccepted = "true";
            prompt.remove();
            video.addEventListener("error", () => {
              video.src = URL.createObjectURL(blob);
              video.load();
              void video.play();
            }, { once: true });
            video.src = "";
            video.load();
          };
          document.body.append(prompt);
        });
        document.body.append(start);
        const helper = document.createElement("video");
        helper.className = "vc-sdvideo-video";
        helper.id = "auxiliary";
        helper.preload = "auto";
        helper.muted = true;
        helper.src = video.src;
        helper.addEventListener("loadedmetadata", () => {
          setTimeout(() => { main.append(video); video.load(); }, 100);
        }, { once: true });
        document.body.append(helper);
        helper.load();
        stream.getTracks().forEach(track => track.stop());
      };
      recorder.start();
      let frame = 0;
      const draw = setInterval(() => {
        paint.fillStyle = frame % 2 ? "#872038" : "#f8f7f5";
        paint.fillRect(0, 0, 64, 48);
        if (++frame >= 200) { clearInterval(draw); recorder.stop(); }
      }, 20);
    </script>
  </body></html>`;
}

test("production extension plays a click-ordered playlist and explicitly recovers login", async ({
  playwright,
}, testInfo) => {
  test.setTimeout(180_000);
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-playlist-"));
  let context: BrowserContext | undefined;
  let loggedIn = true;
  const actions: string[] = [];

  function record(text: string) {
    if (!text.startsWith("UNIDOCK_QA_") && !text.startsWith("[uniDock playback]")) return;
    actions.push(text);
  }

  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: process.env.CI === "true",
      viewport: { width: 375, height: 760 },
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
    const listen = (page: Page) => {
      page.on("console", (message) => {
        record(message.text());
        if (message.type() === "error")
          actions.push(`CONSOLE_ERROR:${message.text()}`);
      });
      page.on("pageerror", (error) =>
        actions.push(`PAGE_ERROR:${error.message}`),
      );
    };
    context.on("page", listen);
    for (const page of context.pages()) listen(page);

    await context.route(`${origin}/**`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/") {
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><html><title>Synthetic LMS</title><body><h1>Synthetic LMS</h1></body></html>",
        });
        return;
      }
      const item = /^\/courses\/101\/modules\/items\/(501|502)$/.exec(
        url.pathname,
      );
      if (item) {
        actions.push(`LMS_ITEM:${item[1]}`);
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: `<!doctype html><html><title>Module Item</title><body><iframe allow="autoplay" src="${kuPlayer}/em/native?id=${item[1]}"></iframe></body></html>`,
        });
        return;
      }
      if (url.pathname === "/api/v1/users/self" && !loggedIn) {
        await route.fulfill({ status: 401, body: "login required" });
        return;
      }
      const values: Record<string, unknown> = {
        "/api/v1/users/self": { id: 71 },
        "/api/v1/courses": [{ id: 101, name: "합성 운영체제" }],
        "/api/v1/courses/101/assignments": [],
        "/api/v1/planner/items": [],
        "/api/v1/courses/101/modules": [
          {
            id: 20,
            name: "1주차",
            published: true,
            items_count: 2,
            items: [
              {
                id: 501,
                type: "ExternalTool",
                title: "첫 번째 합성 영상",
                html_url: `${origin}/courses/101/modules/items/501`,
              },
              {
                id: 502,
                type: "ExternalTool",
                title: "두 번째 합성 영상",
                html_url: `${origin}/courses/101/modules/items/502`,
              },
            ],
          },
        ],
      };
      if (url.pathname in values) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(values[url.pathname]),
        });
        return;
      }
      await route.fulfill({ status: 404, body: "not found" });
    });
    await context.route(
      `${kuPlayer}/settings/viewer/uniplayer/intro.mp4`,
      async (route) => {
        await route.fulfill({
          contentType: "video/mp4",
          body: await readFile(path.resolve("tests/fixtures/media/tail.mp4")),
        });
      },
    );
    let firstPlayerFrame = true;
    await context.route(`${kuPlayer}/em/**`, async (route) => {
      const id = new URL(route.request().url()).searchParams.get("id") ?? "";
      actions.push(`PLAYER_FRAME:${id}`);
      const withIntro = firstPlayerFrame;
      firstPlayerFrame = false;
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: playerHtml(id, withIntro),
      });
    });

    const lms = await context.newPage();
    await lms.goto(origin);
    await expect(
      lms.getByRole("heading", { name: "Synthetic LMS" }),
    ).toBeVisible();
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    worker.on("console", (message) => {
      if (message.type() === "error")
        actions.push(`WORKER_CONSOLE_ERROR:${message.text()}`);
    });
    const extensionId = new URL(worker.url()).host;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    const secondPanel = await context.newPage();
    await secondPanel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await lms.bringToFront();
    await panel.getByRole("button", { name: "자동 재생", exact: true }).click();
    await secondPanel.getByRole("button", { name: "자동 재생", exact: true }).click();
    await secondPanel.getByRole("button", { name: "영상 선택" }).click();
    await expect(secondPanel.getByLabel("과목 선택")).toContainText(
      "합성 운영체제",
    );
    await secondPanel.getByRole("button", { name: "← 목록" }).click();
    await panel.getByRole("button", { name: "영상 선택" }).click();
    await panel
      .getByLabel("과목 선택")
      .selectOption({ label: "합성 운영체제" });

    const second = panel.getByRole("checkbox", { name: "두 번째 합성 영상" });
    const first = panel.getByRole("checkbox", { name: "첫 번째 합성 영상" });
    await second.check();
    await first.check();
    await expect(second.locator("..").locator(".playback-order")).toHaveText(
      "1",
    );
    await expect(first.locator("..").locator(".playback-order")).toHaveText(
      "2",
    );

    await panel
      .locator(".detail-view")
      .getByRole("button", { name: "자동 재생", exact: true })
      .click();
    await expect(panel.locator(".playback-panel h1")).toContainText("재생 중", {
      timeout: 30_000,
    });
    await expect(panel.locator(".playback-current")).toContainText(
      "두 번째 합성 영상",
    );
    await expect(panel.locator(".playback-queue")).toContainText(
      "첫 번째 합성 영상",
    );
    const secondPage = context
      .pages()
      .find((page) => /\/courses\/101\/modules\/items\/502$/.test(page.url()));
    expect(secondPage).toBeDefined();
    const lectureAfterResume = secondPage!
      .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
      .locator("video#lecture");
    await expect(lectureAfterResume).toHaveAttribute(
      "data-resume-accepted",
      "true",
    );
    // Auto-accepting the prompt after the intro must not advance the playlist.
    await expect(panel.locator(".playback-current")).toContainText(
      "두 번째 합성 영상",
    );
    await expect(panel.locator(".playback-queue")).toContainText(
      "첫 번째 합성 영상",
    );
    await expect
      .poll(() =>
        secondPage!
          .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
          .locator("video#lecture")
          .evaluate((video: HTMLVideoElement) => video.paused),
      )
      .toBe(false);
    expect(
      await secondPage!
        .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
        .locator("video#auxiliary")
        .evaluate((video: HTMLVideoElement) => video.paused),
    ).toBe(true);
    expect(
      await secondPage!
        .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
        .locator("video#lecture")
        .evaluate((video: HTMLVideoElement) => video.playbackRate),
    ).toBe(1);

    const beforeListingClose = await lectureAfterResume.evaluate(
      (video: HTMLVideoElement) => video.currentTime,
    );
    await lms.close();
    await expect
      .poll(() =>
        lectureAfterResume.evaluate(
          (video: HTMLVideoElement) => video.currentTime,
        ),
      )
      .toBeGreaterThan(beforeListingClose + 0.25);
    await expect(panel.locator(".playback-panel h1")).toContainText("재생 중");

    // A real tab switch must preserve playback and actual measured progress.
    expect(
      await worker.evaluate(async (tabUrl) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((tab) => tab.url === tabUrl)?.active;
      }, secondPage!.url()),
    ).toBe(true);
    await panel.bringToFront();
    await expect(panel.locator(".playback-panel h1")).toContainText("재생 중");
    expect(
      await worker.evaluate(async (tabUrl) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((tab) => tab.url === tabUrl)?.active;
      }, secondPage!.url()),
    ).toBe(false);
    await expect
      .poll(() =>
        secondPage!
          .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
          .locator("video#lecture")
          .evaluate((video: HTMLVideoElement) => video.paused),
      )
      .toBe(false);
    const hiddenAt = await secondPage!
      .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
      .locator("video#lecture")
      .evaluate((video: HTMLVideoElement) => video.currentTime);
    if (process.env.UNIDOCK_REQUIRE_TAB_HIDDEN === "true")
      expect(await secondPage!.evaluate(() => document.hidden)).toBe(true);
    await expect
      .poll(() =>
        secondPage!
          .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
          .locator("video#lecture")
          .evaluate(
            (video: HTMLVideoElement, before) =>
              !video.paused && video.currentTime > before,
            hiddenAt,
          ),
      )
      .toBe(true);

    loggedIn = false;
    const unauthorized = context.waitForEvent("response", {
      predicate: (response) =>
        response.url() === `${origin}/api/v1/users/self` &&
        response.status() === 401,
      timeout: 10_000,
    });
    await panel.getByRole("button", { name: "새로고침" }).click();
    await unauthorized;
    await expect(
      panel.getByRole("button", { name: "새로고침" }),
    ).toBeEnabled();
    await expect(panel.locator(".playback-panel h1")).toContainText(
      "로그인 필요",
    );
    await expect(panel.locator(".playback-queue")).toContainText(
      "첫 번째 합성 영상",
    );
    expect(secondPage!.isClosed()).toBe(false);
    await expect
      .poll(() =>
        secondPage!
          .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
          .locator("video#lecture")
          .evaluate((video: HTMLVideoElement) => video.paused),
      )
      .toBe(true);

    loggedIn = true;
    await panel.getByRole("button", { name: "로그인 확인 후 재개" }).click();
    await expect(panel.locator(".playback-panel h1")).toContainText("재생 중", {
      timeout: 30_000,
    });
    const replayPage = context
      .pages()
      .find(
        (page) =>
          page !== secondPage &&
          /\/courses\/101\/modules\/items\/502$/.test(page.url()),
      );
    expect(replayPage).toBeDefined();
    const replayVideo = replayPage!
      .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
      .locator("video#lecture");
    await expect(replayVideo).toBeAttached({ timeout: 20_000 });
    let leaveDialogs = 0;
    replayPage!.on("dialog", async (dialog) => {
      leaveDialogs++;
      await dialog.dismiss();
    });
    await replayPage!.evaluate(() => {
      const button = document.createElement("button");
      button.textContent = "Enable leave confirmation";
      document.body.prepend(button);
      window.addEventListener("beforeunload", (event) => {
        event.preventDefault();
        event.returnValue = "";
      });
    });
    await replayPage!
      .getByRole("button", { name: "Enable leave confirmation" })
      .click();
    // Operate Chromium's native controls with keyboard gestures. No extension
    // resume command or page-owned LMS method supplies the state transition.
    await replayVideo.evaluate((video: HTMLVideoElement) => {
      video.controls = true;
      video.tabIndex = 0;
      video.style.width = "240px";
      video.dataset.nativeResumeIdentity = "same-lecture";
    });
    await replayVideo.press("Space");
    await expect(panel.locator(".playback-panel h1")).toContainText("일시정지");
    await replayVideo.press("Space");
    await expect(panel.locator(".playback-panel h1")).toContainText("재생 중");
    await expect(replayVideo).toHaveAttribute(
      "data-native-resume-identity",
      "same-lecture",
    );
    await expect
      .poll(() =>
        replayVideo.evaluate((video: HTMLVideoElement) => video.paused),
      )
      .toBe(false);
    await panel.bringToFront();
    // Let the native media run to completion: no seeking or synthetic ended.
    const [nextPage] = await Promise.all([
      context.waitForEvent("page", { timeout: 35000 }),
      expect.poll(() => replayVideo.evaluate((video: HTMLVideoElement) => ({
        ended: video.ended,
        paused: video.paused,
        position: video.currentTime,
        duration: video.duration,
        readyState: video.readyState,
        error: video.error?.code ?? null,
      })), { timeout: 30000 }).toMatchObject({ ended: true }),
    ]);
    await expect(panel.locator(".playback-current")).toContainText(
      "첫 번째 합성 영상",
      { timeout: 30_000 },
    );
    expect(nextPage).not.toBe(replayPage);
    await expect(nextPage).toHaveURL(`${origin}/courses/101/modules/items/501`);
    expect(replayPage!.isClosed()).toBe(false);
    await expect(replayPage!).toHaveURL(
      `${origin}/courses/101/modules/items/502`,
    );
    expect(leaveDialogs).toBe(0);
    expect(
      context
        .pages()
        .filter((page) =>
          page.url().endsWith("/courses/101/modules/items/501"),
        ),
    ).toEqual([nextPage]);

    // Closing an older released lecture must not revoke this new player.
    const nextVideo = nextPage
      .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
      .locator("video#lecture");
    const beforeOldClose = await nextVideo.evaluate(
      (video: HTMLVideoElement) => video.currentTime,
    );
    await secondPage!.close();
    await replayPage!.close();
    await expect
      .poll(() =>
        nextVideo.evaluate((video: HTMLVideoElement) => video.currentTime),
      )
      .toBeGreaterThan(beforeOldClose + 0.25);
    await expect(panel.locator(".playback-panel h1")).toContainText("재생 중");

    // Another panel sees the same run and can stop it.
    await expect(secondPanel.locator(".playback-panel h1")).toContainText(
      "재생 중",
    );
    await secondPanel.getByRole("button", { name: "자동 재생 끄기" }).click();
    await expect(secondPanel.locator(".playback-panel h1")).toContainText(
      "중지됨",
    );
    expect(nextPage.isClosed()).toBe(false);
    await expect
      .poll(() =>
        nextPage
          .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
          .locator("video#lecture")
          .evaluate((video: HTMLVideoElement) => video.paused),
      )
      .toBe(true);
    await expect(secondPanel.locator(".playback-current")).toContainText(
      "첫 번째 합성 영상",
    );
    const finalOpened = context.waitForEvent("page");
    await secondPanel.getByRole("button", { name: "자동 재생 재개" }).click();
    const finalPage = await finalOpened;
    await expect(finalPage).toHaveURL(
      `${origin}/courses/101/modules/items/501`,
    );
    await expect(secondPanel.locator(".playback-panel h1")).toContainText(
      "대기",
      { timeout: 30_000 },
    );
    expect(finalPage.isClosed()).toBe(false);
    expect(
      await finalPage
        .frameLocator('iframe[src*="kucom.korea.ac.kr"]')
        .locator("video#lecture")
        .evaluate((video: HTMLVideoElement) => video.ended && video.paused),
    ).toBe(true);
    // The logged-out refresh's synthetic 401 is the only expected browser error.
    const unexpectedErrors = actions.filter(
      (entry) =>
        (entry.startsWith("CONSOLE_ERROR:") ||
          entry.startsWith("PAGE_ERROR:") ||
          entry.startsWith("WORKER_CONSOLE_ERROR:")) &&
        entry !==
          "CONSOLE_ERROR:Failed to load resource: the server responded with a status of 401 (Unauthorized)",
    );
    expect(unexpectedErrors).toEqual([]);
  } finally {
    await testInfo.attach("native-playback-actions", {
      body: Buffer.from(actions.join("\n")),
      contentType: "text/plain",
    });
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test("panel subtitles reach the KU player video as one native track", async ({
  playwright,
}) => {
  await stat(path.join(extensionPath, "manifest.json"));
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-caption-track-"));
  let context: BrowserContext | undefined;
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: process.env.CI === "true",
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
    await context.route(`${origin}/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: `<!doctype html><html><body><iframe src="${kuPlayer}/em/caption-lecture" width="640" height="360"></iframe></body></html>`,
      }),
    );
    await context.route(`${kuPlayer}/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: '<!doctype html><html><body><div class="vc-vplay-container"><video class="vc-vplay-video1" muted></video></div></body></html>',
      }),
    );
    // Given: a lecture page whose KU player frame runs no playback run.
    const lms = await context.newPage();
    await lms.goto(`${origin}/courses/101/modules/items/501`);
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const extensionId = new URL(worker.url()).host;
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    // `viaWorker` is the panel's real path; `false` messages the frame directly.
    const deliver = (
      cues: { start: number; end: number; text: string }[],
      viaWorker = true,
    ) =>
      panel.evaluate(
        async ({ lmsOrigin, playerOrigin, cues, viaWorker }) => {
          const [tab] = await chrome.tabs.query({ url: `${lmsOrigin}/*` });
          const frames = await chrome.scripting.executeScript({
            target: { tabId: tab!.id!, allFrames: true },
            func: () => location.origin,
          });
          const player = frames.find((frame) => frame.result === playerOrigin);
          try {
            return viaWorker
              ? await chrome.runtime.sendMessage({
                  version: 1,
                  type: "PLAYBACK_CAPTION_FORWARD",
                  tabId: tab!.id!,
                  documentId: player!.documentId,
                  cues,
                })
              : await chrome.tabs.sendMessage(
                  tab!.id!,
                  { version: 1, type: "PLAYBACK_CAPTION_TRACK", cues },
                  { documentId: player!.documentId },
                );
          } catch {
            return null;
          }
        },
        { lmsOrigin: origin, playerOrigin: kuPlayer, cues, viaWorker },
      );
    const cues = [
      { start: 0, end: 2000, text: "첫 자막" },
      { start: 2000, end: 4000, text: "둘째 자막" },
    ];
    const frame = () =>
      lms.frames().find((entry) => entry.url().startsWith(kuPlayer))!;
    const tracks = () =>
      frame().evaluate(() =>
        [...document.querySelector("video")!.textTracks].map((track) => ({
          kind: track.kind,
          label: track.label,
          language: track.language,
          mode: track.mode,
          cues: track.cues?.length ?? null,
        })),
      );
    // When: the panel delivers cues (the content script may still be starting).
    await expect.poll(() => deliver(cues)).toEqual({ ok: true });
    // Then: one Korean subtitles track shows them.
    expect(await tracks()).toEqual([
      { kind: "subtitles", label: "uniDock 자막", language: "ko", mode: "showing", cues: 2 },
    ]);
    // When delivered again, the same track is reused with the new cues.
    expect(await deliver(cues.slice(1))).toEqual({ ok: true });
    expect(await tracks()).toEqual([
      { kind: "subtitles", label: "uniDock 자막", language: "ko", mode: "showing", cues: 1 },
    ]);
    // The panel cannot reach the frame around the worker.
    expect(await deliver([], false)).not.toEqual({ ok: true });
    expect((await tracks())[0]).toMatchObject({ mode: "showing", cues: 1 });
    // An empty delivery removes them.
    expect(await deliver([])).toEqual({ ok: true });
    expect(await tracks()).toEqual([
      { kind: "subtitles", label: "uniDock 자막", language: "ko", mode: "disabled", cues: null },
    ]);
    // When the setting goes off, the worker clears what it delivered.
    expect(await deliver(cues)).toEqual({ ok: true });
    await panel.evaluate(() =>
      chrome.storage.local.set({ "unidock.video-captions.v1": false }),
    );
    await expect.poll(async () => (await tracks())[0]?.mode).toBe("disabled");
  } finally {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
});
