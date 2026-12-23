import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import { chinaSeniorWatchKinds, chinaSeniorWatchLabel, isChinaSeniorWatchActivity } from "./chinaSeniorWatch";
import { classifyHeadline } from "./attribution";

describe("chinaSeniorWatch", () => {
  it("전구·로켓군 시찰을 잡는다", () => {
    expect(chinaSeniorWatchKinds("Xi inspects Eastern Theater Command")).toContain("theater-inspection");
    expect(chinaSeniorWatchKinds("시진핑, 로켓군 기지 시찰")).toContain("theater-inspection");
  });

  it("중앙군사위·정치국 회의를 잡는다", () => {
    expect(chinaSeniorWatchKinds("Politburo Standing Committee holds meeting")).toContain("politburo-meeting");
    expect(chinaSeniorWatchKinds("중앙군사위 긴급 회의 소집")).toContain("cmc-meeting");
  });

  it("숙청·부재·순방을 잡는다", () => {
    expect(chinaSeniorWatchKinds("PLA general purged amid corruption probe")).toContain("purge");
    expect(chinaSeniorWatchKinds("Chinese defense minister absent from public view")).toContain("absence");
    expect(chinaSeniorWatchKinds("Xi foreign tour includes state visit to Russia")).toContain("foreign-tour");
  });

  it("라벨을 언어별로 만든다", () => {
    expect(chinaSeniorWatchLabel("로켓군 시찰", "ko")).toContain("시찰");
    expect(chinaSeniorWatchLabel("inspects the theater command", "en")).toContain("inspection");
    expect(chinaSeniorWatchLabel("ordinary market news", "ko")).toBeNull();
  });

  it("공간 병종은 행동 판정에 쓰지 않는다", () => {
    expect(isChinaSeniorWatchActivity("Aerospace Force budget grows")).toBe(false);
  });

  it("중국 인물 제목은 시찰·숙청을 「한 일」로 분류한다", () => {
    const xi = LEADERS.find((l) => l.id === "xi")!;
    const zhang = LEADERS.find((l) => l.id === "zhangshengmin")!;
    expect(classifyHeadline("Xi Jinping inspects Eastern Theater Command ahead of drills", xi)).toBe("activity");
    expect(classifyHeadline("Zhang Shengmin purged from party and military", zhang)).toBe("activity");
  });

  it("다른 나라 인물에는 이 규칙을 쓰지 않는다", () => {
    const putin = LEADERS.find((l) => l.id === "putin")!;
    expect(classifyHeadline("Putin absent from public view", putin)).toBeNull();
  });
});

describe("중국 최고위급 인물 라인업", () => {
  it("정치국 상무위원 7인과 핵심 군·경제 직책이 모두 있다", () => {
    const cn = LEADERS.filter((l) => l.country === "cn");
    const ids = new Set(cn.map((l) => l.id));
    for (const id of ["xi", "liqiang", "zhaoleji", "wanghuning", "caiqi", "dingxuexiang", "lixi"]) {
      expect(ids.has(id), id).toBe(true);
    }
    for (const id of ["zhangshengmin", "leikai", "xuxisheng", "huzhongming", "wanggang-plaaf", "biyi"]) {
      expect(ids.has(id), id).toBe(true);
    }
    expect(cn.length).toBeGreaterThanOrEqual(30);
  });

  it("중국 인물 별칭에 중문·병음이 들어 있다", () => {
    const xi = LEADERS.find((l) => l.id === "xi")!;
    expect(xi.aliases).toContain("习近平");
    const zhao = LEADERS.find((l) => l.id === "zhaoleji")!;
    expect(zhao.aliases).toContain("Zhao Leji");
    expect(zhao.aliases).toContain("자오러지");
  });
});
