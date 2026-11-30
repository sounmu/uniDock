import type { Detection } from "./detect";
import {
  isEndpointShape,
  isEvidenceCode,
  isReportHost,
  type EndpointShape,
  type ProductGuess,
} from "./report";

/** Panel -> worker: diagnose the active tab of the focused window. */
export const discoveryDetectRequest = {
  version: 1,
  type: "DISCOVERY_DETECT_REQUEST",
} as const;
/**
 * Worker -> diagnosed tab's discovery script. It names the origin the worker
 * checked, and the script sends nothing unless its page is still on it.
 */
export function discoveryDetect(origin: string) {
  return { version: 1, type: "DISCOVERY_DETECT", origin } as const;
}

export type DetectErrorCode =
  "NO_ACCESS" | "NOT_HTTPS" | "TAB_CHANGED" | "TIMEOUT" | "INVALID_RESPONSE";

export type DetectOutcome =
  | {
      readonly status: "success";
      readonly detection: Detection;
      readonly endpoints: readonly EndpointShape[];
      /** The diagnosed origin is already a supported school's LMS. */
      readonly supported: boolean;
    }
  | { readonly status: "error"; readonly code: DetectErrorCode };

const PRODUCTS: readonly ProductGuess[] = [
  "canvas",
  "moodle",
  "blackboard",
  "brightspace",
  "unknown",
];
const ERRORS: readonly DetectErrorCode[] = [
  "NO_ACCESS",
  "NOT_HTTPS",
  "TAB_CHANGED",
  "TIMEOUT",
  "INVALID_RESPONSE",
];

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function exact(value: unknown, type: string): boolean {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    value.version === 1 &&
    value.type === type
  );
}
function strings(value: unknown, max: number, test: (item: string) => boolean) {
  return (
    Array.isArray(value) &&
    value.length <= max &&
    value.every((item) => typeof item === "string" && test(item))
  );
}
function httpsOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value;
  } catch {
    return false;
  }
}

export function isDiscoveryDetectRequest(value: unknown): boolean {
  return exact(value, discoveryDetectRequest.type);
}
/** The origin a well-formed detect message names, or null. */
export function parseDiscoveryDetect(value: unknown): string | null {
  return record(value) &&
    Object.keys(value).length === 3 &&
    value.version === 1 &&
    value.type === "DISCOVERY_DETECT" &&
    typeof value.origin === "string" &&
    httpsOrigin(value.origin)
    ? value.origin
    : null;
}

export function parseDetection(value: unknown): Detection | null {
  return record(value) &&
    Object.keys(value).length === 4 &&
    PRODUCTS.includes(value.product as ProductGuess) &&
    strings(value.evidence, 10, isEvidenceCode) &&
    strings(value.origins, 1, httpsOrigin) &&
    strings(value.playerHosts, 20, isReportHost)
    ? (value as unknown as Detection)
    : null;
}

/** What the diagnosed tab answers: detection, plus Canvas structure. */
export interface Scan {
  readonly detection: Detection;
  readonly endpoints: readonly EndpointShape[];
}

function endpoints(value: unknown): value is EndpointShape[] {
  return (
    Array.isArray(value) && value.length <= 20 && value.every(isEndpointShape)
  );
}

export function parseScan(value: unknown): Scan | null {
  if (!record(value) || Object.keys(value).length !== 2) return null;
  const detection = parseDetection(value.detection);
  return detection && endpoints(value.endpoints)
    ? { detection, endpoints: value.endpoints }
    : null;
}

export function parseDetectOutcome(value: unknown): DetectOutcome | null {
  if (!record(value)) return null;
  if (value.status === "error")
    return Object.keys(value).length === 2 &&
      ERRORS.includes(value.code as DetectErrorCode)
      ? { status: "error", code: value.code as DetectErrorCode }
      : null;
  if (
    value.status !== "success" ||
    Object.keys(value).length !== 4 ||
    typeof value.supported !== "boolean"
  )
    return null;
  const scan = parseScan({
    detection: value.detection,
    endpoints: value.endpoints,
  });
  return scan
    ? { status: "success", ...scan, supported: value.supported }
    : null;
}
