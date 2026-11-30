import { readJsonBounded } from "../api/body";
import { isReportHost, type EvidenceCode, type ProductGuess } from "./report";

/**
 * Runs in the diagnosed tab's isolated world. It reads the page's own DOM and
 * sends at most `DETECTION_PATHS.length` same-origin GETs; nothing it returns
 * carries a page value, only fixed evidence codes, the origin and host names.
 */

export const DETECTION_PATHS = [
  "/api/v1/users/self",
  "/learn/api/public/v1/system/version",
  "/d2l/api/versions/",
] as const;
type DetectionPath = (typeof DETECTION_PATHS)[number];

export interface Detection {
  readonly product: ProductGuess;
  readonly evidence: readonly EvidenceCode[];
  readonly origins: readonly string[];
  readonly playerHosts: readonly string[];
}

const REQUEST_MS = 5_000;
const BODY_LIMIT = 256_000;
const MAX_HOSTS = 20;

/** The only URLs detection may request: a fixed path on the tab's https origin. */
export function discoveryUrl(path: string, origin: string): URL {
  if (!(DETECTION_PATHS as readonly string[]).includes(path))
    throw new Error("POLICY");
  const base = new URL(origin);
  if (base.protocol !== "https:" || base.origin !== origin)
    throw new Error("POLICY");
  const url = new URL(path, origin);
  if (url.origin !== origin || url.pathname !== path || url.search || url.hash)
    throw new Error("POLICY");
  return url;
}

const DOM_EVIDENCE: readonly (readonly [EvidenceCode, string])[] = [
  [
    "canvas-dom",
    '#application.ic-app, link[href*="instructure"], script[src*="instructure"]',
  ],
  [
    "learningx-link",
    'a[href*="/learningx/"], iframe[src*="/learningx/"], script[src*="learningx"]',
  ],
  [
    "moodle-dom",
    'link[href*="/theme/styles.php"], script[src*="/lib/javascript.php"], script[src*="/lib/requirejs.php"]',
  ],
  [
    "brightspace-dom",
    'd2l-navigation, script[src*="/d2l/"], link[href*="/d2l/"]',
  ],
];

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

const API_EVIDENCE: Readonly<
  Record<DetectionPath, readonly [EvidenceCode, (body: unknown) => boolean]>
> = {
  "/api/v1/users/self": [
    "canvas-api-self",
    (body) =>
      record(body) &&
      (typeof body.id === "number" || typeof body.id === "string"),
  ],
  "/learn/api/public/v1/system/version": [
    "blackboard-api-version",
    (body) => record(body) && record(body.learn),
  ],
  "/d2l/api/versions/": [
    "brightspace-api-versions",
    (body) =>
      Array.isArray(body) &&
      body.some((item) => record(item) && typeof item.ProductCode === "string"),
  ],
};

async function apiEvidence(
  path: DetectionPath,
  origin: string,
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<EvidenceCode | null> {
  const [code, matches] = API_EVIDENCE[path];
  // AbortSignal.any needs Chrome 116; the extension supports 114.
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, REQUEST_MS);
  signal.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetcher(discoveryUrl(path, origin), {
      method: "GET",
      credentials: "same-origin",
      redirect: "manual",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (
      response.status !== 200 ||
      !response.headers.get("content-type")?.includes("json")
    ) {
      await response.body?.cancel();
      return null;
    }
    return matches(await readJsonBounded(response, BODY_LIMIT)) ? code : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

function playerHosts(doc: Document): string[] {
  const hosts = new Set<string>();
  for (const element of doc.querySelectorAll<HTMLElement>(
    "iframe[src], video[src], source[src], embed[src]",
  )) {
    try {
      // The document base, so a <base href> is honored as the browser does.
      const url = new URL(element.getAttribute("src") ?? "", doc.baseURI);
      const host = url.hostname.toLowerCase();
      if (
        (url.protocol === "https:" || url.protocol === "http:") &&
        isReportHost(host)
      )
        hosts.add(host);
    } catch {
      // An unparsable src carries no host.
    }
    if (hosts.size >= MAX_HOSTS) break;
  }
  return [...hosts].sort();
}

function guess(evidence: readonly EvidenceCode[]): ProductGuess {
  const has = (code: EvidenceCode) => evidence.includes(code);
  if (has("canvas-api-self") || has("canvas-dom") || has("learningx-link"))
    return "canvas";
  if (has("moodle-dom")) return "moodle";
  if (has("blackboard-api-version")) return "blackboard";
  if (has("brightspace-api-versions") || has("brightspace-dom"))
    return "brightspace";
  return "unknown";
}

export async function detect(
  doc: Document,
  origin: string,
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<Detection> {
  const evidence = DOM_EVIDENCE.flatMap(([code, selector]) =>
    doc.querySelector(selector) ? [code] : [],
  );
  for (const path of DETECTION_PATHS) {
    if (signal.aborted) break;
    const code = await apiEvidence(path, origin, fetcher, signal);
    if (code) evidence.push(code);
  }
  return {
    product: guess(evidence),
    evidence,
    origins: [origin],
    playerHosts: playerHosts(doc),
  };
}
