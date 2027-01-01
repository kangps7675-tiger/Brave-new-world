import { describe, expect, it } from "vitest";
import {
  classifyStrategicInvestmentFlash,
  isStrategicInvestmentFlash,
} from "@/lib/strategicInvestmentFlash";

describe("국책·전략 인프라 투자 판별 — 데이터센터·소버린 AI", () => {
  it("하이퍼스케일·AI 데이터센터 착공은 데이터센터 갈래다", () => {
    const meta = classifyStrategicInvestmentFlash(
      "Meta breaks ground on $2 billion AI data center in Louisiana",
    );
    expect(meta?.kind).toBe("data_center");
    expect(meta?.scale).toBe(true);

    const oracle = classifyStrategicInvestmentFlash(
      "Oracle begins construction of 1GW AI data center campus in Texas",
    );
    expect(oracle?.kind).toBe("data_center");

    const korean = classifyStrategicInvestmentFlash("정부, AI 데이터센터 10조원 투자 확정");
    expect(korean?.kind).toBe("data_center");
    expect(korean?.scale).toBe(true);
  });

  it("스타게이트·소버린 AI 클라우드도 데이터센터 갈래다", () => {
    expect(isStrategicInvestmentFlash("Stargate breaks ground on $500 billion AI gigafactory in Texas")).toBe(
      true,
    );
    const cloud = classifyStrategicInvestmentFlash(
      "Saudi Arabia launches sovereign AI cloud with $10 billion PIF backing",
    );
    expect(cloud?.kind).toBe("data_center");
    expect(cloud?.kinds).toContain("sovereign_fund");

    expect(isStrategicInvestmentFlash("일본, 소버린 AI 클라우드 3조엔 투자 발표")).toBe(true);
  });

  it("진행형(«to build»)은 금액이 함께 있어야 확정으로 본다", () => {
    const withScale = classifyStrategicInvestmentFlash("Microsoft to build $20 billion data center in Wisconsin");
    expect(withScale?.kind).toBe("data_center");
    expect(withScale?.scale).toBe(true);

    // 금액이 없으면 작은 공사일 수 있다 — 배너로 올리지 않는다
    expect(isStrategicInvestmentFlash("Microsoft to build data center in Wisconsin")).toBe(false);
  });
});

describe("국책·전략 인프라 투자 판별 — 반도체·산업 정책 보조금", () => {
  it("CHIPS Act·EU Chips Act 보조금 지급은 반도체 갈래다", () => {
    const micron = classifyStrategicInvestmentFlash(
      "Commerce awards Micron $6.1 billion under CHIPS Act",
    );
    expect(micron?.kind).toBe("semiconductor");
    expect(micron?.scale).toBe(true);

    const eu = classifyStrategicInvestmentFlash(
      "EU approves €10 billion subsidy for semiconductor fab in Dresden",
    );
    expect(eu?.kind).toBe("semiconductor");

    expect(
      isStrategicInvestmentFlash("US signs CHIPS and Science Act into law with $52 billion for chipmakers"),
    ).toBe(true);
    expect(isStrategicInvestmentFlash("Critical Raw Materials Act enacted with €20 billion fund")).toBe(
      true,
    );
  });

  it("IR(A)·핵심원자재법·반도체 보조금도 잡는다", () => {
    expect(
      isStrategicInvestmentFlash("Inflation Reduction Act battery plant opens with $5 billion grant"),
    ).toBe(true);
    expect(isStrategicInvestmentFlash("미국, 삼성전자 반도체 보조금 6조원 승인")).toBe(true);
    expect(isStrategicInvestmentFlash("EU, 반도체 공장 10조원 보조금 확정")).toBe(true);
    expect(isStrategicInvestmentFlash("Samsung to build $20 billion chip plant in Texas")).toBe(true);
  });

  it("보조금 «신청»·«모집»은 확정이 아니다", () => {
    expect(isStrategicInvestmentFlash("삼성전자, 미국 반도체 보조금 신청")).toBe(false);
    expect(isStrategicInvestmentFlash("CHIPS Act subsidy applications open for chipmakers")).toBe(false);
  });
});

describe("국책·전략 인프라 투자 판별 — 국부펀드·에너지·방산", () => {
  it("국부펀드의 인프라 계약은 국부펀드 갈래로 잡힌다", () => {
    const pif = classifyStrategicInvestmentFlash(
      "Saudi PIF signs $50 billion agreement to build AI data centers",
    );
    expect(pif?.kinds).toContain("sovereign_fund");
    expect(pif?.kind).toBe("data_center");

    const mubadala = classifyStrategicInvestmentFlash("Mubadala commits $10 billion to subsea cable network");
    expect(mubadala?.kind).toBe("sovereign_fund");
    expect(mubadala?.kinds).toContain("energy_grid");

    const gic = classifyStrategicInvestmentFlash("GIC to invest $8 billion in national power grid expansion");
    expect(gic?.kind).toBe("sovereign_fund");
    expect(gic?.scale).toBe(true);

    expect(isStrategicInvestmentFlash("테마섹, 동남아 데이터센터에 50억달러 투자 체결")).toBe(true);
  });

  it("SMR·원전·전력망·해저케이블 계약은 에너지 갈래다", () => {
    const smr = classifyStrategicInvestmentFlash(
      "Korea signs contract to build two SMR reactors in Czech Republic worth 24 trillion won",
    );
    expect(smr?.kind).toBe("energy_grid");
    expect(smr?.scale).toBe(true);

    expect(isStrategicInvestmentFlash("UK approves £20 billion SMR and grid capacity deal")).toBe(true);
    expect(isStrategicInvestmentFlash("두산에너빌리티, 체코 원전 24조원 수주")).toBe(true);
    expect(isStrategicInvestmentFlash("정부, 해저케이블 2조원 발주 확정")).toBe(true);
  });

  it("방산 산업 수주도 대형 계약이면 잡는다", () => {
    const frigate = classifyStrategicInvestmentFlash("Korea signs $5 billion frigate contract with Poland");
    expect(frigate?.kind).toBe("defense_industrial");
    expect(isStrategicInvestmentFlash("한화오션, 잠수함 3조원 수주")).toBe(true);
    expect(isStrategicInvestmentFlash("한화에어로, 폴란드에 방산 계약 5조원 체결")).toBe(true);
  });
});

describe("국책·전략 인프라 투자 판별 — 거르는 것", () => {
  it("루머·검토·전망은 투자 «된» 소식이 아니다", () => {
    expect(isStrategicInvestmentFlash("Samsung may build $10 billion chip plant in Texas")).toBe(false);
    expect(isStrategicInvestmentFlash("EU considering $5 billion CHIPS Act subsidy")).toBe(false);
    expect(isStrategicInvestmentFlash("PIF in talks to invest $50 billion in AI data centers")).toBe(false);
    expect(isStrategicInvestmentFlash("Reportedly Taiwan weighs $10 billion semiconductor subsidy")).toBe(false);
    expect(isStrategicInvestmentFlash("데이터센터 10조원 투자 전망")).toBe(false);
    expect(isStrategicInvestmentFlash("정부, AI 데이터센터 10조원 투자 검토 중")).toBe(false);
    expect(isStrategicInvestmentFlash("국내 반도체 보조금 5조원 예상")).toBe(false);
    expect(isStrategicInvestmentFlash("반도체 공장 착공 예정")).toBe(false);
  });

  it("법안 발의·제안, 철회·중단은 확정이 아니다", () => {
    expect(isStrategicInvestmentFlash("Lawmakers propose $50 billion CHIPS Act 2.0")).toBe(false);
    expect(isStrategicInvestmentFlash("New bill would give $10 billion in data center subsidies")).toBe(false);
    expect(isStrategicInvestmentFlash("Samsung scraps $20 billion chip plant in Texas")).toBe(false);
    expect(isStrategicInvestmentFlash("데이터센터 건설 반대 시위")).toBe(false);
    expect(isStrategicInvestmentFlash("반도체 보조금 지급 중단")).toBe(false);
  });

  it("주가·지수 등락만 말하는 시황 기사는 거른다", () => {
    expect(isStrategicInvestmentFlash("Chip stocks surge on CHIPS Act optimism")).toBe(false);
    expect(isStrategicInvestmentFlash("TSMC shares rise as AI data center demand grows")).toBe(false);
    expect(isStrategicInvestmentFlash("S&P 500 hits record as data center stocks rally")).toBe(false);
    expect(isStrategicInvestmentFlash("반도체주 급등… CHIPS Act 수혜 기대감")).toBe(false);
    expect(isStrategicInvestmentFlash("Dow Jones falls 320 points as Treasury yields climb")).toBe(false);
  });

  it("주가 얘기가 있어도 승인·수주·착공이 제목에 있으면 캐펙스 소식으로 남긴다", () => {
    const match = classifyStrategicInvestmentFlash(
      "Nvidia stock jumps after committing $80 billion to AI data centers",
    );
    expect(match?.kind).toBe("data_center");
  });

  it("투자와 무관한 속보는 걸리지 않는다", () => {
    expect(isStrategicInvestmentFlash("키이우에 미사일 공습으로 5명 사망")).toBe(false);
    expect(isStrategicInvestmentFlash("Semiconductor shortage hits automakers")).toBe(false);
    expect(isStrategicInvestmentFlash("반도체 수출 100억 달러 돌파")).toBe(false);
    expect(isStrategicInvestmentFlash("Data center outage disrupts services across Europe")).toBe(false);
    expect(isStrategicInvestmentFlash("")).toBe(false);
    expect(isStrategicInvestmentFlash(null)).toBe(false);
  });

  it("제목이 비면 본문으로 대신 본다", () => {
    expect(
      isStrategicInvestmentFlash("", "Samsung signs $17 billion contract to build a chip plant in Texas"),
    ).toBe(true);
  });

  it("민간 원전 재가동·가동 재개는 대형 투자가 아니다 (2026-12-29)", () => {
    expect(isStrategicInvestmentFlash("Japan approves restart of nuclear reactor")).toBe(false);
    expect(isStrategicInvestmentFlash("Japan restarts nuclear reactor after safety review")).toBe(false);
    expect(isStrategicInvestmentFlash("프랑스, 원전 재가동 승인")).toBe(false);
    // 정상 회귀 — 새 원전 건설·수주는 그대로 잡는다
    expect(isStrategicInvestmentFlash("두산에너빌리티, 체코 원전 24조원 수주")).toBe(true);
  });

  it("확정 동사가 제목에 있고 금액이 본문에 있어도 규모를 읽는다", () => {
    const match = classifyStrategicInvestmentFlash(
      "Samsung wins CHIPS Act subsidy",
      "The award is worth $6.4 billion for a new Texas fab.",
    );
    expect(match?.kind).toBe("semiconductor");
    expect(match?.scale).toBe(true);
  });
});
