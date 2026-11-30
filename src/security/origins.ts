/** Data only: shared by build configuration and extension runtime code. */

/** LMS products uniDock has an adapter for. LearningX is Canvas-based. */
export type LmsProduct = "canvas";

export interface SchoolOrigins {
  /** Top-level LMS origins the panel reads through the user's session. */
  readonly lms: readonly string[];
  readonly player: string;
  readonly portal: string;
  readonly captionMedia: string;
}

export interface SchoolProfile {
  readonly id: string;
  readonly name: string;
  readonly product: LmsProduct;
  readonly origins: SchoolOrigins;
}

export const KOREA_UNIVERSITY = {
  id: "korea",
  name: "고려대학교",
  product: "canvas",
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
