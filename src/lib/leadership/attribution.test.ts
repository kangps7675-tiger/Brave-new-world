import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import type { LeaderMention, LeadershipFeedItem } from "./types";
import { classifyHeadline, recordsFor } from "./attribution";

const rubio = LEADERS.find((row) => row.id === "rubio")!;
const trump = LEADERS.find((row) => row.id === "trump")!;

function news(id: string, title: string): LeaderMention {
  const item: LeadershipFeedItem = { id, kind: "news", title, url: `https://x/${id}`, source: "AP", at: "2026-12-08T00:00:00Z" };
  return { item, via: "name" };
}

describe("인물 기록 가르기", () => {
  it("그 사람이 말한 제목은 발언이다", () => {
    expect(classifyHeadline("Rubio says Hormuz must stay open", rubio)).toBe("statement");
    expect(classifyHeadline("트럼프 \"이란과 협상 없다\"", trump)).toBe("statement");
    expect(classifyHeadline("Trump: Tariffs are coming", trump)).toBe("statement");
    expect(classifyHeadline("루비오 국무장관, 호르무즈 통항 보장 강조했다", rubio)).toBe("statement");
  });

  it("그 사람이 한 행동은 동향이다", () => {
    expect(classifyHeadline("Rubio visits Riyadh for Gulf talks", rubio)).toBe("activity");
    expect(classifyHeadline("트럼프, 시진핑과 정상회담", trump)).toBe("activity");
    expect(classifyHeadline("Xi meets Trump in Busan", trump)).toBe("activity");
  });

  it("이름이 남의 말이나 목적어로만 나오면 어느 쪽도 아니다", () => {
    expect(classifyHeadline("Iran says Rubio's list is a provocation", rubio)).toBeNull();
    expect(classifyHeadline("Analysts weigh Rubio's next move", rubio)).toBeNull();
    expect(classifyHeadline("루비오 이름이 오른 제재 명단", rubio)).toBeNull();
  });

  it("직책만 나온 기사는 기록이 되지 않는다", () => {
    const rows = recordsFor([{ item: { id: "p", kind: "news", title: "Secretary of State says talks resume", url: "u", source: "AP", at: "2026-12-08T00:00:00Z" }, via: "post" }], rubio);
    expect(rows.statement).toHaveLength(0);
  });

  it("갈래마다 세 건까지만 담는다", () => {
    const rows = recordsFor([1, 2, 3, 4, 5].map((n) => news(`s${n}`, "Rubio says it again")), rubio);
    expect(rows.statement).toHaveLength(3);
  });

  it("미국 대통령 행정명령은 이름 없이도 문서다. 다른 나라 서명자는 부처 발표로 표시한다", () => {
    const order: LeaderMention = { item: { id: "eo", kind: "doc", title: "Executive Order on Port Fees", url: "u", source: "White House", at: "2026-12-08T00:00:00Z", issuerId: "us", docKind: "press-release" }, via: "post" };
    expect(recordsFor([order], trump).document).toHaveLength(1);
    expect(recordsFor([order], trump).document[0]?.byMinistry).toBeUndefined();
    const other = LEADERS.find((row) => row.country === "jp" && row.role === "defense")!;
    const jp: LeaderMention = { item: { id: "jp", kind: "doc", title: "Ministry of Defense fact sheet", url: "u", source: "MOD Japan", at: "2026-12-08T00:00:00Z", issuerId: "jp", docKind: "factsheet" }, via: "post" };
    const out = recordsFor([jp], other).document;
    expect(out).toHaveLength(1);
    expect(out[0]?.byMinistry).toBe(true);
  });
});
