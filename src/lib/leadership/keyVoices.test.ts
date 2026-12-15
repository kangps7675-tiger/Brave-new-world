import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import { keyVoiceLabels, keyVoicesFrom, rankOfLeader, spreadVoices, type KeyVoiceItem } from "./keyVoices";

/**
 * 「핵심 인물」 줄이 지켜야 하는 선.
 *
 * 이 줄은 지구본 첫 화면에 이름과 제목을 그대로 올린다. 그래서 틀리면 바로 보인다.
 * 여기서 막으려는 것은 넷이다.
 *  ① 이미 자리를 떠난 사람(전임자·사퇴자)이 현직처럼 서는 것
 *  ② 미국만 서고 다른 지역이 비는 것, 여성 인물이 빠지는 것
 *  ③ 기자가 쓴 말을 그 사람의 발언으로 바꾸는 것
 *  ④ 한두 건을 두고 급증이라고 적는 것
 */

const NOW = Date.parse("2026-12-15T04:00:00Z");
const HOUR = 3_600_000;

function item(over: Partial<KeyVoiceItem> & { id: string; title: string }): KeyVoiceItem {
  return { source: "Reuters", at: NOW - HOUR, ...over };
}

const ids = (rows: readonly { leaderId: string }[]) => rows.map((row) => row.leaderId);

describe("현직 인물만 세운다", () => {
  it("제목에 있는 현직자는 잡는다", () => {
    const rows = keyVoicesFrom(
      [item({ id: "a", title: "백악관 비서실장 스티븐 밀러, 관세 확대를 예고했다" })],
      { now: NOW },
    );
    expect(ids(rows)).toEqual(["miller"]);
    expect(rows[0]!.kind).toBe("said");
  });

  it("전임자는 이름이 나와도 세우지 않는다", () => {
    // 2026-11-08 경질된 수지 와일스, 2026-06-19 사임한 털시 개버드.
    // 두 사람은 조직도 자료에 전임자로만 남아 있고 현직 목록에 없다.
    const rows = keyVoicesFrom(
      [
        item({ id: "b", title: "수지 와일스 전 백악관 비서실장이 말했다" }),
        item({ id: "c", title: "털시 개버드 전 국가정보국장, 정보 공유 축소를 비판" }),
      ],
      { now: NOW },
    );
    expect(rows).toEqual([]);
  });

  it("자리가 빈 사람은 세우지 않는다", () => {
    const rows = keyVoicesFrom([item({ id: "d", title: "이란 정보부 장관 자리는 아직 공석" })], { now: NOW });
    expect(rows.map((row) => row.nameKo)).not.toContain("에스마일 하티브");
  });
});

describe("성만 같은 사람을 현직 수장으로 올리지 않는다", () => {
  // 2026-12-15 라이브에서 확인한 자리. UAE 외무장관 기사가 대통령(무함마드 빈 자이드)로 올라갔다.
  const title = "셰이크 압둘라 빈 자이드(Sheikh Abdullah bin Zayed)는 이란 외무장관과의 통화에서 드론 공격을 규탄했다";

  it("이름이 온전한 사람만 남긴다", () => {
    const rows = keyVoicesFrom([item({ id: "uae", title })], { now: NOW });
    expect(ids(rows)).toEqual(["abdullah"]);
    expect(rows[0]!.nameKo).toBe("압둘라 빈 자이드");
  });

  it("성만 나온 제목은 그대로 둔다", () => {
    // "빈 자이드 대통령"처럼 이름 없이 성만 나오면 대통령을 잡는 것이 맞다
    const rows = keyVoicesFrom([item({ id: "uae2", title: "빈 자이드 대통령이 말했다" })], { now: NOW });
    expect(ids(rows)).toEqual(["mbz"]);
  });
});

describe("세계 각 지역의 여성 인물", () => {
  // 조직도 자료에 현직으로 올라 있는 사람들이다. 한 지역만 잡히면 이 검사가 깨진다.
  const cases: { title: string; leaderId: string; region: string }[] = [
    { title: "다카이치 사나에 일본 총리, 방위비 증액을 발표했다", leaderId: "takaichi", region: "east-asia" },
    { title: "한성숙 국무총리, 추경 편성을 촉구했다", leaderId: "han", region: "east-asia" },
    { title: "조르자 멜로니 이탈리아 총리, 이민 정책을 두고 경고했다", leaderId: "meloni", region: "europe" },
    { title: "메테 프레데릭센 덴마크 총리, 그린란드 방침을 밝혔다", leaderId: "frederiksen", region: "europe" },
    { title: "마이아 산두 몰도바 대통령, 러시아 개입 우려를 말했다", leaderId: "sandu", region: "europe" },
    { title: "할라 토마스도티르 아이슬란드 대통령, NATO 회의에 참석했다", leaderId: "hallatomasdottir", region: "europe" },
    { title: "나타샤 피르츠 무사르 슬로베니아 대통령, 인권 보고서를 발표했다", leaderId: "pircmusar", region: "europe" },
    { title: "드라우파디 무르무 인도 대통령, 국방 자립을 강조했다", leaderId: "murmu", region: "south-asia" },
    { title: "하리니 아마라수리야 스리랑카 총리, 부채 협상을 밝혔다", leaderId: "amarasuriya", region: "south-asia" },
    { title: "샤오메이친 대만 부총통, 미국과의 대화를 말했다", leaderId: "hsiao", region: "east-asia" },
    { title: "빅토리아 비야루엘 아르헨티나 부통령, 개혁안을 옹호했다", leaderId: "villarruel", region: "americas" },
  ];

  it.each(cases)("$title", ({ title, leaderId, region }) => {
    const rows = keyVoicesFrom([item({ id: title, title })], { now: NOW });
    expect(ids(rows)).toContain(leaderId);
    expect(rows.find((row) => row.leaderId === leaderId)!.region).toBe(region);
  });

  it("한 줄에 여러 지역이 함께 선다", () => {
    const rows = keyVoicesFrom(
      cases.map((row) => item({ id: row.title, title: row.title })),
      { now: NOW },
    );
    const regions = new Set(rows.map((row) => row.region));
    expect(regions.size).toBeGreaterThanOrEqual(4);
    expect(regions.has("east-asia")).toBe(true);
    expect(regions.has("europe")).toBe(true);
    expect(regions.has("south-asia")).toBe(true);
    expect(regions.has("americas")).toBe(true);
  });

  it("한 나라가 줄을 다 차지하지 않는다", () => {
    const rows = keyVoicesFrom(
      [
        item({ id: "us1", title: "스티븐 밀러 비서실장이 말했다" }),
        item({ id: "us2", title: "마코 루비오 국무장관이 말했다", at: NOW - 2 * HOUR }),
        item({ id: "us3", title: "피트 헤그세스 국방장관이 밝혔다", at: NOW - 3 * HOUR }),
        item({ id: "jp1", title: "다카이치 사나에 일본 총리가 말했다", at: NOW - 4 * HOUR }),
      ],
      { now: NOW },
    );
    expect(spreadVoices(rows, 2).map((row) => row.countryId)).toEqual(["us", "jp"]);
  });
});

describe("수장·정보 수장을 먼저 세운다", () => {
  const rankOf = (id: string) => {
    const leader = LEADERS.find((row) => row.id === id)!;
    return rankOfLeader(leader);
  };

  it("국가원수와 정부 수반은 3이다", () => {
    expect(rankOf("trump")).toBe(3);
    expect(rankOf("takaichi")).toBe(3);
    expect(rankOf("han")).toBe(3); // 국무총리 — 대통령제라 tier는 1이지만 정부 수반이다
    expect(rankOf("merz")).toBe(3);
  });

  it("정보기관장과 국가안보보좌관은 3이다", () => {
    expect(rankOf("ratcliffe")).toBe(3); // CIA
    expect(rankOf("clayton")).toBe(3); // DNI
    expect(rankOf("ivashchenko")).toBe(3); // 우크라이나 정보총국
    expect(rankOf("wi")).toBe(3); // 국가안보보좌관
  });

  it("부통령·비서실장·외교·국방 장관은 2다", () => {
    expect(rankOf("miller")).toBe(2);
    expect(rankOf("sikorski")).toBe(2);
    expect(rankOf("hegseth")).toBe(2);
    expect(rankOf("vance")).toBe(2);
  });

  it("국무장관과 국가안보보좌관을 겸하는 사람은 3이다", () => {
    // 루비오는 국무장관이면서 국가안보보좌관이다. 직책 하나만 보고 2로 내리지 않는다.
    expect(rankOf("rubio")).toBe(3);
  });

  it("그 밖의 부처 장관은 1이다", () => {
    expect(rankOf("bessent")).toBe(1);
  });

  it("약어가 낱말 안에서 걸리지 않는다", () => {
    // "special"·"financial" 안의 글자로 아무 장관이나 정보 수장이 되면 안 된다
    expect(rankOfLeader({ tier: 2, role: "economy", titleKo: "재무장관", titleEn: "Special Representative for Financial Affairs" })).toBe(1);
  });

  it("급증한 일반 장관보다 수장을 먼저 고른다", () => {
    const boom = Array.from({ length: 4 }, (_, i) =>
      item({ id: `t${i}`, title: "스콧 베센트 재무장관이 말했다", at: NOW - i * HOUR }),
    );
    const rows = keyVoicesFrom([...boom, item({ id: "p", title: "푸틴 대통령이 말했다" })], { now: NOW });
    const bessent = rows.find((row) => row.leaderId === "bessent")!;
    expect(bessent.surge).toBe(true);
    expect(bessent.rank).toBe(1);
    expect(spreadVoices(rows, 1)[0]!.leaderId).toBe("putin");
  });

  it("정보 수장이 같은 지역의 일반 장관보다 앞선다", () => {
    const rows = keyVoicesFrom(
      [
        item({ id: "a", title: "스콧 베센트 재무장관이 말했다" }),
        item({ id: "b", title: "존 랫클리프 CIA 국장이 말했다", at: NOW - HOUR }),
      ],
      { now: NOW },
    );
    expect(ids(spreadVoices(rows, 1))).toEqual(["ratcliffe"]);
  });
});

describe("발언과 언급을 가른다", () => {
  it("제목이 말했다고 적으면 발언이다", () => {
    const rows = keyVoicesFrom([item({ id: "a", title: "멜로니 총리, 관세 보복을 경고했다" })], { now: NOW });
    expect(rows[0]!.kind).toBe("said");
  });

  it("제목이 이름만 적으면 언급이다", () => {
    const rows = keyVoicesFrom([item({ id: "a", title: "멜로니 총리와의 회동 일정이 잡혔다" })], { now: NOW });
    expect(rows[0]!.kind).toBe("mentioned");
  });

  it("인용문을 만들지 않는다. 제목 그대로만 쓴다", () => {
    const title = "다카이치 사나에 일본 총리, 방위비 증액을 발표했다";
    const rows = keyVoicesFrom([item({ id: "a", title })], { now: NOW });
    expect(rows[0]!.headline).toBe(title);
    expect(rows[0]!.headline).not.toContain("\"");
  });
});

describe("급증은 건수로만 말한다", () => {
  const mention = (id: string, hoursAgo: number, title = "다카이치 사나에 일본 총리가 말했다") =>
    item({ id, title, at: NOW - hoursAgo * HOUR });

  it("24시간에 세 건이고 그 앞보다 많으면 급증이다", () => {
    const rows = keyVoicesFrom(
      [mention("a", 1), mention("b", 5), mention("c", 9), mention("d", 30)],
      { now: NOW },
    );
    const voice = rows.find((row) => row.leaderId === "takaichi")!;
    expect(voice.mentions).toBe(3);
    expect(voice.priorMentions).toBe(1);
    expect(voice.surge).toBe(true);
  });

  it("한두 건은 급증이 아니다", () => {
    const rows = keyVoicesFrom([mention("a", 1), mention("b", 3)], { now: NOW });
    const voice = rows.find((row) => row.leaderId === "takaichi")!;
    expect(voice.mentions).toBe(2);
    expect(voice.surge).toBe(false);
  });

  it("앞 창에서 더 많이 나왔으면 급증이 아니다", () => {
    const rows = keyVoicesFrom(
      [mention("a", 1), mention("b", 2), mention("c", 3), mention("d", 28), mention("e", 29), mention("f", 30)],
      { now: NOW },
    );
    const voice = rows.find((row) => row.leaderId === "takaichi")!;
    expect(voice.surge).toBe(false);
  });
});

describe("좌표와 화면 언어", () => {
  it("속보가 준 좌표만 싣는다", () => {
    const rows = keyVoicesFrom(
      [
        item({ id: "a", title: "젤렌스키 대통령이 말했다", lat: 50.45, lng: 30.52 }),
        item({ id: "b", title: "다카이치 사나에 일본 총리가 말했다" }),
      ],
      { now: NOW },
    );
    expect(rows.find((row) => row.leaderId === "zelenskyy")?.lat).toBe(50.45);
    expect(rows.find((row) => row.leaderId === "takaichi")?.lat).toBeNull();
  });

  it("영어 화면은 영어 제목을 쓴다", () => {
    const rows = keyVoicesFrom(
      [
        item({
          id: "a",
          title: "다카이치 사나에 일본 총리, 방위비 증액을 발표했다",
          titleEn: "Japan PM Sanae Takaichi announces higher defence spending",
          headlineKo: "다카이치 사나에 일본 총리, 방위비 증액을 발표했다",
        }),
      ],
      { now: NOW, lang: "en" },
    );
    expect(rows[0]!.headline).toBe("Japan PM Sanae Takaichi announces higher defence spending");
  });

  it("영어 문구에 한국어가 섞이지 않는다", () => {
    const labels = keyVoiceLabels(true);
    const text = [labels.eyebrow, labels.tag, labels.said, labels.mentioned, labels.surge, labels.saidHint, labels.mentionedHint, labels.flyHint, labels.openPerson, labels.mentions(3)].join(" ");
    expect(text).not.toMatch(/[가-힣]/);
  });
});

describe("빈 목록", () => {
  it("속보가 없으면 빈 배열이다", () => {
    expect(keyVoicesFrom([], { now: NOW })).toEqual([]);
  });

  it("날짜를 읽을 수 없는 속보는 건너뛴다", () => {
    expect(keyVoicesFrom([item({ id: "a", title: "스티븐 밀러 비서실장이 말했다", at: Number.NaN })], { now: NOW })).toEqual([]);
  });
});
