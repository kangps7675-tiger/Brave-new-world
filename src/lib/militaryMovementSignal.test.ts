import { describe, expect, it } from "vitest";
import {
  classifyMilitaryMovementItem,
  classifyMilitaryMovementSignal,
} from "@/lib/militaryMovementSignal";

const pos = (title: string, summary = "") => classifyMilitaryMovementSignal({ title, summary });

describe("군사동향 시그널 분류기", () => {
  it("함정·항모 이동·통과·기항을 군사동향으로 가른다", () => {
    expect(pos("US carrier strike group deploys to the Western Pacific")).toMatchObject({
      isMilitaryMovement: true,
      kind: "naval",
    });
    expect(pos("Navy destroyer transits Taiwan Strait")).toMatchObject({
      isMilitaryMovement: true,
      kind: "naval",
    });
    expect(pos("미 항모 전단 서태평양 전개")).toMatchObject({ isMilitaryMovement: true });
    expect(pos("러시아 태평양함대 함정 3척 블라디보스토크 출항")).toMatchObject({
      isMilitaryMovement: true,
      kind: "naval",
    });
    expect(pos("이란 해군 함정 호르무즈 해협 통과")).toMatchObject({ isMilitaryMovement: true });
  });

  it("훈련·사격·연합훈련을 군사동향으로 가른다", () => {
    expect(pos("PLA launches live-fire military exercise around Taiwan")).toMatchObject({
      isMilitaryMovement: true,
      kind: "exercise",
    });
    expect(pos("South Korea and US begin joint military exercise")).toMatchObject({
      isMilitaryMovement: true,
      kind: "exercise",
    });
    expect(pos("한미 해군 연합훈련 서해 해상훈련 실시")).toMatchObject({
      isMilitaryMovement: true,
      kind: "exercise",
    });
  });

  it("미사일 발사·시험·요격과 군용기 전개를 가른다", () => {
    expect(pos("North Korea fires ballistic missile toward East Sea")).toMatchObject({
      isMilitaryMovement: true,
      kind: "missile",
    });
    expect(pos("Iran missile test launches from Semnan")).toMatchObject({
      isMilitaryMovement: true,
      kind: "missile",
    });
    expect(pos("USF fighter jets intercept Russian aircraft near Alaska")).toMatchObject({
      isMilitaryMovement: true,
    });
    expect(pos("미국 폭격기 괌 전개")).toMatchObject({ isMilitaryMovement: true });
  });

  it("병력 전개·증파·철수와 경계태세·동원을 가른다", () => {
    expect(pos("US deploys additional troops to the Caribbean")).toMatchObject({
      isMilitaryMovement: true,
      kind: "deployment",
    });
    expect(pos("Russia reinforces forces near the border")).toMatchObject({
      isMilitaryMovement: true,
      kind: "deployment",
    });
    expect(pos("한국군 병력 증파 결정")).toMatchObject({ isMilitaryMovement: true });
    expect(pos("Japan Self-Defense Forces on heightened alert")).toMatchObject({
      isMilitaryMovement: true,
      kind: "readiness",
    });
  });

  it("지휘부 개편·지휘관 교체를 가른다", () => {
    expect(pos("US Indo-Pacific Command gets new commander")).toMatchObject({
      isMilitaryMovement: true,
      kind: "command",
    });
    expect(pos("국방부 합동 지휘부 개편 발표")).toMatchObject({ isMilitaryMovement: true });
  });

  it("군사 낱말이 없거나 움직임 낱말이 없으면 군사동향이 아니다", () => {
    expect(pos("Bank of Korea cuts rates by 50 basis points").isMilitaryMovement).toBe(false);
    expect(pos("Trump rallies supporters ahead of election").isMilitaryMovement).toBe(false);
    expect(pos("Ukraine and Russia hold peace talks in Istanbul").isMilitaryMovement).toBe(false);
    expect(pos("국회 예산안 의결, 관세 인하")).toMatchObject({ isMilitaryMovement: false, kind: null });
    expect(pos("Premier League football match ends in draw").isMilitaryMovement).toBe(false);
    expect(pos("Samsung reports record quarterly earnings").isMilitaryMovement).toBe(false);
    expect(pos("UK inflation falls to 2 percent").isMilitaryMovement).toBe(false);
    expect(pos("").isMilitaryMovement).toBe(false);
  });

  it("군사 주체만 있고 움직임이 없으면(예: 단순 발언) 거른다", () => {
    expect(pos("Pentagon says relations with allies remain strong").isMilitaryMovement).toBe(false);
    expect(pos("국방부, 내년 예산 편성 발표").isMilitaryMovement).toBe(false);
  });

  it("StackItem 모양(제목·요약, 영문 병기)에서도 같은 규칙으로 분류한다", () => {
    expect(
      classifyMilitaryMovementItem({
        title: "미 해군 항모 전단 서태평양 전개",
        titleEn: "US Navy carrier strike group deploys to Western Pacific",
        detail: "해군 발표",
        detailEn: "NAVY statement",
      }),
    ).toMatchObject({ isMilitaryMovement: true, kind: "naval" });
    expect(
      classifyMilitaryMovementItem({ title: "금리 동결", titleEn: "Rates held", detail: "시장 반응" }),
    ).toMatchObject({ isMilitaryMovement: false, kind: null });
  });

  it("«aircraft·command·기지·부대»는 한정어 없이는 군사 주체가 아니다 (2026-12-29)", () => {
    expect(pos("Airbus aircraft launch new cabin lighting system").isMilitaryMovement).toBe(false);
    expect(pos("Boeing aircraft launch new direct route to Tokyo").isMilitaryMovement).toBe(false);
    expect(pos("New command line tool launch announced").isMilitaryMovement).toBe(false);
    expect(pos("정국 전개 속 기지 개편 논의").isMilitaryMovement).toBe(false);
    expect(pos("지역 부대, 새 행사 전개 논의").isMilitaryMovement).toBe(false);
    // 한정어가 붙은 군사 주체는 그대로 군사동향이다
    expect(pos("military aircraft launch airstrike drill")).toMatchObject({ isMilitaryMovement: true });
    expect(pos("미 공군기지 재배치 발표")).toMatchObject({ isMilitaryMovement: true });
    expect(pos("특수부대 전개")).toMatchObject({ isMilitaryMovement: true });
  });

  it("잡음 면제는 실제 군사 사건 낱말이 있을 때만 — 주체 낱말만으로는 면제하지 않는다 (2026-12-29)", () => {
    // election·markets 잡음뿐이고 실제 군사 사건 동사가 없으면 거른다
    expect(pos("Military budget bill funds drone launch program ahead of election").isMilitaryMovement).toBe(false);
    expect(pos("Defense contractor launches new product as markets slide").isMilitaryMovement).toBe(false);
    // 실제 군사 사건이 함께 있으면 잡음을 뚫고 남는다
    expect(pos("Military exercise begins as election nears")).toMatchObject({ isMilitaryMovement: true });
    expect(pos("NATO force posture review as markets slide")).toMatchObject({ isMilitaryMovement: true });
  });
});
