// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { DETECTION_PATHS, detect, discoveryUrl } from "../src/discovery/detect";

const ORIGIN = "https://lms.example.ac.kr";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fetcher(bodies: Partial<Record<string, Response>>) {
  return vi.fn<typeof fetch>(async (url) => {
    const path = new URL(String(url)).pathname;
    return bodies[path] ?? new Response("not found", { status: 404 });
  });
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("discovery detection", () => {
  it("requests only the fixed paths on the tab origin, without following redirects", async () => {
    const fetch = fetcher({});
    await detect(document, ORIGIN, fetch, new AbortController().signal);
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual(
      DETECTION_PATHS.map((path) => ORIGIN + path),
    );
    for (const [, init] of fetch.mock.calls)
      expect(init).toMatchObject({
        method: "GET",
        credentials: "same-origin",
        redirect: "manual",
      });
  });

  it("refuses any other path or origin", () => {
    expect(() => discoveryUrl("/api/v1/courses", ORIGIN)).toThrow("POLICY");
    expect(() =>
      discoveryUrl("/api/v1/users/self", "http://lms.example.ac.kr"),
    ).toThrow("POLICY");
    expect(() => discoveryUrl("/api/v1/users/self", ORIGIN + "/path")).toThrow(
      "POLICY",
    );
  });

  it("reads Canvas from its API and returns evidence codes, not the response", async () => {
    const result = await detect(
      document,
      ORIGIN,
      fetcher({
        "/api/v1/users/self": json({ id: 2023123456, name: "홍길동" }),
      }),
      new AbortController().signal,
    );
    expect(result).toEqual({
      product: "canvas",
      evidence: ["canvas-api-self"],
      origins: [ORIGIN],
      playerHosts: [],
    });
    expect(JSON.stringify(result)).not.toMatch(/2023123456|홍길동/);
  });

  it.each([
    [
      '<link rel="stylesheet" href="/theme/styles.php/boost/1/all">',
      {},
      "moodle",
      ["moodle-dom"],
    ],
    [
      "",
      {
        "/learn/api/public/v1/system/version": json({
          learn: { major: 3900 },
        }),
      },
      "blackboard",
      ["blackboard-api-version"],
    ],
    [
      "",
      { "/d2l/api/versions/": json([{ ProductCode: "lp" }]) },
      "brightspace",
      ["brightspace-api-versions"],
    ],
    [
      '<a href="/learningx/dashboard">강의</a>',
      {},
      "canvas",
      ["learningx-link"],
    ],
    ["<p>로그인</p>", {}, "unknown", []],
  ] as const)(
    "guesses the product from DOM and API signals",
    async (html, bodies, product, evidence) => {
      document.head.innerHTML = html;
      const result = await detect(
        document,
        ORIGIN,
        fetcher(bodies),
        new AbortController().signal,
      );
      expect(result.product).toBe(product);
      expect(result.evidence).toEqual(evidence);
    },
  );

  it("ignores redirects, HTML and unexpected JSON", async () => {
    const result = await detect(
      document,
      ORIGIN,
      fetcher({
        "/api/v1/users/self": new Response(null, { status: 302 }),
        "/learn/api/public/v1/system/version": new Response("<html>", {
          headers: { "content-type": "text/html" },
        }),
        "/d2l/api/versions/": json({ ProductCode: "lp" }),
      }),
      new AbortController().signal,
    );
    expect(result.evidence).toEqual([]);
  });

  it("collects distinct player host names from media sources", async () => {
    document.head.innerHTML = `<base href="${ORIGIN}/courses/1">`;
    document.body.innerHTML = `
      <iframe src="https://Player.Example.ac.kr/embed?id=1"></iframe>
      <video src="https://player.example.ac.kr/v.mp4"></video>
      <video><source src="/local.mp4"></video>
      <embed src="javascript:alert(1)">
      <iframe src="https://localhost/x"></iframe>`;
    const result = await detect(
      document,
      ORIGIN,
      fetcher({}),
      new AbortController().signal,
    );
    expect(result.playerHosts).toEqual([
      "lms.example.ac.kr",
      "player.example.ac.kr",
    ]);
  });

  it("resolves media sources against the document base", async () => {
    document.head.innerHTML = '<base href="https://media.example.org/">';
    document.body.innerHTML = '<video src="lecture.mp4"></video>';
    const result = await detect(
      document,
      ORIGIN,
      fetcher({}),
      new AbortController().signal,
    );
    expect(result.playerHosts).toEqual(["media.example.org"]);
  });

  it("stops sending requests once aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = fetcher({});
    await detect(document, ORIGIN, fetch, controller.signal);
    expect(fetch).not.toHaveBeenCalled();
  });
});
