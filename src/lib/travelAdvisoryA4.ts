/**
 * 여행경보 A4 원문 창의 표시 값 — 순수 코드.
 *
 * 「검증된 것만, 없는 필드는 미확인」 규칙(ukmtoAlertA4 와 같은 선):
 *  - 피드가 준 값(기관·국가·등급·시각·본문·키워드)만 적는다. 없는 값은 지어내지 않는다.
 *  - 추가 번역·AI 호출 0건 — 원문과 이미 있는 정적 라벨만 쓴다.
 *  - 원문 링크는 공식 호스트의 http(s) 주소일 때만 돌려준다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  TRAVEL_ADVISORY_SEVERITY_LABELS,
  isAllowedAdvisoryUrl,
  type TravelAdvisoryItem,
  type TravelAdvisorySeverity,
} from "@/lib/travelAdvisorySignal";

export type TravelAdvisoryA4Lang = "ko" | "en";

export type TravelAdvisoryA4Tone = "critical" | "watch" | "calm";

export type TravelAdvisoryA4SpecRow = {
  key: string;
  label: string;
  value: string;
  note?: string | null;
};

export type TravelAdvisoryA4Model = {
  agencyLine: string;
  country: string;
  title: string;
  /** 등급 배지 — 「Level 4 · 여행 금지」·「3단계 출국권고」 등 */
  levelBadge: string;
  /** 위험 급상향 분류 라벨 */
  severityLabel: string;
  severityCode: TravelAdvisorySeverity;
  tone: TravelAdvisoryA4Tone;
  issuedText: string;
  specRows: TravelAdvisoryA4SpecRow[];
  keywords: string[];
  body: string;
  officialUrl: string | null;
};

export const TRAVEL_ADVISORY_SOURCE_SHORT: Record<
  TravelAdvisoryItem["source"],
  { ko: string; en: string }
> = {
  "us-state": { ko: "미 국무부", en: "US State" },
  "uk-fcdo": { ko: "영국 FCDO", en: "UK FCDO" },
  "kr-mofa": { ko: "외교부", en: "Korea MOFA" },
};

export function advisorySourceShort(item: TravelAdvisoryItem, lang: TravelAdvisoryA4Lang): string {
  return TRAVEL_ADVISORY_SOURCE_SHORT[item.source][lang === "en" ? "en" : "ko"];
}

function unconfirmed(lang: TravelAdvisoryA4Lang): string {
  return lang === "en" ? "Unconfirmed" : "미확인";
}

export function advisoryTone(severity: TravelAdvisorySeverity): TravelAdvisoryA4Tone {
  if (severity === "evacuation_or_departure" || severity === "level_4_do_not_travel") return "critical";
  if (severity === "level_3_elevated") return "watch";
  return "calm";
}

/**
 * 발령 시각 표기.
 *  - 시각까지 있으면 「YYYY-MM-DD HH:MM UTC」
 *  - 날짜만 있으면 「YYYY-MM-DD」 (시각을 지어내지 않는다)
 */
export function formatAdvisoryIssued(item: TravelAdvisoryItem, lang: TravelAdvisoryA4Lang): string {
  if (item.publishedAtMs == null || !item.publishedAt) return unconfirmed(lang);
  if (item.publishedPrecision === "date") {
    return item.publishedAt.slice(0, 10);
  }
  const iso = new Date(item.publishedAtMs).toISOString();
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

export function buildTravelAdvisoryA4Model(
  item: TravelAdvisoryItem,
  lang: TravelAdvisoryA4Lang,
): TravelAdvisoryA4Model {
  const en = lang === "en";
  const severityLabel = TRAVEL_ADVISORY_SEVERITY_LABELS[item.severity][en ? "en" : "ko"];
  const levelBadge = (en ? item.levelLabelEn : item.levelLabelKo) || unconfirmed(lang);
  const agencyLine = en ? `${item.agencyEn} · ${item.agencyKo}` : `${item.agencyKo} · ${item.agencyEn}`;
  const keywords = [...new Set(item.matchedTerms.filter((t) => typeof t === "string" && t.trim()))];
  const issuedText = formatAdvisoryIssued(item, lang);
  const safeLink = safeHttpUrl(item.url);
  const officialUrl = safeLink && isAllowedAdvisoryUrl(safeLink) ? safeLink : null;
  const none = en ? "None recorded" : "없음";

  const specRows: TravelAdvisoryA4SpecRow[] = [
    {
      key: "agency",
      label: en ? "Issuing agency" : "발령 기관",
      value: agencyLine,
    },
    {
      key: "country",
      label: en ? "Country / region" : "국가·지역",
      value: item.country || unconfirmed(lang),
    },
    {
      key: "level",
      label: en ? "Advisory level" : "경보 등급",
      value: levelBadge,
      note: item.level != null ? (en ? `Numeric level ${item.level}` : `숫자 레벨 ${item.level}`) : null,
    },
    {
      key: "severity",
      label: en ? "Escalation class" : "위험 급상향 분류",
      value: `${severityLabel} · ${item.severity}`,
    },
    {
      key: "evidence",
      label: en ? "Matched keywords" : "급상향 키워드 근거",
      value: keywords.length > 0 ? keywords.join(" · ") : none,
      note: keywords.length > 0 ? (en ? "Matched verbatim from feed text" : "피드 문구에서 그대로 잡힌 단어") : null,
    },
    {
      key: "issued",
      label: en ? "Issued" : "발령 시각",
      value: issuedText,
      note: item.publishedPrecision === "date" ? (en ? "Feed gives date only" : "피드는 날짜만 제공") : null,
    },
  ];

  return {
    agencyLine,
    country: item.country,
    title: item.title,
    levelBadge,
    severityLabel,
    severityCode: item.severity,
    tone: advisoryTone(item.severity),
    issuedText,
    specRows,
    keywords,
    body: item.summary,
    officialUrl,
  };
}

export const TRAVEL_ADVISORY_A4_CAVEAT = {
  ko: "등급과 급상향 분류는 공식 피드 문구에서 뽑은 키워드 규칙 결과입니다. 판단의 근거는 공식 원문으로 확인하세요.",
  en: "Levels and escalation classes are keyword rules over the official feed text. Check the official source before relying on it.",
} as const;

export function travelAdvisoryA4Caveat(lang: LabelLanguage): string {
  return TRAVEL_ADVISORY_A4_CAVEAT[lang === "en" ? "en" : "ko"];
}
