/**
 * 시그널 데스크 「국방부」 탭 — 미 국방부 · DVIDS 사령부 · 주요국 국방부/군 공식 발표.
 *
 * - 데이터는 지구본·보고서함이 이미 받아 둔 `/api/official-docs`(`usePolledOfficialDocs`)를 그대로 쓴다.
 *   이 파일은 새 폴링·유료 API를 하나도 만들지 않는다(중복 폴링 0건, 추가 비용 0원).
 * - 국방부/군 문서만 남긴다: 미 국방부(defense.gov·war.gov) · DVIDS · DSCA · 통합사령부/군종/함대 ·
 *   주요국 국방부/합참/방위군 피드. 외교부·국영통신·정상회담 같은 비(非)국방 발표는 뺀다.
 * - 행을 누르면 기존 양피지 A4 원문 창(`OfficialRecordA4Modal`)이 그대로 열리도록
 *   `polledDocToOfficialRecord`로 레코드를 만들어 둔다(3줄 팩트·번역/원문 토글·전문·작전지역 이동 그대로).
 */

import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { classifyMilitaryHardFlashDoc, polledDocToOfficialRecord } from "@/lib/officialDocs/a4AutoPopup";
import { docIssuerName } from "@/lib/officialDocs/issuerDisplay";
import { localizedDoc } from "@/lib/officialDocs/translate";

export const DEFENSE_DESK_GUIDE = {
  ko: "미 국방부 · DVIDS 사령부 · 주요국 국방부/군 공식 발표",
  en: "Official releases from DoD, DVIDS & world defense ministries",
} as const;

export const DEFENSE_DESK_EMPTY = {
  ko: "현재 집계된 국방부·군 공식 발표가 없습니다.",
  en: "No defense ministry or military official releases are currently collected.",
} as const;

/** `OfficialRecordA4Modal`이 읽는 레코드로 옮길 때 붙는 국방부 직통 분류 id */
export const DEFENSE_RECORD_SOURCE_IDS: readonly string[] = ["dod", "dod-contracts", "dsca"];

/* ── 국방부/군 발행처 판별 ────────────────────────────────────────────── */

function hostOf(url: string | null | undefined): string {
  try {
    return new URL(url ?? "").hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 미 국방부·DSCA·DVIDS·통합사령부·군종·함대 + 주요국 국방부/군/합참 공식 호스트.
 * (외교부·국영통신·정부 전체 포털은 여기 넣지 않는다 — 피드 이름까지 함께 맞을 때만 아래에서 통과한다.)
 */
const DEFENSE_HOST_RE = new RegExp(
  [
    // 미 국방부·계약 공고·DSCA·DVIDS
    String.raw`(?:^|\.)(?:war|defense)\.gov$`,
    String.raw`(?:^|\.)dvidshub\.net$`,
    String.raw`(?:^|\.)dsca\.mil$`,
    // 미 통합사령부·우주군·주한/주일미군
    String.raw`(?:^|\.)(?:pacom|eucom|africom|southcom|centcom|cybercom|spacecom|stratcom|northcom|socom|usfk|usfj|spaceforce)\.mil$`,
    // 미 군종
    String.raw`(?:^|\.)(?:navy|af|marines|uscg)\.mil$`,
    // 함대·공군·해병·육군 전진부대
    String.raw`(?:^|\.)(?:c7f|c6f|cusnc|pacaf|usafe|afcent)\.(?:navy|af)\.mil$`,
    String.raw`(?:^|\.)(?:europeafrica|vcorps)\.army\.mil$`,
    String.raw`(?:^|\.)iiimef\.marines\.mil$`,
    // 주요국 국방부·합참·방위군·군사동맹
    String.raw`(?:^|\.)(?:mod\.go\.jp|mod\.gov\.uk|ministryofdefence\.gov\.uk|mnd\.go\.kr|jcs\.mil\.kr|mnd\.gov\.tw|mod\.gov\.cn|mod\.gov\.ua|armyinform\.com\.ua|mod\.gov\.lv|mod\.gov\.in|mod\.mil\.gr|defence\.gov\.au|bmvg\.de|bundeswehr\.de|defensa\.gob\.es|kaitseministeerium\.ee|mil\.ee|defense\.gouv\.fr|difesa\.it|defensie\.nl|forsvarsmakten\.se|mapn\.ro|defmin\.fi|puolustusvoimat\.fi|kam\.lt|idf\.il|mil\.ru|sepahnews\.ir|81\.cn|26sepnews\.net|nato\.int)$`,
  ].join("|"),
  "i",
);

/** 정부·군 도메인이지만 부처가 여럿인 곳 — 피드·기관 이름이 국방부/군일 때만 국방부 탭에 넣는다 */
const DEFENSE_FEED_HOST_RE =
  /(?:^|\.)(?:mil|gov|go\.jp|gov\.uk|gov\.au|gob\.es|gouv\.fr|gov\.cn|gov\.tw|gov\.ua|go\.kr|gov\.in|gov\.lv|gov\.pl|int)$|(?:^|\.)(?:regjeringen\.no|public\.govdelivery\.com|t\.me)$/i;

/** 피드·기관 이름이 국방부/군/합참/사령부/군종인가 — 외교부·국영통신·연방관보 일반 문서는 걸리지 않게 좁게 */
const DEFENSE_SOURCE_TEXT_RE =
  /국방부|방위성|합동참모|합참|사령부|함대|방위군|해병대|해군|공군|육군|해안경비대|혁명수비대|\b(?:Ministry of (?:National )?Defen[cs]e|Department of (?:the )?(?:Defense|War|the Navy|the Air Force|the Army)|(?:Armed|Defence|Defense) Forces|Combatant Command|Joint Chiefs(?: of Staff)?|Pentagon|Defense Security Cooperation Agency|DVIDS|Coast Guard)\b/i;

/** 원문 주소·피드·기관 이름만 보고 국방부/군 공식 발표인가 (제목·요약은 보지 않는다 — 키워드 낚시 방지) */
export function isDefenseDeskSource(src: {
  url?: string | null;
  feed?: string | null;
  agency?: string | null;
  issuerId?: string | null;
}): boolean {
  const host = hostOf(src.url);
  if (host && DEFENSE_HOST_RE.test(host)) return true;
  const text = `${src.feed ?? ""} ${src.agency ?? ""} ${src.issuerId ?? ""}`;
  // 발행처 분류 id(dod·dod-contracts·dsca·dvids·jmod)가 이름 자리에 들어오는 경우
  if (/\b(?:dod|dod-contracts|dsca|dvids|jmod)\b/i.test(`${src.issuerId ?? ""} ${src.feed ?? ""} ${src.agency ?? ""}`)) return true;
  if (host && DEFENSE_FEED_HOST_RE.test(host) && DEFENSE_SOURCE_TEXT_RE.test(text)) return true;
  return false;
}

export function isDefenseDeskDoc(doc: PolledDoc): boolean {
  return isDefenseDeskSource({ url: doc.url, feed: doc.feed, agency: doc.agency, issuerId: doc.issuerId });
}

/**
 * A4 원문 창에 뜬 레코드가 국방부·군 공식 발표인가.
 * - 하드 급보 머리말이 붙은 레코드(군사 하드 급보)는 그 자체로 국방부 문서다.
 * - sourceId가 dod/dod-contracts/dsca이거나, 원문 주소·기관·출처가 국방부/군이면 참.
 */
export function isDefenseRecord(
  record: Pick<OfficialRecord, "sourceId" | "sourceUrl" | "source" | "agency" | "hardFlash">,
): boolean {
  if (record.hardFlash) return true;
  const id = (record.sourceId ?? "").trim().toLowerCase();
  if (DEFENSE_RECORD_SOURCE_IDS.includes(id)) return true;
  return isDefenseDeskSource({ url: record.sourceUrl, feed: `${record.source ?? ""} ${record.agency ?? ""}`, agency: record.agency });
}

/* ── 행 만들기 ────────────────────────────────────────────────────────── */

export type DefenseDeskMedia = "image" | "video" | null;

export type DefenseDeskRow = {
  id: string;
  doc: PolledDoc;
  /** 발행 시각(UTC) epoch ms — 없으면 null */
  at: number | null;
  /** 발행기관 이름(한/영) — `docIssuerName` 재사용 */
  agencyLabel: string;
  /** 화면 언어에 맞춘 제목 — 한/영 번역이 있으면 그것을 쓴다 */
  title: string;
  /** 발행처 피드가 직접 실어 보낸 공식 사진/영상 유무 */
  media: DefenseDeskMedia;
  /** 군사 하드 급보 분류가 붙는 문서인가(작전지역 이동·당사자 인장 포함 A4) */
  hardFlash: boolean;
  /** A4 원문 창(`OfficialRecordA4Modal`)이 그대로 읽는 레코드 */
  record: OfficialRecord;
};

function publishedMsOf(value: string | null | undefined): number | null {
  const ms = Date.parse(value ?? "");
  return Number.isFinite(ms) ? ms : null;
}

export function defenseMediaOf(doc: Pick<PolledDoc, "mediaUrl" | "mediaType">): DefenseDeskMedia {
  if (!doc.mediaUrl) return null;
  return doc.mediaType === "video" ? "video" : "image";
}

export function buildDefenseDeskRow(doc: PolledDoc, lang: "ko" | "en"): DefenseDeskRow {
  const hit = classifyMilitaryHardFlashDoc(doc);
  const hardFlash = hit
    ? {
        kind: "military-hard" as const,
        partyStatement: hit.partyStatement,
        hits: hit.hits,
        ...(hit.operationLocation ? { operationLocation: hit.operationLocation } : {}),
      }
    : undefined;
  const record = polledDocToOfficialRecord(doc, hardFlash);
  const localized = localizedDoc(doc, lang === "en");
  return {
    id: doc.id,
    doc,
    at: publishedMsOf(doc.publishedAt),
    agencyLabel: docIssuerName(doc, lang),
    title: localized.title,
    media: defenseMediaOf(doc),
    hardFlash: Boolean(hardFlash),
    record,
  };
}

/** 국방부/군 문서만 골라 최신 발행 순으로. 발행 시각이 없는 건은 뒤로 보낸다. */
export function sortDefenseDocs(docs: readonly PolledDoc[]): PolledDoc[] {
  return docs
    .filter((doc): doc is PolledDoc => Boolean(doc) && typeof doc.id === "string" && isDefenseDeskDoc(doc))
    .slice()
    .sort((a, b) => {
      const am = publishedMsOf(a.publishedAt);
      const bm = publishedMsOf(b.publishedAt);
      if (am !== bm) {
        if (am == null) return 1;
        if (bm == null) return -1;
        return bm - am;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** 국방부 탭에 그릴 행 전체 — 국방부/군 문서만, 최신순, 한/영 라벨 */
export function buildDefenseDeskRows(docs: readonly PolledDoc[], lang: "ko" | "en"): DefenseDeskRow[] {
  return sortDefenseDocs(docs).map((doc) => buildDefenseDeskRow(doc, lang));
}

/* ── 행 클릭 → A4 원문 창 ─────────────────────────────────────────────── */

export type DefenseA4Open = {
  /** A4 창이 넘겨 볼 레코드 전체(국방부 탭의 행 순서 그대로) */
  records: OfficialRecord[];
  /** 누른 행의 자리 */
  initialIndex: number;
  /** 누른 행의 레코드 */
  record: OfficialRecord;
};

/** 행 클릭 → 국방부 탭 전체 레코드와 누른 자리를 돌려준다. 같은 문서가 두 번 들어가지 않게 id로 접는다. */
export function defenseA4OpenAt(rows: readonly DefenseDeskRow[], index: number): DefenseA4Open | null {
  if (!Number.isInteger(index) || index < 0 || index >= rows.length) return null;
  const records = rows.map((r) => r.record);
  return { records, initialIndex: index, record: records[index]! };
}

export type DefenseDeskOpenHandlers = {
  onOpenA4: (open: DefenseA4Open) => void;
};

/** 행 클릭 — A4 원문 창 열기 핸들러가 있으면 그대로 넘긴다 */
export function openDefenseDeskRow(
  rows: readonly DefenseDeskRow[],
  index: number,
  handlers: DefenseDeskOpenHandlers,
): boolean {
  const open = defenseA4OpenAt(rows, index);
  if (!open) return false;
  handlers.onOpenA4(open);
  return true;
}
