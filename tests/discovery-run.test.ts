import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DISCOVERY_SCRIPT, detectActiveTab } from "../src/discovery/run";
import {
  discoveryDetect,
  parseDiscoveryDetect,
} from "../src/discovery/protocol";

const URL_A = "https://lms.example.ac.kr/courses";
const detection = {
  product: "canvas",
  evidence: ["canvas-api-self"],
  origins: ["https://lms.example.ac.kr"],
  playerHosts: [],
};
const query = vi.fn();
const get = vi.fn();
const sendMessage = vi.fn();
const executeScript = vi.fn();

beforeEach(() => {
  query.mockResolvedValue([{ id: 7, url: URL_A }]);
  get.mockResolvedValue({ id: 7, url: URL_A });
  executeScript.mockResolvedValue([{ documentId: "doc-1", frameId: 0 }]);
  sendMessage.mockResolvedValue({ detection, endpoints: [] });
  vi.stubGlobal("chrome", {
    tabs: { query, get, sendMessage },
    scripting: { executeScript },
  });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("injects into the top frame of the active tab and returns its detection", async () => {
  expect(await detectActiveTab()).toEqual({
    status: "success",
    detection,
    endpoints: [],
    supported: false,
  });
  expect(query).toHaveBeenCalledWith({ active: true, lastFocusedWindow: true });
  expect(executeScript).toHaveBeenCalledWith({
    target: { tabId: 7, frameIds: [0] },
    files: [DISCOVERY_SCRIPT],
  });
  expect(sendMessage).toHaveBeenCalledWith(
    7,
    discoveryDetect(detection.origins[0]!),
    {
      documentId: "doc-1",
    },
  );
});

it("marks a supported school's LMS", async () => {
  const origin = "https://mylms.korea.ac.kr";
  query.mockResolvedValue([{ id: 7, url: origin + "/" }]);
  get.mockResolvedValue({ id: 7, url: origin + "/" });
  sendMessage.mockResolvedValue({
    detection: { ...detection, origins: [origin] },
    endpoints: [],
  });
  expect(await detectActiveTab()).toMatchObject({
    status: "success",
    supported: true,
  });
});

it.each([
  ["a hidden tab URL", () => query.mockResolvedValue([{ id: 7 }]), "NO_ACCESS"],
  [
    "a refused injection",
    () => executeScript.mockRejectedValue(new Error("Cannot access")),
    "NO_ACCESS",
  ],
  [
    "an injection without a document id",
    () => executeScript.mockResolvedValue([]),
    "NO_ACCESS",
  ],
  [
    "a non-https tab",
    () =>
      query.mockResolvedValue([{ id: 7, url: "http://lms.example.ac.kr/" }]),
    "NOT_HTTPS",
  ],
  [
    "a tab that navigated away",
    () => get.mockResolvedValue({ id: 7, url: "https://other.example/" }),
    "TAB_CHANGED",
  ],
  [
    "a reply from another origin",
    () =>
      sendMessage.mockResolvedValue({
        detection: { ...detection, origins: ["https://other.example.ac.kr"] },
        endpoints: [],
      }),
    "INVALID_RESPONSE",
  ],
  [
    "a reply carrying extra fields",
    () =>
      sendMessage.mockResolvedValue({
        detection: { ...detection, name: "홍길동" },
        endpoints: [],
      }),
    "INVALID_RESPONSE",
  ],
  [
    "no reply",
    () => sendMessage.mockResolvedValue(undefined),
    "INVALID_RESPONSE",
  ],
] as const)("reports %s", async (_name, arrange, code) => {
  arrange();
  expect(await detectActiveTab()).toEqual({ status: "error", code });
});

it("names the checked origin in the detect message and accepts only that shape", () => {
  const origin = "https://lms.example.ac.kr";
  expect(parseDiscoveryDetect(discoveryDetect(origin))).toBe(origin);
  for (const value of [
    { version: 1, type: "DISCOVERY_DETECT" },
    { ...discoveryDetect(origin), extra: 1 },
    discoveryDetect("http://lms.example.ac.kr"),
    discoveryDetect(origin + "/courses"),
  ])
    expect(parseDiscoveryDetect(value)).toBeNull();
});
