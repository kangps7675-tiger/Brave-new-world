/**
 * 「먼저 날아간 뒤 → 착지 펄스 → 창」 순서를 잇는 실행기 — 프레임워크 없는 순수 코드.
 *
 * 판단(갈지 말지·어떤 자세로 갈지)은 lib/flyThenOpen이 정한다. 이 모듈은 그 판단을 받아
 * 실제 순서만 잇는다. 지도·DOM을 아는 hooks/useFlyThenOpen이 이 실행기에 손을 달아 준다.
 *
 * 순서:
 *  1. 카드를 누르면 앞 시퀀스는 버리고(창은 열지 않는다) 새 비행을 시작한다.
 *  2. 카메라가 목표 자세에 닿으면(change) 또는 지도가 멈추면(moveend) 착지로 본다.
 *     MapLibre easeTo는 두 다리 아크면 다리마다 moveend를 쏘므로, moveend만으로 착지라 하지 않고
 *     isAtTargetPose로 목표 자세인지 확인한다 — 다리 하나가 끝난 자리는 목표가 아니다.
 *  3. 착지한 자리에 타겟 펄스를 한 번 두르고 FLY_OPEN.pulseHoldMs 동안 기다렸다가 창을 연다.
 *  4. 그사이 지도를 한 번 더 누르거나 ESC를 누르면 기다리지 않고 연다.
 *  5. 착지 신호를 못 받아도 상한 타이머(decision.openAfterMs)가 대신 착지로 보고 연다.
 *
 * 좌표가 없거나, 지구본이 없거나(폰 목록 등), 모션 줄이기 설정이거나, 이미 그 자리를
 * 보고 있으면 판단이 open-now를 돌려주고 여기서는 바로 연다.
 */

import {
  FLY_OPEN,
  decideFlyThenOpen,
  isAtTargetPose,
  type FlyOpenCoordinates,
} from "@/lib/flyThenOpen";

export type SequenceCamera = { lat: number; lng: number; altitude: number };

export type SequenceFlyTo = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

export type SequenceRequest = {
  /** 카드의 좌표. 없거나 NaN이면 즉시 연다 */
  coords?: FlyOpenCoordinates | null;
  /** 착지 뒤 실행할 열기 — 창을 띄우는 실제 상태 변경 */
  open: () => void;
  /** 착지 고도. 기본 0.5 */
  altitude?: number;
  pitch?: number;
  bearing?: number;
  /** 지금 고도를 유지하지 않고 altitude 로 줌인한다 (lib/flyThenOpen.zoomIn) */
  zoomIn?: boolean;
};

export type SequenceTimers = {
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

export type FlyThenOpenSequencerOptions = {
  /** 지금 카메라 자세. 지도가 없으면 null */
  readCamera: () => SequenceCamera | null;
  flyTo: SequenceFlyTo;
  /** 지구본이 지금 떠 있는가 — 시퀀스를 만들 때가 아니라 카드를 누를 때 읽는다 */
  isGlobeReady: () => boolean;
  isReducedMotion: () => boolean;
  /** 착지한 좌표에 타겟 펄스를 한 번 두른다 — 연출이라 실패해도 창은 연다 */
  pulse?: (lat: number, lng: number) => void;
  /** 착지해 펄스를 두르는 순간 — 록온 틱 같은 소리. 펄스와 같은 시점에 시퀀스당 한 번만 */
  onLand?: (lat: number, lng: number) => void;
  /** 카메라가 움직일 때마다(매 프레임) — 착지 감시. 해제 함수를 돌려준다 */
  onChange?: (listener: () => void) => () => void;
  /** 지도 이동이 멈췄을 때(MapLibre moveend) — 착지 감시. 해제 함수를 돌려준다 */
  onMoveEnd?: (listener: () => void) => () => void;
  /** 사용자가 지도를 한 번 더 누르거나 ESC — 연기를 건너뛴다. 해제 함수를 돌려준다 */
  onSkip?: (listener: () => void) => () => void;
  /** 비행이 실제로 시작되는 순간 — 바람 소리 같은 연출 */
  onFlightStart?: (distanceKm: number) => void;
  /** 테스트에서 가짜 타이머를 넣기 위한 자리 */
  timers?: SequenceTimers;
};

export type FlyThenOpenSequencer = {
  run: (req: SequenceRequest) => void;
  cancel: () => void;
};

/**
 * 진행 중인 시퀀스.
 *  - flying  : 지도가 목표로 날아가는 중 — 착지 감시·상한 타이머가 살아 있다
 *  - holding : 착지해 펄스를 두르고, 창 열기만 FLY_OPEN.pulseHoldMs만큼 미룬 상태
 *  - done    : 끝(창을 열었거나 버렸다) — 이 상태에서는 아무 일도 다시 하지 않는다
 */
type ActiveSequence = {
  id: number;
  lat: number;
  lng: number;
  altitude: number;
  open: () => void;
  phase: "flying" | "holding" | "done";
  /** 착지 신호를 못 받아도 여는 상한 타이머 */
  capTimer: number | null;
  /** 펄스를 보여 주는 동안 창 열기를 미루는 타이머 */
  holdTimer: number | null;
  /** 착지 감시(카메라 change·moveend) 해제 */
  stopWatchingCamera: () => void;
  /** 지도 한 번 더 누르기·ESC 감시 해제 */
  stopUserEscapes: () => void;
};

const noop = () => {};

export function createFlyThenOpenSequencer(
  options: FlyThenOpenSequencerOptions,
): FlyThenOpenSequencer {
  const timers: SequenceTimers =
    options.timers ??
    ({
      setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms) as unknown as number,
      clearTimeout: (id: number) => globalThis.clearTimeout(id),
    } satisfies SequenceTimers);

  let active: ActiveSequence | null = null;
  let nextId = 0;

  /** 시퀀스가 단 감시를 모두 걷는다 */
  function detach(seq: ActiveSequence) {
    seq.stopWatchingCamera();
    seq.stopUserEscapes();
    seq.stopWatchingCamera = noop;
    seq.stopUserEscapes = noop;
  }

  /** 시퀀스가 걸어 둔 타이머를 모두 걷는다 */
  function clearTimers(seq: ActiveSequence) {
    if (seq.capTimer != null) {
      timers.clearTimeout(seq.capTimer);
      seq.capTimer = null;
    }
    if (seq.holdTimer != null) {
      timers.clearTimeout(seq.holdTimer);
      seq.holdTimer = null;
    }
  }

  /**
   * 시퀀스를 끝낸다 — 타이머·감시를 걷고, 열기로 했으면 창을 연다.
   * 착지 신호·상한 타이머·지도 클릭·ESC가 겹쳐 불려도 창은 한 번만 열린다(phase로 잠근다).
   */
  function endSequence(seq: ActiveSequence, open: boolean) {
    if (seq.phase === "done") return;
    seq.phase = "done";
    clearTimers(seq);
    detach(seq);
    if (active === seq) active = null;
    if (open) seq.open();
  }

  /**
   * 착지(또는 사용자가 연기를 끝냄) — 펄스를 한 번 두르고, 그걸 볼 수 있게 잠깐 기다렸다가 창을 연다.
   *
   *  - 펄스를 두른 뒤 FLY_OPEN.pulseHoldMs 동안 미룬다
   *  - 기다리는 중에 다시 불리면(지도 클릭·ESC) 기다리지 않고 바로 연다
   */
  function land(seq: ActiveSequence) {
    if (seq.phase === "done" || active !== seq) return;

    // 이미 펄스를 두르고 창만 미루는 중 — 기다릴 이유가 사라졌으니 바로 연다
    if (seq.phase === "holding") {
      endSequence(seq, true);
      return;
    }

    seq.phase = "holding";
    // 착지 감시·상한 타이머는 할 일을 마쳤다. 기다리는 동안에도 손가락·ESC 감시는 살려 둔다
    if (seq.capTimer != null) {
      timers.clearTimeout(seq.capTimer);
      seq.capTimer = null;
    }
    seq.stopWatchingCamera();
    seq.stopWatchingCamera = noop;
    try {
      options.pulse?.(seq.lat, seq.lng);
    } catch {
      /* 펄스는 연출 — 실패해도 창은 연다 */
    }
    try {
      options.onLand?.(seq.lat, seq.lng);
    } catch {
      /* 소리도 연출 — 실패해도 창은 연다 */
    }
    seq.holdTimer = timers.setTimeout(() => endSequence(seq, true), FLY_OPEN.pulseHoldMs);
  }

  function run(req: SequenceRequest) {
    // 다른 카드를 눌렀다 — 앞 시퀀스는 버린다(창은 열지 않는다)
    if (active) endSequence(active, false);

    const camera = options.readCamera();
    const decision = decideFlyThenOpen({
      coords: req.coords,
      camera,
      targetAltitude: req.altitude ?? 0.5,
      pitch: req.pitch,
      bearing: req.bearing,
      zoomIn: req.zoomIn,
      globeReady: options.isGlobeReady(),
      reducedMotion: options.isReducedMotion(),
    });
    if (decision.kind === "open-now") {
      req.open();
      return;
    }

    const id = (nextId += 1);
    const seq: ActiveSequence = {
      id,
      lat: decision.lat,
      lng: decision.lng,
      altitude: decision.altitude,
      open: req.open,
      phase: "flying",
      capTimer: null,
      holdTimer: null,
      stopWatchingCamera: noop,
      stopUserEscapes: noop,
    };
    active = seq;

    const target = { lat: decision.lat, lng: decision.lng, altitude: decision.altitude };
    const checkLanded = () => {
      if (isAtTargetPose(options.readCamera(), target)) land(seq);
    };

    // 착지 감시 — MapLibre change는 비행 중 매 프레임 온다. 목표에 닿는 순간이 착지다
    const stopChange = options.onChange?.(checkLanded) ?? noop;
    // 지도가 멈췄다는 신호(moveend) — 다리 하나가 끝난 자리는 목표가 아니라 checkLanded가 거른다
    const stopMoveEnd = options.onMoveEnd?.(checkLanded) ?? noop;
    seq.stopWatchingCamera = () => {
      stopChange();
      stopMoveEnd();
    };

    // 한 번 더 누르거나 ESC — 연기를 끝낸다(펄스 감상 중에도 기다리지 않는다)
    const stopSkip = options.onSkip?.(() => land(seq)) ?? noop;
    seq.stopUserEscapes = stopSkip;

    // 상한 타이머 — 착지 신호를 못 받아도 창은 뜬다
    seq.capTimer = timers.setTimeout(() => land(seq), decision.openAfterMs);

    // 비행이 시작되는 순간 — 바람 한 번. 거리가 짧은 홉이나 연속 클릭은 스스로 걸러진다
    options.onFlightStart?.(decision.distanceKm);

    options.flyTo(decision.lat, decision.lng, decision.altitude, decision.durationMs, {
      pitch: decision.pitch,
      bearing: decision.bearing,
    });
  }

  function cancel() {
    if (active) endSequence(active, false);
  }

  return { run, cancel };
}
