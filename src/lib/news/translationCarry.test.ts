import { describe, expect, it } from "vitest";
import { carryKoreanTranslations } from "@/lib/news/translationCarry";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

function item(over: Partial<NewsStreamItem>): NewsStreamItem {
  return {
    id: "n1",
    title: "Russian region warns of internet outages",
    link: "https://meduza.io/a",
    source: "Meduza",
    pubDate: new Date().toUTCString(),
    theater: "russia-ukraine",
    trustTier: 1,
    outletVetted: true,
    feedTopic: "defense",
    summary: "Residents could face restrictions.",
    ...over,
  };
}

function payload(verified: NewsStreamItem[]): NewsStreamPayload {
  return {
    fetchedAt: new Date().toISOString(),
    hero: null,
    flashHeroes: [],
    verified,
    stateMedia: [],
    stats: { total: verified.length, tier1: 0, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
  };
}

describe("carryKoreanTranslations (15차 점검: 사본마다 번역이 빠짐)", () => {
  const prev = payload([item({ titleKo: "러시아 지역, 인터넷 중단 경고", bodyKo: "주민들은 제한을 받을 수 있다." })]);

  it("주소와 제목이 같은 글은 앞 사본 번역을 이어 쓴다", () => {
    const out = carryKoreanTranslations(payload([item({})]), [prev]);
    expect(out.verified[0]!.titleKo).toBe("러시아 지역, 인터넷 중단 경고");
    expect(out.verified[0]!.bodyKo).toBe("주민들은 제한을 받을 수 있다.");
  });

  it("제목이 바뀌었으면 잇지 않고, 요약이 바뀌었으면 본문 번역은 잇지 않는다", () => {
    expect(carryKoreanTranslations(payload([item({ title: "Updated title" })]), [prev]).verified[0]!.titleKo).toBeUndefined();
    const out = carryKoreanTranslations(payload([item({ summary: "New summary" })]), [prev]);
    expect(out.verified[0]!.titleKo).toBe("러시아 지역, 인터넷 중단 경고");
    expect(out.verified[0]!.bodyKo).toBeUndefined();
  });

  it("이미 한글 번역이 있으면 그대로 둔다", () => {
    const out = carryKoreanTranslations(payload([item({ titleKo: "새 번역" })]), [prev]);
    expect(out.verified[0]!.titleKo).toBe("새 번역");
  });

  it("18차 점검: 뜻이 뒤집힌 번역은 이어 쓰지 않는다", () => {
    const oil = { title: "Oil Holds Surge as Pick-Up in Vessel Attacks Endangers Supplies", link: "https://b.com/oil", summary: undefined };
    const before = payload([item({ ...oil, titleKo: "선박 공격 증가로 석유 공급 급증 유지" })]);
    const out = carryKoreanTranslations(payload([item({ ...oil })]), [before]);
    expect(out.verified[0]!.titleKo).toBeUndefined();
  });

  it("20차 점검: 「ahead of」가 「…보다」로 남은 본문은 이어 쓰지 않는다", () => {
    const fut = { title: "Treasuries Steady", link: "https://b.com/t", summary: "Treasuries held steady ahead of inflation data." };
    const before = payload([item({ ...fut, titleKo: "국채 안정", bodyKo: "국채는 인플레이션 데이터보다 앞서 안정세를 유지했다." })]);
    const out = carryKoreanTranslations(payload([item({ ...fut })]), [before]);
    expect(out.verified[0]!.titleKo).toBe("국채 안정");
    expect(out.verified[0]!.bodyKo).toBeUndefined();
  });
});
