"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LineIcon } from "@/components/ui/LineIcon";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import {
  briefingVoiceLang,
  buildBriefingScript,
  speechSupported,
} from "@/lib/mobileApp/briefingSpeech";
import { haptic } from "@/lib/mobileApp/haptics";
import {
  EVIDENCE_STATUS_ORDER,
  evidenceStatusLabel,
  evidenceStatusLine,
  evidenceStatusOf,
  evidenceTally,
  verdictEvidenceHint,
} from "@/lib/mobileApp/evidenceStatus";
import type { WatchChange, WatchMap } from "@/lib/mobileApp/watchlist";
import { MobileCardPhoto } from "@/components/mobile/MobileCardPhoto";
import { MobileVerdictBadge } from "@/components/mobile/MobileVerdictBadge";
import type { MobileCardPhoto as CardPhoto } from "@/lib/mobileFeed/cardPhoto";
import { IntelEscalationBadge } from "@/components/globe/IntelEscalationBadge";
import type { EscalationAssessment } from "@/lib/intel/escalationAssessment";
import { summaryRepeatsTitle } from "@/lib/mobileApp/todayCards";

import { MT } from "@/components/mobile/mobileTerminal";

const PAPER = MT.bg;
const CARD = MT.panel;
const INK = MT.text;
const BODY = MT.text2;
const MUTED = MT.text3;
const RULE = MT.line;
const WARM = MT.amber;

/** 세게 보여야 하는 카드의 테두리 색 — 단독 보도, 확전 3단계, 핵·전략 */
function strongAccent(verdict: FlashVerdict, intel?: EscalationAssessment | null): string | null {
  if (intel?.kind === "nuclear") return MT.down;
  if (intel && intel.level === 3) return "#fb923c";
  if (verdict === "solo") return MT.down;
  return null;
}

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
  /** 카드 사진 — 사건 id → 사진. 없으면 사진 칸을 그리지 않는다 */
  photos?: ReadonlyMap<string, CardPhoto>;
  /** 카드의 확전·핵 등급 — 위험한 사건만 배지로 세운다 */
  intelById?: ReadonlyMap<string, EscalationAssessment>;
};

/**
 * 사건 탭 맨 위의 「오늘 핵심 3장」.
 *
 * 출근길에 30초만 내주는 사람을 위해 세 장을 가로로 늘어놓는다. 옆으로 넘기면
 * 다음 장이 손끝에 걸리고, 카드를 누르면 그 사건 파일이 열린다. 옆의 「1분 듣기」는
 * 같은 세 장을 소리로 읽어 주므로 걸으면서도 오늘 흐름을 잡을 수 있다.
 *
 * 카드마다 두 가지를 더한다. 하나는 확인 상태 옆의 한 줄 해설로, "왜 이 상태인가요?"에
 * 카드가 들고 온 숫자만으로 답한다. 다른 하나는 카드 아래 「근거 상태」 줄로,
 * 확인됨·일부·미확인과 매체 수, 정부 문서 수를 적는다. 위쪽 줄은 세 장의 근거 상태를 센다.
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
  photos,
  intelById,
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
  const tally = evidenceTally(rows);

  return (
    <section
      className="shrink-0 border-b px-0 pb-2 pt-2"
      style={{ borderColor: RULE, background: PAPER }}
      aria-label={en ? "Today's three cards" : "오늘 핵심 3장"}
      data-mobile-today-cards
    >
      <div className="flex items-baseline gap-2 px-3">
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: WARM }}>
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
            className="ml-auto flex min-h-[36px] shrink-0 items-center rounded-[2px] border px-2 font-mono text-micro font-semibold active:bg-cv-termLine/40 motion-reduce:transition-none"
            style={{
              borderColor: speaking ? INK : "rgba(245,158,11,0.55)",
              background: speaking ? MT.amber : "transparent",
              color: speaking ? MT.bg : MT.amber,
            }}
          >
            {speaking ? (en ? "■ Stop" : "■ 멈춤") : en ? "▶ 1 min" : "▶ 1분 듣기"}
          </button>
        ) : null}
      </div>

      <p
        className="mt-1 flex flex-wrap items-baseline gap-x-2 px-3 font-mono text-micro tabular-nums"
        style={{ color: MUTED }}
        data-mobile-today-evidence
      >
        <span className="font-semibold" style={{ color: INK }}>
          {en ? "Evidence" : "근거 상태"}
        </span>
        {EVIDENCE_STATUS_ORDER.map((status) => (
          <span key={status} className="tabular-nums" data-mobile-today-evidence-count={status}>
            {evidenceStatusLabel(status, en)} {tally[status]}
          </span>
        ))}
      </p>

      <div
        ref={deckRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const width = el.clientWidth || 1;
          setPage(Math.round(el.scrollLeft / width));
        }}
        className="mt-1.5 flex snap-x snap-mandatory items-start gap-2 overflow-x-auto px-3 pb-1"
      >
        {rows.map((row, index) => {
          const watched = Boolean(watch[row.id]);
          const hint = verdictEvidenceHint(row, en);
          /** 제목과 사실상 같은 문장이면 요약을 다시 찍지 않는다(2026-12-20) */
          const summary = row.summary && !summaryRepeatsTitle(row.title, row.summary) ? row.summary : null;
          const status = evidenceStatusOf(row.verdict);
          const photo = photos?.get(row.id) ?? null;
          const intel = intelById?.get(row.id) ?? null;
          const accent = strongAccent(row.verdict, intel);
          return (
            <div
              key={row.id}
              className="relative w-[86%] shrink-0 snap-center"
              data-mobile-today-card={row.id}
              data-mobile-today-card-evidence={status}
              data-mobile-today-card-strong={accent ? "1" : undefined}
            >
              <div
                className="min-h-[7.5rem] overflow-hidden rounded-[2px] border pb-1.5"
                style={{ borderColor: accent ?? RULE, borderLeftWidth: accent ? 3 : 1, background: CARD }}
              >
                <button
                  type="button"
                  onClick={() => onOpen(row.id)}
                  className="block w-full rounded-t-[2px] pb-1 text-left transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
                  style={{ color: INK }}
                  aria-label={
                    en
                      ? `Open case file: ${row.title}. Why this status: ${hint}`
                      : `사건 파일 열기: ${row.title}. 왜 이 상태인가요? ${hint}`
                  }
                >
                  {photo ? <MobileCardPhoto photo={photo} en={en} ratio="wide" /> : null}
                  <span className={`block px-3 ${photo ? "pt-2" : "pt-2 pr-11"}`}>
                    {/* 배지 줄 — 판정 배지와 축 배지만. 위치·순번은 빼서 좁은 폭에서 한눈에 읽히게(2026-12-20) */}
                    <span className="flex flex-wrap items-center gap-1.5">
                      <MobileVerdictBadge
                        verdict={row.verdict}
                        count={row.sourceCount}
                        en={en}
                        place="today"
                        tone="terminal"
                      />
                      {intel ? <IntelEscalationBadge assessment={intel} en={en} tone="terminal" /> : null}
                      <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                        {index + 1}/{rows.length}
                      </span>
                    </span>
                    <span className="mt-1.5 block line-clamp-2 text-caption font-bold leading-snug">
                      {row.title}
                    </span>
                    {summary ? (
                      <span className="mt-1 block line-clamp-2 text-micro leading-relaxed" style={{ color: BODY }}>
                        {summary}
                      </span>
                    ) : null}
                    <span
                      className="mt-1 block text-micro leading-relaxed"
                      style={{ color: MUTED }}
                      data-mobile-today-hint={row.id}
                    >
                      <span className="font-semibold" style={{ color: WARM }}>
                        {en ? "Why this status? " : "왜 이 상태인가요? "}
                      </span>
                      {hint}
                    </span>
                  </span>
                </button>
                <p
                  className="mt-1 truncate px-3 text-micro tabular-nums"
                  style={{ color: MUTED }}
                  data-mobile-today-evidence-status={row.id}
                >
                  <span className="font-semibold" style={{ color: INK }}>
                    {en ? "Evidence: " : "근거 상태: "}
                  </span>
                  {evidenceStatusLine(row, en)}
                </p>
              </div>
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
                className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-[2px] border text-caption active:bg-cv-termLine/40 motion-reduce:transition-none"
                style={{
                  borderColor: watched ? "rgba(245,158,11,0.7)" : RULE,
                  background: watched ? MT.amber : "rgba(15,23,42,0.92)",
                  color: watched ? MT.bg : MUTED,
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
              style={{ background: index === page ? MT.amber : RULE }}
            />
          ))}
        </div>
      ) : null}

      {changeCount > 0 ? (
        <button
          type="button"
          onClick={() => {
            const first = changes[0];
            haptic("tap");
            onAcknowledge(first.id, first.now);
            onOpen(first.id);
          }}
          className="mx-3 mt-1.5 flex w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-[2px] border px-2 py-1.5 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
          style={{ borderColor: "rgba(245,158,11,0.6)", background: MT.amberWash, color: INK }}
          data-mobile-watch-change
        >
          <span className="shrink-0 text-micro font-bold" style={{ color: WARM }}>
            {en ? "Watch" : "지켜보기"}
          </span>
          <span className="min-w-0 truncate text-micro">
            {changes
              .slice(0, 2)
              .map((c) => {
                const kind =
                  c.kind === "verdict"
                    ? en
                      ? "status changed"
                      : "판정 바뀜"
                    : en
                      ? `new document ${c.newDocs}`
                      : `새 문서 ${c.newDocs}`;
                return `${c.title ?? c.id} · ${kind}`;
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
        className="mx-3 mb-1.5 mt-1.5 flex min-h-[36px] w-[calc(100%-1.5rem)] items-center gap-1.5 text-left text-micro"
        style={{ color: MUTED }}
        data-mobile-mail-link
      >
        <LineIcon name="mail" size={12} />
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
