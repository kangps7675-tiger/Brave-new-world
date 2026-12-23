/**
 * 랜딩 막(LandingCurtain)의 진입 상태 — **한 방향으로만** 흐른다.
 *
 * ── 왜 순수 함수로 빼는가 ─────────────────────────────────────────
 * 실서버에서 "지구본 열기를 눌렀는데 잠깐 지구본이 보이다가 소개가 다시 덮는다"는
 * 신고가 왔다. 그런데 무덮임을 재현하려고 상태를 하나씩 따라가 보면 원인이
 * 컴포넌트 안 곳곳(진행률·리렌더·마운트)에 흩어져 있다. 흩어진 채로 고치면
 * 다음에 누가 진행률을 하나 더 넣는 순간 같은 버그가 조용히 돌아온다.
 *
 * 그래서 "덮임 → 예약 → 걷는 중 → 걷힘" 네 칸과 사건(클릭·준비 완료·진행률·걷힘 끝)을
 * 표 한 장으로 못 박고, 컴포넌트는 이 표만 따른다. 표에 없는 전이는 일어나지 않는다.
 *
 * 계약(테스트가 지킨다):
 *  - 진행률·리렌더는 칸을 바꾸지 않는다. **준비 완료(boot-ready)와 걷힘 끝(lift-finished)만** 바꾼다.
 *  - 걷힘이 시작되면(lifting) 어떤 사건도 걷힘을 되돌리지 못한다. 걷힘 끝만 남은 문이다.
 *  - 걷힌 뒤(lifted)는 종착점이다. 무엇이 와도 다시 덮이지 않는다.
 */

export type LandingCurtainPhase = "covered" | "queued" | "lifting" | "lifted";

export type LandingCurtainEvent =
  /** 사용자가 「지구본 열기」를 눌렀다. ready는 그 순간 지구본이 다 떴는지 */
  | { type: "click"; ready: boolean }
  /** 지구본 부팅이 끝났다 (GlobeBootLoader의 onBootReady) */
  | { type: "boot-ready" }
  /** 걷힘 애니메이션이 끝났다 */
  | { type: "lift-finished" }
  /**
   * 로딩 진행률이 움직였다(18% → 88%).
   * 상태를 바꾸지 않는다는 것을 타입으로 남겨 둔다 — 진행률은 사건이 아니라 표시일 뿐이다.
   */
  | { type: "progress" };

/** 다음 칸. 여기 없는 전이는 없다. */
export function nextLandingCurtainPhase(
  phase: LandingCurtainPhase,
  event: LandingCurtainEvent,
): LandingCurtainPhase {
  // 종착점 — 걷힌 뒤에는 어떤 사건도 막을 다시 세우지 않는다.
  if (phase === "lifted") return "lifted";

  // 걷는 중 — 되감지 않는다. 끝만 받는다.
  if (phase === "lifting") {
    return event.type === "lift-finished" ? "lifted" : "lifting";
  }

  if (phase === "queued") {
    // 눌러 둔 사람은 준비가 끝나는 즉시 걷는다. 다시 눌러도 예약은 그대로다.
    if (event.type === "boot-ready") return "lifting";
    if (event.type === "click") return event.ready ? "lifting" : "queued";
    return "queued";
  }

  // covered
  if (event.type === "click") return event.ready ? "lifting" : "queued";
  // 준비가 먼저 끝나도 막은 사람이 누를 때까지 남는다(2026-12-07 결정).
  return "covered";
}

/** 걷힘이 시작됐는가 — 이때부터 랜딩은 장식이고 클릭을 받지 않는다. */
export function isLiftingPhase(phase: LandingCurtainPhase): boolean {
  return phase === "lifting" || phase === "lifted";
}

/**
 * 입장 직후 창(window) — 이 시간 안에 점화하는 자동 양피지는 화면을 덮지 않는다.
 *
 * 등불(PeriodicBriefingParchment)은 원래 "막이 다 걷힌 뒤에 점화"한다. 그런데
 * 걷힌 직후에 전체 화면 양피지가 뜨면 사용자에게는 **누른 진입이 취소된 것처럼** 보인다
 * (2026-12-13 신고: "지구본이 잠깐 보이다가 소개 모달이 다시 덮인다").
 * 그래서 입장 직후에는 같은 등불을 **접힌 탭**으로만 내보낸다.
 *
 * 20초인 이유: 등불 본문은 서버에서 최대 24초까지 걸릴 수 있어, 점화 시점이
 * 입장보다 늦다. 넉넉히 잡아도 사용자가 지구본을 만지작거리는 시간(수십 초)보다는 짧다.
 */
export const LANDING_ENTRY_FRESH_MS = 20_000;

/**
 * 이 페이지 로드에서 랜딩 막을 걷었는가 — 모듈 수준 래치.
 *
 * 컴포넌트 상태로만 두면, 막이 어떤 이유로든 다시 마운트될 때(부모 리마운트·경계 재시도 등)
 * 상태가 초기값으로 돌아가 막이 다시 덮인다. 걷었다는 사실은 화면이 아니라
 * 페이지 로드에 붙여야 진행률·리렌더·리마운트 어느 것으로도 되돌릴 수 없다.
 */
let liftedAt: number | null = null;

/** 막을 걷었다고 기록. 걷힘 애니메이션이 끝난 순간 부른다. */
export function markLandingCurtainLifted(now: number = Date.now()): void {
  if (liftedAt != null) return;
  liftedAt = now;
}

/** 이 페이지 로드에서 이미 걷었는가. */
export function isLandingCurtainLifted(): boolean {
  return liftedAt != null;
}

/** 걷은 지 얼마나 지났는가(ms). 아직 안 걷었으면 null. */
export function landingEntryAgeMs(now: number = Date.now()): number | null {
  if (liftedAt == null) return null;
  return Math.max(0, now - liftedAt);
}

/** 막을 걷은 직후인가 — 자동 양피지를 접힌 탭으로 낼지 정할 때 쓴다. */
export function isLandingEntryFresh(
  windowMs: number = LANDING_ENTRY_FRESH_MS,
  now: number = Date.now(),
): boolean {
  const age = landingEntryAgeMs(now);
  return age != null && age <= windowMs;
}

/** 테스트 전용 — 페이지 로드 사이의 초기화를 흉내 낸다. */
export function resetLandingCurtainEntryForTest(): void {
  liftedAt = null;
}

/**
 * 등불을 어느 면으로 낼지 — 전체 화면 양피지(parchment)냐 접힌 탭(folded)이냐.
 *
 * 입장 직후에는 양피지가 화면을 다시 덮지 않도록 접힌 탭으로만 낸다(2026-12-13).
 * 모드 전환으로 일부러 다시 켠 등불(forceModeSwitch)은 사용자가 요청한 것이라 그대로 펼친다.
 */
export function chooseLampSurface(input: {
  /** 모드 전환으로 강제 점화 중인가 */
  forceModeSwitch: boolean;
  /** 이미 접힌 기록이 있는 등불인가 */
  lampWasFolded: boolean;
  /** 랜딩 막을 막 걷힌 창인가 */
  entryJustHappened: boolean;
}): "parchment" | "folded" {
  if (input.forceModeSwitch) return "parchment";
  if (input.lampWasFolded || input.entryJustHappened) return "folded";
  return "parchment";
}
