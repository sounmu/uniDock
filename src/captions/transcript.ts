/**
 * The transcript format. `time` is the displayed cue start, without
 * milliseconds. `startMs`/`endMs` exist only for video-relative cues (VTT and
 * AI segments); untimed or wall-clock sources never carry them.
 */
export interface TranscriptItem {
  index: number;
  time: string;
  text: string;
  startMs?: number;
  endMs?: number;
}
/** The longest cue text the player document accepts; longer cues stay in the panel only. */
export const MAX_CUE_TEXT = 20000;
/** One on-video subtitle cue in video-relative milliseconds. */
export interface CaptionCue {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
export function validCueRange(start: unknown, end: unknown): boolean {
  return (
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    (start as number) >= 0 &&
    (end as number) > (start as number)
  );
}
export interface Transcript {
  sourceUrl: string;
  pageTitle: string;
  extractedAt: string;
  itemCount: number;
  items: TranscriptItem[];
}
export function formatTime(raw: string): string {
  const match = /^(?:(\d{2,}):)?(\d{2}):(\d{2})(?:[.,]\d{1,3})?$/.exec(
    raw.trim(),
  );
  if (!match || Number(match[2]) > 59 || Number(match[3]) > 59)
    throw new Error("INVALID_TIME");
  const hours = Number(match[1] ?? 0);
  return `${hours ? `${String(hours).padStart(2, "0")}:` : ""}${match[2]}:${match[3]}`;
}
/**
 * Drop tags in linear time. A `<` with no `>` after it makes the pattern rescan
 * to the end from every `<`, so only the part up to the last `>` is matched.
 */
function stripTags(raw: string): string {
  const spaced = raw.replace(/<br\s*(?:\/\s*)?>/gi, " ");
  const end = spaced.lastIndexOf(">") + 1;
  return spaced.slice(0, end).replace(/<[^>]*>/g, "") + spaced.slice(end);
}
export function cleanText(raw: string): string {
  return stripTags(raw)
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-f]+);/gi, (entity) => {
      const code = entity.slice(1, -1).toLowerCase();
      if (code.startsWith("#")) {
        const value = code.startsWith("#x")
          ? parseInt(code.slice(2), 16)
          : Number(code.slice(1));
        return value > 0 && value <= 0x10ffff
          ? String.fromCodePoint(value)
          : entity;
      }
      return (
        (
          {
            amp: "&",
            lt: "<",
            gt: ">",
            quot: '"',
            apos: "'",
            nbsp: " ",
          } as Record<string, string>
        )[code] ?? entity
      );
    })
    .replace(/\s+/g, " ")
    .trim();
}
export function normalizeItems(input: unknown): TranscriptItem[] {
  if (!Array.isArray(input) || input.length > 20000) throw new Error("LIMIT");
  let size = 0;
  return input.map((item: unknown, index) => {
    if (!item || typeof item !== "object") throw new Error("INVALID_CAPTION");
    const row = item as Record<string, unknown>;
    if (typeof row.time !== "string" || typeof row.text !== "string")
      throw new Error("INVALID_CAPTION");
    // DOM textContent is already decoded; do not interpret it as markup.
    const text = row.text.replace(/\s+/g, " ").trim();
    size += text.length;
    if (size > 1000000) throw new Error("LIMIT");
    if (!text) throw new Error("INVALID_CAPTION");
    const time = row.time === "" ? "" : formatTime(row.time);
    return validCueRange(row.startMs, row.endMs)
      ? { index, time, text, startMs: row.startMs as number, endMs: row.endMs as number }
      : { index, time, text };
  });
}
function cueMs(raw: string): number {
  const [seconds = "", ...rest] = raw.split(":").reverse();
  const [minutes = "0", hours = "0"] = rest;
  const [whole = "0", fraction = "0"] = seconds.split(".");
  return (
    ((Number(hours) * 60 + Number(minutes)) * 60 + Number(whole)) * 1000 +
    Number(fraction)
  );
}
/**
 * Timed items as on-video cues, ordered by start. Untimed items, exact repeats
 * and cues too long for the player are dropped.
 */
export function timedCues(items: readonly TranscriptItem[]): CaptionCue[] {
  const seen = new Set<string>();
  const cues: CaptionCue[] = [];
  for (const item of items) {
    if (
      !validCueRange(item.startMs, item.endMs) ||
      !item.text ||
      item.text.length > MAX_CUE_TEXT
    )
      continue;
    const key = JSON.stringify([item.startMs, item.endMs, item.text]);
    if (seen.has(key)) continue;
    seen.add(key);
    cues.push({ start: item.startMs!, end: item.endMs!, text: item.text });
  }
  return cues.sort((a, b) => a.start - b.start || a.end - b.end);
}
export function parseVtt(raw: string): TranscriptItem[] {
  if (raw.length > 1000000) throw new Error("LIMIT");
  const content = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!/^WEBVTT(?:[ \t]|\n|$)/.test(content)) throw new Error("INVALID_VTT");
  const items: { time: string; text: string; startMs: number; endMs: number }[] = [];
  for (const block of content.split(/\n[ \t]*\n/)) {
    const lines = block.split("\n");
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0] ?? "")) continue;
    const at = lines.findIndex((line) => line.includes("-->"));
    if (at < 0) continue;
    if (at > 1) throw new Error("INVALID_VTT");
    const match =
      /^\s*((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})\s+-->\s+((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})(?:\s+.*)?$/.exec(
        lines[at]!,
      );
    if (!match) throw new Error("INVALID_VTT");
    formatTime(match[2]!);
    const text = cleanText(lines.slice(at + 1).join(" "));
    if (text)
      items.push({
        time: formatTime(match[1]!),
        text,
        startMs: cueMs(match[1]!),
        endMs: cueMs(match[2]!),
      });
  }
  return normalizeItems(items);
}
export function transcriptText(value: Transcript): string {
  return (
    value.items
      .map((item) => `${item.time ? item.time + " " : ""}${item.text}`)
      .join("\n") + "\n"
  );
}

/** KU TXT scripts contain wall-clock ranges, not necessarily video-relative times. */
export function parseMediaScript(raw: string): TranscriptItem[] {
  if (raw.length > 1000000) throw new Error("LIMIT");
  const text = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!text || /<(?:!doctype|html|script)\b/i.test(text))
    throw new Error("INVALID_SCRIPT");
  if (/^WEBVTT(?:\s|$)/.test(text)) return parseVtt(text);
  const items: { time: string; text: string }[] = [];
  let current: { time: string; text: string } | undefined;
  for (const line of text.split("\n")) {
    const range =
      /^\s*\[((?:\d{2,}:)?\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*[~–-]\s*((?:\d{2,}:)?\d{2}:\d{2}(?:[.,]\d{1,3})?)\]\s*$/.exec(
        line,
      );
    if (range) {
      if (current?.text.trim()) items.push(current);
      formatTime(range[2]!);
      current = { time: formatTime(range[1]!), text: "" };
    } else if (current) current.text += ` ${line}`;
  }
  if (current?.text.trim()) items.push(current);
  // Untimed scripts remain untimed. Do not invent a 00:00 start.
  return normalizeItems(items.length ? items : [{ time: "", text }]);
}

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return `${hours ? `${String(hours).padStart(2, "0")}:` : ""}${minutes}:${seconds}`;
}

/** Project server segments (ms cues) to display items; reject reversed or out-of-range cues. */
export function projectServerSegments(
  segments: { start_ms: number; end_ms: number; text: string }[],
  durationMs?: number,
): TranscriptItem[] {
  const rows: { time: string; text: string; startMs: number; endMs: number }[] = [];
  let previousStart = -1;
  for (const segment of segments) {
    if (
      !Number.isFinite(segment.start_ms) ||
      !Number.isFinite(segment.end_ms) ||
      segment.start_ms < 0 ||
      segment.end_ms < segment.start_ms ||
      segment.start_ms < previousStart ||
      (Number.isFinite(durationMs) && segment.start_ms > (durationMs as number) + 2000)
    )
      throw new Error("INVALID_TRANSCRIPT");
    previousStart = segment.start_ms;
    const text = segment.text.replace(/\s+/g, " ").trim();
    if (text)
      rows.push({
        time: clock(segment.start_ms),
        text,
        startMs: Math.round(segment.start_ms),
        endMs: Math.round(segment.end_ms),
      });
  }
  return normalizeItems(rows);
}
