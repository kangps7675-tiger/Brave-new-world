"use client";

import { useCallback, useEffect, useState } from "react";
import type { DailyPrompt } from "@/lib/dailyPrompt";
import {
  applyLocalSettle,
  cacheLocalPick,
  localAnalystTierLabel,
  nextUtcRankDate,
  prevUtcRankDate,
  readDailyPredictPrefs,
  type DailyPredictPrefs,
} from "@/lib/dailyPredictPrefs";
import { getOrCreatePredictionDeviceId } from "@/lib/predictionDeviceId";
import { trackEvent } from "@/lib/trackClient";
import { markBriefingStep } from "@/lib/dailyBriefingProgress";
import { renderTensionStreakCard } from "@/lib/tensionStreakCard";
import { shareOrDownloadImageBlob } from "@/lib/captureShareImage";
import { haptic } from "@/lib/mobileApp/haptics";
import { MobileDailyStampCard } from "@/components/mobile/MobileDailyStampCard";

const CARD = "#FBF6EA";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const UP = "#1F4630";
const DOWN = "#8A2F2A";

export type MobilePredictCardProps = {
  en: boolean;
};

/**
 * 사건 탭 위쪽의 하루 한 문제 예측.
 *
 * 서버가 내려 주는 오늘의 물음에 UP/DOWN 하나를 눌러 답한다. 픽은 기기에 먼저 남기고
 * 서버에도 보내며, 어제 결과가 정산됐으면 연속 적중을 기기에서 갱신한다.
 * 기록이 쌓이면 옆의 「자랑」으로 카드 한 장을 만들어 카톡·X에 바로 보낼 수 있다.
 *
 * 위에는 「오늘 브리핑 확인」 카드가 붙는다. 물음을 못 받아 예측 칸이 비어도
 * 확인 표시는 그대로 보인다 — 오늘 읽은 진도는 예측과 상관없이 남는 기록이기 때문이다.
 */
export function MobilePredictCard({ en }: MobilePredictCardProps) {
  const targetDate = nextUtcRankDate();
  const [prompt, setPrompt] = useState<DailyPrompt | null>(null);
  const [pick, setPick] = useState<"up" | "down" | null>(null);
  const [prefs, setPrefs] = useState<DailyPredictPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "ok" | "err">("idle");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const local = readDailyPredictPrefs();
    setPrefs(local);
    const cached = local.picks[targetDate];
    if (cached === "up" || cached === "down") setPick(cached);

    let cancelled = false;
    void (async () => {
      try {
        const [promptRes, statsRes] = await Promise.all([
          fetch(`/api/daily-prompt?date=${encodeURIComponent(targetDate)}`, { cache: "no-store" }),
          fetch(
            `/api/daily-predict/stats?date=${encodeURIComponent(prevUtcRankDate())}&kind=tension-dir`,
            { cache: "no-store" },
          ),
        ]);
        if (promptRes.ok && !cancelled) {
          const data = (await promptRes.json()) as { prompt?: DailyPrompt | null };
          if (data.prompt) setPrompt(data.prompt);
        }
        if (statsRes.ok && !cancelled) {
          const data = (await statsRes.json()) as {
            stats?: { winnerEntityId?: string | null; total?: number } | null;
          };
          if (data.stats?.winnerEntityId && (data.stats.total ?? 0) > 0) {
            setPrefs(
              applyLocalSettle({
                targetDate: prevUtcRankDate(),
                winnerEntityId: data.stats.winnerEntityId,
              }),
            );
          }
        }
      } catch {
        /* 물음을 못 받아도 화면은 그대로 둔다 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetDate]);

  const submit = useCallback(
    async (dir: "up" | "down") => {
      if (busy) return;
      haptic("pick");
      const prev = pick;
      setPick(dir);
      setBusy(true);
      setStatus("idle");
      try {
        const deviceId = getOrCreatePredictionDeviceId();
        const res = await fetch("/api/daily-predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetDate, kind: "tension-dir", pickEntityId: dir, deviceId }),
        });
        if (!res.ok) {
          setPick(prev);
          setStatus("err");
          return;
        }
        cacheLocalPick(targetDate, dir);
        setPrefs(readDailyPredictPrefs());
        setStatus("ok");
        markBriefingStep("predict");
        trackEvent(
          prev ? "daily_predict_change" : "daily_predict_submit",
          { targetDate, kind: "tension-dir", pick: dir },
          { lang: en ? "en" : "ko" },
        );
      } catch {
        setPick(prev);
        setStatus("err");
      } finally {
        setBusy(false);
      }
    },
    [busy, pick, targetDate, en],
  );

  const streak = prefs?.streak ?? 0;
  const hits = prefs?.hits ?? 0;
  const attempts = prefs?.attempts ?? 0;
  const hitRate = attempts > 0 ? Math.round((100 * hits) / attempts) : null;

  async function shareRecord() {
    if (sharing) return;
    haptic("tap");
    setSharing(true);
    try {
      const tierLabel = localAnalystTierLabel(en ? "en" : "ko", prefs ?? undefined);
      const blob = await renderTensionStreakCard({
        lang: en ? "en" : "ko",
        streak,
        lastHit: prefs?.lastHit ?? null,
        label: en ? "Today's read" : "오늘의 한 수",
        pick,
        date: targetDate,
        tierLabel,
        hits,
        attempts,
      });
      if (!blob) return;
      await shareOrDownloadImageBlob(
        blob,
        `conflict-view-${targetDate}.png`,
        en ? "My record on CONFLICT-VIEW" : "CONFLICT-VIEW 예측 기록",
        en
          ? `${hitRate != null ? `${hitRate}% hit rate` : "My read"} · ${streak}-day streak`
          : `${hitRate != null ? `적중률 ${hitRate}%` : "오늘의 한 수"} · 연속 ${streak}일`,
      );
    } catch {
      /* 공유를 취소해도 화면은 그대로 */
    } finally {
      setSharing(false);
    }
  }

  if (!prompt) return <MobileDailyStampCard en={en} predicted={pick !== null} />;

  const question = en ? prompt.questionEn : prompt.questionKo;
  const tierLabel = prefs ? localAnalystTierLabel(en ? "en" : "ko", prefs) : "";

  return (
    <>
      <MobileDailyStampCard en={en} predicted={pick !== null} />
      <section
        className="shrink-0 border-b px-3 pb-2 pt-2"
        style={{ borderColor: RULE, background: CARD }}
        aria-label={en ? "Today's prediction" : "오늘의 예측"}
        data-mobile-predict-card
      >
        <div className="flex items-baseline gap-1.5">
          <h2 className="text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
            {en ? "Today's call" : "오늘의 예측"}
          </h2>
          <span className="text-micro tabular-nums" style={{ color: MUTED }}>
            {en
              ? `${streak > 0 ? `${streak}-day streak` : "first call"}${hitRate != null ? ` · ${hitRate}% hit` : ""}`
              : `${streak > 0 ? `연속 ${streak}일` : "첫 예측"}${hitRate != null ? ` · 적중률 ${hitRate}%` : ""}`}
          </span>
          {attempts > 0 ? (
            <button
              type="button"
              onClick={() => void shareRecord()}
              disabled={sharing}
              data-mobile-predict-share
              className="ml-auto shrink-0 rounded-full border px-2 py-0.5 text-micro font-semibold disabled:opacity-50"
              style={{ borderColor: RULE, color: INK }}
            >
              {en ? "Share" : "자랑"}
            </button>
          ) : null}
        </div>
        <p className="mt-1 line-clamp-2 text-meta leading-snug" style={{ color: BODY }}>
          {question}
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit("up")}
            aria-pressed={pick === "up"}
            data-mobile-predict-pick="up"
            className="rounded-sm border py-1.5 text-caption font-bold transition-colors motion-reduce:transition-none"
            style={{
              borderColor: pick === "up" ? UP : RULE,
              background: pick === "up" ? UP : "transparent",
              color: pick === "up" ? "#F2EFE6" : INK,
            }}
          >
            {en ? "Rises ↑" : "오른다 ↑"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit("down")}
            aria-pressed={pick === "down"}
            data-mobile-predict-pick="down"
            className="rounded-sm border py-1.5 text-caption font-bold transition-colors motion-reduce:transition-none"
            style={{
              borderColor: pick === "down" ? DOWN : RULE,
              background: pick === "down" ? DOWN : "transparent",
              color: pick === "down" ? "#F2EFE6" : INK,
            }}
          >
            {en ? "Falls ↓" : "내린다 ↓"}
          </button>
        </div>
        <p className="mt-1 text-micro" style={{ color: MUTED }}>
          {status === "ok"
            ? en
              ? `Saved${tierLabel ? ` · ${tierLabel}` : ""}`
              : `저장했습니다${tierLabel ? ` · ${tierLabel}` : ""}`
            : status === "err"
              ? en
                ? "Could not save. Try again."
                : "저장하지 못했습니다. 다시 눌러 주세요."
              : en
                ? "Your pick stays on this phone. Aggregate hit rates only are shown."
                : "고른 답은 이 폰에 남습니다. 다른 사람에게는 합계 적중률만 보입니다."}
        </p>
      </section>
    </>
  );
}

export default MobilePredictCard;
