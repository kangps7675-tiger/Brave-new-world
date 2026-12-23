import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { OfficialDocMeta } from "@/data/officialDocs";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

const stripFixtures = vi.hoisted(() => {
  const base = {
    docNumber: "2026-1",
    publishedAt: "2026-12-18T00:00:00.000Z",
    tier: 1 as const,
    importanceTier: 1 as const,
    title: "Notice",
    summary: "",
    excerpt: "",
    countries: [],
    matchedKeywords: [],
  };
  const records = [
    {
      ...base,
      id: "ofac:1",
      agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
      source: "U.S. Treasury OFAC",
      sourceId: "ofac" as const,
      sourceUrl: "https://ofac.treasury.gov/recent-actions/20261217",
    },
    {
      ...base,
      id: "iaea:1",
      agency: "International Atomic Energy Agency (IAEA)",
      source: "IAEA",
      sourceId: "iaea" as const,
      sourceUrl: "https://www.iaea.org/newscenter/news/x",
    },
  ];
  return { records };
});

vi.mock("@/hooks/useOfficialRecords", () => ({
  useOfficialRecords: () => stripFixtures.records,
}));

import { PrimaryRecordBadge } from "./PrimaryRecordBadge";
import { OfficialRecordsStrip } from "@/components/globe/OfficialRecordsStrip";
import { OfficialDocCard } from "@/components/globe/OfficialDocCard";
import { EspionageCardDetail } from "@/components/globe/espionage/EspionageModal";
import { DossierCrossVerify } from "@/components/globe/DossierCrossVerify";
import { findEspionageCard } from "@/data/espionageBlocs";
import type { CrossVerifyResult } from "@/lib/dossierCrossVerify";

const noop = () => {};

describe("PrimaryRecordBadge — 터미널 스탬프", () => {
  it("한국어 화면은 영문 스탬프·한국어 문구·기관명·공개 원문을 각진 이중 테두리로 찍는다", () => {
    const html = renderToStaticMarkup(
      createElement(PrimaryRecordBadge, {
        en: false,
        issuer: "U.S. Department of Justice",
        href: "https://www.justice.gov/opa/pr/x",
        tone: "dark",
        authority: "government",
      }),
    );
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(html).toContain("1차 공식 원문 · 검증 출처");
    expect(html).toContain("U.S. Department of Justice");
    expect(html).toContain("공개 원문");
    expect(html).toContain('data-primary-record-badge="true"');
    expect(html).toContain('data-primary-record-authority="government"');
    expect(html).toContain('data-primary-record-link="true"');
    expect(html).toContain('href="https://www.justice.gov/opa/pr/x"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("rounded-none");
    expect(html).toContain("border-double");
    expect(html).not.toMatch(/rounded-(?!none)/);
  });

  it("영어 화면에는 한국어가 새지 않고 PUBLIC RECORD로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(PrimaryRecordBadge, {
        en: true,
        issuer: "IAEA",
        href: "https://www.iaea.org/newscenter/news/x",
        tone: "dark",
      }),
    );
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(html).toContain("PUBLIC RECORD");
    expect(html).toContain("IAEA");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("주소가 없거나 http(s)가 아니면 링크로 만들지 않는다", () => {
    for (const bad of [null, undefined, "", "javascript:alert(1)", "/relative/path"]) {
      const html = renderToStaticMarkup(
        createElement(PrimaryRecordBadge, { en: false, issuer: "IAEA", href: bad }),
      );
      expect(html).not.toContain("<a ");
      expect(html).not.toContain("javascript:");
      expect(html).not.toContain("↗");
      expect(html).toContain("data-primary-record-badge");
    }
  });

  it("compact는 스탬프 문구만 찍고 기관명·공개 원문 줄을 뺀다", () => {
    const html = renderToStaticMarkup(
      createElement(PrimaryRecordBadge, { en: true, issuer: "CISA", compact: true }),
    );
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(html).not.toContain("PUBLIC RECORD");
    expect(html).not.toContain("data-primary-record-issuer");
    expect(html).not.toContain("data-primary-record-public");
  });

  it("인장 그림·가짜 기밀 표시를 쓰지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PrimaryRecordBadge, {
        en: false,
        issuer: "CISA",
        href: "https://www.cisa.gov/x",
      }),
    );
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("<img");
    expect(html).not.toMatch(/CONFIDENTIAL|TOP SECRET|CLASSIFIED|대외비/i);
  });
});

describe("공식 1차 원문 화면에만 스탬프가 붙는다", () => {
  it("첩보전 카드 — DOJ·경찰·검찰 공식 원문에는 붙고 BBC 보도에는 붙지 않는다", () => {
    const navy = findEspionageCard("us-navy-mss")!;
    const navyHtml = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card: navy,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onClose: noop,
      }),
    );
    expect(navyHtml.match(/data-primary-record-badge/g) ?? []).toHaveLength(2);
    expect(navyHtml).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(navyHtml).toContain("1차 공식 원문 · 검증 출처");
    expect(navyHtml).toContain("공개 원문");
    // 배지는 링크 안에 든 span — 링크 안에 링크를 겹치지 않는다
    expect(navyHtml).not.toContain('data-primary-record-link="true"');

    const uk = findEspionageCard("uk-iran-proxy")!;
    const ukHtml = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card: uk,
        en: false,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onClose: noop,
      }),
    );
    // Metropolitan Police·CPS 두 곳만, BBC 기사에는 붙지 않는다
    expect(ukHtml.match(/data-primary-record-badge/g) ?? []).toHaveLength(2);
    expect(ukHtml).toContain("https://www.bbc.co.uk/news/articles/cqz0kvd457r4o");

    const enHtml = renderToStaticMarkup(
      createElement(EspionageCardDetail, {
        card: uk,
        en: true,
        onBack: noop,
        onOpenAgency: noop,
        onOpenCard: noop,
        onClose: noop,
      }),
    );
    expect(enHtml).toContain("PUBLIC RECORD");
    expect(enHtml).not.toContain("1차 공식 원문 · 검증 출처");
  });

  it("공식 문서 카드 — 공식 호스트면 스탬프와 원문 링크를 달고, 매체 주소면 달지 않는다", () => {
    const base: OfficialDocMeta = {
      id: "us-test",
      issuerIds: ["us"],
      kind: "statement",
      weight: "unilateral",
      title: "Test statement",
      publishedAt: "2026-12-19",
      sourceUrl: "https://www.state.gov/test-statement",
      fetchedAt: "2026-12-19",
      sha256: "x",
      language: "en",
      relatedTags: [],
      terms: "확인 전",
    };
    const official = renderToStaticMarkup(
      createElement("ul", null, createElement(OfficialDocCard, { doc: base, en: false })),
    );
    expect(official).toContain("data-primary-record-badge");
    expect(official).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(official).toContain("1차 공식 원문 · 검증 출처");
    expect(official).toContain("미국");
    expect(official).toContain("공개 원문");
    expect(official).toContain('href="https://www.state.gov/test-statement"');

    const media = renderToStaticMarkup(
      createElement("ul", null, createElement(OfficialDocCard, { doc: { ...base, sourceUrl: "https://www.bbc.co.uk/news/x" }, en: false })),
    );
    expect(media).not.toContain("data-primary-record-badge");
  });

  it("속도 1등급 공식 원문 줄 — 카드마다 스탬프를 붙이고 링크 안에 링크를 두지 않는다", () => {
    const html = renderToStaticMarkup(createElement(OfficialRecordsStrip, { en: false }));
    expect(html).toContain("data-official-record-strip-item");
    expect(html.match(/data-primary-record-badge/g) ?? []).toHaveLength(2);
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(html).toContain("1차 공식 원문 · 검증 출처");
    expect(html).toContain("U.S. Treasury OFAC");
    expect(html).toContain("International Atomic Energy Agency (IAEA)");
    expect(html).toContain("공개 원문");
    // 카드 전체가 버튼(모달 열기)이라 배지는 링크가 아니다
    expect(html).not.toContain('data-primary-record-link="true"');

    const en = renderToStaticMarkup(createElement(OfficialRecordsStrip, { en: true }));
    expect(en).toContain("PUBLIC RECORD");
    expect(en).not.toContain("1차 공식 원문 · 검증 출처");
  });

  it("상황실 「1차 원문 근거」는 공용 스탬프 목록을 쓰고 공식 호스트만 판별해 단다", () => {
    const src = read("../globe/CrinkWatchWindow.tsx");
    expect(src).toContain("function CrinkPrimarySourceList");
    expect(src).toContain("classifyPrimaryRecordUrl(s.url)");
    expect(src).toContain("<PrimaryRecordBadge");
    expect(src).toContain("<CrinkPrimarySourceList sources={card.primarySources} en={en} />");
    expect(src).not.toContain("{card.primarySources.map((s) => (");
  });

  it("사건 파일 「연관 근거」 1차 발표와 출처 각주는 공식 호스트 행에만 스탬프를 단다", () => {
    const src = read("../globe/ParchmentDossier.tsx");
    expect(src).toContain("primaryRecord={group.tier === \"primary\"}");
    expect(src).toContain("const primaryMatch = primaryRecord ? classifyPrimaryRecordUrl(doc.href) : null;");
    expect(src).toContain("const sourceMatch = classifyPrimaryRecordUrl(row.href);");
    expect(src).toContain("<PrimaryRecordBadge");
    // 1차 발표 묶음이 아닌 곳(보도·싱크탱크)에는 primaryRecord를 켜지 않는다
    expect(src).not.toContain("primaryRecord={group.tier === \"press\"}");
    expect(src).not.toContain("primaryRecord={group.tier === \"research\"}");
  });

  it("사건 파일 교차검증 축 — 정부·국제기구 원문 링크에만 스탬프를 달고 민간 주소는 빼다", () => {
    const result: CrossVerifyResult = {
      badges: [],
      statement: null,
      strike: null,
      maritime: null,
      crackdown: null,
      market: null,
      context: null,
      dprk: null,
      alliedNuclear: null,
      blocks: [
        {
          id: "statement",
          tone: "steady",
          label: { ko: "발언", en: "statement" },
          headline: { ko: "제목", en: "headline" },
          detail: { ko: "설명", en: "detail" },
          axes: [
            {
              id: "usgs",
              state: "hit",
              detail: { ko: "지진 관측", en: "quake seen" },
              href: "https://earthquake.usgs.gov/earthquakes/eventpage/us1",
              raw: null,
              at: null,
            },
            {
              id: "market",
              state: "hit",
              detail: { ko: "시장 반응", en: "market move" },
              href: "https://example.org/news/story",
              raw: null,
              at: null,
            },
            {
              id: "firms",
              state: "unknown",
              detail: { ko: "미확인", en: "not checked" },
              href: null,
              raw: null,
              at: null,
            },
          ],
        },
      ],
    };
    const html = renderToStaticMarkup(createElement(DossierCrossVerify, { en: false, result }));
    expect(html.match(/data-primary-record-badge/g) ?? []).toHaveLength(1);
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(html).toContain("1차 공식 원문 · 검증 출처");
    expect(html).toContain("data-primary-record-authority=\"government\"");
    expect(html).toContain("공개 원문");
    expect(html).toContain('href="https://earthquake.usgs.gov/earthquakes/eventpage/us1"');
    expect(html.match(/data-primary-record-link="true"/g) ?? []).toHaveLength(1);
  });

  it("A4 원문 모달 머리말 스탬프는 공용 배지로 바꾸고 원문 링크를 건다", () => {
    const src = read("../globe/OfficialRecordA4Modal.tsx");
    expect(src).toContain("<PrimaryRecordBadge");
    expect(src).toContain("href={sourceHref}");
    expect(src).toContain("data-a4-stamp");
    expect(src).not.toContain("PRIMARY OFFICIAL RECORD //");
  });
});

// 타입 검사용 — 픽스처가 OfficialRecord 모양과 맞는지 컴파일 단계에서 잡는다
const _typeCheck: OfficialRecord = stripFixtures.records[0]!;
void _typeCheck;
