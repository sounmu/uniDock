import { useState } from "react";
import {
  discoveryDetectRequest,
  parseDetectOutcome,
  type DetectErrorCode,
  type DetectOutcome,
} from "../../src/discovery/protocol";
import type { ProductGuess } from "../../src/discovery/report";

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

export function DiscoverySettings() {
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<DetectOutcome | null>(null);
  async function run() {
    setPending(true);
    setOutcome(null);
    try {
      const reply: unknown = await chrome.runtime.sendMessage(
        discoveryDetectRequest,
      );
      setOutcome(
        parseDetectOutcome(reply) ?? {
          status: "error",
          code: "INVALID_RESPONSE",
        },
      );
    } catch {
      setOutcome({ status: "error", code: "INVALID_RESPONSE" });
    } finally {
      setPending(false);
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
      </div>
    </section>
  );
}
