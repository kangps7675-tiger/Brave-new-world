import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isValidIssuerId } from "@/data/officialDocs";
import { KIND_KO, weightOf } from "./classify";
import { CURATED_DOCS, CURATED_DOC_FEED, type CuratedDoc } from "./curatedDocs";
import { curatedDocsMigrationSql } from "./curatedDocsSql";
import { polledDocsForFlash, type PolledDoc } from "./matchPolled";

const sha1 = (value: string) => createHash("sha1").update(value).digest("hex").slice(0, 20);

function asPolled(doc: CuratedDoc): PolledDoc {
  return {
    id: doc.id,
    issuerId: doc.issuerId,
    kind: doc.kind,
    weight: doc.weight,
    title: doc.title,
    url: doc.url,
    publishedAt: doc.publishedAt,
    summary: doc.summary,
    tags: doc.tags,
    feed: CURATED_DOC_FEED,
    agency: doc.agency,
    titleEn: doc.titleEn,
    summaryKo: doc.summary,
    summaryEn: doc.summaryEn,
    pdfUrl: doc.pdfUrl,
  };
}

const MIGRATION = path.join(__dirname, "..", "..", "..", "drizzle", "0047_seed_key_diplomatic_treaties.sql");

describe("과거 외교문서·조약 큐레이션", () => {
  it("문서마다 원문 페이지·서명일·요약이 갖춰져 있다", () => {
    expect(CURATED_DOCS.length).toBeGreaterThanOrEqual(12);
    expect(CURATED_DOCS.filter((d) => d.pdfUrl).length).toBeGreaterThanOrEqual(12);
    for (const doc of CURATED_DOCS) {
      expect(doc.url).toMatch(/^https:\/\//);
      expect(doc.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(doc.summary.length).toBeGreaterThan(40);
    }
  });

  it("PDF 주소는 http(s)이고 원문 페이지와 구분된다", () => {
    for (const doc of CURATED_DOCS) {
      if (!doc.pdfUrl) continue;
      expect(doc.pdfUrl).toMatch(/^https:\/\//);
      expect(doc.pdfUrl).not.toBe(doc.url);
    }
  });

  it("id는 원문 페이지 주소의 SHA-1 앞 20자 — 수집분과 같은 규칙", () => {
    for (const doc of CURATED_DOCS) {
      expect(doc.id).toBe(sha1(doc.url));
      expect(doc.id).toMatch(/^[a-f0-9]{20}$/);
    }
    expect(new Set(CURATED_DOCS.map((d) => d.id)).size).toBe(CURATED_DOCS.length);
    expect(new Set(CURATED_DOCS.map((d) => d.url)).size).toBe(CURATED_DOCS.length);
  });

  it("발행처·갈래·무게·태그가 수집분과 같은 규칙을 따른다", () => {
    for (const doc of CURATED_DOCS) {
      expect(isValidIssuerId(doc.issuerId)).toBe(true);
      expect(Object.keys(KIND_KO)).toContain(doc.kind);
      expect(weightOf(doc.kind)).toBe(doc.weight);
      for (const tag of doc.tags.split(",").filter(Boolean)) {
        expect(tag).toMatch(/^(topic:)?[a-z][a-z-]*$/);
        expect(tag).toBe(tag.trim());
      }
      expect(new Set(doc.tags.split(",").filter(Boolean)).size).toBe(doc.tags.split(",").filter(Boolean).length);
    }
  });

  it("서명일은 실제 날짜이고, 제목·요약은 한국어·영어 두 벌이 있다", () => {
    for (const doc of CURATED_DOCS) {
      expect(doc.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isFinite(Date.parse(doc.publishedAt))).toBe(true);
      expect(doc.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(doc.title).toBe(doc.titleKo);
      expect(doc.titleKo.trim().length).toBeGreaterThan(4);
      expect(doc.titleEn.trim().length).toBeGreaterThan(4);
      expect(doc.summary.trim().length).toBeGreaterThan(40);
      expect(doc.summary.length).toBeLessThanOrEqual(280);
      expect(doc.summaryEn.trim().length).toBeGreaterThan(40);
      // 한국어 요약에 한글이 있어야 한다(영문 요약을 그대로 복사하지 않았는지)
      expect(doc.summary).toMatch(/[가-힣]/);
      expect(doc.agency.trim().length).toBeGreaterThan(1);
    }
  });

  it("D1 마이그레이션(0047)이 이 목록과 글자까지 같다 — 손으로 고치지 않는다", () => {
    const onDisk = fs.readFileSync(MIGRATION, "utf8");
    expect(onDisk).toBe(curatedDocsMigrationSql());
    // 칸 추가 + 행 수가 함께 있어야 한다
    expect(onDisk).toContain("ALTER TABLE official_doc_feed ADD COLUMN pdf_url TEXT NOT NULL DEFAULT '';");
    expect(onDisk.match(/^  \('/gm)?.length).toBe(CURATED_DOCS.length);
    expect(onDisk).toContain("ON CONFLICT(id) DO NOTHING;");
  });

  it("호르무즈 속보에는 해협 통항권 문서가 「과거 근거」로 붙는다", () => {
    const unclos3 = CURATED_DOCS.find((d) => d.titleEn.startsWith("UNCLOS Part III"));
    expect(unclos3).toBeTruthy();
    const at = Date.parse("2026-12-07T00:00:00Z");
    const rows = polledDocsForFlash("Tanker seized near the Strait of Hormuz", at, [asPolled(unclos3!)]);
    expect(rows.map((r) => r.doc.id)).toEqual([unclos3!.id]);
    expect(rows[0].reasons.places).toContain("hormuz");
  });

  it("홍해 항로 속보에는 수에즈 운하 협약이 붙는다", () => {
    const suez = CURATED_DOCS.find((d) => d.publishedAt === "1888-10-29");
    const at = Date.parse("2026-12-07T00:00:00Z");
    const rows = polledDocsForFlash("Shipping firms pause Suez Canal routes after Red Sea attacks", at, [asPolled(suez!)]);
    expect(rows.map((r) => r.doc.id)).toEqual([suez!.id]);
    // 운하를 입에 올리지 않은 홍해 소식에는 붙이지 않는다 — 지명 태그와 사안 유형만으로는 잇지 않는다
    expect(polledDocsForFlash("Shipping firms pause routes after Red Sea attacks", at, [asPolled(suez!)])).toEqual([]);
  });

  it("핵군축 속보에는 뉴스타트 조약이 주제+낱말로 붙는다", () => {
    const nst = CURATED_DOCS.find((d) => d.publishedAt === "2010-04-08");
    const at = Date.parse("2026-12-07T00:00:00Z");
    const rows = polledDocsForFlash("Russia suspends the nuclear arms treaty", at, [asPolled(nst!)]);
    expect(rows.map((r) => r.doc.id)).toEqual([nst!.id]);
    expect(rows[0].reasons.topics).toContain("defense-industry");
  });

  it("상관없는 속보에는 옛 조약을 붙이지 않는다", () => {
    const at = Date.parse("2026-12-07T00:00:00Z");
    expect(polledDocsForFlash("City council approves the budget", at, CURATED_DOCS.map(asPolled))).toEqual([]);
  });
});
