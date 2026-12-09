import { expect, test } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticServer } from "./synthetic-server";
import { aiCaptionsBuild, playbackBuild } from "./build-shape";

test("Home and course tools return to their source while main destinations remain reachable", async ({ playwright }) => {
  const profile = await mkdtemp(path.join(tmpdir(), "unidock-navigation-"));
  const server = await syntheticServer(profile);
  const extension = path.resolve(".output/chrome-mv3");
  const context = await playwright.chromium.launchPersistentContext(profile, {
    channel: "chromium", headless: true, ignoreHTTPSErrors: true,
    args: [
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      `--host-resolver-rules=MAP mylms.korea.ac.kr 127.0.0.1:${server.port}, MAP * ~NOTFOUND`,
      "--no-proxy-server", "--ignore-certificate-errors",
    ],
  });
  try {
    const lms = await context.newPage();
    await lms.goto("https://mylms.korea.ac.kr");
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
    await lms.bringToFront();
    const navigation = panel.getByRole("navigation", { name: "주 메뉴" });
    await panel.getByRole("button", { name: "새로고침", exact: true }).click();
    await expect(panel.getByText("Synthetic Early Deadline", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: /Synthetic Early Deadline/ }).click();
    await expect(panel.getByRole("heading", { name: "Synthetic Early Deadline", exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "← 목록", exact: true }).click();

    await navigation.getByRole("button", { name: "내 과목", exact: true }).click();
    await expect(panel.getByText("조회 완료 · 2개 과목")).toBeVisible();
    await panel.getByRole("button", { name: /Synthetic Operating Systems/ }).click();
    await panel.getByRole("button", { name: "녹화 강의", exact: true }).click();
    await panel.getByRole("button", { name: /Synthetic Lecture A/, exact: false }).first().click();
    const recording = panel.locator(".detail-view").filter({ has: panel.getByRole("heading", { name: "Synthetic Lecture A", exact: true }) });
    await expect(recording).toBeVisible();
    if (playbackBuild()) {
      await recording.getByRole("button", { name: "자동 재생", exact: true }).click();
      await expect(panel.locator(".playback-panel").getByRole("checkbox", { name: /Synthetic Lecture A/ })).toBeChecked();
      await panel.getByRole("button", { name: "← 돌아가기", exact: true }).click();
      await expect(recording).toBeVisible();
      await expect(recording.getByRole("button", { name: "자동 재생", exact: true })).toHaveAttribute("aria-disabled", "true");
      await panel.getByRole("button", { name: "녹화 강의 새로고침" }).click();
      await panel.getByRole("button", { name: /Synthetic Lecture A/ }).first().click();
    } else {
      await expect(recording.getByRole("button", { name: "자동 재생", exact: true })).toHaveCount(0);
    }
    let lecture: Awaited<ReturnType<typeof context.newPage>> | undefined;
    if (aiCaptionsBuild()) {
      // AI builds pick lectures for captions instead of opening one.
      await recording.getByRole("button", { name: "AI 자막 만들기", exact: true }).click();
      const picker = panel.locator(".playback-picker");
      await expect(picker.getByRole("checkbox", { name: /Synthetic Lecture A/ }).first()).toBeChecked();
    } else {
      const opened = context.waitForEvent("page");
      await recording.getByRole("button", { name: "강의 열고 자막 추출", exact: true }).click();
      lecture = await opened;
      await lecture.waitForLoadState("domcontentloaded");
      expect(lecture.url()).toBe("https://mylms.korea.ac.kr/courses/101/modules/items/902");
      await expect(panel.getByRole("button", { name: "자막 감지", exact: true })).toBeVisible();
    }
    await panel.getByRole("button", { name: "← 돌아가기", exact: true }).click();
    await expect(recording).toBeVisible();
    await lecture?.close();
    await lms.bringToFront();

    await navigation.getByRole("button", { name: "일정", exact: true }).click();
    await expect(panel.getByText("Synthetic Undated Reading", { exact: true })).toBeVisible();
    await navigation.getByRole("button", { name: "설정", exact: true }).click();
    await expect(panel.getByRole("heading", { name: "설정", exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "← 돌아가기", exact: true }).click();
    await expect(panel.getByText("Synthetic Undated Reading", { exact: true })).toBeVisible();
  } finally {
    await context.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
