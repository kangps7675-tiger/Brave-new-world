import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CV_SOUND_EVENT, emitOfficialRecordTelegraphSound } from "./SoundEffectsBridge";

type DispatchedSound = {
  eventId: string;
  force?: boolean;
  overlap?: boolean;
  durationMs?: number;
  volumeScale?: number;
  waveVolume?: { minFactor: number; maxFactor: number; periodMs: number };
};

function captureDashboardSounds(run: () => void): DispatchedSound[] {
  const details: DispatchedSound[] = [];
  vi.stubGlobal("window", {
    dispatchEvent: (event: Event) => {
      if (event.type === CV_SOUND_EVENT) {
        details.push((event as CustomEvent<DispatchedSound>).detail);
      }
      return true;
    },
  });
  try {
    run();
  } finally {
    vi.unstubAllGlobals();
  }
  return details;
}

describe("정부 관보 A4 전보음", () => {
  it("A4 원문 창이 뜨는 순간 모스 전보와 종이 바스락을 바로 겹쳐 보낸다", () => {
    const sounds = captureDashboardSounds(() => emitOfficialRecordTelegraphSound());
    const byId = new Map(sounds.map((sound) => [sound.eventId, sound]));

    const telegraph = byId.get("hero-breaking");
    expect(telegraph).toBeDefined();
    expect(telegraph!.force).toBe(true);
    expect(telegraph!.overlap).toBe(true);
    expect(telegraph!.durationMs).toBe(2600);
    expect(telegraph!.volumeScale).toBeCloseTo(0.85);

    const paper = byId.get("parchment-unfold");
    expect(paper).toBeDefined();
    expect(paper!.force).toBe(true);
    expect(paper!.overlap).toBe(true);
    expect(paper!.durationMs).toBeGreaterThan(0);
    expect(paper!.volumeScale).toBeLessThan(telegraph!.volumeScale!);
    expect(paper!.waveVolume).toEqual({ minFactor: 1, maxFactor: 1, periodMs: 2000 });
  });

  it("브라우저 밖에서는 조용히 지나간다", () => {
    expect(() => emitOfficialRecordTelegraphSound()).not.toThrow();
  });

  it("A4 모달은 열림 전환에서 전보음을 부른다", () => {
    const src = readFileSync(new URL("./globe/OfficialRecordA4Modal.tsx", import.meta.url), "utf8");
    expect(src).toContain(
      'import { emitOfficialRecordTelegraphSound } from "@/components/SoundEffectsBridge";',
    );
    expect(src).toContain("if (open && !wasOpenRef.current) emitOfficialRecordTelegraphSound();");
  });
});
