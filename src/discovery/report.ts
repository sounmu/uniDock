import { FIELD_NAMES } from "./fields";

/**
 * School discovery report: what an unsupported school's LMS looks like,
 * without any of its values. See documentation/SCHOOL-DISCOVERY.md.
 *
 * Every string in a report is either one of the fixed tokens below, a field
 * name from `FIELD_NAMES`, an origin, or a host name. Response values never
 * reach it: `skeleton` replaces them with type tokens.
 */

export type CountBucket = "0" | "1" | "2-5" | "6-20" | "21+";

/** A value's type, never the value. Arrays and objects keep their structure. */
export type Shape =
  | string
  | {
      readonly kind: "array";
      /** `mixed` when sampled arrays of one field fall in different buckets. */
      readonly count: CountBucket | "mixed";
      readonly item: Shape | null;
    }
  | {
      readonly kind: "object";
      readonly fields: Readonly<Record<string, Shape>>;
    };

/** Fixed product signals; a report carries only these, never page text. */
export const EVIDENCE_CODES = [
  "canvas-dom",
  "learningx-link",
  "moodle-dom",
  "brightspace-dom",
  "canvas-api-self",
  "blackboard-api-version",
  "brightspace-api-versions",
] as const;
export type EvidenceCode = (typeof EVIDENCE_CODES)[number];
export function isEvidenceCode(value: string): value is EvidenceCode {
  return (EVIDENCE_CODES as readonly string[]).includes(value);
}

export type ProductGuess =
  "canvas" | "moodle" | "blackboard" | "brightspace" | "unknown";

/** Every path template a collector may report; `:id` stands for a course. */
export const ENDPOINT_TEMPLATES = [
  "/api/v1/courses",
  "/api/v1/courses/:id/assignments",
  "/api/v1/courses/:id/modules",
  "/api/v1/courses/:id/files",
  "/api/v1/announcements",
  "/api/v1/planner/items",
] as const;
export type EndpointTemplate = (typeof ENDPOINT_TEMPLATES)[number];

export type ContentKind = "json" | "html" | "other" | "none";

export interface EndpointShape {
  readonly template: EndpointTemplate;
  readonly status: number;
  readonly contentType: ContentKind;
  readonly pagination: "link-header" | "none";
  readonly shape: Shape | null;
}

export interface DiscoveryReport {
  readonly schemaVersion: 1;
  readonly extensionVersion: string;
  /** Day only, `YYYY-MM-DD`. */
  readonly createdOn: string;
  readonly product: {
    readonly guess: ProductGuess;
    readonly evidence: readonly EvidenceCode[];
  };
  /** Bare https origins seen while diagnosing. */
  readonly origins: readonly string[];
  readonly endpoints: readonly EndpointShape[];
  readonly player: { readonly hosts: readonly string[] };
}

/** Every key that is not a known structural field name collapses here. */
export const OTHER_KEY = "<key>";
const MAX_DEPTH = 8;
const MAX_FIELDS = 200;
const MAX_ENTRIES = 1000;
const ARRAY_SAMPLE = 3;
export const DEPTH_LIMIT = "depth-limit";

export function countBucket(count: number): CountBucket {
  if (count <= 0) return "0";
  if (count === 1) return "1";
  if (count <= 5) return "2-5";
  if (count <= 20) return "6-20";
  return "21+";
}

function lengthBucket(length: number): string {
  if (length === 0) return "string(0)";
  if (length <= 10) return "string(1-10)";
  if (length <= 50) return "string(11-50)";
  if (length <= 200) return "string(51-200)";
  return "string(201+)";
}

const ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-](\d{2}):?(\d{2}))?)?$/;

function calendarDay(year: number, month: number, day: number): boolean {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** A real calendar date with an in-range clock and offset, not only the syntax. */
function isoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, offsetHour, offsetMinute] =
    match.map((part) => (part === undefined ? undefined : Number(part)));
  return (
    calendarDay(year!, month!, day!) &&
    (hour === undefined || (hour < 24 && minute! < 60)) &&
    (second === undefined || second < 60) &&
    (offsetHour === undefined || (offsetHour <= 14 && offsetMinute! < 60))
  );
}

function stringToken(value: string): string {
  if (isoDate(value)) return "iso8601";
  if (/^https?:\/\//i.test(value)) return "url";
  return lengthBucket(value.length);
}

/** Adds or merges one field, keeping at most `MAX_FIELDS` distinct names. */
function addField(fields: Map<string, Shape>, key: string, shape: Shape) {
  const current = fields.get(key);
  if (current !== undefined) fields.set(key, merge(current, shape));
  else if (fields.size < MAX_FIELDS) fields.set(key, shape);
}

/** Two shapes of one field across array items, as one shape. */
function merge(a: Shape, b: Shape): Shape {
  if (typeof a === "string" && typeof b === "string") {
    if (a === b) return a;
    return [...new Set([...a.split("|"), ...b.split("|")])].sort().join("|");
  }
  if (typeof a === "object" && typeof b === "object" && a.kind === b.kind) {
    if (a.kind === "object" && b.kind === "object") {
      const fields = new Map(Object.entries(a.fields));
      for (const [key, shape] of Object.entries(b.fields))
        addField(fields, key, shape);
      return { kind: "object", fields: Object.fromEntries(fields) };
    }
    if (a.kind === "array" && b.kind === "array") {
      const item =
        a.item && b.item ? merge(a.item, b.item) : (a.item ?? b.item);
      const count = a.count === b.count ? a.count : "mixed";
      return { kind: "array", count, item };
    }
  }
  return "mixed";
}

/** Replace every value in parsed JSON with its type token. */
export function skeleton(value: unknown, depth = 0): Shape {
  if (value === null) return "null";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number")
    return Number.isInteger(value) ? "int" : "float";
  if (typeof value === "string") return stringToken(value);
  if (depth >= MAX_DEPTH) return DEPTH_LIMIT;
  if (Array.isArray(value)) {
    let item: Shape | null = null;
    for (const element of value.slice(0, ARRAY_SAMPLE)) {
      const shape = skeleton(element, depth + 1);
      item = item ? merge(item, shape) : shape;
    }
    return { kind: "array", count: countBucket(value.length), item };
  }
  if (typeof value === "object") {
    const fields = new Map<string, Shape>();
    for (const [key, field] of Object.entries(value).slice(0, MAX_ENTRIES))
      addField(
        fields,
        FIELD_NAMES.has(key) ? key : OTHER_KEY,
        skeleton(field, depth + 1),
      );
    return { kind: "object", fields: Object.fromEntries(fields) };
  }
  return "unknown";
}

const SHAPE_TOKEN =
  /^(?:null|boolean|int|float|iso8601|url|mixed|unknown|depth-limit|string\((?:0|1-10|11-50|51-200|201\+)\))(?:\|(?:null|boolean|int|float|iso8601|url|mixed|unknown|depth-limit|string\((?:0|1-10|11-50|51-200|201\+)\)))*$/;
const COUNTS: readonly string[] = ["0", "1", "2-5", "6-20", "21+", "mixed"];
const PRODUCTS: readonly string[] = [
  "canvas",
  "moodle",
  "blackboard",
  "brightspace",
  "unknown",
];
const CONTENT: readonly string[] = ["json", "html", "other", "none"];
const HOST =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** A lowercase DNS host name with at least one dot. */
export function isReportHost(value: string): boolean {
  return HOST.test(value);
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => own.includes(key));
}
function strings(value: unknown, test: (item: string) => boolean): boolean {
  return (
    Array.isArray(value) &&
    value.length <= 50 &&
    value.every((item) => typeof item === "string" && test(item))
  );
}
function bareHttpsOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value;
  } catch {
    return false;
  }
}

function validShape(value: unknown, depth = 0): boolean {
  if (typeof value === "string") return SHAPE_TOKEN.test(value);
  if (!record(value) || depth > MAX_DEPTH) return false;
  if (value.kind === "array")
    return (
      exactKeys(value, ["kind", "count", "item"]) &&
      COUNTS.includes(value.count as string) &&
      (value.item === null || validShape(value.item, depth + 1))
    );
  if (value.kind === "object" && exactKeys(value, ["kind", "fields"])) {
    const fields = value.fields;
    if (!record(fields) || Object.keys(fields).length > MAX_FIELDS)
      return false;
    return Object.entries(fields).every(
      ([key, shape]) =>
        (FIELD_NAMES.has(key) || key === OTHER_KEY) &&
        validShape(shape, depth + 1),
    );
  }
  return false;
}

export function isEndpointShape(value: unknown): value is EndpointShape {
  return (
    record(value) &&
    exactKeys(value, [
      "template",
      "status",
      "contentType",
      "pagination",
      "shape",
    ]) &&
    typeof value.template === "string" &&
    (ENDPOINT_TEMPLATES as readonly string[]).includes(value.template) &&
    Number.isInteger(value.status) &&
    (value.status as number) >= 0 &&
    (value.status as number) <= 599 &&
    CONTENT.includes(value.contentType as string) &&
    (value.pagination === "link-header" || value.pagination === "none") &&
    (value.shape === null || validShape(value.shape))
  );
}

/** The exact report shape, or null. Used before saving or reading a report. */
export function parseDiscoveryReport(value: unknown): DiscoveryReport | null {
  if (
    !record(value) ||
    !exactKeys(value, [
      "schemaVersion",
      "extensionVersion",
      "createdOn",
      "product",
      "origins",
      "endpoints",
      "player",
    ]) ||
    value.schemaVersion !== 1 ||
    typeof value.extensionVersion !== "string" ||
    !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value.extensionVersion) ||
    typeof value.createdOn !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.createdOn) ||
    !isoDate(value.createdOn)
  )
    return null;
  const { product, origins, endpoints, player } = value;
  if (
    !record(product) ||
    !exactKeys(product, ["guess", "evidence"]) ||
    !PRODUCTS.includes(product.guess as string) ||
    !strings(product.evidence, isEvidenceCode) ||
    !strings(origins, bareHttpsOrigin) ||
    !Array.isArray(endpoints) ||
    endpoints.length > 50 ||
    !endpoints.every(isEndpointShape) ||
    !record(player) ||
    !exactKeys(player, ["hosts"]) ||
    !strings(player.hosts, isReportHost)
  )
    return null;
  return value as unknown as DiscoveryReport;
}

/** The report for one diagnosis, or null when any part fails the schema. */
export function buildReport(
  scan: {
    readonly detection: {
      readonly product: ProductGuess;
      readonly evidence: readonly EvidenceCode[];
      readonly origins: readonly string[];
      readonly playerHosts: readonly string[];
    };
    readonly endpoints: readonly EndpointShape[];
  },
  extensionVersion: string,
  createdOn: string,
): DiscoveryReport | null {
  const { detection, endpoints } = scan;
  return parseDiscoveryReport({
    schemaVersion: 1,
    extensionVersion,
    createdOn,
    product: { guess: detection.product, evidence: [...detection.evidence] },
    origins: [...detection.origins],
    endpoints: [...endpoints],
    player: { hosts: [...detection.playerHosts] },
  });
}
