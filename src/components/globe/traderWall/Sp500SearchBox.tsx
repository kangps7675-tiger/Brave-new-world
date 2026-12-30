"use client";

import { memo, useCallback, useId, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { SP500_CONSTITUENTS, sp500SectorLabel, sp500ShortName, type Sp500Constituent } from "@/lib/sp500";
import { searchConstituents, type Sp500SearchHit } from "@/lib/sp500Search";
import type { Sp500Quote } from "@/lib/sp500Treemap";
import { formatWallChangePct } from "@/lib/traderWall";

/**
 * 트레이더 월 「기업 검색」 — 히트맵 머리의 검색칸.
 *
 * 종목코드(NVDA·$AAPL·BRK.B)·회사명(앞부분·낱말)·한국어 이름(엔비디아)으로 현재 히트맵 유니버스의
 * 종목을 찾는다 — 기본 S&P 500 503종목, 나스닥 100 히트맵에서는 그 101종목(구성 종목 목록을 그대로 받는다).
 * 고르면(누르거나 ↑↓ + Enter) 부모의 `onSelect`가 히트맵 타일 강조·우측 관련 기업 소식·
 * 하단 「종목 상세」(차트 + 재무제표)를 그 종목으로 바꾼다. 바깥 호출 없이 저장소 표만 본다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const Sp500SearchBox = memo(function Sp500SearchBox({
  lang,
  quotes,
  onSelect,
  constituents = SP500_CONSTITUENTS,
  indexLabel = "S&P 500",
}: {
  lang: LabelLanguage;
  quotes: ReadonlyMap<string, Sp500Quote>;
  onSelect: (yahoo: string) => void;
  /** 검색 대상 구성 종목 — 기본은 S&P 500 503종목 */
  constituents?: readonly Sp500Constituent[];
  /** 검색칸 설명에 쓰는 지수 이름 — 「S&P 500」 · 「나스닥 100」 */
  indexLabel?: string;
}) {
  const en = lang === "en";
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hits = useMemo(() => searchConstituents(query, constituents), [query, constituents]);
  const showList = open && query.trim().length > 0;

  const choose = useCallback(
    (hit: Sp500SearchHit | undefined) => {
      if (!hit) return;
      onSelect(hit.yahoo);
      setQuery("");
      setOpen(false);
      setActive(0);
      inputRef.current?.blur();
    },
    [onSelect],
  );

  return (
    <div data-sp500-search className="relative">
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
        aria-label={en ? `Search ${indexLabel} companies` : `${indexLabel} 기업 검색`}
        placeholder={en ? "Search ticker · name" : "기업 검색 · 종목코드"}
        value={query}
        autoComplete="off"
        spellCheck={false}
        data-sp500-search-input
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((i) => (hits.length ? (i + 1) % hits.length : 0));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => (hits.length ? (i - 1 + hits.length) % hits.length : 0));
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(hits[active] ?? hits[0]);
          } else if (event.key === "Escape") {
            if (query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
            setOpen(false);
          }
        }}
        className={`h-5 w-36 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 font-mono text-micro leading-none text-cv-termText placeholder:text-cv-termMuted hover:border-cv-amber/60 ${FOCUS_RING}`}
      />
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          data-sp500-search-list
          aria-label={en ? "Matching companies" : "검색 결과"}
          className="absolute left-0 top-full z-30 mt-0.5 max-h-[min(60dvh,22rem)] w-72 max-w-[calc(100vw-9.75rem)] overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termPanel shadow-lg sm:max-w-[18rem]"
        >
          {hits.length === 0 ? (
            <li className="px-2 py-1.5 font-mono text-micro text-cv-termMuted">
              {en ? `No ${indexLabel} company matches` : `맞는 ${indexLabel} 기업이 없습니다`}
            </li>
          ) : (
            hits.map((hit, index) => {
              const quote = quotes.get(hit.yahoo);
              const change = quote?.changePercent ?? null;
              const tone = change == null ? "text-cv-termMuted" : change > 0 ? "text-cv-up" : change < 0 ? "text-cv-down" : "text-cv-termText2";
              const selected = index === active;
              return (
                <li
                  key={hit.yahoo}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={selected}
                  data-sp500-search-hit={hit.yahoo}
                  // blur보다 먼저 골라야 하므로 pointerdown — 터치·펜에서도 input blur 전에 잡힌다
                  onPointerDown={(event) => {
                    event.preventDefault();
                    choose(hit);
                  }}
                  // PointerEvent가 없는 옛 브라우저용 마우스 보강(둘 다 있으면 마우스는 pointerdown만 쓴다)
                  onMouseDown={(event) => {
                    if (typeof PointerEvent !== "undefined") return;
                    event.preventDefault();
                    choose(hit);
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={`flex min-h-9 cursor-pointer items-center gap-2 border-b border-cv-termLine px-2 py-1.5 font-mono text-micro leading-tight last:border-b-0 sm:min-h-0 sm:items-baseline sm:py-1 ${
                    selected ? "bg-cv-termLine text-cv-termText" : "text-cv-termText2"
                  }`}
                >
                  <span className="w-12 shrink-0 font-bold text-cv-termText">{hit.symbol}</span>
                  <span className="min-w-0 flex-1 truncate" title={hit.name}>
                    {sp500ShortName(hit.name)}
                    {hit.matchedAlias && hit.matchedAlias !== sp500ShortName(hit.name) ? (
                      <span className="text-cv-termMuted"> · {hit.matchedAlias}</span>
                    ) : null}
                    <span className="text-cv-termMuted"> · {sp500SectorLabel(hit.constituent.sector, lang)}</span>
                  </span>
                  <span className={`shrink-0 tabular-nums ${tone}`}>{change == null ? "—" : formatWallChangePct(change)}</span>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
});
