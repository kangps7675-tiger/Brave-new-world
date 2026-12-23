import { isStale, isUsableForCard, linkEntry, usableEntries, type LinkChannel, type LinkEntry } from "@/data/koreaLinkMap";
import type { NewsTheater } from "@/lib/news/types";
import { PRESCRIPTIVE, type Confidence } from "./koreaCard";
import { deskStyle } from "@/lib/llm/deskStyle";

/**
 * 사건 하나가 한국에 미치는 외교·경제 파장 — AI 초안을 만들고 검증하는 순수 코드.
 *
 * AI는 사건의 세부를 지어내지 못한다: 사건에 대해서는 제목·출처만 주고, 파장 글은 「한국 연결 지도」 항목(근거 목록)에서만 쓰게 한다.
 * 돌아온 글은 문장마다 검사해서, 근거 번호가 목록에 없거나 문장 속 숫자가 근거 값에 없거나 정책을 권하는 어미가 있으면 그 문장을 버린다.
 * 보도(secondary)만 받치는 판단은 확신도 「높음」이 될 수 없다. 통과한 글도 화면에는 「AI 초안 · 검수 전」으로 나간다.
 */

export type RippleKind = "diplomatic" | "economic";

export type RippleFact = { text: string; refs: string[] };
export type RippleJudgment = { text: string; refs: string[]; confidence: Confidence };
export type RippleLens = {
  kind: RippleKind;
  /** 이 사건이 사실이라고 가정할 때 한국이 먼저 받는 영향(한 줄, 가정 문장) */
  premise: string;
  facts: RippleFact[];
  gain: RippleJudgment | null;
  risk: RippleJudgment | null;
  /** 관측할 수 있는 신호와 확인처 */
  watch: string;
};

export type RippleEvent = {
  id: string;
  title: string;
  source: string;
  link: string;
  theater: NewsTheater;
  pubDate: string;
  summary?: string;
};

export type RippleDraft = {
  eventId: string;
  generatedAt: number;
  model: string;
  lenses: RippleLens[];
  /** 검사에서 버려진 문장 수와 이유 */
  dropped: { count: number; reasons: string[] };
};

const LENS_LABEL: Record<RippleKind, string> = { diplomatic: "외교 파장", economic: "경제 파장" };
export const lensLabel = (k: RippleKind) => LENS_LABEL[k];

/** 전선별로 근거 목록에서 뽑을 채널. 파장 글이 엉뚱한 분야 근거를 끌어오지 못하게 한다 */
const CHANNELS: Record<string, LinkChannel[]> = {
  "middle-east": ["energy", "trade", "sanctions", "diplomacy"],
  "russia-ukraine": ["industry", "trade", "sanctions", "diplomacy", "security"],
  "china-taiwan": ["trade", "industry", "sanctions", "security", "diplomacy"],
  korea: ["security", "diplomacy", "trade", "industry"],
  japan: ["security", "diplomacy", "trade", "industry"],
};
const MAX_CATALOG = 60;

/** 이 사건에 쓸 수 있는 근거 항목들(값·출처가 있고 확인 못 한 항목이 아닌 것). 낡은 항목은 뒤로 보낸다 */
export function catalogFor(theater: NewsTheater, now: number): LinkEntry[] {
  const channels = CHANNELS[theater] ?? ["diplomacy", "trade", "security"];
  const rows = channels.flatMap((c) => usableEntries(c));
  const fresh = rows.filter((e) => !isStale(e, now));
  const stale = rows.filter((e) => isStale(e, now));
  return [...fresh, ...stale].slice(0, MAX_CATALOG);
}

const compact = (v: unknown): string => {
  const s = JSON.stringify(v);
  return s.length > 160 ? s.slice(0, 157) + "…" : s;
};

export function buildRipplePrompt(ev: RippleEvent, catalog: readonly LinkEntry[]): { system: string; user: string } {
  const system = [
    "한국 독자를 위한 지정학 해설 초안을 쓴다. 사건 하나가 한국에 미치는 외교 파장과 경제 파장을 나눠 적고, 초안은 사람이 검수한다.",
    "규칙:",
    "1. 사건 자체의 세부(누가·언제·무엇을·몇 명)를 지어내지 않는다. 사건에 대해 아는 것은 아래 제목·출처가 전부다. 사건이 사실이라고 가정하고 한국에 어떻게 닿을 수 있는지만 쓴다.",
    "2. 사실 문장은 반드시 근거 목록의 항목에서만 쓰고, 문장 속 숫자는 그 항목 값·기간·메모에 있는 것만 쓴다. 근거 번호(id)를 refs에 모두 적는다. 목록에 없는 숫자·사실은 쓰지 않는다.",
    "3. 판단 문장은 얻을 수 있는 것(gain)과 잃을 수 있는 것(risk)을 쌍으로 쓰고 확신도(높음·중간·낮음)를 붙인다. 보도 항목(confidence=secondary)만 근거로 삼으면 확신도는 중간 이하다.",
    "4. 정책을 권하지 않는다. '~해야 한다', '바람직', '촉구' 같은 표현 금지. 추상적 요약('긴장이 지속된다')도 금지하고, 어떤 경로로 무엇이 달라질 수 있는지 구체적으로 쓴다.",
    "5. 전문용어는 처음 나올 때 괄호로 풀어 쓴다. 독자는 비전문가 성인이다.",
    "6. 외교 파장(diplomatic)과 경제 파장(economic)을 각각 쓴다. 근거가 부족한 쪽은 facts를 비우고 watch만 쓴다.",
    '출력은 JSON 하나만(설명·코드펜스 금지): {"lenses":[{"kind":"diplomatic"|"economic","premise":"가정 한 줄","facts":[{"text":"","refs":["id"]}],"gain":{"text":"","refs":["id"],"confidence":"중간"}|null,"risk":{"text":"","refs":["id"],"confidence":"낮음"}|null,"watch":"관측 신호와 확인처"}]}',
    deskStyle("ko"),
  ].join("\n");

  const rows = catalog.map(
    (e) => `${e.id} | ${e.labelKo} | 값 ${compact(e.value)} ${e.unit} | 기간 ${e.asOf} | ${e.confidence === "verified" ? "공식" : "보도"} | ${e.note.slice(0, 140)}`,
  );
  const user = [
    `사건(보도 제목·출처만 주어진다): ${ev.title}`,
    `출처: ${ev.source} · 발행 ${ev.pubDate} · 전선 ${ev.theater}`,
    ev.summary ? `보도 요약: ${ev.summary.slice(0, 300)}` : "",
    "",
    "근거 목록(id | 이름 | 값 | 기간 | 등급 | 메모):",
    ...rows,
  ].join("\n");
  return { system, user };
}

const digits = (s: string) => s.replace(/[.,]/g, "");
const numbersIn = (s: string) => (s.match(/\d[\d.,]*\d|\d/g) ?? []).map(digits);
const haystack = (e: LinkEntry) => digits(`${JSON.stringify(e.value)} ${e.asOf} ${e.labelKo} ${e.note}`);

function refsOk(refs: unknown, allowed: Set<string>): refs is string[] {
  return Array.isArray(refs) && refs.length > 0 && refs.every((r) => typeof r === "string" && allowed.has(r) && isUsableForCard(linkEntry(r)!));
}
function numbersGrounded(text: string, refs: string[]): boolean {
  const hay = refs.map((r) => haystack(linkEntry(r)!)).join(" | ");
  return numbersIn(text).every((n) => hay.includes(n));
}
function onlySecondary(refs: string[]): boolean {
  return refs.every((r) => linkEntry(r)?.confidence === "secondary");
}
const CONF: Confidence[] = ["높음", "중간", "낮음"];

/** AI 응답(JSON 글)을 검사해 초안으로 만든다. 검사를 못 넘은 문장은 버리고 이유를 센다. 쓸 수 있는 파장이 하나도 없으면 null */
export function parseRipple(raw: string, ev: RippleEvent, catalog: readonly LinkEntry[], now: number, model = "unknown"): RippleDraft | null {
  const body = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let obj: unknown;
  try {
    obj = JSON.parse(body);
  } catch {
    return null;
  }
  const lensesRaw = (obj as { lenses?: unknown })?.lenses;
  if (!Array.isArray(lensesRaw)) return null;

  const allowed = new Set(catalog.map((e) => e.id));
  const reasons: string[] = [];
  const drop = (why: string) => reasons.push(why);
  const str = (v: unknown, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  const judgment = (j: unknown, label: string): RippleJudgment | null => {
    const o = j as Partial<RippleJudgment> | null;
    if (!o || typeof o !== "object") return null;
    const text = str(o.text);
    if (!text) return null;
    if (PRESCRIPTIVE.test(text)) return drop(`${label}: 정책 처방 어미`), null;
    if (!refsOk(o.refs, allowed)) return drop(`${label}: 근거 번호 없음·목록 밖`), null;
    if (!numbersGrounded(text, o.refs)) return drop(`${label}: 근거에 없는 숫자`), null;
    let confidence = CONF.includes(o.confidence as Confidence) ? (o.confidence as Confidence) : "낮음";
    if (confidence === "높음" && onlySecondary(o.refs)) confidence = "중간";
    return { text, refs: o.refs, confidence };
  };

  const lenses: RippleLens[] = [];
  for (const l of lensesRaw) {
    const o = l as Record<string, unknown>;
    if (o?.kind !== "diplomatic" && o?.kind !== "economic") continue;
    if (lenses.some((x) => x.kind === o.kind)) continue;
    const facts: RippleFact[] = [];
    for (const f of Array.isArray(o.facts) ? o.facts : []) {
      const fo = f as Partial<RippleFact>;
      const text = str(fo?.text);
      if (!text) continue;
      if (PRESCRIPTIVE.test(text)) { drop("사실: 정책 처방 어미"); continue; }
      if (!refsOk(fo.refs, allowed)) { drop("사실: 근거 번호 없음·목록 밖"); continue; }
      if (!numbersGrounded(text, fo.refs)) { drop("사실: 근거에 없는 숫자"); continue; }
      facts.push({ text, refs: fo.refs });
    }
    const gain = judgment(o.gain, "얻는 것");
    const risk = judgment(o.risk, "잃는 것");
    const watch = str(o.watch, 300);
    const premise = str(o.premise, 200);
    // 사실도 판단도 못 남은 파장은 보여 줄 근거가 없으므로 뺀다
    if (facts.length === 0 && !gain && !risk) { drop(`${o.kind}: 남은 문장 없음`); continue; }
    if (PRESCRIPTIVE.test(premise) || PRESCRIPTIVE.test(watch)) { drop(`${o.kind}: 가정·신호에 정책 처방 어미`); continue; }
    lenses.push({ kind: o.kind, premise, facts, gain, risk, watch });
  }
  if (lenses.length === 0) return null;
  return { eventId: ev.id, generatedAt: now, model, lenses, dropped: { count: reasons.length, reasons: [...new Set(reasons)] } };
}

/** 초안이 기댄 모든 근거 번호(중복 없이, 처음 나온 순서) */
export function rippleRefs(d: RippleDraft): string[] {
  const ids: string[] = [];
  for (const l of d.lenses) for (const s of [...l.facts, l.gain, l.risk]) if (s) for (const r of s.refs) if (!ids.includes(r)) ids.push(r);
  return ids;
}
