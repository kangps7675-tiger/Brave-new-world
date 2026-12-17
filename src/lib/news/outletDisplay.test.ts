import { describe, expect, it } from "vitest";
import { outletName } from "./outletDisplay";

describe("보도 매체 이름", () => {
  it("피드 줄임말을 정식 이름으로 바꾼다", () => {
    expect(outletName("NYT", "ko")).toBe("뉴욕타임스");
    expect(outletName("NYT", "en")).toBe("The New York Times");
    expect(outletName("JPost", "ko")).toBe("예루살렘포스트");
    expect(outletName("TASS", "ko")).toBe("타스 통신");
    expect(outletName("TASS", "en")).toBe("TASS");
  });

  it("피드 주제 꼬리를 떼고 매체 이름만 남긴다", () => {
    expect(outletName("Reuters · Iran", "ko")).toBe("로이터");
    expect(outletName("Yonhap · NK Missile", "en")).toBe("Yonhap News Agency");
    expect(outletName("ISW · Iran theater", "en")).toBe("Institute for the Study of War");
  });

  it("모르는 매체와 구글 뉴스 묶음 이름은 지어내지 않고 그대로 둔다", () => {
    expect(outletName("Sudan Tribune", "ko")).toBe("Sudan Tribune");
    expect(outletName("Google News · Ukraine Diplomacy", "ko")).toBe("Google News · Ukraine Diplomacy");
    expect(outletName("", "ko")).toBe("");
  });
});
