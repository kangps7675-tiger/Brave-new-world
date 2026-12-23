"use client";

import { CRINK_INBOX_TAGS, type CrinkInboxTag } from "@/data/crinkWatch";
import {
  crinkInboxBadges,
  filterInboxRowsByTag,
  kstShort,
  type CrinkInboxRow,
} from "@/lib/crinkWatch";

const TERM = {
  line: "#334155",
  panel: "#0f172a",
  raised: "#1e293b",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  muted: "#94a3b8",
  text2: "#cbd5e1",
} as const;

/**
 * 속보수신함(실시간 속보 데스크) 안의 CRINK 필터 칩 줄.
 *
 * `중·러·이·북 · 사이버 · 외교 · 핵/사보타주` 를 누르면 4국 OSINT·사이버 권고·외교 채널·핵/지진/사보타주 신호만
 * 최신순으로 걸러 보여 준다. 각 줄은 국가·주제 배지와 1차 근거(원문 ↗)를 함께 단다.
 * 칩을 다시 누르면 해제되고 원래 속보 목록으로 돌아간다.
 */
export function CrinkInboxSection({
  rows,
  counts,
  tag,
  onTagChange,
  en,
  onSelectItem,
}: {
  rows: readonly CrinkInboxRow[];
  counts: Record<CrinkInboxTag, number>;
  tag: CrinkInboxTag | null;
  onTagChange: (tag: CrinkInboxTag | null) => void;
  en: boolean;
  onSelectItem: (id: string) => void;
}) {
  const filtered = tag ? filterInboxRowsByTag(rows, tag) : [];
  const activeMeta = tag ? CRINK_INBOX_TAGS.find((t) => t.id === tag) : null;
  return (
    <div data-crink-inbox-filter>
      <div
        className="flex flex-wrap items-center gap-1 border-b px-3 py-1.5"
        style={{ borderColor: TERM.line, background: TERM.panel }}
        role="group"
        aria-label={en ? "CRINK signal filters" : "중·러·이·북 신호 필터"}
      >
        <span className="mr-1 font-mono text-micro font-bold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
          {en ? "CRINK signals" : "4국 신호"}
        </span>
        {CRINK_INBOX_TAGS.map((t) => {
          const on = tag === t.id;
          const count = counts[t.id] ?? 0;
          return (
            <button
              key={t.id}
              type="button"
              data-crink-inbox-chip={t.id}
              aria-pressed={on}
              title={en ? t.hintEn : t.hintKo}
              onClick={() => onTagChange(on ? null : t.id)}
              className={`inline-flex items-baseline gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                on
                  ? "border-cv-amber bg-cv-amber/15 text-cv-amberText font-semibold"
                  : count > 0
                    ? "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                    : "border-cv-termLine/60 bg-transparent text-cv-termMuted"
              }`}
            >
              <span>{en ? t.en : t.ko}</span>
              <span className="tabular-nums opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      {tag ? (
        <div data-crink-inbox-rows={tag}>
          {activeMeta ? (
            <p className="flex items-baseline gap-2 border-b px-3 py-1 font-mono text-micro" style={{ borderColor: TERM.line, color: TERM.muted }}>
              <span className="font-semibold" style={{ color: TERM.cyan }}>
                {en ? activeMeta.en : activeMeta.ko}
              </span>
              <span className="min-w-0 flex-1 truncate">{en ? activeMeta.hintEn : activeMeta.hintKo}</span>
              <span className="shrink-0 tabular-nums">
                {en ? `${filtered.length} items` : `${filtered.length}건`}
              </span>
            </p>
          ) : null}
          {filtered.length === 0 ? (
            <p className="px-3 py-4 text-micro leading-relaxed" style={{ color: TERM.muted }}>
              {en
                ? "No CRINK signal matched in the current flash pool. The feeds refresh every few minutes."
                : "지금 받은 속보·피드에서 걸린 신호가 없습니다. 피드는 몇 분마다 새로 들어옵니다."}
            </p>
          ) : (
            <ul>
              {filtered.slice(0, 40).map((row) => {
                const badges = crinkInboxBadges(row, en ? "en" : "ko");
                return (
                  <li
                    key={row.key}
                    data-crink-inbox-row={row.key}
                    className="border-b"
                    style={{ borderColor: TERM.line }}
                  >
                    <div className="flex items-start gap-2 px-3 py-2">
                      {row.kind === "stack" ? (
                        <button
                          type="button"
                          onClick={() => onSelectItem(row.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="block font-sans text-caption font-semibold leading-snug text-cv-termText hover:text-cv-amberText">
                            <span className="line-clamp-2">{row.title}</span>
                          </span>
                        </button>
                      ) : row.url ? (
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="block font-sans text-caption font-semibold leading-snug text-cv-termText hover:text-cv-amberText">
                            <span className="line-clamp-2">{row.title}</span>
                          </span>
                        </a>
                      ) : (
                        <span className="min-w-0 flex-1 font-sans text-caption font-semibold leading-snug text-cv-termText">
                          <span className="line-clamp-2">{row.title}</span>
                        </span>
                      )}
                      {row.url ? (
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-crink-inbox-source
                          className="shrink-0 font-mono text-micro underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                          style={{ color: TERM.cyan }}
                        >
                          {en ? "Source ↗" : "원문 ↗"}
                        </a>
                      ) : null}
                    </div>
                    <div
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-3 pb-1.5 font-mono text-micro"
                      style={{ color: TERM.muted }}
                    >
                      <span className="shrink-0 tabular-nums">{kstShort(row.at)}</span>
                      <span className="min-w-0 max-w-[9rem] truncate">{row.source}</span>
                      {badges.map((b) => (
                        <span
                          key={b}
                          className="shrink-0 rounded-[2px] border px-1 py-[1px] leading-none"
                          style={{ borderColor: TERM.line, color: TERM.text2, background: TERM.raised }}
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default CrinkInboxSection;
