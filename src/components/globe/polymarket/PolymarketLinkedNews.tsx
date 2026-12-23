"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/** 터미널 수신함(흑요석) 위의 호박색 딱지 — Polymarket 확률과 마켓 줄 */
const TERM_AMBER = "#f59e0b";
const TERM_AMBER_BORDER = "rgba(245,158,11,0.5)";
const TERM_AMBER_BG = "rgba(245,158,11,0.12)";
const TERM_TEXT = "#f1f5f9";

/**
 * 수신함 카드에 붙는 「Polymarket 42%」 딱지와, 그 아래 마켓으로 나가는 줄.
 *
 * 딱지는 카드(버튼) 안에 들어가므로 누를 수 없는 글자다 — 버튼 안에 버튼을 넣을 수 없다.
 * 마켓을 여는 일은 카드 아래 줄이 맡는다. 둘을 나눠 두면 카드를 눌러 사건 파일을 열던
 * 손버릇이 그대로 남고, 딱지는 «이 속보가 어느 마켓과 걸렸는지»만 말한다.
 *
 * 확률은 목록에서 받은 값 그대로 쓴다. 여기서 반올림하거나 다시 계산하지 않는다.
 */

export function PolymarketNewsBadge({
  lang,
  link,
}: {
  lang: LabelLanguage;
  link: NewsMarketLink;
}) {
  const en = lang === "en";
  const percent = formatProbabilityPercent(link.probability);
  const tip = en
    ? `This flash matched a live Polymarket market on subject and issue${percent === "—" ? "" : ` — ${percent} in the latest market list`}: ${link.question}`
    : `이 속보가 예측 시장과 같은 주체·사안으로 걸렸습니다${percent === "—" ? "" : ` — 최근 목록에서 ${percent}`}: ${link.question}`;
  return (
    <span
      className="border px-1 font-mono text-micro font-bold uppercase leading-[1.45] tracking-[0.02em]"
      style={{ borderColor: TERM_AMBER_BORDER, background: TERM_AMBER_BG, color: TERM_AMBER }}
      title={tip}
      data-polymarket-news-badge
    >
      Polymarket{" "}
      <span className="tabular-nums normal-case">{percent}</span>
    </span>
  );
}

export function PolymarketNewsLinkRow({
  lang,
  link,
  onOpen,
}: {
  lang: LabelLanguage;
  link: NewsMarketLink;
  onOpen: (marketId: string) => void;
}) {
  const en = lang === "en";
  return (
    <button
      type="button"
      onClick={() => onOpen(link.marketId)}
      title={en ? "Open this market's report" : "이 마켓의 보고서를 연다"}
      aria-label={
        en
          ? `Open the prediction market linked to this flash: ${link.question}`
          : `이 속보와 연결된 예측 시장 열기: ${link.question}`
      }
      className="inline-flex max-w-full items-center gap-1 rounded-[2px] border px-1 py-0.5 text-left font-mono text-micro leading-[1.4] transition-colors hover:bg-cv-amber/10"
      style={{ borderColor: TERM_AMBER_BORDER, color: TERM_AMBER }}
      data-polymarket-news-link
    >
      <span aria-hidden className="shrink-0 font-bold">
        ▸
      </span>
      <span className="shrink-0">{en ? "Prediction market" : "예측시장"}</span>
      <span className="min-w-0 truncate" style={{ color: TERM_TEXT }}>
        {link.question}
      </span>
      <span aria-hidden className="shrink-0">
        ↗
      </span>
    </button>
  );
}
