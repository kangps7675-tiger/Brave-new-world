import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import type { LeaderMention, LeadershipFeedItem } from "./types";
import { classifyHeadline, recordsFor } from "./attribution";
import { buildLeaderIndex, leadersInText, matchLeaderText } from "./trends";

const rubio = LEADERS.find((row) => row.id === "rubio")!;
const trump = LEADERS.find((row) => row.id === "trump")!;

function news(id: string, title: string): LeaderMention {
  const item: LeadershipFeedItem = { id, kind: "news", title, url: `https://x/${id}`, source: "AP", at: "2026-12-08T00:00:00Z" };
  return { item, via: "name" };
}

describe("이름 검색 결과에서 주어가 아닌 제목 거르기", () => {
  const trump = LEADERS.find((l) => l.id === "trump")!;
  const putin = LEADERS.find((l) => l.id === "putin")!;
  const merz = LEADERS.find((l) => l.id === "merz")!;

  it("소유격으로 나온 이름은 그 사람이 한 말·일이 아니다", () => {
    // 2026-12-10 운영에서 실제로 잡혔던 오판: 따옴표(‘Department of War’)가 이름 뒤에 있다고 발언으로, 남(Americans)의 call을 동향으로 읽었다
    expect(classifyHeadline("Congress rejects Trump’s ‘Department of War’ rebrand in Pentagon policy bill", trump)).toBeNull();
    expect(classifyHeadline("Most Americans call Trump’s push to reinstate Nvidia CEO inappropriate", trump)).toBeNull();
  });

  it("회담을 앞둔 배경 기사는 그 사람이 한 일이 아니다", () => {
    // 같은 날 운영: 「中, 美 지진학자 비밀재판…트럼프·시진핑 회담 앞」을 트럼프의 동향으로 읽었다
    expect(classifyHeadline("中, 美 지진학자 비밀재판…트럼프·시진핑 회담 앞 '돌발 변수'", trump)).toBeNull();
  });

  it("하지 않는다·계획 없다는 제목은 동향이 아니다", () => {
    // 같은 날 운영: 「푸틴 대통령은 연말에 해외 순방 계획이 없다」를 순방(동향)으로 읽었다
    expect(classifyHeadline("푸틴 대통령은 연말에 해외 순방 계획이 없다.", putin)).toBeNull();
    expect(classifyHeadline("Putin will visit Beijing next month", putin)).toBeNull();
  });

  it("뒤쪽에 있어도 바로 말하는 동사가 붙은 발언은 받는다", () => {
    expect(classifyHeadline("Germany to Sharply Increase Baltic Checks on Russia’s Shadow Fleet in 2027, Merz Says", merz)).toBe("statement");
  });

  it("주어인 제목은 그대로 받는다", () => {
    expect(classifyHeadline("Putin Vows Full Takeover of Ukraine’s Zaporizhzhia Region", putin)).toBe("statement");
    expect(classifyHeadline("Putin meets Xi in Beijing", putin)).toBe("activity");
  });
});

describe("인물 기록 가르기", () => {
  it("그 사람이 말한 제목은 발언이다", () => {
    expect(classifyHeadline("Rubio says Hormuz must stay open", rubio)).toBe("statement");
    expect(classifyHeadline("트럼프 \"이란과 협상 없다\"", trump)).toBe("statement");
    expect(classifyHeadline("Trump: Tariffs are coming", trump)).toBe("statement");
    expect(classifyHeadline("루비오 국무장관, 호르무즈 통항 보장 강조했다", rubio)).toBe("statement");
  });

  it("그 사람이 한 행동은 동향이다", () => {
    expect(classifyHeadline("Rubio visits Riyadh for Gulf talks", rubio)).toBe("activity");
    expect(classifyHeadline("트럼프, 시진핑과 정상회담", trump)).toBe("activity");
    expect(classifyHeadline("Xi meets Trump in Busan", trump)).toBe("activity");
  });

  it("이름이 남의 말이나 목적어로만 나오면 어느 쪽도 아니다", () => {
    expect(classifyHeadline("Iran says Rubio's list is a provocation", rubio)).toBeNull();
    expect(classifyHeadline("Analysts weigh Rubio's next move", rubio)).toBeNull();
    expect(classifyHeadline("루비오 이름이 오른 제재 명단", rubio)).toBeNull();
  });

  it("직책만 나온 기사는 기록이 되지 않는다", () => {
    const rows = recordsFor([{ item: { id: "p", kind: "news", title: "Secretary of State says talks resume", url: "u", source: "AP", at: "2026-12-08T00:00:00Z" }, via: "post" }], rubio);
    expect(rows.statement).toHaveLength(0);
  });

  it("갈래마다 세 건까지만 담는다", () => {
    const rows = recordsFor([1, 2, 3, 4, 5].map((n) => news(`s${n}`, "Rubio says it again")), rubio);
    expect(rows.statement).toHaveLength(3);
  });

  it("미국 대통령 행정명령은 이름 없이도 문서다. 다른 나라 서명자는 부처 발표로 표시한다", () => {
    const order: LeaderMention = { item: { id: "eo", kind: "doc", title: "Executive Order on Port Fees", url: "u", source: "White House", at: "2026-12-08T00:00:00Z", issuerId: "us", docKind: "press-release" }, via: "post" };
    expect(recordsFor([order], trump).document).toHaveLength(1);
    expect(recordsFor([order], trump).document[0]?.byMinistry).toBeUndefined();
    const other = LEADERS.find((row) => row.country === "jp" && row.role === "defense")!;
    const jp: LeaderMention = { item: { id: "jp", kind: "doc", title: "Ministry of Defense fact sheet", url: "u", source: "MOD Japan", at: "2026-12-08T00:00:00Z", issuerId: "jp", docKind: "factsheet" }, via: "post" };
    const out = recordsFor([jp], other).document;
    expect(out).toHaveLength(1);
    expect(out[0]?.byMinistry).toBe(true);
  });
});

describe("한국 정치인과 중국 정부 인사 구별", () => {
  const zhang = LEADERS.find((l) => l.id === "zhangshengmin")!;
  const wang = LEADERS.find((l) => l.id === "wangyi")!;
  const idx = buildLeaderIndex(LEADERS);

  it("한국 정치인 장성민 기사는 중국 장성민 인사로 읽지 않는다", () => {
    expect(classifyHeadline("장성민 전 의원 \"야당은 국회에서 책임져야\"", zhang)).toBeNull();
    expect(leadersInText("장성민 \"민주당 지도부 사퇴해야\"", idx).some((h) => h.leader.id === "zhangshengmin")).toBe(false);
  });

  it("중국 문맥이 있고 한국 정치 문맥이 없으면 중국 인사로 읽는다", () => {
    expect(leadersInText("중국 장성민 중앙군사위 부주석, 국방부 방문", idx).some((h) => h.leader.id === "zhangshengmin")).toBe(true);
    expect(classifyHeadline("장성민 중앙군사위 부주석 \"군 기강 확립해야\" 중국", zhang)).toBe("statement");
  });

  it("영어 표기는 문맥 없이도 그대로 읽는다", () => {
    expect(classifyHeadline("Zhang Shengmin says military discipline must be tightened", zhang)).toBe("statement");
  });

  it("왕이가 「왕이 말했다」의 보통 낱말일 때는 외교부장으로 읽지 않는다", () => {
    expect(matchLeaderText("조선의 왕이 신하들에게 말했다", wang)).toBeNull();
    expect(matchLeaderText("왕이 외교부장, 한중 외교장관회담서 \"관계 개선\"", wang)).toBe("name");
  });
});
