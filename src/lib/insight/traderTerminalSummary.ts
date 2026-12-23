import type { DispatchDb } from "./dailyBriefingDispatch";
import { deskStyle } from "@/lib/llm/deskStyle";
import {
  fallbackTraderSummary,
  kstDateKey,
  type TraderMailPlan,
  type TraderTerminalIntel,
} from "./traderTerminalMail";

/**
 * 아침 트레이더 노트의 **AI 교차검증 1줄** — 유저마다 따로 부르지 않고
 *  (한국시간 날짜 · 플랜 · 언어) 하나에 한 번만 만들어 D1에 남긴다(공용 캐시).
 *
 * 왜: 같은 플랜·같은 언어의 구독자는 오늘 아침 같은 인텔을 받는다. 사람마다 모델을 부르면
 * 구독자 100명이면 하루 100번 과금이다. 여기서는 구독자가 몇 명이든 플랜·언어마다 1회다.
 *  - 저장된 글이 있으면 모델을 부르지 않는다(재시도·재발송에도 같은 글).
 *  - 키가 없거나 호출·점검이 실패하면 규칙 1줄(`fallbackTraderSummary`)로 내려가고 저장하지 않는다.
 *  - 모델 글은 근거로 준 숫자만 쓰는지 사후 점검한다: 매매 권유·목표가·URL·근거 밖 표기는 버린다.
 *  - 「직접 인과 미확인」 팩트 경계는 프롬프트와 템플릿 양쪽에 박는다.
 */

export type TraderSummaryLang = "ko" | "en";
export type TraderSummaryKey = { dateKey: string; plan: TraderMailPlan; lang: TraderSummaryLang };

export type TraderSummaryWriter = (request: {
  system: string;
  user: string;
  maxTokens: number;
}) => Promise<string | null>;

export interface TraderSummaryStore {
  get(key: TraderSummaryKey): Promise<string | null>;
  put(key: TraderSummaryKey, text: string, meta?: { source?: string; model?: string }): Promise<void>;
}

/** 한국시간 날짜 키 — 07:30 KST 아침 발송은 UTC로 전날이다 */
export function traderSummaryDateKey(now: number): string {
  return kstDateKey(now);
}

export function traderSummaryKeyOf(
  now: number,
  plan: TraderMailPlan,
  lang: TraderSummaryLang,
): TraderSummaryKey {
  return { dateKey: traderSummaryDateKey(now), plan, lang };
}

const MAX_SUMMARY_CHARS = 360;
const MIN_SUMMARY_CHARS = 12;

/** 투자 권유·목표가·보장 표현 — 모델이 이런 말을 쓰면 그 글을 버린다 */
const BANNED_ADVICE =
  /(매수\s*(추천|권유|하세요|하십시오)|매도\s*(추천|권유|하세요|하십시오)|목표\s*가|목표가|수익\s*보장|buy\s+now|sell\s+now|price\s+target|guaranteed\s+return|strong\s+buy)/i;

/**
 * 모델 출력 점검 — 평문 한 단락만 남긴다.
 * 비었거나, 너무 짧거나, 투자 권유·URL·근거 밖 마크업이면 null(규칙 폴백).
 */
export function sanitizeTraderSummary(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let text = raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length < MIN_SUMMARY_CHARS) return null;
  if (BANNED_ADVICE.test(text)) return null;
  if (text.length > MAX_SUMMARY_CHARS) {
    const cut = text.slice(0, MAX_SUMMARY_CHARS - 1);
    const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("다. "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    text = lastStop > MIN_SUMMARY_CHARS ? cut.slice(0, lastStop + 1).trim() : `${cut.trimEnd()}…`;
  }
  return text;
}

/** 모델에 넘기는 사실만 추린 JSON — 숫자·문장 모두 인텔에서 그대로 옮긴다 */
export function traderSummaryFacts(intel: TraderTerminalIntel): Record<string, unknown> {
  return {
    leadLag: intel.leadLag.map((row) => ({
      signal: row.signalLabel,
      detail: row.signalDetail,
      source: row.signalSource,
      question: row.question,
      probabilityPct: Math.round(row.probability * 1000) / 10,
      deltaPp: row.deltaPp,
      badge: row.badge,
    })),
    whaleBets: intel.whaleBets.map((bet) => ({
      side: bet.side,
      outcome: bet.outcome,
      usd: bet.usd,
      question: bet.question,
    })),
    assets: intel.assets
      .filter((row) => row.changePercent !== null)
      .map((row) => ({ label: row.label, symbol: row.symbol, changePercent: row.changePercent })),
    movers: intel.trader.movers.map((m) => ({
      question: m.question,
      probabilityPct: Math.round(m.probability * 1000) / 10,
      changePp: Math.round(m.change24h * 1000) / 10,
      why: m.cause.text,
    })),
    anomalies: intel.trader.anomalies.map((a) => ({ label: a.label, value: a.value, detail: a.detail, source: a.source })),
  };
}

export function buildTraderSummaryPrompt(
  intel: TraderTerminalIntel,
  plan: TraderMailPlan,
  lang: TraderSummaryLang,
): { system: string; user: string; maxTokens: number } {
  const ko = lang === "ko";
  const system = ko
    ? [
        "너는 CrossCheckGlobe의 개장 전 트레이더 노트 편집자다.",
        "아래에 주어진 사실과 숫자만으로 오늘의 1줄 교차 인사이트를 쓴다.",
        "규칙:",
        "1. 주어진 값 밖의 숫자·날짜·고유명사를 지어내지 않는다.",
        "2. 원인을 단정하지 않는다 — 물리 신호와 예측시장이 같은 시점에 관측됐다는 사실만 쓰고 「직접 인과 미확인」을 지킨다.",
        "3. 매수·매도 추천, 목표가, 수익 전망, 투자 조언을 쓰지 않는다.",
        "4. 두 문장 이내, 220자 이내, 한국어 평문.",
        "5. 머리말·번호·따옴표·마크다운 없이 본문만 출력한다.",
        deskStyle("ko"),
      ].join("\n")
    : [
        "You write the one-line cross-check insight for CrossCheckGlobe's pre-market trader note.",
        "Use only the facts and numbers supplied below.",
        "Rules:",
        "1. Never invent numbers, dates or names beyond the supplied values.",
        "2. Never assert causation — state only that the physical signal and the prediction market were observed at the same time, and keep 'no direct causation verified'.",
        "3. No buy/sell recommendations, price targets, return forecasts or investment advice.",
        "4. Two sentences at most, under 220 characters, plain English.",
        "5. Output body text only — no heading, numbering, quotes or markdown.",
        deskStyle("en"),
      ].join("\n");
  const user = JSON.stringify({
    plan,
    dateKey: kstDateKey(intel.now),
    facts: traderSummaryFacts(intel),
  });
  return { system, user, maxTokens: 220 };
}

/**
 * 공용 캐시 1회 생성 — 있으면 그대로, 없으면 모델 한 번, 실패하면 규칙 폴백.
 * 반환한 source 로 어디서 왔는지 가른다(테스트·로그용).
 */
export async function generateTraderSummary(options: {
  intel: TraderTerminalIntel;
  plan: TraderMailPlan;
  lang: TraderSummaryLang;
  now: number;
  writer?: TraderSummaryWriter;
  store?: TraderSummaryStore;
  log?: (message: string) => void;
}): Promise<{ text: string; source: "cache" | "ai" | "rule" }> {
  const key = traderSummaryKeyOf(options.now, options.plan, options.lang);
  if (options.store) {
    const hit = await options.store.get(key);
    const clean = sanitizeTraderSummary(hit);
    if (clean) return { text: clean, source: "cache" };
  }
  if (options.writer) {
    try {
      const prompt = buildTraderSummaryPrompt(options.intel, options.plan, options.lang);
      const raw = await options.writer(prompt);
      const clean = sanitizeTraderSummary(raw);
      if (clean) {
        await options.store?.put(key, clean, { source: "ai" });
        return { text: clean, source: "ai" };
      }
      options.log?.("trader summary: model output rejected — using rules");
    } catch (error) {
      options.log?.(`trader summary: model call failed — ${error instanceof Error ? error.message : "unknown"}`);
    }
  }
  return { text: fallbackTraderSummary(options.intel, options.plan, options.lang), source: "rule" };
}

/** D1 공용 캐시 저장소 — 표가 없거나 D1이 실패해도 조용히 넘어간다 */
export function d1TraderSummaryStore(
  db: DispatchDb,
  log: (message: string) => void = () => {},
): TraderSummaryStore {
  return {
    async get(key) {
      try {
        const row = await db
          .prepare(
            `SELECT summary_text FROM trader_mail_summaries
             WHERE date_key = ?1 AND plan = ?2 AND lang = ?3`,
          )
          .bind(key.dateKey, key.plan, key.lang)
          .first<{ summary_text: string }>();
        const text = typeof row?.summary_text === "string" ? row.summary_text : "";
        return text || null;
      } catch (error) {
        log(`trader summary: cache read skipped — ${error instanceof Error ? error.message : "unknown"}`);
        return null;
      }
    },
    async put(key, text, meta) {
      try {
        await db
          .prepare(
            `INSERT INTO trader_mail_summaries
               (date_key, plan, lang, summary_text, source, model, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(date_key, plan, lang) DO NOTHING`,
          )
          .bind(
            key.dateKey,
            key.plan,
            key.lang,
            text,
            meta?.source ?? "ai",
            meta?.model ?? null,
            new Date().toISOString(),
          )
          .run();
      } catch (error) {
        log(`trader summary: cache write skipped — ${error instanceof Error ? error.message : "unknown"}`);
      }
    },
  };
}

/** 테스트·단일 실행용 메모리 캐시 */
export function memoryTraderSummaryStore(): TraderSummaryStore & { keys: () => string[] } {
  const rows = new Map<string, string>();
  const id = (k: TraderSummaryKey) => `${k.dateKey}|${k.plan}|${k.lang}`;
  return {
    async get(key) {
      return rows.get(id(key)) ?? null;
    },
    async put(key, text) {
      if (!rows.has(id(key))) rows.set(id(key), text);
    },
    keys: () => [...rows.keys()],
  };
}
