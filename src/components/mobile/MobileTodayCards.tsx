"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import {
  briefingVoiceLang,
  buildBriefingScript,
  speechSupported,
} from "@/lib/mobileApp/briefingSpeech";
import { haptic } from "@/lib/mobileApp/haptics";
import type { WatchChange, WatchMap } from "@/lib/mobileApp/watchlist";

const PAPER = "#F5EFE4";
const CARD = "#FBF6EA";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

const VERDICT_STYLE: Record<FlashVerdict, { bg: string; fg: string }> = {
  confirmed: { bg: "#1F4630", fg: "#F2EFE6" },
  likely: { bg: "#8A5A12", fg: "#FBF3E2" },
  nodata: { bg: "#6B6459", fg: "#F2EFE6" },
};

function dayLabel(at: number, en: boolean): string {
  if (!Number.isFinite(at)) return "";
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return "";
  return en
    ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : d.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
}

export type MobileTodayCardsProps = {
  /** 오늘 볼 카드 세 장 — 고르는 일은 `lib/mobileApp/todayCards`가 한다 */
  rows: readonly MobileFeedRow[];
  en: boolean;
  onOpen: (id: string) => void;
  watch: WatchMap;
  onToggleWatch: (id: string, snapshot: { verdict: FlashVerdict; docCount: number }) => void;
  /** 별표 단 사건 중 달라진 것 */
  changes: readonly WatchChange[];
  /** 지켜보던 사건을 열었을 때 — 달라진 표시를 지운다 */
  onAcknowledge: (id: string, snapshot: { verdict: FlashVerdict; docCount: number }) => void;
  /** 아침 메일 신청 자리로 데려간다 */
  onOpenMail: () => void;
};

/**
 * 사건 탭 맨 위의 「오늘 핵심 3장」.
 *
 * 출근길에 30초만 내주는 사람을 위해 세 장을 가로로 늘어놓는다. 옆으로 넘기면
 * 다음 장이 손끝에 걸리고, 카드를 누르면 그 사건 파일이 열린다. 옆의 「1분 듣기」는
 * 같은 세 장을 소리로 읽어 주므로 걸으면서도 오늘 흐름을 잡을 수 있다.
 */
export function MobileTodayCards({
  rows,
  en,
  onOpen,
  watch,
  onToggleWatch,
  changes,
  onAcknowledge,
  onOpenMail,
}: MobileTodayCardsProps) {
  const [speaking, setSpeaking] = useState(false);
  const [speechOk, setSpeechOk] = useState(false);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setSpeechOk(speechSupported());
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    };
  }, []);

  const script = useMemo(() => buildBriefingScript(rows, en), [rows, en]);

  function toggleSpeech() {
    if (!speechOk || !script) return;
    const synth = window.speechSynthesis;
    haptic("tap");
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(script);
    utter.lang = briefingVoiceLang(en);
    utter.rate = 1;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utter);
  }

  if (rows.length === 0) return null;

  const changeCount = changes.length;

  return (
    <section
      className="shrink-0 border-b px-0 pb-2 pt-2"
      style={{ borderColor: RULE, background: PAPER }}
      aria-label={en ? "Today's three cards" : "오늘 핵심 3장"}
      data-mobile-today-cards
    >
      <div className="flex items-baseline gap-2 px-3">
        <h2 className="text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
          {en ? "Today, 3 cards" : "오늘 핵심 3장"}
        </h2>
        <span className="text-micro tabular-nums" style={{ color: MUTED }}>
          {dayLabel(rows[0].at, en)}
        </span>
        {speechOk ? (
          <button
            type="button"
            onClick={toggleSpeech}
            aria-pressed={speaking}
            data-mobile-briefing-listen
            className="ml-auto shrink-0 rounded-full border px-2 py-0.5 text-micro font-semibold"
            style={{
              borderColor: speaking ? INK : RULE,
              background: speaking ? INK : "transparent",
              color: speaking ? PAPER : INK,
            }}
          >
            {speaking ? (en ? "■ Stop" : "■ 멈춤") : en ? "▶ 1 min" : "▶ 1분 듣기"}
          </button>
        ) : null}
      </div>

      <div
        ref={deckRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const width = el.clientWidth || 1;
          setPage(Math.round(el.scrollLeft / width));
        }}
        className="mt-1.5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-1"
      >
        {rows.map((row, index) => {
          const watched = Boolean(watch[row.id]);
          const style = VERDICT_STYLE[row.verdict];
          return (
            <div
              key={row.id}
              className="relative w-[86%] shrink-0 snap-center"
              data-mobile-today-card={row.id}
            >
              <button
                type="button"
                onClick={() => onOpen(row.id)}
                className="h-[7.5rem] w-full rounded-sm border px-3 pb-2 pt-2 pr-9 text-left transition-colors active:bg-[#EDE4D2] motion-reduce:transition-none"
                style={{ borderColor: INK, background: CARD, color: INK }}
                aria-label={en ? `Open case file: ${row.title}` : `사건 파일 열기: ${row.title}`}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-flex shrink-0 items-center rounded-sm px-1.5 py-0.5 text-micro font-semibold"
                    style={{ background: style.bg, color: style.fg }}
                  >
                    {flashVerdictLabel(row.verdict, en ? "en" : "ko")}
                    {row.verdict === "nodata" ? "" : ` · ${row.sourceCount}`}
                  </span>
                  <span className="min-w-0 truncate text-micro" style={{ color: MUTED }}>
                    {row.place}
                  </span>
                  <span className="ml-auto shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
                    {index + 1}/{rows.length}
                  </span>
                </span>
                <span className="mt-1.5 block line-clamp-2 text-caption font-bold leading-snug">
                  {row.title}
                </span>
                {row.summary ? (
                  <span className="mt-1 block line-clamp-2 text-micro leading-relaxed" style={{ color: BODY }}>
                    {row.summary}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => {
                  haptic("watch");
                  onToggleWatch(row.id, { verdict: row.verdict, docCount: row.docCount });
                }}
                aria-pressed={watched}
                aria-label={
                  watched
                    ? en
                      ? "Stop watching this case"
                      : "이 사건 지켜보기 그만두기"
                    : en
                      ? "Watch this case"
                      : "이 사건 지켜보기"
                }
                data-mobile-today-watch={row.id}
                className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-sm border text-caption"
                style={{
                  borderColor: watched ? INK : RULE,
                  background: watched ? INK : "transparent",
                  color: watched ? PAPER : MUTED,
                }}
              >
                {watched ? "★" : "☆"}
              </button>
            </div>
          );
        })}
      </div>

      {rows.length > 1 ? (
        <div className="flex items-center justify-center gap-1 pt-0.5" aria-hidden>
          {rows.map((row, index) => (
            <span
              key={row.id}
              className="h-1 w-1 rounded-full"
              style={{ background: index === page ? INK : RULE }}
            />
          ))}
        </div>
      ) : null}

      {changeCount > 0 ? (
        <button
          type="button"
          onClick={() => {
            const first = changes[0];
            const row = rows.find((r) => r.id === first.id);
            haptic("tap");
            if (row) {
              onAcknowledge(first.id, { verdict: row.verdict, docCount: row.docCount });
              onOpen(first.id);
            }
          }}
          className="mx-3 mt-1.5 flex w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-sm border px-2 py-1.5 text-left"
          style={{ borderColor: "#8A5A12", background: "#FBF3E2", color: INK }}
          data-mobile-watch-change
        >
          <span className="shrink-0 text-micro font-bold" style={{ color: "#8A5A12" }}>
            {en ? "Watch" : "지켜보기"}
          </span>
          <span className="min-w-0 truncate text-micro">
            {changes
              .slice(0, 2)
              .map((c) => {
                const row = rows.find((r) => r.id === c.id);
                const kind =
                  c.kind === "verdict"
                    ? en
                      ? "status changed"
                      : "판정 바뀜"
                    : en
                      ? `new document ${c.newDocs}`
                      : `새 문서 ${c.newDocs}`;
                return `${row?.title ?? c.id} · ${kind}`;
              })
              .join(" / ")}
          </span>
          <span className="ml-auto shrink-0 text-micro font-semibold" style={{ color: INK }}>
            {en ? "Open →" : "열기 →"}
          </span>
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => {
          haptic("tap");
          onOpenMail();
        }}
        className="mx-3 mt-1.5 flex w-[calc(100%-1.5rem)] items-center gap-1.5 text-left text-micro"
        style={{ color: MUTED }}
        data-mobile-mail-link
      >
        <span aria-hidden>✉</span>
        <span className="min-w-0 truncate">
          {en ? "Get this as one email at 7 a.m." : "이 흐름을 매일 아침 7시 메일 한 통으로"}
        </span>
        <span className="ml-auto shrink-0 font-semibold" style={{ color: INK }}>
          {en ? "Sign up →" : "신청 →"}
        </span>
      </button>
    </section>
  );
}

export default MobileTodayCards;
