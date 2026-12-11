import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { buildDeepReportMail, koreaDayLabel, pickCategoryDocs, pickCategoryNews } from "./deepReportMail";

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
      "출처",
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

  it("연구기관 인용을 2~4번 절과 출처에 그대로 싣는다", () => {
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
    expect(mail.text).toContain("ISW는 「DPRK enrichment assessment」");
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
    expect(en.html).toContain("Sources");
    expect(en.html).toContain("Fri");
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
});
