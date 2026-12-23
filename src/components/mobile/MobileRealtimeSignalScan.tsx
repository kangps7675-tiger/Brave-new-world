"use client";

import { useMemo } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { formatBaselineMultiple } from "@/lib/signalBaseline";
import {
  selectTraderTriggers,
  traderTriggerKindLabel,
  traderTriggerStateLabel,
} from "@/lib/traderGeopoliticalTriggers";
import {
  ALLIANCE_GREYZONE_BADGE,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  pickAllianceGreyzoneSignals,
} from "@/lib/allianceGreyzoneSignals";
import { announcementLabel, ddayLabel, physicalMovesFromItems } from "@/lib/liveDesk/signalBoard";
import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const MUTED = MT.text3;
const RULE = MT.line;
const WARM = MT.amber;
const WARN = MT.down;

/**
 * 폰 첫 화면 헤더 바로 아래 «실시간 시그널 스캔» — 0.5초 안에 터미널 신호가 보이게.
 *
 * 위에서부터: 물리 이상치 평시 대비 배수(×N.N) → 트레이더 선행 트리거 → 회색지대/동맹 조항 →
 * 다가오는 하드 카탈리스트 D-Day(보유 캘린더만). 보여 줄 것이 없으면 아무것도 그리지 않는다.
 * 추가 API 없이 지구본이 이미 들고 있는 항목·뉴스 풀만 읽는다.
 *
 * 2026-12-21: 이 줄이 물리 이상치(×N.N)의 단일 자리가 됐다. 「핵심 신호」 줄에 같은 배수가
 * 한 번 더 찍히던 중복을 걷어냈다.
 */
export function MobileRealtimeSignalScan({
  en,
  items,
  newsPool,
  onOpenCase,
  now = Date.now(),
}: {
  en: boolean;
  items: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  onOpenCase: (id: string) => void;
  now?: number;
}) {
  const physical = useMemo(() => physicalMovesFromItems(items, 2), [items]);
  const triggers = useMemo(() => selectTraderTriggers(newsPool, { now, limit: 2 }), [newsPool, now]);
  const greyzone = useMemo(() => pickAllianceGreyzoneSignals(newsPool, 1), [newsPool]);
  const nextEvent = useMemo(() => upcomingAnnouncements(new Date(now), 1)[0] ?? null, [now]);

  if (physical.length === 0 && triggers.length === 0 && greyzone.length === 0 && !nextEvent) return null;

  return (
    <section
      aria-label={en ? "Live signal scan" : "실시간 시그널 스캔"}
      data-mobile-realtime-signal-scan
      className="shrink-0 space-y-1 border-b px-3 py-2"
      style={{ borderColor: RULE, background: MT.bg }}
    >
      <p className="flex items-baseline gap-1.5 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: WARM }}>
        <span>{en ? "Live signal scan" : "실시간 시그널 스캔"}</span>
        <span className="font-medium normal-case tracking-normal" style={{ color: MT.muted }}>
          {en ? "before the news feed" : "기사 피드보다 먼저"}
        </span>
      </p>
      {physical.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onOpenCase(row.id)}
          className="flex min-h-[28px] w-full items-baseline gap-1.5 text-left active:opacity-80 motion-reduce:transition-none"
          data-mobile-realtime-signal="physical"
        >
          <span
            className="shrink-0 rounded-[2px] border px-1 font-mono text-micro font-bold tabular-nums"
            style={{ background: MT.downWash, borderColor: "rgba(239,68,68,0.55)", color: WARN }}
          >
            {formatBaselineMultiple(row.multiple)}
          </span>
          <span className="shrink-0 font-mono text-micro font-bold" style={{ color: WARM }}>
            {en ? "FLASH" : "물리"}
          </span>
          <span className="min-w-0 flex-1 truncate text-micro font-semibold" style={{ color: INK }}>
            {row.title}
          </span>
        </button>
      ))}
      {triggers.map((t) => (
        <button
          key={t.item.id}
          type="button"
          onClick={() => onOpenCase(t.item.id)}
          className="flex min-h-[28px] w-full items-baseline gap-1.5 text-left active:opacity-80 motion-reduce:transition-none"
          data-mobile-realtime-signal="trigger"
          data-mobile-realtime-trigger-kind={t.kind}
        >
          <span
            className="shrink-0 rounded-[2px] border px-1 font-mono text-micro font-bold"
            style={{ borderColor: "rgba(245,158,11,0.55)", background: MT.amberWash, color: WARM }}
          >
            {en ? "TRIGGER" : "트리거"} · {traderTriggerKindLabel(t.kind, en ? "en" : "ko")}
          </span>
          <span className="shrink-0 font-mono text-micro" style={{ color: MUTED }}>
            {traderTriggerStateLabel(t.state, en ? "en" : "ko")}
          </span>
          <span className="min-w-0 flex-1 truncate text-micro font-semibold" style={{ color: INK }}>
            {en ? t.item.title : t.item.titleKo?.trim() || t.item.title}
          </span>
        </button>
      ))}
      {greyzone.map((g) => (
        <button
          key={g.id}
          type="button"
          onClick={() => onOpenCase(g.id)}
          className="flex min-h-[28px] w-full items-baseline gap-1.5 text-left active:opacity-80 motion-reduce:transition-none"
          data-mobile-realtime-signal="greyzone"
        >
          <span
            className="shrink-0 rounded-[2px] border px-1 font-mono text-micro font-bold"
            style={{ borderColor: "rgba(56,189,248,0.55)", background: MT.infoWash, color: MT.info }}
          >
            {en ? ALLIANCE_GREYZONE_PHASE_LABEL[g.signal.phase].en : ALLIANCE_GREYZONE_PHASE_LABEL[g.signal.phase].ko}
          </span>
          <span className="shrink-0 font-mono text-micro" style={{ color: MUTED }}>
            {en ? ALLIANCE_GREYZONE_BADGE[g.signal.kind].en : ALLIANCE_GREYZONE_BADGE[g.signal.kind].ko}
          </span>
          <span className="min-w-0 flex-1 truncate text-micro font-semibold" style={{ color: INK }}>
            {en ? g.titleEn : g.titleKo}
          </span>
        </button>
      ))}
      {nextEvent ? (
        <p className="flex min-h-[28px] items-baseline gap-1.5 font-mono text-micro">
          <span
            className="shrink-0 rounded-[2px] border px-1 font-bold"
            style={{ borderColor: RULE, color: WARM }}
            data-mobile-realtime-dday
          >
            {ddayLabel(nextEvent.daysUntil, en)}
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: INK }}>
            {announcementLabel(nextEvent, en ? "en" : "ko")}
          </span>
          <span className="shrink-0 tabular-nums" style={{ color: MUTED }}>
            {nextEvent.date.slice(5)}
          </span>
        </p>
      ) : null}
      <p className="font-mono text-micro leading-none" style={{ color: MT.muted }}>
        {en ? "Reference only · not investment advice" : "참고 지표 · 투자 권유 아님"}
      </p>
    </section>
  );
}

export default MobileRealtimeSignalScan;
