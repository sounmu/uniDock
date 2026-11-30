import { describe, expect, it } from "vitest";
import {
  KOREA_UNIVERSITY,
  SCHOOLS,
  schoolForLmsOrigin,
  schoolHostPermissions,
  type SchoolProfile,
} from "../src/security/origins";
import { LMS_ORIGINS } from "../src/security/policy";

describe("school profiles", () => {
  it("finds a school only by one of its LMS origins", () => {
    for (const origin of KOREA_UNIVERSITY.origins.lms)
      expect(schoolForLmsOrigin(origin)).toBe(KOREA_UNIVERSITY);
    expect(schoolForLmsOrigin(KOREA_UNIVERSITY.origins.portal)).toBeUndefined();
    expect(schoolForLmsOrigin(KOREA_UNIVERSITY.origins.player)).toBeUndefined();
    expect(
      schoolForLmsOrigin("https://mylms.korea.ac.kr.example"),
    ).toBeUndefined();
    expect(schoolForLmsOrigin("http://mylms.korea.ac.kr")).toBeUndefined();
  });

  it("keeps every profile origin a bare https origin with unique ids", () => {
    expect(new Set(SCHOOLS.map((school) => school.id)).size).toBe(
      SCHOOLS.length,
    );
    for (const school of SCHOOLS) {
      const { lms, player, portal, captionMedia } = school.origins;
      for (const origin of [...lms, player, portal, captionMedia])
        if (origin !== undefined) expect(new URL(origin).origin).toBe(origin);
      expect(lms.every((origin) => origin.startsWith("https://"))).toBe(true);
    }
  });

  it("keeps the Korea University LMS policy origins unchanged", () => {
    expect(LMS_ORIGINS).toEqual([
      "https://mylms.korea.ac.kr",
      "https://canvas.korea.ac.kr",
    ]);
  });
});

describe("school host permissions", () => {
  const optionalSchool: SchoolProfile = {
    id: "example",
    name: "예시대학교",
    product: "canvas",
    access: "optional",
    origins: { lms: ["https://lms.example.ac.kr"] },
  };

  it("keeps the install-time host list exactly as before", () => {
    expect(schoolHostPermissions()).toEqual({
      install: [
        "https://mylms.korea.ac.kr/*",
        "https://canvas.korea.ac.kr/*",
        "https://kucom.korea.ac.kr/*",
      ],
      optional: [],
    });
  });

  it("never puts an optional school into install-time permissions", () => {
    const { install, optional } = schoolHostPermissions([
      KOREA_UNIVERSITY,
      optionalSchool,
    ]);
    expect(optional).toEqual(["https://lms.example.ac.kr/*"]);
    expect(install).not.toContain("https://lms.example.ac.kr/*");
    expect(install.filter((pattern) => optional.includes(pattern))).toEqual([]);
  });
});
