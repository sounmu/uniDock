import type { JobState } from "./job-client";

export type JobPhase =
  | "idle"
  | "identifying"
  | "extracting"
  | "uploading"
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

const NEXT: Record<JobPhase, readonly JobPhase[]> = {
  idle: ["identifying", "cancelled"],
  identifying: ["extracting", "failed", "cancelled"],
  extracting: ["uploading", "failed", "cancelled"],
  uploading: ["queued", "failed", "cancelled"],
  queued: ["running", "succeeded", "failed", "cancelled"],
  running: ["succeeded", "failed", "cancelled"],
  succeeded: [],
  failed: [],
  cancelled: [],
};

export function isTerminal(phase: JobPhase): boolean {
  return NEXT[phase].length === 0;
}

const SERVER_PHASE: Record<JobState, JobPhase> = {
  awaiting_upload: "uploading",
  queued: "queued",
  running: "running",
  succeeded: "succeeded",
  failed: "failed",
  cancelled: "cancelled",
};

export function serverPhase(state: JobState): JobPhase {
  return SERVER_PHASE[state];
}
