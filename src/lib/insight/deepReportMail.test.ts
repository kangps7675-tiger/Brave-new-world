import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import {
  buildDeepReportMail,
  buildGroundedDeepReportMail,
  koreaDayLabel,
  pickCategoryDocs,
  pickCategoryNews,
  planDeepReport,
  renderDeepReportMail,
} from "./deepReportMail";
import { memoryDeepDraftStore } from "./deepReportDraftCache";
import { buildDeepNarrative, narrativeHeadings, type DeepNarrative } from "./deepReportNarrative";
import { parseUkraineEventSummary } from "@/lib/ukraineEvents/summary";
import { SUMMARY_FIXTURE } from "@/lib/ukraineEvents/fixture";

/**
 * 심층 보고서 한 통 — 실제로 받아 온 소식·문서만 엮는지, 없으면 없다고 적는지, 분야가 섞이지 않는지 본다.
 */

const NOW = Date.parse("2026-12-10T12:00:00Z"); // 2026-12-10 21:00 KST
const HOURS = 3_600_000;
const DAYS = 24 * HOURS;
const iso = (ms: number) => new Date(ms).toISOString();

const news = (o: Partial<NewsStreamItem> = {}): NewsStreamItem => ({
  id: "n1",
  title: "North Korea uranium enrichment site expands, IAEA says",
  titleKo: "북한 우라늄 농축 시설 확장, IAEA 밝혀",
  link: "https://news.test/n1",
  source: "Reuters",
  pubDate: iso(NOW - 2 * HOURS),
  theater: "korea",
  trustTier: 1,
  ...o,
});

const doc = (o: Partial<PolledDoc> = {}): PolledDoc => ({
  id: "d1",
  issuerId: "us",
  kind: "statement",
  weight: "one-side",
  title: "Statement on the DPRK nuclear program",
  titleKo: "북한 핵 프로그램 관련 성명",
  url: "https://docs.test/d1",
  summary: "The United States remains committed to denuclearization.",
  tags: "topic:geopolitics",
  feed: "f",
  agency: "State Department",
  publishedAt: iso(NOW - 5 * HOURS),
  ...o,
} as PolledDoc);

const base = {
  now: NOW,
  publicBase: "https://cv.test",
  unsubscribeUrl: "https://cv.test/email/unsubscribe?token=deep",
};

describe("심층 보고서 메일", () => {
  it("그 분야에 맞는 소식과 공식 문서만 싣고, 원문 주소를 함께 적는다", () => {
    const mail = buildDeepReportMail({
      ...base,
      category: "nuclear",
      lang: "ko",
      news: [
        news(),
        news({ id: "n2", title: "President meets cabinet", titleKo: "대통령, 국무회의 주재", link: "https://news.test/n2", pubDate: iso(NOW - HOURS) }),
      ],
      docs: [
        doc(),
        doc({
          id: "d2",
          title: "Tariff schedule announced",
          titleKo: "관세 일정 발표",
          summary: "New tariff lines on steel and aluminium.",
          tags: "topic:tariffs",
          url: "https://docs.test/d2",
        }),
      ],
    });
    expect(mail.pick).toMatchObject({ news: 1, docs: 1, widened: false });
    expect(mail.subject).toContain("핵·군비통제");
    expect(mail.subject).toContain("소식 1건");
    expect(mail.html).toContain("https://news.test/n1");
    expect(mail.html).toContain("https://docs.test/d1");
    expect(mail.text).toContain("북한 우라늄 농축 시설 확장, IAEA 밝혀");
    // 다른 분야(국내정치·관세)는 핵 보고서에 실리지 않는다
    expect(mail.html).not.toContain("https://news.test/n2");
    expect(mail.html).not.toContain("Tariff schedule announced");
    expect(mail.html).toContain("https://cv.test/email/unsubscribe?token=deep");
  });

  it("본문이 7단 줄글 차례로 나간다 — 표·카드가 아니라 문단으로 읽힌다", () => {
    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [doc()] });
    for (const heading of [
      "한 문단 요약",
      "1. 무슨 일이 있었나",
      "2. 독립 분석은 무엇이라고 하나",
      "3. 큰 그림에서 기관들이 갈리는 곳",
      "4. 어디까지가 합의이고 어디부터가 쟁점인가",
      "5. 이 보고서를 쓴 쪽의 분석 (인용이 아니라 작성자의 추론)",
      "6. 이 보고서의 한계",
      "주석 (원문 제목·문장 출처)",
    ]) {
      expect(mail.html).toContain(heading);
      expect(mail.text).toContain(heading);
    }
    // 안내 상자는 기준일과 인용 검증 여부를 밝힌다
    expect(mail.html).toContain("기준일은 2026년 12월 10일입니다");
    expect(mail.html).toContain("제목과 요약까지만 봤고");
    // 본문은 줄글이다 — 글머리표로 끊지 않는다
    expect(mail.text.split("\n").some((line) => /^[-*•] /.test(line))).toBe(false);
  });

  it("연구기관 원문 문장은 본문이 아니라 주석에 그대로 싣고 본문은 풀어 쓴다", () => {
    const research = {
      state: "ok" as const,
      quotes: [
        { org: "ISW", title: "DPRK enrichment assessment", url: "https://isw.test/a", at: iso(NOW - 3 * DAYS), quote: "North Korea has not tested a nuclear device this year." },
        { org: "CSIS", title: "The North's fuel cycle", url: "https://csis.test/b", at: iso(NOW - 2 * DAYS), quote: "The enrichment site appears to have expanded since the spring." },
      ],
    };
    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [doc()], research });
    expect(mail.html).toContain("North Korea has not tested a nuclear device this year.");
    expect(mail.html).toContain("https://isw.test/a");
    expect(mail.html).toContain("https://csis.test/b");
    expect(mail.text).toContain("ISW, “DPRK enrichment assessment”");
    expect(mail.text).toContain("원문 문장: “North Korea has not tested a nuclear device this year.”");
    const bodyOnly = mail.text.split("주석 (원문 제목·문장 출처)")[0]!;
    expect(bodyOnly).not.toContain("North Korea has not tested a nuclear device this year.");
    expect(mail.text).toContain("(요약에서 인용, 본문 미확인)");
    expect(mail.text).toContain("연구기관 2곳이 남긴 인용문 2개로 썼습니다");
    // 기관 사이의 결론 차이를 요약만으로 단정하지 않는다
    expect(mail.text).toContain("요약 문장만으로 단정하지 않습니다");
    expect(mail.text).toContain("ISW(12월 7일), CSIS(12월 8일)입니다");
  });

  it("연구기관 글을 못 받으면 그 자리를 비우고 받지 못했다고 적는다", () => {
    const mail = buildDeepReportMail({
      ...base, category: "nuclear", lang: "ko", news: [news()], docs: [],
      research: { state: "unavailable", quotes: [] },
    });
    expect(mail.text).toContain("연구기관 글은 이번에 받아 오지 못해");
    expect(mail.text).toContain("다음 보고서에서 다시 시도합니다");
    expect(mail.text).toContain("비교할 독립 기관 글이 없습니다");
    // 없는 인용을 만들지 않는다
    expect(mail.html).not.toContain("라고 썼습니다");
  });

  it("같은 사안을 다룬 기관이 둘 미만이면 독립 분석이라 부르지 않는다", () => {
    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [doc()], research: { state: "empty", quotes: [] } });
    expect(mail.text).toContain("서로 다른 두 곳 이상 모이지 않았습니다");
    expect(mail.text).toContain("독립 분석 자리가 비어 있습니다");
  });

  it("원문 링크가 없는 항목은 빼 둔다 — 확인할 수 없는 것을 싣지 않는다", () => {
    const mail = buildDeepReportMail({
      ...base,
      category: "nuclear",
      lang: "ko",
      news: [news({ id: "n9", link: "" })],
      docs: [],
    });
    expect(mail.pick.news).toBe(0);
    expect(mail.html).not.toContain("북한 우라늄 농축");
    expect(mail.html).toContain("현재 확인된 신규 항목 없음");
  });

  it("아무것도 없으면 지어내지 않고 「현재 확인된 신규 항목 없음」이라고 적는다", () => {
    const mail = buildDeepReportMail({ ...base, category: "sanctions", lang: "ko", news: [], docs: [] });
    expect(mail.subject).toContain("신규 없음");
    expect(mail.pick).toMatchObject({ news: 0, docs: 0 });
    expect(mail.html).toContain("현재 확인된 신규 항목 없음");
    expect(mail.text).toContain("현재 확인된 신규 항목 없음");
    // 없는 내용을 그럴듯하게 채우지 않는다 — 확인된 소식·문서 링크가 하나도 없다
    expect(mail.html).not.toContain("https://news.test/");
  });

  it("72시간에 소식이 없으면 7일로 넓히고, 넓혔다는 사실을 메일에 적는다", () => {
    const old = news({ id: "n5", pubDate: iso(NOW - 5 * DAYS) });
    const pick = pickCategoryNews("nuclear", [old], NOW, "ko");
    expect(pick.widened).toBe(true);
    expect(pick.items).toHaveLength(1);
    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [old], docs: [] });
    expect(mail.subject).toContain("소식 1건");
    expect(mail.html).toContain("지난 7일");
  });

  it("7일보다 오래된 소식은 빼 둔다", () => {
    const stale = news({ id: "n6", pubDate: iso(NOW - 9 * DAYS) });
    expect(pickCategoryNews("nuclear", [stale], NOW, "ko").items).toHaveLength(0);
  });

  it("분야마다 다른 요일이 적히고, 영어 판도 같은 내용을 영어로 쓴다", () => {
    const ko = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [doc()] });
    expect(ko.html).toContain("금요일(한국시간)");
    const en = buildDeepReportMail({ ...base, category: "nuclear", lang: "en", news: [news()], docs: [doc()] });
    expect(en.subject).toContain("In-depth");
    expect(en.html).toContain("1. What happened");
    expect(en.html).toContain("Notes (original headlines and sentences)");
    expect(en.html).toContain("Fri");
  });

  it("요약은 짧게 자르지 않고 900자까지 넘겨 다각도 분석의 재료로 쓴다", () => {
    const long = "The enrichment site has expanded since the spring and new buildings appeared on satellite images. ".repeat(8).trim();
    expect(long.length).toBeGreaterThan(180);
    const picked = pickCategoryNews("nuclear", [news({ summary: long })], NOW, "ko");
    expect(picked.items[0]!.summary).toBe(long.slice(0, 900));
    const docPicked = pickCategoryDocs("nuclear", [doc({ summary: long })], NOW, "ko");
    expect(docPicked[0]!.summary).toBe(long.slice(0, 900));
  });

  it("공식 문서는 최근 30일을 먼저 보고, 2건이 안 되면 오래된 문서로 채운다", () => {
    const recent = doc({ id: "d1" });
    const older = doc({ id: "d2", title: "Treaty text on nuclear testing", titleKo: "핵실험 조약문", publishedAt: "2019-03-01" });
    const picked = pickCategoryDocs("nuclear", [recent, older], NOW, "ko");
    expect(picked.map((d) => d.id)).toEqual(["d1", "d2"]);
  });

  it("정기 보고서는 지난 7일 창으로 한 번에 보고, '넓혔다' 대신 창을 밝힌다", () => {
    const five = news({ id: "n7", pubDate: iso(NOW - 5 * DAYS) });
    const pick = pickCategoryNews("nuclear", [five], NOW, "ko", 6, 7);
    expect(pick.widened).toBe(false);
    expect(pick.items).toHaveLength(1);

    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [five], docs: [], windowDays: 7 });
    expect(mail.subject).toContain("소식 1건");
    expect(mail.html).toContain("지난 7일");
    expect(mail.html).toContain("확인 창은 최근 7일입니다");
    expect(mail.html).not.toContain("넓혀서");

    // 창 밖(8일 전)은 싣지 않는다
    const stale = news({ id: "n8", pubDate: iso(NOW - 8 * DAYS) });
    expect(pickCategoryNews("nuclear", [stale], NOW, "ko", 6, 7).items).toHaveLength(0);
  });

  it("분야 변경 링크를 주면 맨 아래에 함께 둔다 — 정기 보고서에서 분야를 바꿀 수 있게", () => {
    const prefsUrl = "https://cv.test/email/deep-prefs?token=t";
    const mail = buildDeepReportMail({ ...base, prefsUrl, category: "nuclear", lang: "ko", news: [news()], docs: [] });
    expect(mail.html).toContain(prefsUrl);
    expect(mail.text).toContain("받을 분야 바꾸기");
    // 주지 않으면 그리지 않는다 — 확인 직후 한 통의 모습은 그대로다
    expect(buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [] }).html).not.toContain("deep-prefs");
  });

  it("한국시간 날짜를 제목에 쓴다", () => {
    expect(koreaDayLabel(NOW)).toBe("12월 10일 (목)");
  });

  it("계획과 렌더를 나눠도 같은 통이 나온다 — 모델 글을 같은 항목에 붙이기 위한 구조다", () => {
    const input = { ...base, category: "nuclear" as const, lang: "ko" as const, news: [news()], docs: [doc()] };
    const mail = buildDeepReportMail(input);
    const plan = planDeepReport(input);
    const rendered = renderDeepReportMail(input, plan, buildDeepNarrative({
      lang: "ko",
      categoryLabel: "핵·군비통제",
      now: NOW,
      windowLabel: plan.windowLabel,
      windowDays: plan.windowDays,
      widened: plan.widened,
      news: plan.news,
      docs: plan.docs,
      research: { state: "empty", quotes: [] },
    }));
    expect(rendered.subject).toBe(mail.subject);
    expect(rendered.text).toBe(mail.text);
    expect(rendered.html).toBe(mail.html);
    expect(plan.news.map((n) => n.link)).toEqual(["https://news.test/n1"]);
  });

  it("이미 쓴 7단 줄글을 주면 규칙 문장 대신 그 글로 그린다", () => {
    const written: DeepNarrative = {
      notice: "이 보고서는 보도 1건, 공식 문서 1건으로 썼습니다.",
      summaryHeading: "한 문단 요약",
      summary: "시설 확장 보도와 미국의 성명이 같은 주에 나왔습니다.",
      sections: narrativeHeadings("ko").map((heading, i) => ({
        n: String(i + 1),
        heading,
        paragraphs: [`${i + 1}번 절은 첨부한 근거를 이어 쓴 문단입니다.`],
      })),
      sourcesHeading: "출처",
      sources: [{ n: 1, org: "Reuters", title: "북한 우라늄 농축 시설 확장, IAEA 밝혀", date: "2026-12-10", url: "https://news.test/n1", note: "제목·요약만 확인" }],
      researchOrgs: 0,
      researchQuotes: 0,
    };
    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [doc()], narrative: written });
    expect(mail.html).toContain("시설 확장 보도와 미국의 성명이 같은 주에 나왔습니다");
    expect(mail.html).toContain("5번 절은 첨부한 근거를 이어 쓴 문단입니다");
    expect(mail.html).toContain(written.notice);
    expect(mail.text).toContain("[1] Reuters, “북한 우라늄 농축 시설 확장, IAEA 밝혀”");
  });

  it("모델이 쓴 글은 규칙 조립보다 먼저 쓰이고, 같은 날·분야·언어면 모델을 한 번만 부른다", async () => {
    const input = { ...base, category: "nuclear" as const, lang: "ko" as const, news: [news()], docs: [doc()], windowDays: 7 };
    let calls = 0;
    const writer = async () => {
      calls += 1;
      const sections: Record<string, string[]> = {};
      for (const key of ["what", "analysis", "divide", "consensus", "inference"]) {
        sections[key] = [`${key} 절은 첨부한 보도와 공식 문서의 요약만 보고 쓴 문단입니다. 근거 밖의 수치나 날짜는 넣지 않았습니다[[1]].`];
      }
      return JSON.stringify({ summary: "첨부한 보도 한 건과 공식 문서 한 건을 견주어 이번 주에 무엇이 있었는지 정리한 요약입니다[[1]]. 근거 밖의 내용은 넣지 않았습니다.", sections });
    };
    const store = memoryDeepDraftStore();
    const first = await buildGroundedDeepReportMail(input, { writer, store, draftKey: { dateKey: "2026-12-11", category: "nuclear", lang: "ko" } });
    const second = await buildGroundedDeepReportMail(input, { writer, store, draftKey: { dateKey: "2026-12-11", category: "nuclear", lang: "ko" } });
    expect(first.narrativeFrom).toBe("ai");
    expect(second.narrativeFrom).toBe("cache");
    expect(calls).toBe(1);
    expect(first.mail.html).toContain("이번 주에 무엇이 있었는지 정리한 요약입니다");
    expect(second.mail.html).toBe(first.mail.html);
  });

  it("모델이 없으면 규칙 조립으로 가고, 메일은 그대로 나간다", async () => {
    const input = { ...base, category: "nuclear" as const, lang: "ko" as const, news: [news()], docs: [doc()] };
    const { mail, narrativeFrom } = await buildGroundedDeepReportMail(input, {});
    expect(narrativeFrom).toBe("rules");
    expect(mail.html).toContain("1. 무슨 일이 있었나");
    expect(mail.text).toContain("자동 해설은 넣지 않았습니다");
  });
});

describe("우크라이나 사건 지도 (전장·분쟁 분야)", () => {
  const ukraineEvents = parseUkraineEventSummary(SUMMARY_FIXTURE);

  it("전장·분쟁 분야 메일에는 지도 세 장과 숫자 문단, 출처 표기가 들어간다", () => {
    const mail = buildDeepReportMail({ ...base, category: "battlefield", lang: "ko", news: [news()], docs: [doc()], ukraineEvents });
    expect(mail.html).toContain("https://cv.test/api/ukraine-event-maps/day.png");
    expect(mail.html).toContain("https://cv.test/api/ukraine-event-maps/week.png");
    expect(mail.html).toContain("https://cv.test/api/ukraine-event-maps/all.png");
    expect(mail.html).toContain("사건 48건이 보도됐고");
    expect(mail.html).toContain("Open Database License");
    expect(mail.text).toContain("https://cv.test/api/ukraine-event-maps/week.png");
    // 하루 → 7일 → 누적 순서로 쌓는다
    expect(mail.html.indexOf("day.png")).toBeLessThan(mail.html.indexOf("week.png"));
    expect(mail.html.indexOf("week.png")).toBeLessThan(mail.html.indexOf("all.png"));
  });

  it("다른 분야 메일에는 요약을 줘도 지도를 넣지 않는다", () => {
    const mail = buildDeepReportMail({ ...base, category: "nuclear", lang: "ko", news: [news()], docs: [doc()], ukraineEvents });
    expect(mail.html).not.toContain("ukraine-event-maps");
    expect(mail.text).not.toContain("ukraine-event-maps");
  });

  it("요약을 읽지 못한 날에는 지도 없이 나가고 보고서는 막히지 않는다", () => {
    const mail = buildDeepReportMail({ ...base, category: "battlefield", lang: "ko", news: [news()], docs: [doc()], ukraineEvents: null });
    expect(mail.html).not.toContain("ukraine-event-maps");
    expect(mail.subject).toBeTruthy();
  });

  it("영어 메일은 영어 문단을 쓴다", () => {
    const mail = buildDeepReportMail({ ...base, category: "battlefield", lang: "en", news: [news()], docs: [doc()], ukraineEvents });
    expect(mail.html).toContain("Event maps (VIINA)");
    expect(mail.html).toContain("events were reported in Ukraine");
  });
});

describe("12월 17일 전장·분쟁 메일에서 나온 오역과 발행처 코드", () => {
  const tass = news({
    id: "tass",
    title: "DPR reports 16 shelling attacks by Ukrainian troops, six injured in past day",
    titleKo: "조선민주주의인민공화국(DPR)은 지난 하루 동안 우크라이나군의 16차례 포격 공격을 가해 6명이 사망했다고 보도했다.",
    summary: "A teenage student is among the six injured.",
    bodyKo: "또 10대 학생 등 6명이 부상을 입었다.",
    link: "https://tass.com/emergencies/2236543",
    source: "TASS",
    theater: "russia-ukraine",
  });
  const irna = doc({
    id: "irna",
    issuerId: "ir",
    agency: "",
    title: "Tanker catches fire after striking sea mine near Strait of Hormuz",
    titleKo: "호르무즈 해협 부근에서 기뢰를 공격한 유조선에 화재가 발생했습니다.",
    url: "https://en.irna.ir/news/86351533/Tanker-catches-fire-after-striking-sea-mine-near-Strait-of-Hormuz",
    summary: "Tehran, IRNA - A tanker caught fire after striking a sea mine, the navy said.",
    tags: "topic:conflict",
  });

  it("DPR을 도네츠크인민공화국으로, 매체 줄임말을 정식 이름으로 싣는다", () => {
    const picked = pickCategoryNews("battlefield", [tass], NOW, "ko");
    expect(picked.items[0]?.title).toContain("도네츠크인민공화국(DPR)");
    expect(picked.items[0]?.title).not.toContain("조선민주주의");
    expect(picked.items[0]?.source).toBe("타스 통신");
    expect(pickCategoryNews("battlefield", [tass], NOW, "en").items[0]?.source).toBe("TASS");
  });

  it("공식 문서 발행처를 국가 코드가 아니라 기관 이름으로 적는다", () => {
    const docs = pickCategoryDocs("battlefield", [irna], NOW, "ko");
    expect(docs[0]?.issuer).toBe("이란 국영 IRNA 통신");
    const mail = buildDeepReportMail({ ...base, category: "battlefield", lang: "ko", news: [tass], docs: [irna], windowDays: 7 });
    expect(mail.text).not.toMatch(/\bir가\b|\[\d+\] ir,/);
    expect(mail.text).toContain("이란 국영 IRNA 통신");
    expect(mail.text).not.toContain("조선민주주의인민공화국");
  });
});

