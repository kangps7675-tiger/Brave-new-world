/**
 * Flash 경보음 — 종류마다 다른 소리. 지정학 모스는 4초, 나머지는 0.5초 안에 끝난다.
 *
 * 음원 파일을 받지 않고 Web Audio로 그 자리에서 합성한다. 첫 경보가 늦지 않고 라이선스도 붙지 않는다.
 * 길고 요란한 소리는 몇 번 듣고 나면 끄게 된다. 그래서 짧게 때리고 빨리 사라지게 만들고,
 * 소리만 듣고도 무슨 경보인지 알 수 있게 네 갈래의 첫 소리를 서로 다르게 했다.
 *
 *  - 지정학 속보(`geo`): 모스 타전음 4초(필성 지시, 2026-12-19 — 2초에서 4초로 늘림). 1kHz 높은 신호음으로
 *    «FLASH»를 모스 부호로 친다(..-. .-.. .- ... ....). 한 점이 약 85ms라 또박또박하다.
 *  - 거시경제·투자(`macro`): 돈이 들어오는 소리. «차-칭». 동전이 쓸리는 짧은 잡음 뒤에
 *    높은 종 두 개가 4도 위로 올라간다. 매크로 발표 결과·연결 시장 급변, 거시 큰 속보,
 *    국책·인프라 투자, 1차 공시·FMS가 쓴다.
 *  - 거시 일정(`schedule`): 발표 당일·전날 알림. 초인종처럼 «딩동» 두 음이 장3도 아래로 내려간다
 *    (필성 지시, 2026-12-19). 일정은 결과가 아니라 예고라 입금음보다 순하게 둔다.
 *  - 폭락(`crash`): 뚝 떨어지는 하강음. 톱니파가 1.3kHz에서 110Hz로 0.34초에 내려앉고,
 *    끝에서 낮은 «쿵»이 받친다. 폴리마켓 급락, 실물 시장 급락, 증시 거래 정지 같은 속보가 쓴다.
 *  - 급등(`surge`): 맑게 위로 꺾여 올라가는 두 음. 폭락과 방향이 반대다.
 *
 * 세기는 두 단계다.
 *  - `flash`: 위쪽 경보(테두리·배너)가 선 것. 위 소리를 온전히 낸다.
 *  - `urgent`: 폴리마켓 카드만 뜨는 작은 급변. 같은 음색으로 한 번만, 조금 낮고 짧게.
 * 경보가 서지 않은 일반 소식은 여기 소리를 쓰지 않는다. 데이터 알림음(`playArrivalTick`)만 난다.
 *
 * 음량은 가장 큰 봉우리가 0.3을 넘지 않게 묶었다. 넘으면 헤드폰에서 찌른다.
 */
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";

export type AlertSoundFamily = "geo" | "macro" | "schedule" | "crash" | "surge";
export type AlertSoundGrade = "flash" | "urgent";

export type ToneLayer = {
  type: "tone";
  /** 시작까지의 지연 (ms) */
  atMs: number;
  durationMs: number;
  /** 시작 높이 (Hz) */
  freq: number;
  /** 끝 높이 (Hz) — 있으면 그 높이로 미끄러진다 */
  endFreq?: number;
  wave: OscillatorType;
  /** 상대 크기 (0~1) */
  gain: number;
  /** 소리가 꼭대기에 닿는 시간 (ms) — 짧을수록 «탁» 하고 때린다 */
  attackMs: number;
  /** 낮은 통과 필터 (Hz) — 톱니파의 거친 윗배음을 깎는다 */
  lowpassHz?: number;
  /** 끝까지 같은 크기로 버티다 끝에서 4ms 만에 끊는다 — 모스 부호 한 점·한 획 */
  sustain?: boolean;
};

export type NoiseLayer = {
  type: "noise";
  atMs: number;
  durationMs: number;
  gain: number;
  /** 띠 통과 필터 중심 (Hz) */
  bandHz: number;
  q: number;
};

export type VoiceLayer = ToneLayer | NoiseLayer;

/** 지정학 모스를 뺀 경보음은 이 안에서 끝난다 */
export const ALERT_VOICE_MAX_MS = 500;

/** 지정학 속보 모스 타전 길이 — 상단 Flash «지정학 속보»의 모스가 이만큼 길게 울린다 */
export const MORSE_FLASH_MS = 4_000;

/** 갈래별 기본 음량 — 층 하나의 꼭대기는 이 값 × 층의 gain */
export const ALERT_VOICE_GAIN: Record<AlertSoundFamily, number> = {
  geo: 0.24,
  macro: 0.22,
  schedule: 0.2,
  crash: 0.27,
  surge: 0.24,
};

/** `urgent`는 같은 소리를 이만큼 작게 */
export const URGENT_GAIN_SCALE = 0.75;

/** 모스 부호 — 지정학 경보음이 치는 글자 */
const MORSE: Record<string, string> = { F: "..-.", L: ".-..", A: ".-", S: "...", H: "...." };

/** 글자들을 점(1)·획(3)·사이(1)·글자 사이(3) 단위로 펼친다 */
function morseUnits(word: string): Array<{ startUnit: number; units: number }> {
  const marks: Array<{ startUnit: number; units: number }> = [];
  let cursor = 0;
  [...word].forEach((letter, li) => {
    if (li > 0) cursor += 3; // 글자 사이는 3단위
    const code = MORSE[letter] ?? "";
    [...code].forEach((sym, si) => {
      if (si > 0) cursor += 1;
      const units = sym === "-" ? 3 : 1;
      marks.push({ startUnit: cursor, units });
      cursor += units;
    });
  });
  return marks;
}

/** 모스 한 단어를 정해진 길이에 맞춰 친다 */
function morseVoice(word: string, totalMs: number, gain: number): VoiceLayer[] {
  const marks = morseUnits(word);
  const last = marks[marks.length - 1];
  const totalUnits = last ? last.startUnit + last.units : 1;
  const unitMs = totalMs / totalUnits;
  const layers: VoiceLayer[] = [];
  for (const mark of marks) {
    const atMs = Math.round(mark.startUnit * unitMs);
    const durationMs = Math.round(mark.units * unitMs);
    // 맑은 1kHz 기본음에 셋째 배음을 조금 얹어 귀에 꽂히는 날을 세운다
    layers.push({ type: "tone", atMs, durationMs, freq: 1_046.5, wave: "sine", gain: 0.82 * gain, attackMs: 3, sustain: true });
    layers.push({ type: "tone", atMs, durationMs, freq: 3_139.5, wave: "sine", gain: 0.12 * gain, attackMs: 3, sustain: true });
  }
  return layers;
}

/** 금전등록기 종 하나 — 맑은 기본음과 옥타브, 살짝 어긋난 셋째 배음 */
function coinBell(atMs: number, freq: number, durationMs: number, gain: number): VoiceLayer[] {
  return [
    { type: "tone", atMs, durationMs, freq, wave: "sine", gain: 0.55 * gain, attackMs: 2 },
    { type: "tone", atMs, durationMs: Math.round(durationMs * 0.6), freq: freq * 2, wave: "sine", gain: 0.22 * gain, attackMs: 2 },
    { type: "tone", atMs, durationMs: Math.round(durationMs * 0.35), freq: freq * 2.76, wave: "sine", gain: 0.12 * gain, attackMs: 2 },
  ];
}

function geoVoice(grade: AlertSoundGrade): VoiceLayer[] {
  // «FLASH» 다섯 글자 47단위를 4초에. 작은 경보는 첫 글자 F만 같은 빠르기로
  if (grade === "flash") return morseVoice("FLASH", MORSE_FLASH_MS, 1);
  return morseVoice("F", Math.round((MORSE_FLASH_MS * 9) / 47), 0.85);
}

function macroVoice(grade: AlertSoundGrade): VoiceLayer[] {
  // «차» — 동전이 쓸리는 소리. 높은 띠의 잡음을 두 번 겹친다
  const cha: VoiceLayer[] = [
    { type: "noise", atMs: 0, durationMs: 45, gain: 0.5, bandHz: 5_200, q: 0.9 },
    { type: "noise", atMs: 18, durationMs: 40, gain: 0.32, bandHz: 3_300, q: 1.1 },
  ];
  // «칭» — C7에서 F7로 4도 올라가는 두 종. 올라가는 방향이 «들어왔다»로 들린다
  if (grade === "flash") return [...cha, ...coinBell(55, 2_093, 110, 0.9), ...coinBell(120, 2_793.8, 340, 1)];
  return [...cha, ...coinBell(50, 2_793.8, 260, 0.9)];
}

function scheduleVoice(grade: AlertSoundGrade): VoiceLayer[] {
  // 딩(E6) — 동(C6). 맑은 종에 옥타브를 옅게 얹는다
  const chime = (atMs: number, freq: number, durationMs: number, gain: number): VoiceLayer[] => [
    { type: "tone", atMs, durationMs, freq, wave: "sine", gain: 0.7 * gain, attackMs: 4 },
    { type: "tone", atMs, durationMs: Math.round(durationMs * 0.5), freq: freq * 2, wave: "sine", gain: 0.15 * gain, attackMs: 4 },
  ];
  if (grade === "flash") return [...chime(0, 1_318.5, 260, 1), ...chime(190, 1_046.5, 310, 1)];
  return chime(0, 1_318.5, 280, 0.9);
}

function crashVoice(grade: AlertSoundGrade): VoiceLayer[] {
  if (grade === "flash") {
    return [
      // 뚝 — 높은 데서 바닥까지 한 번에 미끄러진다
      { type: "tone", atMs: 0, durationMs: 340, freq: 1_320, endFreq: 110, wave: "sawtooth", gain: 0.62, attackMs: 3, lowpassHz: 2_600 },
      { type: "tone", atMs: 0, durationMs: 340, freq: 660, endFreq: 55, wave: "square", gain: 0.2, attackMs: 3, lowpassHz: 1_400 },
      // 바닥에 닿는 «쿵»
      { type: "tone", atMs: 290, durationMs: 180, freq: 110, endFreq: 42, wave: "sine", gain: 0.9, attackMs: 4 },
    ];
  }
  return [
    { type: "tone", atMs: 0, durationMs: 260, freq: 990, endFreq: 140, wave: "sawtooth", gain: 0.6, attackMs: 3, lowpassHz: 2_200 },
  ];
}

function surgeVoice(grade: AlertSoundGrade): VoiceLayer[] {
  if (grade === "flash") {
    return [
      { type: "tone", atMs: 0, durationMs: 120, freq: 1_174.7, endFreq: 1_318.5, wave: "triangle", gain: 0.6, attackMs: 2 },
      { type: "tone", atMs: 105, durationMs: 210, freq: 1_568, endFreq: 1_760, wave: "triangle", gain: 0.68, attackMs: 2 },
      // 밑에서 빠르게 치고 올라가는 얇은 선 — 위로 솟는 느낌만 보탠다
      { type: "tone", atMs: 0, durationMs: 110, freq: 600, endFreq: 2_400, wave: "sine", gain: 0.16, attackMs: 2 },
    ];
  }
  return [
    { type: "tone", atMs: 0, durationMs: 170, freq: 1_318.5, endFreq: 1_568, wave: "triangle", gain: 0.6, attackMs: 2 },
  ];
}

/** 갈래와 세기에 맞는 소리 한 벌 — 화면과 테스트가 같은 값을 본다 */
export function alertVoiceLayers(family: AlertSoundFamily, grade: AlertSoundGrade = "flash"): VoiceLayer[] {
  switch (family) {
    case "geo":
      return geoVoice(grade);
    case "macro":
      return macroVoice(grade);
    case "schedule":
      return scheduleVoice(grade);
    case "crash":
      return crashVoice(grade);
    case "surge":
      return surgeVoice(grade);
  }
}

/** 소리 한 벌이 끝나는 시각 (ms) */
export function alertVoiceEndMs(family: AlertSoundFamily, grade: AlertSoundGrade = "flash"): number {
  return Math.max(...alertVoiceLayers(family, grade).map((layer) => layer.atMs + layer.durationMs));
}

/** 이 소리의 기본 음량 */
export function alertVoiceMaster(family: AlertSoundFamily, grade: AlertSoundGrade): number {
  return ALERT_VOICE_GAIN[family] * (grade === "urgent" ? URGENT_GAIN_SCALE : 1);
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** 0.1초짜리 흰 잡음 — 문맥마다 한 번 만들어 돌려 쓴다 */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const length = Math.max(1, Math.round(ctx.sampleRate * 0.1));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

/**
 * 소리 층들을 건다. 걸었으면 true, 장치가 없거나 브라우저가 막았으면 false.
 * 경보음(`strikeAlertVoice`)과 판정 승급음(`playVoiceLayers`를 쓰는 쪽)이 같은 합성기를 쓴다.
 */
export function playVoiceLayers(ctx: BaseAudioContext, layers: readonly VoiceLayer[], master: number): boolean {
  // 가장 낮은 합성 지점의 마지막 문 — 모바일이면 어떤 경로로 와도 소리를 만들지 않는다(2026-12-21)
  if (isMobileAudioBlocked()) return false;
  try {
    const start = ctx.currentTime + 0.01;
    for (const layer of layers) {
      const at = start + layer.atMs / 1000;
      const end = at + layer.durationMs / 1000;
      const peak = Math.max(0.0001, master * layer.gain);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);

      if (layer.type === "noise") {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer(ctx);
        const band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.setValueAtTime(layer.bandHz, at);
        band.Q.setValueAtTime(layer.q, at);
        gain.gain.exponentialRampToValueAtTime(peak, at + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        src.connect(band);
        band.connect(gain);
        gain.connect(ctx.destination);
        src.start(at);
        src.stop(end + 0.01);
        continue;
      }

      const osc = ctx.createOscillator();
      osc.type = layer.wave;
      osc.frequency.setValueAtTime(layer.freq, at);
      if (layer.endFreq != null) osc.frequency.exponentialRampToValueAtTime(layer.endFreq, end);
      gain.gain.exponentialRampToValueAtTime(peak, at + layer.attackMs / 1000);
      if (layer.sustain) {
        const release = Math.max(at + layer.attackMs / 1000, end - 0.004);
        gain.gain.setValueAtTime(peak, release);
        gain.gain.linearRampToValueAtTime(0.0001, end);
      } else {
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
      }
      if (layer.lowpassHz != null) {
        const low = ctx.createBiquadFilter();
        low.type = "lowpass";
        low.frequency.setValueAtTime(layer.lowpassHz, at);
        osc.connect(low);
        low.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    return true;
  } catch {
    // 오디오 장치가 없거나 브라우저가 막은 경우 — 화면 표시는 그대로 뜬다
    return false;
  }
}

/**
 * 소리 한 벌을 건다. 걸었으면 true, 장치가 없거나 브라우저가 막았으면 false.
 * 음소거·쿨다운·잠긴 문맥은 부르는 쪽이 먼저 본다.
 */
export function strikeAlertVoice(
  ctx: BaseAudioContext,
  family: AlertSoundFamily,
  grade: AlertSoundGrade = "flash",
): boolean {
  return playVoiceLayers(ctx, alertVoiceLayers(family, grade), alertVoiceMaster(family, grade));
}

export type UpgradeTier = "up" | "big";

/** 판정 승급음의 기본 음량 — 가장 큰 봉우리가 0.3을 넘지 않게 묶는다 */
export const UPGRADE_VOICE_MASTER: Record<UpgradeTier, number> = { up: 0.24, big: 0.29 };

/**
 * 판정이 올라간 순간의 소리. 도장이 «쾅» 찍히는 낮은 충격과 잡음 뒤에 맑은 종이 올라간다.
 *  - `up`(단독·자료 없음 → 유력): 충격 하나, 종 두 음.
 *  - `big`(→ 확인): 충격을 두 번 겹치고 종 네 음이 한 옥타브를 올라가 마지막 음이 길게 울린다.
 * 모든 층은 1초 안에 끝난다. 길게 끌면 몇 번 듣고 끄게 된다.
 */
export function upgradeVoiceLayers(tier: UpgradeTier): VoiceLayer[] {
  const slam: VoiceLayer[] = [
    { type: "tone", atMs: 0, durationMs: 230, freq: 150, endFreq: 38, wave: "sine", gain: 1, attackMs: 3 },
    { type: "noise", atMs: 0, durationMs: 70, gain: 0.7, bandHz: 900, q: 0.7 },
    { type: "noise", atMs: 10, durationMs: 120, gain: 0.35, bandHz: 240, q: 0.8 },
  ];
  const bell = (atMs: number, freq: number, durationMs: number, gain: number): VoiceLayer[] => [
    { type: "tone", atMs, durationMs, freq, wave: "triangle", gain: 0.6 * gain, attackMs: 2 },
    { type: "tone", atMs, durationMs: Math.round(durationMs * 0.55), freq: freq * 2, wave: "sine", gain: 0.2 * gain, attackMs: 2 },
  ];
  if (tier === "up") return [...slam, ...bell(140, 1_046.5, 180, 0.8), ...bell(250, 1_568, 320, 0.9)];
  return [
    ...slam,
    // 두 번째 충격 — 도장이 한 번 더 눌린다
    { type: "tone", atMs: 120, durationMs: 200, freq: 110, endFreq: 34, wave: "sine", gain: 0.85, attackMs: 3 },
    { type: "noise", atMs: 120, durationMs: 60, gain: 0.45, bandHz: 700, q: 0.7 },
    ...bell(170, 1_046.5, 160, 0.8),
    ...bell(260, 1_318.5, 160, 0.85),
    ...bell(350, 1_568, 180, 0.9),
    ...bell(450, 2_093, 520, 1),
  ];
}

/** 승급음이 끝나는 시각 (ms) */
export function upgradeVoiceEndMs(tier: UpgradeTier): number {
  return Math.max(...upgradeVoiceLayers(tier).map((layer) => layer.atMs + layer.durationMs));
}
