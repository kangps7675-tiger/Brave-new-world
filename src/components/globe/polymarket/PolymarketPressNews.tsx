"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PressAxis, PressAxisItem } from "@/lib/polymarket/types";
import { PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";

/**
 * 보고서 창의 「연관 속보」 — 이 마켓에 실제로 걸린 속보를 제목·출처·시각과 함께 읽는다.
 *
 * 전에는 보도 축을 «협상 6건 · 격화 3건» 처럼 숫자로만 적고, 기사는 접어 둔 세부 칸에
 * 시각·출처만 한 줄씩 두었다. 그러면 무슨 기사가 이 마켓을 움직였는지 알 수 없다.
 * 여기서는 걸린 기사를 그대로 늘어놓고 원문으로 나가는 링크를 붙인다.
 *
 * 붙은 기사가 없으면 «연관 속보 없음»이라고 적는다 — 빈 칸으로 두지 않는다.
 */

/** 발행 시각 → "3시간 전" · "3h ago". 시각을 읽지 못하면 빈 글자 */
export function pressAgoLabel(at: string | number, now: number, en: boolean): string {
  const ts = typeof at === "number" ? at : Date.parse(at);
  if (!Number.isFinite(ts)) return "";
  const m = Math.max(0, Math.round((now - ts) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

/** 목록이 비었을 때도 화면이 «왜 비었는지» 말할 수 있게 세 갈래로 나눈다 */
export type PressNewsState = "loading" | "unavailable" | "empty" | "listed";

export function pressNewsState(press: PressAxis | null, loading: boolean): PressNewsState {
  if (press == null) return loading ? "loading" : "unavailable";
  const rows = press.items ?? press.samples;
  return rows.length > 0 ? "listed" : "empty";
}

export function PolymarketPressNews({
  lang,
  press,
  loading = false,
  now,
}: {
  lang: LabelLanguage;
  press: PressAxis | null;
  loading?: boolean;
  /** 테스트·스냅숏에서 시각을 고정할 때 */
  now?: number;
}) {
  const en = lang === "en";
  const rows: PressAxisItem[] = press ? (press.items ?? press.samples) : [];
  const state = pressNewsState(press, loading);
  const at = now ?? Date.now();

  return (
    <section
      className="border"
      style={{ borderColor: PM_RULE, background: PM_PAPER_SOFT }}
      aria-label={en ? "Linked breaking news" : "연관 속보"}
      data-polymarket-press-news
    >
      <div className="flex items-baseline gap-2 border-b px-3 py-1.5" style={{ borderColor: PM_RULE }}>
        <span className="font-mono text-micro font-semibold uppercase tracking-[0.12em]" style={{ color: PM_MUTED }}>
          {en ? "Linked breaking news" : "연관 속보"}
        </span>
        {press ? (
          <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: PM_FAINT }}>
            {en ? `last ${press.windowHours}h · ${press.total} items` : `최근 ${press.windowHours}시간 · ${press.total}건`}
          </span>
        ) : null}
      </div>

      {state === "loading" ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
          {en ? "Checking the news stream…" : "속보를 확인하는 중…"}
        </p>
      ) : state === "unavailable" ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
          {en ? "The news stream could not be read, so no item could be attached." : "속보를 읽지 못해 붙일 기사를 확인하지 못했습니다."}
        </p>
      ) : state === "empty" ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }} data-polymarket-press-empty>
          {en ? "No linked breaking news" : "연관 속보 없음"}
        </p>
      ) : (
        <ul data-polymarket-press-list>
          {rows.map((item, index) => {
            const title = en ? item.title : item.titleKo?.trim() || item.title;
            const ago = pressAgoLabel(item.at, at, en);
            return (
              <li key={item.url} style={index > 0 ? { borderTop: `1px solid ${PM_RULE}` } : undefined}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-3 py-2 transition-colors hover:bg-[#F3E6C8]"
                  data-polymarket-press-item
                >
                  <span className="block text-sm font-semibold leading-snug" style={{ color: PM_INK }}>
                    {title}
                    <span aria-hidden className="ml-1 font-mono text-micro" style={{ color: PM_FAINT }}>
                      ↗
                    </span>
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-mono text-micro" style={{ color: PM_FAINT }}>
                    <span className="truncate" style={{ color: PM_BODY }}>
                      {item.source}
                    </span>
                    {ago ? <span>· {ago}</span> : null}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}

      {press?.match === "fallback" ? (
        <p className="border-t px-3 py-1.5 text-micro leading-snug" style={{ borderColor: PM_RULE, color: PM_WARN }}>
          {en
            ? "No item carried the exact action wording of the question, so items on the same theater and subject are shown."
            : "질문의 행위어와 정확히 맞는 기사가 없어, 같은 무대·주체를 다룬 기사를 보여 줍니다."}
        </p>
      ) : null}
    </section>
  );
}
