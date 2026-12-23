import { describe, expect, it } from "vitest";
import { dropRepeatedImages, imageIdentity } from "@/lib/news/imageRepeat";

const item = (n: number, source: string, imageUrl?: string) => ({ link: `https://${source}.com/a${n}`, source, imageUrl });

describe("같은 매체가 되풀이하는 그림", () => {
  it("같은 그림의 크기·쿼리 차이는 같은 그림으로 센다", () => {
    expect(imageIdentity("https://www.ex.com/up/a-1024x683.jpg?w=1200")).toBe(imageIdentity("https://ex.com/up/a.jpg"));
  });

  it("한 매체의 서로 다른 기사 셋이 같은 그림을 쓰면 모두 뗀다", () => {
    const out = dropRepeatedImages([
      item(1, "wire", "https://ex.com/default-card.jpg"),
      item(2, "wire", "https://ex.com/default-card.jpg?x=1"),
      item(3, "wire", "https://ex.com/default-card-300x200.jpg"),
      item(4, "wire", "https://ex.com/real-photo.jpg"),
    ]);
    expect(out.map((i) => i.imageUrl)).toEqual([undefined, undefined, undefined, "https://ex.com/real-photo.jpg"]);
  });

  it("둘까지는 두고, 같은 기사가 두 번 들어와도 한 번으로 센다", () => {
    const two = dropRepeatedImages([item(1, "wire", "https://ex.com/p.jpg"), item(2, "wire", "https://ex.com/p.jpg")]);
    expect(two.every((i) => i.imageUrl)).toBe(true);
    const same = dropRepeatedImages([
      item(1, "wire", "https://ex.com/p.jpg"),
      item(1, "wire", "https://ex.com/p.jpg"),
      item(1, "wire", "https://ex.com/p.jpg"),
    ]);
    expect(same.every((i) => i.imageUrl)).toBe(true);
  });

  it("여러 매체가 같은 통신사 사진을 쓰는 것은 정상이라 떼지 않는다", () => {
    const out = dropRepeatedImages([
      item(1, "a", "https://ap.ex.com/photo.jpg"),
      item(2, "b", "https://ap.ex.com/photo.jpg"),
      item(3, "c", "https://ap.ex.com/photo.jpg"),
      item(4, "d", "https://ap.ex.com/photo.jpg"),
    ]);
    expect(out.every((i) => i.imageUrl)).toBe(true);
  });

  it("원본 배열은 바꾸지 않는다", () => {
    const input = [
      item(1, "wire", "https://ex.com/d.jpg"),
      item(2, "wire", "https://ex.com/d.jpg"),
      item(3, "wire", "https://ex.com/d.jpg"),
    ];
    dropRepeatedImages(input);
    expect(input.every((i) => i.imageUrl)).toBe(true);
  });
});
