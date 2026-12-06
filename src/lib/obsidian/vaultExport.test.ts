import { describe, expect, it } from "vitest";
import { parseObsidianNote } from "./vaultIndex";
import {
  buildVaultFiles,
  exportIncidentNote,
  exportVaultIndex,
  incidentPath,
  normalizeTag,
  wikilink,
  yamlString,
  type VaultDossier,
} from "./vaultExport";

const dossier = (o: Partial<VaultDossier> = {}): VaultDossier => ({
  id: "hormuz-01",
  title: "호르무즈 해협 유조선 피격",
  date: "2026-12-07",
  region: "중동 · 호르무즈",
  regionKey: "middle-east",
  status: "confirmed",
  occurredAt: "2026-12-07T02:10:00Z",
  summary: "선박 한 척이 피격됐고, 선원 전원은 구조됐다.",
  claims: [
    { label: "장소", statement: "호르무즈 해협 동쪽 출구", verdict: "confirmed" },
    { label: "시간", statement: "2026-12-07 02:10 UTC 무렵", verdict: "likely" },
  ],
  sources: [
    {
      url: "https://www.ukmto.org/reports/2026/1207",
      title: "UKMTO advisory 2026/1207",
      publisher: "UKMTO",
      publishedAt: "2026-12-07",
      retrievedAt: "2026-12-07",
      kind: "statement",
    },
    {
      url: "https://www.federalregister.gov/d/2025-16735",
      title: "BIS rule",
      publisher: "BIS",
      publishedAt: "2026-12-06",
      kind: "gazette",
    },
  ],
  tags: ["호르무즈", "유조선"],
  related: [{ id: "hormuz-02", title: "같은 주 호르무즈 통항량 감소" }],
  ...o,
});

describe("볼트 마크다운 내보내기", () => {
  it("frontmatter에 id·title·date·region·verdict·tags·sources가 들어가고 다시 읽힌다", () => {
    const md = exportIncidentNote(dossier());
    const note = parseObsidianNote(md, incidentPath(dossier()));

    expect(note.id).toBe("hormuz-01");
    expect(note.title).toBe("호르무즈 해협 유조선 피격");
    expect(note.date).toBe("2026-12-07");
    expect(note.region).toBe("중동 · 호르무즈");
    expect(note.verdict).toBe("확인");
    expect(note.tags).toContain("conflict-view");
    expect(note.tags).toContain("region/middle-east");
    expect(note.tags).toContain("verdict/확인");
    expect(note.tags).toContain("호르무즈");
    expect(note.sourceUrls).toEqual([
      "https://www.ukmto.org/reports/2026/1207",
      "https://www.federalregister.gov/d/2025-16735",
    ]);
    expect(note.frontmatter.verdict_code).toBe("confirmed");
    expect(note.frontmatter.source_count).toBe(2);
  });

  it("본문에 세부 주장·원문 1차 자료·연결이 판정 낱말과 함께 들어간다", () => {
    const md = exportIncidentNote(dossier());
    expect(md).toContain("확인 · 2026-12-07 · 중동 · 호르무즈");
    expect(md).toContain("**장소** — 확인: 호르무즈 해협 동쪽 출구");
    expect(md).toContain("**시간** — 유력: 2026-12-07 02:10 UTC 무렵");
    expect(md).toContain("- [UKMTO advisory 2026/1207](https://www.ukmto.org/reports/2026/1207) — UKMTO · 2026-12-07 · statement");
    expect(md).toContain("- [[hormuz-02|같은 주 호르무즈 통항량 감소]]");
    expect(md.startsWith("---\n")).toBe(true);
  });

  it("원문이 하나도 없는 사건도 빈 채로 남고, 없는 원문을 만들지 않는다", () => {
    const md = exportIncidentNote(dossier({ sources: [], claims: [], related: [], summary: undefined }));
    expect(md).toContain("- 아직 붙은 원문이 없습니다.");
    expect(md).toContain("- 이어서 볼 사건 없음");
    expect(md).not.toContain("sources:");
    const note = parseObsidianNote(md, "사건/기타/hormuz-01.md");
    expect(note.sourceUrls).toEqual([]);
  });

  it("같은 입력이면 같은 글자, 다른 날짜면 최신 사건이 파일 목록 앞에 온다", () => {
    const a = exportIncidentNote(dossier());
    const b = exportIncidentNote(dossier());
    expect(a).toBe(b);

    const files = buildVaultFiles([
      dossier({ id: "old", title: "옛 사건", date: "2026-11-01" }),
      dossier({ id: "new", title: "새 사건", date: "2026-12-07" }),
    ]);
    const paths = files.map((f) => f.path);
    expect(paths.indexOf("사건/middle-east/new.md")).toBeLessThan(paths.indexOf("사건/middle-east/old.md"));
    expect(paths).toContain("지역/middle-east.md");
    expect(paths).toContain("conflict-view.md");
  });

  it("같은 id가 두 번 들어오면 한 번만 남긴다 — 위키링크가 한 곳만 가리키게", () => {
    const files = buildVaultFiles([dossier(), dossier({ title: "중복" })]);
    const notes = files.filter((f) => f.path.startsWith("사건/"));
    expect(notes).toHaveLength(1);
    expect(notes[0].content).toContain("호르무즈 해협 유조선 피격");
  });

  it("위키링크·태그를 깨뜨리는 글자를 걷어낸다", () => {
    expect(wikilink("a|b", "제목 [1] | 별칭")).toBe("[[a-b|제목 -1- - 별칭]]");
    expect(normalizeTag("region/중동 · 호르무즈")).toBe("region/중동-·-호르무즈");
    expect(normalizeTag("#conflict-view")).toBe("conflict-view");
    const md = exportIncidentNote(dossier({ title: "제목 | 파이프 ]] 닫기", related: [{ id: "x]y", title: "별칭 | 포함" }] }));
    const relatedLine = md.split("\n").find((line) => line.includes("x-y"))!;
    expect(relatedLine.match(/\|/g)?.length).toBe(1);
  });

  it("YAML 문자열은 줄바꿈을 접고 따옴표를 이스케이프한다", () => {
    expect(yamlString('한 줄\n두 줄\t"따옴표"')).toBe('"한 줄 두 줄 \\"따옴표\\""');
    // frontmatter의 제목은 한 줄로 접히고, 본문 요약은 마크다운 그대로 둔다
    const md = exportIncidentNote(dossier({ title: '제목 "인용" 줄\n바뀜', summary: '요약 "인용" 줄\n바뀜' }));
    const titleLine = md.split("\n").find((line) => line.startsWith("title:"))!;
    expect(titleLine).toBe('title: "제목 \\"인용\\" 줄 바뀜"');
    expect(md).toContain('요약 "인용" 줄');
  });

  it("지역 노트와 볼트 색인은 그 지역 사건을 위키링크로 모은다", () => {
    const files = buildVaultFiles([dossier(), dossier({ id: "taiwan-01", title: "대만해협 훈련", region: "대만해협·중국", regionKey: "china-taiwan" })]);
    const region = files.find((f) => f.path === "지역/middle-east.md")!;
    expect(region.content).toContain("[[hormuz-01|호르무즈 해협 유조선 피격]] — 2026-12-07 · 확인");
    expect(region.content).toContain('count: 1');

    const index = files.find((f) => f.path === "conflict-view.md")!;
    expect(index.content).toContain("[[middle-east|중동 · 호르무즈]] — 사건 1건");
    expect(index.content).toContain("[[china-taiwan|대만해협·중국]] — 사건 1건");
    expect(exportVaultIndex([dossier()])).toContain("확인 · 유력 · 자료 없음 · 어긋남");
  });
});
