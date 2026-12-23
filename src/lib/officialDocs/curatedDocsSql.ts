import { CURATED_DOCS, CURATED_DOC_FEED, type CuratedDoc } from "./curatedDocs";

/**
 * 큐레이션 문서를 D1에 넣는 마이그레이션 SQL(`drizzle/0047_seed_key_diplomatic_treaties.sql`)을 만든다.
 * 손으로 INSERT를 고치면 목록과 D1이 어긋나므로, 이 함수 하나가 SQL의 유일한 출처다.
 * `npm run docs:curated:sql`이 이 결과를 파일로 쓰고, `curatedDocs.test.ts`가 파일과 대조한다.
 */

/** SQL 문자열 리터럴. 작은따옴표는 두 번 써서 이스케이프한다. */
export function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** 마이그레이션에 넣는 값 순서 — 열 목록과 같다 */
export function curatedDocValues(doc: CuratedDoc): string[] {
  return [
    doc.id,
    doc.issuerId,
    doc.kind,
    doc.weight,
    doc.title,
    doc.url,
    doc.publishedAt,
    doc.summary,
    doc.tags,
    CURATED_DOC_FEED,
    doc.agency,
    doc.titleKo,
    doc.titleEn,
    doc.summary,
    doc.summaryEn,
    doc.pdfUrl,
  ];
}

/** 생성 시각을 값으로 박아 두어, 마이그레이션을 다시 돌려도 같은 파일이 나오게 한다 */
export const CURATED_DOCS_SEEDED_AT = "2026-12-07T00:00:00.000Z";

export function curatedDocsMigrationSql(): string {
  const columns = [
    "id",
    "issuer_id",
    "kind",
    "weight",
    "title",
    "url",
    "published_at",
    "summary",
    "tags",
    "feed",
    "agency",
    "title_ko",
    "title_en",
    "summary_ko",
    "summary_en",
    "pdf_url",
    "ingested_at",
  ];
  const rows = CURATED_DOCS.map(
    (doc) => `  (${curatedDocValues(doc).map(sqlText).join(", ")}, ${sqlText(CURATED_DOCS_SEEDED_AT)})`,
  );
  return `-- 과거 핵심 외교문서·조약·팩트시트 시드 — 손으로 고른 문서를 official_doc_feed에 넣는다.
--
-- 왜 필요한가: 수집 피드는 최근 글만 물어 오므로, 지금도 서 있는 규범인데 몇십 년 전에 맺어진
-- 조약(유엔해양법협약·몽트뢰 협약·한미상호방위조약…)은 DB에 들어오지 않는다. 화면·메일의
-- 「과거 근거 · N년 전」 슬롯은 이 행들을 최근 소식과 같은 규칙으로 고른다.
--
-- url = 발행 기관의 원문 페이지, pdf_url = 그 기관이 올린 원문 PDF. 둘 다 실제로 열려 200을 받은 주소만
-- 넣었고(확인일은 각 행의 목록에 있다), 추측·조합한 주소는 없다.
-- id = 원문 페이지 주소의 SHA-1 앞 20자 — 수집분(ingestRows.ts)과 같은 규칙이라, 나중에 같은 문서가
-- 피드로 들어와도 이 행과 겹치지 않고 ON CONFLICT로 그대로 둔다.
--
-- 생성물이다. 원본 목록은 src/lib/officialDocs/curatedDocs.ts, 다시 만들려면 npm run docs:curated:sql.

-- 발행 기관이 올린 원문 PDF 주소(0045의 file_source_url은 우리가 R2에 보관한 파일의 출처라 뜻이 다르다).
ALTER TABLE official_doc_feed ADD COLUMN pdf_url TEXT NOT NULL DEFAULT '';

INSERT INTO official_doc_feed (
  ${columns.join(", ")}
) VALUES
${rows.join(",\n")}
ON CONFLICT(id) DO NOTHING;
`;
}
