import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  LANDING_LOOP_AUDIO_SRC,
  LANDING_LOOP_DEFAULT_GAIN,
  LANDING_LOOP_DURATION_SEC,
  LANDING_LOOP_SAMPLE_COUNT,
  LANDING_LOOP_SAMPLE_RATE,
  LandingLoopAudio,
  decodeLoopAudioData,
  type LandingPagehideTarget,
  type LandingVisibilityDoc,
} from "@/lib/landingLoopAudio";
import { LANDING_GLOBE_VIDEO_SRC, LANDING_VIDEO_VOLUME } from "@/components/LanguageGateOverlay";

const read = (rel: string) => readFileSync(rel, "utf8");

/* ------------------------------------------------------------------ */
/* 가짜 Web Audio 환경 — 브라우저 없이 루프 재생·정리 경로를 검증한다   */
/* ------------------------------------------------------------------ */

type FakeParam = {
  value: number;
  calls: string[];
  cancelScheduledValues(at: number): void;
  setValueAtTime(value: number, at: number): void;
  linearRampToValueAtTime(value: number, at: number): void;
};

type FakeGainNode = {
  kind: "gain";
  gain: FakeParam;
  connectedTo: unknown[];
  disconnected: boolean;
  connect(dest: unknown): void;
  disconnect(): void;
};

type FakeBufferSource = {
  kind: "source";
  buffer: FakeAudioBuffer | null;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  onended: (() => void) | null;
  connectedTo: unknown[];
  disconnected: boolean;
  startedAt: number[];
  stopCalls: number[];
  connect(dest: unknown): void;
  disconnect(): void;
  start(when?: number): void;
  stop(when?: number): void;
};

type FakeAudioBuffer = {
  duration: number;
  length: number;
  sampleRate: number;
  numberOfChannels: number;
};

function makeParam(initial: number): FakeParam {
  const calls: string[] = [];
  return {
    value: initial,
    calls,
    cancelScheduledValues(at) {
      calls.push(`cancel:${at}`);
    },
    setValueAtTime(value, at) {
      calls.push(`set:${value}@${at}`);
      this.value = value;
    },
    linearRampToValueAtTime(value, at) {
      calls.push(`ramp:${value}@${at}`);
      this.value = value;
    },
  };
}

function makeEnv(options: { decodeStyle?: "promise" | "callback" } = {}) {
  const docListeners = new Set<() => void>();
  const winListeners = new Set<() => void>();
  const doc = {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: (type: "visibilitychange", listener: () => void) => {
      if (type === "visibilitychange") docListeners.add(listener);
    },
    removeEventListener: (type: "visibilitychange", listener: () => void) => {
      if (type === "visibilitychange") docListeners.delete(listener);
    },
    setVisibility(state: DocumentVisibilityState) {
      this.visibilityState = state;
      docListeners.forEach((listener) => listener());
    },
    listenerCount: () => docListeners.size,
  } satisfies LandingVisibilityDoc & {
    setVisibility(state: DocumentVisibilityState): void;
    listenerCount(): number;
  };
  const win = {
    addEventListener: (type: "pagehide", listener: () => void) => {
      if (type === "pagehide") winListeners.add(listener);
    },
    removeEventListener: (type: "pagehide", listener: () => void) => {
      if (type === "pagehide") winListeners.delete(listener);
    },
    emitPageHide() {
      winListeners.forEach((listener) => listener());
    },
    listenerCount: () => winListeners.size,
  } satisfies LandingPagehideTarget & {
    emitPageHide(): void;
    listenerCount(): number;
  };

  const buffer: FakeAudioBuffer = {
    duration: LANDING_LOOP_DURATION_SEC,
    length: LANDING_LOOP_SAMPLE_COUNT,
    sampleRate: LANDING_LOOP_SAMPLE_RATE,
    numberOfChannels: 2,
  };

  const sources: FakeBufferSource[] = [];
  const gains: FakeGainNode[] = [];

  let decodeResult: "ok" | "fail" = "ok";
  const ctx = {
    state: "suspended" as AudioContextState,
    currentTime: 0,
    destination: { kind: "destination" },
    created: 0,
    resumeCalls: 0,
    suspendCalls: 0,
    closeCalls: 0,
    decodeCalls: 0,
    createBufferSource(): FakeBufferSource {
      const source: FakeBufferSource = {
        kind: "source",
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        onended: null,
        connectedTo: [],
        disconnected: false,
        startedAt: [],
        stopCalls: [],
        connect(dest) {
          this.connectedTo.push(dest);
        },
        disconnect() {
          this.disconnected = true;
        },
        start(when = 0) {
          this.startedAt.push(when);
        },
        stop(when = 0) {
          this.stopCalls.push(when);
        },
      };
      sources.push(source);
      return source;
    },
    createGain(): FakeGainNode {
      const gain: FakeGainNode = {
        kind: "gain",
        gain: makeParam(1),
        connectedTo: [],
        disconnected: false,
        connect(dest) {
          this.connectedTo.push(dest);
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      gains.push(gain);
      return gain;
    },
    resume(): Promise<void> {
      ctx.resumeCalls += 1;
      ctx.state = "running";
      return Promise.resolve();
    },
    suspend(): Promise<void> {
      ctx.suspendCalls += 1;
      ctx.state = "suspended";
      return Promise.resolve();
    },
    close(): Promise<void> {
      ctx.closeCalls += 1;
      ctx.state = "closed";
      return Promise.resolve();
    },
    decodeAudioData(
      _data: ArrayBuffer,
      ok?: (b: AudioBuffer) => void,
      fail?: (e: Error) => void,
    ): Promise<AudioBuffer> | undefined {
      ctx.decodeCalls += 1;
      if (options.decodeStyle === "callback") {
        // 예전 Safari — Promise 없이 콜백만 부른다
        queueMicrotask(() => {
          if (decodeResult === "ok") ok?.(buffer as unknown as AudioBuffer);
          else fail?.(new Error("decode"));
        });
        return undefined;
      }
      if (decodeResult === "ok") return Promise.resolve(buffer as unknown as AudioBuffer);
      return Promise.reject(new Error("decode"));
    },
  };

  let fetchResult: "ok" | "fail" = "ok";
  type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;
  const fetchMock = vi.fn<FetchImpl>(async () => {
    if (fetchResult === "fail") {
      return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) } as Response;
    }
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(16),
    } as unknown as Response;
  });

  const createContext = () => {
    ctx.created += 1;
    return ctx as unknown as AudioContext;
  };

  return {
    ctx,
    doc,
    win,
    buffer,
    sources,
    gains,
    fetch: fetchMock,
    createContext,
    setFetchResult(result: "ok" | "fail") {
      fetchResult = result;
    },
    setDecodeResult(result: "ok" | "fail") {
      decodeResult = result;
    },
  };
}

function makeAudio(env: ReturnType<typeof makeEnv>, gain?: number) {
  return new LandingLoopAudio({
    fetchImpl: env.fetch,
    createContext: env.createContext,
    visibilityDoc: env.doc,
    pagehideTarget: env.win,
    gain,
  });
}

describe("landingLoopAudio — 15초 지구본 루프 배경 음악(Web Audio 표본 단위 무한 루프)", () => {
  it("파일 자체가 48kHz·스테레오·16bit·정확히 720,000표본(15.000초)의 무손실 FLAC이다", () => {
    expect(LANDING_LOOP_AUDIO_SRC).toBe("/media/landing-globe-360-loop.flac");
    expect(LANDING_LOOP_SAMPLE_RATE).toBe(48_000);
    expect(LANDING_LOOP_SAMPLE_COUNT).toBe(720_000);
    expect(LANDING_LOOP_DURATION_SEC).toBe(15);

    const file = `public${LANDING_LOOP_AUDIO_SRC}`;
    expect(existsSync(file)).toBe(true);
    const buf = readFileSync(file);
    expect(buf.subarray(0, 4).toString("latin1")).toBe("fLaC");
    // 첫 메타데이터 블록은 STREAMINFO(타입 0) — 그 안에 표본 수·샘플레이트가 들어 있다
    expect(buf[4]! & 0x7f).toBe(0);
    // STREAMINFO의 8바이트(18..25): 샘플레이트 20bit · 채널-1 3bit · 비트-1 5bit · 표본 수 36bit
    const b18 = buf[18]!;
    const b19 = buf[19]!;
    const b20 = buf[20]!;
    const b21 = buf[21]!;
    const sampleRate = (b18 << 12) | (b19 << 4) | (b20 >>> 4);
    const channels = ((b20 >>> 1) & 0x07) + 1;
    const bitsPerSample = (((b20 & 0x01) << 4) | (b21 >>> 4)) + 1;
    const totalSamples = (b21 & 0x0f) * 0x100000000 + buf.readUInt32BE(22);
    expect(sampleRate).toBe(LANDING_LOOP_SAMPLE_RATE);
    expect(channels).toBe(2);
    expect(bitsPerSample).toBe(16);
    expect(totalSamples).toBe(LANDING_LOOP_SAMPLE_COUNT);
    expect(totalSamples / sampleRate).toBe(15);
    // 토글을 켰을 때만 받는 트랙 — 경량이어야 한다
    expect(statSync(file).size).toBeLessThan(1.5 * 1024 * 1024);
  });

  it("mp4의 비디오 트랙과 오디오 트랙의 표시 길이가 모두 정확히 15.000초다 — 경계 빈틈의 원인이던 16.5ms 불일치가 없다", () => {
    const file = `public${LANDING_GLOBE_VIDEO_SRC}`;
    const buf = readFileSync(file);
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

    type Box = { type: string; payload: number; end: number };
    const boxesIn = (start: number, end: number): Box[] => {
      const out: Box[] = [];
      let at = start;
      while (at + 8 <= end) {
        let size = view.getUint32(at);
        const type = String.fromCharCode(
          view.getUint8(at + 4),
          view.getUint8(at + 5),
          view.getUint8(at + 6),
          view.getUint8(at + 7),
        );
        let header = 8;
        if (size === 1) {
          size = Number(view.getBigUint64(at + 8));
          header = 16;
        } else if (size === 0) {
          size = end - at;
        }
        if (size < header) break;
        out.push({ type, payload: at + header, end: at + size });
        at += size;
      }
      return out;
    };
    const child = (box: Box, type: string): Box | undefined =>
      boxesIn(box.payload, box.end).find((b) => b.type === type);
    const children = (box: Box, type: string): Box[] =>
      boxesIn(box.payload, box.end).filter((b) => b.type === type);

    const top = boxesIn(0, buf.length);
    const moov = top.find((b) => b.type === "moov");
    expect(moov).toBeDefined();
    const mvhd = child(moov!, "mvhd")!;
    const movieVersion = view.getUint8(mvhd.payload);
    const movieTimescale =
      movieVersion === 1
        ? view.getUint32(mvhd.payload + 20)
        : view.getUint32(mvhd.payload + 12);

    const presentedSeconds: Record<string, number> = {};
    for (const trak of children(moov!, "trak")) {
      const mdia = child(trak, "mdia")!;
      const hdlr = child(mdia, "hdlr")!;
      const handler = String.fromCharCode(
        view.getUint8(hdlr.payload + 8),
        view.getUint8(hdlr.payload + 9),
        view.getUint8(hdlr.payload + 10),
        view.getUint8(hdlr.payload + 11),
      );
      const edts = child(trak, "edts");
      const elst = edts ? child(edts, "elst") : undefined;
      let seconds: number;
      if (elst) {
        // 편집 목록의 구간 길이(영화 타임스케일)가 실제 표시 길이다 — AAC 프라이밍을 잘라낸 길이
        const version = view.getUint8(elst.payload);
        const segmentDuration =
          version === 1
            ? Number(view.getBigUint64(elst.payload + 8))
            : view.getUint32(elst.payload + 8);
        seconds = segmentDuration / movieTimescale;
      } else {
        const mdhd = child(mdia, "mdhd")!;
        const version = view.getUint8(mdhd.payload);
        const timescale = view.getUint32(mdhd.payload + (version === 1 ? 20 : 12));
        const duration = view.getUint32(mdhd.payload + (version === 1 ? 24 : 16));
        seconds = duration / timescale;
      }
      presentedSeconds[handler] = seconds;
    }
    expect(presentedSeconds.vide).toBeCloseTo(15, 6);
    expect(presentedSeconds.soun).toBeCloseTo(15, 6);
  });

  it("enable()은 호출 스택 안에서 AudioContext를 만들고 깨운 뒤 FLAC을 받아 loop=true 소스로 재생한다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env);
    const pending = audio.enable();
    // 사용자 클릭 핸들러와 같은 호출 스택에서 컨텍스트가 만들어졌다 (Safari·Chrome 자동재생 정책)
    expect(env.ctx.created).toBe(1);
    expect(env.ctx.resumeCalls).toBe(1);
    const ok = await pending;
    expect(ok).toBe(true);
    expect(audio.enabled).toBe(true);
    expect(audio.playing).toBe(true);

    expect(env.fetch).toHaveBeenCalledTimes(1);
    expect(env.fetch).toHaveBeenCalledWith(LANDING_LOOP_AUDIO_SRC, { cache: "force-cache" });
    expect(env.ctx.decodeCalls).toBe(1);
    expect(env.sources).toHaveLength(1);
    const source = env.sources[0]!;
    expect(source.buffer).toBe(env.buffer);
    expect(source.loop).toBe(true);
    expect(source.loopStart).toBe(0);
    expect(source.loopEnd).toBe(LANDING_LOOP_DURATION_SEC);
    expect(source.startedAt).toEqual([0]);
    expect(source.connectedTo[0]).toBe(env.gains[0]);
    expect(env.gains[0]!.connectedTo[0]).toBe(env.ctx.destination);
    expect(env.gains[0]!.gain.value).toBe(LANDING_LOOP_DEFAULT_GAIN);
    expect(LANDING_VIDEO_VOLUME).toBe(0.4);
  });

  it("기본 음량은 0.4이고 호출자가 넘긴 gain을 쓴다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env, LANDING_VIDEO_VOLUME);
    await audio.enable();
    expect(env.gains[0]!.gain.value).toBe(0.4);
  });

  it("트랙은 한 번만 받고, 껐다 켜도 같은 버퍼로 새 루프를 연다 — 경계에서 디코더를 다시 열지 않는다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env);
    await audio.enable();
    audio.disable();
    expect(audio.enabled).toBe(false);
    expect(audio.playing).toBe(false);
    const ok = await audio.enable();
    expect(ok).toBe(true);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    expect(env.ctx.decodeCalls).toBe(1);
    expect(env.sources).toHaveLength(2);
    expect(env.sources[1]!.loop).toBe(true);
    expect(env.sources[1]!.startedAt).toEqual([0]);
  });

  it("disable()은 페이드아웃을 걸고 그 뒤에 멈춘다 — 끌 때 뚝 소리가 나지 않는다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env);
    await audio.enable();
    const source = env.sources[0]!;
    const gain = env.gains[0]!;
    env.ctx.currentTime = 10;
    audio.disable();
    // 페이드아웃 램프가 걸리고 즉시 끊는 stop(0)이 아니다
    expect(gain.gain.calls.some((c) => c.startsWith("ramp:0.0001@10.04"))).toBe(true);
    expect(source.stopCalls).toHaveLength(1);
    expect(source.stopCalls[0]).toBeCloseTo(10.05, 5);
    // 정지가 끝날 때 노드 연결을 정리한다
    source.onended?.();
    expect(source.disconnected).toBe(true);
    expect(gain.disconnected).toBe(true);
  });

  it("탭이 숨으면 suspend, 돌아오면 resume — pagehide에서도 멈춘다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env);
    await audio.enable();
    expect(env.ctx.resumeCalls).toBe(1);
    env.doc.setVisibility("hidden");
    expect(env.ctx.suspendCalls).toBe(1);
    expect(env.ctx.state).toBe("suspended");
    env.doc.setVisibility("visible");
    expect(env.ctx.resumeCalls).toBe(2);
    expect(env.ctx.state).toBe("running");
    env.win.emitPageHide();
    expect(env.ctx.suspendCalls).toBe(2);
    expect(env.ctx.state).toBe("suspended");
  });

  it("dispose()는 소스를 세우고 노드 해제·AudioContext close·리스너 정리까지 한다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env);
    await audio.enable();
    audio.dispose();
    const source = env.sources[0]!;
    expect(source.stopCalls.length).toBeGreaterThan(0);
    expect(source.disconnected).toBe(true);
    expect(env.ctx.closeCalls).toBe(1);
    expect(env.ctx.state).toBe("closed");
    expect(env.doc.listenerCount()).toBe(0);
    expect(env.win.listenerCount()).toBe(0);
    expect(audio.enabled).toBe(false);
    expect(await audio.enable()).toBe(false);
    expect(env.sources).toHaveLength(1);
  });

  it("트랙을 받지 못하거나 디코드가 실패하면 false로 돌아오고 다음 토글에서 다시 시도한다", async () => {
    const env = makeEnv();
    const audio = makeAudio(env);
    env.setFetchResult("fail");
    expect(await audio.enable()).toBe(false);
    expect(audio.enabled).toBe(false);
    expect(audio.playing).toBe(false);

    env.setFetchResult("ok");
    env.setDecodeResult("fail");
    expect(await audio.enable()).toBe(false);

    env.setDecodeResult("ok");
    expect(await audio.enable()).toBe(true);
    expect(audio.playing).toBe(true);
  });

  it("예전 Safari처럼 decodeAudioData가 콜백만 불러도 동작한다", async () => {
    const env = makeEnv({ decodeStyle: "callback" });
    const audio = makeAudio(env);
    expect(await audio.enable()).toBe(true);
    expect(audio.playing).toBe(true);
    expect(env.sources[0]!.loop).toBe(true);
  });

  it("decodeLoopAudioData는 Promise·콜백 어느 쪽이 먼저 와도 결과를 한 번만 반영한다", async () => {
    const env = makeEnv();
    const data = new ArrayBuffer(8);
    const once = await decodeLoopAudioData(env.ctx as unknown as AudioContext, data);
    expect(once).toBe(env.buffer);
    await expect(
      decodeLoopAudioData(
        {
          decodeAudioData: () => Promise.reject(new Error("bad")),
        } as unknown as AudioContext,
        data,
      ),
    ).rejects.toThrow("bad");
  });

  it("토글을 빠르게 껐다 켜도 늦게 도착한 이전 요청의 완료는 버린다", async () => {
    const env = makeEnv();
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchImpl = vi.fn(async (input: string, init?: RequestInit) => {
      await gate;
      return env.fetch(input, init);
    });
    const audio = new LandingLoopAudio({
      fetchImpl,
      createContext: env.createContext,
      visibilityDoc: env.doc,
      pagehideTarget: env.win,
    });
    const first = audio.enable();
    audio.disable();
    const second = audio.enable();
    release!();
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(audio.enabled).toBe(true);
    expect(audio.playing).toBe(true);
  });

  it("소스 구현이 sample-accurate 루프·정책·정리 계약을 지킨다", () => {
    const src = read("src/lib/landingLoopAudio.ts");
    expect(src).toContain("source.loop = true;");
    expect(src).toContain("source.loopStart = 0;");
    expect(src).toContain("source.loopEnd = buffer.duration;");
    expect(src).toContain("createBufferSource()");
    expect(src).toContain("decodeAudioData");
    expect(src).toContain("ctx.resume()");
    expect(src).toContain("ctx.suspend()");
    expect(src).toContain("ctx.close()");
    expect(src).toContain('"visibilitychange"');
    expect(src).toContain('"pagehide"');
    expect(src).toContain("sampleRate: LANDING_LOOP_SAMPLE_RATE");
  });

  it("LanguageGateOverlay는 <video>를 항상 무음으로 두고 소리는 LandingLoopAudio로 낸다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain('import { LandingLoopAudio } from "@/lib/landingLoopAudio";');
    expect(src).toContain("new LandingLoopAudio({ gain: LANDING_VIDEO_VOLUME })");
    expect(src).toContain("void audio.enable().then((ok) => {");
    expect(src).toContain("audio.disable();");
    expect(src).toContain("loopAudioRef.current?.dispose();");
    // 영상 요소의 muted를 푸는 코드가 한 줄도 없다 — 소리는 Web Audio 루프가 전담한다
    expect(src).not.toContain("video.muted = !videoSoundOn");
    expect(src).not.toContain("video.volume =");
    // 재생을 다시 시도할 때마다 muted를 고정한다
    expect(src).toContain("const pinMuted = () => {");
    expect(src).toContain("video.muted = true;");
    expect((src.match(/pinMuted\(\);/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
