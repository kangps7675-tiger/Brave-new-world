"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { emitOfficialRecordTelegraphSound } from "@/components/SoundEffectsBridge";
import { zc } from "@/lib/uiStack";
import { countryDisplayName, type OfficialRecord } from "@/lib/officialRecords";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { BisExportControlBadge } from "@/components/globe/BisExportControlBadge";
import { useLocalizedTextMap } from "@/hooks/useLocalizedTextMap";
import { useOfficialFulltext } from "@/hooks/useOfficialFulltext";
import { buildA4FactBlock, type A4FactBlock as A4FactBlockData } from "@/lib/officialRecordA4Fact";
import { isMostlyEnglish } from "@/lib/koreanTranslate";
import { recordA4Open } from "@/lib/betaFunnel";
import { splitTranslationChunks } from "@/lib/translationChunks";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";
import { DocMediaPreview } from "@/components/globe/DocMediaPreview";
import { requestGlobeFlight } from "@/lib/globeFlightRequest";
import { isDefenseRecord } from "@/lib/liveDesk/defenseDesk";
import { emitDefenseDocFiledEvent } from "@/lib/liveDesk/defenseDocFiled";

export { safeHttpUrl };

// 양피지 사건 파일(ParchmentDossier)·심층 보고서(DeepReportSidebar)와 같은 색팔레트
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const WELL = "#E4DACA";
const QUOTE_BORDER = "#C8B995";
const STAMP_RED = "#8E2A20";

type DirectAgencyKind = "dod" | "dod-contracts" | "ofac" | "federal-register" | "unsc" | "iaea" | "generic";

export type DirectAgencyBadge = {
  /** data-agency-direct 값으로 쓰는 배지 종류 */
  kind: string;
  /** 기관별 잉크색 — 국방부·국무부 네이비, OFAC·재무부·연준 딥그린, 백악관·연방관보 버건디 */
  ink: string;
  ko: string;
  en: string;
};

const DIRECT_AGENCY: Record<DirectAgencyKind, DirectAgencyBadge> = {
  dod: { kind: "dod", ink: "#1b365d", ko: "미 국방부(DoD) 직통", en: "U.S. DOD DIRECT" },
  "dod-contracts": { kind: "dod-contracts", ink: "#1b365d", ko: "미 국방부 조달 직통", en: "U.S. DOD CONTRACTS DIRECT" },
  ofac: { kind: "ofac", ink: "#1b4d3e", ko: "미 재무부(OFAC) 직통", en: "U.S. TREASURY (OFAC) DIRECT" },
  "federal-register": { kind: "federal-register", ink: "#6b1d2f", ko: "미 연방관보 직통", en: "FEDERAL REGISTER DIRECT" },
  unsc: { kind: "unsc", ink: "#1b365d", ko: "UN 안보리 직통", en: "UN SECURITY COUNCIL DIRECT" },
  iaea: { kind: "iaea", ink: "#1b4d3e", ko: "IAEA 직통", en: "IAEA DIRECT" },
  generic: { kind: "generic", ink: BODY, ko: "공식 원문 직통", en: "OFFICIAL PUBLIC RECORD" },
};

/** 실제 문서를 발행한 당사자 기관(record.agency)을 먼저 읽어 직통 배지를 고른다. */
const AGENCY_BADGE_RULES: ReadonlyArray<{ re: RegExp; badge: DirectAgencyBadge }> = [
  {
    re: /\b(ofac|office of foreign assets control)\b/i,
    badge: { kind: "ofac", ink: "#1b4d3e", ko: "미 재무부(OFAC) 직통", en: "U.S. TREASURY (OFAC) DIRECT" },
  },
  {
    re: /\b(department of state|state department)\b/i,
    badge: { kind: "state", ink: "#1b365d", ko: "미 국무부 직통", en: "U.S. DEPT. OF STATE DIRECT" },
  },
  {
    re: /\b(united nations|un)\b.*\bsecurity council\b|\bunsc\b|\bsecurity council\b/i,
    badge: { kind: "unsc", ink: "#1b365d", ko: "UN 안보리 직통", en: "UN SECURITY COUNCIL DIRECT" },
  },
  {
    re: /\b(iaea|international atomic energy agency)\b/i,
    badge: { kind: "iaea", ink: "#1b4d3e", ko: "IAEA 직통", en: "IAEA DIRECT" },
  },
  {
    re: /\b(dod|department of defense|department of war|war\.gov|pentagon)\b.*\b(contracts?|procurement)\b/i,
    badge: { kind: "dod-contracts", ink: "#1b365d", ko: "미 국방부 조달 직통", en: "U.S. DOD CONTRACTS DIRECT" },
  },
  {
    re: /\b(dod|department of defense|department of war|war\.gov|pentagon)\b/i,
    badge: { kind: "dod", ink: "#1b365d", ko: "미 국방부(DoD) 직통", en: "U.S. DOD DIRECT" },
  },
  {
    re: /\bdepartment of the treasury\b|\btreasury\b/i,
    badge: { kind: "treasury", ink: "#1b4d3e", ko: "미 재무부 직통", en: "U.S. TREASURY DIRECT" },
  },
  {
    re: /\b(bureau of industry and security|industry and security bureau|industry-and-security-bureau|bis)\b/i,
    badge: { kind: "bis", ink: "#1b365d", ko: "미 상무부(BIS) 직통", en: "U.S. DEPT. OF COMMERCE (BIS) DIRECT" },
  },
  {
    re: /\bdepartment of commerce\b/i,
    badge: { kind: "commerce", ink: "#1b365d", ko: "미 상무부 직통", en: "U.S. DEPT. OF COMMERCE DIRECT" },
  },
  {
    re: /\bdepartment of energy\b/i,
    badge: { kind: "energy", ink: "#1b365d", ko: "미 에너지부 직통", en: "U.S. DEPT. OF ENERGY DIRECT" },
  },
  {
    re: /\b(executive office of the president|white house)\b/i,
    badge: { kind: "whitehouse", ink: "#6b1d2f", ko: "미 백악관 직통", en: "U.S. WHITE HOUSE DIRECT" },
  },
  {
    re: /\bfederal reserve\b/i,
    badge: { kind: "fed", ink: "#1b4d3e", ko: "미 연준(Fed) 직통", en: "U.S. FEDERAL RESERVE DIRECT" },
  },
  {
    re: /\bfederal register\b/i,
    badge: { kind: "federal-register", ink: "#6b1d2f", ko: "미 연방관보 직통", en: "FEDERAL REGISTER DIRECT" },
  },
  {
    re: /\b(sec|securities and exchange commission)\b/i,
    badge: { kind: "sec", ink: "#1b365d", ko: "미 증권거래위원회(SEC) 직통", en: "U.S. SEC DIRECT" },
  },
  {
    re: /\b(dsca|defense security cooperation agency)\b/i,
    badge: { kind: "dsca", ink: "#1b365d", ko: "미 국방부(DSCA) 직통", en: "U.S. DSCA DIRECT" },
  },
];

/**
 * 발행 기관 문자열에서 직통 출처 배지 종류를 고른다.
 * sourceId가 세 출처 중 하나면 그대로 쓰고, 없거나 낯선 값이면 출처·기관 이름을 읽어 고른다.
 * agency가 비었을 때의 fallback이다.
 */
export function resolveDirectAgencyKind({ sourceId, source, agency }: { sourceId?: string | null; source?: string | null; agency?: string | null }): DirectAgencyKind {
  const id = (sourceId ?? "").trim().toLowerCase();
  if (
    id === "dod" ||
    id === "dod-contracts" ||
    id === "ofac" ||
    id === "federal-register" ||
    id === "unsc" ||
    id === "iaea"
  ) {
    return id;
  }

  const text = `${sourceId ?? ""} ${source ?? ""} ${agency ?? ""}`;
  if (/\b(unsc|security council)\b/i.test(text)) return "unsc";
  if (/\b(iaea|international atomic energy agency)\b/i.test(text)) return "iaea";
  if (/\b(ofac|office of foreign assets control)\b/i.test(text) || /\btreasury\b/i.test(text)) return "ofac";
  if (/\b(dod|department of defense|department of war|war\.gov|pentagon)\b/i.test(text) && /\b(contracts?|procurement)\b/i.test(text)) return "dod-contracts";
  if (/\b(dod|department of defense|department of war|war\.gov|pentagon)\b/i.test(text)) return "dod";
  if (/\bfederal register\b/i.test(text)) return "federal-register";
  return "generic";
}

/**
 * 직통 출처 배지 — 실제 문서를 낸 당사자 기관(record.agency)을 우선한다.
 * 기관명이 없을 때만 sourceId 기준(국방부·OFAC·연방관보·기본)으로 떨어진다.
 */
export function resolveAgencyDirectBadge({ sourceId, source, agency }: { sourceId?: string | null; source?: string | null; agency?: string | null }): DirectAgencyBadge {
  const issuer = (agency ?? "").trim();
  if (issuer) {
    const matched = AGENCY_BADGE_RULES.find((rule) => rule.re.test(issuer));
    if (matched) return matched.badge;
    return { kind: "agency", ink: BODY, ko: `${issuer} 직통`, en: `${issuer.toUpperCase()} DIRECT` };
  }
  return DIRECT_AGENCY[resolveDirectAgencyKind({ sourceId, source, agency })];
}

/**
 * 원문 링크는 빈 값이나 http(s)가 아닌 주소를 그리지 않는다.
 */

export type OfficialRecordA4ModalProps = {
  en: boolean;
  /** 매칭된 1등급 공식 원문 — 한 건 이상 */
  records: readonly OfficialRecord[];
  initialIndex?: number;
  /** 실제로 매칭된 예측시장 이름 — 있을 때만 넘긴다. 없으면 3줄 팩트 2줄에 「연관 시장: 미연결」을 찍는다 */
  relatedMarkets?: readonly string[];
  onClose: () => void;
};

function groupThousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function utcStamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

// 긴 글을 번역 글자 상한 안의 문장 덩어리로 나누는 규칙은 싱크탱크 리더와 함께 쓴다(src/lib/translationChunks.ts)
export { splitTranslationChunks } from "@/lib/translationChunks";

export type A4FactOpenAction = "toggle" | "record-changed";

/** 3줄 팩트 접힘 상태 전이 — 버튼을 누르면 뒤집고, 다른 문서로 바뀌면 다시 접는다 */
export function a4FactOpenReducer(open: boolean, action: A4FactOpenAction): boolean {
  if (action === "record-changed") return false;
  return !open;
}

export const A4_FACT_LINES_ID = "a4-fact-lines";

export type A4FactBlockProps = {
  en: boolean;
  fact: A4FactBlockData;
  open: boolean;
  onToggle: () => void;
};

/**
 * A4 전보 상단 3줄 팩트 — 기본은 얇은 한 줄 버튼만 두고, 누를 때만 세 줄을 펼친다.
 * 접힌 상태에서는 원문 본문 스크롤 영역이 처음부터 넓게 보인다.
 */
export function A4FactBlock({ en, fact, open, onToggle }: A4FactBlockProps) {
  const label = en
    ? open
      ? "\u26A1 Hide 3-line facts"
      : "\u26A1 Show 3-line facts"
    : open
      ? "\u26A1 3줄 팩트 접기"
      : "\u26A1 3줄 팩트 보기";
  return (
    <section
      className="shrink-0 border-b-2 px-4 py-1 font-mono sm:px-6"
      style={{ borderColor: INK, background: WELL }}
      data-a4-fact-block
      data-a4-fact-open={open ? "true" : "false"}
      aria-label={en ? "3-line facts" : "3줄 팩트"}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={A4_FACT_LINES_ID}
        data-a4-fact-toggle
        className="flex w-full items-center justify-between gap-2 text-left text-micro font-bold uppercase leading-tight tracking-[0.14em]"
        style={{ color: STAMP_RED }}
      >
        {label}
      </button>
      {open ? (
        <ol
          id={A4_FACT_LINES_ID}
          className="mt-0.5 space-y-0.5 text-micro leading-snug"
          style={{ color: INK }}
          data-a4-fact-lines
        >
          <li data-a4-fact-line="1">{fact.line1}</li>
          <li data-a4-fact-line="2">{fact.line2}</li>
          <li data-a4-fact-line="3">{fact.line3}</li>
        </ol>
      ) : null}
    </section>
  );
}

/**
 * A4 공식 원문 창 — 화면 가운데에 세로 A4 비율의 종이를 띄운다.
 *
 * 전보 타자기(OFFICIAL DISPATCH)로 찍어 낸 종이처럼 고정폭 글자, 미색 바탕, 검은 잉크,
 * 이중 테두리와 구분선으로 짠다. 위에서부터 전보식 머리말(OFFICIAL DISPATCH // PRIMARY RECORD),
 * FROM·SOURCE·DOC NO·DATE·CLASS, 잉크 스탬프, 제목·요약·원문 발췌, 아래에 뚜렷한 출처 이름과
 * 원문 확인 링크가 온다. 가짜 기밀 표시(CLASSIFIED)는 쓰지 않는다.
 */
/**
 * A4 본문에 요약 칸을 따로 둘지(2026-12-23 필성 님 「A4로 나오는거 모두 내용전문만 나오도록」).
 * 원문 전문을 받아 왔으면 본문만 보이고 요약은 감춘다. 전문이 없을 때만 요약을 쓰되, 발췌가 요약을 그대로 담고 있으면 한 번만 보인다.
 */
export function shouldShowA4Summary({ summary, excerpt, hasFulltext }: { summary: string; excerpt: string; hasFulltext: boolean }): boolean {
  if (hasFulltext) return false;
  const s = summary.replace(/\s+/g, " ").trim();
  if (!s) return false;
  const e = excerpt.replace(/\s+/g, " ").trim();
  return !(e && e.startsWith(s.replace(/[.…]+$/, "")));
}

export function OfficialRecordA4Modal({ en, records, initialIndex = 0, relatedMarkets, onClose }: OfficialRecordA4ModalProps) {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, records.length - 1)));
  const open = records.length > 0;
  const wasOpenRef = useRef(false);
  // 닫을 때 국방부·군 공식 발표면 시그널 데스크 「국방부」 탭으로 공문 배지가 날아간다(데스크톱만, 나머지는 생략)
  const activeRecordRef = useRef<OfficialRecord | null>(null);
  activeRecordRef.current = open ? (records[Math.min(Math.max(0, index), records.length - 1)] ?? null) : null;
  const handleClose = useCallback(() => {
    const rec = activeRecordRef.current;
    if (rec && isDefenseRecord(rec)) emitDefenseDocFiledEvent({ docNumber: rec.docNumber, sourceId: rec.sourceId });
    onClose();
  }, [onClose]);
  const dialogRef = useDialog<HTMLDivElement>({ open, onClose: handleClose });

  /**
   * A4 전보가 화면에 뜨는 순간 전보음을 울린다.
   * 열림(true)이 되는 전환마다 한 번 — 처음부터 열려 마운트돼도 울리고, 닫았다 다시 열면 또 울린다.
   */
  useEffect(() => {
    if (open && !wasOpenRef.current) emitOfficialRecordTelegraphSound();
    // 베타 퍼널 2단 — A4 1차 원문을 연 횟수를 이 기기에 센다(3번째에 한 줄 이메일 리드 배너)
    if (open && !wasOpenRef.current) recordA4Open();
    wasOpenRef.current = open;
  }, [open]);

  /**
   * 바깥 사건 파일의 useDialog도 document 캡처에서 Escape를 듣는다.
   * 그보다 먼저(window 캡처) 닫아야 A4 창만 닫히고 사건 파일은 그대로 남는다.
   */
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      handleClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, handleClose]);

  const safeIndex = open ? Math.min(Math.max(0, index), records.length - 1) : 0;
  const record = open ? records[safeIndex]! : null;
  // 3줄 팩트는 기본 접힘 — 버튼을 누를 때만 펼치고, 다른 문서로 바뀌면 다시 접는다.
  const [factOpen, dispatchFactOpen] = useReducer(a4FactOpenReducer, false);
  const factRecordKey = record ? `${record.id}\u0000${record.sourceUrl}` : "";
  useEffect(() => {
    dispatchFactOpen("record-changed");
  }, [factRecordKey]);
  // 한국어 모드에서는 제목·요약·발췌를 자동 번역해 먼저 보여 주고, 「원문 보기」로 영어 원문을 그대로 볼 수 있다.
  // 번역은 기존 `/api/translate-text`(D1 캐시·하루 상한)를 타는 `useLocalizedTextMap`으로 부른다.
  const [showOriginal, setShowOriginal] = useState(false);
  // 원문 HTML 페이지의 전문(최대 24,000자)을 연 때 한 번 받아 온다. 실패하면 기존 발췌를 그대로 쓴다.
  // 발췌가 길어도 늘 전문을 청한다 — A4에는 원문 페이지의 본문 전체만 보인다(필성 님, 2026-12-23)
  const fulltext = useOfficialFulltext(record?.sourceUrl, {
    enabled: open,
    excerptChars: 0,
  });
  const fulltextText = fulltext.status === "ready" ? fulltext.text : "";
  const fulltextChunks = useMemo(
    () => (fulltextText ? splitTranslationChunks(fulltextText) : []),
    [fulltextText],
  );
  const translationEntries = useMemo(() => {
    if (en || !record) return [] as Array<{ key: string; text: string }>;
    const entries: Array<{ key: string; text: string }> = [];
    if (record.title.trim()) entries.push({ key: "title", text: record.title });
    // 전문을 받아 왔으면 요약은 보이지 않으니 번역하지 않는다(번역 한도 절약)
    if (!fulltextText && record.summary.trim()) entries.push({ key: "summary", text: record.summary });
    // 긴 원문은 문장 덩어리로 나눠 각각 번역한 뒤 이어 붙인다. 전문이 있으면 전문을, 없으면 발췌를 번역한다
    if (fulltextText) {
      fulltextChunks.forEach((chunk, i) => entries.push({ key: `full:${i}`, text: chunk }));
    } else {
      splitTranslationChunks(record.excerpt).forEach((chunk, i) => entries.push({ key: `excerpt:${i}`, text: chunk }));
    }
    return entries;
  }, [en, record, fulltextText, fulltextChunks]);
  const koTranslations = useLocalizedTextMap(translationEntries, "ko");

  if (!open || !record) return null;
  const translated = (key: "title" | "summary", original: string): string => {
    if (en || showOriginal) return original;
    const out = koTranslations.get(key);
    return out && out.trim() ? out : original;
  };
  const titleText = translated("title", record.title);
  const summaryText = translated("summary", record.summary);
  const fact = buildA4FactBlock(record, { en, title: titleText, relatedMarkets });
  const excerptChunks = splitTranslationChunks(record.excerpt);
  const excerptText =
    en || showOriginal
      ? record.excerpt
      : excerptChunks
          .map((chunk, i) => {
            const out = koTranslations.get(`excerpt:${i}`);
            return out && out.trim() ? out : chunk;
          })
          .join(" ");
  const fulltextDisplay =
    en || showOriginal
      ? fulltextText
      : fulltextChunks
          .map((chunk, i) => {
            const out = koTranslations.get(`full:${i}`);
            return out && out.trim() ? out : chunk;
          })
          .join(" ");
  const hasFulltext = fulltextText.length > 0;
  let translationHint = "";
  if (!en && !showOriginal && translationEntries.length > 0) {
    const changed = translationEntries.filter((entry) => {
      const out = koTranslations.get(entry.key);
      return out != null && out.trim() !== "" && out.trim() !== entry.text.trim();
    });
    const englishEntries = translationEntries.filter((entry) => isMostlyEnglish(entry.text));
    if (koTranslations.size === 0) translationHint = "번역 중…";
    else if (changed.length === 0 && englishEntries.length > 0) translationHint = "번역을 가져오지 못해 원문을 보여 줍니다";
    else if (changed.length > 0) translationHint = "자동 번역 · 원문은 원문 보기";
  }
  const countries = record.countries.map((c) => countryDisplayName(c, en ? "en" : "ko")).filter(Boolean);
  const primaryMatch = classifyPrimaryRecordUrl(record.sourceUrl);
  const direct = resolveAgencyDirectBadge({ sourceId: record.sourceId, source: record.source, agency: record.agency });
  const directKind = direct.kind;
  const directLabel = en ? direct.en : direct.ko;
  const sourceHref = safeHttpUrl(record.sourceUrl);
  const classLabel = en ? "CLASS: TIER-1" : "CLASS: TIER-1 (1등급)";
  const divider = "……………………………………………………………………………………";
  /** 군사 하드 급보 — 같은 A4 틀 안에 군사 보고서 머리말·인장·미디어·작전지역 이동을 얹는다 */
  const hardFlash = record.hardFlash ?? null;
  const opLocation = hardFlash?.operationLocation ?? null;

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/70 p-3 ${zc("toast")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
      data-official-record-a4-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? `Official dispatch ${record.docNumber}` : `공식 원문 전보 ${record.docNumber}`}
        tabIndex={-1}
        data-official-record-a4
        data-a4-doc-number={record.docNumber}
        className="flex aspect-[1/1.414] max-w-[92vw] flex-col overflow-hidden border-4 border-double font-mono shadow-2xl outline-none"
        style={{
          height: "min(85vh, 130vw)",
          aspectRatio: "1 / 1.414",
          maxWidth: "92vw",
          background: PAPER,
          backgroundColor: PAPER,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(20,19,16,0.028) 0px, rgba(20,19,16,0.028) 1px, transparent 1px, transparent 4px)",
          color: INK,
          borderColor: INK,
        }}
      >
        {/* 고정 상단 바 — 스크롤 바깥에는 슬림 1줄(44px)만: 발행 기관 배지 + 닫기 ×. 긴 제목·메타는 본문과 함께 스크롤한다 */}
        <div
          data-a4-topbar
          className="flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-mono sm:px-4"
          style={{ borderColor: INK, background: PAPER_HEAD }}
        >
          <span
            className="inline-block min-w-0 truncate border-2 px-1.5 py-0.5 text-micro font-bold uppercase leading-tight tracking-[0.08em]"
            style={{ borderColor: direct.ink, color: direct.ink }}
            data-agency-direct={directKind}
            title={directLabel}
          >
            {directLabel}
          </span>
          {hardFlash ? (
            <span
              data-a4-topbar-hardflash
              className="hidden shrink-0 border px-1.5 py-0.5 text-micro font-bold uppercase leading-none tracking-[0.08em] sm:inline-block"
              style={{ borderColor: "#b91c1c", color: "#b91c1c", background: "rgba(220,38,38,0.08)" }}
            >
              {en ? "HARD FLASH" : "하드 급보"}
            </span>
          ) : null}
          <button
            type="button"
            onClick={handleClose}
            aria-label={en ? "Close official record" : "공식 원문 닫기"}
            className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center border font-mono text-caption leading-none"
            style={{ borderColor: INK, color: INK }}
            data-a4-close
          >
            ×
          </button>
        </div>

        {/* 스크롤 본문 — 긴 제목·날짜/번호 메타·3줄 팩트 토글·전문까지 전부 여기서 함께 스크롤된다 */}
        <div data-a4-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* 군사 하드 급보 머리말 — 다크 슬레이트 작전실 문서 헤더 + 분류 스탬프 바 + 붉은 당사자 인장 */}
        {hardFlash ? (
          <div
            data-a4-hardflash-head
            className="border-b-2 px-4 pb-2 pt-2 font-mono sm:px-6"
            style={{ borderColor: INK, background: "#0f172a", color: "#f1f5f9" }}
          >
            <p
              className="text-micro font-bold uppercase leading-tight tracking-[0.18em]"
              style={{ color: "#f8fafc" }}
              data-a4-hardflash-title
            >
              {en ? "MILITARY HARD FLASH // OFFICIAL DISPATCH" : "군사 하드 급보 // 공식 군사 보고서"}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-micro leading-tight" style={{ color: "#cbd5e1" }}>
              <span>
                {en ? "AGENCY" : "기관"}:{" "}
                <span className="font-bold" style={{ color: "#f8fafc" }} data-a4-hardflash-agency>
                  {record.agency}
                </span>
              </span>
              <span aria-hidden>·</span>
              <span>
                {en ? "ISSUED" : "발표"}:{" "}
                <span className="tabular-nums" style={{ color: "#f8fafc" }} data-a4-hardflash-date>
                  {utcStamp(record.publishedAt)}
                </span>
              </span>
              <span aria-hidden>·</span>
              <span>
                {en ? "DOC NO" : "문서번호"}:{" "}
                <span className="tabular-nums" data-a4-hardflash-doc-number>
                  {record.docNumber}
                </span>
              </span>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                data-a4-hardflash-class-bar
                className="border px-1.5 py-0.5 text-micro font-bold uppercase leading-none tracking-[0.08em]"
                style={{ borderColor: "#f87171", color: "#fecaca", background: "rgba(220,38,38,0.18)" }}
              >
                {en ? "HARD FLASH · OFFICIAL MILITARY RELEASE · TIER-1" : "하드 급보 · 군 공식 발표 · TIER-1"}
              </span>
              {sourceHref ? (
                <a
                  href={sourceHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border px-1.5 py-0.5 text-micro font-bold uppercase leading-none tracking-[0.08em]"
                  style={{ borderColor: "#f8fafc", color: "#f8fafc", background: "rgba(15,23,42,0.6)" }}
                  data-a4-hardflash-source-link
                >
                  {en ? "OPEN OFFICIAL SOURCE ↗" : "공식 원문 열기 ↗"}
                </a>
              ) : null}
            </div>
            {hardFlash.partyStatement ? (
              <p
                data-a4-party-seal
                className="mt-1.5 inline-block rotate-[-2deg] border-2 px-2 py-0.5 text-micro font-bold uppercase leading-tight tracking-[0.08em]"
                style={{ borderColor: "#f87171", color: "#fecaca", background: "rgba(220,38,38,0.16)" }}
              >
                {en ? "PARTY STATEMENT · AWAITING INDEPENDENT CONFIRMATION" : "당사자 성명 · 독립 교차확인 대기"}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* 전보 머리말 — 스크롤 안쪽: 긴 제목·메타가 여기 있어 아래로 스크롤하면 위로 지나간다 */}
        <div
          data-a4-dispatch-head-block
          className="relative border-b-2 px-4 pb-2.5 pt-2 sm:px-6"
          style={{ borderColor: INK, borderStyle: "double", borderBottomWidth: 4, background: PAPER_HEAD }}
        >
          <div className="min-w-0">
            <p
              className="font-mono text-micro font-bold uppercase leading-tight tracking-[0.16em] sm:text-caption"
              style={{ color: INK }}
              data-a4-dispatch-head
            >
              OFFICIAL DISPATCH // PRIMARY RECORD
            </p>
            <p className="mt-0.5 font-mono text-micro uppercase leading-tight tracking-[0.14em]" style={{ color: MUTED }}>
              {en ? "U.S. federal primary source · wire copy" : "미 연방 1차 공식 원문 · 전보 사본"}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              {record.bisExportControl?.matched ? (
                <BisExportControlBadge signal={record.bisExportControl} en={en} />
              ) : null}
              {sourceHref ? (
                <a
                  href={sourceHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border-2 px-2 py-0.5 font-mono text-micro font-bold uppercase leading-tight tracking-[0.08em]"
                  style={{ borderColor: INK, color: INK, background: PAPER }}
                  data-a4-head-source-link
                >
                  {en ? "OPEN ORIGINAL ↗" : "원문 열기 ↗"}
                </a>
              ) : null}
            </div>
          </div>

          {/* 제목 — 고정 헤더에서 내려와 본문과 함께 스크롤된다 */}
          <p className="mt-2 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
            {en ? "SUBJECT // TITLE" : "제목 // SUBJECT"}
          </p>
          <h2 className="mt-0.5 font-mono text-caption font-bold uppercase leading-snug sm:text-base" style={{ color: INK }} data-a4-title>
            {titleText}
          </h2>

          {/* 잉크 스탬프 — PRIMARY RECORD · VERIFIED OSINT */}
          <div className="mt-2 flex justify-end pr-1" data-a4-stamp>
            <PrimaryRecordBadge
              en={en}
              issuer={record.agency}
              href={sourceHref}
              tone="parchment"
              size="md"
              authority={primaryMatch?.authority}
              className="rotate-[-3deg] opacity-90"
            />
          </div>

          <dl className="mt-2 space-y-0.5 font-mono text-micro leading-snug sm:text-meta" style={{ color: INK }}>
            <div className="flex gap-2">
              <dt className="w-[4.6rem] shrink-0 font-bold" style={{ color: MUTED }}>
                FROM:
              </dt>
              <dd className="min-w-0" data-a4-agency>
                {record.agency}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[4.6rem] shrink-0 font-bold" style={{ color: MUTED }}>
                SOURCE:
              </dt>
              <dd className="min-w-0 font-bold" data-a4-source>
                {record.source}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[4.6rem] shrink-0 font-bold" style={{ color: MUTED }}>
                DOC NO:
              </dt>
              <dd className="min-w-0 tabular-nums" data-a4-doc-number>
                {record.docNumber}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[4.6rem] shrink-0 font-bold" style={{ color: MUTED }}>
                DATE:
              </dt>
              <dd className="min-w-0 tabular-nums" data-a4-date>
                {utcStamp(record.publishedAt)}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[4.6rem] shrink-0 font-bold" style={{ color: MUTED }}>
                CLASS:
              </dt>
              <dd className="min-w-0" data-a4-tier>
                <span
                  className="inline-block border px-1.5 font-bold leading-tight"
                  style={{ borderColor: STAMP_RED, color: STAMP_RED }}
                >
                  {classLabel}
                </span>
              </dd>
            </div>
          </dl>
        </div>

        {/* 3줄 팩트 — 기본 접힘. 버튼을 누를 때만 원문 값 세 줄을 펼친다 */}
        <A4FactBlock
          en={en}
          fact={fact}
          open={factOpen}
          onToggle={() => dispatchFactOpen("toggle")}
        />

        <div className="px-4 py-3 sm:px-6 sm:py-4">
          <p className="select-none overflow-hidden whitespace-nowrap font-mono text-micro leading-none" style={{ color: RULE }} aria-hidden>
            {divider}
          </p>

          {hardFlash ? (
            <>
              <DocMediaPreview
                url={record.mediaUrl}
                type={record.mediaType ?? null}
                thumbUrl={record.mediaThumbUrl}
                en={en}
                tone="parchment"
              />
              {opLocation ? (
                <div
                  className="mt-2 flex flex-wrap items-center gap-1.5 border-2 px-2 py-1.5 font-mono text-micro leading-snug"
                  style={{ borderColor: STAMP_RED, background: "rgba(142,42,32,0.06)", color: INK }}
                  data-a4-operation-location={opLocation.placeId}
                >
                  <span className="font-bold uppercase tracking-[0.08em]" style={{ color: STAMP_RED }}>
                    {en ? "OPERATION AREA" : "작전·교전지역"}
                  </span>
                  <span className="font-bold" data-a4-operation-place>
                    {en ? opLocation.nameEn : opLocation.nameKo}
                  </span>
                  <span className="tabular-nums opacity-70">
                    {opLocation.lat.toFixed(2)}, {opLocation.lng.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    data-a4-operation-flyto
                    onClick={() => {
                      onClose();
                      requestGlobeFlight({ lat: opLocation.lat, lng: opLocation.lng, pulse: true });
                    }}
                    className="ml-auto border-2 px-2 py-1 text-micro font-bold uppercase leading-tight"
                    style={{ borderColor: STAMP_RED, background: STAMP_RED, color: PAPER }}
                  >
                    {en ? "MOVE TO OPERATION AREA (flyTo) + RED PULSE" : "작전지역 이동 (flyTo) + 시뻘건 파동"}
                  </button>
                </div>
              ) : null}
            </>
          ) : null}

          {!en ? (
            <div
              className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-micro"
              style={{ color: MUTED }}
              data-a4-view-toggle
            >
              <span className="font-bold uppercase tracking-[0.14em]">본문 언어</span>
              <button
                type="button"
                onClick={() => setShowOriginal(false)}
                aria-pressed={!showOriginal}
                data-a4-view="translated"
                className="border px-1.5 py-0.5 font-bold leading-none"
                style={{
                  borderColor: !showOriginal ? INK : RULE,
                  color: !showOriginal ? INK : MUTED,
                  background: !showOriginal ? PAPER : "transparent",
                }}
              >
                번역 보기
              </button>
              <button
                type="button"
                onClick={() => setShowOriginal(true)}
                aria-pressed={showOriginal}
                data-a4-view="original"
                className="border px-1.5 py-0.5 font-bold leading-none"
                style={{
                  borderColor: showOriginal ? INK : RULE,
                  color: showOriginal ? INK : MUTED,
                  background: showOriginal ? PAPER : "transparent",
                }}
              >
                원문 보기
              </button>
              {translationHint ? <span style={{ color: FAINT }}>{translationHint}</span> : null}
            </div>
          ) : null}

          {shouldShowA4Summary({ summary: record.summary, excerpt: record.excerpt, hasFulltext }) ? (
            <section className="mt-3" data-a4-summary>
              <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                {en ? "SUMMARY" : "요약 // SUMMARY"}
              </p>
              <p className="mt-1 font-mono text-micro leading-relaxed sm:text-meta" style={{ color: BODY }}>
                {summaryText}
              </p>
            </section>
          ) : null}

          {record.tickers && record.tickers.length > 0 ? (
            <section className="mt-3" data-a4-tickers>
              <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                {en ? "LISTED DEFENSE STOCKS // CONTRACT TEXT" : "상장 방산주 연계 // 계약 문단"}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {record.tickers.map((ticker) => (
                  <span
                    key={ticker}
                    className="border px-1.5 py-0.5 font-mono text-micro font-bold leading-none"
                    style={{ borderColor: INK, color: INK, background: PAPER }}
                    data-a4-ticker={ticker}
                  >
                    {ticker}
                  </span>
                ))}
              </div>
              <p className="mt-1 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                {en
                  ? "Read from company names and tickers printed in the contract announcement. Not investment advice."
                  : "계약 공고 문단에 적힌 회사 이름·티커에서 읽은 것입니다. 매도·매수 의견이 아닙니다."}
              </p>
            </section>
          ) : null}

          <p className="mt-3 select-none overflow-hidden whitespace-nowrap font-mono text-micro leading-none" style={{ color: RULE }} aria-hidden>
            {divider}
          </p>

          <section className="mt-2" data-a4-excerpt>
            <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
              {hasFulltext
                ? en
                  ? "FULL TEXT // OFFICIAL PAGE"
                  : "원문 전문 // FULL TEXT"
                : en
                  ? "TEXT EXCERPT // ORIGINAL"
                  : "원문 발췌 // TEXT EXCERPT"}
            </p>
            {hasFulltext ? (
              <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: FAINT }} data-a4-fulltext-meta>
                {en
                  ? `Extracted from the official page · ${groupThousands(fulltext.chars)} chars${fulltext.truncated ? " (capped at 24,000)" : ""}`
                  : `원문 페이지에서 추출 · ${groupThousands(fulltext.chars)}자${fulltext.truncated ? " (24,000자 상한, 뒤 생략)" : ""}`}
              </p>
            ) : null}
            {!hasFulltext && fulltext.status === "loading" ? (
              <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: FAINT }} data-a4-fulltext-status="loading">
                {en ? "Loading full text from the official page…" : "원문 페이지에서 전문 불러오는 중…"}
              </p>
            ) : null}
            {hasFulltext ? (
              <blockquote
                className="mt-1 whitespace-pre-wrap border-l-2 pl-2.5 font-mono text-micro leading-relaxed sm:text-meta"
                style={{ borderColor: QUOTE_BORDER, color: INK }}
                data-a4-fulltext
              >
                {`>> ${fulltextDisplay}`}
              </blockquote>
            ) : record.excerpt ? (
              <blockquote
                className="mt-1 whitespace-pre-wrap border-l-2 pl-2.5 font-mono text-micro leading-relaxed sm:text-meta"
                style={{ borderColor: QUOTE_BORDER, color: INK }}
              >
                {`>> ${excerptText}`}
              </blockquote>
            ) : (
              <p className="mt-1 font-mono text-micro leading-relaxed" style={{ color: MUTED }}>
                {en
                  ? ">> NO EXCERPT IN THE FEED. OPEN THE OFFICIAL SOURCE BELOW."
                  : ">> 발행처가 실어 보낸 발췌가 없습니다. 아래 원문 링크에서 확인하세요."}
              </p>
            )}
          </section>

          {countries.length > 0 || record.matchedKeywords.length > 0 ? (
            <div className="mt-3 space-y-0.5 border-t pt-2 font-mono text-micro leading-snug" style={{ borderColor: RULE_ROW, color: MUTED }}>
              {countries.length > 0 ? (
                <p data-a4-countries>
                  <span className="font-bold" style={{ color: INK }}>
                    {en ? "COUNTRIES: " : "국가: "}
                  </span>
                  {countries.join(", ")}
                </p>
              ) : null}
              {record.matchedKeywords.length > 0 ? (
                <p data-a4-keywords>
                  <span className="font-bold" style={{ color: INK }}>
                    {en ? "TAGS: " : "핵심어: "}
                  </span>
                  {record.matchedKeywords.slice(0, 4).join(" · ")}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* 원문 출처 — 출처 이름과 클릭 가능한 링크를 종이 아래에 확실히 둔다 */}
          <section
            className="mt-4 border-2 px-3 py-2.5"
            style={{ borderColor: QUOTE_BORDER, borderStyle: "double", borderWidth: 3, background: WELL }}
            data-a4-source-block
          >
            <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
              {en ? "SOURCE OF RECORD" : "출처 // SOURCE OF RECORD"}
            </p>
            <p className="mt-1 font-mono text-caption font-bold uppercase leading-snug" style={{ color: INK }} data-a4-source-name>
              {record.source}
            </p>
            <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: MUTED }}>
              {en ? "Issuer: " : "발행 기관: "}
              {record.agency}
            </p>
            {sourceHref ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 border-2 px-3 py-1.5 font-mono text-micro font-bold uppercase leading-tight tracking-[0.08em]"
                style={{ borderColor: INK, color: INK, background: PAPER }}
                data-a4-source-link
              >
                {en ? "OPEN OFFICIAL SOURCE ↗" : "원문 출처 열기 ↗"}
              </a>
            ) : null}
          </section>

          <p className="mt-3 text-center font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
            {en ? "-- END OF DISPATCH --" : "-- 전보 끝 --"}
          </p>
          <p className="mt-1 text-center font-mono text-micro leading-snug" style={{ color: FAINT }}>
            {en
              ? "Collected automatically from the issuer's public record, not reviewed. The excerpt belongs to the publisher."
              : "발행처 공개 원문을 자동 수집한 것이며 검수 전입니다. 발췌의 권리는 발행처에 있습니다."}
          </p>
        </div>
        </div>

        {records.length > 1 ? (
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-t-2 px-4 py-1.5 font-mono sm:px-6"
            style={{ borderColor: INK, borderStyle: "double", borderTopWidth: 3 }}
            data-a4-pager
          >
            <button
              type="button"
              onClick={() => setIndex((i) => (i - 1 + records.length) % records.length)}
              className="text-micro font-bold uppercase underline decoration-1 underline-offset-2"
              style={{ color: INK }}
            >
              {en ? "← PREV" : "← 이전"}
            </button>
            <span className="text-micro tabular-nums" style={{ color: MUTED }}>
              {safeIndex + 1} / {records.length}
            </span>
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % records.length)}
              className="text-micro font-bold uppercase underline decoration-1 underline-offset-2"
              style={{ color: INK }}
            >
              {en ? "NEXT →" : "다음 →"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
