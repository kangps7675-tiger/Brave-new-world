/**
 * 「원문」 탭 참고문헌 — 심층 1차 원문 · 공식 문서 · 조약 · 연구보고서의 원문 카탈로그.
 *
 * 하단 서랍 「원문」 탭을 직접 열면(노트 보고서에서 「하단에서 원문 보기」로 연 게 아니라면)
 * 이 카탈로그를 유형별 참고문헌 목록으로 보여 준다.
 *
 * 지키는 것
 *  - 저장소에 이미 있는 검증된 자료만 쓴다(새 API 호출 0 · 번역 0 · 가짜 문헌 0).
 *      annual   연례보고서            `@/data/annualReports` (CFR·ODNI·USCC·SIPRI·USGS 5종)
 *      official 정부·국방 공식 문서    `OFFICIAL_DOCS`(승인된 공식 문서 스냅샷) + CRINK 카드의 정부 발간물 딥리드
 *      intl     국제기구              CRINK 카드 딥리드 가운데 IAEA·Eurojust·NATO
 *      research 싱크탱크·연구          연맹·경계 독트린 소스(CSIS ChinaPower) + CRINK 카드 딥리드의 연구기관
 *      law      법령·조약              NATO 조약 원문 + `NATIONAL_CONSTITUTIONS` 각국 헌법 원문
 *  - 주소가 http(s)가 아니거나 제목이 빈 항목은 버린다. 같은 주소(정규화)는 먼저 들어온 한 갈래에만 둔다.
 *  - 날짜는 각 자료에 적힌 값(발행일·파일 날짜·딥리드 제목에 적힌 날짜)만 쓴다. 없으면 null — 지어내지 않는다.
 *  - 유형 라벨·순서는 고정. 빈 갈래는 목록에서 빠지므로 화면은 실제 데이터가 있는 유형만 그린다.
 *  - 순수 모듈: React·DOM·네트워크를 모른다.
 */

import { ANNUAL_REPORTS } from "@/data/annualReports";
import { OFFICIAL_DOCS } from "@/data/officialDocs";
import { NATIONAL_CONSTITUTIONS } from "@/data/nationalConstitutions";
import { ALLIANCE_DOCTRINE, NATO_TREATY } from "@/data/allianceDoctrine";
import { CRINK_DIPLOMACY_CARDS, CRINK_WATCH_CARDS } from "@/data/crinkWatch";
import { canonicalSourceUrl } from "@/lib/insight/primarySources";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { briefKindLabel } from "@/lib/officialDocs/docBrief";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

export type OriginalReferenceKind = "annual" | "official" | "intl" | "research" | "law";

/** 섹션·필터 칩 순서 — 바꾸면 테스트도 같이 바꾼다 */
export const ORIGINAL_REFERENCE_KIND_ORDER: readonly OriginalReferenceKind[] = [
  "annual",
  "official",
  "intl",
  "research",
  "law",
];

export const ORIGINAL_REFERENCE_KIND_LABEL: Record<OriginalReferenceKind, { ko: string; en: string }> = {
  annual: { ko: "연례보고서", en: "Annual reports" },
  official: { ko: "정부·국방 공식 문서", en: "Government · defense documents" },
  intl: { ko: "국제기구", en: "International organizations" },
  research: { ko: "싱크탱크·연구", en: "Think tanks · research" },
  law: { ko: "법령·조약", en: "Laws · treaties" },
};

export type OriginalReference = {
  /** 안정 키 — 목록 렌더의 key */
  id: string;
  /** 참고문헌 번호([1], [2] …) — 전체 카탈로그 순번. 필터를 걸어도 번호는 그대로 둔다 */
  n: number;
  kind: OriginalReferenceKind;
  titleKo: string;
  titleEn: string;
  publisherKo: string;
  publisherEn: string;
  /** 발행일(YYYY-MM-DD 또는 YYYY-MM). 모르면 null — 화면은 「날짜 미상」으로 적는다 */
  date: string | null;
  tagKo: string;
  tagEn: string;
  url: string;
};

type RawReference = Omit<OriginalReference, "n">;

/** CRINK 카드 딥리드(@/data/crinkWatch `deepReads`)에서 참고문헌으로 쓰는 발행처만 고른다. 매체 기사는 넣지 않는다. */
type DeepReadKind = { kind: OriginalReferenceKind; tagKo: string; tagEn: string };

const DEEP_READ_SOURCES: Readonly<Record<string, DeepReadKind>> = {
  // 정부·국방 공식 문서 — 정부·국방 기관이 직접 낸 공보·권고·보고서
  "FBI IC3": { kind: "official", tagKo: "정부 경보", tagEn: "Government alert" },
  CISA: { kind: "official", tagKo: "정부 권고", tagEn: "Government advisory" },
  "U.S. Department of the Treasury": { kind: "official", tagKo: "정부 발표", tagEn: "Government release" },
  "U.S. Department of State": { kind: "official", tagKo: "정부 보고서", tagEn: "Government report" },
  USCC: { kind: "official", tagKo: "의회 위원회 보고서", tagEn: "Commission report" },
  CRS: { kind: "official", tagKo: "의회조사국 보고서", tagEn: "Congressional Research Service report" },
  // 국제기구
  IAEA: { kind: "intl", tagKo: "IAEA 보고서", tagEn: "IAEA report" },
  Eurojust: { kind: "intl", tagKo: "EU 기구 발표", tagEn: "EU agency release" },
  NATO: { kind: "intl", tagKo: "동맹 통계", tagEn: "Alliance statistics" },
  // 싱크탱크·연구
  CSIS: { kind: "research", tagKo: "연구", tagEn: "Research" },
  "CSIS Beyond Parallel": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "38 North": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Atlantic Council": { kind: "research", tagKo: "연구", tagEn: "Research" },
  RUSI: { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Stimson Center": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Chatham House": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Belfer Center": { kind: "research", tagKo: "연구", tagEn: "Research" },
  CFR: { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Middle East Institute": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "GMF · Hybrid CoE": { kind: "research", tagKo: "연구", tagEn: "Research" },
  ICDS: { kind: "research", tagKo: "연구", tagEn: "Research" },
  "IKAR Think Tank": { kind: "research", tagKo: "연구", tagEn: "Research" },
  ISIS: { kind: "research", tagKo: "연구", tagEn: "Research" },
  JINSA: { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Center for Maritime Strategy": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "OSW Centre for Eastern Studies": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Asia Experts Forum": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Arms Control Association": { kind: "research", tagKo: "연구", tagEn: "Research" },
  "Iran Analytica": { kind: "research", tagKo: "연구", tagEn: "Research" },
  SINTEF: { kind: "research", tagKo: "연구", tagEn: "Research" },
  Bellingcat: { kind: "research", tagKo: "조사보도", tagEn: "Investigation" },
};

const DATE_IN_TEXT = /(20\d{2})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?/;
const TRAILING_DATE_PAREN = /\s*\([^()]*\d{4}-\d{2}(?:-\d{2})?\)\s*$/;

function parseDate(text: string): string | null {
  const m = text.match(DATE_IN_TEXT);
  return m ? m[0] : null;
}

/** 제목 끝에 붙은 「(2026-06-23)」 같은 날짜 괄호를 뗀다 — 날짜는 따로 보여 준다 */
function stripTrailingDateParen(text: string): string {
  return text.replace(TRAILING_DATE_PAREN, "").trim();
}

function trimmedOrNull(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return text ? text : null;
}

function raw(input: Omit<RawReference, "id" | "tagKo" | "tagEn"> & { tagKo: string; tagEn: string; id?: string }): RawReference | null {
  const url = safeHttpUrl(input.url);
  if (!url) return null;
  const titleKo = input.titleKo.trim();
  const titleEn = input.titleEn.trim();
  if (!titleKo && !titleEn) return null;
  return {
    id: input.id ?? input.url,
    kind: input.kind,
    titleKo: titleKo || titleEn,
    titleEn: titleEn || titleKo,
    publisherKo: input.publisherKo.trim(),
    publisherEn: input.publisherEn.trim(),
    date: input.date,
    tagKo: input.tagKo,
    tagEn: input.tagEn,
    url,
  };
}

function buildAnnual(): RawReference[] {
  const out: RawReference[] = [];
  for (const report of ANNUAL_REPORTS) {
    const item = raw({
      id: `annual:${report.id}`,
      kind: "annual",
      titleKo: report.titleKo,
      titleEn: report.titleEn,
      publisherKo: report.org,
      publisherEn: report.org,
      date: trimmedOrNull(report.publishedOn),
      tagKo: report.cadence === "monthly" ? "월례 기획보고서" : "연례보고서",
      tagEn: report.cadence === "monthly" ? "Feature report" : "Annual report",
      url: report.reportUrl || report.pdfUrl,
    });
    if (item) out.push(item);
  }
  return out;
}

function buildOfficialDocs(): RawReference[] {
  const out: RawReference[] = [];
  for (const doc of OFFICIAL_DOCS) {
    const item = raw({
      id: `official-doc:${doc.id}`,
      kind: "official",
      titleKo: doc.title,
      titleEn: doc.title,
      publisherKo: doc.issuerIds.map((id) => issuerNameKo(id)).join(" · "),
      publisherEn: doc.issuerIds.map((id) => issuerNameEn(id)).join(" · "),
      date: trimmedOrNull(doc.publishedAt),
      tagKo: briefKindLabel(doc.kind, false),
      tagEn: briefKindLabel(doc.kind, true),
      url: doc.sourceUrl,
    });
    if (item) out.push(item);
  }
  return out;
}

function buildDeepReads(): RawReference[] {
  const out: RawReference[] = [];
  const seen = new Set<string>();
  for (const card of [...CRINK_WATCH_CARDS, ...CRINK_DIPLOMACY_CARDS]) {
    for (const read of card.deepReads ?? []) {
      const spec = DEEP_READ_SOURCES[read.source];
      if (!spec) continue;
      const url = safeHttpUrl(read.url);
      if (!url) continue;
      const key = canonicalSourceUrl(url);
      if (seen.has(key)) continue;
      seen.add(key);
      const isPdf = /\.pdf(?:$|[?#])/i.test(url);
      const tagKo = spec.kind === "research" ? (isPdf ? "연구보고서" : spec.tagKo) : spec.tagKo;
      const tagEn = spec.kind === "research" ? (isPdf ? "Research report" : spec.tagEn) : spec.tagEn;
      const item = raw({
        id: `deep:${key}`,
        kind: spec.kind,
        titleKo: stripTrailingDateParen(read.labelKo),
        titleEn: stripTrailingDateParen(read.labelEn),
        publisherKo: read.source,
        publisherEn: read.source,
        date: parseDate(read.labelKo) ?? parseDate(read.labelEn),
        tagKo,
        tagEn,
        url,
      });
      if (item) out.push(item);
    }
  }
  return out;
}

function buildDoctrineResearch(): RawReference[] {
  const out: RawReference[] = [];
  for (const source of ALLIANCE_DOCTRINE.sources) {
    // 주소가 확인된 연구기관 원문만 — 벤더 파일 경로만 있는 PDF 8종은 원문 주소가 없어 넣지 않는다
    if (!source.url || source.kind === "treaty") continue;
    const item = raw({
      id: `doctrine:${source.id}`,
      kind: "research",
      titleKo: source.titleEn,
      titleEn: source.titleEn,
      publisherKo: source.publisher,
      publisherEn: source.publisher,
      date: trimmedOrNull(source.date),
      tagKo: "연구",
      tagEn: "Research",
      url: source.url,
    });
    if (item) out.push(item);
  }
  return out;
}

function buildLaw(): RawReference[] {
  const out: RawReference[] = [];
  const treaty = raw({
    id: "law:nato-north-atlantic-treaty-1949",
    kind: "law",
    titleKo: "북대서양조약 (워싱턴조약)",
    titleEn: NATO_TREATY.title,
    publisherKo: "NATO",
    publisherEn: "NATO",
    date: trimmedOrNull(NATO_TREATY.signed),
    tagKo: "조약",
    tagEn: "Treaty",
    url: NATO_TREATY.sourceUrl,
  });
  if (treaty) out.push(treaty);

  for (const constitution of NATIONAL_CONSTITUTIONS) {
    constitution.links.forEach((link, index) => {
      const multi = constitution.links.length > 1;
      const item = raw({
        id: `law:constitution:${constitution.id}:${index}`,
        kind: "law",
        titleKo: multi ? `${constitution.titleKo} — ${link.labelKo}` : constitution.titleKo,
        titleEn: multi ? `${constitution.titleEn} — ${link.labelEn}` : constitution.titleEn,
        publisherKo: constitution.sourceNameKo,
        publisherEn: constitution.sourceNameEn,
        date: null,
        tagKo: "헌법",
        tagEn: "Constitution",
        url: link.url,
      });
      if (item) out.push(item);
    });
  }
  return out;
}

function compareByKindThenDate(a: RawReference, b: RawReference): number {
  const kindOrder =
    ORIGINAL_REFERENCE_KIND_ORDER.indexOf(a.kind) - ORIGINAL_REFERENCE_KIND_ORDER.indexOf(b.kind);
  if (kindOrder !== 0) return kindOrder;
  if (a.date !== b.date) {
    if (!a.date) return 1;
    if (!b.date) return -1;
    return a.date < b.date ? 1 : -1;
  }
  const titleA = a.titleKo || a.titleEn;
  const titleB = b.titleKo || b.titleEn;
  if (titleA !== titleB) return titleA < titleB ? -1 : 1;
  return a.url < b.url ? -1 : a.url > b.url ? 1 : 0;
}

/**
 * 검증 자료를 한 목록으로 모아 번호를 매긴다.
 * 갈래 순서(연례보고서 → 정부·국방 공식 문서 → 국제기구 → 싱크탱크·연구 → 법령·조약),
 * 갈래 안은 날짜 최신 먼저(날짜 없음은 뒤), 같으면 제목순. 같은 정규화 주소는 처음 것만.
 */
export function buildOriginalReferences(): OriginalReference[] {
  const rawList = [
    ...buildAnnual(),
    ...buildOfficialDocs(),
    ...buildDeepReads(),
    ...buildDoctrineResearch(),
    ...buildLaw(),
  ];
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();
  const unique: RawReference[] = [];
  for (const item of rawList) {
    const urlKey = canonicalSourceUrl(item.url);
    if (seenUrls.has(urlKey) || seenIds.has(item.id)) continue;
    seenUrls.add(urlKey);
    seenIds.add(item.id);
    unique.push(item);
  }
  unique.sort(compareByKindThenDate);
  return unique.map((item, index) => ({ ...item, n: index + 1 }));
}

export const ORIGINAL_REFERENCES: readonly OriginalReference[] = buildOriginalReferences();

/** 필터 칩용 — 실제 항목이 있는 갈래만 갈래 순서대로 돌려준다(빈 갈래는 숨긴다) */
export function originalReferenceKindsPresent(
  items: readonly OriginalReference[],
): Array<{ kind: OriginalReferenceKind; count: number }> {
  return ORIGINAL_REFERENCE_KIND_ORDER.map((kind) => ({
    kind,
    count: items.filter((item) => item.kind === kind).length,
  })).filter((row) => row.count > 0);
}

/** 「전체」 또는 한 갈래 — 유형 필터 */
export function filterOriginalReferences(
  items: readonly OriginalReference[],
  kind: OriginalReferenceKind | "all",
): OriginalReference[] {
  if (kind === "all") return [...items];
  return items.filter((item) => item.kind === kind);
}

/** 갈래별로 묶는다 — 필터 결과가 빈 갈래는 넣지 않는다 */
export function groupOriginalReferences(
  items: readonly OriginalReference[],
): Array<{ kind: OriginalReferenceKind; items: OriginalReference[] }> {
  return originalReferenceKindsPresent(items).map(({ kind }) => ({
    kind,
    items: items.filter((item) => item.kind === kind),
  }));
}
