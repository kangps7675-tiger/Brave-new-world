import { describe, expect, it } from "vitest";
import { buildKoreaBrief } from "./koreaBrief";
import { buildBriefMail, countBriefItems, koreaDateLabel } from "./koreaBriefMail";
import { resolveBriefRef } from "./briefEmailResolve";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

const NOW = Date.parse("2026-12-08T22:00:00Z"); // 2026-12-09 07:00 KST
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const news = (o: Partial<NewsStreamItem> = {}): NewsStreamItem => ({
  id: "n1",
  title: "Tanker traffic halted near Hormuz",
  link: "https://news.test/n1",
  source: "Reuters",
  pubDate: hAgo(2),
  theater: "middle-east",
  trustTier: 1,
  ...o,
});

const doc = (o: Partial<PolledDoc> = {}): PolledDoc =>
  ({
    id: "d1",
    issuerId: "us",
    kind: "factsheet",
    title: "Fact sheet on Korea and Japan",
    url: "https://www.state.gov/fact-sheet-korea",
    publishedAt: hAgo(24),
    summary: "Summary",
    tags: "",
    feed: "f",
    agency: "State",
    ...o,
  }) as PolledDoc;

const base = {
  publicBase: "https://site.test",
  resolve: resolveBriefRef,
};

describe("매일 아침 브리핑 메일", () => {
  it("실을 내용이 없으면 메일을 만들지 않는다", () => {
    const brief = buildKoreaBrief({ news: [], docs: [], now: NOW });
    expect(buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=x", now: NOW })).toBeNull();
  });

  it("한국시간 아침 날짜와 새 소식 수를 제목에 쓴다", () => {
    expect(koreaDateLabel(NOW)).toBe("12월 9일 (수)");
    const brief = buildKoreaBrief({ news: [news()], docs: [doc()], now: NOW });
    const mail = buildBriefMail({
      ...base,
      brief,
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    expect(mail.subject).toContain("[CrossCheckGlobe] 매일 브리핑");
    expect(mail.subject).toContain("새 소식 1건");
    expect(mail.subject).toContain("12월 9일 (수)");
  });

  it("한 통에 머리띠·미리보기·본문·수신 해지가 다 들어간다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [doc()], now: NOW });
    const unsub = "https://site.test/email/unsubscribe?token=abc";
    const mail = buildBriefMail({ ...base, brief, unsubscribeUrl: unsub, now: NOW })!;

    // 머리띠와 감춘 미리보기 한 줄
    expect(mail.html).toContain("매일 아침 브리핑 · 12월 9일 (수)");
    expect(mail.html).toContain('class="cv-pre"');
    // 브리핑 본문(화면과 같은 「한국 시사점 브리핑」)
    expect(mail.html).toContain("한국 시사점 브리핑");
    expect(mail.html).toContain("https://news.test/n1");
    // 수신 해지 — 본문과 텍스트판 모두
    expect(mail.html).toContain(`href="${unsub}"`);
    expect(mail.text).toContain(unsub);
    expect(mail.text).toContain("수신 해지");
    // 같은 브리핑을 웹에서 보는 주소
    expect(mail.html).toContain("https://site.test/korea");
    // 좁은 화면·다크 모드 규칙
    expect(mail.html).toContain("@media only screen and (max-width:480px)");
    expect(mail.html).toContain("prefers-color-scheme: dark");
  });

  it("따로 모은 1차 자료(싱크탱크 보고서)를 「원문 1차 자료」에 싣는다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [], now: NOW });
    expect(countBriefItems(brief).news).toBe(1);
    const mail = buildBriefMail({
      ...base,
      brief,
      primarySources: [
        {
          url: "https://www.csis.org/analysis/korea-deterrence",
          title: "Korea deterrence in 2026",
          publisher: "CSIS",
          date: "2026-12-08",
          kind: "report",
        },
      ],
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    expect(mail.html).toContain("원문 1차 자료");
    expect(mail.html).toContain("싱크탱크 보고서");
    expect(mail.html).toContain("https://www.csis.org/analysis/korea-deterrence");
    expect(mail.text).toContain("https://www.csis.org/analysis/korea-deterrence");
  });

  it("30시간 전 기사·문서는 오늘 메일에서 빼고, 24시간 안의 것만 센다", () => {
    const brief = buildKoreaBrief({
      news: [
        news({ id: "fresh", title: "Fresh item", link: "https://news.test/fresh", pubDate: hAgo(2) }),
        news({ id: "old", title: "Yesterday item", link: "https://news.test/old", pubDate: hAgo(30) }),
      ],
      docs: [doc({ url: "https://www.state.gov/old-statement", publishedAt: hAgo(30), title: "Old statement on Korea" })],
      now: NOW,
    });
    const mail = buildBriefMail({
      ...base,
      brief,
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    expect(mail.html).toContain("https://news.test/fresh");
    expect(mail.html).not.toContain("https://news.test/old");
    expect(mail.html).not.toContain("https://www.state.gov/old-statement");
    expect(mail.subject).toContain("새 소식 1건");
  });

  it("오늘 새 소식이 없으면 어제 기사로 채우지 않고 메일을 만들지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news({ pubDate: hAgo(30), title: "Yesterday item", link: "https://news.test/old" })],
      docs: [doc({ publishedAt: hAgo(40) })],
      now: NOW,
    });
    expect(brief.sections.some((s) => s.active)).toBe(true);
    expect(buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc", now: NOW })).toBeNull();
  });

  it("오늘 사건에 맞는 지난 관보·법령은 배경으로 싣고, 상관없는 관보는 붙이지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news()], // 호르무즈·중동이 오늘 살아 있는 분야
      docs: [
        doc({
          url: "https://www.federalregister.gov/d/2024-11111",
          publishedAt: "2024-05-01T00:00:00Z",
          title: "Iran petroleum and shipping sanctions",
          agency: "OFAC",
        }),
        doc({ url: "https://www.federalregister.gov/d/2026-99999", publishedAt: hAgo(3), title: "Pacific fisheries observer program", agency: "NOAA" }),
      ],
      now: NOW,
    });
    const mail = buildBriefMail({
      ...base,
      brief,
      primarySources: [
        { url: "https://www.federalregister.gov/d/2024-22222", title: "Iran sanctions general license", publisher: "OFAC", date: "2024-05-01" },
        { url: "https://www.federalregister.gov/d/2024-33333", title: "Fisheries notice", publisher: "NOAA", date: "2024-05-01" },
        { url: "https://www.csis.org/analysis/hormuz", title: "CSIS analysis", date: "2026-12-08" },
      ],
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;

    // 오래됐지만 오늘 호르무즈 사건의 배경인 관보 — 본문과 1차 자료에 실린다
    expect(mail.html).toContain("2024-11111");
    expect(mail.text).toContain("[정부 관보]");
    expect(mail.html).toContain("2024-22222");
    // 상관없는 관보는 본문에도 1차 자료에도 없다
    expect(mail.html).not.toContain("2026-99999");
    expect(mail.html).not.toContain("2024-33333");
    // 오늘 자료는 그대로
    expect(mail.html).toContain("https://www.csis.org/analysis/hormuz");
  });

  it("구독자마다 다른 해지 링크를 넣는다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [], now: NOW });
    const a = buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=a", now: NOW })!;
    const b = buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=b", now: NOW })!;
    expect(a.html).not.toContain("token=b");
    expect(b.html).toContain("token=b");
  });
});

describe("가독성 리디자인 — 머리말·4칸 지표·1줄 카운트·CTA·푸터", () => {
  it("한 통에 고대비 다크 머리말·지표 스트립·카운트·헤드라인·분야 머리·CTA·수신 해지가 다 들어간다", () => {
    const brief = buildKoreaBrief({ news: [news({ summary: "호르무즈 인근 유조선 통항이 중단됐다." })], docs: [doc()], now: NOW });
    const mail = buildBriefMail({
      ...base,
      brief,
      now: NOW,
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      metrics: [
        { label: "원유 WTI", value: "$72.10", change: "+1.2%", direction: "up" },
        { label: "반도체/TSMC", value: "$210.00", change: "+3.6%", direction: "up" },
        { label: "방산", value: "$180.00", change: "-0.8%", direction: "down" },
        { label: "환율", value: "1,341.2원", change: "-0.04%", direction: "down" },
      ],
    })!;
    // 머리말 — 브랜드·날짜·큰 제목·1줄 설명
    expect(mail.html).toContain(">CROSSCHECKGLOBE<");
    expect(mail.html).toContain("cv-headlineTitle");
    expect(mail.html).toContain("오늘의 지정학 브리핑");
    expect(mail.html).toContain("한국 시사점 · 공식 원문까지");
    // 핵심 지표 4칸 가로 스트립 — + 초록 / - 빨강
    expect(mail.html).toContain("cv-metricTable");
    for (const label of ["원유 WTI", "반도체/TSMC", "방산", "환율"]) expect(mail.html).toContain(label);
    expect(mail.html).toContain("cv-metricUp");
    expect(mail.html).toContain("cv-metricDown");
    expect(mail.html).toContain("+1.2%");
    expect(mail.html).toContain("-0.8%");
    expect(mail.html).toContain("#34d399");
    expect(mail.html).toContain("#f87171");
    // 1줄 요약 카운트 — `N건 발령/검증 · M건 속보 · K개 분야` 형식
    expect(mail.html).toMatch(/\d+건 발령\/검증 · \d+건 속보 · \d+개 분야/);
    expect(mail.text).toMatch(/\d+건 발령\/검증 · \d+건 속보 · \d+개 분야/);
    // 대표 헤드라인 1건 + 분야 머리(■ 분야명 N건) + [속보] 빨간 배지
    expect(mail.html).toContain("cv-headBlock");
    expect(mail.html).toContain("오늘의 핵심 · 중동");
    expect(mail.html).toContain("cv-catHead");
    expect(mail.html).toContain("cv-badgeBreak");
    expect(mail.html).toContain("■");
    // 하단 CTA 버튼 + 웹 보기·수신 해지 푸터
    expect(mail.html).toContain("cv-ctaBox");
    expect(mail.html).toContain("CrossCheckGlobe 열기");
    expect(mail.html).toContain("웹에서 보기");
    expect(mail.html).toContain(`href="https://site.test/email/unsubscribe?token=abc"`);
    // 다크 고대비 — 라이트 #ffffff는 남지 않는다
    expect(mail.html).toContain("#0b0f17");
    expect(mail.html).toContain("background:#111827");
    expect(mail.html).toContain("#f8fafc");
    expect(mail.html).not.toContain("#ffffff");
  });

  it("지표가 없으면 스트립을 비워 두고 숫자를 지어내지 않는다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [], now: NOW });
    const mail = buildBriefMail({ ...base, brief, now: NOW, unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc" })!;
    expect(mail.html).not.toContain('class="cv-metricTable"');
    expect(mail.html).toContain("cv-headlineTitle");
  });
});

describe("주요 일정 칸 — 트레이더 노트가 없는 날에도", () => {
  it("오늘·이번 주 주요 일정에 날짜·분류 라벨·굵은 제목·관전 포인트를 단다", () => {
    const wed = Date.parse("2026-12-23T07:30:00+09:00"); // 미 PCE 발표일
    const fresh = news({ pubDate: new Date(wed - 2 * 3_600_000).toISOString() });
    const brief = buildKoreaBrief({ news: [fresh], docs: [], now: wed });
    const mail = buildBriefMail({
      ...base,
      brief,
      now: wed,
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
    })!;
    expect(mail.html).toContain("오늘 주요 일정");
    expect(mail.html).toContain("관전 포인트");
    expect(mail.html).toContain("미 PCE");
    expect(mail.html).toContain("물가");
    expect(mail.text).toContain("관전 포인트");
  });
});
