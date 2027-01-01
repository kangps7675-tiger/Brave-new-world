import { describe, expect, it } from "vitest";
import { detectAisGoingDark, type AisSnapshotVessel } from "@/lib/aisGoingDark";
import { isDailyDigest } from "@/lib/news/newsDesk";
import { fixKoreanTranslation, isKnownMistranslation, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

const v = (id: number, type = 60): AisSnapshotVessel => ({ mmsi: String(id), lat: 55.68 + (id % 10) * 0.004, lng: 12.6 + Math.floor((id % 100) / 10) * 0.004, shipType: type });

describe("33차 점검", () => {
  it("AIS: 66척 중 1척만 남고 40척 새로 잡히면 표본 교체", () => {
    const prev = Array.from({ length: 66 }, (_, i) => v(i + 1, 70));
    const curr = [v(1, 70), ...Array.from({ length: 40 }, (_, i) => v(500 + i, 70))];
    const r = detectAisGoingDark({ vessels: prev, receiverHealthy: true }, { vessels: curr, receiverHealthy: true }, { dtMinutes: 30 });
    expect(r.darkCount).toBe(65);
    expect(r.status).toBe("normal");
    expect(r.suppressed).toBe("sample_turnover");
  });
  it("번역 다시 하기·저장 번역 고침", () => {
    expect(isKnownMistranslation("Israeli PM denies claims of media censorship, abandoning Syrian Druze", "이스라엘 총리, 언론 검열 주장을 부인하고 시리아 드루즈파를 버리고")).toBe(true);
    expect(isKnownMistranslation("Jassy says Amazon is pretty far along on AI chips", "재시는 아마존이 AI 칩에서 꽤 거리가 멀다고 말했다")).toBe(true);
    expect(isKnownMistranslation("ASML: Why Nothing Else Matters", "ASML: 다른 것이 중요한 이유")).toBe(true);
    expect(prepareEnglishForKoreanMt("Jassy says Amazon is pretty far along")).toContain("well advanced");
    expect(fixKoreanTranslation("I'm Staying Long Through The Chip Ban", "칩 금지 기간 동안 오랫동안 머물고 있습니다")).toBe("칩 금지 기간 동안 매수 포지션을 유지하고 있습니다");
    expect(fixKoreanTranslation('ח"כ יונתן שלו תקף', "Shalu 의원 공격")).toBe("샬레브 의원 공격");
  });
  it("매체 첫 화면 제목은 기사 아님", () => {
    expect(isDailyDigest({ title: "Breaking News, World News and Video from Al Jazeera" })).toBe(true);
    expect(isDailyDigest({ title: "Breaking news: Israel strikes Hezbollah chief in Lebanon" })).toBe(false);
  });
});
