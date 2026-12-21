import { describe, expect, it } from "vitest";
import { linkEntry } from "@/data/koreaLinkMap";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { buildKoreaBrief } from "./koreaBrief";
import { MAIL_BYTES_MAX, MAIL_MAX, linksNeedingImages, mailBytes, renderKoreaBriefEmail } from "./koreaBriefEmail";
import { buildBriefMail } from "./koreaBriefMail";
import { EXPORT_CONTROL_CARD, cardEvidence } from "./koreaCard";
import { renderKoreaCardEmail, type EmailRef } from "./koreaCardEmail";

const NOW = Date.parse("2026-12-07T01:00:00Z");
const NOW_DATE = new Date(NOW).toISOString().slice(0, 10);
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const resolve = (id: string): EmailRef | null => {
  const e = linkEntry(id);
  const s = e?.sources[0];
  return e && s && e.confidence !== "unverified" ? { confidence: e.confidence, sourceName: s.name, url: s.url, retrievedAt: s.retrievedAt } : null;
};
const n = (o: Partial<NewsStreamItem>): NewsStreamItem => ({
  id: "n1", title: "Tanker transit halted", link: "https://news.test/n1", source: "Reuters", pubDate: hAgo(2), theater: "middle-east", trustTier: 1, ...o,
});
const d = (o: Partial<PolledDoc>): PolledDoc =>
  ({ id: "d1", issuerId: "us", kind: "joint-statement", title: "Joint statement on Korea and Japan", url: "https://gov.test/d1", publishedAt: hAgo(24), summary: "", tags: "", feed: "f", agency: "State", ...o }) as PolledDoc;
const opts = { publicBase: "https://site.test/", resolve };

describe("한국 시사점 브리핑 메일", () => {
  it("보여 줄 것이 전혀 없으면 만들지 않는다", () => {
    expect(renderKoreaBriefEmail(buildKoreaBrief({ news: [], docs: [], now: NOW }), opts)).toBeNull();
  });

  it("최신 24시간 안의 기사·문서에만 원문 보기 링크를 달고, 옛 문서는 메일에 싣지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [n({ imageUrl: "https://img.test/a.jpg" }), n({ id: "n2", title: "Second", link: "https://news.test/n2", theater: "china-taiwan" })],
      docs: [d({ fileAvailable: true, fileRendered: true }), d({ id: "d2", url: "https://gov.test/d2", publishedAt: "2025-03-01T00:00:00Z", title: "Old Taiwan statement taiwan" })],
      now: NOW,
    });
    const mail = renderKoreaBriefEmail(brief, opts)!;
    for (const link of ["https://news.test/n1", "https://news.test/n2", "https://gov.test/d1"]) {
      expect(mail.html, link).toContain(`href="${link}"`);
      expect(mail.html, link).toContain("원문 보기 ↗");
      expect(mail.text, link).toContain(link);
    }
    // 옛 문서(2025-03-01)는 오늘 메일이 아니다 — 카드도, 링크도, 「과거 근거」 표시도 남기지 않는다
    expect(mail.html).not.toContain("https://gov.test/d2");
    expect(mail.text).not.toContain("https://gov.test/d2");
    expect(mail.html).not.toContain("과거 근거");
    // 가독성 text-first — 무거운 사진 카드 대신 제목·요약·원문 링크로 읽는다
    expect(mail.html).not.toContain("<img");
  });

  it("새 소식이 없는 전선은 없다고 적고 시사점을 싣지 않는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({})], docs: [], now: NOW }), opts)!;
    expect(mail.text).toContain("최근 24시간 안에 새 소식이 없습니다");
    expect(mail.text).toContain("호르무즈와 한국의 에너지");
    expect(mail.text).not.toContain("북러 밀착과 한국의 안보 비용");
  });

  it("https가 아닌 사진·이스케이프가 필요한 글을 안전하게 다룬다", () => {
    const mail = renderKoreaBriefEmail(
      buildKoreaBrief({ news: [n({ title: "<script>x</script> & more", imageUrl: "http://img.test/a.jpg" })], docs: [], now: NOW }),
      opts,
    )!;
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("http://img.test");
  });

  it("사실에는 출처 링크, 판단에는 확신도가 붙는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({})], docs: [], now: NOW }), opts)!;
    expect(mail.text).toMatch(/\(사실\) .*\[(공식|보도): https?:\/\//);
    expect(mail.text).toMatch(/\(판단 · 확신도 (높음|중간|낮음)\)/);
  });

  it("맨 위에 분야별 한 줄 요약과 책갈피가 먼저 오고, 경제 카드도 같은 메일에 들어간다", () => {
    const ev = cardEvidence(EXPORT_CONTROL_CARD, NOW);
    const body = (num: number) => renderKoreaCardEmail(EXPORT_CONTROL_CARD, resolve, { total: ev.entries.length, verified: ev.verified, secondary: ev.secondary, oldestRetrievedAt: ev.oldestRetrievedAt }, { number: num });
    const brief = buildKoreaBrief({ news: [n({})], docs: [], now: NOW });
    const mail = renderKoreaBriefEmail(brief, {
      ...opts,
      economy: [{ id: EXPORT_CONTROL_CARD.id, title: "수출통제·제재", headline: EXPORT_CONTROL_CARD.exposure[0].text, body }],
    })!;
    expect(mail.text.indexOf("한눈에 보기")).toBeLessThan(mail.text.indexOf("■ 1. 경제"));
    expect(mail.text.indexOf("한눈에 보기")).toBeLessThan(mail.text.indexOf("■ 3. 중동"));
    expect(mail.text).toContain("1. 경제 · 수출통제·제재");
    for (const id of [EXPORT_CONTROL_CARD.id, "middle-east", "diplomacy"]) {
      expect(mail.html).toContain(`href="#sec-${id}"`);
      expect(mail.html).toContain(`id="sec-${id}"`);
    }
    expect(mail.html.indexOf("먼저 결론만")).toBeLessThan(mail.html.indexOf("한국 시점 ·"));
  });

  it("다크 가독성 레이아웃 — 대표 헤드라인·분야 머리·기사 항목과 사실/판단 태그, 지켜볼 신호 라벨로 나간다", () => {
    const brief = buildKoreaBrief({
      news: [
        n({ summary: "호르무즈 부근 유조선 통항이 중단됐다." }),
        n({ id: "n2", title: "Second item in the strait", link: "https://news.test/n2", pubDate: hAgo(1), summary: "두 번째 기사 요약이다." }),
      ],
      docs: [],
      now: NOW,
    });
    const mail = renderKoreaBriefEmail(brief, opts)!;
    // 다크 바탕(#0f172a) 위 고대비 글자(#f8fafc · #cbd5e1)
    expect(mail.html).toContain("background:#0f172a");
    expect(mail.html).toContain("#f8fafc");
    expect(mail.html).toContain("#cbd5e1");
    // 대표 헤드라인 1건 → 분야 머리(■ 분야명 N건) → 기사 항목([속보] 배지 + 요약)
    expect(mail.html).toContain("cv-headBlock");
    expect(mail.html).toContain("오늘의 핵심 · 중동");
    expect(mail.html).toContain("터미널에서 보기 →");
    expect(mail.html).toContain("cv-catHead");
    expect(mail.html).toContain("cv-item");
    expect(mail.html).toContain("cv-badgeBreak");
    expect(mail.html).toContain("cv-tagFact");
    expect(mail.html).toContain("cv-tagJudge");
    expect(mail.html).toContain("판단 · 확신도");
    expect(mail.html).toContain("cv-watchLabel");
    expect(mail.html).toContain("cv-chip");
    expect(mail.html).toContain("먼저 결론만 — 분야별 한 줄");
    expect(mail.html).toContain("근거 출처 · 눌러서 원문 확인");
    expect(mail.html).toContain("원문 보기 ↗");
    // 요약은 항목에 3~4줄 길이로 들어간다
    expect(mail.html).toContain("호르무즈 부근 유조선 통항이 중단됐다.");
    expect(mail.html).toContain("두 번째 기사 요약이다.");
    expect(mail.html).toContain("line-height:1.68");
  });

  it("오늘 사건에 맞는 지난 관보는 싣고(관보 화면으로 올려서), 상관없는 관보는 싣지 않는다", () => {
    // 오늘 대만해협 소식이 있어야 그 분야의 중국 관보가 「배경」으로 실린다
    const cn = n({ id: "cn1", title: "China tightens export checks on chips", link: "https://news.test/cn1", theater: "china-taiwan", pubDate: hAgo(2) });
    const fr = d({
      id: "fr1",
      issuerId: "us",
      url: "https://www.govinfo.gov/content/pkg/FR-2025-09-02/html/2025-16735.txt",
      publishedAt: "2025-09-02T00:00:00Z",
      title: "VEU revocation for Samsung and SK hynix China fabs",
      summary: "SUMMARY: The Bureau of Industry and Security removes validated end-user authorization.",
    });
    const unrelated = d({ id: "fr2", url: "https://www.federalregister.gov/d/2025-99999", publishedAt: hAgo(4), title: "Pacific fisheries observer program", agency: "NOAA" });
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({}), cn], docs: [fr, unrelated], now: NOW }), opts)!;

    // 관보는 이름을 밝혀 싣고, 원문 .txt 대신 사람이 읽는 관보 화면으로 올린다
    expect(mail.html).toContain('href="https://www.federalregister.gov/d/2025-16735"');
    expect(mail.html).toContain("관보 원문 열기 ↗");
    expect(mail.html).toContain("관보 PDF 열기 ↗");
    expect(mail.html).toContain("정부 원문 아카이브(텍스트) ↗");
    expect(mail.text).toContain("[정부 관보]");
    // 오늘 사건과 상관없는 관보는 붙이지 않는다
    expect(mail.html).not.toContain("2025-99999");
    expect(mail.text).not.toContain("2025-99999");
  });

  it("문서 번호가 없는 관보 텍스트 아카이브도 이름을 밝혀 싣는다(오늘 사건에 맞을 때)", () => {
    const cn = n({ id: "cn2", title: "Taiwan Strait patrols continue", link: "https://news.test/cn2", theater: "china-taiwan", pubDate: hAgo(1) });
    const raw = d({
      id: "raw1",
      url: "https://www.govinfo.gov/content/pkg/CRPT-118hrpt1/html/CRPT-118hrpt1.txt",
      title: "Committee report on China trade (plain text)",
      publishedAt: "2025-06-01T00:00:00Z",
    });
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [cn], docs: [raw], now: NOW }), opts)!;
    expect(mail.html).toContain("정부 원문 아카이브(텍스트) ↗");
    expect(mail.html).toContain("CRPT-118hrpt1.txt");
  });
});

describe("가독성 text-first — 사진 대신 요약과 원문 링크", () => {
  it("이미지를 싣지 않고 넘겨받은 요약·링크만으로 읽는다(사진 주소가 있어도 카드 이미지를 그리지 않는다)", () => {
    const brief = buildKoreaBrief({ news: [n({ summary: "호르무즈 통항 중단 보도 요약" })], docs: [d({})], now: NOW });
    const need = linksNeedingImages(brief, opts);
    expect(need).toContain("https://news.test/n1");
    const images = Object.fromEntries(need.map((u, i) => [u, `https://img.test/${i}.jpg`]));
    const mail = renderKoreaBriefEmail(brief, { ...opts, images })!;
    expect(mail.html).not.toContain("<img");
    expect(mail.html).not.toContain("img.test");
    expect(mail.html).toContain("호르무즈 통항 중단 보도 요약");
    expect(mail.html).toContain("https://news.test/n1");
    expect(mail.html).toContain("https://gov.test/d1");
  });
});

describe("길이 상한과 분야 머리", () => {
  const many = Array.from({ length: 12 }, (_, i) => n({ id: `m${i}`, title: `Item ${i}`, link: `https://news.test/m${i}`, imageUrl: `https://img.test/m${i}.jpg`, pubDate: hAgo(1 + i) }));
  it("분야마다 기사는 10건까지 — 근거를 넓히되 한 분야가 메일을 다 차지하지는 않는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: many, docs: [], now: NOW }), opts)!;
    expect(mail.html).toContain("https://news.test/m0");
    expect(mail.html).toContain(`https://news.test/m${MAIL_MAX.news - 1}`);
    expect(mail.html).not.toContain(`https://news.test/m${MAIL_MAX.news}`);
    // 가장 새로운 기사는 대표 헤드라인으로 한 번만 싣는다
    expect((mail.html.match(/https:\/\/news\.test\/m0/g) ?? []).length).toBe(1);
    expect(mail.html).toContain("cv-headBlock");
    expect(mail.html).not.toContain("<img");
  });
  it("분야 본문에 이미 실은 공식 문서는 외교 섹션에서 되풀이하지 않는다", () => {
    const brief = buildKoreaBrief({ news: [n({})], docs: [d({})], now: NOW });
    const mail = renderKoreaBriefEmail(brief, opts)!;
    // 「원문 1차 자료」 색인은 일부러 같은 원문을 한 번 더 모은다 — 본문 안에서만 되풀이를 막는다
    const bodyOnly = mail.html.slice(0, mail.html.indexOf('id="sec-sources"'));
    expect((bodyOnly.match(/https:\/\/gov\.test\/d1/g) ?? []).length).toBeLessThanOrEqual(2);
  });
});

describe("원문 1차 자료", () => {
  it("관보·정부 발표문·연구기관을 갈래로 묶어 한곳에 모으고, 없는 갈래는 그리지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [n({})],
      docs: [
        d({
          id: "fr1",
          issuerId: "us",
          kind: "press-release",
          url: "https://www.federalregister.gov/d/2025-16735",
          publishedAt: hAgo(6),
          title: "Federal Register notice on export controls",
          agency: "BIS",
        }),
        d({ id: "st1", issuerId: "us", url: "https://www.state.gov/statement-korea", publishedAt: hAgo(5), title: "Statement on the ROK", agency: "State" }),
      ],
      now: NOW,
    });
    const mail = renderKoreaBriefEmail(brief, {
      ...opts,
      primarySources: [
        { url: "https://www.csis.org/analysis/hormuz", title: "CSIS analysis", publisher: "CSIS", date: NOW_DATE, section: "중동" },
        { url: "https://www.whitehouse.gov/fact-sheet/export", title: "Fact Sheet: Export controls", publisher: "백악관", date: NOW_DATE },
      ],
    })!;

    expect(mail.html).toContain("원문 1차 자료");
    expect(mail.html).toContain('id="sec-sources"');
    expect(mail.html).toContain('href="#sec-sources"');
    // 관보 갈래는 메일에서 빼고, 발표문·팩트시트·연구기관만 남는다
    expect(mail.text).not.toContain("[정부 관보]");
    expect(mail.text).toContain("[각국 정부 공식 발표문]");
    expect(mail.text).toContain("[팩트시트 · 백서] 1건");
    expect(mail.text).toContain("[싱크탱크 보고서] 1건");
    expect(mail.text).not.toContain("https://www.federalregister.gov/d/2025-16735");
    expect(mail.text).toContain("https://www.csis.org/analysis/hormuz");
    expect(mail.html).toContain('href="https://www.csis.org/analysis/hormuz"');
    expect(mail.html).toContain("cv-srcLink");
    expect(mail.html).toContain("보도 기사는 빼고");
  });

  it("1차 자료가 없으면 원문 칸을 만들지 않는다 — 빈 제목만 남기지 않는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({})], docs: [], now: NOW }), opts)!;
    expect(mail.html).not.toContain("원문 1차 자료");
    expect(mail.html).not.toContain('id="sec-sources"');
    expect(mail.text).not.toContain("[정부 관보]");
  });

  it("보도 기사 주소는 1차 자료 칸에 들어가지 않는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({})], docs: [], now: NOW }), {
      ...opts,
      primarySources: [{ url: "https://www.reuters.com/world/exclusive", title: "Exclusive: ships rerouted", publisher: "Reuters" }],
    })!;
    expect(mail.html).not.toContain("reuters.com");
  });
});

describe("가장 큰 메일도 Gmail 한도 안", () => {
  // 보통 날: 한 분야에 10건, 사진도 있는 기사
  const light = () => {
    const rows: NewsStreamItem[] = [];
    for (let i = 0; i < 10; i += 1) {
      rows.push(
        n({
          id: `world-${i}`,
          title: `Headline ${i} on the ceasefire talks`,
          link: `https://news.test/world/${i}`,
          theater: "middle-east",
          imageUrl: i === 0 ? "https://img.test/world/0.jpg" : undefined,
          pubDate: hAgo(i + 1),
        }),
      );
    }
    return rows;
  };

  const heavy = () => {
    const theaters: NewsStreamItem["theater"][] = ["russia-ukraine", "middle-east", "china-taiwan", "korea"];
    const rows: NewsStreamItem[] = [];
    for (const theater of theaters) {
      for (let i = 0; i < 10; i += 1) {
        rows.push(
          n({
            id: `${theater}-${i}`,
            title: `Long headline ${i} — missile strike on the port city damages grain terminals and a power substation`,
            link: `https://news.test/${theater}/${i}`,
            theater,
            imageUrl: `https://img.test/${theater}/${i}.jpg`,
            summary: "A summary sentence that a mail card does not print but the pool carries. ".repeat(3),
            pubDate: hAgo(i + 1),
          }),
        );
      }
    }
    const docs: PolledDoc[] = [];
    for (let i = 0; i < 10; i += 1) {
      docs.push(
        d({
          id: `gaz-${i}`,
          kind: "treaty",
          url: `https://www.federalregister.gov/d/${i}`,
          title: `Treaty ${i} on Hormuz transit and Iran sanctions relief`,
          publishedAt: i % 2 ? hAgo(2) : new Date(NOW - (i + 2) * 365 * 86_400_000).toISOString(),
          summary: "SUMMARY: the parties agree on transit and inspection procedures. ".repeat(5),
          tags: "hormuz,iran",
        }),
      );
    }
    return buildKoreaBrief({ news: rows, docs, now: NOW });
  };

  it("기사를 10건씩 실어도 Gmail이 자르는 102KB를 넘지 않는다", () => {
    // 실제 발송은 buildBriefMail을 지난다 — 넘치면 뒤에서부터 덜어 내는 단계(MAIL_FIT)가 여기서 돈다
    const mail = buildBriefMail({ brief: heavy(), publicBase: "https://site.test", resolve, unsubscribeUrl: "https://site.test/unsub" })!;
    expect(mailBytes(mail.html)).toBeLessThan(MAIL_BYTES_MAX + 1);
    expect(mailBytes(mail.html)).toBeLessThan(102_400);
    expect(mail.html).toContain("수신 해지"); // 끝의 해지 링크가 잘리지 않는다
  });

  it("보통 날에는 분야마다 기사 10건이 그대로 실린다(카드 4 + 한 줄 링크 6)", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: light(), docs: [], now: NOW }), opts)!;
    expect(mail.html).toContain("https://news.test/world/9");
    expect(mail.html).toContain("https://news.test/world/0");
  });

  it("몇 해 전 조약은 「과거 근거 · N년 전」으로 적고, 최근 문서와 섞이지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [n({ id: "hz", title: "Iran seizes tanker near Hormuz", link: "https://news.test/hz", pubDate: hAgo(2) })],
      docs: [
        d({
          id: "old-treaty",
          issuerId: "ir",
          kind: "treaty",
          url: "https://www.un.org/hormuz-agreement",
          title: "Hormuz transit agreement",
          publishedAt: new Date(NOW - 8 * 365 * 86_400_000).toISOString(),
        }),
      ],
      now: NOW,
    });
    const mail = renderKoreaBriefEmail(brief, opts)!;
    expect(mail.html).toContain("과거 근거");
    expect(mail.html).toContain("8년 전");
    expect(mail.text).toContain("과거 근거");
  });
});
