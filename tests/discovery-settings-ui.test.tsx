// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DiscoverySettings } from "../entrypoints/sidepanel/DiscoverySettings";
import { discoveryDetectRequest } from "../src/discovery/protocol";
import { click, deferred, mount } from "./ui-helpers";

let ui: Awaited<ReturnType<typeof mount>>;
const sendMessage = vi.fn();
const download = vi.fn();
const detection = {
  product: "moodle",
  evidence: ["moodle-dom"],
  origins: ["https://lms.example.ac.kr"],
  playerHosts: ["player.example.ac.kr"],
};
function status() {
  return ui.host.querySelector('[role="status"]')?.textContent;
}

beforeEach(() => {
  vi.stubGlobal("chrome", {
    runtime: { sendMessage, getManifest: () => ({ version: "0.9.0" }) },
    downloads: { download },
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:report");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(async () => {
  await ui?.unmount();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("asks the worker once, shows progress, then the detected product", async () => {
  const reply = deferred<unknown>();
  sendMessage.mockReturnValue(reply.promise);
  ui = await mount(<DiscoverySettings />);
  await click("진단 시작");
  expect(sendMessage).toHaveBeenCalledWith(discoveryDetectRequest);
  const button = ui.host.querySelector("button");
  expect(button?.textContent).toBe("진단 중");
  expect(button?.disabled).toBe(true);
  await ui.render(<DiscoverySettings />);
  reply.resolve({
    status: "success",
    detection,
    endpoints: [
      {
        template: "/api/v1/courses",
        status: 200,
        contentType: "json",
        pagination: "link-header",
        shape: "int",
      },
    ],
    supported: false,
  });
  await ui.render(<DiscoverySettings />);
  expect(status()).toBe(
    "Moodle 기반 LMS로 보입니다. 근거 1개, 동영상 호스트 1개를 찾았습니다. 응답 구조 1개를 모았습니다.",
  );
  expect(button?.disabled).toBe(false);
});

it("clears the previous result when a new diagnosis starts", async () => {
  sendMessage.mockResolvedValueOnce({ status: "error", code: "TIMEOUT" });
  ui = await mount(<DiscoverySettings />);
  await click("진단 시작");
  expect(status()).toBe("진단 시간이 초과되었습니다. 다시 실행하세요.");
  const reply = deferred<unknown>();
  sendMessage.mockReturnValueOnce(reply.promise);
  await click("진단 시작");
  expect(status()).toBeUndefined();
  reply.resolve({ status: "error", code: "NOT_HTTPS" });
  await ui.render(<DiscoverySettings />);
  expect(status()).toBe("https로 열린 LMS 탭에서만 진단할 수 있습니다.");
});

it.each([
  [
    { status: "success", detection, endpoints: [], supported: true },
    "이미 uniDock이 지원하는 학교입니다.",
  ],
  [
    { status: "error", code: "NO_ACCESS" },
    "이 탭을 진단할 수 없습니다. LMS 탭에서 uniDock 아이콘을 다시 누른 뒤 실행하세요.",
  ],
  [
    {
      status: "success",
      detection: { ...detection, note: "x" },
      endpoints: [],
      supported: false,
    },
    "진단 결과를 읽지 못했습니다. 다시 실행하세요.",
  ],
  [undefined, "진단 결과를 읽지 못했습니다. 다시 실행하세요."],
])("explains the worker reply", async (value, text) => {
  sendMessage.mockResolvedValue(value);
  ui = await mount(<DiscoverySettings />);
  await click("진단 시작");
  expect(status()).toBe(text);
});

it("previews the report for an unsupported school and saves it on request", async () => {
  sendMessage.mockResolvedValue({
    status: "success",
    detection,
    endpoints: [],
    supported: false,
  });
  download.mockResolvedValue(1);
  ui = await mount(<DiscoverySettings />);
  await click("진단 시작");
  const preview = ui.host.querySelector("pre.discovery-preview");
  const report = JSON.parse(preview?.textContent ?? "null");
  expect(report).toMatchObject({
    schemaVersion: 1,
    extensionVersion: "0.9.0",
    product: { guess: "moodle", evidence: ["moodle-dom"] },
    origins: ["https://lms.example.ac.kr"],
    player: { hosts: ["player.example.ac.kr"] },
  });
  expect(download).not.toHaveBeenCalled();
  await click("파일로 저장");
  expect(download).toHaveBeenCalledTimes(1);
  expect(
    [...ui.host.querySelectorAll('[role="status"]')].map((n) => n.textContent),
  ).toContain("다운로드 폴더의 uniDock 폴더로 보고서를 내려받기 시작했습니다.");
});

it("shows no report for a supported school", async () => {
  sendMessage.mockResolvedValue({
    status: "success",
    detection,
    endpoints: [],
    supported: true,
  });
  ui = await mount(<DiscoverySettings />);
  await click("진단 시작");
  expect(ui.host.querySelector("pre.discovery-preview")).toBeNull();
});

it("never labels a newer report with an earlier save's result", async () => {
  sendMessage.mockResolvedValue({
    status: "success",
    detection,
    endpoints: [],
    supported: false,
  });
  const started = deferred<number>();
  download.mockReturnValueOnce(started.promise);
  ui = await mount(<DiscoverySettings />);
  await click("진단 시작");
  await click("파일로 저장");
  await click("진단 시작");
  started.resolve(1);
  await ui.render(<DiscoverySettings />);
  await ui.render(<DiscoverySettings />);
  expect(ui.host.querySelector("pre.discovery-preview")).not.toBeNull();
  expect(ui.host.querySelector(".discovery-report [role=status]")).toBeNull();
});
