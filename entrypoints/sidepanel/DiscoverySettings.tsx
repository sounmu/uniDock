import { useState, type CSSProperties } from "react";
import {
  discoveryDetectRequest,
  parseDetectOutcome,
  type DetectErrorCode,
  type DetectOutcome,
} from "../../src/discovery/protocol";
import {
  buildReport,
  type DiscoveryReport,
  type ProductGuess,
} from "../../src/discovery/report";
import {
  localDay,
  reportText,
  saveReport,
} from "../../src/discovery/report-file";
import { QueryGate } from "./query-gate";

const PRODUCTS: Record<Exclude<ProductGuess, "unknown">, string> = {
  canvas: "Canvas",
  moodle: "Moodle",
  blackboard: "Blackboard",
  brightspace: "Brightspace",
};

const ERRORS: Record<DetectErrorCode, string> = {
  NO_ACCESS:
    "이 탭을 진단할 수 없습니다. LMS 탭에서 uniDock 아이콘을 다시 누른 뒤 실행하세요.",
  NOT_HTTPS: "https로 열린 LMS 탭에서만 진단할 수 있습니다.",
  TAB_CHANGED: "진단 중에 탭이 바뀌었습니다. 다시 실행하세요.",
  TIMEOUT: "진단 시간이 초과되었습니다. 다시 실행하세요.",
  INVALID_RESPONSE: "진단 결과를 읽지 못했습니다. 다시 실행하세요.",
};

function summary(outcome: DetectOutcome): string {
  if (outcome.status === "error") return ERRORS[outcome.code];
  const { detection } = outcome;
  if (outcome.supported) return "이미 uniDock이 지원하는 학교입니다.";
  const product =
    detection.product === "unknown"
      ? "LMS 종류를 알아내지 못했습니다."
      : `${PRODUCTS[detection.product]} 기반 LMS로 보입니다.`;
  const structure = outcome.endpoints.length
    ? ` 응답 구조 ${outcome.endpoints.length}개를 모았습니다.`
    : "";
  return `${product} 근거 ${detection.evidence.length}개, 동영상 호스트 ${detection.playerHosts.length}개를 찾았습니다.${structure}`;
}

// Inline so builds without UNIDOCK_DISCOVERY carry no trace of it; a CSS
// import would stay in the shared stylesheet.
const PREVIEW_STYLE: CSSProperties = {
  flex: "1 1 100%",
  maxHeight: "16rem",
  margin: 0,
  padding: "var(--space-3)",
  overflow: "auto",
  borderRadius: "var(--r-md)",
  background: "var(--neutral-wash)",
  color: "var(--ink)",
  fontFamily: "inherit",
  fontSize: "var(--fs-xs)",
  lineHeight: "var(--lh-body)",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
};

const INVALID: DetectOutcome = { status: "error", code: "INVALID_RESPONSE" };

/** Unsupported schools get a report; null when it would fail the schema. */
function reportFor(outcome: DetectOutcome): DiscoveryReport | null {
  if (outcome.status !== "success" || outcome.supported) return null;
  return buildReport(outcome, chrome.runtime.getManifest().version, localDay());
}

export function DiscoverySettings() {
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<DetectOutcome | null>(null);
  const [report, setReport] = useState<DiscoveryReport | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  // Diagnosis and save run one at a time, so a save that finishes after a
  // new diagnosis starts can never label the new report.
  const [gate] = useState(() => new QueryGate());
  async function run() {
    setPending(true);
    const lease = await gate.acquire();
    setOutcome(null);
    setReport(null);
    setSaved("");
    try {
      const reply: unknown = await chrome.runtime.sendMessage(
        discoveryDetectRequest,
      );
      let next = parseDetectOutcome(reply) ?? INVALID;
      const built = reportFor(next);
      if (next.status === "success" && !next.supported && !built)
        next = INVALID;
      setOutcome(next);
      setReport(built);
    } catch {
      setOutcome(INVALID);
    } finally {
      lease.release();
      setPending(false);
    }
  }
  async function save(value: DiscoveryReport) {
    setSaving(true);
    const lease = await gate.acquire();
    try {
      const ok = await saveReport(value);
      setSaved(
        ok
          ? "다운로드 폴더의 uniDock 폴더로 보고서를 내려받기 시작했습니다."
          : "보고서를 저장하지 못했습니다. 다시 시도하세요.",
      );
    } finally {
      lease.release();
      setSaving(false);
    }
  }
  return (
    <section className="settings-group" aria-labelledby="discovery-title">
      <h3 id="discovery-title" className="settings-label">
        다른 학교 지원
      </h3>
      <div className="settings-card">
        <div className="settings-row">
          <div className="row-text">
            <p className="row-title">LMS 진단</p>
            <p className="row-sub">
              진단할 LMS 탭에서 uniDock 아이콘을 누른 뒤 실행하세요. LMS 종류와
              동영상 호스트를 확인하고, Canvas라면 과목·과제·공지 응답의 구조도
              읽습니다. 과목명이나 이름 같은 값은 남기지 않습니다.
            </p>
            {outcome && (
              <p className="row-sub" role="status">
                {summary(outcome)}
              </p>
            )}
          </div>
          <div className="row-actions">
            <button
              className="btn-secondary"
              disabled={pending}
              onClick={() => void run()}
            >
              {pending ? "진단 중" : "진단 시작"}
            </button>
          </div>
        </div>
        {report && (
          <div className="settings-row discovery-report">
            <div className="row-text">
              <p className="row-title" id="discovery-report-title">
                보고서 미리보기
              </p>
              <p className="row-sub">
                파일에는 아래 내용만 들어갑니다. 과목명, 이름, 학번 같은 값은
                들어 있지 않습니다.
              </p>
              {saved && (
                <p className="row-sub" role="status">
                  {saved}
                </p>
              )}
            </div>
            <div className="row-actions">
              <button
                className="btn-secondary"
                disabled={saving}
                onClick={() => void save(report)}
              >
                파일로 저장
              </button>
            </div>
            <pre
              className="discovery-preview"
              style={PREVIEW_STYLE}
              tabIndex={0}
              aria-labelledby="discovery-report-title"
            >
              {reportText(report)}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
