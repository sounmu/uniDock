import { schoolForLmsOrigin } from "../security/origins";
import { discoveryDetect, parseScan, type DetectOutcome } from "./protocol";

/** Built from `entrypoints/discovery.content.ts`; runtime-injected only. */
export const DISCOVERY_SCRIPT = "content-scripts/discovery.js";
/** The tab's own budget is 30 s; this leaves room for injection and the reply. */
const DETECT_MS = 35_000;

function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

/**
 * Worker side. The active tab's URL and the injection are both available only
 * while the user's toolbar click has granted `activeTab` for that tab; without
 * it Chrome hides the URL and refuses the script, which is `NO_ACCESS`.
 */
export async function detectActiveTab(): Promise<DetectOutcome> {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (tab?.id === undefined || !tab.url)
    return { status: "error", code: "NO_ACCESS" };
  const origin = httpsOrigin(tab.url);
  if (!origin) return { status: "error", code: "NOT_HTTPS" };
  const tabId = tab.id;
  let documentId: string | undefined;
  try {
    const [injected] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      files: [DISCOVERY_SCRIPT],
    });
    documentId = injected?.documentId;
  } catch {
    return { status: "error", code: "NO_ACCESS" };
  }
  // The request goes to the exact document that was injected, so a page that
  // replaced it in the meantime never runs the probes.
  if (!documentId) return { status: "error", code: "NO_ACCESS" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reply = await Promise.race([
    chrome.tabs
      .sendMessage(tabId, discoveryDetect(origin), { documentId })
      .catch(() => null),
    new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), DETECT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
  if (reply === "timeout") return { status: "error", code: "TIMEOUT" };
  try {
    if ((await chrome.tabs.get(tabId)).url !== tab.url)
      return { status: "error", code: "TAB_CHANGED" };
  } catch {
    return { status: "error", code: "TAB_CHANGED" };
  }
  const scan = parseScan(reply);
  if (!scan || scan.detection.origins[0] !== origin)
    return { status: "error", code: "INVALID_RESPONSE" };
  return {
    status: "success",
    ...scan,
    supported: schoolForLmsOrigin(origin) !== undefined,
  };
}
