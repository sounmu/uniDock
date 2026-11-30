import type { DiscoveryReport } from "./report";

export function reportText(report: DiscoveryReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

/** Today in the user's time zone, the only date a report carries. */
export function localDay(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Saves exactly the previewed text; the name carries only the date. */
export async function saveReport(report: DiscoveryReport): Promise<boolean> {
  const url = URL.createObjectURL(
    new Blob([reportText(report)], { type: "application/json;charset=utf-8" }),
  );
  try {
    await chrome.downloads.download({
      url,
      filename: `uniDock/uniDock-discovery-${report.createdOn}.json`,
      conflictAction: "uniquify",
      saveAs: false,
    });
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}
