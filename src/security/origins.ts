/** Data only: shared by build configuration and extension runtime code. */

/** LMS products uniDock has an adapter for. LearningX is Canvas-based. */
export type LmsProduct = "canvas";

export interface SchoolOrigins {
  /** Top-level LMS origins the panel reads through the user's session. */
  readonly lms: readonly string[];
  /** Lecture player frames, when the school's player is supported. */
  readonly player?: string;
  /** Portal pages for opt-in popup auto-close. */
  readonly portal?: string;
  /** Lecture media CDN for AI captions. */
  readonly captionMedia?: string;
}

export interface SchoolProfile {
  readonly id: string;
  readonly name: string;
  readonly product: LmsProduct;
  /**
   * `install`: granted when the extension is installed. `optional`: requested
   * when the user picks the school, so adding one never re-prompts existing
   * installs on update. Only schools supported before 0.9 are `install`.
   */
  readonly access: "install" | "optional";
  readonly origins: SchoolOrigins;
}

export const KOREA_UNIVERSITY = {
  id: "korea",
  name: "고려대학교",
  product: "canvas",
  access: "install",
  origins: {
    lms: ["https://mylms.korea.ac.kr", "https://canvas.korea.ac.kr"],
    player: "https://kucom.korea.ac.kr",
    portal: "https://lms.korea.ac.kr",
    captionMedia: "https://korea-cms-object.cdn.gov-ntruss.com",
  },
} as const satisfies SchoolProfile;

/** Every supported school. A school is added only with its verified profile. */
export const SCHOOLS: readonly SchoolProfile[] = [KOREA_UNIVERSITY];

/** The supported school whose LMS serves this origin, if any. */
export function schoolForLmsOrigin(origin: string): SchoolProfile | undefined {
  return SCHOOLS.find((school) => school.origins.lms.includes(origin));
}

/** One school's LMS and player host patterns. */
function schoolHostPatterns(school: SchoolProfile): string[] {
  const { lms, player } = school.origins;
  return [...lms, ...(player ? [player] : [])].map((origin) => `${origin}/*`);
}

/**
 * Manifest host patterns split by access. `optional` patterns belong in
 * `optional_host_permissions` and must never appear in `host_permissions`.
 */
export function schoolHostPermissions(
  schools: readonly SchoolProfile[] = SCHOOLS,
): { readonly install: string[]; readonly optional: string[] } {
  const by = (access: SchoolProfile["access"]) =>
    schools
      .filter((school) => school.access === access)
      .flatMap(schoolHostPatterns);
  return { install: by("install"), optional: by("optional") };
}
