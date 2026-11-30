import { validDate } from "../protocol";
import { KOREA_UNIVERSITY } from "./origins";
export const LMS_ORIGINS = KOREA_UNIVERSITY.origins.lms;
export const LMS_MATCHES = LMS_ORIGINS.map((origin) => `${origin}/*`);
export function allowedPage(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      LMS_ORIGINS.some((origin) => origin === url.origin) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
// No generic proxy. All requests are generated internally for these GET lists.
export function readUrl(
  value: string,
  origin: string,
  expectedPath: string,
): URL {
  if (!LMS_ORIGINS.some((item) => item === origin)) throw new Error("POLICY");
  const url = new URL(value, origin);
  const assignments = /^\/api\/v1\/courses\/[1-9]\d*\/assignments$/.test(
    expectedPath,
  );
  const modules = /^\/api\/v1\/courses\/[1-9]\d*\/modules$/.test(expectedPath);
  const topics = /^\/api\/v1\/courses\/[1-9]\d*\/discussion_topics$/.test(
    expectedPath,
  );
  const moduleItems =
    /^\/api\/v1\/courses\/[1-9]\d*\/modules\/[1-9]\d*\/items$/.test(
      expectedPath,
    );
  // LearningX boards: the course board list, one board's post pages, and one
  // post. Only `page` is accepted, and only on the post list.
  const boards =
    /^\/learningx\/api\/v1\/learningx_board\/courses\/[1-9]\d*\/boards$/.test(
      expectedPath,
    );
  const boardPosts =
    /^\/learningx\/api\/v1\/learningx_board\/courses\/[1-9]\d*\/boards\/[1-9]\d*\/posts$/.test(
      expectedPath,
    );
  const boardPost =
    /^\/learningx\/api\/v1\/learningx_board\/courses\/[1-9]\d*\/boards\/[1-9]\d*\/posts\/[1-9]\d*$/.test(
      expectedPath,
    );
  const learningx = boards || boardPosts || boardPost;
  const courses = expectedPath === "/api/v1/courses",
    planner = expectedPath === "/api/v1/planner/items",
    currentUser = expectedPath === "/api/v1/users/self";
  if (!(
    assignments ||
    modules ||
    topics ||
    moduleItems ||
    learningx ||
    courses ||
    planner ||
    currentUser
  ))
    throw new Error("POLICY");
  if (
    !allowedPage(url.href) ||
    url.origin !== origin ||
    url.pathname !== expectedPath ||
    url.hash
  )
    throw new Error("POLICY");
  const permitted = [
    ...(boardPosts ? ["page"] : []),
    ...(!currentUser && !learningx ? ["per_page", "page"] : []),
    ...(courses ? ["enrollment_state"] : []),
    ...(topics ? ["only_announcements"] : []),
    ...(assignments || modules || moduleItems ? ["include[]"] : []),
    ...(planner ? ["start_date", "end_date"] : []),
  ];
  for (const [key, val] of url.searchParams) {
    if (
      !permitted.includes(key) ||
      (key !== "include[]" && url.searchParams.getAll(key).length !== 1)
    )
      throw new Error("POLICY");
    if (
      key === "per_page" &&
      (!/^\d{1,3}$/.test(val) || Number(val) < 1 || Number(val) > 100)
    )
      throw new Error("POLICY");
    if (key === "page" && !/^[1-9]\d{0,5}$/.test(val))
      throw new Error("POLICY");
    if (key === "enrollment_state" && val !== "active")
      throw new Error("POLICY");
    if (key === "only_announcements" && val !== "true")
      throw new Error("POLICY");
    if (key === "include[]") {
      const values = url.searchParams.getAll(key);
      const includes = assignments
        ? ["submission"]
        : modules
          ? ["items", "content_details"]
          : ["content_details"];
      if (!includes.includes(val) || new Set(values).size !== values.length)
        throw new Error("POLICY");
    }
    if ((key === "start_date" || key === "end_date") && !validDate(val))
      throw new Error("POLICY");
  }
  const start = url.searchParams.get("start_date"),
    end = url.searchParams.get("end_date");
  if (start && end && start > end) throw new Error("POLICY");
  return url;
}
export function courseUrl(value: string, origin: string): URL {
  return readUrl(value, origin, "/api/v1/courses");
}
export const CAPTION_MEDIA_HOST = new URL(
  KOREA_UNIVERSITY.origins.captionMedia,
).hostname;
export const CAPTION_MEDIA_ORIGIN_PATTERN = `https://${CAPTION_MEDIA_HOST}/*`;
// The one KU lecture media shape: a 13-hex content id under media_files,
// optionally one profile folder deeper (module-item videos use mobile/).
const CAPTION_MEDIA_PATH =
  /^\/contents7\/kruniv1001\/[0-9a-f]{13}\/contents\/media_files\/(?:[\w-]+\/)?[\w.-]+\.mp4$/;
export function allowedCaptionMediaUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.host === CAPTION_MEDIA_HOST &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    CAPTION_MEDIA_PATH.test(url.pathname)
  );
}
