import type { DispatchDb } from "./dailyBriefingDispatch";
import {
  DEEP_REPORT_CATEGORIES,
  normalizeDeepCategories,
  type DeepReportCategoryId,
} from "../deepReportCategories";
import { deepReportDeepLink, type TraderDeepReportRef } from "./traderTerminalMail";

/**
 * 아침 한 통에 실리는 심층 보고서 다이제스트 — 정기 심층 보고서(07:30 KST)가 만들어
 * D1에 남기고, 같은 시각의 아침 메일이 이 요약을 자기 절로 싣는다.
 *
 * 왜 따로 남기나: 심층 보고서 본문은 Gmail 한도(약 102KB)에 가깝다. 모닝 메일(트레이더 노트 +
 * 시사점 브리핑)에 본문을 통째로 또 넣을 수 없어, 요약·절 수·전문 링크만 옮겨 싣는다.
 * 모닝 브리핑을 받는(active) 구독자는 이 절로 심층 보고서를 한 통 안에서 받고,
 * 모닝 브리핑을 끈 심층 전용 구독자는 지금처럼 따로 한 통을 받는다(아침 1통 원칙).
 *
 * 표가 없거나(마이그레이션 전 배포) D1이 잠깐 실패해도 발송은 그대로 간다 — 읽기·쓰기 실패는 조용히 넘긴다.
 */

export type DeepDigestLang = "ko" | "en";

export type DeepDigest = {
  dateKey: string;
  category: DeepReportCategoryId;
  lang: DeepDigestLang;
  title: string;
  summary: string;
  /** 본문 절 수 — 논문형 6단이면 6 */
  sections: number;
  source: "ai" | "rules";
};

export interface DeepDigestStore {
  put(digest: DeepDigest): Promise<void>;
  get(dateKey: string, category: DeepReportCategoryId, lang: DeepDigestLang): Promise<DeepDigest | null>;
}

function categoryLabel(category: DeepReportCategoryId, lang: DeepDigestLang): string {
  const def = DEEP_REPORT_CATEGORIES.find((c) => c.id === category);
  if (!def) return category;
  return lang === "ko" ? def.ko : def.en;
}

function trimSummary(raw: string, max = 520): string {
  const flat = raw.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

function isLang(v: unknown): v is DeepDigestLang {
  return v === "ko" || v === "en";
}

function parseCategory(raw: unknown): DeepReportCategoryId | null {
  const picked = normalizeDeepCategories(String(raw ?? ""));
  return picked[0] ?? null;
}

/** 다이제스트 → 모닝 메일의 심층 보고서 절 항목 (전문·PDF 링크 포함) */
export function digestToMailRef(digest: DeepDigest, publicBase: string): TraderDeepReportRef {
  return {
    id: `${digest.dateKey}:${digest.category}`,
    label: digest.title || categoryLabel(digest.category, digest.lang),
    date: digest.dateKey,
    summary: trimSummary(digest.summary),
    url: deepReportDeepLink(publicBase),
    pdfUrl: deepReportDeepLink(publicBase, { print: true }),
  };
}

/** D1 저장소 — 표나 연결이 없으면 읽기는 null, 쓰기는 조용히 넘어간다 */
export function d1DeepDigestStore(db: DispatchDb, log: (message: string) => void = () => {}): DeepDigestStore {
  return {
    async put(digest) {
      try {
        await db
          .prepare(
            `INSERT INTO trader_mail_deep_digests
               (date_key, category, lang, title, summary, sections, source, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(date_key, category, lang) DO NOTHING`,
          )
          .bind(
            digest.dateKey,
            digest.category,
            digest.lang,
            digest.title,
            digest.summary,
            digest.sections,
            digest.source,
            new Date().toISOString(),
          )
          .run();
      } catch (error) {
        log(`deep digest: write skipped — ${error instanceof Error ? error.message : "unknown"}`);
      }
    },
    async get(dateKey, category, lang) {
      try {
        const row = await db
          .prepare(
            `SELECT date_key, category, lang, title, summary, sections, source
             FROM trader_mail_deep_digests
             WHERE date_key = ?1 AND category = ?2 AND lang = ?3`,
          )
          .bind(dateKey, category, lang)
          .first<{
            date_key: string;
            category: string;
            lang: string;
            title: string;
            summary: string;
            sections: number;
            source: string;
          }>();
        if (!row) return null;
        const cat = parseCategory(row.category);
        if (!cat || !isLang(row.lang)) return null;
        const summary = trimSummary(String(row.summary ?? ""), 2_000);
        if (!summary) return null;
        const sections = Number(row.sections);
        return {
          dateKey: String(row.date_key),
          category: cat,
          lang: row.lang,
          title: String(row.title ?? "") || categoryLabel(cat, row.lang),
          summary,
          sections: Number.isFinite(sections) ? sections : 6,
          source: row.source === "ai" ? "ai" : "rules",
        };
      } catch (error) {
        log(`deep digest: read skipped — ${error instanceof Error ? error.message : "unknown"}`);
        return null;
      }
    },
  };
}

/** 테스트·단일 실행용 메모리 저장소 */
export function memoryDeepDigestStore(): DeepDigestStore & { keys: () => string[] } {
  const rows = new Map<string, DeepDigest>();
  const id = (d: Pick<DeepDigest, "dateKey" | "category" | "lang">) => `${d.dateKey}|${d.category}|${d.lang}`;
  return {
    async put(digest) {
      if (!rows.has(id(digest))) rows.set(id(digest), digest);
    },
    async get(dateKey, category, lang) {
      return rows.get(`${dateKey}|${category}|${lang}`) ?? null;
    },
    keys: () => [...rows.keys()],
  };
}
