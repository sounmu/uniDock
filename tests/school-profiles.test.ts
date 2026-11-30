import { describe, expect, it } from "vitest";
import {
  KOREA_UNIVERSITY,
  SCHOOLS,
  schoolForLmsOrigin,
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
        expect(new URL(origin).origin).toBe(origin);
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
