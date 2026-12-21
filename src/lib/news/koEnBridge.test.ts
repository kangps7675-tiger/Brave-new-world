import { describe, expect, it } from "vitest";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";

describe("한국어 단신 한-영 매칭 브릿지", () => {
  it("영어 글은 그대로 둔다", () => {
    const en = "Iran seizes tanker near the Strait of Hormuz";
    expect(bridgeKoToEn(en)).toBe(en);
  });

  it("한국어 핵심 지명·해협·선박·나포 낱말을 영문 토큰으로 보탠다", () => {
    const out = bridgeKoToEn("이란, 호르무즈 해협 인근에서 유조선 나포");
    for (const token of ["iran", "hormuz", "strait", "tanker", "seizure"]) {
      expect(out.split(/\s+/)).toContain(token);
    }
    // 원문은 그대로 남는다
    expect(out.startsWith("이란, 호르무즈 해협 인근에서 유조선 나포")).toBe(true);
  });

  it("기관명과 제재·에너지 낱말을 잇는다", () => {
    const out = bridgeKoToEn("미국 재무부, 이란 석유 네트워크 제재");
    for (const token of ["treasury", "iran", "petroleum", "sanctions"]) {
      expect(out.split(/\s+/)).toContain(token);
    }
  });

  it("같은 글을 두 번 거쳐도 토큰이 늘지 않는다", () => {
    const once = bridgeKoToEn("러시아, 우크라이나 하르키우 미사일 공격");
    expect(bridgeKoToEn(once)).toBe(once);
  });

  it("다른 낱말 안에 들어간 글자는 읽지 않는다", () => {
    expect(bridgeKoToEn("인도네시아와 일본이 자카르타에서 회담했다").split(/\s+/)).not.toContain("india");
    expect(bridgeKoToEn("이란성 쌍둥이 이야기").split(/\s+/)).not.toContain("iran");
    expect(bridgeKoToEn("가자미 구이").split(/\s+/)).not.toContain("gaza");
    expect(bridgeKoToEn("오만한 태도").split(/\s+/)).not.toContain("oman");
    expect(bridgeKoToEn("무기한 연기").split(/\s+/)).not.toContain("weapons");
    expect(bridgeKoToEn("핵심 발언").split(/\s+/)).not.toContain("nuclear");
    expect(bridgeKoToEn("라파엘 작전").split(/\s+/)).not.toContain("rafah");
  });

  it("한국은행은 한국(south korea)으로 읽지 않는다", () => {
    const out = bridgeKoToEn("한국은행 기준금리 동결");
    expect(out.split(/\s+/)).toContain("bank");
    expect(out.split(/\s+/)).toContain("korea");
    expect(out.split(/\s+/)).not.toContain("south");
    expect(out.split(/\s+/)).toContain("policy");
  });
});
