"use client";

import { useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  NAVAL_COUNTRY_COLORS,
  NAVAL_OCEAN_ORDER,
  countNavalItems,
  groupNavalItemsByCountry,
  navalActivityNote,
  navalCountryLabel,
  navalKindLabel,
  navalOceanLabel,
  navalSourceLabel,
  rankNavalCountries,
  type NavalActivityCounts,
  type NavalActivityItem,
  type NavalActivityResult,
  type NavalCountryCode,
  type NavalOceanId,
} from "@/lib/maritime/navalActivity";

type Status = "idle" | "loading" | "ok" | "error";

type Props = {
  lang: LabelLanguage;
  compact?: boolean;
  items: NavalActivityItem[];
  counts: NavalActivityCounts | null;
  warningScan: NavalActivityResult["warningScan"] | null;
  sources: NavalActivityResult["sources"] | null;
  dataAsOf: string | null;
  status: Status;
  ocean: NavalOceanId | "all";
  country: NavalCountryCode | "all";
  onOceanChange: (next: NavalOceanId | "all") => void;
  onCountryChange: (next: NavalCountryCode | "all") => void;
  /** 지구본에 핀으로 올릴지 */
  layerOn: boolean;
  onToggleLayer: (next: boolean) => void;
  onGoToLocation?: (lat: number, lng: number) => void;
  /**
   * 카드를 눌렀을 때 — 있으면 지도가 먼저 그 좌표로 날아가 착지한 뒤 상세 창이 열린다.
   * 없으면 예전처럼 그 자리에서 펼쳐진다(inline).
   */
  onOpenItem?: (item: NavalActivityItem) => void;
  onRetry?: () => void;
};

const INK = "text-[#141310]";
const PAPER = "bg-[#F5EFE4]";
const HAIRLINE = "border-[#141310]/15";

/** 날짜만 짧게 — 자료가 언제 것인지가 중요하지 시각까지는 필요 없다 */
function shortDate(value: string | null): string {
  if (!value) return "";
  const text = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text.replace(/-/g, ".") : value.slice(0, 16);
}

/**
 * 우측 도크 「5대양」 — 각국 군사 해양활동을 바다·국가로 갈라 본다.
 *
 * 위: 바다 칩(태평양·대서양·인도양·북극해·남극해) → 아래: 국가 칩.
 * 목록은 국가별로 묶고, 한 건을 펴면 국가·해역·출처 유형·원문 근거·원문 링크가 나온다.
 * 국가를 못 붙인 경보는 "국가 미상"으로 두고 관할 구역만 적는다 — 지어내지 않는다.
 */
export function NavalActivityPanel({
  lang,
  compact = false,
  items,
  counts,
  warningScan,
  sources,
  dataAsOf,
  status,
  ocean,
  country,
  onOceanChange,
  onCountryChange,
  layerOn,
  onToggleLayer,
  onGoToLocation,
  onOpenItem,
  onRetry,
}: Props) {
  const en = lang === "en";
  const [openId, setOpenId] = useState<string | null>(null);

  const groups = useMemo(() => groupNavalItemsByCountry(items), [items]);
  const visibleCounts = useMemo(() => countNavalItems(items), [items]);

  const oceanChips: Array<{ id: NavalOceanId | "all"; label: string; count: number }> = [
    { id: "all", label: en ? "All oceans" : "5대양 전체", count: counts?.total ?? items.length },
    ...NAVAL_OCEAN_ORDER.filter((id) => (counts?.byOcean[id] ?? 0) > 0).map((id) => ({
      id,
      label: navalOceanLabel(id, en ? "en" : "ko"),
      count: counts?.byOcean[id] ?? 0,
    })),
  ];

  /**
   * 국가 칩은 활동량 상위 20개국까지만 — 나머지는 "전체"에서 국가별 묶음으로 본다.
   * 20위 밖 나라를 이미 고른 상태라면 그 칩도 함께 남긴다.
   */
  const rankedCountries = counts ? rankNavalCountries(counts, 0) : [];
  const topCountries = rankedCountries.slice(0, 20);
  const chipCountries = (() => {
    const list = [...topCountries];
    if (country !== "all" && country !== "UNKNOWN" && !list.includes(country)) list.push(country);
    if ((counts?.byCountry.UNKNOWN ?? 0) > 0) list.push("UNKNOWN");
    return list;
  })();

  const countryChips: Array<{ id: NavalCountryCode | "all"; label: string; count: number }> = [
    { id: "all", label: en ? "All" : "전체", count: counts?.total ?? items.length },
    ...chipCountries.map((id) => ({
      id,
      label: navalCountryLabel(id, en ? "en" : "ko"),
      count: counts?.byCountry[id] ?? 0,
    })),
  ];

  return (
    <div className={`${PAPER} ${INK} flex min-h-0 flex-col`}>
      <header className={`flex items-center justify-between gap-2 border-b ${HAIRLINE} px-2.5 py-1.5`}>
        <h3 className="font-parchment text-meta font-bold tracking-tight">
          {en ? "Five oceans · naval activity" : "5대양 · 각국 군사 해양활동"}
        </h3>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={layerOn}
            onClick={() => onToggleLayer(!layerOn)}
            className={`rounded-sm border px-1.5 py-0.5 font-sans text-micro font-semibold transition motion-reduce:transition-none ${
              layerOn
                ? "border-[#141310] bg-[#141310] text-[#F5EFE4]"
                : "border-[#141310]/30 text-[#141310]/70 hover:border-[#141310]/60"
            }`}
            title={en ? "Show on globe" : "지구본에 표시"}
          >
            {en ? "Globe" : "지구본"}
          </button>
          <span className="font-mono text-micro tabular-nums text-[#141310]/60">
            {visibleCounts.total}
          </span>
        </div>
      </header>

      <div className={`flex flex-wrap gap-1 border-b ${HAIRLINE} px-2 py-1.5`}>
        {oceanChips.map((chip) => {
          const active = ocean === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onOceanChange(chip.id)}
              aria-pressed={active}
              className={`rounded-sm border px-1.5 py-0.5 font-sans text-micro font-semibold transition motion-reduce:transition-none ${
                active
                  ? "border-[#141310] bg-[#141310] text-[#F5EFE4]"
                  : "border-[#141310]/25 text-[#141310]/75 hover:border-[#141310]/50"
              }`}
            >
              {chip.label}
              <span className="ml-1 font-mono tabular-nums opacity-70">{chip.count}</span>
            </button>
          );
        })}
      </div>

      <div className={`flex flex-wrap gap-1 border-b ${HAIRLINE} px-2 py-1.5`}>
        {countryChips.map((chip) => {
          const active = country === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onCountryChange(chip.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-sans text-micro font-semibold transition motion-reduce:transition-none ${
                active
                  ? "border-[#141310] bg-[#141310] text-[#F5EFE4]"
                  : "border-[#141310]/25 text-[#141310]/75 hover:border-[#141310]/50"
              }`}
            >
              {chip.id !== "all" ? (
                <span
                  aria-hidden
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: NAVAL_COUNTRY_COLORS[chip.id] }}
                />
              ) : null}
              {chip.label}
              <span className="font-mono tabular-nums opacity-70">{chip.count}</span>
            </button>
          );
        })}
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto ${compact ? "max-h-[52vh]" : ""}`}>
        {status === "loading" && !counts ? (
          <p className="px-3 py-4 font-sans text-meta text-[#141310]/60">
            {en ? "Reading warnings…" : "경보를 읽는 중…"}
          </p>
        ) : null}
        {status === "error" ? (
          <div className="px-3 py-4">
            <p className="font-sans text-meta text-[#7a1f1f]">
              {en ? "No response from the server." : "못 받음. 서버가 응답하지 않았습니다."}
            </p>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className={`mt-2 rounded-sm border border-[#141310]/30 px-2 py-0.5 font-sans text-micro font-semibold ${INK}`}
              >
                {en ? "Retry" : "다시 시도"}
              </button>
            ) : null}
          </div>
        ) : null}
        {status !== "error" && visibleCounts.total === 0 && status !== "loading" ? (
          <p className="px-3 py-4 font-sans text-meta text-[#141310]/60">
            {en
              ? "No military naval activity matches this filter. Nothing in the warnings or reports."
              : "이 조건에 맞는 군사 해양활동이 없습니다. 경보와 보도에도 없음."}
          </p>
        ) : null}

        {groups.length > 0 ? (
          <p className={`border-b ${HAIRLINE} px-2.5 py-1 font-sans text-micro text-[#141310]/55`}>
            {en
              ? `By activity, top ${Math.min(topCountries.length, 20)} of ${rankedCountries.length} countries`
              : `활동량 순 — ${rankedCountries.length}개국 중 상위 ${Math.min(topCountries.length, 20)}개국`}
          </p>
        ) : null}

        {groups.map((group) => (
          <section key={group.country} className={`border-b ${HAIRLINE}`}>
            <div className="flex items-center gap-1.5 px-2.5 py-1">
              <span
                aria-hidden
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: NAVAL_COUNTRY_COLORS[group.country] }}
              />
              <h4 className="font-sans text-micro font-bold uppercase tracking-wide">
                {navalCountryLabel(group.country, en ? "en" : "ko")}
              </h4>
              {group.country === "UNKNOWN" ? (
                <span className="font-sans text-micro text-[#141310]/55">
                  {en ? "(jurisdiction only)" : "(관할 구역만 표기)"}
                </span>
              ) : null}
              <span className="ml-auto font-mono text-micro tabular-nums text-[#141310]/60">
                {group.items.length}
              </span>
            </div>
            <ul>
              {group.items.map((item) => {
                const open = openId === item.id;
                return (
                  <li key={item.id} className={`border-t ${HAIRLINE}`}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!onOpenItem) {
                          setOpenId(open ? null : item.id);
                          return;
                        }
                        // 카드를 누르면 지도가 먼저 날아가 착지한 뒤 상세 창이 열린다 — 여기서 창을 열지 않는다
                        if (open) setOpenId(null);
                        else onOpenItem(item);
                      }}
                      aria-expanded={onOpenItem ? undefined : open}
                      aria-haspopup={onOpenItem ? "dialog" : undefined}
                      className="flex w-full items-start gap-2 px-2.5 py-1.5 text-left hover:bg-[#141310]/[0.04]"
                    >
                      <span
                        aria-hidden
                        className="mt-1 inline-block h-3 w-[3px] shrink-0 rounded-sm"
                        style={{ background: NAVAL_COUNTRY_COLORS[item.country] }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-parchment text-meta font-semibold leading-snug">
                          {en ? item.titleEn : item.titleKo}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-sans text-micro text-[#141310]/60">
                          <span>{navalKindLabel(item.kind, en ? "en" : "ko")}</span>
                          <span aria-hidden>·</span>
                          <span>{navalOceanLabel(item.ocean, en ? "en" : "ko")}</span>
                          <span aria-hidden>·</span>
                          <span>{navalSourceLabel(item.sourceType, en ? "en" : "ko")}</span>
                          {item.observedAt ? (
                            <>
                              <span aria-hidden>·</span>
                              <span className="font-mono tabular-nums">
                                {shortDate(item.observedAt)}
                              </span>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </button>

                    {open ? (
                      <div className="px-2.5 pb-2.5 pt-1">
                        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 font-sans text-micro">
                          <dt className="text-[#141310]/55">{en ? "Country" : "국가"}</dt>
                          <dd>
                            {navalCountryLabel(item.country, en ? "en" : "ko")}
                            {item.country === "UNKNOWN"
                              ? en
                                ? " — the warning names no navy; only the area is known."
                                : " — 경보에 주체가 없습니다. 관할 구역만 확인됩니다."
                              : null}
                          </dd>
                          {item.attribution ? (
                            <>
                              <dt className="text-[#141310]/55">
                                {en ? "Basis" : "국가 판단 근거"}
                              </dt>
                              <dd>
                                {item.attribution === "named-actor"
                                  ? en
                                    ? "Navy, ship or coast guard named in the warning"
                                    : "경보 원문에 해군·함정·해안경비대가 적혀 있음"
                                  : en
                                    ? "Country or place named in the warning (no navy or unit named)"
                                    : "경보 원문에 적힌 국가·지명 기준 (훈련 주체는 명시 없음)"}
                              </dd>
                            </>
                          ) : null}
                          <dt className="text-[#141310]/55">{en ? "Ocean" : "해역"}</dt>
                          <dd>{navalOceanLabel(item.ocean, en ? "en" : "ko")}</dd>
                          <dt className="text-[#141310]/55">{en ? "Source" : "출처"}</dt>
                          <dd>
                            {navalSourceLabel(item.sourceType, en ? "en" : "ko")}
                            <span className="text-[#141310]/60">
                              {" · "}
                              {en ? item.sourceNameEn : item.sourceNameKo}
                            </span>
                          </dd>
                          {item.jurisdictionKo ? (
                            <>
                              <dt className="text-[#141310]/55">
                                {en ? "Jurisdiction" : "관할 구역"}
                              </dt>
                              <dd>{en ? item.jurisdictionEn : item.jurisdictionKo}</dd>
                            </>
                          ) : null}
                          <dt className="text-[#141310]/55">
                            {en ? "Position" : "위치 성격"}
                          </dt>
                          <dd>
                            {item.precision === "warning-area"
                              ? en
                                ? "Centre of the warning area (not a ship track)"
                                : "경보 구역 중심 (배의 항적 아님)"
                              : item.precision === "approx"
                                ? en
                                  ? "Approximate point published with the report"
                                  : "보도에 적힌 대략 지점"
                                : item.precision === "reported-area"
                                  ? en
                                    ? "Centre of the sea area named in the report"
                                    : "보도에 적힌 해역의 대략 중심"
                                  : en
                                    ? "No position in the source"
                                    : "자료에 위치 없음"}
                          </dd>
                        </dl>

                        {item.kind === "hazardous-operations" ? (
                          <p className="mt-2 font-sans text-micro leading-relaxed text-[#141310]/65">
                            {en
                              ? "The warning closes off a range or an exercise area but names neither the navy nor the activity."
                              : "경보가 훈련·시험 구역을 막아 두었지만, 어떤 나라 군이 무엇을 하는지는 적혀 있지 않습니다."}
                          </p>
                        ) : null}

                        {item.evidenceQuote ? (
                          <blockquote className={`mt-2 border-l-2 border-[#141310]/30 pl-2 font-parchment text-micro leading-relaxed text-[#141310]/80`}>
                            {item.evidenceQuote}
                          </blockquote>
                        ) : null}

                        {/* 원문 인용 밑에 번역을 따로 붙인다 — 인용을 번역문으로 갈아치우지 않는다 */}
                        {item.evidenceQuote && (en ? item.quoteEn : item.quoteKo) ? (
                          <p className="mt-1 pl-2 font-parchment text-micro leading-relaxed text-[#141310]/65">
                            <span className="font-sans text-[#141310]/45">{en ? "Translation" : "번역"}</span>{" · "}
                            {en ? item.quoteEn : item.quoteKo}
                          </p>
                        ) : null}

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {item.lat != null && item.lng != null && onGoToLocation ? (
                            <button
                              type="button"
                              onClick={() => onGoToLocation(item.lat as number, item.lng as number)}
                              className="rounded-sm border border-[#141310]/30 px-2 py-0.5 font-sans text-micro font-semibold hover:border-[#141310]/60"
                            >
                              {en ? "Go to on globe" : "지구본에서 보기"}
                            </button>
                          ) : null}
                          {item.sourceUrl ? (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-sans text-micro font-semibold underline decoration-[#141310]/40 underline-offset-2 hover:decoration-[#141310]"
                            >
                              {en ? "Open source ↗" : "원문 열기 ↗"}
                            </a>
                          ) : (
                            <span className="font-sans text-micro text-[#141310]/50">
                              {en ? "No source link" : "원문 링크 없음"}
                            </span>
                          )}
                        </div>

                        {item.originalText && item.sourceType === "nga-warning" ? (
                          <details className="mt-2">
                            <summary className="cursor-pointer font-sans text-micro font-semibold text-[#141310]/70">
                              {en ? "Warning text (as issued)" : "경보 원문 (영문 그대로)"}
                            </summary>
                            <p className="mt-1 break-words font-mono text-micro leading-relaxed text-[#141310]/75">
                              {item.originalText}
                            </p>
                          </details>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <footer className={`border-t ${HAIRLINE} px-2.5 py-1.5`}>
        <p className="font-sans text-micro leading-relaxed text-[#141310]/65">
          {navalActivityNote(en ? "en" : "ko")}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-sans text-micro text-[#141310]/50">
          {dataAsOf ? (
            <span>
              {en ? "Data as of" : "자료 시각"} {shortDate(dataAsOf)}
            </span>
          ) : null}
          {warningScan ? (
            <span>
              {en
                ? `Warnings read ${warningScan.scanned} · military ${warningScan.military} · country ${warningScan.attributed} (navy named ${warningScan.namedActor}, country only ${warningScan.statedCountry})`
                : `경보 ${warningScan.scanned}건 중 군사 ${warningScan.military}건 · 국가 확인 ${warningScan.attributed}건(해군 명시 ${warningScan.namedActor}·국가 표기만 ${warningScan.statedCountry})`}
            </span>
          ) : null}
          {sources && !sources.reports ? (
            <span>{en ? "· no approved navy reports yet" : "· 승인된 해군 동향 보도 없음"}</span>
          ) : null}
          {sources && !sources.news ? (
            <span>{en ? "· naval news feed not received" : "· 해상군사 보도 못 받음"}</span>
          ) : null}
          {sources && !sources.exercises ? (
            <span>{en ? "· exercise records not received" : "· 군사훈련 기록 못 받음"}</span>
          ) : null}
          {sources && !sources.officialDocs ? (
            <span>{en ? "· official releases not received" : "· 공식 발표 못 받음"}</span>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
