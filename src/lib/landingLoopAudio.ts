/**
 * 랜딩 배경 음악 — 첩보 스릴러·냉전 해군 작전실 톤 BGM(28.5초)용 Web Audio 무결점 루프.
 *
 * 왜 `<video loop>`의 오디오를 쓰지 않는가 (2026-12-20 원본 실측):
 *  - 원본 mp4의 AAC 오디오는 비디오 길이와 어긋나고(14.9835초 vs 15.000초), 브라우저는
 *    `<video loop>`의 경계에서 오디오 디코더를 비우고 다시 연다. AAC는 맨 앞 1024표본(21.3ms)이
 *    디코더 프라이밍이라 다시 열 때마다 그 구간이 잘리거나 밀리고, 기기·브라우저에 따라 수십 ms
 *    갭이 반복된다 — 음악이 "뚝" 끊기는 정체다.
 *
 * 그래서 `<video>`는 항상 muted로 두고(영상만 15초 무한 루프), 소리는 이 모듈이 맡는다:
 *  - `/media/landing-globe-360-loop.flac` — 48kHz 스테레오 16bit, 정확히 1,368,000표본(28.500초)의
 *    무손실 트랙(통합 라우드니스 -14.0 LUFS · 트루피크 -1.7 dBTP). 깊은 서브 베이스 드론 위에
 *    절제되고 팽팽한 저역 아날로그 신스 펄스(8분음표 · 101 BPM), 서늘하고 긴장감 있는 D단조
 *    스트링 서스펜스, 은은한 소나/레이더·메탈릭 텍스처를 얹은 첩보 스릴러·냉전 해군 작전실 톤이다
 *    (드럼·영웅적 오케스트라·밝은 멜로디 없음).
 *    끝 2초를 시작 2초에 이퀄파워 크로스페이드해, 루프 경계의 파형이 표본 단위로 연속한다.
 *    AAC 프라이밍/패딩이 없어 decodeAudioData 결과가 파일 표본 수와 1:1로 같다.
 *  - `/media/landing-globe-360-loop.wav` — 같은 표본의 무압축 PCM 폴백. decodeAudioData가
 *    FLAC을 풀지 못하는 브라우저(구 Safari 등)에서 FLAC 디코드 실패 시에만 받는다.
 *    WAV PCM은 모든 브라우저의 decodeAudioData가 지원하고 프라이밍/패딩이 없어 루프가 그대로 이어진다.
 *  - mp4의 오디오 트랙도 같은 새 BGM의 첫 15.000초로 맞춰 두었다(영상 요소는 무음이라 직접 쓰지 않지만
 *    파일을 따로 재생하는 경우까지 소리가 어긋나지 않게). 표시 길이는 비디오와 같이 정확히 15.000초다.
 *  - AudioContext를 48kHz로 열어(가능하면) 디코드 단계의 리샘플이 버퍼 가장자리를 건드리지 않게 하고,
 *    AudioBufferSourceNode.loop = true로 오디오 스레드가 표본 단위로 무한 루프한다. 경계에서
 *    디코더를 다시 열지 않으므로 갭이 원리적으로 0이다.
 *  - 자동재생(2026-12-21 지시): 랜딩이 뜨자마자 enable()를 부른다 — 브라우저가 허용하는 재방문/MEI
 *    환경에서는 즉시 들린다. 자동재생 정책으로 AudioContext가 suspended로 남으면, 소리 토글만이
 *    아니라 랜딩 화면 어디서든 첫 사용자 제스처(wheel·touchmove·pointerdown·click·keydown·touchend…)가
 *    들어오는 순간 같은 호출 스택 안에서 resume()을 다시 시도한다. wheel/touchmove가 막히면 리스너를
 *    남겨 두고 다음 제스처에서 계속 시도하며, ctx.state === "running"을 확인한 뒤에만 리스너를 뗀다.
 *    사용자가 명시적으로 음소거(disable)하거나 랜딩이 닫히면(dispose) 리스너를 즉시 정리한다.
 *    탭이 숨겨지면 suspend, 돌아오면 resume. 모바일 무음 정책(enable()가 즉시 false)은 그대로다.
 */
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";

export const LANDING_LOOP_AUDIO_SRC = "/media/landing-globe-360-loop.flac";
/** 폴백 — FLAC 디코드가 실패하는 브라우저용 무압축 PCM WAV(같은 1,368,000표본 · 48kHz · 스테레오 16bit) */
export const LANDING_LOOP_AUDIO_FALLBACK_SRC = "/media/landing-globe-360-loop.wav";
/** 시도 순서 — 앞의 후보가 받기·디코드에 실패하면 다음 후보로 넘어간다 */
export const LANDING_LOOP_AUDIO_SOURCES = [
  LANDING_LOOP_AUDIO_SRC,
  LANDING_LOOP_AUDIO_FALLBACK_SRC,
] as const;
export const LANDING_LOOP_SAMPLE_RATE = 48_000;
/** 28.5초 × 48,000 = 1,368,000표본 — 첩보 작전실 톤(101 BPM · 12마디) 루프 */
export const LANDING_LOOP_SAMPLE_COUNT = 1_368_000;
/** 1,368,000 / 48,000 = 28.500초 */
export const LANDING_LOOP_DURATION_SEC = LANDING_LOOP_SAMPLE_COUNT / LANDING_LOOP_SAMPLE_RATE;
/** 영상 소리를 켰을 때의 기본 음량 — 배경음으로만 들리는 수준 (LANDING_VIDEO_VOLUME과 같은 값) */
export const LANDING_LOOP_DEFAULT_GAIN = 0.4;
/** 토글을 끌 때 "뚝" 소리가 나지 않게 내리는 페이드 (초) */
const STOP_FADE_SEC = 0.04;
/**
 * 자동재생이 정책으로 막혔을 때 AudioContext 잠금을 풀 첫 사용자 제스처들.
 * wheel·touchmove(스크롤)에서 먼저 시도하고, 브라우저가 막으면 리스너를 유지한 채
 * pointerdown·click·keydown·touchend 같은 확실한 활성화 제스처에서 다시 시도한다.
 */
export const LANDING_UNLOCK_GESTURE_EVENTS = [
  "wheel",
  "touchmove",
  "pointerdown",
  "mousedown",
  "touchstart",
  "click",
  "keydown",
  "touchend",
] as const;

/** 탭 가시성만 보기 위한 최소 인터페이스 — 테스트에서 가짜 문서를 넣을 수 있다 */
export type LandingVisibilityDoc = {
  visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

/** pagehide를 받기 위한 최소 인터페이스 */
export type LandingPagehideTarget = {
  addEventListener(type: "pagehide", listener: () => void): void;
  removeEventListener(type: "pagehide", listener: () => void): void;
};

/** 첫 사용자 제스처(스크롤·포인터·키보드)를 받기 위한 최소 인터페이스 — 기본은 window */
export type LandingGestureTarget = {
  addEventListener(
    type: string,
    listener: () => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: () => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
};

export type LandingLoopAudioDeps = {
  /** 테스트 주입용 — 기본은 전역 fetch */
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  /** 테스트 주입용 — 기본은 window.AudioContext(또는 webkitAudioContext)를 48kHz로 생성 */
  createContext?: () => AudioContext | null;
  /** 테스트 주입용 — 기본은 document (SSR이면 null) */
  visibilityDoc?: LandingVisibilityDoc | null;
  /** 테스트 주입용 — 기본은 window (SSR이면 null) */
  pagehideTarget?: LandingPagehideTarget | null;
  /** 테스트 주입용 — 기본은 window (SSR이면 null). 자동재생이 막혔을 때 첫 제스처를 듣는다 */
  gestureTarget?: LandingGestureTarget | null;
  /** 기본 음량 (0~1) */
  gain?: number;
};

function defaultCreateContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    // 48kHz로 열면 48kHz FLAC 버퍼를 디코드 단계에서 리샘플하지 않는다 — 버퍼 가장자리의
    // 리샘플 필터가 루프 이음새를 건드리지 않는다. 하드웨어가 44.1kHz여도 출력 스트림이
    // 연속으로 리샘플되므로 루프 경계는 그대로 이어진다.
    return new Ctor({ sampleRate: LANDING_LOOP_SAMPLE_RATE, latencyHint: "playback" });
  } catch {
    try {
      return new Ctor();
    } catch {
      return null;
    }
  }
}

/**
 * decodeAudioData 호환 래퍼 — 최신 브라우저는 Promise를 돌려주고, 예전 Safari는 콜백만 부른다.
 * 둘 중 먼저 오는 결과 하나만 반영한다.
 */
export function decodeLoopAudioData(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    let settled = false;
    const ok = (buffer: AudioBuffer) => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const fail = (err?: unknown) => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error("landing loop audio decode failed"));
    };
    try {
      const decode = ctx.decodeAudioData as (
        this: AudioContext,
        ...args: unknown[]
      ) => Promise<AudioBuffer> | undefined;
      // 반드시 ctx를 this로 묶어 부른다. 메서드를 뽑아 `decode(...)`로 부르면 this가 undefined가 되어
      // 실제 브라우저의 WebIDL 브랜드 검사에서 "TypeError: Illegal invocation"이 난다
      // (2026-12-21 실브라우저 재현 — 이 한 줄 때문에 영상 소리 토글이 늘 무음으로 되돌아갔다).
      const maybe = decode.call(ctx, data, ok, fail);
      if (maybe && typeof maybe.then === "function") {
        void maybe.then(ok, fail);
      }
    } catch (err) {
      fail(err);
    }
  });
}

/**
 * 랜딩 배경 음악 무결점 루프 하나.
 *
 * 상태는 소유자(LanguageGateOverlay) 하나뿐이다. `enable()`은 사용자 제스처(토글 클릭) 안에서
 * 바로 불러야 한다 — AudioContext 생성·resume이 제스처와 같은 호출 스택에 있어야 한다.
 */
export class LandingLoopAudio {
  private readonly fetchImpl: (input: string, init?: RequestInit) => Promise<Response>;
  private readonly createContext: () => AudioContext | null;
  private readonly visibilityDoc: LandingVisibilityDoc | null;
  private readonly pagehideTarget: LandingPagehideTarget | null;
  private readonly gestureTarget: LandingGestureTarget | null;
  private readonly gainValue: number;

  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private sourceGain: GainNode | null = null;
  private loadPromise: Promise<AudioBuffer> | null = null;
  private wantPlaying = false;
  private disposed = false;
  /** enable/disable가 겹칠 때 이전 요청의 늦은 완료를 버리기 위한 세대 번호 */
  private generation = 0;
  private visibilityBound = false;
  private suspendedForHidden = false;
  /** 자동재생이 막혀 첫 사용자 제스처로 잠금을 풀 때까지 창에 걸어 둔 리스너가 있는가 */
  private gestureBound = false;

  constructor(deps: LandingLoopAudioDeps = {}) {
    this.fetchImpl = deps.fetchImpl ?? ((input, init) => fetch(input, init));
    this.createContext = deps.createContext ?? defaultCreateContext;
    this.visibilityDoc =
      deps.visibilityDoc !== undefined
        ? deps.visibilityDoc
        : typeof document !== "undefined"
          ? document
          : null;
    this.pagehideTarget =
      deps.pagehideTarget !== undefined
        ? deps.pagehideTarget
        : typeof window !== "undefined"
          ? window
          : null;
    this.gestureTarget =
      deps.gestureTarget !== undefined
        ? deps.gestureTarget
        : typeof window !== "undefined"
          ? (window as unknown as LandingGestureTarget)
          : null;
    this.gainValue = deps.gain ?? LANDING_LOOP_DEFAULT_GAIN;
  }

  /** 지금 소리를 켜 둔 상태인가 (트랙을 받아 디코드하는 중 포함) */
  get enabled(): boolean {
    return this.wantPlaying;
  }

  /** 지금 재생 중인 버퍼인가 (디코드 이후 source가 붙었는가) */
  get playing(): boolean {
    return this.source !== null && this.wantPlaying;
  }

  /**
   * 켜기. 페이지 로드 직후(자동재생 시도)와 사용자 클릭 핸들러 안에서 바로 부른다.
   * 브라우저가 허용하는 재방문/MEI 환경에서는 이 호출만으로 즉시 들린다.
   * 성공하면 true, 모바일이거나 트랙을 받지 못하면 false(소유자가 무음 표시로 되돌린다).
   * 자동재생 정책으로 컨텍스트가 suspended로 남으면 첫 사용자 제스처 리스너를 걸어 잠금을 푼다.
   */
  enable(): Promise<boolean> {
    // 모바일에서는 랜딩 배경 음악도 켜지지 않는다 — AudioContext를 아예 만들지 않는다(2026-12-21)
    if (isMobileAudioBlocked()) return Promise.resolve(false);
    if (this.disposed) return Promise.resolve(false);
    this.wantPlaying = true;
    const generation = ++this.generation;
    const ctx = this.ensureContext();
    if (!ctx) {
      this.wantPlaying = false;
      this.unbindGestureUnlock();
      return Promise.resolve(false);
    }
    this.bindVisibility();
    // 제스처 호출 스택 안이면(토글 클릭) 이 resume()이 동기적으로 잠금을 푼다.
    // 같은 스택 밖(페이지 로드 자동재생)이면 브라우저가 허용할 때만 바로 running이 된다.
    void this.resumeContext(ctx);
    if (this.buffer) {
      return Promise.resolve(this.startSource(ctx));
    }
    return this.loadBuffer(ctx)
      .then((buffer) => {
        if (this.disposed || generation !== this.generation || !this.wantPlaying) return false;
        this.buffer = buffer;
        // 디코드가 끝나기를 기다리는 사이 컨텍스트가 잠겼을 수 있으니 시작 직전에 한 번 더 깨운다
        void this.resumeContext(ctx);
        return this.startSource(ctx);
      })
      .catch(() => {
        if (generation === this.generation) {
          this.wantPlaying = false;
          this.unbindGestureUnlock();
        }
        return false;
      });
  }

  /** 명시적 음소거 — 짧게 페이드아웃하고 소스를 정지한다 (컨텍스트는 다음 켜기를 위해 유지) */
  disable(): void {
    this.wantPlaying = false;
    this.generation += 1;
    // 사용자가 직접 끈 것이므로 첫 제스처로 다시 켜지 않는다
    this.unbindGestureUnlock();
    this.stopSource(STOP_FADE_SEC);
  }

  /** 랜딩 종료(언마운트) — 소스 정지·노드 해제·AudioContext close까지 전부 정리 */
  dispose(): void {
    this.disposed = true;
    this.wantPlaying = false;
    this.generation += 1;
    this.stopSource(0);
    this.unbindVisibility();
    this.unbindGestureUnlock();
    const ctx = this.ctx;
    this.ctx = null;
    this.buffer = null;
    this.loadPromise = null;
    if (ctx) {
      try {
        if (ctx.state !== "closed") void ctx.close().catch(() => undefined);
      } catch {
        /* 이미 닫힌 컨텍스트 */
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== "closed") return this.ctx;
    const ctx = this.createContext();
    this.ctx = ctx;
    return ctx;
  }

  /**
   * 컨텍스트 깨우기. running이 확인된 때에만 제스처 리스너를 해제한다.
   * 브라우저가 정책으로 거부하면(wheel·touchmove 포함) 리스너를 유지하고 다음 제스처에서 다시 시도한다.
   */
  private resumeContext(ctx: AudioContext): Promise<boolean> {
    // resume()은 state를 비동기로 바꾸므로, 비교할 때마다 새로 읽는다(TypeScript 좁히기 방지)
    const isRunning = (): boolean => ctx.state === "running";
    if (isRunning()) {
      this.unbindGestureUnlock();
      return Promise.resolve(true);
    }
    let pending: Promise<void> | undefined;
    try {
      pending = ctx.resume() as Promise<void> | undefined;
    } catch {
      pending = undefined;
    }
    const maybe = pending;
    if (isRunning()) {
      // 제스처 호출 스택 안이라 동기적으로 잠금이 풀렸다 — 더 기다릴 필요가 없다
      this.unbindGestureUnlock();
      return Promise.resolve(true);
    }
    // 허용된 재방문이어도 state 전환은 resume() 프로미스가 풀릴 때 확정된다.
    // 아직 suspended면 첫 제스처에서 다시 resume() 하도록 리스너를 건다.
    if (this.wantPlaying && !this.disposed) this.bindGestureUnlock();
    if (maybe && typeof maybe.then === "function") {
      return maybe.then(
        () => {
          if (isRunning()) {
            this.unbindGestureUnlock();
            return true;
          }
          if (this.wantPlaying && !this.disposed) this.bindGestureUnlock();
          return false;
        },
        () => {
          // 정책상 거부 — 리스너를 떼지 말고 다음 사용자 제스처(pointerdown·click·keydown·touchend…)를 기다린다
          if (this.wantPlaying && !this.disposed) this.bindGestureUnlock();
          return false;
        },
      );
    }
    return Promise.resolve(isRunning());
  }

  /** 첫 사용자 제스처에서 같은 호출 스택 안에 resume()을 다시 부른다 */
  private readonly handleGestureUnlock = (): void => {
    if (this.disposed || !this.wantPlaying) {
      this.unbindGestureUnlock();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") {
      this.unbindGestureUnlock();
      return;
    }
    // wheel·touchmove는 스크롤을 막지 않도록 passive로 듣고, 여기서 resume()을 시도한다.
    // 브라우저가 이 제스처를 활성화로 받아들이지 않으면 리스너는 그대로 남는다.
    void this.resumeContext(ctx);
  };

  private bindGestureUnlock(): void {
    if (this.gestureBound) return;
    const target = this.gestureTarget;
    if (!target) return;
    const options: AddEventListenerOptions = { capture: true, passive: true };
    for (const type of LANDING_UNLOCK_GESTURE_EVENTS) {
      try {
        target.addEventListener(type, this.handleGestureUnlock, options);
      } catch {
        /* 이 이벤트를 모르는 환경 */
      }
    }
    this.gestureBound = true;
  }

  private unbindGestureUnlock(): void {
    if (!this.gestureBound) return;
    this.gestureBound = false;
    const target = this.gestureTarget;
    if (!target) return;
    const options: EventListenerOptions = { capture: true };
    for (const type of LANDING_UNLOCK_GESTURE_EVENTS) {
      try {
        target.removeEventListener(type, this.handleGestureUnlock, options);
      } catch {
        /* ignore */
      }
    }
  }

  private loadBuffer(ctx: AudioContext): Promise<AudioBuffer> {
    if (this.loadPromise) return this.loadPromise;
    const pending = (async () => {
      let lastError: unknown = null;
      for (const src of LANDING_LOOP_AUDIO_SOURCES) {
        try {
          const res = await this.fetchImpl(src, { cache: "force-cache" });
          if (!res.ok) throw new Error(`landing loop audio HTTP ${res.status}`);
          const data = await res.arrayBuffer();
          return await decodeLoopAudioData(ctx, data);
        } catch (err) {
          // FLAC을 풀지 못하는 브라우저(Safari 등)거나 일시적 실패 — 다음 후보(WAV)를 시도한다
          lastError = err;
        }
      }
      throw lastError ?? new Error("landing loop audio unavailable");
    })();
    this.loadPromise = pending;
    // 실패한 요청은 다음 토글에서 다시 시도할 수 있게 비워 둔다(이 분기는 rejection을 삼킨다)
    void pending.catch(() => {
      if (this.loadPromise === pending) this.loadPromise = null;
    });
    return pending;
  }

  private startSource(ctx: AudioContext): boolean {
    const buffer = this.buffer;
    if (!buffer) return false;
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      // 표본 단위 무한 루프 — 경계에서 디코더를 다시 열지 않는다
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = buffer.duration;
      const gain = ctx.createGain();
      gain.gain.value = this.gainValue;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);
      this.source = source;
      this.sourceGain = gain;
      return true;
    } catch {
      this.wantPlaying = false;
      this.unbindGestureUnlock();
      this.source = null;
      this.sourceGain = null;
      return false;
    }
  }

  private stopSource(fadeSec: number): void {
    const source = this.source;
    const gain = this.sourceGain;
    this.source = null;
    this.sourceGain = null;
    if (!source) return;
    const disconnectBoth = () => {
      try {
        source.disconnect();
      } catch {
        /* ignore */
      }
      if (gain) {
        try {
          gain.disconnect();
        } catch {
          /* ignore */
        }
      }
    };
    const ctx = this.ctx;
    try {
      if (ctx && gain && fadeSec > 0 && ctx.state !== "closed") {
        const now = ctx.currentTime;
        const param = gain.gain;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(0.0001, now + fadeSec);
        source.onended = disconnectBoth;
        source.stop(now + fadeSec + 0.01);
        return;
      }
      source.stop(0);
    } catch {
      /* 이미 정지했거나 컨텍스트가 닫힘 */
    }
    disconnectBoth();
  }

  private bindVisibility(): void {
    if (this.visibilityBound) return;
    this.visibilityDoc?.addEventListener("visibilitychange", this.handleVisibilityChange);
    this.pagehideTarget?.addEventListener("pagehide", this.handlePageHide);
    this.visibilityBound = true;
  }

  private unbindVisibility(): void {
    if (!this.visibilityBound) return;
    this.visibilityDoc?.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.pagehideTarget?.removeEventListener("pagehide", this.handlePageHide);
    this.visibilityBound = false;
  }

  private readonly handleVisibilityChange = (): void => {
    const doc = this.visibilityDoc;
    const ctx = this.ctx;
    if (!doc || !ctx || ctx.state === "closed") return;
    if (doc.visibilityState === "hidden") {
      if (ctx.state === "running") {
        this.suspendedForHidden = true;
        try {
          void ctx.suspend().catch(() => undefined);
        } catch {
          /* ignore */
        }
      }
      return;
    }
    if (this.wantPlaying && this.suspendedForHidden) {
      this.suspendedForHidden = false;
      void this.resumeContext(ctx);
    }
  };

  private readonly handlePageHide = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    this.suspendedForHidden = true;
    try {
      void ctx.suspend().catch(() => undefined);
    } catch {
      /* ignore */
    }
  };
}
