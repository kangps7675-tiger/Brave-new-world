import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  KEYBOARD_GUIDE_DELAY_MS,
  KEYBOARD_GUIDE_ROWS,
  armKeyboardGuide,
  disarmKeyboardGuide,
  isKeyboardGuideOpen,
  keyboardGuideArmedAt,
  remainingGuideDelay,
  resetKeyboardGuideForTest,
  setKeyboardGuideOpen,
  shouldAutoOpenKeyboardGuide,
} from "@/lib/keyboardGuide";

const read = (f: string) => readFileSync(join(__dirname, "..", "..", f), "utf8");

describe("자동으로 열지 말아야 할 때", () => {
  it("이미 본 사람, 손가락 입력, 좁은 화면에는 열지 않는다", () => {
    expect(shouldAutoOpenKeyboardGuide({ seen: false, finePointer: true, width: 1280 })).toBe(true);
    expect(shouldAutoOpenKeyboardGuide({ seen: true, finePointer: true, width: 1280 })).toBe(false);
    expect(shouldAutoOpenKeyboardGuide({ seen: false, finePointer: false, width: 1280 })).toBe(false);
    expect(shouldAutoOpenKeyboardGuide({ seen: false, finePointer: true, width: 639 })).toBe(false);
  });
});

describe("2초 기다림", () => {
  it("누른 시각에서 2초가 지나기까지 남은 시간만 기다린다", () => {
    expect(KEYBOARD_GUIDE_DELAY_MS).toBe(2000);
    expect(remainingGuideDelay(1000, 1000)).toBe(2000);
    expect(remainingGuideDelay(1000, 2500)).toBe(500);
    expect(remainingGuideDelay(1000, 9000)).toBe(0);
  });
});

describe("상태", () => {
  beforeEach(() => resetKeyboardGuideForTest());

  it("누른 시각은 첫 값을 지키고, 비우면 다시 적을 수 있다", () => {
    armKeyboardGuide(100);
    armKeyboardGuide(900);
    expect(keyboardGuideArmedAt()).toBe(100);
    disarmKeyboardGuide();
    expect(keyboardGuideArmedAt()).toBeNull();
    armKeyboardGuide(900);
    expect(keyboardGuideArmedAt()).toBe(900);
  });

  it("열림 상태를 바꾼다", () => {
    expect(isKeyboardGuideOpen()).toBe(false);
    setKeyboardGuideOpen(true);
    expect(isKeyboardGuideOpen()).toBe(true);
  });
});

describe("연결", () => {
  it("랜딩의 지구본 열기가 시각을 적고, 부팅 로더가 창을 상시 마운트한다", () => {
    expect(read("src/components/landing/LandingCurtain.tsx")).toContain("armKeyboardGuide()");
    expect(read("src/components/GlobeBootLoader.tsx")).toContain("<KeyboardGuide />");
  });

  it("안내에 적은 키가 실제로 처리된다", () => {
    const nav = read("src/components/HoverNav.tsx");
    expect(nav).toContain('event.key.toLowerCase() === "k"');
    expect(nav).toContain('event.key === "/"');
    expect(read("src/components/globe/KeyboardGuide.tsx")).toContain('event.key !== "?"');
    const keys = KEYBOARD_GUIDE_ROWS.flatMap((r) => r.keys);
    for (const k of ["K", "/", "Esc", "?"]) expect(keys).toContain(k);
  });

  it("모든 줄에 한국어와 영어가 있다", () => {
    for (const row of KEYBOARD_GUIDE_ROWS) {
      expect(row.ko.trim()).not.toBe("");
      expect(row.en.trim()).not.toBe("");
    }
  });

  it("1·2·3·4 모드 단축키는 시장·예측·전황·인프라로(2027-01-01 4모드 재편) 따로 설명한다", () => {
    const row1 = KEYBOARD_GUIDE_ROWS.find((r) => r.keys.length === 1 && r.keys[0] === "1");
    const row2 = KEYBOARD_GUIDE_ROWS.find((r) => r.keys.length === 1 && r.keys[0] === "2");
    const row3 = KEYBOARD_GUIDE_ROWS.find((r) => r.keys.length === 1 && r.keys[0] === "3");
    const row4 = KEYBOARD_GUIDE_ROWS.find((r) => r.keys.length === 1 && r.keys[0] === "4");
    expect(row1?.ko).toContain("시장");
    expect(row2?.ko).toContain("예측");
    expect(row3?.ko).toContain("전황");
    expect(row4?.ko).toContain("인프라");
  });

  it("손맛 단축키 R(기본 뷰 복귀) · Space(72시간 재생)가 안내에 있고 실제로 배선돼 있다", () => {
    const r = KEYBOARD_GUIDE_ROWS.find((row) => row.keys.length === 1 && row.keys[0] === "R");
    const space = KEYBOARD_GUIDE_ROWS.find((row) => row.keys.length === 1 && row.keys[0] === "Space");
    expect(r?.ko).toContain("기본 뷰");
    expect(r?.en.toLowerCase()).toContain("overview");
    expect(space?.ko).toContain("재생");
    expect(space?.ko).toContain("일시정지");
    const dashboard = read("src/components/GlobeDashboard.tsx");
    expect(dashboard).toContain("globeTactileShortcutFromEvent(");
    expect(dashboard).toContain("requestReplayPlayToggle()");
    expect(dashboard).toContain("resetGlobeView()");
    const scrubber = read("src/components/globe/PreEventTimeScrubber.tsx");
    expect(scrubber).toContain("subscribeReplayPlayToggle(");
  });
});
