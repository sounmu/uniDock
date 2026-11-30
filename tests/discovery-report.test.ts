import { describe, expect, it } from "vitest";
import {
  countBucket,
  DEPTH_LIMIT,
  OTHER_KEY,
  parseDiscoveryReport,
  skeleton,
  type DiscoveryReport,
} from "../src/discovery/report";
import { FIELD_NAMES } from "../src/discovery/fields";

// Small seeded generator so the leak test is the same on every run.
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const SECRETS = [
  "홍길동",
  "자료구조 3주차 과제",
  "2023123456",
  "student@korea.ac.kr",
  "eyJhbGciOiJIUzI1NiJ9.e30.c2lnbmF0dXJl",
  "https://lms.example.ac.kr/courses/123/files/강의자료.pdf?verifier=abc",
  "/courses/123/files/456",
  "sesskey=Q2w3E4r5T6",
];

function randomValue(
  next: () => number,
  depth: number,
  seen: string[],
): unknown {
  const pick = next();
  if (depth > 3 || pick < 0.45) {
    const value =
      next() < 0.5
        ? (SECRETS[Math.floor(next() * SECRETS.length)] as string)
        : `v${Math.floor(next() * 1e9).toString(36)}-${depth}`;
    seen.push(value);
    return value;
  }
  if (pick < 0.55) return Math.floor(next() * 1000);
  if (pick < 0.6) return next() < 0.5;
  if (pick < 0.65) return null;
  if (pick < 0.8)
    return Array.from({ length: Math.floor(next() * 6) }, () =>
      randomValue(next, depth + 1, seen),
    );
  const object: Record<string, unknown> = {};
  for (let index = 0; index < 1 + Math.floor(next() * 5); index++)
    object[`field_${index}`] = randomValue(next, depth + 1, seen);
  return object;
}

const report: DiscoveryReport = {
  schemaVersion: 1,
  extensionVersion: "0.9.0",
  createdOn: "2026-12-01",
  product: { guess: "canvas", evidence: ["canvas-api-self"] },
  origins: ["https://lms.example.ac.kr"],
  endpoints: [
    {
      template: "/api/v1/courses",
      status: 200,
      contentType: "json",
      pagination: "link-header",
      shape: skeleton([{ id: 1, name: "자료구조", start_at: null }]),
    },
  ],
  player: { hosts: ["player.example.ac.kr"] },
};

describe("discovery skeleton", () => {
  it("never carries an input string value into its output", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const seen: string[] = [];
      const input = randomValue(random(seed), 0, seen);
      const output = JSON.stringify(skeleton(input));
      for (const value of seen) expect(output).not.toContain(value);
      for (const secret of SECRETS) expect(output).not.toContain(secret);
    }
  });

  it("keeps structure and type tokens", () => {
    expect(
      skeleton({
        id: 7,
        score: 9.5,
        name: "자료구조",
        due_at: "2026-12-01T14:59:59Z",
        html_url: "https://lms.example.ac.kr/courses/7",
        locked: false,
        description: null,
        items: [{ id: 1 }, { id: 2, title: "x" }],
      }),
    ).toEqual({
      kind: "object",
      fields: {
        id: "int",
        score: "float",
        name: "string(1-10)",
        due_at: "iso8601",
        html_url: "url",
        locked: "boolean",
        description: "null",
        items: {
          kind: "array",
          count: "2-5",
          item: {
            kind: "object",
            fields: { id: "int", title: "string(1-10)" },
          },
        },
      },
    });
  });

  it("keeps only known field names as keys", () => {
    const input = JSON.parse(
      '{"홍길동":1,"two words":"x","2026123456":2,"johnsmith":"y",' +
        '"eyJhbGciOiJIUzI1NiJ9":3,"constructor":"z","__proto__":4,"id":true}',
    );
    const shape = skeleton(input);
    expect(shape).toEqual({
      kind: "object",
      fields: { [OTHER_KEY]: "int|string(1-10)", id: "boolean" },
    });
    const output = JSON.stringify(shape);
    for (const key of [
      "홍길동",
      "2026123456",
      "johnsmith",
      "eyJhbGci",
      "constructor",
      "__proto__",
    ])
      expect(output).not.toContain(key);
  });

  it("accepts the merged shape of items that use every known field", () => {
    const names = [...FIELD_NAMES];
    const third = Math.ceil(names.length / 3);
    const items = [0, 1, 2].map((part) =>
      Object.fromEntries(
        names.slice(part * third, (part + 1) * third).map((name) => [name, 1]),
      ),
    );
    const endpoint = { ...report.endpoints[0], shape: skeleton(items) };
    expect(
      parseDiscoveryReport({ ...report, endpoints: [endpoint] }),
    ).not.toBeNull();
  });

  it("marks differing sampled array counts the same in either order", () => {
    const mixed = { kind: "array", count: "mixed", item: "int" };
    expect(skeleton([[], [1]])).toEqual({
      kind: "array",
      count: "2-5",
      item: mixed,
    });
    expect(skeleton([[1], []])).toEqual(skeleton([[], [1]]));
    const endpoint = { ...report.endpoints[0], shape: skeleton([[], [1]]) };
    expect(
      parseDiscoveryReport({ ...report, endpoints: [endpoint] }),
    ).not.toBeNull();
  });

  it("reads only real calendar dates and clock times as iso8601", () => {
    expect(
      ["2028-02-29", "2026-12-01T23:59:59.5+09:00", "2026-12-01 09:00"].map(
        skeleton,
      ),
    ).toEqual(["iso8601", "iso8601", "iso8601"]);
    expect(
      [
        "2026-02-30",
        "2027-02-29",
        "2026-02-30T25:61:00Z",
        "2026-12-01T10:00+15:00",
      ].map(skeleton),
    ).not.toContain("iso8601");
  });

  it("stops at a fixed depth and buckets counts", () => {
    let deep: unknown = 1;
    for (let index = 0; index < 20; index++) deep = [deep];
    expect(JSON.stringify(skeleton(deep))).toContain(DEPTH_LIMIT);
    expect([0, 1, 3, 20, 21].map(countBucket)).toEqual([
      "0",
      "1",
      "2-5",
      "6-20",
      "21+",
    ]);
  });
});

describe("discovery report parsing", () => {
  it("accepts a report built from skeletons", () => {
    expect(parseDiscoveryReport(JSON.parse(JSON.stringify(report)))).toEqual(
      report,
    );
  });

  it("rejects values hidden anywhere in a report", () => {
    const tampered = [
      { ...report, note: "홍길동" },
      { ...report, origins: ["https://lms.example.ac.kr/courses/1"] },
      { ...report, origins: ["http://lms.example.ac.kr"] },
      { ...report, createdOn: "2026-12-01T10:00:00Z" },
      { ...report, createdOn: "2026-02-30" },
      { ...report, product: { guess: "canvas", evidence: ["홍길동"] } },
      {
        ...report,
        product: { guess: "canvas", evidence: ["user-2023123456"] },
      },
      { ...report, player: { hosts: ["player.example.ac.kr/path"] } },
      {
        ...report,
        endpoints: [{ ...report.endpoints[0], shape: "자료구조" }],
      },
      {
        ...report,
        endpoints: [
          {
            ...report.endpoints[0],
            shape: { kind: "object", fields: { 홍길동: "int" } },
          },
        ],
      },
      {
        ...report,
        endpoints: [
          { ...report.endpoints[0], template: "/courses/1?name=홍길동" },
        ],
      },
    ];
    for (const value of tampered)
      expect(parseDiscoveryReport(value)).toBeNull();
  });
});
