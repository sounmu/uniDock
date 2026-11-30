// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  collectCanvas,
  collectionUrl,
  MAX_COLLECTION_REQUESTS,
} from "../src/discovery/collect";
import { scan } from "../src/discovery/scan";
import { DETECTION_PATHS } from "../src/discovery/detect";
import { isEndpointShape } from "../src/discovery/report";

const ORIGIN = "https://lms.example.ac.kr";

function json(body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", ...headers },
  });
}

const COURSES = [
  { id: 101, name: "자료구조", course_code: "COSE213-2023123456" },
  { id: "202", name: "운영체제" },
  { id: 303, name: "세 번째 과목" },
];

function lms(overrides: Record<string, () => Response> = {}) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = new URL(String(input));
    const key = url.pathname;
    if (overrides[key]) return overrides[key]();
    if (key === "/api/v1/courses")
      return json(COURSES, { link: '<https://x/?page=2>; rel="next"' });
    if (key.endsWith("/assignments"))
      return json([{ id: 9, name: "3주차 과제 홍길동", due_at: null }]);
    if (key.endsWith("/files"))
      return new Response("forbidden", { status: 403 });
    return json([]);
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("collection URLs", () => {
  it("builds only fixed templates with a numeric course id on the tab origin", () => {
    expect(
      String(collectionUrl("/api/v1/courses/:id/modules", ORIGIN, "42")),
    ).toBe(ORIGIN + "/api/v1/courses/42/modules?per_page=5");
    expect(String(collectionUrl("/api/v1/announcements", ORIGIN, "42"))).toBe(
      ORIGIN + "/api/v1/announcements?context_codes[]=course_42&per_page=5",
    );
  });

  it.each([
    ["/api/v1/users/self", undefined],
    ["/api/v1/courses/:id/modules", undefined],
    ["/api/v1/courses/:id/modules", "../../users/self"],
    ["/api/v1/courses/:id/modules", "0"],
    ["/api/v1/courses", "42"],
    ["toString", undefined],
  ])("refuses %s with id %s", (template, id) => {
    expect(() => collectionUrl(template, ORIGIN, id)).toThrow("POLICY");
  });

  it("refuses a non-https or non-bare origin", () => {
    expect(() =>
      collectionUrl("/api/v1/courses", "http://lms.example.ac.kr"),
    ).toThrow("POLICY");
    expect(() => collectionUrl("/api/v1/courses", ORIGIN + "/x")).toThrow(
      "POLICY",
    );
  });
});

describe("Canvas collection", () => {
  it("visits two courses and keeps one value-free shape per template", async () => {
    const fetcher = lms();
    const endpoints = await collectCanvas(
      ORIGIN,
      fetcher,
      new AbortController().signal,
    );
    expect(
      fetcher.mock.calls.map(([url]) => new URL(String(url)).pathname),
    ).toEqual([
      "/api/v1/courses",
      "/api/v1/planner/items",
      "/api/v1/courses/101/assignments",
      "/api/v1/courses/101/modules",
      "/api/v1/courses/101/files",
      "/api/v1/announcements",
      "/api/v1/courses/202/assignments",
      "/api/v1/courses/202/modules",
      "/api/v1/courses/202/files",
      "/api/v1/announcements",
    ]);
    expect(endpoints.map((item) => item.template)).toEqual([
      "/api/v1/courses",
      "/api/v1/planner/items",
      "/api/v1/courses/:id/assignments",
      "/api/v1/courses/:id/modules",
      "/api/v1/courses/:id/files",
      "/api/v1/announcements",
    ]);
    expect(endpoints.every(isEndpointShape)).toBe(true);
    expect(endpoints[0]).toMatchObject({
      status: 200,
      pagination: "link-header",
    });
    expect(endpoints[4]).toEqual({
      template: "/api/v1/courses/:id/files",
      status: 403,
      contentType: "other",
      pagination: "none",
      shape: null,
    });
    const output = JSON.stringify(endpoints);
    for (const value of [
      "101",
      "202",
      "303",
      "자료구조",
      "홍길동",
      "2023123456",
    ])
      expect(output).not.toContain(value);
  });

  it("asks Canvas for string ids so 64-bit course ids stay exact", async () => {
    const big = "9007199254740993";
    const fetcher = lms({
      "/api/v1/courses": () =>
        new Response(`[{"id":"${big}"}]`, {
          headers: { "content-type": "application/json" },
        }),
    });
    await collectCanvas(ORIGIN, fetcher, new AbortController().signal);
    for (const [, init] of fetcher.mock.calls)
      expect(new Headers(init?.headers).get("accept")).toBe(
        "application/json+canvas-string-ids",
      );
    expect(
      fetcher.mock.calls.some(([url]) =>
        String(url).includes(`/courses/${big}/assignments`),
      ),
    ).toBe(true);
  });

  it("stays within the request budget shared with detection", () => {
    expect(MAX_COLLECTION_REQUESTS + DETECTION_PATHS.length).toBe(20);
  });

  it("records a redirect as status 0 without a shape", async () => {
    const opaque = Object.defineProperty(
      new Response(null, { status: 200 }),
      "type",
      {
        value: "opaqueredirect",
      },
    );
    const endpoints = await collectCanvas(
      ORIGIN,
      lms({ "/api/v1/courses": () => opaque }),
      new AbortController().signal,
    );
    expect(endpoints[0]).toEqual({
      template: "/api/v1/courses",
      status: 0,
      contentType: "none",
      pagination: "none",
      shape: null,
    });
    expect(endpoints).toHaveLength(2);
  });

  it("drops a request that exceeds its time limit and goes on", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>((input, init) => {
      if (new URL(String(input)).pathname !== "/api/v1/courses")
        return Promise.resolve(json([]));
      return new Promise((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("abort")),
        ),
      );
    });
    const done = collectCanvas(ORIGIN, fetcher, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(5_000);
    expect((await done).map((item) => item.template)).toEqual([
      "/api/v1/planner/items",
    ]);
  });

  it("stops sending when the scan is aborted", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      if (new URL(String(input)).pathname === "/api/v1/planner/items")
        controller.abort();
      return json(COURSES);
    });
    await collectCanvas(ORIGIN, fetcher, controller.signal);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("scan", () => {
  it("collects structure only when detection says Canvas", async () => {
    const moodle = document.implementation.createHTMLDocument();
    moodle.head.innerHTML =
      '<link rel="stylesheet" href="/theme/styles.php/x">';
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response("", { status: 404 }),
    );
    expect(
      await scan(moodle, ORIGIN, fetcher, new AbortController().signal),
    ).toMatchObject({
      detection: { product: "moodle" },
      endpoints: [],
    });
    expect(fetcher).toHaveBeenCalledTimes(DETECTION_PATHS.length);
  });
});
