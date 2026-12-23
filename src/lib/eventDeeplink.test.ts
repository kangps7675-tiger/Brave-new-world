import { describe, expect, it } from "vitest";
import {
  EVENT_QUERY_KEY,
  clearEventQueryFromUrl,
  findStackItemForEventId,
  parseEventIdFromSearch,
} from "@/lib/eventDeeplink";

/** 목록 대역 — id와 케이스 id만 있으면 된다. 실제 StackItem 모양을 다 채우지 않는다. */
type Row = { id: string; caseId?: string | null };

const liveua = (id: string): Row => ({ id });
const caseRow = (caseId: string): Row => ({ id: `case:${caseId}`, caseId });

describe("parseEventIdFromSearch — `?event=`에서 사건 id 꺼내기", () => {
  it("평범한 id는 그대로", () => {
    expect(parseEventIdFromSearch("?event=liveua-ukraine-48.1-37.2-12")).toBe(
      "liveua-ukraine-48.1-37.2-12",
    );
  });

  it("다른 쿼리·해시가 섞여 있어도 event만 본다", () => {
    expect(parseEventIdFromSearch("?landing=0&event=abc123&scene=1")).toBe("abc123");
  });

  it("콜론이 있는 내 케이스 id도 받는다", () => {
    expect(parseEventIdFromSearch("?event=case:hormuz-2026-12")).toBe("case:hormuz-2026-12");
  });

  it("퍼센트 인코딩은 한 번 풀어서 돌려준다", () => {
    expect(parseEventIdFromSearch("?event=case%3Ahormuz-2026-12")).toBe("case:hormuz-2026-12");
  });

  it("앞뒤 공백은 다듬는다", () => {
    expect(parseEventIdFromSearch("?event=%20abc123%20")).toBe("abc123");
  });

  it("event가 없으면 null — 평범한 `/` 방문", () => {
    expect(parseEventIdFromSearch("")).toBeNull();
    expect(parseEventIdFromSearch("?")).toBeNull();
    expect(parseEventIdFromSearch("?scene=1&lat=12&lng=34")).toBeNull();
    expect(parseEventIdFromSearch(null)).toBeNull();
    expect(parseEventIdFromSearch(undefined)).toBeNull();
  });

  it("빈 값은 null", () => {
    expect(parseEventIdFromSearch(`?${EVENT_QUERY_KEY}=`)).toBeNull();
    expect(parseEventIdFromSearch("?event=%20%20")).toBeNull();
  });

  it("주소에 실을 수 없는 모양은 받지 않는다", () => {
    // 공백·슬래시·상위 경로·너무 긴 id — `/e/[id]`와 같은 규칙
    expect(parseEventIdFromSearch("?event=a%20b")).toBeNull();
    expect(parseEventIdFromSearch("?event=../etc/passwd")).toBeNull();
    expect(parseEventIdFromSearch("?event=.")).toBeNull();
    expect(parseEventIdFromSearch("?event=..")).toBeNull();
    expect(parseEventIdFromSearch(`?event=${"a".repeat(121)}`)).toBeNull();
    expect(parseEventIdFromSearch("?event=-leading-dash")).toBeNull();
  });

  it("120자까지는 받는다", () => {
    const id = `a${"b".repeat(119)}`;
    expect(parseEventIdFromSearch(`?event=${id}`)).toBe(id);
  });
});

describe("findStackItemForEventId — 목록에서 그 사건 찾기", () => {
  const items: Row[] = [liveua("liveua-1"), caseRow("hormuz-1"), liveua("liveua-2")];

  it("같은 id를 그대로 찾는다", () => {
    expect(findStackItemForEventId("liveua-2", items)).toBe(items[2]);
  });

  it("케이스 링크 id(`abc`)로 화면 항목(`case:abc`)을 찾는다", () => {
    expect(findStackItemForEventId("hormuz-1", items)).toBe(items[1]);
  });

  it("`case:`가 붙은 id로도 찾는다", () => {
    expect(findStackItemForEventId("case:hormuz-1", items)).toBe(items[1]);
  });

  it("목록에 없으면 null — 없는 사건을 열지 않는다", () => {
    expect(findStackItemForEventId("nope", items)).toBeNull();
  });

  it("id가 비었거나 없으면 null", () => {
    expect(findStackItemForEventId("", items)).toBeNull();
    expect(findStackItemForEventId("   ", items)).toBeNull();
    expect(findStackItemForEventId(null, items)).toBeNull();
    expect(findStackItemForEventId(undefined, items)).toBeNull();
  });

  it("빈 목록에서는 null", () => {
    expect(findStackItemForEventId("liveua-1", [])).toBeNull();
  });

  it("`case:` 접두어가 겹치는 다른 사건을 잘못 고르지 않는다", () => {
    const rows: Row[] = [caseRow("hormuz-10"), caseRow("hormuz-1")];
    expect(findStackItemForEventId("hormuz-1", rows)).toBe(rows[1]);
  });

  it("같은 id가 두 번 있으면 앞의 것을 쓴다(목록 순서 유지)", () => {
    const first = liveua("dup");
    const rows: Row[] = [first, liveua("dup")];
    expect(findStackItemForEventId("dup", rows)).toBe(first);
  });
});

describe("clearEventQueryFromUrl — 서버(창 없는 환경)에서는 아무 일도 하지 않는다", () => {
  it("window가 없으면 false", () => {
    expect(typeof window).toBe("undefined");
    expect(clearEventQueryFromUrl()).toBe(false);
  });
});
