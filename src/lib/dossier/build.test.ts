import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { CheckSlot } from "@/lib/crossCheck/incidentSlots";
import { buildDossierRows, buildDossierVault, coordLabel, dossierCounts, nextChecks } from "./build";
import { mediaFromPhotos, mediaFromVideo, youtubeIdOf } from "./media";
import type { OfficialDocMeta } from "@/data/officialDocs";

const item: StackItem = {
  id: "liveua:1",
  source: "liveua",
  at: Date.parse("2026-12-06T10:40:00Z"),
  title: "Explosion reported at an oil terminal",
  place: "Bandar Abbas",
  lat: 27.18,
  lng: 56.28,
  sea: null,
  url: "https://example.com/report",
  detail: null,
  liveua: {
    id: "liveua:1",
    title: "Explosion reported at an oil terminal",
    body: "Local outlets report a blast at the terminal.",
    lat: 27.18,
    lng: 56.28,
    publishedAt: "2026-12-06T10:40:00Z",
    tags: [],
    sourceUrl: "https://example.com/report",
  } as unknown as StackItem["liveua"],
};

function slot(over: Partial<CheckSlot>): CheckSlot {
  return {
    id: "report",
    place: "strike",
    result: "thin",
    sourceName: "example.com",
    href: "https://example.com/report",
    kind: "web",
    vesselName: null,
    body: null,
    partial: false,
    observedName: null,
    distanceKm: null,
    nearby: false,
    sensor: null,
    looked: false,
    ...over,
  };
}

const report = slot({ id: "report", result: "thin" });
const witnessQuiet = slot({ id: "witness", result: "silent", href: null, kind: null, sourceName: "alert", sensor: "alert" });
const witnessSeen = slot({
  id: "witness",
  result: "match",
  href: null,
  kind: null,
  sourceName: "alert",
  sensor: "heat",
  looked: true,
});

describe("buildDossierRows", () => {
  it("칸의 결과를 상태 네 칸으로 옮긴다 (판정을 새로 만들지 않는다)", () => {
    const rows = buildDossierRows({ item, slots: [report, witnessQuiet], en: false });
    expect(rows).toHaveLength(2);
    expect(rows[0]!.status).toBe("likely");
    expect(rows[0]!.statusLabel).toBe("유력");
    expect(rows[0]!.sourceType).toBe("보도 · 원문 링크");
    expect(rows[0]!.hrefLabel).toBe("원문 열기 ↗");
    expect(rows[1]!.status).toBe("nodata");
    expect(rows[1]!.statusLabel).toBe("자료 없음");
    expect(rows[1]!.sourceType).toBe("관측 · 경보·열·항적");
  });

  it("원문 주소가 같은 기사가 있으면 미리보기에 실제 제목·시각·발췌를 쓴다", () => {
    const rows = buildDossierRows({
      item,
      slots: [report, witnessSeen],
      en: false,
      articles: [
        {
          title: "Blast at Bandar Abbas terminal, officials say",
          url: "https://example.com/report",
          source: "Example Wire",
          at: Date.parse("2026-12-06T11:10:00Z"),
          tier: 1,
          label: null,
          summary: "Officials said the fire was under control.",
        },
      ],
    });
    expect(rows[0]!.preview.outlet).toBe("Example Wire");
    expect(rows[0]!.preview.title).toBe("Blast at Bandar Abbas terminal, officials say");
    expect(rows[0]!.preview.at).toBe(Date.parse("2026-12-06T11:10:00Z"));
    expect(rows[0]!.preview.excerpt).toBe("Officials said the fire was under control.");
  });

  it("기사가 없으면 제목·발췌를 비워 두고 주소만 남긴다", () => {
    const rows = buildDossierRows({ item, slots: [report], en: false });
    expect(rows[0]!.preview.title).toBeNull();
    expect(rows[0]!.preview.at).toBeNull();
    expect(rows[0]!.preview.outlet).toBe("example.com");
  });

  it("대조 칸이 없는 속보(거시)도 원문 한 줄은 남긴다", () => {
    const rows = buildDossierRows({ item, slots: [], en: false });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.result).toBe("thin");
    expect(rows[0]!.href).toBe("https://example.com/report");
    expect(rows[0]!.status).toBe("likely");
  });

  it("주소도 없는 속보는 빈 표로 둔다(없는 주소를 만들지 않는다)", () => {
    const bare = { ...item, url: null, liveua: { ...item.liveua!, sourceUrl: null } } as unknown as StackItem;
    expect(buildDossierRows({ item: bare, slots: [], en: false })).toHaveLength(0);
  });
});

describe("dossierCounts", () => {
  it("상태별로 센다", () => {
    const rows = buildDossierRows({ item, slots: [report, witnessQuiet, witnessSeen], en: false });
    expect(dossierCounts(rows)).toEqual({ confirmed: 1, likely: 1, nodata: 1, conflict: 0, total: 3 });
  });
});

describe("nextChecks", () => {
  it("아직 뒤지지 않은 칸과 기록 없는 칸을 구분한다", () => {
    const lines = nextChecks([report, witnessQuiet], false);
    expect(lines).toContain("원문 1곳뿐. 다른 매체 보도를 기다립니다.");
    expect(lines).toContain("아직 대조 안 함 · 관측 · 경보·열·항적");
  });

  it("어긋난 값을 다음 확인 지점으로 올린다", () => {
    const conflict = slot({ id: "witness", result: "conflict", sourceName: "ais", sensor: "ais", href: null, kind: null, looked: true });
    expect(nextChecks([conflict], false)).toContain("값이 어긋납니다. 어느 원문이 맞는지 다시 확인합니다.");
  });
});

describe("buildDossierVault", () => {
  const docs: OfficialDocMeta[] = [
    {
      id: "doc-1",
      issuerIds: ["us", "gb"],
      kind: "joint-statement",
      weight: "agreed",
      title: "Joint statement on the incident",
      publishedAt: "2026-12-06",
      sourceUrl: "https://example.gov/joint",
      fetchedAt: "2026-12-06",
      sha256: "x",
      language: "en",
      relatedTags: [],
      terms: "",
    },
    {
      id: "doc-2",
      issuerIds: ["us"],
      kind: "press-release",
      weight: "unilateral",
      title: "Press release on shipping",
      publishedAt: "2026-12-05",
      sourceUrl: "https://example.gov/pr",
      fetchedAt: "2026-12-06",
      sha256: "y",
      language: "en",
      relatedTags: [],
      terms: "",
    },
  ];

  it("정부 발표문과 보도자료를 다른 탭으로 가른다", () => {
    const rows = buildDossierRows({ item, slots: [report], en: false });
    const vault = buildDossierVault({ item, slots: [report], rows, docs, en: false });
    expect(vault.statements.map((d) => d.id)).toEqual(["doc-1"]);
    expect(vault.filings.map((d) => d.id)).toEqual(["doc-2"]);
  });

  it("싱크탱크 탭은 늘 비어 있다(없는 문서를 만들지 않는다)", () => {
    const rows = buildDossierRows({ item, slots: [report], en: false });
    const vault = buildDossierVault({ item, slots: [report], rows, docs, en: false });
    expect(vault.research).toEqual([]);
  });

  it("PDF 칸과 같은 사건의 보고를 관보·PDF 탭에 넣는다", () => {
    const pdf = slot({ href: "https://example.com/note.pdf", kind: "pdf" });
    const rows = buildDossierRows({ item, slots: [pdf], en: false });
    const vault = buildDossierVault({
      item,
      slots: [pdf],
      rows,
      reports: [
        {
          id: "matched-pdf",
          sourceName: "JMIC",
          href: "https://example.com/note.pdf",
          kind: "pdf",
          matched: true,
          noteKo: "이 사건과 맞는 글입니다.",
          noteEn: "This file is the note for this incident.",
        },
      ],
      en: false,
    });
    expect(vault.filings.some((d) => d.id === "pdf:report")).toBe(true);
    expect(vault.filings.some((d) => d.id === "report:matched-pdf")).toBe(true);
  });

  it("확인 순서는 시각 오름차순이고 시각을 모르는 항목은 맨 뒤", () => {
    const rows = buildDossierRows({ item, slots: [report], en: false });
    const vault = buildDossierVault({
      item,
      slots: [report],
      rows,
      docs,
      articles: [
        {
          title: "Later report",
          url: "https://example.com/later",
          source: "Wire",
          at: Date.parse("2026-12-06T12:00:00Z"),
          tier: 1,
          label: null,
        },
      ],
      en: false,
    });
    const list = vault.sequence.map((row) => row.at);
    expect(list[0]).toBe(Date.parse("2026-12-05"));
    expect(list.includes(null)).toBe(false);
    expect(list.at(-1)).toBe(Date.parse("2026-12-06T12:00:00Z"));
    // 순서: 보도자료(12-05) → 공동성명(12-06 00:00Z) → 사건(10:40Z) → 기사(12:00Z)
    expect(vault.sequence[0]!.kind).toBe("doc");
    expect(vault.sequence[1]!.kind).toBe("doc");
    expect(vault.sequence[2]!.kind).toBe("flash");
    expect(vault.sequence[3]!.kind).toBe("report");
  });
});

describe("coordLabel", () => {
  it("방향을 붙여 소수 둘째 자리로 적는다", () => {
    expect(coordLabel(27.1834, 56.2812)).toBe("27.18°N 56.28°E");
    expect(coordLabel(-33.9, -70.6)).toBe("33.90°S 70.60°W");
    expect(coordLabel(Number.NaN, 0)).toBe("");
  });
});

describe("media", () => {
  it("유튜브 주소에서 id를 뽑는다", () => {
    expect(youtubeIdOf("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeIdOf("https://youtu.be/dQw4w9WgXcQ?t=10")).toBe("dQw4w9WgXcQ");
    expect(youtubeIdOf("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeIdOf("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeIdOf("not a url")).toBeNull();
  });

  it("유튜브 영상은 썸네일 + 원문 링크로 바꾸고, 그 밖은 재생 주소로 둔다", () => {
    const yt = mediaFromVideo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(yt?.kind).toBe("youtube");
    expect(yt?.poster).toBe("https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
    const mp4 = mediaFromVideo("https://cdn.example.com/a.mp4", "https://cdn.example.com/p.jpg");
    expect(mp4?.kind).toBe("video");
    expect(mp4?.poster).toBe("https://cdn.example.com/p.jpg");
    expect(mediaFromVideo("javascript:alert(1)")).toBeNull();
  });

  it("사진은 http(s)만 칸에 올린다", () => {
    expect(mediaFromPhotos(["data:image/png;base64,xx", "https://cdn.example.com/a.jpg"])?.url).toBe(
      "https://cdn.example.com/a.jpg",
    );
    expect(mediaFromPhotos(["data:image/png;base64,xx"])).toBeNull();
  });
});

describe("관보 원문 링크", () => {
  const frDoc: OfficialDocMeta = {
    id: "fr-1",
    issuerIds: ["us"],
    kind: "press-release",
    weight: "unilateral",
    title: "Rule on advanced computing export controls",
    publishedAt: "2025-08-15",
    sourceUrl: "https://www.govinfo.gov/content/pkg/FR-2025-08-15/txt/2025-16735.txt",
    fetchedAt: "2025-08-16",
    sha256: "z",
    language: "en",
    relatedTags: [],
    terms: "",
    summary: "SUMMARY: This rule adds controls on advanced computing items.",
  };

  it("govinfo 원문(.txt)은 정식 문서 화면으로 올리고 PDF를 함께 건다", () => {
    const rows = buildDossierRows({ item, slots: [], en: false });
    const vault = buildDossierVault({ item, slots: [], rows, docs: [frDoc], en: false });
    const row = vault.filings.find((d) => d.id === "fr-1")!;
    expect(row.href).toBe("https://www.federalregister.gov/d/2025-16735");
    expect(row.linkLabel).toBe("관보 원문 열기 ↗");
    expect(row.pdfHref).toBe("https://www.govinfo.gov/content/pkg/FR-2025-08-15/pdf/2025-16735.pdf");
    expect(row.summaryExcerpt).toContain("advanced computing");
  });

  it("올릴 수 없는 텍스트 원문은 아카이브라고 부른다", () => {
    const txt = slot({ href: "https://www.whitehouse.gov/wp-content/uploads/notes.txt", kind: "web" });
    const rows = buildDossierRows({ item, slots: [txt], en: false });
    expect(rows[0]!.href).toBe("https://www.whitehouse.gov/wp-content/uploads/notes.txt");
    expect(rows[0]!.hrefLabel).toBe("정부 원문 아카이브(텍스트) ↗");
  });

  it("관보가 아닌 주소는 그대로 둔다", () => {
    const rows = buildDossierRows({ item, slots: [report], en: false });
    expect(rows[0]!.href).toBe("https://example.com/report");
    expect(rows[0]!.hrefLabel).toBe("원문 열기 ↗");
    expect(rows[0]!.pdfHref).toBeNull();
  });
});
