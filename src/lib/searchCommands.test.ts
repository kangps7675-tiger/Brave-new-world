import { describe, expect, it } from "vitest";
import { COMMAND_DEFS, searchCommands } from "@/lib/searchCommands";

describe("searchCommands", () => {
  it("한 글자와 빈 검색어는 받지 않는다", () => {
    expect(searchCommands("")).toEqual([]);
    expect(searchCommands("정")).toEqual([]);
  });

  it("이름과 별칭으로 페이지를 찾는다", () => {
    expect(searchCommands("정정")[0].href).toBe("/corrections");
    expect(searchCommands("missile")[0].href).toBe("/missile-tracker");
    expect(searchCommands("호르무즈").map((h) => h.href)).toContain("/chokepoints");
    expect(searchCommands("출처와 한계")[0].href).toBe("/sources");
    expect(searchCommands("methodology")[0].href).toBe("/sources");
  });

  it("대소문자와 앞뒤 공백을 가리지 않는다", () => {
    expect(searchCommands("  CORRECTIONS ")[0].href).toBe("/corrections");
  });

  it("이름이 정확히 맞으면 부분만 맞은 것보다 앞에 온다", () => {
    const hits = searchCommands("기사 확인하기");
    expect(hits[0].href).toBe("/investigate");
    expect(hits[0].score).toBe(0);
  });

  it("사건 번호는 그 사건으로 가고, 앞에 «사건»을 붙여도 된다", () => {
    const id = "case_a1b2c3d4e5f6a7b8c9d0e1";
    expect(searchCommands(id)[0]).toMatchObject({ href: `/case/${id}`, score: 0 });
    expect(searchCommands(`사건 ${id}`)[0].href).toBe(`/case/${id}`);
    expect(searchCommands(`CASE ${id.toUpperCase()}`)[0].href).toBe(`/case/${id}`);
  });

  it("짧거나 형식이 다른 번호는 사건으로 보지 않는다", () => {
    expect(searchCommands("case_ab").some((h) => h.href.startsWith("/case/"))).toBe(false);
    expect(searchCommands("case_../etc/passwd").some((h) => h.href.startsWith("/case/"))).toBe(false);
  });

  it("맞는 것이 없으면 비운다", () => {
    expect(searchCommands("zzzzqqqq")).toEqual([]);
  });

  it("개수 상한을 지킨다", () => {
    expect(searchCommands("korea", 1)).toHaveLength(1);
  });

  it("모든 바로가기는 사이트 안 경로이고 id가 겹치지 않는다", () => {
    const ids = new Set(COMMAND_DEFS.map((d) => d.id));
    expect(ids.size).toBe(COMMAND_DEFS.length);
    for (const d of COMMAND_DEFS) expect(d.href.startsWith("/")).toBe(true);
  });
});
