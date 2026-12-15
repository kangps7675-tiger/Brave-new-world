import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("./", import.meta.url);
const files = readdirSync(dir).filter((f) => /^Landing.*\.tsx$/.test(f));

/**
 * 어두운 바탕(#070809) 위의 글자는 대비 4.5:1이 필요하다. `text-cv-text/30`은 2.4:1이라
 * 읽히지 않는다. 글자색 투명도는 55% 아래로 내리지 않는다(55%에서 5.7:1).
 * 아이콘·번호 같은 장식만 예외이고, 그 줄은 `<Icon`이나 번호 변수로 알아본다.
 */
describe("랜딩 글자 대비", () => {
  it("읽는 글자는 text-cv-text/55 아래로 내려가지 않는다", () => {
    const bad: string[] = [];
    for (const f of files) {
      readFileSync(new URL(f, dir), "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (/<Icon|step\.n|mod\.no|group-open:rotate|card\.step|footLeft/.test(line)) return;
          if (/(?<![\w:-])text-cv-text\/(?:[0-4]\d|50)\b/.test(line)) bad.push(`${f}:${i + 1}`);
        });
    }
    expect(bad).toEqual([]);
  });
});
