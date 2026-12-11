"use client";

import { useCallback, useEffect, useState } from "react";
import { haptic } from "@/lib/mobileApp/haptics";
import { todayKey } from "@/lib/mobileApp/todayLearning";
import {
  currentStreak,
  dayDetailLine,
  readDaySignals,
  recordDay,
  stampLabel,
  streakHint,
  summarizeDay,
  type DaySummary,
} from "@/lib/mobileApp/dailyStreak";
import { SITE_URL } from "@/lib/siteUrl";

const CARD = "#FBF6EA";
const PAPER = "#F5EFE4";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const OK = "#1F4630";

/** PC 웹 지구본으로 바로 들어가는 주소. 소개 모달은 건너뛴다. */
const DESKTOP_LINK = `${SITE_URL}/?enter=1`;
const DESKTOP_HOST = SITE_URL.replace(/^https?:\/\//, "");

export type MobileDailyStampCardProps = {
  en: boolean;
  /** 예측 카드에서 오늘 답을 골랐는지 — 저장소를 다시 읽지 않아도 바로 반영된다 */
  predicted?: boolean;
};

function sameSummary(a: DaySummary, b: DaySummary): boolean {
  return (
    a.readToday === b.readToday &&
    a.lessonsDone === b.lessonsDone &&
    a.predicted === b.predicted &&
    a.actions === b.actions &&
    a.goalMet === b.goalMet
  );
}

/**
 * 사건 탭의 「오늘 브리핑 확인」 표시와 연속 확인일.
 *
 * 하루치를 끝낸 사람에게 확인 표시를 남기고, 며칠째 이어 봤는지 보여 준다. 여기서 끝내면
 * 브리핑만 읽고 마는 앱이 되므로, 이어서 PC 웹의 3D 지구본으로 넘어가는 한 줄을
 * 같은 카드에 둔다. 오늘 읽은 해협·군사 움직임을 웹에서 선박·위성 레이어까지 입체로
 * 볼 수 있다는 것 — 폰에서 본 사람이 웹으로 넘어올 이유다.
 *
 * 진도는 이 폰의 저장소만 본다(계정 없음). 다른 탭에서 카드를 읽거나 「내 나라」
 * 해설을 펼치면 돌아올 때 다시 읽어 확인 표시를 채운다.
 */
export function MobileDailyStampCard({ en, predicted = false }: MobileDailyStampCardProps) {
  const [summary, setSummary] = useState<DaySummary>(() => summarizeDay({}));
  const [streak, setStreak] = useState(0);
  const [copy, setCopy] = useState<"idle" | "ok" | "fail">("idle");

  const sync = useCallback(() => {
    if (typeof window === "undefined") return;
    const day = todayKey();
    const next = readDaySignals(window.localStorage, day, predicted);
    const record = recordDay(window.localStorage, day, next);
    setSummary((prev) => (sameSummary(prev, next) ? prev : next));
    setStreak(currentStreak(record, day));
  }, [predicted]);

  useEffect(() => {
    sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener("focus", sync);
    window.addEventListener("storage", sync);
    document.addEventListener("visibilitychange", onVisible);
    // 같은 탭에서 카드를 읽으면 storage 이벤트가 오지 않는다. 확인 표시가 늦게 차는 일이
    // 없도록 가볍게 다시 센다(저장소 읽기 두 번).
    const timer = window.setInterval(sync, 20_000);
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [sync]);

  useEffect(() => {
    if (copy !== "ok") return;
    const timer = window.setTimeout(() => setCopy("idle"), 4_000);
    return () => window.clearTimeout(timer);
  }, [copy]);

  async function copyDesktopLink() {
    haptic("tap");
    try {
      await navigator.clipboard.writeText(DESKTOP_LINK);
      setCopy("ok");
    } catch {
      setCopy("fail");
    }
  }

  const done = summary.goalMet;
  const stamp = stampLabel(done, en);
  const detail = dayDetailLine(summary, en);
  const hint = streakHint(streak, done, en);
  const copyLabel =
    copy === "ok" ? (en ? "Copied ✓" : "복사됨 ✓") : en ? "Copy PC link" : "PC 웹 주소 복사";

  return (
    <section
      className="shrink-0 border-b px-3 pb-2 pt-2"
      style={{ borderColor: RULE, background: PAPER }}
      aria-label={en ? "Today's briefing check" : "오늘 브리핑 확인"}
      data-mobile-daily-stamp
      data-mobile-daily-stamp-done={done ? "true" : "false"}
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-sm border-2"
          style={{
            borderColor: done ? OK : RULE,
            borderStyle: done ? "solid" : "dashed",
            color: OK,
            background: done ? CARD : "transparent",
            transform: done ? "rotate(-6deg)" : undefined,
          }}
        >
          <span className="text-caption font-black leading-none">{done ? "✓" : ""}</span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
            {en ? "Today's briefing" : "오늘의 브리핑"}
          </h2>
          <p className="mt-0.5 text-caption font-bold" style={{ color: done ? OK : INK }}>
            {stamp}
          </p>
          <p className="text-micro tabular-nums" style={{ color: BODY }}>
            {detail}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className="text-body font-black tabular-nums leading-none"
            style={{ color: done ? OK : MUTED }}
          >
            {streak}
          </p>
          <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
            {en ? "in a row" : "연속 브리핑"}
          </p>
        </div>
      </div>

      <div className="mt-2 border-t pt-1.5" style={{ borderColor: RULE }}>
        <p className="text-micro" style={{ color: BODY }}>
          {en
            ? "The strait and military moves you just read continue on the PC 3D globe board, with the shipping and satellite layers in depth."
            : "방금 본 해협·군사 움직임은 PC 웹 3D 지구본 상황판에서 선박·위성 레이어까지 이어서 볼 수 있습니다."}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <p className="min-w-0 flex-1 text-micro" style={{ color: MUTED }}>
            {hint}
          </p>
          <button
            type="button"
            onClick={() => void copyDesktopLink()}
            data-mobile-daily-stamp-copy
            className="shrink-0 rounded-full border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: copy === "ok" ? OK : RULE, color: copy === "ok" ? OK : INK }}
          >
            {copyLabel}
          </button>
        </div>
        {copy !== "idle" ? (
          <p role="status" aria-live="polite" className="mt-1 text-micro" style={{ color: MUTED }}>
            {copy === "ok"
              ? en
                ? `Paste ${DESKTOP_HOST} in your PC browser.`
                : `PC 브라우저에 붙여넣으면 바로 열립니다. (${DESKTOP_HOST})`
              : en
                ? `Could not copy. Type ${DESKTOP_HOST} in your PC browser.`
                : `복사하지 못했습니다. PC 브라우저 주소창에 ${DESKTOP_HOST} 을 입력해 주세요.`}
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default MobileDailyStampCard;
