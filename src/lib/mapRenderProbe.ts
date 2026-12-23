/**
 * 지도(MapGlobeView)가 왜 다시 그려지는지 세는 진단 도구.
 *
 * 평소에는 꺼져 있고, 브라우저 콘솔에서 `window.__CV_MAP_PROBE__ = true`를 입력하면 켜진다.
 * 켜 두고 지구본을 돌린 뒤 `__cvMapProbeReport()`를 입력하면 요약이 나온다.
 * 켜지 않으면 비교 한 번에 속성 하나를 읽는 비용만 든다. 지도의 렌더 판정은 바꾸지 않는다.
 */

export type MapProbeReport = {
  /** 켠 뒤 비교한 횟수 */
  compares: number;
  /** 비교 결과 다시 그리기로 정한 횟수 */
  rerenders: number;
  /** 다시 그리게 만든 이유별 횟수, 많은 순 */
  reasons: Array<{ reason: string; count: number }>;
  /** 지도 속성을 새로 만들게 한 입력(params)별 횟수, 많은 순 */
  params: Array<{ param: string; count: number }>;
  /** 켠 뒤 지난 시간(초) */
  seconds: number;
};

type ProbeState = {
  compares: number;
  rerenders: number;
  byReason: Map<string, number>;
  byParam: Map<string, number>;
  startedAt: number;
};

declare global {
  interface Window {
    __CV_MAP_PROBE__?: boolean;
    __cvMapProbeReport?: () => MapProbeReport;
    __cvMapProbeReset?: () => void;
  }
}

function freshState(): ProbeState {
  return { compares: 0, rerenders: 0, byReason: new Map(), byParam: new Map(), startedAt: Date.now() };
}

let state = freshState();

export function isMapProbeOn(): boolean {
  return typeof window !== "undefined" && window.__CV_MAP_PROBE__ === true;
}

/** 두 속성 묶음에서 값이 달라진 키. 같은 값을 새 객체로 만들어 넘긴 것도 여기 걸린다. */
export function changedPropKeys(prev: object, next: object): string[] {
  const left = prev as Record<string, unknown>;
  const right = next as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  const changed: string[] = [];
  for (const key of keys) {
    if (!Object.is(left[key], right[key])) changed.push(key);
  }
  return changed;
}

/** 비교 한 번을 기록한다. `reasons`는 다시 그리기로 정했을 때만 의미가 있다. */
export function recordMapCompare(rerender: boolean, reasons: string[]): void {
  state.compares += 1;
  if (!rerender) return;
  state.rerenders += 1;
  for (const reason of reasons) {
    state.byReason.set(reason, (state.byReason.get(reason) ?? 0) + 1);
  }
}

/** 지도 속성을 새로 만들게 한 입력의 키를 기록한다(`selectGlobeMapProps`가 부른다). */
export function recordParamChange(keys: string[]): void {
  for (const key of keys) {
    state.byParam.set(key, (state.byParam.get(key) ?? 0) + 1);
  }
}

export function mapProbeReport(): MapProbeReport {
  const reasons = [...state.byReason.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
  const params = [...state.byParam.entries()]
    .map(([param, count]) => ({ param, count }))
    .sort((a, b) => b.count - a.count || a.param.localeCompare(b.param));
  return {
    compares: state.compares,
    rerenders: state.rerenders,
    reasons,
    params,
    seconds: Math.round((Date.now() - state.startedAt) / 1000),
  };
}

export function resetMapProbe(): void {
  state = freshState();
}

if (typeof window !== "undefined") {
  window.__cvMapProbeReport = () => {
    const report = mapProbeReport();
    console.table(report.reasons);
    console.table(report.params);
    return report;
  };
  window.__cvMapProbeReset = resetMapProbe;
}
