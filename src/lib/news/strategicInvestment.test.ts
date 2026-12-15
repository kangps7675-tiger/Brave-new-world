import { describe, expect, it } from "vitest";
import { isStrategicInvestmentNews } from "@/lib/news/strategicInvestment";

describe("지정학적으로 의미 있는 투자 뉴스", () => {
  it("국부펀드가 전략 분야에 돈을 넣으면 통과한다", () => {
    expect(isStrategicInvestmentNews("Saudi PIF takes stake in Asian data center operator")).toBe(true);
    expect(isStrategicInvestmentNews("카타르투자청, 미국 반도체 공장에 투자 확대 국부펀드")).toBe(true);
    expect(isStrategicInvestmentNews("Mubadala invests in critical minerals mine in Africa")).toBe(true);
  });

  it("일대일로 항만·국영기업 인수는 통과한다", () => {
    expect(isStrategicInvestmentNews("COSCO acquires stake in Hamburg port terminal")).toBe(true);
    expect(isStrategicInvestmentNews("Belt and Road port investment in Sri Lanka expands")).toBe(true);
    expect(isStrategicInvestmentNews("중국 국영기업이 파나마 항만 운영권 지분 인수")).toBe(true);
  });

  it("미중이 얽힌 반도체·광물 투자는 통과한다", () => {
    expect(isStrategicInvestmentNews("US firm invests in Chinese rare earth processing, Washington objects")).toBe(true);
    expect(isStrategicInvestmentNews("미중 갈등 속 미국 반도체 공장 투자 발표, 중국 견제")).toBe(true);
  });

  it("투자 심사와 제한은 분야 단어 없이도 중국이 나오면 통과한다", () => {
    expect(isStrategicInvestmentNews("CFIUS blocks Chinese acquisition of US firm")).toBe(true);
    expect(isStrategicInvestmentNews("미국, 중국 대상 대외투자 규제 확대")).toBe(true);
  });

  it("기업 실적·가상자산·스타트업 투자는 걸러낸다", () => {
    expect(isStrategicInvestmentNews("Startup raises Series B to invest in AI chips")).toBe(false);
    expect(isStrategicInvestmentNews("Bitcoin fund invests in data center miners")).toBe(false);
    expect(isStrategicInvestmentNews("Apple earnings beat estimates as iPhone sales rise")).toBe(false);
  });

  it("미중이 아니어도 어느 나라든 정부·외국 자본이 전략 분야에 들어가면 통과한다", () => {
    expect(isStrategicInvestmentNews("Japan government backs Rapidus chip fab with new subsidy")).toBe(true);
    expect(isStrategicInvestmentNews("India approves semiconductor fab investment under state incentive scheme, ministry says")).toBe(true);
    expect(isStrategicInvestmentNews("정부, 호주 리튬 광산 지분 투자 확대")).toBe(true);
    expect(isStrategicInvestmentNews("Gulf and Chinese foreign investors race for Kenya port and rare earth deals")).toBe(true);
    expect(isStrategicInvestmentNews("EU government funds subsea cable to cut reliance on Russia route")).toBe(true);
  });

  it("국가나 국경이 없는 민간 투자는 어느 나라든 걸러낸다", () => {
    expect(isStrategicInvestmentNews("Brazilian retailer invests in new warehouse near port")).toBe(false);
  });

  it("돈, 분야, 주체 중 하나라도 빠지면 통과하지 못한다", () => {
    // 분야만 있고 돈이 안 움직임
    expect(isStrategicInvestmentNews("Port workers strike at Rotterdam terminal")).toBe(false);
    // 돈과 분야는 있지만 국가 주체도 미중도 아님
    expect(isStrategicInvestmentNews("Local firm invests in new semiconductor fab")).toBe(false);
    // 주체와 돈은 있지만 전략 분야가 아님
    expect(isStrategicInvestmentNews("Saudi PIF invests in football club")).toBe(false);
    expect(isStrategicInvestmentNews("")).toBe(false);
  });
});
