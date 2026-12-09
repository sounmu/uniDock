import { expect, it, vi } from "vitest";
import { listQuery } from "../src/api/client";
import { readUrl } from "../src/security/policy";
import { isRequest, parseResult, type Request } from "../src/protocol";
import { NavigationCatalog } from "../src/navigation-catalog";
import {
  projectAssignments,
  projectCourseTodo,
  projectUpcoming,
  isoTime,
} from "../src/domain-items";
const origin = "https://mylms.korea.ac.kr";
const json = (body: unknown, link?: string) =>
  new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
      ...(link ? { Link: link } : {}),
    },
  });
it.each([
  ["ASSIGNMENTS_LIST", "/api/v1/courses/22/assignments"],
  ["DEADLINES_LIST", "/api/v1/courses/22/assignments"],
  ["RECORDINGS_LIST", "/api/v1/courses/22/modules"],
  ["DOCUMENTS_LIST", "/api/v1/courses/22/modules"],
] as const)(
  "executes selector-resolved %s only against its bound course",
  async (type, path) => {
    const fetcher = vi.fn<typeof fetch>(async () => json([]));
    const result = await listQuery(
      origin,
      {
        version: 1,
        type,
        courseSelector: "00000000-0000-4000-8000-000000000001",
      },
      fetcher,
      Date.now(),
      type === "RECORDINGS_LIST" || type === "DOCUMENTS_LIST"
        ? new NavigationCatalog()
        : undefined,
      "22",
    );
    expect(result.status).toBe("success");
    for (const [input] of fetcher.mock.calls)
      expect(new URL(String(input)).pathname).toMatch(
        /^\/api\/v1\/courses\/22\//,
      );
    expect(new URL(String(fetcher.mock.calls[0]![0])).pathname).toBe(path);
  },
);
it.each(["ASSIGNMENTS_LIST", "DEADLINES_LIST", "UPCOMING_LIST"] as const)(
  "paginates %s",
  async (type) => {
    const assignment = type === "ASSIGNMENTS_LIST" || type === "DEADLINES_LIST";
    const path = assignment
      ? "/api/v1/courses/101/assignments"
      : "/api/v1/planner/items";
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/courses")
        return json([{ id: 101, name: "과목" }]);
      expect(url.pathname).toBe(path);
      const body = assignment
        ? { name: "과제" }
        : { plannable: { title: "예정" } };
      return json(
        [body],
        url.searchParams.has("page")
          ? undefined
          : `<${origin}${path}?page=2>; rel="next"`,
      );
    });
    const request: Request = assignment
      ? { version: 1, type, course: "과목" }
      : { version: 1, type };
    const result = await listQuery(origin, request, fetcher);
    expect(result.status).toBe("success");
    const arrays = Object.values(result).filter(Array.isArray);
    expect(arrays[0]).toHaveLength(2);
  },
);
it("paginates active courses and each Todo assignment list", async () => {
  const fetcher = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v1/courses")
      return json(
        url.searchParams.has("page")
          ? [{ id: 202, name: "국제법" }]
          : [{ id: 101, name: "운영체제" }],
        url.searchParams.has("page")
          ? undefined
          : `<${origin}/api/v1/courses?page=2>; rel="next"`,
      );
    return json(
      [{ name: `${url.pathname} 과제` }],
      url.pathname.includes("/101/") && !url.searchParams.has("page")
        ? `<${origin}${url.pathname}?page=2>; rel="next"`
        : undefined,
    );
  });

  const fetched = await listQuery(
    origin,
    { version: 1, type: "TODO_LIST" },
    fetcher,
  );
  expect(fetched.status).toBe("success");
  if (fetched.status !== "success" || !("todo" in fetched))
    throw new Error("Expected Todo result");
  expect(fetched.todo.map((item) => item.course)).toEqual([
    "운영체제",
    "운영체제",
    "국제법",
  ]);
});
it.each([
  [() => new Response(null, { status: 401 }), "LOGIN_REQUIRED"],
  [() => new Response(null, { status: 403 }), "FORBIDDEN"],
  [() => new Response(null, { status: 429 }), "NETWORK"],
  [
    () =>
      json([], `<${origin}/api/v1/courses/99/assignments?page=2>; rel="next"`),
    "POLICY",
  ],
  [() => json([{ name: {} }]), "INVALID_RESPONSE"],
] as const)(
  "preserves the Todo failure %s as %s while aborting siblings without partial results",
  async (response, code) => {
    const failure = Promise.withResolvers<Response>();
    const fourth = Promise.withResolvers<void>();
    const fetcher = vi.fn<typeof fetch>(async (input, options) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/courses")
        return json(
          [1, 2, 3, 4, 5].map((id) => ({ id, name: `Course ${id}` })),
        );
      const id = Number(url.pathname.split("/")[4]);
      if (id === 1) return json([{ name: "Completed course" }]);
      if (id === 2) return failure.promise;
      return new Promise<Response>((_resolve, reject) => {
        options?.signal?.addEventListener(
          "abort",
          () => reject(new Error("ABORTED")),
          { once: true },
        );
        if (id === 4) fourth.resolve();
      });
    });
    const pending = listQuery(
      origin,
      { version: 1, type: "TODO_LIST" },
      fetcher,
    );
    await fourth.promise;
    failure.resolve(response());
    expect(await pending).toEqual({ status: "error", code });
  },
);
it("returns an empty Todo when there are no active courses", async () => {
  const fetcher = vi.fn<typeof fetch>(async () => json([]));
  expect(
    await listQuery(origin, { version: 1, type: "TODO_LIST" }, fetcher),
  ).toEqual({ status: "success", todo: [] });
});
it("skips date-restricted courses instead of failing the whole Todo", async () => {
  const fetcher = vi.fn<typeof fetch>(async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === "/api/v1/courses")
      return json([
        { id: 101, name: "운영체제" },
        { id: 303, access_restricted_by_date: true },
      ]);
    if (path === "/api/v1/courses/101/assignments")
      return json([{ name: "남은 과제", due_at: null }]);
    return new Response("{}", { status: 403 });
  });
  const result = await listQuery(
    origin,
    { version: 1, type: "TODO_LIST" },
    fetcher,
  );
  expect(result.status).toBe("success");
  if (result.status !== "success" || !("todo" in result))
    throw new Error("Expected Todo result");
  expect(result.todo.map(({ title }) => title)).toEqual(["남은 과제"]);
});
it("lists unfinished assignments from every active course in Todo", async () => {
  const fetcher = vi.fn<typeof fetch>(async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === "/api/v1/courses")
      return json([
        { id: 101, name: "운영체제" },
        { id: 202, name: "국제법" },
      ]);
    if (path === "/api/v1/courses/101/assignments")
      return json([
        {
          name: "제출 완료 과제",
          due_at: "2026-09-10T09:00:00Z",
          submission: {
            workflow_state: "submitted",
            submitted_at: "2026-09-09T09:00:00Z",
          },
        },
        {
          name: "채점 완료 과제",
          submission: { workflow_state: "graded" },
        },
        {
          name: "제출 일시만 있는 과제",
          submission: { submitted_at: "2026-09-09T09:00:00Z" },
        },
        { name: "마감 없는 과제", due_at: null },
      ]);
    if (path === "/api/v1/courses/202/assignments")
      return json([
        {
          name: "다가오는 과제",
          due_at: "2099-09-20T09:00:00Z",
          submission: { workflow_state: "unsubmitted" },
        },
      ]);
    throw new Error(`Unexpected path: ${path}`);
  });

  const result = await listQuery(
    origin,
    { version: 1, type: "TODO_LIST" },
    fetcher,
  );

  expect(result.status).toBe("success");
  if (result.status !== "success" || !("todo" in result))
    throw new Error("Expected Todo result");
  expect(result.todo.map(({ title, course }) => [title, course])).toEqual([
    ["마감 없는 과제", "운영체제"],
    ["다가오는 과제", "국제법"],
  ]);
});
it.each([
  [{ version: 1, type: "ASSIGNMENTS_LIST", course: "" }],
  [{ version: 1, type: "ASSIGNMENTS_LIST", course: "x", course_id: 101 }],
  [
    {
      version: 1,
      type: "ASSIGNMENTS_LIST",
      course: "Course",
      courseSelector: "00000000-0000-4000-8000-000000000001",
    },
  ],
  [
    {
      version: 1,
      type: "DOCUMENT_DOWNLOAD",
      handle: "00000000-0000-4000-8000-000000000002",
      courseSelector: "00000000-0000-4000-8000-000000000001",
    },
  ],
  [{ version: 1, type: "TODO_LIST", method: "DELETE" }],
  [{ version: 1, type: "UPCOMING_LIST", start_date: "2026-02-30" }],
  [
    {
      version: 1,
      type: "UPCOMING_LIST",
      start_date: "2026-10-01",
      end_date: "2026-09-01",
    },
  ],
  [{ version: 1, type: "UPCOMING_LIST", url: "https://example.invalid/" }],
])("rejects malformed request %j", (value) =>
  expect(isRequest(value)).toBe(false),
);
it("validates at runtime before making any fetch", async () => {
  const fetcher = vi.fn();
  expect(
    await listQuery(
      origin,
      { version: 1, type: "TODO_LIST", method: "POST" } as Request,
      fetcher,
    ),
  ).toEqual({ status: "error", code: "POLICY" });
  expect(fetcher).not.toHaveBeenCalled();
});
it("sends validated upcoming dates", async () => {
  const fetcher = vi.fn().mockResolvedValue(json([]));
  expect(
    await listQuery(
      origin,
      {
        version: 1,
        type: "UPCOMING_LIST",
        start_date: "2026-09-01",
        end_date: "2026-09-30",
      },
      fetcher,
    ),
  ).toEqual({ status: "success", upcoming: [] });
  const url = new URL(fetcher.mock.calls[0]![0]);
  expect(url.searchParams.get("start_date")).toBe("2026-09-01");
  expect(url.searchParams.get("end_date")).toBe("2026-09-30");
});
it.each([
  "?include[]=submission_comments",
  "/1/submissions",
  "?access_token=private",
  "?include[]=submission&include[]=submission",
  "?start_date=2026-09-01",
])("blocks assignment URL suffix %s", (suffix) => {
  expect(() =>
    readUrl(
      `/api/v1/courses/101/assignments${suffix}`,
      origin,
      "/api/v1/courses/101/assignments",
    ),
  ).toThrow("POLICY");
});
it("never follows another course or endpoint from Link", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json([{ id: 101, name: "과목" }]))
    .mockResolvedValueOnce(
      json([], `<${origin}/api/v1/courses/202/assignments?page=2>; rel="next"`),
    );
  expect(
    await listQuery(
      origin,
      { version: 1, type: "ASSIGNMENTS_LIST", course: "과목" },
      fetcher,
    ),
  ).toEqual({ status: "error", code: "POLICY" });
});
it.each([
  ["없음", "COURSE_NOT_FOUND"],
  ["법", "COURSE_AMBIGUOUS"],
])("reports course selection error safely: %s", async (course, code) => {
  const fetcher = vi.fn().mockResolvedValue(
    json([
      { id: 101, name: "국제법" },
      { id: 202, name: "국제법연습" },
    ]),
  );
  expect(
    await listQuery(
      origin,
      { version: 1, type: "ASSIGNMENTS_LIST", course: course! },
      fetcher,
    ),
  ).toEqual({ status: "error", code });
});
it("selects course on a later page and prefers the exact name", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      json(
        [{ id: 303, name: "국제법연습" }],
        `<${origin}/api/v1/courses?page=2>; rel="next"`,
      ),
    )
    .mockResolvedValueOnce(json([{ id: 101, name: "국제법" }]))
    .mockResolvedValueOnce(json([]));
  expect(
    await listQuery(
      origin,
      { version: 1, type: "ASSIGNMENTS_LIST", course: " 국제법 " },
      fetcher,
    ),
  ).toEqual({ status: "success", assignments: [] });
  expect(String(fetcher.mock.calls[2]![0])).toContain(
    "/courses/101/assignments",
  );
});
it("rejects identical course names instead of selecting arbitrary ID", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    json([
      { id: 101, name: "과목" },
      { id: 202, name: "과목" },
    ]),
  );
  expect(
    await listQuery(
      origin,
      { version: 1, type: "DEADLINES_LIST", course: "과목" },
      fetcher,
    ),
  ).toEqual({ status: "error", code: "COURSE_AMBIGUOUS" });
});
it("does not return partial assignments on session expiry", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json([{ id: 101, name: "과목" }]))
    .mockResolvedValueOnce(
      json(
        [{ name: "과제" }],
        `<${origin}/api/v1/courses/101/assignments?page=2>; rel="next"`,
      ),
    )
    .mockResolvedValueOnce(new Response("", { status: 401 }));
  expect(
    await listQuery(
      origin,
      { version: 1, type: "ASSIGNMENTS_LIST", course: "과목" },
      fetcher,
    ),
  ).toEqual({ status: "error", code: "LOGIN_REQUIRED" });
});
it("removes raw metadata and redacts text in all projections", () => {
  const raw = {
    id: 777,
    course_id: 888,
    name: "과제 777 https://example.invalid/private",
    context_name: "과목 888",
    html_url: "private",
    description: "private",
    token: "private",
    plannable: { id: 777, title: "과제 777" },
    assignment: { id: 777, name: "과제 777" },
  };
  for (const result of [
    projectAssignments([raw]),
    projectUpcoming([raw]),
    projectCourseTodo([raw], "과목", origin),
  ])
    expect(JSON.stringify(result)).not.toMatch(
      /777|888|private|html_url|token|description/,
    );
});
it("rejects wrong response type and invalid public fields", () => {
  expect(
    parseResult(
      { status: "success", todo: [] },
      { version: 1, type: "UPCOMING_LIST" },
    ),
  ).toEqual({ status: "error", code: "INVALID_RESPONSE" });
  expect(
    parseResult({
      status: "success",
      upcoming: [{ title: { token: "private" } }],
    }),
  ).toEqual({ status: "error", code: "INVALID_RESPONSE" });
});
it("projects assignment links without exposing internal identifiers", () => {
  expect(
    projectCourseTodo(
      [
        {
          id: 123,
          course_id: 101,
          name: "퀴즈",
          due_at: "2026-09-20T09:00:00Z",
          html_url: `${origin}/courses/101/assignments/123`,
        },
      ],
      "국제법",
      origin,
    ),
  ).toEqual([
    {
      title: "퀴즈",
      due_at: "2026-09-20T09:00:00Z",
      type: "unsubmitted",
      course: "국제법",
      ignore: false,
      html_url: `${origin}/courses/101/assignments/123`,
    },
  ]);
});
it("uses UTC for naive datetime and rejects rollover dates", () => {
  expect(isoTime("2026-09-11T00:00:00")).toBe(
    Date.parse("2026-09-11T00:00:00Z"),
  );
  expect(Number.isNaN(isoTime("2099-02-30T00:00:00Z"))).toBe(true);
});

it("preserves assignment boolean defaults and real values", () => {
  const [realValues] = projectAssignments([
    {
      name: "과제",
      published: true,
      locked_for_user: true,
      submission: { missing: false, late: true },
    },
  ]);
  const [missingPublished] = projectAssignments([{ name: "과제" }]);
  const [nullPublished] = projectAssignments([
    { name: "과제", published: null },
  ]);

  expect(realValues).toMatchObject({
    published: true,
    locked_for_user: true,
    missing: false,
    late: true,
  });
  expect(missingPublished?.published).toBe(true);
  expect(nullPublished?.published).toBe(false);
});

it("uses submitted_at when an upcoming item has no submitted boolean", () => {
  const [upcoming] = projectUpcoming([
    {
      plannable: { title: "예정" },
      submissions: { submitted_at: "2026-09-11T00:00:00Z" },
      new_activity: false,
    },
  ]);

  expect(upcoming).toMatchObject({ submitted: true, new_activity: false });
});

it("aborts a query on its cancel signal, before or during a fetch, and stops fetching", async () => {
  const todo: Request = { version: 1, type: "TODO_LIST" };
  const early = new AbortController();
  early.abort();
  const unused = vi.fn<typeof fetch>();
  expect(
    await listQuery(
      origin,
      todo,
      unused,
      Date.now(),
      undefined,
      undefined,
      undefined,
      early.signal,
    ),
  ).toEqual({ status: "error", code: "TIMEOUT" });
  expect(unused).not.toHaveBeenCalled();

  const live = new AbortController();
  let seen: AbortSignal | undefined | null;
  let started!: () => void;
  const fetching = new Promise<void>((resolve) => (started = resolve));
  const fetcher = vi.fn<typeof fetch>(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        seen = init?.signal;
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
        started();
      }),
  );
  const pending = listQuery(
    origin,
    todo,
    fetcher,
    Date.now(),
    undefined,
    undefined,
    undefined,
    live.signal,
  );
  await fetching;
  expect(seen?.aborted).toBe(false);

  live.abort();

  expect(await pending).toEqual({ status: "error", code: "TIMEOUT" });
  expect(seen?.aborted).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
