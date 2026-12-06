import { describe, expect, it } from "vitest";
import {
  buildObsidianIndex,
  chunkNote,
  groundingChunk,
  parseFrontmatterYaml,
  parseObsidianNote,
  searchIndex,
  searchObsidianNotes,
  splitFrontmatter,
  tokenize,
  type ObsidianDoc,
} from "./vaultIndex";
import { exportIncidentNote, type VaultDossier } from "./vaultExport";

const dossier: VaultDossier = {
  id: "hormuz-01",
  title: "호르무즈 해협 유조선 피격",
  date: "2026-12-07",
  region: "중동 · 호르무즈",
  regionKey: "middle-east",
  status: "confirmed",
  summary: "선박 한 척이 피격됐고 선원 전원은 구조됐다.",
  sources: [
    {
      url: "https://www.csis.org/analysis/hormuz-risk",
      title: "CSIS analysis on Hormuz shipping risk",
      publisher: "CSIS",
      publishedAt: "2026-12-05",
      kind: "research",
    },
    {
      url: "https://www.ukmto.org/reports/2026/1207",
      title: "UKMTO advisory",
      publisher: "UKMTO",
      publishedAt: "2026-12-07",
      kind: "statement",
    },
  ],
  tags: ["호르무즈"],
  related: [{ id: "hormuz-02", title: "같은 주 호르무즈 통항량 감소" }],
};

const docs: ObsidianDoc[] = [
  { path: "사건/middle-east/hormuz-01.md", markdown: exportIncidentNote(dossier) },
  {
    path: "사건/china-taiwan/taiwan-01.md",
    markdown: [
      "---",
      'id: "taiwan-01"',
      'title: "대만해협 군사 훈련"',
      'date: "2026-12-06"',
      'region: "대만해협·중국"',
      'verdict: "유력"',
      "tags:",
      '  - "conflict-view"',
      '  - "region/china-taiwan"',
      "sources:",
      '  - url: "https://www.iiss.org/publications/military-balance"',
      '    title: "IISS Military Balance"',
      "---",
      "",
      "# 대만해협 군사 훈련",
      "",
      "## 관측",
      "",
      "해협 중선 부근에서 군함 12척이 확인됐다. 상선 통항은 계속됐다.",
      "",
      "## 원문 1차 자료",
      "",
      "- [IISS Military Balance](https://www.iiss.org/publications/military-balance)",
      "",
    ].join("\n"),
  },
  {
    path: "원문/federal-register-2025-16735.md",
    markdown: ["# BIS 수출통제 개정", "", "반도체 장비 수출통제 목록이 개정됐다.", ""].join("\n"),
  },
];

describe("frontmatter 읽기", () => {
  it("우리가 쓴 frontmatter를 그대로 되읽는다 — 중첩 sources·목록 tags·따옴표", () => {
    const fm = parseFrontmatterYaml(
      [
        'id: "hormuz-01"',
        'title: "호르무즈 \\"피격\\""',
        'date: "2026-12-07"',
        "tags:",
        '  - "conflict-view"',
        '  - "region/middle-east"',
        "sources:",
        '  - url: "https://www.csis.org/x"',
        '    title: "CSIS"',
        '    kind: "research"',
        "related:",
        '  - "[[hormuz-02|같은 주]]"',
      ].join("\n"),
    );
    expect(fm.id).toBe("hormuz-01");
    expect(fm.title).toBe('호르무즈 "피격"');
    expect(fm.tags).toEqual(["conflict-view", "region/middle-east"]);
    expect(fm.sources).toEqual([{ url: "https://www.csis.org/x", title: "CSIS", kind: "research" }]);
    expect(fm.related).toEqual(["[[hormuz-02|같은 주]]"]);
  });

  it("인라인 목록·숫자·불리언도 읽고, frontmatter가 없으면 본문 전체를 노트로 본다", () => {
    const fm = parseFrontmatterYaml('tags: [a, "b c"]\ncount: 3\ndraft: false\nempty:');
    expect(fm.tags).toEqual(["a", "b c"]);
    expect(fm.count).toBe(3);
    expect(fm.draft).toBe(false);
    expect(fm.empty).toBeNull();

    const { raw, body } = splitFrontmatter("# 제목\n\n본문");
    expect(raw).toBeNull();
    expect(body).toBe("# 제목\n\n본문");
  });

  it("닫는 ---가 없으면 frontmatter로 먹지 않는다", () => {
    const { raw, body } = splitFrontmatter("---\ntitle: \"x\"\n본문");
    expect(raw).toBeNull();
    expect(body).toContain("본문");
  });
});

describe("노트 읽기", () => {
  it("위키링크·마크다운 링크·맨 주소·태그·판정을 모은다", () => {
    const note = parseObsidianNote(docs[0].markdown, docs[0].path);
    expect(note.id).toBe("hormuz-01");
    expect(note.title).toBe("호르무즈 해협 유조선 피격");
    expect(note.region).toBe("중동 · 호르무즈");
    expect(note.verdict).toBe("확인");
    expect(note.headings).toEqual(["호르무즈 해협 유조선 피격", "원문 1차 자료", "연결"]);
    expect(note.urls).toContain("https://www.csis.org/analysis/hormuz-risk");
    expect(note.urls).toContain("https://www.ukmto.org/reports/2026/1207");
    expect(note.links.some((l) => l.target === "hormuz-02")).toBe(true);
  });

  it("frontmatter가 없는 노트도 첫 제목으로 이름을 붙인다", () => {
    const note = parseObsidianNote(docs[2].markdown, docs[2].path);
    expect(note.title).toBe("BIS 수출통제 개정");
    expect(note.id).toBeNull();
    expect(note.verdict).toBeNull();
  });
});

describe("절 나누기", () => {
  it("소제목 단위로 자르고, 긴 절은 글자 수로 나눈다", () => {
    const note = parseObsidianNote(docs[0].markdown, docs[0].path);
    const chunks = chunkNote(note);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.map((c) => c.heading)).toContain("호르무즈 해협 유조선 피격 › 원문 1차 자료");
    expect(chunks.every((c) => c.text.length <= 900)).toBe(true);

    const long = parseObsidianNote(`# 긴 노트\n\n## 본문\n\n${"가나다라마바사 ".repeat(400)}`, "긴.md");
    const pieces = chunkNote(long, { maxChars: 300, overlap: 40 });
    expect(pieces.length).toBeGreaterThan(3);
    expect(pieces.every((p) => p.text.length <= 340)).toBe(true);
  });
});

describe("색인·검색", () => {
  it("한국어는 음절 2-gram으로도 찾는다 — '호르무즈'가 '호르무즈해협' 절을 찾는다", () => {
    expect(tokenize("호르무즈해협")).toContain("르무");
    expect(tokenize("호르무즈")).toContain("무즈");
    const hits = searchObsidianNotes("호르무즈", docs, 5);
    expect(hits[0].path).toBe("사건/middle-east/hormuz-01.md");
    expect(hits[0].snippet).toContain("호르무즈");
  });

  it("원문 주소로도 찾는다 — 본문에 없는 연구기관 이름(CSIS·IISS)이 frontmatter 출처로 걸린다", () => {
    expect(searchObsidianNotes("csis", docs, 1)[0].path).toBe("사건/middle-east/hormuz-01.md");
    expect(searchObsidianNotes("iiss military balance", docs, 1)[0].path).toBe("사건/china-taiwan/taiwan-01.md");
  });

  it("질문에 맞는 노트가 먼저 오고, limit을 지키며, 같은 질문이면 같은 순서다", () => {
    const first = searchObsidianNotes("수출통제 반도체", docs, 3);
    expect(first[0].path).toBe("원문/federal-register-2025-16735.md");
    expect(searchObsidianNotes("수출통제 반도체", docs, 3)).toEqual(first);

    const two = searchObsidianNotes("해협", docs, 2);
    expect(two.length).toBeLessThanOrEqual(2);
    for (let i = 1; i < two.length; i += 1) expect(two[i - 1].score).toBeGreaterThanOrEqual(two[i].score);
  });

  it("빈 질문·색인에 없는 말은 빈 결과를 준다", () => {
    expect(searchObsidianNotes("", docs, 5)).toEqual([]);
    expect(searchObsidianNotes("   ", docs, 5)).toEqual([]);
    expect(searchObsidianNotes("존재하지않는단어zzz", docs, 5)).toEqual([]);
    expect(searchObsidianNotes("호르무즈", [], 5)).toEqual([]);
  });

  it("색인을 한 번 만들어 여러 번 찾을 수 있고, 결과는 같은 점수를 낸다", () => {
    const index = buildObsidianIndex(docs);
    const a = searchIndex(index, "호르무즈 해협", 3);
    const b = searchIndex(index, "호르무즈 해협", 3);
    expect(a).toEqual(b);
    expect(a[0].score).toBeGreaterThan(0);
    expect(groundingChunk("호르무즈", docs)?.path).toBe("사건/middle-east/hormuz-01.md");
  });

  it("제목·지역·태그는 두 번 세어, 본문 한 줄만 걸린 노트보다 그 사건 노트를 앞세운다", () => {
    const withTitleOnly: ObsidianDoc[] = [
      { path: "a.md", markdown: "# 호르무즈\n\n다른 이야기." },
      { path: "b.md", markdown: "# 잡담\n\n호르무즈는 먼 바다의 이름이다. 오늘은 날씨가 좋았다." },
    ];
    const hits = searchObsidianNotes("호르무즈", withTitleOnly, 2);
    expect(hits[0].path).toBe("a.md");
  });

  it("검색 결과에는 그 절의 원문 주소가 함께 온다 — 검증 근거로 바로 열 수 있게", () => {
    const hit = searchObsidianNotes("csis", docs, 1)[0];
    expect(hit.urls).toContain("https://www.csis.org/analysis/hormuz-risk");
    const note = parseObsidianNote(docs[0].markdown, docs[0].path);
    const chunkWithUrl = chunkNote(note).find((c) => c.text.includes("https://www.csis.org/analysis/hormuz-risk"))!;
    expect(chunkWithUrl.urls).toContain("https://www.csis.org/analysis/hormuz-risk");
  });
});
