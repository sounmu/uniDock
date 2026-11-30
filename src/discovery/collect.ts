import { readJsonBounded } from "../api/body";
import { DETECTION_PATHS } from "./detect";
import { discoveryGet } from "./request";
import {
  skeleton,
  type ContentKind,
  type EndpointShape,
  type EndpointTemplate,
} from "./report";

/**
 * Canvas-family structure collection. Runs in the diagnosed tab after
 * detection says Canvas. Course ids live only in this function's memory; the
 * result keeps each endpoint's template, status, content kind, pagination and
 * value-free shape.
 */

/** The fixed query each template is requested with; `:id` is a course id. */
const QUERIES: Readonly<Record<EndpointTemplate, string>> = {
  "/api/v1/courses": "per_page=2&enrollment_state=active",
  "/api/v1/courses/:id/assignments": "per_page=5",
  "/api/v1/courses/:id/modules": "per_page=5",
  "/api/v1/courses/:id/files": "per_page=5",
  "/api/v1/announcements": "context_codes[]=course_:id&per_page=5",
  "/api/v1/planner/items": "per_page=5",
};
const COURSE_TEMPLATES: readonly EndpointTemplate[] = [
  "/api/v1/courses/:id/assignments",
  "/api/v1/courses/:id/modules",
  "/api/v1/courses/:id/files",
  "/api/v1/announcements",
];
export const MAX_COURSES = 2;
/** Detection and collection together send at most 20 requests. */
export const MAX_COLLECTION_REQUESTS = 20 - DETECTION_PATHS.length;
const BODY_LIMIT = 512_000;
const COURSE_ID = /^[1-9]\d{0,19}$/;

function usesCourse(template: EndpointTemplate): boolean {
  return template.includes(":id") || QUERIES[template].includes(":id");
}

/** The only URLs collection may request. */
export function collectionUrl(
  template: string,
  origin: string,
  courseId?: string,
): URL {
  if (!Object.hasOwn(QUERIES, template)) throw new Error("POLICY");
  const known = template as EndpointTemplate;
  const base = new URL(origin);
  if (base.protocol !== "https:" || base.origin !== origin)
    throw new Error("POLICY");
  if (usesCourse(known) !== (courseId !== undefined)) throw new Error("POLICY");
  if (courseId !== undefined && !COURSE_ID.test(courseId))
    throw new Error("POLICY");
  const fill = (text: string) => text.replaceAll(":id", courseId ?? "");
  const url = new URL(`${fill(known)}?${fill(QUERIES[known])}`, origin);
  if (url.origin !== origin || url.hash) throw new Error("POLICY");
  return url;
}

function contentKind(response: Response, status: number): ContentKind {
  if (status === 0 || status === 204 || !response.body) return "none";
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("json")) return "json";
  if (type.includes("html")) return "html";
  return "other";
}

function courseIds(body: unknown): string[] {
  if (!Array.isArray(body)) return [];
  const ids: string[] = [];
  for (const item of body) {
    const id =
      item && typeof item === "object" ? Reflect.get(item, "id") : undefined;
    const text = typeof id === "number" ? String(id) : id;
    if (typeof text === "string" && COURSE_ID.test(text) && !ids.includes(text))
      ids.push(text);
    if (ids.length >= MAX_COURSES) break;
  }
  return ids;
}

interface Read {
  readonly endpoint: EndpointShape;
  readonly body: unknown;
}

async function read(template: EndpointTemplate, response: Response) {
  const status = response.type === "opaqueredirect" ? 0 : response.status;
  const contentType = contentKind(response, status);
  const pagination = /rel="?next"?/.test(response.headers.get("link") ?? "")
    ? "link-header"
    : "none";
  let body: unknown;
  if (status === 200 && contentType === "json") {
    try {
      body = await readJsonBounded(response, BODY_LIMIT);
    } catch {
      body = undefined;
    }
  } else await response.body?.cancel();
  const endpoint: EndpointShape = {
    template,
    status,
    contentType,
    pagination,
    shape: body === undefined ? null : skeleton(body),
  };
  return { endpoint, body } satisfies Read;
}

export async function collectCanvas(
  origin: string,
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<EndpointShape[]> {
  const endpoints: EndpointShape[] = [];
  let sent = 0;
  const request = async (
    template: EndpointTemplate,
    courseId?: string,
  ): Promise<unknown> => {
    if (signal.aborted || sent >= MAX_COLLECTION_REQUESTS) return undefined;
    sent += 1;
    try {
      const result = await discoveryGet(
        collectionUrl(template, origin, courseId),
        fetcher,
        signal,
        (response) => read(template, response),
        // String ids keep 64-bit course ids exact through JSON parsing.
        "application/json+canvas-string-ids",
      );
      // One shape per template; the first course that answered stands.
      if (!endpoints.some((item) => item.template === template))
        endpoints.push(result.endpoint);
      return result.body;
    } catch {
      return undefined;
    }
  };
  const courses = await request("/api/v1/courses");
  await request("/api/v1/planner/items");
  for (const id of courseIds(courses))
    for (const template of COURSE_TEMPLATES) await request(template, id);
  return endpoints;
}
