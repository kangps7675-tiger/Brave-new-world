import { describe, expect, it } from "vitest";
import { findRelatedPhoto, photoSubjectMatches, subjectTerms } from "@/lib/news/relatedPhoto";
import type { NewsStreamItem } from "@/lib/news/types";

const now = Date.parse("2026-10-22T12:00:00Z");
const item = (o: Partial<NewsStreamItem>): NewsStreamItem =>
  ({
    id: "1", title: "", link: "https://ex.com/a", source: "Reuters", pubDate: "2026-10-22T10:00:00Z",
    theater: "ukraine", trustTier: 1, imageUrl: "https://ex.com/a.jpg", ...o,
  }) as NewsStreamItem;

function sharedCount(a: string, b: string): number {
  const A = subjectTerms(a);
  const B = subjectTerms(b);
  let n = 0;
  for (const t of A) if (B.has(t)) n += 1;
  return n;
}

describe("findRelatedPhoto", () => {
  it("같은 사건 기사의 사진과 레퍼런스를 돌려준다", () => {
    const r = findRelatedPhoto(
      { text: "Drone struck Odesa port terminal, fire reported", at: now },
      [item({ title: "Fire at Odesa port terminal after drone raid" })],
    );
    expect(r?.articleUrl).toBe("https://ex.com/a");
    expect(r?.outlet).toBe("Reuters");
  });

  it("겹치는 단어가 1개뿐이면 붙이지 않는다", () => {
    expect(
      findRelatedPhoto({ text: "Drone struck Odesa terminal", at: now }, [item({ title: "Odesa weather forecast" })]),
    ).toBeNull();
  });

  it("흔한 낱말 두 개만 겹치는 다른 사건은 붙이지 않는다", () => {
    const event = "Russian drone strike hit Odesa port grain terminal overnight";
    const other = "Odesa grain harvest forecast rises after rain";
    // 낱말은 두 개(odesa, grain) 겹치지만 그걸로 같은 사건이라 하지 않는다
    expect(sharedCount(event, other)).toBe(2);
    expect(
      findRelatedPhoto({ text: event, at: now }, [item({ title: other })]),
    ).toBeNull();
  });

  it("전선이 다른 기사는 낱말이 여러 개 겹쳐도 붙이지 않는다", () => {
    const event = "Russia drone hits Odesa port terminal, grain exports halted";
    const other = "Grain export terminal shut at Israeli port after drone alert";
    // 핵심어는 다섯 개나 겹친다 — 그런데 우크라이나 전선과 중동 전선은 다른 사안이다
    expect(sharedCount(event, other)).toBeGreaterThanOrEqual(3);
    expect(photoSubjectMatches(event, other)).toBe(false);
    expect(findRelatedPhoto({ text: event, at: now }, [item({ title: other })])).toBeNull();
  });

  it("로고·기본 배너·벡터 이미지는 사진으로 쓰지 않는다", () => {
    const title = "Fire at Odesa port terminal after drone raid";
    const text = "Drone struck Odesa port terminal, fire reported";
    for (const imageUrl of [
      "https://ex.com/logo.png",
      "https://ex.com/assets/img/og-default.jpg",
      "https://ex.com/static/banner.svg",
      "https://ex.com/favicon.ico",
      "https://media.gettyimages.com/id/123/photo/odesa.jpg?s=612x612",
      "https://imagery.ex.com/odesa.jpg?watermark=1",
    ]) {
      expect(findRelatedPhoto({ text, at: now }, [item({ title, imageUrl })]), imageUrl).toBeNull();
    }
  });

  it("워터마크가 박힌 스톡 미리보기 대신 같은 사건의 정상 기사 사진을 고른다", () => {
    const title = "Fire at Odesa port terminal after drone raid";
    const text = "Drone struck Odesa port terminal, fire reported";
    const r = findRelatedPhoto({ text, at: now }, [
      item({ id: "getty", title, imageUrl: "https://media.gettyimages.com/id/1/photo/odesa.jpg" }),
      item({ id: "own", title, link: "https://ex.com/own", imageUrl: "https://cdn.ex.com/odesa-fire.jpg" }),
    ]);
    expect(r?.imageUrl).toBe("https://cdn.ex.com/odesa-fire.jpg");
  });

  it("같은 사건·같은 전선의 기사 사진은 통과시킨다", () => {
    const r = findRelatedPhoto(
      { text: "Houthi missile hit container ship in the Red Sea off Hodeidah", at: now },
      [item({ title: "Houthi missile damages container ship in Red Sea near Hodeidah", imageUrl: "https://cdn.ex.com/red-sea.jpg" })],
    );
    expect(r?.imageUrl).toBe("https://cdn.ex.com/red-sea.jpg");
    expect(r?.articleAt).toBe(Date.parse("2026-10-22T10:00:00Z"));
  });

  it("번역문만 있는 속보도 원문 영어 제목이 함께 오면 맞출 수 있다", () => {
    const r = findRelatedPhoto(
      { text: "러시아 드론이 오데사 항구 터미널을 때려 화재 Russia drone hit Odesa port terminal", at: now },
      [item({ title: "Fire at Odesa port terminal after drone raid" })],
    );
    expect(r?.imageUrl).toBe("https://ex.com/a.jpg");
  });

  it("48시간 넘게 차이 나면 제외", () => {
    expect(
      findRelatedPhoto({ text: "Odesa port terminal fire", at: now }, [
        item({ title: "Odesa port terminal fire", pubDate: "2026-10-18T10:00:00Z" }),
      ]),
    ).toBeNull();
  });

  it("사진이나 링크가 없으면 제외 (레퍼런스 필수)", () => {
    expect(
      findRelatedPhoto({ text: "Odesa port terminal fire", at: now }, [
        item({ title: "Odesa port terminal fire", link: "" }),
        item({ title: "Odesa port terminal fire", imageUrl: undefined }),
      ]),
    ).toBeNull();
  });

  it("날짜를 모르는 기사는 같은 시기라고 말할 수 없어 붙이지 않는다", () => {
    expect(
      findRelatedPhoto({ text: "Odesa port terminal fire", at: now }, [
        item({ title: "Odesa port terminal fire", pubDate: "" }),
      ]),
    ).toBeNull();
  });
});
