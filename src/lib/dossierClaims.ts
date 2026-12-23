/**
 * 양피지 사건 파일 — 카니우 공개 검증 카드 형식의 쟁점별 검증표.
 *
 * 한 사건을 「검증 대상 주장 → 01~06 쟁점 → 다음 확인 지점 → 근거 결론」으로 나눈다.
 * 이 파일은 두 가지를 만든다.
 *  1. 규칙 기반 표(`buildRuleBasedClaimMatrix`) — 받아 둔 자료만으로 즉시. 자료가 없는 축은
 *     지우지 않고 `no_data` 빈 칸으로 남긴다.
 *  2. Claude 응답 검증(`parseClaimMatrix`) — 모델이 돌려준 JSON을 그대로 믿지 않고
 *     행 수·번호·상태·길이를 다시 세고, 결론의 숫자는 행에서 다시 계산한다.
 *
 * 원칙: 없는 것을 만들지 않는다. 요청에 없는 출처·수치·기관은 표에 들어오지 못한다.
 * 이 파일은 순수 함수만 둔다(네트워크·React·Next 의존 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import { sanitizeGroundedText } from "@/lib/aiGroundingGuard";
import { stripRawUrls } from "@/lib/parchmentText";
import { stackSourceName } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { ACTOR_OF_ISSUER, type RelatedArticle } from "@/lib/officialDocs/match";
import { PARTY_ONLY_LABEL, partyOnlyDocs, partyStatementOf } from "@/lib/officialDocs/partyStatements";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import { FIRMS_RADIUS_KM, NAVAREA_RADIUS_KM } from "@/lib/dossierSignals";
import { issuerNames } from "@/lib/dossier/build";
import { actorsOf } from "@/lib/news/eventScenarios";
import { ACTOR_LABELS, dossierEventText } from "@/lib/dossierContext";

/* ── 구조 ─────────────────────────────────────────────────────── */

/**
 * 한 칸의 상태. 카드의 세 단어를 그대로 쓴다.
 *  - confirmed: 1차·공식 출처가 직접 확인
 *  - likely:    단일 매체·정황·간접 관측뿐
 *  - no_data:   공개 자료에서 찾지 못함 (없다는 뜻이 아니라 아직 못 찾았다는 뜻)
 */
export type ClaimRowStatus = "confirmed" | "likely" | "no_data";

export const CLAIM_ROW_STATUSES: readonly ClaimRowStatus[] = ["confirmed", "likely", "no_data"];

export const CLAIM_ROW_STATUS_LABEL: Record<ClaimRowStatus, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  no_data: { ko: "자료 없음", en: "No data" },
};

/** 자료가 0건인 칸에 쓰는 한 줄 — 빈 칸을 숨기지 않고 이 문장으로 남긴다. */
export const NO_DATA_PREFIX = { ko: "자료 없음 · ", en: "No data · " } as const;
/** 원문 보관함 탭이 비었을 때의 기준 문장. */
export const NO_DATA_OFFICIAL_LINE = {
  ko: "자료 없음 · 현재 수집된 공식 자료 없음",
  en: "No data · no official material collected yet",
} as const;

export type ClaimMatrixRow = {
  /** "01" … "06" — 카드의 행 번호 */
  n: string;
  /** 그 행이 확인하는 쟁점 한 줄 */
  claim: string;
  /** 어떤 종류의 출처로 확인하는가 */
  sourceType: string;
  status: ClaimRowStatus;
  /** 무엇을 보여주나 — 자료가 없으면 "자료 없음 · …"으로 시작한다 */
  summary: string;
  /** 교전국·당사자 성명만 있어 확인(confirmed)으로 올리지 않은 칸 */
  partyOnly?: boolean;
};

export type ClaimNextCheck = {
  /** 확인할 것 */
  label: string;
  /** 어디서/무엇으로 */
  target: string;
  /** 지금 상태 — "아직 없음" / "직접 확인" 등 */
  statusText: string;
};

export type ClaimConclusion = {
  confirmedCount: number;
  likelyCount: number;
  noDataCount: number;
  summary: string;
};

export type ClaimMatrix = {
  targetClaim: {
    /** 검증 대상 주장 한 줄 */
    claim: string;
    /** 짧은 맥락 — 이 표가 무엇을 어떻게 나눴는지 */
    context: string;
  };
  rows: ClaimMatrixRow[];
  nextChecks: ClaimNextCheck[];
  conclusion: ClaimConclusion;
  /** 당사자별 의중과 다음 움직임 — 없으면 빈 배열(그 칸을 그리지 않는다) */
  actors: ClaimActor[];
};

/**
 * 한 당사자의 두 문장이 무엇에 기대고 있는가.
 *  - official: 당사자 자신의 발표나 공식 문서에 적혀 있다
 *  - reported: 언론 보도로 전해졌다
 *  - inference: 공개 자료를 우리가 읽은 해석이다(발표에 없는 동기를 단정하지 않는다)
 *  - none: 이유를 밝힌 자료가 아직 없다
 */
export type ClaimActorBasis = "official" | "reported" | "inference" | "none";

export const CLAIM_ACTOR_BASISES: readonly ClaimActorBasis[] = ["official", "reported", "inference", "none"];

export const CLAIM_ACTOR_BASIS_LABEL: Record<ClaimActorBasis, { ko: string; en: string }> = {
  official: { ko: "당사자 발표", en: "Their own statement" },
  reported: { ko: "보도", en: "Press report" },
  inference: { ko: "우리 해석", en: "Our reading" },
  none: { ko: "자료 없음", en: "No material" },
};

/** 사건에서 행동한 한 당사자(국가·기관·무장단체) */
export type ClaimActor = {
  name: string;
  /** 왜 지금 이 행동을 했는지 */
  why: string;
  /** 최근 움직임과 다음으로 노리는 선 */
  moves: string;
  basis: ClaimActorBasis;
};

export const CLAIM_ROWS_MIN = 3;
export const CLAIM_ROWS_MAX = 6;
export const CLAIM_NEXT_MIN = 1;
export const CLAIM_NEXT_MAX = 3;
/** 당사자 칸은 둘에서 셋. 하나면 "동향"이라 부를 수 없고, 넷을 넘으면 표가 아니라 기사가 된다. */
export const CLAIM_ACTORS_MIN = 2;
export const CLAIM_ACTORS_MAX = 3;

/** 글자 수 상한 — 프롬프트·화면·캐시가 같은 값을 쓴다. */
export const CLAIM_TEXT_MAX = {
  claim: 160,
  context: 300,
  rowClaim: 90,
  sourceType: 46,
  rowSummary: 340,
  nextLabel: 60,
  nextTarget: 90,
  nextStatus: 40,
  conclusion: 420,
  actorName: 40,
  actorWhy: 220,
  actorMoves: 200,
} as const;

/* ── 도우미 ───────────────────────────────────────────────────── */

function clean(text: string | null | undefined, max: number): string {
  const t = (text ?? "")
    // 모델이 마크다운 강조·링크를 섞어 보내면 글자로 남는다 — 표에는 글자만 놓는다
    .replace(/\*\*|__|`/g, "")
    .replace(/\[([^\]]*)\]\((?:[^)]*)\)/g, "$1")
    // 엠대시로 문장을 끊는 습관은 받지 않는다. 쉼표로 바꿔 종이 위 문장으로 만든다.
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // 양피지 표·제목에 생 URL 글자가 남지 않게 한다 — 주소는 링크 버튼으로만 연다
  const out = stripRawUrls(t);
  if (!out) return "";
  return out.length <= max ? out : `${out.slice(0, max - 1).trim()}…`;
}

/**
 * AI 문체 표식 — 화면·프롬프트·검사가 같은 목록을 본다.
 *  - em-dash: 문장 중간을 —로 끊었다
 *  - hedge-tag: (추정)처럼 괄호로 판단을 뒤에 붙였다
 *  - contrast-template: "A가 아니라 B다" 꼴 대구
 */
export type AiStyleHit = "em-dash" | "hedge-tag" | "contrast-template";

const AI_STYLE_RULES: Array<{ hit: AiStyleHit; re: RegExp }> = [
  { hit: "em-dash", re: /[—–]/ },
  { hit: "hedge-tag", re: /\((?:추정|추측|전\s*망|예상|관\s*측|inference|speculation|estimated?)\)/i },
  {
    hit: "contrast-template",
    re: /(?:이|가|는|은)\s*아니라\s[^.!?。]{1,40}(?:이다|입니다|것이다|[가-힣]다)|\bnot\s+(?:a|an|the)?\s*\w+\s+but\b|\brather than\b/i,
  },
];

/** 글에 섞인 AI 문체 표식. 비어 있으면 그 문장은 그대로 쓸 수 있다. */
export function aiStyleHits(text: string): AiStyleHit[] {
  const hits: AiStyleHit[] = [];
  for (const rule of AI_STYLE_RULES) if (rule.re.test(text)) hits.push(rule.hit);
  return hits;
}

function noData(lang: "ko" | "en", rest: string): string {
  return `${NO_DATA_PREFIX[lang]}${rest}`;
}

/** 출처가 쓴 첫 문장 — 카드의 「검증 대상 주장」 한 줄. */
export function targetClaimText(item: StackItem): string {
  const raw =
    item.liveua?.bodyKo?.trim() ||
    item.liveua?.body?.trim() ||
    item.detail?.trim() ||
    item.title;
  const flat = raw.replace(/\s+/g, " ").trim();
  const m = /^(.{12,160}?[.!?。])(?:\s|$)/.exec(flat);
  return clean(m ? m[1] : flat, CLAIM_TEXT_MAX.claim);
}

function kmText(km: number, lang: "ko" | "en"): string {
  const rounded = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return lang === "en" ? `${rounded} km` : `${rounded}km`;
}

/* ── 규칙 기반 표 ─────────────────────────────────────────────── */

export type RuleClaimMatrixArgs = {
  item: StackItem;
  /** 판정(독립 매체 수)과 같은 사건 기사 목록 */
  verdict: Pick<FlashVerdictInfo, "verdict" | "independentCount" | "sources" | "partyOnly">;
  /** 같은 사건을 다룬 기사 — 당사자(tier 3) 기사를 가르는 데 쓴다 */
  articles?: readonly RelatedArticle[];
  /** 이 사건과 맞는 정부 1차 문서 */
  officialDocs?: readonly OfficialDocMeta[];
  /** 지구본이 이미 받아 둔 주변 신호 — 없으면 null */
  dossierSignals?: DossierSignalSet | null;
  en: boolean;
};

/** 기본 축 다섯 — 카드의 01~05. Claude가 6번째를 더하거나 문장을 다듬는다. */
export const RULE_CLAIM_AXES = {
  cross: { ko: "사건 교차 보도", en: "Cross-reporting" },
  official: { ko: "공식 발표·관보", en: "Official statements · gazettes" },
  parties: { ko: "당사자·반대 측 입장", en: "Both sides' positions" },
  sensors: { ko: "물리·센서 신호 (FIRMS·IODA)", en: "Physical · sensor signals (FIRMS · IODA)" },
  movement: { ko: "항행·공역 통제", en: "Navigation · airspace restrictions" },
} as const;

function crossRow(args: RuleClaimMatrixArgs, lang: "ko" | "en"): ClaimMatrixRow {
  const { verdict } = args;
  const n = verdict.independentCount;
  const sources = verdict.sources.slice(0, 4).join(" · ");
  let status: ClaimRowStatus;
  let summary: string;
  if (verdict.verdict === "confirmed" && n >= 2) {
    status = "confirmed";
    summary =
      lang === "en"
        ? `${n} independent outlets carried the same event${sources ? ` (${sources})` : ""}.`
        : `독립 매체 ${n}곳이 같은 사건을 보도했다${sources ? ` (${sources})` : ""}.`;
  } else if (verdict.verdict === "likely" || n >= 1) {
    status = "likely";
    summary =
      lang === "en"
        ? `Only ${sources || "one outlet"} carried it. No second independent outlet backs it.`
        : `${sources || "한 매체"}만 보도했다. 다른 독립 매체가 받쳐 주지 않는다.`;
  } else {
    status = "no_data";
    const tail = verdict.partyOnly
      ? lang === "en"
        ? " Only a party or state outlet has spoken."
        : " 당사자·국영 발표만 있다."
      : "";
    summary = noData(lang, lang === "en"
      ? `no independent coverage found yet.${tail}`
      : `독립 매체 보도를 찾지 못했다.${tail}`);
  }
  return {
    n: "01",
    claim: RULE_CLAIM_AXES.cross[lang],
    sourceType: lang === "en" ? "Cross-reporting · independent outlets" : "교차 보도 · 독립 매체",
    status,
    summary,
  };
}

function officialRow(args: RuleClaimMatrixArgs & { officialDocs?: readonly OfficialDocMeta[] }, lang: "ko" | "en"): ClaimMatrixRow {
  const docs = args.officialDocs ?? [];
  const row: ClaimMatrixRow = {
    n: "02",
    claim: RULE_CLAIM_AXES.official[lang],
    sourceType: lang === "en" ? "Official document · gazette · PDF" : "공식 문서 · 관보 · PDF",
    status: "no_data",
    summary: "",
  };
  if (docs.length === 0) {
    row.summary = noData(
      lang,
      lang === "en"
        ? "no gazette, statement or PDF we hold matches this event."
        : "현재 수집된 공식 관보·정부 발표가 없다.",
    );
    return row;
  }
  const first = docs[0];
  const named = `${issuerNames(first, lang === "en")}, ${clean(first.title, 90)}${
    first.publishedAt ? ` (${clean(first.publishedAt, 20)})` : ""
  }`;
  const more = docs.length > 1 ? (lang === "en" ? ` +${docs.length - 1} more` : ` 외 ${docs.length - 1}건`) : "";
  // 발언·논평만 있으면 문서가 확인한 것으로 올리지 않는다
  // 교전국·당사자(러시아 국방부·중국 국방부·IRGC·후티·북한·헤즈볼라/하마스·우크라이나·쿠바·베네수엘라 등) 성명은
  // 그쪽이 그렇게 말했다는 것뿐이다 — 독립 Tier 1 교차확인이나 물리 센서 근거가 붙기 전에는 확인으로 올리지 않는다.
  const partyOnly = partyOnlyDocs(docs.map((d) => ({ url: d.sourceUrl })));
  const firm = docs.some((d) => d.weight !== "remarks" && partyStatementOf({ url: d.sourceUrl }) === null);
  row.status = firm ? "confirmed" : "likely";
  if (partyOnly) row.partyOnly = true;
  row.summary = partyOnly
    ? lang === "en"
      ? `${PARTY_ONLY_LABEL.en} — ${docs.length} statement(s) collected: ${named}${more}. Not raised to confirmed without an independent cross-check.`
      : `${PARTY_ONLY_LABEL.ko} — 성명 ${docs.length}건을 받아 뒀다: ${named}${more}. 독립 교차확인 전에는 확인으로 올리지 않는다.`
    : lang === "en"
      ? `${docs.length} official document(s) collected: ${named}${more}.`
      : `공식 문서 ${docs.length}건을 받아 뒀다: ${named}${more}.`;
  return row;
}

function partiesRow(args: RuleClaimMatrixArgs, lang: "ko" | "en"): ClaimMatrixRow {
  const articles = args.articles ?? [];
  const party = articles.filter((a) => a.tier === 3);
  const other = articles.filter((a) => a.tier !== 3);
  const row: ClaimMatrixRow = {
    n: "03",
    claim: RULE_CLAIM_AXES.parties[lang],
    sourceType: lang === "en" ? "Statements · party outlets" : "당사자 발표 · 국영 매체",
    status: "no_data",
    summary: "",
  };
  if (party.length > 0 && other.length > 0) {
    row.status = "likely";
    row.summary =
      lang === "en"
        ? `Both sides appear in coverage (${party.length} party / ${other.length} other). Neither side's full official text is collected.`
        : `양측 발언이 보도에 나온다(당사자 ${party.length}건 / 그 밖 ${other.length}건). 어느 쪽도 공식 전문은 없다.`;
  } else if (party.length > 0) {
    row.summary = noData(
      lang,
      lang === "en"
        ? "only a party or state outlet has spoken; no opposing side's position is collected."
        : "발신·당사자 측 보도만 있다. 반대 측 공식 입장은 없다.",
    );
  } else if (other.length > 0) {
    row.summary = noData(
      lang,
      lang === "en"
        ? "no statement from the party itself; only reporters' accounts are collected."
        : "매체 보도만 있다. 당사자 측 공식 발표가 없다.",
    );
  } else {
    row.summary = noData(
      lang,
      lang === "en"
        ? "no official position from either side is collected."
        : "어느 쪽의 공식 입장도 없다.",
    );
  }
  return row;
}

function sensorsRow(args: RuleClaimMatrixArgs, lang: "ko" | "en"): ClaimMatrixRow {
  const signals = args.dossierSignals ?? null;
  const row: ClaimMatrixRow = {
    n: "04",
    claim: RULE_CLAIM_AXES.sensors[lang],
    sourceType: lang === "en" ? "Satellite · network telemetry" : "위성 · 네트워크 관측",
    status: "no_data",
    summary: "",
  };
  const loaded = signals?.loaded;
  if (!signals || (!loaded?.fires && !loaded?.outages)) {
    row.summary = noData(
      lang,
      lang === "en" ? "fire and network signal data has not loaded yet." : "화재·네트워크 신호 자료를 받지 못했다.",
    );
    return row;
  }
  if (signals.matched && (signals.heat || signals.outages.length > 0)) {
    row.status = "likely";
    const bits: string[] = [];
    if (signals.heat) {
      bits.push(
        lang === "en"
          ? `${signals.heat.count} heat detection(s) within ${signals.heat.radiusKm} km, nearest ${kmText(signals.heat.nearestKm, lang)}`
          : `반경 ${signals.heat.radiusKm}km 내 위성 열원 ${signals.heat.count}건(가장 가까운 ${kmText(signals.heat.nearestKm, lang)})`,
      );
    }
    if (signals.outages.length > 0) {
      const names = signals.outages.slice(0, 2).map((o) => o.countryLabel).join(", ");
      bits.push(lang === "en" ? `${signals.outages.length} IODA signal(s) (${names})` : `IODA 장애 신호 ${signals.outages.length}건(${names})`);
    }
    row.summary =
      lang === "en"
        ? `${bits.join("; ")}. These are observations at the same place and time, not a cause.`
        : `${bits.join(" · ")}. 같은 자리·같은 때의 관측일 뿐, 원인은 아니다.`;
    return row;
  }
  const emptyBits: string[] = [];
  if (loaded.fires) {
    emptyBits.push(lang === "en" ? `0 heat detections within ${FIRMS_RADIUS_KM} km` : `반경 ${FIRMS_RADIUS_KM}km 내 열원 0건`);
  }
  if (loaded.outages) {
    emptyBits.push(lang === "en" ? "0 IODA outage signals" : "IODA 장애 신호 0건");
  }
  row.summary = noData(
    lang,
    lang === "en"
      ? `${emptyBits.join("; ")}. No matching observation.`
      : `${emptyBits.join(" · ")}. 겹치는 관측이 없다.`,
  );
  return row;
}

function movementRow(args: RuleClaimMatrixArgs, lang: "ko" | "en"): ClaimMatrixRow {
  const signals = args.dossierSignals ?? null;
  const row: ClaimMatrixRow = {
    n: "05",
    claim: RULE_CLAIM_AXES.movement[lang],
    sourceType: lang === "en" ? "NAVAREA · airspace notices" : "항행경보 · 공역 통제",
    status: "no_data",
    summary: "",
  };
  if (signals && signals.navarea.length > 0) {
    row.status = "likely";
    const nearest = signals.navarea[0];
    const where = nearest.inside
      ? lang === "en"
        ? "inside the warning area"
        : "경보 면 안"
      : kmText(nearest.km, lang);
    row.summary =
      lang === "en"
        ? `${signals.navarea.length} navigational warning(s) in force nearby (${where}${nearest.date ? `, ${nearest.date}` : ""}). That it is in force now says nothing about the cause.`
        : `주변에 발효 중인 항행경보 ${signals.navarea.length}건(${where}${nearest.date ? `, ${nearest.date}` : ""}). 발효 중이라는 사실이 원인을 말하지는 않는다.`;
    return row;
  }
  if (signals?.loaded.navarea) {
    row.summary = noData(
      lang,
      lang === "en"
        ? `no navigational warning in force within ${NAVAREA_RADIUS_KM} km. No airspace (NOTAM) notice is attached to this file.`
        : `반경 ${NAVAREA_RADIUS_KM}km 안에 발효 중인 항행경보가 없다. 공역(NOTAM) 통제 자료도 이 파일에 붙어 있지 않다.`,
    );
    return row;
  }
  row.summary = noData(
    lang,
    lang === "en"
      ? "navigation and airspace restriction data has not loaded yet."
      : "항행경보·공역 통제 자료를 받지 못했다.",
  );
  return row;
}

/**
 * 규칙 기반 당사자 칸 — 클로드 응답이 오기 전과 실패했을 때 이 칸을 채운다.
 *
 * 규칙은 의중을 읽지 않는다. 받아 둔 자료에서 "이 당사자가 직접 한 말"과 "아직 없는 것"만 적는다.
 * 없는 동기를 추정하지 않는 것이 이 폴백의 목적이다. 해석은 클로드 응답(actors)이 맡는다.
 */
function buildRuleActors(args: RuleClaimMatrixArgs, lang: "ko" | "en"): ClaimActor[] {
  const ids = actorsOf(dossierEventText(args.item)).slice(0, CLAIM_ACTORS_MAX);
  const docs = args.officialDocs ?? [];
  const articles = args.articles ?? [];
  const out: ClaimActor[] = [];

  for (const id of ids) {
    const name = ACTOR_LABELS[id] ? (lang === "en" ? ACTOR_LABELS[id].en : ACTOR_LABELS[id].ko) : id;
    const doc = docs.find((row) => row.issuerIds.some((issuer) => ACTOR_OF_ISSUER[issuer] === id));
    if (doc) {
      const detail = doc.summary ? clean(doc.summary, 150) : clean(doc.title, 120);
      out.push({
        name,
        why:
          lang === "en"
            ? `This side put its position in an official document. What it says: ${detail}`
            : `공식 문서에서 이 사건을 다뤘습니다. 문서가 밝힌 것: ${detail}`,
        moves:
          lang === "en"
            ? `Later statements and updated documents from ${name} are the next checkpoint.`
            : `${name}의 후속 발표와 문서 갱신이 다음 확인 지점입니다.`,
        basis: "official",
      });
      continue;
    }

    const party = articles.find((row) => row.tier === 3 && actorsOf(row.title).includes(id));
    if (party) {
      out.push({
        name,
        why:
          lang === "en"
            ? `Its own outlet carried the event. Headline: ${clean(party.title, 110)}`
            : `당사자 매체가 이 사건을 보도했습니다. 제목: ${clean(party.title, 110)}`,
        moves:
          lang === "en"
            ? `The official text behind ${name}'s report is the next checkpoint.`
            : `${name} 정부가 낸 발표 원문이 다음 확인 지점입니다.`,
        basis: "reported",
      });
      continue;
    }

    out.push({
      name,
      why:
        lang === "en"
          ? "Nothing public explains the move yet."
          : "이유를 밝힌 발표나 문서가 아직 없습니다.",
      moves:
        lang === "en"
          ? `A statement from ${name}'s government or military is the next checkpoint.`
          : `${name} 정부·군 발표가 다음 확인 지점입니다.`,
      basis: "none",
    });
  }

  return out;
}

function nextChecks(args: RuleClaimMatrixArgs, lang: "ko" | "en"): ClaimNextCheck[] {
  const { verdict } = args;
  const docs = args.officialDocs ?? [];
  const signals = args.dossierSignals ?? null;
  const out: ClaimNextCheck[] = [];
  const notYet = lang === "en" ? "not collected" : "아직 없음";
  if (docs.length === 0) {
    out.push({
      label: lang === "en" ? "Official statement · gazette" : "공식 발표·관보",
      target: lang === "en" ? "issuing government · body" : "발행 정부·기관 원문",
      statusText: notYet,
    });
  }
  if (!signals?.matched) {
    out.push({
      label: lang === "en" ? "On-site sensors · satellites" : "현장 센서·위성",
      target: lang === "en" ? `FIRMS heat · SAR change within ${FIRMS_RADIUS_KM} km` : `반경 ${FIRMS_RADIUS_KM}km FIRMS 열원 · SAR 변화`,
      statusText: notYet,
    });
  }
  if (verdict.independentCount < 2) {
    out.push({
      label: lang === "en" ? "A second independent outlet" : "독립 매체 추가 보도",
      target: lang === "en" ? "another outlet on the same event" : "같은 사건을 다룬 다른 매체",
      statusText: notYet,
    });
  }
  if (verdict.partyOnly) {
    out.push({
      label: lang === "en" ? "The opposing side's position" : "반대 측 입장",
      target: lang === "en" ? "party statement · official text" : "당사자·상대 측 공식 전문",
      statusText: notYet,
    });
  }
  if (out.length === 0) {
    out.push({
      label: lang === "en" ? "The source post itself" : "출처 게시물 원문",
      target: stackSourceName(args.item),
      statusText: lang === "en" ? "check directly" : "직접 확인",
    });
  }
  return out.slice(0, CLAIM_NEXT_MAX);
}

export function claimRowCounts(rows: readonly ClaimMatrixRow[]): Omit<ClaimConclusion, "summary"> {
  let confirmedCount = 0;
  let likelyCount = 0;
  let noDataCount = 0;
  for (const row of rows) {
    if (row.status === "confirmed") confirmedCount += 1;
    else if (row.status === "likely") likelyCount += 1;
    else noDataCount += 1;
  }
  return { confirmedCount, likelyCount, noDataCount };
}

function conclusionOf(rows: readonly ClaimMatrixRow[], lang: "ko" | "en"): ClaimConclusion {
  const { confirmedCount, likelyCount, noDataCount } = claimRowCounts(rows);
  const bits: string[] = [];
  if (lang === "en") {
    bits.push(
      confirmedCount === 0
        ? "No row is confirmed. No first-hand official record and no independent cross-report."
        : "Confirmed rows rest on a first-hand official record or two independent outlets.",
    );
    if (noDataCount > 0) {
      bits.push("An empty cell means we have not found it, not that it does not exist.");
    }
  } else {
    bits.push(
      confirmedCount === 0
        ? "확인 0칸. 1차 공식 기록도, 독립 매체 교차 보도도 없다."
        : "확인 칸은 1차 공식 기록이나 독립 매체 두 곳이 받쳐 준 것이다.",
    );
    if (noDataCount > 0) {
      bits.push("빈 칸은 아직 찾지 못했다는 뜻이다.");
    }
  }
  return {
    confirmedCount,
    likelyCount,
    noDataCount,
    summary: clean(bits.join(" "), CLAIM_TEXT_MAX.conclusion),
  };
}

/**
 * 규칙 기반 쟁점 표 — 네트워크 없이 지금 바로.
 * 다섯 축을 항상 만들고, 자료가 없는 축도 `no_data` 빈 칸으로 남긴다.
 */
export function buildRuleBasedClaimMatrix(args: RuleClaimMatrixArgs): ClaimMatrix {
  const lang: "ko" | "en" = args.en ? "en" : "ko";
  const rows: ClaimMatrixRow[] = [
    crossRow(args, lang),
    officialRow(args, lang),
    partiesRow(args, lang),
    sensorsRow(args, lang),
    movementRow(args, lang),
  ];
  return {
    targetClaim: {
      claim: targetClaimText(args.item),
      context:
        lang === "en"
          ? "Shortened from the source's own sentence. Each row is a check state built only from the material we hold."
          : "출처가 쓴 문장을 줄였다. 각 줄은 받아 둔 자료만으로 매긴 확인 상태다.",
    },
    rows,
    nextChecks: nextChecks(args, lang),
    conclusion: conclusionOf(rows, lang),
    actors: buildRuleActors(args, lang),
  };
}

/**
 * 모델이 돌려준 표에 같은 문을 건다 — 맞는 공식 문서가 모두 교전국·당사자 성명뿐이면
 * 「공식 발표」 칸을 확인(`confirmed`)에서 유력(`likely`)으로 내리고 「당사자/교전국 성명 · 독립 교차확인 대기」를 붙인다.
 * 확인 칸은 독립 Tier 1 교차 보도나 물리 센서 근거가 있을 때만 남는다.
 */
export function applyPartyGateToClaimMatrix(
  matrix: ClaimMatrix,
  docs: readonly Pick<OfficialDocMeta, "sourceUrl">[],
  lang: "ko" | "en",
): ClaimMatrix {
  if (!partyOnlyDocs(docs.map((d) => ({ url: d.sourceUrl })))) return matrix;
  const label = lang === "en" ? PARTY_ONLY_LABEL.en : PARTY_ONLY_LABEL.ko;
  let changed = false;
  const rows = matrix.rows.map((row) => {
    if (row.n !== "02" || row.status !== "confirmed") return row;
    changed = true;
    return {
      ...row,
      status: "likely" as const,
      partyOnly: true,
      summary: row.summary.includes(label) ? row.summary : `${label} — ${row.summary}`,
    };
  });
  if (!changed) return matrix;
  const counts = claimRowCounts(rows);
  return {
    ...matrix,
    rows,
    conclusion: {
      ...counts,
      summary:
        lang === "en"
          ? `${counts.confirmedCount} confirmed row(s), ${counts.likelyCount} likely, ${counts.noDataCount} no data. Party/belligerent statements only are not counted as confirmed.`
          : `확인 ${counts.confirmedCount}칸, 유력 ${counts.likelyCount}칸, 자료 없음 ${counts.noDataCount}칸. 교전국·당사자 성명만 있는 칸은 확인으로 세지 않는다.`,
    },
  };
}

/* ── API 요청 · 응답 ──────────────────────────────────────────── */

export type ClaimFacts = {
  eventId: string;
  lang: "ko" | "en";
  title: string;
  claim: string;
  context: string;
  place: string;
  at: number | null;
  articles: { source: string; title: string; at: number | null; tier: 1 | 2 | 3; label: string | null }[];
  docs: { issuer: string; title: string; date: string; kind: string; summary: string | null }[];
  signals: {
    heat: { count: number; nearestKm: number; nearestAt: number | null; radiusKm: number } | null;
    navarea: { date: string; description: string; km: number }[];
    ioda: { country: string; severity: string; lastSeen: string }[];
    loaded: { fires: boolean; navarea: boolean; outages: boolean };
  } | null;
  /** 규칙 표의 축 — 모델이 같은 순서를 지키도록 함께 보낸다 */
  axes: { n: string; claim: string; sourceType: string; status: ClaimRowStatus }[];
};

export type ClaimMatrixResponse = {
  ok: boolean;
  /** claude = 새로 분해 · cache = 서버 캐시 · rule-fallback = 규칙 표 유지 */
  source: "claude" | "cache" | "rule-fallback";
  /** fallback 이유(짧은 코드만) */
  reason?: string;
  matrix: ClaimMatrix | null;
  model?: string;
};

/** 사건 파일의 근거 보도 상한(`match.ts`의 MAX_ARTICLES=12와 같은 수) — 쟁점 표가 근거를 넓게 받는다 */
const MAX_ARTICLES = 12;
const MAX_DOCS = 6;
const MAX_SIGNALS = 3;

function str(value: unknown, max: number): string {
  return typeof value === "string" ? clean(value, max) : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 화면이 보낸 자료를 API가 받을 수 있는 모양으로 — 여분 필드는 버리고 길이를 자른다. */
export function buildClaimFacts(args: {
  item: StackItem;
  verdict: Pick<FlashVerdictInfo, "verdict" | "independentCount" | "sources" | "partyOnly">;
  articles?: readonly RelatedArticle[];
  officialDocs?: readonly OfficialDocMeta[];
  dossierSignals?: DossierSignalSet | null;
  en: boolean;
  claim: string;
  context: string;
  axes: readonly ClaimMatrixRow[];
}): ClaimFacts {
  const lang: "ko" | "en" = args.en ? "en" : "ko";
  const signals = args.dossierSignals ?? null;
  return {
    eventId: args.item.id,
    lang,
    title: clean(args.item.title, 200),
    claim: clean(args.claim, CLAIM_TEXT_MAX.claim),
    context: clean(args.context, CLAIM_TEXT_MAX.context),
    place: clean(args.item.place, 120),
    at: Number.isFinite(args.item.at) ? args.item.at : null,
    articles: (args.articles ?? []).slice(0, MAX_ARTICLES).map((a) => ({
      source: clean(a.source, 60),
      title: clean(a.title, 160),
      at: Number.isFinite(a.at) ? a.at : null,
      tier: a.tier,
      label: a.label ? clean(a.label, 40) : null,
    })),
    docs: (args.officialDocs ?? []).slice(0, MAX_DOCS).map((d) => ({
      issuer: clean(issuerNames(d, lang === "en"), 80),
      title: clean(d.title, 140),
      date: clean(d.publishedAt, 20),
      kind: clean(d.kind, 30),
      summary: d.summary ? clean(d.summary, 220) : null,
    })),
    signals: signals
      ? {
          heat: signals.heat
            ? {
                count: signals.heat.count,
                nearestKm: signals.heat.nearestKm,
                nearestAt: signals.heat.nearestAt,
                radiusKm: signals.heat.radiusKm,
              }
            : null,
          navarea: signals.navarea.slice(0, MAX_SIGNALS).map((w) => ({
            date: clean(w.date, 20),
            description: clean(w.description, 160),
            km: w.km,
          })),
          ioda: signals.outages.slice(0, MAX_SIGNALS).map((o) => ({
            country: clean(o.countryLabel, 40),
            severity: clean(o.severity, 20),
            lastSeen: clean(o.lastSeenTime, 30),
          })),
          loaded: { ...signals.loaded },
        }
      : null,
    axes: args.axes.slice(0, CLAIM_ROWS_MAX).map((r) => ({
      n: r.n,
      claim: clean(r.claim, CLAIM_TEXT_MAX.rowClaim),
      sourceType: clean(r.sourceType, CLAIM_TEXT_MAX.sourceType),
      status: r.status,
    })),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** API가 받은 본문을 검증한다. `eventId`·`claim`이 없으면 null. */
export function sanitizeClaimFacts(body: unknown): ClaimFacts | null {
  const row = asRecord(body);
  if (!row) return null;
  const eventId = str(row.eventId, 120);
  const claim = str(row.claim, CLAIM_TEXT_MAX.claim);
  if (!eventId || !claim) return null;
  const lang = row.lang === "en" ? "en" : "ko";
  const signalsRow = asRecord(row.signals);
  const heatRow = signalsRow ? asRecord(signalsRow.heat) : null;
  const loadedRow = signalsRow ? asRecord(signalsRow.loaded) : null;
  const articles = Array.isArray(row.articles) ? row.articles : [];
  const docs = Array.isArray(row.docs) ? row.docs : [];
  const axes = Array.isArray(row.axes) ? row.axes : [];
  const sig = (key: string) => {
    const list = signalsRow && Array.isArray(signalsRow[key]) ? (signalsRow[key] as unknown[]) : [];
    return list;
  };
  return {
    eventId,
    lang,
    title: str(row.title, 200),
    claim,
    context: str(row.context, CLAIM_TEXT_MAX.context),
    place: str(row.place, 120),
    at: num(row.at),
    articles: articles.slice(0, MAX_ARTICLES).flatMap((a) => {
      const r = asRecord(a);
      const source = r ? str(r.source, 60) : "";
      const title = r ? str(r.title, 160) : "";
      if (!source && !title) return [];
      const tierRaw = r ? r.tier : 1;
      const tier: 1 | 2 | 3 = tierRaw === 3 ? 3 : tierRaw === 2 ? 2 : 1;
      return [{ source, title, at: r ? num(r.at) : null, tier, label: r ? str(r.label, 40) || null : null }];
    }),
    docs: docs.slice(0, MAX_DOCS).flatMap((d) => {
      const r = asRecord(d);
      const title = r ? str(r.title, 140) : "";
      if (!title) return [];
      return [
        {
          issuer: r ? str(r.issuer, 80) : "",
          title,
          date: r ? str(r.date, 20) : "",
          kind: r ? str(r.kind, 30) : "",
          summary: r ? str(r.summary, 220) || null : null,
        },
      ];
    }),
    signals: signalsRow
      ? {
          heat: heatRow
            ? {
                count: Math.max(0, Math.min(99, num(heatRow.count) ?? 0)),
                nearestKm: Math.max(0, num(heatRow.nearestKm) ?? 0),
                nearestAt: num(heatRow.nearestAt),
                radiusKm: Math.max(1, Math.min(500, num(heatRow.radiusKm) ?? FIRMS_RADIUS_KM)),
              }
            : null,
          navarea: sig("navarea").slice(0, MAX_SIGNALS).flatMap((w) => {
            const r = asRecord(w);
            if (!r) return [];
            return [{ date: str(r.date, 20), description: str(r.description, 160), km: Math.max(0, num(r.km) ?? 0) }];
          }),
          ioda: sig("ioda").slice(0, MAX_SIGNALS).flatMap((o) => {
            const r = asRecord(o);
            if (!r) return [];
            return [{ country: str(r.country, 40), severity: str(r.severity, 20), lastSeen: str(r.lastSeen, 30) }];
          }),
          loaded: {
            fires: Boolean(loadedRow?.fires),
            navarea: Boolean(loadedRow?.navarea),
            outages: Boolean(loadedRow?.outages),
          },
        }
      : null,
    axes: axes.slice(0, CLAIM_ROWS_MAX).flatMap((a) => {
      const r = asRecord(a);
      const claimText = r ? str(r.claim, CLAIM_TEXT_MAX.rowClaim) : "";
      if (!claimText) return [];
      const statusRaw = r?.status;
      const status: ClaimRowStatus =
        statusRaw === "confirmed" || statusRaw === "likely" || statusRaw === "no_data" ? statusRaw : "no_data";
      return [
        {
          n: r ? str(r.n, 2) || "01" : "01",
          claim: claimText,
          sourceType: r ? str(r.sourceType, CLAIM_TEXT_MAX.sourceType) : "",
          status,
        },
      ];
    }),
  };
}

function parseStatus(value: unknown): ClaimRowStatus | null {
  return value === "confirmed" || value === "likely" || value === "no_data" ? value : null;
}

function parseBasis(value: unknown): ClaimActorBasis {
  // 기준을 밝히지 않은 문장은 해석으로 본다. 발표에 없는 동기를 확인된 것으로 올리지 않는다.
  return value === "official" || value === "reported" || value === "inference" || value === "none" ? value : "inference";
}

/**
 * 모델이 돌려준 actors → 당사자 칸.
 * 형식이 어긋난 항목만 버리고 표는 남긴다(당사자 칸 하나 때문에 표 전체를 버리지 않는다).
 * 괄호 꼬리표("(추정)")가 붙은 문장은 버린다. 추정은 basis로만 밝힌다.
 */
function parseActors(raw: unknown): ClaimActor[] {
  if (!Array.isArray(raw)) return [];
  const out: ClaimActor[] = [];
  for (const item of raw.slice(0, CLAIM_ACTORS_MAX)) {
    const row = asRecord(item);
    if (!row) continue;
    const name = str(row.name, CLAIM_TEXT_MAX.actorName);
    const why = str(row.why, CLAIM_TEXT_MAX.actorWhy);
    const moves = str(row.moves, CLAIM_TEXT_MAX.actorMoves);
    if (!name || !why || !moves) continue;
    if (aiStyleHits(`${why} ${moves}`).includes("hedge-tag")) continue;
    out.push({ name, why, moves, basis: parseBasis(row.basis) });
  }
  return out;
}

/**
 * 모델이 돌려준 JSON → 표. 형식이 어긋나면 null(호출부는 규칙 표를 유지한다).
 * 결론의 세 숫자는 모델 값을 믿지 않고 행에서 다시 센다.
 */
export function parseClaimMatrix(raw: unknown, groundingText?: string, lang: "ko" | "en" = "ko"): ClaimMatrix | null {
  const body = asRecord(raw);
  if (!body) return null;
  const target = asRecord(body.targetClaim);
  const claim = target ? str(target.claim, CLAIM_TEXT_MAX.claim) : "";
  if (!claim) return null;
  const context = target ? str(target.context, CLAIM_TEXT_MAX.context) : "";

  const rawRows = Array.isArray(body.rows) ? body.rows : [];
  if (rawRows.length < CLAIM_ROWS_MIN || rawRows.length > CLAIM_ROWS_MAX) return null;
  const rows: ClaimMatrixRow[] = [];
  const seen = new Set<string>();
  for (const item of rawRows) {
    const r = asRecord(item);
    if (!r) return null;
    const n = str(r.n, 2);
    if (!/^\d{2}$/.test(n) || seen.has(n)) return null;
    seen.add(n);
    const rowClaim = str(r.claim, CLAIM_TEXT_MAX.rowClaim);
    const sourceType = str(r.sourceType, CLAIM_TEXT_MAX.sourceType);
    const status = parseStatus(r.status);
    const summary = str(r.summary, CLAIM_TEXT_MAX.rowSummary);
    if (!rowClaim || !sourceType || !status || !summary) return null;
    rows.push({ n, claim: rowClaim, sourceType, status, summary });
  }
  rows.sort((a, b) => a.n.localeCompare(b.n));

  const rawChecks = Array.isArray(body.nextChecks) ? body.nextChecks : [];
  if (rawChecks.length < CLAIM_NEXT_MIN || rawChecks.length > CLAIM_NEXT_MAX) return null;
  const nextChecks: ClaimNextCheck[] = [];
  for (const item of rawChecks) {
    const r = asRecord(item);
    if (!r) return null;
    const label = str(r.label, CLAIM_TEXT_MAX.nextLabel);
    const targetText = str(r.target, CLAIM_TEXT_MAX.nextTarget);
    const statusText = str(r.statusText, CLAIM_TEXT_MAX.nextStatus);
    if (!label || !targetText || !statusText) return null;
    nextChecks.push({ label, target: targetText, statusText });
  }

  const conclusionRow = asRecord(body.conclusion);
  const summary = conclusionRow ? str(conclusionRow.summary, CLAIM_TEXT_MAX.conclusion) : "";
  if (!summary) return null;
  // 상투어가 섞이면 형식 오류로 본다 — 규칙 표가 더 건조하고 정확하다
  const actors = parseActors(body.actors);
  const spoken = [
    claim,
    context,
    summary,
    ...rows.map((r) => `${r.claim} ${r.summary}`),
    ...actors.map((a) => `${a.why} ${a.moves}`),
  ].join(" ");
  if (containsStockPhrase(spoken)) return null;
  const counts = claimRowCounts(rows);

  const matrix: ClaimMatrix = {
    targetClaim: { claim, context },
    rows,
    nextChecks,
    actors,
    conclusion: {
      confirmedCount: counts.confirmedCount,
      likelyCount: counts.likelyCount,
      noDataCount: counts.noDataCount,
      summary,
    },
  };
  // 모델에 건넨 사건 자료 밖의 URL·수치·출처·단정 표현을 출력 직전에 걷어 낸다
  if (groundingText) return groundClaimMatrix(matrix, groundingText, lang);
  return matrix;
}

/** 모델이 쓴 쟁점표의 글을 넘긴 사건 자료에 묶는다. 행·표가 모자라면 null(호출부는 규칙 표를 유지한다). */
function groundClaimMatrix(matrix: ClaimMatrix, sourceText: string, lang: "ko" | "en"): ClaimMatrix | null {
  const clean = (text: string): string => (text ? sanitizeGroundedText(text, { sourceText, lang }).text : "");
  const claim = clean(matrix.targetClaim.claim);
  if (!claim) return null;
  const context = clean(matrix.targetClaim.context);

  const rows = matrix.rows
    .map((row) => ({ ...row, claim: clean(row.claim), summary: clean(row.summary) }))
    .filter((row) => row.claim && row.summary);
  if (rows.length < CLAIM_ROWS_MIN || rows.length > CLAIM_ROWS_MAX) return null;

  const nextChecks = matrix.nextChecks
    .map((row) => ({ label: clean(row.label), target: clean(row.target), statusText: clean(row.statusText) }))
    .filter((row) => row.label && row.target && row.statusText);
  if (nextChecks.length < CLAIM_NEXT_MIN || nextChecks.length > CLAIM_NEXT_MAX) return null;

  const summary = clean(matrix.conclusion.summary);
  if (!summary) return null;

  const actors = matrix.actors
    .map((actor) => ({ ...actor, why: clean(actor.why), moves: clean(actor.moves) }))
    .filter((actor) => actor.why && actor.moves);

  const counts = claimRowCounts(rows);
  return {
    targetClaim: { claim, context },
    rows,
    nextChecks,
    actors,
    conclusion: {
      confirmedCount: counts.confirmedCount,
      likelyCount: counts.likelyCount,
      noDataCount: counts.noDataCount,
      summary,
    },
  };
}

/** 모델 응답에서 JSON 블록만 꺼낸다(코드펜스·앞뒤 설명 허용). */
export function extractJsonBlock(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const body = fenced ? fenced[1] : trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return body.slice(start, end + 1);
}

/** 모델 텍스트 → 검증된 표. 파싱·형식 오류는 모두 null. */
export function parseClaimMatrixText(text: string, groundingText?: string, lang: "ko" | "en" = "ko"): ClaimMatrix | null {
  const block = extractJsonBlock(text);
  if (!block) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(block);
  } catch {
    return null;
  }
  return parseClaimMatrix(raw, groundingText, lang);
}

export type ClaimMatrixSource = "claude" | "cache" | "rule-fallback" | "loading";

/** 머리말 오른쪽의 아주 작은 표기 — "Claude" / "규칙". 그 이상은 각주가 맡는다. */
export function claimMatrixSourceTag(source: ClaimMatrixSource, lang: "ko" | "en"): string {
  if (source === "loading") return lang === "en" ? "summarising…" : "정리 중…";
  if (source === "claude" || source === "cache") return lang === "en" ? "summarised" : "자동 정리";
  return lang === "en" ? "basic" : "기본 정리";
}

/** 표 아래 각주 — 이 표가 어디서 왔는지 한 줄로만. */
export function claimMatrixFootnote(source: ClaimMatrixSource, lang: "ko" | "en"): string {
  if (source === "loading") {
    return lang === "en"
      ? "Still sorting the issues. A basic table stands in for now."
      : "쟁점을 나누는 중입니다. 지금은 기본 표입니다.";
  }
  if (source === "claude" || source === "cache") {
    return lang === "en"
      ? "Sorted from the material in this file. Nothing was added."
      : "이 파일에 모인 자료만으로 정리했습니다. 없는 자료는 더하지 않았습니다.";
  }
  // 기본 경로 — 사건 파일은 LLM을 부르지 않고 받아 둔 자료만 규칙으로 대조한다(2026-12-22).
  return lang === "en"
    ? "No added AI call · rule-based cross-check of the official documents, sensors and reports received"
    : "추가 AI 호출 없음 · 수신된 공식 문서·센서·보도 기준 규칙 대조";
}

/** AI 티 나는 상투어 — 모델 응답에 하나라도 있으면 그 응답을 버리고 규칙 표를 쓴다. */
const STOCK_PHRASES: readonly string[] = [
  "로 보입니다",
  "로 보인다",
  "일 가능성이",
  "가 주목됩니다",
  "주목할 만",
  "주목된다",
  "할 필요가 있",
  "종합적으로 보면",
  "다양한 시각",
  "확인해 볼 필요",
  "확인해볼 필요",
  "시사하는 바가",
  "짐작됩니다",
  "짐작된다",
  "(추정)",
  "(추측)",
  "it appears",
  "it seems",
  "warrants attention",
  "worth noting",
  "various perspectives",
  "needs to be verified",
  "it is important to note",
];

export function containsStockPhrase(text: string): boolean {
  const lower = text.toLowerCase();
  return STOCK_PHRASES.some((phrase) => lower.includes(phrase.toLowerCase()));
}
