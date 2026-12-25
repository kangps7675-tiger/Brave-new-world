// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmailDoneCopy } from "./EmailDoneCopy";

const render = (result?: string) => renderToStaticMarkup(createElement(EmailDoneCopy, { result }));

describe("EmailDoneCopy — 결과 문구", () => {
  it("result=error 면 확인을 마치지 못한 서버 오류 안내를 보여 준다", () => {
    const html = render("error");
    expect(html).toContain("일시적인 서버 오류로 확인을 마치지 못했습니다");
    expect(html).toContain("잠시 뒤 같은 링크를 다시 열어 주세요.");
    expect(html).not.toContain("링크가 유효하지 않습니다");
  });

  it("result=invalid 는 지금처럼 링크가 유효하지 않다는 문구다", () => {
    const html = render("invalid");
    expect(html).toContain("링크가 유효하지 않습니다");
    expect(html).toContain("이미 확인했거나 주소가 바뀌었을 수 있습니다.");
  });
});
