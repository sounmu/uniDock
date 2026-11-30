import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildReport, parseDiscoveryReport } from "../src/discovery/report";
import { localDay, reportText, saveReport } from "../src/discovery/report-file";

const scan = {
  detection: {
    product: "canvas" as const,
    evidence: ["canvas-api-self" as const],
    origins: ["https://lms.example.ac.kr"],
    playerHosts: ["player.example.ac.kr"],
  },
  endpoints: [
    {
      template: "/api/v1/courses" as const,
      status: 200,
      contentType: "json" as const,
      pagination: "link-header" as const,
      shape: "int",
    },
  ],
};
const download = vi.fn();
const blobs: Blob[] = [];

beforeEach(() => {
  vi.stubGlobal("chrome", { downloads: { download } });
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return "blob:report";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => {
  blobs.length = 0;
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("builds a report that passes the schema, and refuses one that would not", () => {
  const report = buildReport(scan, "0.9.0", "2026-12-01");
  expect(report).not.toBeNull();
  expect(parseDiscoveryReport(JSON.parse(reportText(report!)))).toEqual(report);
  expect(buildReport(scan, "0.9.0-dev", "2026-12-01")).toBeNull();
  expect(
    buildReport(
      {
        ...scan,
        detection: { ...scan.detection, origins: ["http://x.ac.kr"] },
      },
      "0.9.0",
      "2026-12-01",
    ),
  ).toBeNull();
});

it("dates a report by the local day only", () => {
  expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});

it("saves exactly the previewed text under a date-only name", async () => {
  const report = buildReport(scan, "0.9.0", "2026-12-01")!;
  download.mockResolvedValue(1);
  expect(await saveReport(report)).toBe(true);
  expect(download).toHaveBeenCalledWith({
    url: "blob:report",
    filename: "uniDock/uniDock-discovery-2026-12-01.json",
    conflictAction: "uniquify",
    saveAs: false,
  });
  expect(await blobs[0]!.text()).toBe(reportText(report));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:report");
});

it("reports a refused download", async () => {
  download.mockRejectedValue(new Error("Download failed"));
  expect(await saveReport(buildReport(scan, "0.9.0", "2026-12-01")!)).toBe(
    false,
  );
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:report");
});
