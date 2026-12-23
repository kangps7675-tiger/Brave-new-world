/**
 * 사건 파일 → 옵시디언 볼트 마크다운.
 *
 * 왜 옵시디언인가: 검증에 쓴 원문(관보·성명·팩트시트·연구보고서)을 사람이 직접 읽고 다듬는 곳이 필요하다.
 * 옵시디언은 파일이 곧 데이터라서(마크다운 + YAML frontmatter) 우리 DB 없이도 남고, 태그·위키링크로
 * 사건끼리 이어진다. 이 모듈은 그 볼트를 **같은 입력이면 언제나 같은 파일·같은 글자**로 만든다.
 *
 * 지키는 것
 *  - frontmatter에는 id·title·date·region·verdict·tags·sources가 들어간다(옵시디언 Dataview가 그대로 읽는다).
 *  - 판정 낱말은 화면과 같은 한 벌(확인·유력·자료 없음·어긋남)을 쓴다 — `crossCheck/slotCopy`의 라벨을 그대로 가져온다.
 *  - 위키링크 대상은 사건 id다. 파일 이름을 바꾸지 않아 링크가 끊기지 않고, 보이는 글자는 사건 제목이다.
 *  - 답이 없는 입력(주소가 http(s)가 아닌 출처, 빈 제목)은 버리지 않고 빈 값으로 둔다 — 원문을 잃는 것보다 낫다.
 *  - 순수 함수만 둔다. 파일 쓰기는 부르는 쪽(스크립트·워커)이 한다.
 */

import { DOSSIER_STATUS_LABEL, type DossierStatus } from "../crossCheck/slotCopy";

export type VaultSource = {
  url: string;
  title?: string;
  /** 낸 곳 — "미 국무부", "CSIS" */
  publisher?: string;
  /** 문서에 적힌 날짜(YYYY-MM-DD) */
  publishedAt?: string;
  /** 우리가 확인한 날짜(YYYY-MM-DD) */
  retrievedAt?: string;
  /** 문서 종류 — "gazette", "statement", "factsheet", "research", "press", "data" 등 자유 문자열 */
  kind?: string;
};

export type VaultClaim = {
  /** "장소"·"시간"·"사건 발생"처럼 무엇을 확인한 주장인가 */
  label: string;
  statement: string;
  verdict: DossierStatus;
};

export type VaultDossier = {
  /** 위키링크 대상 — 볼트 안에서 유일해야 한다 */
  id: string;
  title: string;
  /** 사건 날짜(YYYY-MM-DD). frontmatter `date`가 된다 */
  date: string;
  /** 사람이 읽는 지역 이름 — "중동 · 호르무즈" */
  region: string;
  /** 폴더·태그에 쓰는 짧은 키 — "middle-east". 없으면 지역 이름에서 만든다 */
  regionKey?: string;
  status: DossierStatus;
  /** 사건 시각(ISO 8601). 모르면 비운다 */
  occurredAt?: string | null;
  /** 한두 문장 요약 */
  summary?: string;
  claims?: VaultClaim[];
  sources: VaultSource[];
  tags?: string[];
  /** 이어서 볼 사건 — 위키링크로 건다 */
  related?: { id: string; title?: string }[];
};

export type VaultFile = { path: string; content: string };

const STATUS_LABEL = DOSSIER_STATUS_LABEL;
const STATUS_ORDER: readonly DossierStatus[] = ["confirmed", "likely", "nodata", "conflict"];

/** 위키링크·태그에 쓸 수 없는 글자를 걷어낸다 — 옵시디언에서 링크가 깨지지 않게 */
function safeToken(raw: string, fallback: string): string {
  const cleaned = (raw ?? "")
    .normalize("NFC")
    .replace(/[\\/:*?"<>|#[\]^]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

/** 파일 이름에 쓸 수 없는 글자만 걷어낸다(한글·공백은 그대로 둔다) */
function safeFileName(raw: string, fallback: string): string {
  const cleaned = (raw ?? "")
    .normalize("NFC")
    .replace(/[\\/:*?"<>|#^]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  return cleaned.slice(0, 80) || fallback;
}

/**
 * YAML 한 줄 문자열. 줄바꿈은 공백으로 접고, 따옴표와 역슬래시를 이스케이프한다.
 * 색인(Dataview)이 읽는 값이라 타입은 늘 문자열로 고정한다(날짜도 "2026-12-07"로 쓴다).
 */
export function yamlString(value: string): string {
  const flat = (value ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return `"${flat.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** 태그 하나 — 공백은 하이픈, 옵시디언이 못 읽는 글자는 뺀다 */
export function normalizeTag(raw: string): string {
  return (raw ?? "")
    .normalize("NFC")
    .trim()
    .replace(/^#+/, "")
    .replace(/[\s]+/g, "-")
    .replace(/[^\p{L}\p{N}/_·.-]/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^[-/]+|[-/]+$/g, "");
}

/** 위키링크 본문에 쓸 수 없는 글자를 걷어낸다(`|`는 별칭 구분자라 링크를 깨뜨린다) */
function wikiText(raw: string): string {
  return (raw ?? "").replace(/[\r\n]+/g, " ").replace(/[\[\]|]/g, "-").trim();
}

/** `[[대상|보이는 글자]]` */
export function wikilink(target: string, alias?: string): string {
  const id = safeToken(target, "untitled");
  const text = alias ? wikiText(alias) : "";
  return text && text !== id ? `[[${id}|${text}]]` : `[[${id}]]`;
}

function regionKeyOf(d: VaultDossier): string {
  const key = d.regionKey?.trim();
  if (key) return safeFileName(key, "기타");
  return safeFileName(d.region, "기타");
}

function statusLabel(d: VaultDossier): string {
  return STATUS_LABEL[d.status]?.ko ?? d.status;
}

function sourceLine(s: VaultSource): string {
  const url = (s.url ?? "").trim();
  const title = (s.title ?? "").trim() || url;
  const meta = [s.publisher?.trim(), s.publishedAt?.trim(), s.kind?.trim()].filter((x): x is string => Boolean(x));
  if (!url) return `- ${title}${meta.length ? ` — ${meta.join(" · ")}` : ""}`;
  return `- [${title.replace(/[\[\]]/g, "")}](${url})${meta.length ? ` — ${meta.join(" · ")}` : ""}`;
}

/** 사건 노트 하나의 파일 이름 — id를 그대로 쓴다(제목이 바뀌어도 위키링크가 살아 있게) */
export function incidentPath(d: VaultDossier): string {
  return `사건/${safeFileName(regionKeyOf(d), "기타")}/${safeFileName(d.id, "untitled")}.md`;
}

export function regionPath(d: VaultDossier): string {
  return `지역/${safeFileName(regionKeyOf(d), "기타")}.md`;
}

/** 사건 노트 한 장 — frontmatter + 본문(요약 · 세부 주장 · 원문 1차 자료 · 연결) */
export function exportIncidentNote(d: VaultDossier): string {
  const tags = [
    "conflict-view",
    `region/${normalizeTag(regionKeyOf(d))}`,
    `verdict/${normalizeTag(statusLabel(d))}`,
    ...(d.tags ?? []).map(normalizeTag),
  ].filter((tag, i, all) => tag && all.indexOf(tag) === i);

  const fm: string[] = ["---"];
  fm.push(`id: ${yamlString(safeToken(d.id, "untitled"))}`);
  fm.push(`title: ${yamlString(d.title)}`);
  fm.push(`date: ${yamlString(d.date)}`);
  fm.push(`region: ${yamlString(d.region)}`);
  fm.push(`region_key: ${yamlString(regionKeyOf(d))}`);
  fm.push(`verdict: ${yamlString(statusLabel(d))}`);
  fm.push(`verdict_code: ${d.status}`);
  if (d.occurredAt) fm.push(`occurred_at: ${yamlString(d.occurredAt)}`);
  fm.push(`source_count: ${d.sources.length}`);
  fm.push("tags:");
  for (const tag of tags) fm.push(`  - ${yamlString(tag)}`);
  if (d.sources.length > 0) {
    fm.push("sources:");
    for (const s of d.sources) {
      fm.push(`  - url: ${yamlString(s.url ?? "")}`);
      if (s.title) fm.push(`    title: ${yamlString(s.title)}`);
      if (s.publisher) fm.push(`    publisher: ${yamlString(s.publisher)}`);
      if (s.publishedAt) fm.push(`    date: ${yamlString(s.publishedAt)}`);
      if (s.retrievedAt) fm.push(`    retrieved: ${yamlString(s.retrievedAt)}`);
      if (s.kind) fm.push(`    kind: ${yamlString(s.kind)}`);
    }
  }
  if (d.related && d.related.length > 0) {
    fm.push("related:");
    for (const rel of d.related) fm.push(`  - ${yamlString(wikilink(rel.id, rel.title))}`);
  }
  fm.push("---");

  const body: string[] = ["", `# ${d.title || d.id}`, ""];
  body.push(`> ${statusLabel(d)} · ${d.date} · ${d.region}`);
  if (d.summary) body.push("", d.summary.trim());

  if (d.claims && d.claims.length > 0) {
    body.push("", "## 세부 주장", "");
    for (const c of d.claims) {
      body.push(`- **${c.label}** — ${STATUS_LABEL[c.verdict]?.ko ?? c.verdict}: ${c.statement}`);
    }
  }

  body.push("", "## 원문 1차 자료", "");
  if (d.sources.length === 0) body.push("- 아직 붙은 원문이 없습니다.");
  for (const s of d.sources) body.push(sourceLine(s));

  const related = (d.related ?? []).filter((r) => r.id && r.id !== d.id);
  body.push("", "## 연결", "");
  if (related.length === 0) body.push("- 이어서 볼 사건 없음");
  for (const rel of related) body.push(`- ${wikilink(rel.id, rel.title)}`);
  body.push("");

  return [...fm, ...body].join("\n");
}

/** 지역 노트(MOC) — 그 지역 사건을 최신 먼저 모아 위키링크로 건다 */
export function exportRegionNote(region: string, regionKey: string, dossiers: readonly VaultDossier[]): string {
  const sorted = [...dossiers].sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.date < b.date ? 1 : -1));
  const fm = [
    "---",
    `id: ${yamlString(`region/${safeToken(regionKey, "기타")}`)}`,
    `title: ${yamlString(region)}`,
    'type: "region"',
    "tags:",
    `  - ${yamlString("conflict-view")}`,
    `  - ${yamlString(`region/${normalizeTag(regionKey)}`)}`,
    `count: ${sorted.length}`,
    "---",
  ];
  const body = ["", `# ${region}`, "", "## 사건 (최신 먼저)", ""];
  for (const d of sorted) body.push(`- ${wikilink(d.id, d.title)} — ${d.date} · ${statusLabel(d)}`);
  body.push("");
  return [...fm, ...body].join("\n");
}

/** 볼트 맨 위 노트 — 어디서 시작할지. 지역 노트와 최근 사건을 건다 */
export function exportVaultIndex(dossiers: readonly VaultDossier[]): string {
  const byRegion = new Map<string, { region: string; key: string; items: VaultDossier[] }>();
  for (const d of dossiers) {
    const key = regionKeyOf(d);
    const bucket = byRegion.get(key) ?? { region: d.region, key, items: [] };
    bucket.items.push(d);
    byRegion.set(key, bucket);
  }
  const regions = [...byRegion.values()].sort((a, b) => (a.region < b.region ? -1 : a.region > b.region ? 1 : 0));
  const recent = [...dossiers]
    .sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.date < b.date ? 1 : -1))
    .slice(0, 20);

  const fm = [
    "---",
    'id: "conflict-view"',
    'title: "CrossCheckGlobe 원문 금고"',
    'type: "index"',
    "tags:",
    `  - ${yamlString("conflict-view")}`,
    `count: ${dossiers.length}`,
    "---",
  ];
  const body = [
    "",
    "# CrossCheckGlobe 원문 금고",
    "",
    "검증에 쓴 사건 파일과 원문 1차 자료를 사람이 읽고 다듬는 곳입니다. 판정 낱말은 화면과 같습니다 — 확인 · 유력 · 자료 없음 · 어긋남.",
    "",
    "## 지역",
    "",
  ];
  if (regions.length === 0) body.push("- 아직 사건이 없습니다.");
  for (const r of regions) body.push(`- ${wikilink(r.key, r.region)} — 사건 ${r.items.length}건`);
  body.push("", "## 최근 사건", "");
  if (recent.length === 0) body.push("- 아직 사건이 없습니다.");
  for (const d of recent) body.push(`- ${wikilink(d.id, d.title)} — ${d.date} · ${statusLabel(d)}`);
  body.push("");
  return [...fm, ...body].join("\n");
}

/**
 * 사건 묶음 → 볼트 파일 목록. 파일 순서도 정해져 있다(사건 → 지역 → 색인) — 같은 입력이면 같은 목록.
 * 사건 id가 겹치면 뒤엣것을 버린다(위키링크가 한 곳을 가리키게).
 */
export function buildVaultFiles(dossiers: readonly VaultDossier[]): VaultFile[] {
  const seen = new Set<string>();
  const unique: VaultDossier[] = [];
  for (const d of dossiers) {
    const id = safeToken(d.id, "untitled");
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push({ ...d, id });
  }

  const sorted = [...unique].sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.date < b.date ? 1 : -1));
  const files: VaultFile[] = sorted.map((d) => ({ path: incidentPath(d), content: exportIncidentNote(d) }));

  const regions = new Map<string, { region: string; items: VaultDossier[] }>();
  for (const d of sorted) {
    const key = regionKeyOf(d);
    const bucket = regions.get(key) ?? { region: d.region, items: [] };
    bucket.items.push(d);
    regions.set(key, bucket);
  }
  for (const [key, bucket] of [...regions.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    files.push({ path: regionPath(bucket.items[0]), content: exportRegionNote(bucket.region, key, bucket.items) });
  }

  files.push({ path: "conflict-view.md", content: exportVaultIndex(sorted) });
  return files;
}

/** 판정 코드 목록 — 부르는 쪽이 입력을 검사할 때 쓴다 */
export const DOSSIER_STATUSES = STATUS_ORDER;
