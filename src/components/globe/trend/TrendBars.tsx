"use client";

import { DESK_NUM } from "@/components/globe/desk/DeskPanel";

export type BarItem = {
  id: string;
  label: string;
  /** 막대 길이를 정하는 값 (null = 집계 실패/없음) */
  value: number | null;
  /** 오른쪽에 작게 붙는 보조 숫자 */
  note?: string;
  failed?: boolean;
};

type Props = {
  items: BarItem[];
  unit: string;
  digits?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  emptyText: string;
  /** 집계 실패 행의 표기 */
  missingText?: string;
};

/**
 * 가로 막대 비교 — 같은 창(최근 30일) 안에서 지역끼리 견주는 용도.
 * 절대값이 아니라 그 창의 최대값 대비 길이로 그린다.
 */
export function TrendBars({ items, unit, digits = 2, selectedId, onSelect, emptyText, missingText = "집계 없음" }: Props) {
  const max = Math.max(0, ...items.map((it) => it.value ?? 0));
  const live = items.filter((it) => !it.failed);
  if (live.length === 0 || max <= 0) {
    return <p className="px-2 py-2 text-micro text-amber-200/50">{emptyText}</p>;
  }

  return (
    <ul className="divide-y divide-amber-600/10">
      {items.map((item) => {
        const pct = item.value == null || max <= 0 ? 0 : (item.value / max) * 100;
        const on = selectedId === item.id;
        const disabled = !onSelect || item.failed || item.value == null;
        const Row = disabled ? "div" : "button";
        return (
          <li key={item.id}>
            <Row
              {...(disabled
                ? {}
                : {
                    type: "button" as const,
                    onClick: () => onSelect?.(item.id),
                    title: item.label,
                  })}
              className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-2 px-2 py-[3px] text-left ${
                on ? "bg-amber-500/10" : disabled ? "" : "hover:bg-amber-500/[0.06]"
              }`}
            >
              <span className="min-w-0">
                <span
                  className={`block truncate text-micro ${
                    on ? "text-amber-50" : "text-amber-100/85"
                  }`}
                >
                  {item.label}
                </span>
                <span className="mt-[2px] block h-[3px] w-full bg-amber-500/10">
                  <span
                    className="block h-full bg-amber-400/70"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </span>
              </span>
              <span className={`${DESK_NUM} text-right text-micro text-amber-100/90`}>
                {item.failed || item.value == null ? (
                  <span className="text-amber-200/45">{missingText}</span>
                ) : (
                  <>
                    {item.value.toFixed(digits).replace(/\.0+$/, "")}
                    <span className="text-amber-200/55">{unit}</span>
                  </>
                )}
                {item.note ? (
                  <span className="block text-micro text-amber-200/45">{item.note}</span>
                ) : null}
              </span>
            </Row>
          </li>
        );
      })}
    </ul>
  );
}
