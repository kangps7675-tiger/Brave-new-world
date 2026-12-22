"use client";

import { useEffect, useMemo, useState } from "react";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import {
  REPLAY_DAYS,
  buildEventReplay,
  replayArticleCandidates,
  replayDisclaimer,
  replayDroppedNote,
  replayEmptyLabel,
  replayEnergyCandidates,
  replayItemClock,
  replayKindLabel,
  replayNewsCandidates,
  replayOfficialDocCandidates,
  replayOutageCandidates,
  replayPolymarketCandidates,
  replayPolledDocCandidates,
  replayUkmtoCandidates,
  type ReplayInputItem,
} from "@/lib/eventReplay";
import { stripRawUrls } from "@/lib/parchmentText";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { useEventReplayFeeds } from "@/components/globe/hooks/useEventReplayFeeds";

/**
 * 사건 7일 전 리플레이 — D-7 … D-day 시간축 바와 재생/일시정지 단추.
 *
 * 사건이 터진 날을 D-day로 두고, 그 앞선 7일(D-7)부터 하루씩 되감아 그날 공개된
 * 타임스탬프가 확인된 기록만 보여 준다. 새 유료 API·LLM 호출은 없다.
 *
 *  - 시각을 읽을 수 없는 항목은 어느 칸에도 넣지 않는다(개수만 밝힌다).
 *  - 비어 있는 날은 억지로 채우지 않고 「기록 없음 (미수신 포함)」으로 둔다.
 *  - 화면에는 「공개 타임스탬프 기준 시간순 나열 · 인과관계 단정 아님」 안내가 늘 붙는다.
 *  - 전환은 transform·opacity만 쓴다. 자동 재생은 사용자가 누를 때만 돌고 D-day에서 선다.
 *
 * 값은 `lib/eventReplay`가 만들고, 이 파일은 종이 위에 놓기만 한다(ParchmentDossier와 같은 팔레트).
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";

/** 재생 단추를 눌렀을 때 하루씩 넘기는 간격(ms) */
const PLAY_STEP_MS = 1400;

export type EventReplayScrubberProps = {
  en: boolean;
  /** 기준 시각 — 사건이 터진 시각(epoch ms). 이 날이 D-day다. 숫자가 아니면 아무것도 그리지 않는다 */
  anchorAt: number;
  /** 사건 좌표 — UKMTO 해상 경보·에너지 시설 이상을 같은 해역·권역인지 가른다 */
  anchorLat?: number | null;
  anchorLng?: number | null;
  /** 사건이 속한 나라 ISO2 — IODA 인터넷 장애 신호를 이 나라로 거른다 */
  anchorIso2?: string | null;
  /** 사건 자체를 D-day 칸에 놓을 때의 제목·출처·주소 */
  eventTitle?: string | null;
  eventSource?: string | null;
  eventUrl?: string | null;
  /** 사건 자체를 D-day 칸에 넣을지(기본 true) */
  includeEvent?: boolean;
  /** 사건 파일에 붙은 매칭 보도 — 발행 시각이 확인된 것만 배치된다 */
  articles?: readonly RelatedArticle[];
  /** 사건 글과 같은 사건을 다룬 보도 풀 — 7일 창에서 다시 거른다 */
  newsPool?: readonly NewsStreamItem[];
  newsText?: string | null;
  /** 사건과 맞은 공식 문서 — 날짜만 확인되므로 '날짜만'으로 적는다 */
  docs?: readonly OfficialDocMeta[];
  /** 자동 수집 공식 문서 중 사건과 맞은 것 */
  polledMatches?: readonly PolledDocMatch[];
  className?: string;
};

export function EventReplayScrubber({
  en,
  anchorAt,
  anchorLat = null,
  anchorLng = null,
  anchorIso2 = null,
  eventTitle = null,
  eventSource = null,
  eventUrl = null,
  includeEvent = true,
  articles = [],
  newsPool = [],
  newsText = "",
  docs = [],
  polledMatches = [],
  className = "",
}: EventReplayScrubberProps) {
  // 바깥 신호(UKMTO·IODA·에너지 이상·Polymarket)는 이미 있는 무료 라우트에서 한 번씩만 받아 온다
  const feeds = useEventReplayFeeds({ enabled: true, text: newsText ?? "" });

  const replay = useMemo(() => {
    const inputs: ReplayInputItem[] = [];
    if (includeEvent) {
      inputs.push({
        id: `event:${anchorAt}`,
        kind: "event",
        source: eventSource?.trim() || (en ? "This event" : "이 사건"),
        at: anchorAt,
        title: eventTitle?.trim() || (en ? "This event" : "이 사건"),
        url: eventUrl ?? null,
      });
    }
    inputs.push(...replayArticleCandidates(articles));
    const articleUrls = new Set(articles.map((a) => a.url).filter(Boolean));
    inputs.push(...replayNewsCandidates({ text: newsText ?? "", pool: newsPool, excludeUrls: articleUrls }));
    inputs.push(...replayOfficialDocCandidates(docs, en));
    inputs.push(...replayPolledDocCandidates(polledMatches, en));
    if (feeds.ukmto) {
      inputs.push(...replayUkmtoCandidates({ incidents: feeds.ukmto, anchorLat, anchorLng, en }));
    }
    if (feeds.outages) {
      inputs.push(...replayOutageCandidates({ alerts: feeds.outages, iso2: anchorIso2, en }));
    }
    if (feeds.energy) {
      inputs.push(...replayEnergyCandidates({ anomalies: feeds.energy, anchorLat, anchorLng, en }));
    }
    if (feeds.polymarket) {
      inputs.push(
        ...replayPolymarketCandidates({
          marketQuestion: feeds.polymarket.question,
          marketUrl: feeds.polymarket.url,
          inflections: feeds.polymarket.inflections,
          en,
        }),
      );
    }
    return buildEventReplay({ anchorAt, items: inputs });
  }, [
    en,
    anchorAt,
    anchorLat,
    anchorLng,
    anchorIso2,
    eventTitle,
    eventSource,
    eventUrl,
    includeEvent,
    articles,
    newsPool,
    newsText,
    docs,
    polledMatches,
    feeds,
  ]);

  // 화면에 열면 D-day(지금 사건)에서 시작한다 — 앞선 날은 사용자가 되감아 본다
  const [index, setIndex] = useState(REPLAY_DAYS - 1);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setIndex(REPLAY_DAYS - 1);
    setPlaying(false);
  }, [anchorAt]);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      setIndex((cur) => Math.min(REPLAY_DAYS - 1, cur + 1));
    }, PLAY_STEP_MS);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (playing && index >= REPLAY_DAYS - 1) setPlaying(false);
  }, [playing, index]);

  if (!replay) return null;

  const lastIndex = replay.buckets.length - 1;
  const bucket = replay.buckets[index] ?? replay.buckets[lastIndex]!;
  const dropped = replayDroppedNote({
    droppedNoTimestamp: replay.droppedNoTimestamp,
    droppedOutOfWindow: replay.droppedOutOfWindow,
    en,
  });

  const selectDay = (next: number) => {
    setPlaying(false);
    setIndex(Math.min(lastIndex, Math.max(0, next)));
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    // D-day에서 다시 누르면 D-7부터 처음부터 되감는다
    setIndex((cur) => (cur >= lastIndex ? 0 : cur));
    setPlaying(true);
  };

  return (
    <section
      aria-label={en ? "7-day replay before this event" : "사건 7일 전 리플레이"}
      data-dossier-replay
      className={`mt-5 ${className}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "7-day replay · D-7 → D-day" : "7일 전 리플레이 · D-7 → D-day"}
        </h3>
        <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }} data-dossier-replay-total>
          {en ? `${replay.total} with a timestamp` : `시각 확인 ${replay.total}건`}
        </span>
      </div>

      <p className="mt-1 text-meta leading-snug" style={{ color: MUTED }} data-dossier-replay-disclaimer>
        {replayDisclaimer(en)}
      </p>

      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          aria-pressed={playing}
          data-dossier-replay-toggle={playing ? "pause" : "play"}
          className="shrink-0 border px-2 py-1 font-mono text-micro font-semibold leading-none transition-opacity duration-150 hover:opacity-80 focus-visible:outline focus-visible:outline-1 motion-reduce:transition-none"
          style={{ borderColor: RULE, color: INK, background: playing ? "rgba(232,224,209,0.7)" : "transparent" }}
        >
          <span aria-hidden>{playing ? "❚❚" : "▶"}</span> {playing ? (en ? "Pause" : "일시정지") : en ? "Play" : "재생"}
        </button>

        <div
          role="group"
          aria-label={en ? "Choose a day, D-7 to D-day" : "날짜 고르기, D-7부터 D-day까지"}
          className="flex min-w-0 flex-1 items-stretch"
        >
          {replay.buckets.map((b, i) => {
            const active = i === index;
            const count = b.items.length;
            const countText = count > 0 ? (en ? `${count} item(s)` : `${count}건`) : replayEmptyLabel(en);
            return (
              <button
                key={b.label}
                type="button"
                onClick={() => selectDay(i)}
                aria-label={`${b.label} ${b.date} · ${countText}`}
                aria-pressed={active}
                data-dossier-replay-day={b.label}
                data-count={count}
                data-empty={b.empty ? "1" : "0"}
                className={`flex min-w-0 flex-1 flex-col items-center px-0.5 pb-0.5 pt-1 transition-opacity duration-200 focus-visible:outline focus-visible:outline-1 motion-reduce:transition-none ${
                  active ? "opacity-100" : "opacity-60 hover:opacity-90"
                }`}
              >
                <span
                  className="whitespace-nowrap font-mono text-micro leading-none tabular-nums"
                  style={{ color: active ? INK : FAINT, fontWeight: active ? 700 : 400 }}
                >
                  {b.label}
                </span>
                <span
                  aria-hidden
                  className="mt-1 h-[3px] w-full"
                  style={{
                    background: active ? INK : count > 0 ? MUTED : RULE,
                    transform: active ? "scaleY(2)" : "scaleY(1)",
                    transition: "transform 160ms ease-out",
                  }}
                />
                <span
                  className="mt-1 font-mono text-micro leading-none tabular-nums"
                  style={{ color: count > 0 ? BODY : FAINT }}
                >
                  {count > 0 ? count : "–"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="mt-2 border-t pt-2"
        style={{ borderColor: RULE_ROW }}
        data-dossier-replay-panel
        data-day={bucket.label}
        data-empty={bucket.empty ? "1" : "0"}
      >
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-mono text-micro font-bold tabular-nums" style={{ color: INK }}>
            {bucket.label}
          </span>
          <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
            {bucket.date} UTC
          </span>
          {bucket.empty ? null : (
            <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
              {en ? `${bucket.items.length} item(s)` : `${bucket.items.length}건`}
            </span>
          )}
        </p>

        {bucket.empty ? (
          <p className="mt-1.5 text-meta leading-snug" style={{ color: FAINT }} data-dossier-replay-empty>
            {replayEmptyLabel(en)}
          </p>
        ) : (
          <ul className="mt-1.5 max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {bucket.items.map((item) => {
              const href = safeHttpUrl(item.url);
              return (
                <li
                  key={item.id}
                  data-dossier-replay-item={item.kind}
                  className="border-b pb-1.5 last:border-b-0 last:pb-0"
                  style={{ borderColor: RULE_ROW }}
                >
                  <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-micro leading-snug">
                    <span className="font-mono font-semibold tabular-nums" style={{ color: INK }}>
                      {replayItemClock(item, en)}
                    </span>
                    <span className="font-mono uppercase tracking-[0.06em]" style={{ color: FAINT }}>
                      {replayKindLabel(item.kind, en)}
                    </span>
                    <span style={{ color: MUTED }}>{item.source}</span>
                  </p>
                  <p className="mt-0.5 text-meta leading-snug" style={{ color: BODY }}>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-1 underline-offset-2"
                        style={{ color: INK }}
                      >
                        {stripRawUrls(item.title)}
                      </a>
                    ) : (
                      stripRawUrls(item.title)
                    )}
                  </p>
                  {item.detail ? (
                    <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                      {stripRawUrls(item.detail)}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {dropped ? (
        <p
          className="mt-2 border-t pt-1.5 text-micro leading-relaxed"
          style={{ borderColor: RULE, color: FAINT, opacity: 0.85 }}
          data-dossier-replay-dropped
        >
          {dropped}
        </p>
      ) : null}
    </section>
  );
}
