import { describe, expect, it } from "vitest";
import {
  buildCommentThreads,
  cleanBody,
  cleanNickname,
  COMMENT_LIMITS,
  countLinks,
  decideWriteLimit,
  hashClientIp,
  hashClientToken,
  isCaseId,
  normalizeClientToken,
  validateCommentInput,
  type CaseCommentRow,
} from "@/lib/caseCommentRules";

const TOKEN = "0123456789abcdef0123456789abcdef";
const TOKEN_HASH_A = "hash-a";
const TOKEN_HASH_B = "hash-b";

function row(over: Partial<CaseCommentRow> & { id: string; createdAt: string }): CaseCommentRow {
  return {
    caseId: "ukmto:2026-12-08-001",
    parentId: null,
    nickname: "관측자",
    body: "본문",
    clientTokenHash: TOKEN_HASH_A,
    deletedAt: null,
    ...over,
  };
}

describe("case comments — 사안 id", () => {
  it("사건 스택 id와 링크 id를 받는다", () => {
    expect(isCaseId("ukmto:2026-12-08-001")).toBe(true);
    expect(isCaseId("case:abc-123")).toBe(true);
    expect(isCaseId("liveua_8821")).toBe(true);
  });

  it("짧거나 이상한 값은 거절한다", () => {
    expect(isCaseId("ab")).toBe(false);
    expect(isCaseId("has space here")).toBe(false);
    expect(isCaseId("<script>")).toBe(false);
    expect(isCaseId("a".repeat(121))).toBe(false);
  });
});

describe("case comments — 토큰", () => {
  it("형식이 맞는 토큰만 통과", () => {
    expect(normalizeClientToken(TOKEN)).toBe(TOKEN);
    expect(normalizeClientToken(`  ${TOKEN}  `)).toBe(TOKEN);
    expect(normalizeClientToken("short")).toBeNull();
    expect(normalizeClientToken("")).toBeNull();
    expect(normalizeClientToken(null)).toBeNull();
    expect(normalizeClientToken("has space aaaaaaaaaaaaaaaa")).toBeNull();
  });

  it("같은 토큰은 같은 해시, 다른 토큰은 다른 해시", async () => {
    const a = await hashClientToken(TOKEN);
    const b = await hashClientToken(TOKEN);
    const c = await hashClientToken("ffffffffffffffffffffffffffffffff");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("IP 해시는 원문을 담지 않는다", async () => {
    const hashed = await hashClientIp("203.0.113.9");
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
    expect(hashed).not.toContain("203.0.113.9");
    expect(await hashClientIp("203.0.113.9")).toBe(hashed);
    expect(await hashClientIp("203.0.113.10")).not.toBe(hashed);
  });
});

describe("case comments — 닉네임", () => {
  it("앞뒤 공백·줄바꿈·중복 공백을 정리한다", () => {
    expect(cleanNickname("  밤   바다  ")).toBe("밤 바다");
    expect(cleanNickname("첫줄\n둘째줄")).toBe("첫줄 둘째줄");
  });

  it("태그와 제로폭 문자를 걷어낸다", () => {
    expect(cleanNickname("<b>관측자</b>")).toBe("관측자");
    expect(cleanNickname("관측\u200B자")).toBe("관측자");
  });

  it("20자를 넘기면 자른다", () => {
    const long = "가".repeat(30);
    expect([...cleanNickname(long)].length).toBe(COMMENT_LIMITS.nicknameMax);
  });

  it("문자열이 아니면 빈 값", () => {
    expect(cleanNickname(undefined)).toBe("");
    expect(cleanNickname(42)).toBe("");
  });
});

describe("case comments — 본문", () => {
  it("줄바꿈은 살리고 태그는 지운다", () => {
    expect(cleanBody("첫줄\n둘째줄")).toBe("첫줄\n둘째줄");
    expect(cleanBody("<script>alert(1)</script>확인")).toBe("alert(1)확인");
  });

  it("빈 줄이 세 줄 넘게 이어지면 두 줄로 줄인다", () => {
    expect(cleanBody("가\n\n\n\n나")).toBe("가\n\n나");
  });

  it("500자를 넘기면 자른다", () => {
    const long = "가".repeat(700);
    expect([...cleanBody(long)].length).toBe(COMMENT_LIMITS.bodyMax);
  });

  it("줄 끝 공백을 지운다", () => {
    expect(cleanBody("가   \n나")).toBe("가\n나");
  });
});

describe("case comments — 링크", () => {
  it("http·www 링크 수를 센다", () => {
    expect(countLinks("링크 없음")).toBe(0);
    expect(countLinks("https://example.com/a 한 줄")).toBe(1);
    expect(countLinks("www.example.com 그리고 https://example.org")).toBe(2);
  });
});

describe("case comments — 입력 검사", () => {
  it("닉네임과 본문이 맞으면 통과", () => {
    const result = validateCommentInput({ nickname: " 관측자 ", body: "  위성 사진이 맞습니다  " });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.nickname).toBe("관측자");
      expect(result.value.body).toBe("위성 사진이 맞습니다");
    }
  });

  it("닉네임이 짧으면 거절", () => {
    const result = validateCommentInput({ nickname: "가", body: "본문입니다" });
    expect(result).toEqual({ ok: false, error: "nickname" });
  });

  it("본문이 짧으면 거절", () => {
    const result = validateCommentInput({ nickname: "관측자", body: "네" });
    expect(result).toEqual({ ok: false, error: "body" });
  });

  it("링크가 둘 이상이면 광고로 보고 거절", () => {
    const result = validateCommentInput({
      nickname: "관측자",
      body: "여기 보세요 https://a.example 그리고 https://b.example",
    });
    expect(result).toEqual({ ok: false, error: "links" });
  });

  it("링크만 덩그러니 있으면 거절", () => {
    const result = validateCommentInput({ nickname: "관측자", body: "https://spam.example" });
    expect(result).toEqual({ ok: false, error: "body" });
  });

  it("링크 하나에 설명이 붙으면 통과", () => {
    const result = validateCommentInput({
      nickname: "관측자",
      body: "원문은 여기 https://example.com/report 입니다",
    });
    expect(result.ok).toBe(true);
  });
});

describe("case comments — 도배 상한", () => {
  const now = Date.parse("2026-12-08T00:00:00.000Z");

  it("30초 안에 또 쓰면 막는다", () => {
    expect(decideWriteLimit({ nowMs: now, lastAtMs: now - 29_000, hourCount: 1, dayCount: 1 })).toBe("cooldown");
    expect(decideWriteLimit({ nowMs: now, lastAtMs: now - 30_000, hourCount: 1, dayCount: 1 })).toBe("ok");
  });

  it("시간당 상한에 닿으면 막는다", () => {
    expect(
      decideWriteLimit({ nowMs: now, lastAtMs: null, hourCount: COMMENT_LIMITS.perHour, dayCount: 12 }),
    ).toBe("hourly");
  });

  it("하루 상한에 닿으면 막는다", () => {
    expect(decideWriteLimit({ nowMs: now, lastAtMs: null, hourCount: 2, dayCount: COMMENT_LIMITS.perDay })).toBe(
      "daily",
    );
  });

  it("처음 쓰는 사람은 통과", () => {
    expect(decideWriteLimit({ nowMs: now, lastAtMs: null, hourCount: 0, dayCount: 0 })).toBe("ok");
  });
});

describe("case comments — 스레드 묶기", () => {
  const rows: CaseCommentRow[] = [
    row({ id: "cm_a", createdAt: "2026-12-08T00:00:00.000Z", nickname: "첫글" }),
    row({ id: "cm_b", createdAt: "2026-12-08T00:01:00.000Z", parentId: "cm_a", nickname: "답글" }),
    row({ id: "cm_c", createdAt: "2026-12-08T00:02:00.000Z", nickname: "둘째글", clientTokenHash: TOKEN_HASH_B }),
    row({
      id: "cm_d",
      createdAt: "2026-12-08T00:03:00.000Z",
      parentId: "cm_a",
      nickname: "지운이",
      deletedAt: "2026-12-08T00:05:00.000Z",
      body: "지워진 본문",
    }),
  ];

  it("부모 아래에 답글을 시간순으로 붙인다", () => {
    const threads = buildCommentThreads(rows, TOKEN_HASH_A);
    expect(threads.map((t) => t.id)).toEqual(["cm_a", "cm_c"]);
    expect(threads[0].replies.map((r) => r.id)).toEqual(["cm_b", "cm_d"]);
  });

  it("내 토큰 해시로 쓴 글에만 mine을 붙인다", () => {
    const threads = buildCommentThreads(rows, TOKEN_HASH_A);
    expect(threads[0].mine).toBe(true);
    expect(threads[1].mine).toBe(false);
    expect(buildCommentThreads(rows, null).every((t) => !t.mine)).toBe(true);
  });

  it("지운 글은 본문·닉네임을 내보내지 않는다", () => {
    const threads = buildCommentThreads(rows, TOKEN_HASH_A);
    const deleted = threads[0].replies[1];
    expect(deleted.deleted).toBe(true);
    expect(deleted.body).toBe("");
    expect(deleted.nickname).toBe("");
    expect(deleted.mine).toBe(false);
  });

  it("부모가 빠진 답글도 버리지 않는다", () => {
    const orphan = row({ id: "cm_e", createdAt: "2026-12-08T00:04:00.000Z", parentId: "cm_gone" });
    const threads = buildCommentThreads([...rows, orphan], null);
    expect(threads.map((t) => t.id)).toContain("cm_e");
  });
});
