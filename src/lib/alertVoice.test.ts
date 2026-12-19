import { describe, expect, it } from "vitest";
import {
  ALERT_VOICE_GAIN,
  ALERT_VOICE_MAX_MS,
  MORSE_FLASH_MS,
  alertVoiceEndMs,
  alertVoiceLayers,
  alertVoiceMaster,
  strikeAlertVoice,
  type AlertSoundFamily,
  type AlertSoundGrade,
  type ToneLayer,
} from "./alertVoice";

const FAMILIES: AlertSoundFamily[] = ["geo", "macro", "schedule", "crash", "surge"];
const GRADES: AlertSoundGrade[] = ["flash", "urgent"];
const tones = (family: AlertSoundFamily, grade: AlertSoundGrade = "flash") =>
  alertVoiceLayers(family, grade).filter((l): l is ToneLayer => l.type === "tone");

describe("Flash 경보음 길이와 음량", () => {
  it("지정학 모스는 4초, 나머지는 0.5초 안에 끝난다", () => {
    expect(MORSE_FLASH_MS).toBe(4_000);
    expect(alertVoiceEndMs("geo", "flash")).toBeGreaterThanOrEqual(3_900);
    expect(alertVoiceEndMs("geo", "flash")).toBeGreaterThan(MORSE_FLASH_MS - 60);
    expect(alertVoiceEndMs("geo", "flash")).toBeLessThanOrEqual(MORSE_FLASH_MS);
    for (const family of ["macro", "schedule", "crash", "surge"] as const) {
      for (const grade of GRADES) expect(alertVoiceEndMs(family, grade)).toBeLessThanOrEqual(ALERT_VOICE_MAX_MS);
    }
  });

  it("작은 급변(urgent)은 온전한 경보(flash)보다 짧고 작다", () => {
    for (const family of FAMILIES) {
      expect(alertVoiceEndMs(family, "urgent")).toBeLessThan(alertVoiceEndMs(family, "flash"));
      expect(alertVoiceMaster(family, "urgent")).toBeLessThan(alertVoiceMaster(family, "flash"));
    }
  });

  it("어느 층도 봉우리가 0.3을 넘지 않는다 — 넘으면 헤드폰에서 찌른다", () => {
    for (const family of FAMILIES) {
      for (const grade of GRADES) {
        for (const layer of alertVoiceLayers(family, grade)) {
          expect(layer.gain).toBeGreaterThan(0);
          expect(layer.atMs).toBeGreaterThanOrEqual(0);
          expect(alertVoiceMaster(family, grade) * layer.gain).toBeLessThan(0.3);
        }
      }
      expect(ALERT_VOICE_GAIN[family]).toBeLessThan(0.3);
    }
  });
});

describe("갈래마다 다른 소리", () => {
  it("지정학은 «FLASH»를 모스로 친다 — 한 높이의 점·획이 17개, 획은 점의 세 배", () => {
    const base = tones("geo").filter((t) => t.freq < 2_000);
    expect(base).toHaveLength(17);
    expect(new Set(base.map((t) => t.freq)).size).toBe(1);
    expect(base.every((t) => t.sustain)).toBe(true);
    const dot = Math.min(...base.map((t) => t.durationMs));
    const dash = Math.max(...base.map((t) => t.durationMs));
    expect(dash / dot).toBeCloseTo(3, 0);
    // F = ..-. : 점 점 획 점
    expect(base.slice(0, 4).map((t) => (t.durationMs > dot * 2 ? "-" : "."))).toEqual([".", ".", "-", "."]);
    // 4초 모스 — 한 점이 약 85ms(47단위로 나눈 빠르기)라 2초일 때보다 느려진 만큼 길다
    expect(dot).toBeGreaterThanOrEqual(80);
    expect(dot).toBeLessThanOrEqual(90);
  });

  it("거시경제는 «차» 잡음 뒤에 높은 종 두 개가 위로 올라간다 — 입금음", () => {
    const layers = alertVoiceLayers("macro", "flash");
    expect(layers[0]!.type).toBe("noise");
    const bells = tones("macro").filter((t) => t.freq < 3_000);
    expect(bells.length).toBe(2);
    expect(bells[1]!.atMs).toBeGreaterThan(bells[0]!.atMs);
    expect(bells[1]!.freq).toBeGreaterThan(bells[0]!.freq);
    expect(bells[0]!.freq).toBeGreaterThan(2_000);
  });

  it("거시 일정은 초인종처럼 딩동 — 두 음이 장3도 아래로 내려간다", () => {
    const base = tones("schedule").filter((t) => t.freq < 2_000);
    expect(base).toHaveLength(2);
    expect(base[1]!.atMs).toBeGreaterThan(base[0]!.atMs);
    expect(base[0]!.freq / base[1]!.freq).toBeCloseTo(1.26, 2);
  });

  it("폭락은 높은 데서 바닥으로 뚝 떨어지고, 급등은 위로 올라간다", () => {
    const fall = tones("crash")[0]!;
    expect(fall.endFreq).toBeDefined();
    expect(fall.freq / fall.endFreq!).toBeGreaterThan(8);
    for (const t of tones("surge")) {
      expect(t.endFreq).toBeDefined();
      expect(t.endFreq!).toBeGreaterThan(t.freq);
    }
  });

  it("첫 소리가 서로 달라 소리만 듣고도 갈래를 안다", () => {
    const signature = (family: AlertSoundFamily) => {
      const first = alertVoiceLayers(family, "flash")[0]!;
      return first.type === "noise" ? `noise:${first.bandHz}` : `${first.wave}:${first.freq}:${first.endFreq ?? "-"}`;
    };
    expect(new Set(FAMILIES.map(signature)).size).toBe(FAMILIES.length);
  });
});

describe("strikeAlertVoice", () => {
  /** 최소한의 가짜 AudioContext — 노드를 몇 개 만들었는지만 센다 */
  function fakeContext() {
    const counts = { osc: 0, noise: 0, filter: 0 };
    const param = () => ({
      setValueAtTime: () => undefined,
      exponentialRampToValueAtTime: () => undefined,
      linearRampToValueAtTime: () => undefined,
    });
    const node = () => ({ connect: () => undefined });
    const ctx = {
      currentTime: 0,
      sampleRate: 8_000,
      destination: {},
      createGain: () => ({ ...node(), gain: param() }),
      createOscillator: () => {
        counts.osc += 1;
        return { ...node(), type: "sine", frequency: param(), start: () => undefined, stop: () => undefined };
      },
      createBiquadFilter: () => {
        counts.filter += 1;
        return { ...node(), type: "lowpass", frequency: param(), Q: param() };
      },
      createBufferSource: () => {
        counts.noise += 1;
        return { ...node(), buffer: null, start: () => undefined, stop: () => undefined };
      },
      createBuffer: (_ch: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    };
    return { ctx: ctx as unknown as BaseAudioContext, counts };
  }

  it("층마다 소리 노드를 하나씩 건다", () => {
    for (const family of FAMILIES) {
      const { ctx, counts } = fakeContext();
      expect(strikeAlertVoice(ctx, family, "flash")).toBe(true);
      const layers = alertVoiceLayers(family, "flash");
      expect(counts.osc).toBe(layers.filter((l) => l.type === "tone").length);
      expect(counts.noise).toBe(layers.filter((l) => l.type === "noise").length);
    }
  });

  it("장치가 노드를 못 만들면 에러 없이 false", () => {
    const broken = {
      currentTime: 0,
      createGain: () => {
        throw new Error("no audio");
      },
    } as unknown as BaseAudioContext;
    expect(strikeAlertVoice(broken, "geo")).toBe(false);
  });
});
