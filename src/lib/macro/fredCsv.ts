import type { YieldSpreadSignal } from "@/lib/macro/types";

/**
 * FRED CSV 읽기 — `https://fred.stlouisfed.org/graph/fredgraph.csv?id=<series>`.
 *
 * 이 주소는 API 키 없이 열린다. 대신 응답이 늘 같지는 않아서, 머리글 이름과 결측 표기를
 * 둘 다 받아 둔다.
 * - 첫 줄은 `observation_date,T10Y2Y`이고, 옛 응답은 `DATE,T10Y2Y`였다.
 * - 결측은 빈 칸이 아니라 `.`로 온다(휴장일). 숫자로 읽으면 NaN이 되니 먼저 걸러야 한다.
 * - 없는 series id는 404 HTML이 온다. CSV가 아니면 값이 아니라 실패다.
 * - 줄 순서는 과거 → 최신이 보통이지만, 기대하지 않고 날짜로 정렬한다.
 */

export type FredObservation = { date: string; value: number };

export type FredCsvParse = {
  observations: FredObservation[];
  /** 숫자로 못 읽은 줄 수 (결측 `.` 포함) */
  skipped: number;
  /** 머리글에서 읽은 값 열 이름 */
  valueColumn: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * FRED CSV 본문 → 관측 목록 (오래된 → 최신).
 * CSV가 아니거나 머리글에 그 series 열이 없으면 throw.
 */
export function parseFredCsv(text: string, seriesId?: string): FredCsvParse {
  const body = text.replace(/^\uFEFF/, "");
  const lines = body.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) throw new Error("FRED CSV가 비었습니다");

  const header = lines[0]!.split(",").map((cell) => cell.trim());
  const valueIndex = header.findIndex((cell, index) => {
    if (index === 0) return false;
    if (seriesId) return cell.toUpperCase() === seriesId.toUpperCase();
    return true;
  });
  if (valueIndex < 1) throw new Error(`FRED CSV 머리글에 ${seriesId ?? "값"} 열이 없습니다`);
  if (!/^(observation_date|date)$/i.test(header[0] ?? "")) {
    throw new Error(`FRED CSV 첫 열이 날짜가 아닙니다: ${header[0] ?? ""}`);
  }

  const byDate = new Map<string, number>();
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const cells = line.split(",");
    const date = (cells[0] ?? "").trim();
    // 머리글을 한 번 더 주거나 꼬리말 같은 줄이 섞여 오면 날짜가 아니다
    if (!DATE_RE.test(date)) {
      skipped += 1;
      continue;
    }
    const raw = (cells[valueIndex] ?? "").trim();
    if (raw === "" || raw === "." || raw === "NaN") {
      skipped += 1;
      continue;
    }
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      skipped += 1;
      continue;
    }
    byDate.set(date, value);
  }

  const observations = [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (observations.length === 0) throw new Error("FRED CSV에 읽을 관측이 없습니다");

  return { observations, skipped, valueColumn: header[valueIndex]! };
}

/** %p → bp. 0.17 → 17. 소수 둘째 자리까지 온 값이라 정수 bp로 떨어진다 */
export function percentToBps(percent: number): number {
  return Math.round(percent * 100);
}

/**
 * 10Y-2Y 관측 이력 → 화면이 쓰는 신호.
 *
 * `historyLength`는 스파크라인에 실을 최근 관측 수다. 마지막 역전일은 이력 전체를 본다
 * (요즘 값만 보면 "역전한 적 없다"고 잘못 말하게 된다).
 */
export function buildYieldSpreadSignal(
  observations: readonly FredObservation[],
  options: { seriesId: string; historyLength?: number; stale?: boolean },
): YieldSpreadSignal {
  if (observations.length === 0) throw new Error("금리차 관측이 없습니다");
  const sorted = [...observations].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const latest = sorted[sorted.length - 1]!;
  const previous = sorted.length > 1 ? sorted[sorted.length - 2]! : null;

  let lastInversionDate: string | null = null;
  for (const observation of sorted) {
    if (observation.value < 0) lastInversionDate = observation.date;
  }

  const historyLength = Math.max(2, options.historyLength ?? 90);
  const history = sorted.slice(-historyLength).map((o) => ({ date: o.date, value: o.value }));

  return {
    ok: true,
    seriesId: options.seriesId,
    valuePercent: latest.value,
    valueBps: percentToBps(latest.value),
    date: latest.date,
    previousPercent: previous?.value ?? null,
    previousDate: previous?.date ?? null,
    changeBps: previous ? percentToBps(latest.value) - percentToBps(previous.value) : null,
    status: latest.value < 0 ? "inverted" : "normal",
    lastInversionDate,
    history,
    stale: options.stale === true,
  };
}

/** 화면 문구 — 역전/정상과 그 뜻을 짧게 */
export function spreadStatusText(
  signal: Pick<YieldSpreadSignal, "status">,
  lang: "ko" | "en",
): string {
  if (signal.status === "inverted") {
    return lang === "ko" ? "역전" : "Inverted";
  }
  return lang === "ko" ? "정상" : "Normal";
}
