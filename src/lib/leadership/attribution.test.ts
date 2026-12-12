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

describe("남이 이 사람을 두고 쓴 기사 거르기", () => {
  it("제3자 해설·질문·비평 제목은 그 사람의 발언이 아니다", () => {
    // 2026-12-11 운영에서 실제로 잡혔던 오판들
    expect(
      classifyHeadline("Harry Enten Reveals How Donald Trump Just ‘Made History’ In The Worst Possible Way", trump),
    ).toBeNull();
    expect(classifyHeadline("What did Marco Rubio say about a potential 2028 presidential run?", rubio)).toBeNull();
    expect(
      classifyHeadline("Fact Check: FAKE Video Shows Marco Rubio Saying Family Were Denied Visas -- Parody Account Posted It", rubio),
    ).toBeNull();
    expect(classifyHeadline("Jimmy Kimmel Congratulates Trump on ‘Another Pretend Award’", trump)).toBeNull();
    expect(classifyHeadline("Trump-Backed College Sports Bill Hits a Wall in the House", trump)).toBeNull();
  });

  it("회담의 상대나 회담 전 배경으로 나온 이름은 그 사람 동향이 아니다", () => {
    expect(classifyHeadline("시진핑 또 미국 간다, G20 정상회의 계기 트럼프와 회담", trump)).toBeNull();
    expect(classifyHeadline("[G20정상회의 D-3]\"日다카이치, 미중회담 전 트럼프와 접촉 모색\"", trump)).toBeNull();
  });

  it("그 사람이 주어인 실제 발언은 그대로 받는다", () => {
    expect(classifyHeadline("Trump says he spoke to Xi about killing of Chinese immigrant chef", trump)).toBe("statement");
    expect(classifyHeadline("Rubio rules out Iran uranium enrichment and reaffirms defense commitment", rubio)).toBe("statement");
    expect(
      classifyHeadline("Trump blames Fed for steep stock market sell-off, calls Fed interest rate policy 'insane'", trump),
    ).toBe("statement");
  });
});

describe("동명이인 연예인·선수와 구별", () => {
  const cho = LEADERS.find((l) => l.id === "cho")!;
  const idx = buildLeaderIndex(LEADERS);

  it("연예·스포츠 낱말이 붙은 제목은 어느 인물로도 읽지 않는다", () => {
    expect(matchLeaderText("배우 조현 새 드라마 출연 확정", cho)).toBeNull();
    expect(leadersInText("가수 조현 컴백 앨범 발매", idx).some((h) => h.leader.id === "cho")).toBe(false);
  });

  it("한글 짧은 이름만 있고 직책·기관 단서가 없으면 읽지 않는다", () => {
    expect(matchLeaderText("조현 오늘 기자들과 만나", cho)).toBeNull();
  });

  it("직책이나 외교 문맥이 함께 있으면 읽는다", () => {
    expect(matchLeaderText("조현 외교부 장관, 한미 외교장관회담서 \"공조 강화\"", cho)).toBe("name");
    expect(classifyHeadline("조현 장관 \"한미 공조 강화해야\"", cho)).toBe("statement");
  });

  it("외국 인사의 한글 이름은 직책 없이도 그 사람으로 읽는다", () => {
    const rubio = LEADERS.find((l) => l.id === "rubio")!;
    expect(matchLeaderText("루비오, 브뤼셀에서 동맹국과 회동", rubio)).toBe("name");
    expect(classifyHeadline("루비오, 브뤼셀에서 회동", rubio)).toBe("activity");
  });
});

describe("모든 나라 관리 발언·동향에서 국내 정치 소식 제외", () => {
  const cho = LEADERS.find((l) => l.id === "cho")!;
  const han = LEADERS.find((l) => l.id === "han")!;

  it("지지율·수사·논란 같은 정치 기사는 발언·동향으로 세지 않는다", () => {
    expect(classifyHeadline("조현 장관 논란 확산…야당 \"사퇴하라\"", cho)).toBeNull();
    expect(classifyHeadline("한성숙 국무총리 지지율 하락", han)).toBeNull();
    expect(classifyHeadline("조현 외교부 장관 특검 수사 대상 거론", cho)).toBeNull();
  });

  it("실제 발언·활동은 그대로 읽는다", () => {
    expect(classifyHeadline("조현 외교부 장관 \"북핵 문제 공조\" 밝혀", cho)).toBe("statement");
    expect(classifyHeadline("조현 외교부 장관 미국 방문해 국무장관과 회담", cho)).toBe("activity");
  });
});

describe("다른 나라 인물에도 같은 기준", () => {
  const rubio2 = LEADERS.find((l) => l.id === "rubio")!;
  it("영어 정치 공방 제목은 발언·동향으로 세지 않는다", () => {
    expect(classifyHeadline("Rubio approval rating slips in new poll", rubio2)).toBeNull();
    expect(classifyHeadline("Rubio says US will back allies in Gulf", rubio2)).toBe("statement");
  });
});

describe("대만 줘룽타이와 철자가 비슷한 이름", () => {
  const idx = buildLeaderIndex(LEADERS);
  const ids = (text: string) => leadersInText(text, idx).map((hit) => hit.leader.id);

  // 아래 이름은 철자가 한 글자만 다른 가상의 이름이다. 실제 인물이 아니다.
  it("한 글자 다른 이름은 어느 인물로도 읽지 않는다", () => {
    expect(ids("조정타오 위원장, 지역 행사에서 인사말")).toEqual([]);
    expect(ids("Cho Jung-tao attends a local event")).toEqual([]);
  });

  it("줘룽타이 행정원장 기사는 대만 행정원장만 가리킨다", () => {
    expect(ids("줘룽타이 대만 행정원장 \"개각 논의한 적 없다\"")).toEqual(["chojt"]);
    expect(ids("Taiwan Premier Cho Jung-tai says no cabinet reshuffle talks")).toEqual(["chojt"]);
  });
});
