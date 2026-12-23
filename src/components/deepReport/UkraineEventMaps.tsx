"use client";

import { useState } from "react";
import { UKRAINE_EVENT_PERIODS, ukraineEventImagePath, type UkraineEventPeriod } from "@/lib/ukraineEvents/summary";

/**
 * 우크라이나 사안 보고서에 붙는 사건 지도(VIINA). 하루·7일·누적 중 하나씩 보여 준다.
 *
 * 그림은 하루에 한 번 만들어 R2에 올린다. 아직 올라오지 않았거나 읽지 못하면 이 칸 전체를 그리지 않는다.
 * 건수와 유형은 그림 안의 범례에 있다. VIINA는 제작물만 내보내는 정책이라 숫자 목록은 따로 두지 않는다.
 */

type Tone = { ink: string; muted: string; faint: string; rule: string };

const TAB: Record<UkraineEventPeriod, { ko: string; en: string }> = {
  day: { ko: "최근 하루", en: "Last day" },
  week: { ko: "최근 7일", en: "Last 7 days" },
  all: { ko: "전쟁 시작부터 누적", en: "Since the war began" },
};

const ALT: Record<UkraineEventPeriod, { ko: string; en: string }> = {
  day: { ko: "최근 하루 우크라이나 사건 보도 위치", en: "Locations of reported events in Ukraine on the last day" },
  week: { ko: "최근 7일 우크라이나 사건 보도 위치", en: "Locations of reported events in Ukraine over the last 7 days" },
  all: { ko: "전쟁 시작부터 지금까지 우크라이나 사건 보도 위치", en: "Locations of reported events in Ukraine since the start of the war" },
};

export function UkraineEventMaps({ en, tone, headingClassName }: { en: boolean; tone: Tone; headingClassName?: string }) {
  const [period, setPeriod] = useState<UkraineEventPeriod>("week");
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const lang = en ? "en" : "ko";
  return (
    <section className="mt-6" data-ukraine-event-maps>
      <h3 className={headingClassName ?? "text-caption font-bold"} style={{ color: tone.ink }}>
        {en ? "Event maps (VIINA)" : "사건 지도 (VIINA)"}
      </h3>
      <p className="mt-1 text-micro leading-relaxed" style={{ color: tone.muted }}>
        {en
          ? "Reported events plotted by location. The map is rebuilt once a day, and the counts by type are in the legend."
          : "보도된 사건을 위치별로 찍은 지도입니다. 하루에 한 번 새로 만들고, 유형별 건수는 그림 안 범례에 있습니다."}
      </p>
      <div role="tablist" aria-label={en ? "Map period" : "지도 기간"} className="mt-2 flex flex-wrap gap-1">
        {UKRAINE_EVENT_PERIODS.slice()
          .reverse()
          .map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={period === key}
              onClick={() => setPeriod(key)}
              className="border px-2 py-0.5 text-micro font-semibold"
              style={{
                borderColor: tone.rule,
                color: period === key ? "#FFFFFF" : tone.ink,
                background: period === key ? tone.ink : "transparent",
              }}
            >
              {TAB[key][lang]}
            </button>
          ))}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={period}
        src={ukraineEventImagePath(period)}
        alt={ALT[period][lang]}
        loading="lazy"
        onError={() => setFailed(true)}
        className="mt-2 block h-auto w-full border"
        style={{ borderColor: tone.rule }}
      />
      <p className="mt-1 text-micro leading-relaxed" style={{ color: tone.faint }}>
        {en
          ? "The events are machine-sorted from news articles, so counts do not equal the intensity of fighting. A place with few events may simply have few articles."
          : "기사를 기계로 분류한 사건이라 건수가 교전의 강도와 같지 않습니다. 사건이 적은 곳은 조용해서가 아니라 기사가 적어서일 수 있습니다."}
      </p>
    </section>
  );
}
