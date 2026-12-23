import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  arrivalNoticeText,
  ARRIVAL_SETTLE_MS,
  DB_NOTICE_COOLDOWN_MS,
  getArrivalWatchState,
  increasedCounts,
  newArrivalItems,
  NEWS_TITLE_MAX,
  noteArrivalSnapshot,
  pickBannerArrival,
  resetArrivalWatch,
  type ArrivalItem,
} from "./arrivalWatch";
import { flashTone, getFlashAlertState, resetFlashAlert, type FlashMarketMove } from "./flashAlert";

const item = (id: string, title = `사건 ${id}`): ArrivalItem => ({
  id,
  title,
  lat: 26.5,
  lng: 56.2,
});

const counts = (adsb = 0, ais = 0, firms = 0) => ({ adsb, ais, firms });

describe("새로 도착한 속보 고르기", () => {
  it("기준선이 없으면 아무것도 새것이 아니다", () => {
    expect(newArrivalItems(null, [item("a")])).toEqual([]);
  });

  it("기준선에 없던 id만 앞에서부터 돌려준다", () => {
    const prev = new Set(["a"]);
    const added = newArrivalItems(prev, [item("c"), item("b"), item("a")]);
    expect(added.map((x) => x.id)).toEqual(["c", "b"]);
  });

  it("한 줄에 담는 수를 넘기지 않는다", () => {
    const added = newArrivalItems(null, [], 2);
    expect(added).toEqual([]);
    const many = newArrivalItems(new Set(), [item("a"), item("b"), item("c"), item("d")]);
    expect(many).toHaveLength(3);
  });
});

describe("늘어난 수 세기", () => {
  it("기준선이 없으면 세지 않는다", () => {
    expect(increasedCounts(null, counts(10, 10, 10))).toBeNull();
  });

  it("늘어난 만큼만 남기고 줄어든 채널은 0으로 둔다", () => {
    expect(increasedCounts(counts(10, 20, 30), counts(24, 17, 33))).toEqual({
      adsb: 14,
      ais: 0,
      firms: 3,
    });
  });

  it("그대로면 null — 지도에 아무 일도 없었다", () => {
    expect(increasedCounts(counts(10, 20, 30), counts(10, 20, 30))).toBeNull();
  });
});

describe("도착 한 줄", () => {
  /** 기준선을 세우는 시각 — 여기서 12초가 지나야 도착으로 읽는다 */
  const BASE = 1_000;
  const afterSettle = BASE + ARRIVAL_SETTLE_MS;

  beforeEach(() => {
    resetArrivalWatch();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetArrivalWatch();
  });

  it("첫 화면은 기준선일 뿐 — 소리도 한 줄도 없다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts(120, 200, 40) }, BASE);
    expect(getArrivalWatchState().notice).toBeNull();
    // 기준선 뒤에 같은 목록이 다시 와도 조용하다
    noteArrivalSnapshot({ news: [item("a")], db: counts(120, 200, 40) }, afterSettle);
    expect(getArrivalWatchState().notice).toBeNull();
  });

  it("아직 아무것도 없는 화면은 기준선이 아니다 — 첫 데이터로 세운다", () => {
    noteArrivalSnapshot({ news: [], db: counts() }, BASE);
    // 빈 화면을 기준선으로 삼았다면 이 첫 목록이 전부 "새 속보"가 된다
    noteArrivalSnapshot({ news: [item("a"), item("b")], db: counts() }, afterSettle);
    expect(getArrivalWatchState().notice).toBeNull();
  });

  it("부팅 직후 첫 물결은 조용히 넘긴다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts(100, 200, 30) }, BASE);
    // 기준선을 세운 뒤 12초 안에 채워지는 목록은 알림이 아니다
    noteArrivalSnapshot({ news: [item("b"), item("a")], db: counts(140, 260, 44) }, BASE + 5_000);
    expect(getArrivalWatchState().notice).toBeNull();
  });

  it("새 속보가 들어오면 제목과 좌표를 들고 한 줄이 선다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot({ news: [item("b", "호르무즈 해협 통항 중단"), item("a")], db: counts() }, afterSettle);
    const notice = getArrivalWatchState().notice;
    expect(notice?.kind).toBe("news");
    if (notice?.kind !== "news") throw new Error("news notice expected");
    expect(notice.items).toHaveLength(1);
    expect(notice.items[0]).toMatchObject({ id: "b", title: "호르무즈 해협 통항 중단", lat: 26.5 });
  });

  it("속보가 한꺼번에 여러 건이면 최대 세 건까지만 담는다", () => {
    noteArrivalSnapshot({ news: [item("seed")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [item("a"), item("b"), item("c"), item("d"), item("seed")], db: counts() },
      afterSettle,
    );
    const notice = getArrivalWatchState().notice;
    if (notice?.kind !== "news") throw new Error("news notice expected");
    expect(notice.items).toHaveLength(3);
  });

  it("데이터가 늘면 늘어난 채널만 적는다", () => {
    noteArrivalSnapshot({ news: [], db: counts(100, 200, 30) }, BASE);
    noteArrivalSnapshot({ news: [], db: counts(114, 200, 33) }, afterSettle);
    const notice = getArrivalWatchState().notice;
    expect(notice).toMatchObject({ kind: "db", counts: { adsb: 14, ais: 0, firms: 3 } });
  });

  it("폴링이 몇 초마다 돌아도 한 줄은 9초에 한 번만 — 소리도 같이 쉰다", () => {
    noteArrivalSnapshot({ news: [], db: counts(100, 200, 30) }, BASE);
    noteArrivalSnapshot({ news: [], db: counts(104, 200, 30) }, afterSettle);
    expect(getArrivalWatchState().notice?.kind).toBe("db");

    // 쿨다운 안 — 수는 늘었지만 조용하다 (3초가 지나 앞의 한 줄도 지워진 뒤다)
    noteArrivalSnapshot({ news: [], db: counts(120, 200, 30) }, afterSettle + 5_000);
    expect(getArrivalWatchState().notice).toBeNull();

    // 쿨다운이 지나면 다시
    noteArrivalSnapshot({ news: [], db: counts(130, 200, 30) }, afterSettle + DB_NOTICE_COOLDOWN_MS);
    expect(getArrivalWatchState().notice?.kind).toBe("db");
  });

  it("수가 줄었을 때는 아무 일도 없다", () => {
    noteArrivalSnapshot({ news: [], db: counts(200, 200, 30) }, BASE);
    noteArrivalSnapshot({ news: [], db: counts(150, 190, 12) }, afterSettle);
    expect(getArrivalWatchState().notice).toBeNull();
  });

  it("속보와 데이터가 같은 순간에 와도 한 줄만 — 속보가 이긴다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts(100, 200, 30) }, BASE);
    noteArrivalSnapshot({ news: [item("b", "새 소식"), item("a")], db: counts(110, 200, 30) }, afterSettle);
    expect(getArrivalWatchState().notice?.kind).toBe("news");
  });

  it("3초가 지나면 한 줄이 스스로 사라진다", () => {
    vi.useFakeTimers();
    noteArrivalSnapshot({ news: [], db: counts(100, 200, 30) }, BASE);
    noteArrivalSnapshot({ news: [], db: counts(110, 200, 30) }, afterSettle);
    expect(getArrivalWatchState().notice).not.toBeNull();
    vi.advanceTimersByTime(2_999);
    expect(getArrivalWatchState().notice).not.toBeNull();
    vi.advanceTimersByTime(2);
    expect(getArrivalWatchState().notice).toBeNull();
  });
});

describe("도착 한 줄 문구", () => {
  it("한국어 — 속보는 제목, 데이터는 채널별 증가", () => {
    expect(
      arrivalNoticeText({ kind: "news", at: 0, items: [item("a", "호르무즈 통항 중단")] }, "ko"),
    ).toBe("새 속보 · 호르무즈 통항 중단");
    expect(
      arrivalNoticeText(
        { kind: "db", at: 0, counts: { adsb: 14, ais: 0, firms: 3 } },
        "ko",
      ),
    ).toBe("+14 항공기 · +3 열점");
  });

  it("영어", () => {
    expect(
      arrivalNoticeText({ kind: "news", at: 0, items: [item("a", "Hormuz transit halted")] }, "en"),
    ).toBe("New: Hormuz transit halted");
    expect(
      arrivalNoticeText({ kind: "db", at: 0, counts: { adsb: 14, ais: 2, firms: 0 } }, "en"),
    ).toBe("+14 aircraft · +2 vessels");
  });

  it("여러 건이면 첫 제목 뒤에 나머지 수를 붙인다", () => {
    const text = arrivalNoticeText(
      { kind: "news", at: 0, items: [item("a", "첫 소식"), item("b"), item("c")] },
      "ko",
    );
    expect(text).toBe("새 속보 · 첫 소식 외 2건");
  });

  it("긴 제목은 한 줄에 맞게 자른다", () => {
    const long = "가".repeat(80);
    const text = arrivalNoticeText({ kind: "news", at: 0, items: [item("a", long)] }, "ko");
    expect(text).toBe(`새 속보 · ${long.slice(0, NEWS_TITLE_MAX - 1).trimEnd()}…`);
    expect(text.endsWith("…")).toBe(true);
  });
});

describe("속보 도착 → 화면 번쩍임", () => {
  const BASE = 1_000;
  const afterSettle = BASE + ARRIVAL_SETTLE_MS;

  beforeEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  afterEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  it("기준선을 세우는 첫 화면에서는 배너도 테두리도 없다 — 첫 화면은 도착이 아니다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts(100, 200, 30) }, BASE);
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
  });

  it("새 속보가 오면 위쪽 배너가 제목·발행처·좌표를 들고 선다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "b",
            title: "호르무즈 통항 중단",
            lat: 26.5,
            lng: 56.2,
            source: "Reuters",
            category: "strike" as const,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.kind).toBe("breaking");
    expect(banner?.title).toBe("호르무즈 통항 중단");
    expect(banner?.source).toBe("Reuters");
    expect(banner?.category).toBe("strike");
    expect(banner?.lat).toBe(26.5);
    expect(getFlashAlertState().edge?.kind).toBe("breaking");
  });

  it("배너에 원본 속보 id·원문 주소·발행 시각을 함께 싣는다 — 누르면 사건 파일을 찾을 단서", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "news-42",
            title: "호르무즈 통항 중단",
            lat: 26.5,
            lng: 56.2,
            source: "Reuters",
            category: "strike" as const,
            url: "https://example.com/story",
            publishedAt: "2026-12-18T20:00:00.000Z",
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.newsId).toBe("news-42");
    expect(banner?.url).toBe("https://example.com/story");
    expect(banner?.publishedAt).toBe("2026-12-18T20:00:00.000Z");
  });

  it("추정 좌표가 속보 내용과 다르면 내용에서 찾은 곳으로 날아갈 좌표를 맞춘다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "b",
            title: "키이우에 미사일 공습",
            text: "키이우에 미사일 공습 — 서울에서 작성된 기사",
            // 머리말 지명(서울)에서 잘못 붙은 좌표
            lat: 37.5665,
            lng: 126.978,
            coordsFromSource: false,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.lat).toBeCloseTo(50.45, 1);
    expect(banner?.lng).toBeCloseTo(30.52, 1);
  });

  it("출처가 직접 준 좌표는 내용이 다르게 읽혀도 그대로 둔다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "b",
            title: "키이우에 미사일 공습",
            lat: 49.99,
            lng: 36.23,
            coordsFromSource: true,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.lat).toBe(49.99);
    expect(banner?.lng).toBe(36.23);
  });

  it("데이터 수만 늘었을 때는 화면이 번쩍이지 않는다 — 지도가 움직인 것은 소식이 아니다", () => {
    noteArrivalSnapshot({ news: [], db: counts(100, 200, 30) }, BASE);
    noteArrivalSnapshot({ news: [], db: counts(120, 200, 30) }, afterSettle);
    expect(getArrivalWatchState().notice?.kind).toBe("db");
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
  });

  it("예측 마켓이 걸린 속보는 마켓 값을 들고 선다 — 배너 둘째 줄", () => {
    const move: FlashMarketMove = {
      question: "호르무즈 해협 봉쇄",
      probability: 0.42,
      change: 0.14,
      url: "https://polymarket.com/event/hormuz",
    };
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [item("b", "호르무즈 해협서 유조선 피격, 선원 2명 사망"), item("a")],
        db: counts(),
        marketFor: (candidate) => (candidate.id === "b" ? move : null),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.title).toBe("호르무즈 해협서 유조선 피격, 선원 2명 사망");
    expect(banner?.market).toEqual(move);
  });

  it("마켓 목록을 아직 못 받았으면 시장 줄 없이 선다 — 짝을 지어내지 않는다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot({ news: [item("b", "호르무즈 해협서 유조선 피격, 선원 2명 사망"), item("a")], db: counts() }, afterSettle);
    expect(getFlashAlertState().banner?.title).toBe("호르무즈 해협서 유조선 피격, 선원 2명 사망");
    expect(getFlashAlertState().banner?.market).toBeNull();
  });

  it("시황 기사만 들어왔으면 배너도 테두리도 세우지 않는다 — 다우가 배너를 차지하지 않는다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [item("b", "Dow Jones falls 320 points as Treasury yields climb"), item("a")], db: counts() },
      afterSettle,
    );
    expect(getArrivalWatchState().notice?.kind).toBe("news");
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
  });

  it("시황 기사와 지정학 속보가 같이 오면 지정학 속보가 배너로 간다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          item("stock", "Nvidia earnings beat estimates as data center revenue jumps"),
          item("geo", "이란, 호르무즈 해협서 유조선 피격"),
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    expect(getFlashAlertState().banner?.title).toBe("이란, 호르무즈 해협서 유조선 피격");
  });

  it("봉쇄·쿠데타 같은 기존 중요 지정학 속보는 그대로 위쪽 배너를 세운다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          item("b", "이란, 호르무즈 해협 봉쇄 선언"),
          item("c", "Military coup underway in capital, president detained"),
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    expect(getArrivalWatchState().notice?.kind).toBe("news");
    expect(getFlashAlertState().banner?.title).toBe("이란, 호르무즈 해협 봉쇄 선언");
    expect(getFlashAlertState().edge).not.toBeNull();
  });

  it("같은 순간에 봉쇄·쿠데타와 전선 진격·후퇴·반격이 오면 전선 기동이 배너로 간다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          item("blockade", "이란, 호르무즈 해협 봉쇄 선언"),
          item("counter", "우크라이나군 반격 개시"),
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    expect(getFlashAlertState().banner?.title).toBe("우크라이나군 반격 개시");
    expect(getFlashAlertState().edge?.kind).toBe("breaking");
  });

  it("같은 순간에 탄도미사일 발사와 전선 타격이 오면 전선 타격이 배너로 간다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          item("dprk", "북한, 동해로 탄도미사일 발사"),
          item("hit", "키이우에 미사일 공습으로 5명 사망"),
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    expect(getFlashAlertState().banner?.title).toBe("키이우에 미사일 공습으로 5명 사망");
  });
});

describe("배너에 세울 한 건 고르기", () => {
  const move: FlashMarketMove = { question: "호르무즈 봉쇄", probability: 0.42, change: 0.14, url: null };

  it("예측 마켓과 걸린 글이 같은 순간의 다른 속보를 이긴다", () => {
    const picked = pickBannerArrival(
      [item("a", "하르키우 드론 공습으로 2명 사망"), item("b", "키이우에 미사일 공습으로 5명 사망")],
      (candidate) => (candidate.id === "b" ? move : null),
    );
    expect(picked?.item.id).toBe("b");
    expect(picked?.market).toEqual(move);
  });

  it("전선의 실제 타격이 북한 탄도미사일 발사·거시 속보보다 먼저다", () => {
    expect(
      pickBannerArrival([
        item("dprk", "북한, 동해로 탄도미사일 발사"),
        item("strike", "키이우에 미사일 공습으로 5명 사망"),
      ])?.item.id,
    ).toBe("strike");
    expect(
      pickBannerArrival([
        item("macro", "Fed cuts interest rates by 25 basis points"),
        item("strike", "러시아군, 하르키우 대규모 포격으로 민간인 피해"),
      ])?.item.id,
    ).toBe("strike");
  });

  it("중요 지정학 속보(봉쇄·교리·신무기·쿠데타)는 그대로 경보 후보(3)다", () => {
    expect(pickBannerArrival([item("blockade", "이란, 호르무즈 해협 봉쇄 선언")])?.item.id).toBe("blockade");
    expect(
      pickBannerArrival([item("doctrine", "Russia revises nuclear doctrine, lowers threshold for use")])?.item.id,
    ).toBe("doctrine");
    expect(pickBannerArrival([item("weapons", "한국, 신형 전투기 실전 배치")])?.item.id).toBe("weapons");
    expect(pickBannerArrival([item("coup", "대통령, 비상계엄 선포")])?.item.id).toBe("coup");
  });

  it("전선 전투·기동(4)은 봉쇄·교리·신무기·쿠데타(3)보다 먼저 배너로 간다", () => {
    const important: ArrivalItem[] = [
      item("blockade", "이란, 호르무즈 해협 봉쇄 선언"),
      item("doctrine", "Russia revises nuclear doctrine, lowers threshold for use"),
      item("weapons", "한국, 신형 전투기 실전 배치"),
      item("coup", "대통령, 비상계엄 선포"),
    ];
    for (const [id, title] of [
      ["advance", "러시아군, 쿠르스크로 진격"],
      ["retreat", "러시아군 전선 후퇴"],
      ["counter", "우크라이나군 반격 개시"],
      ["drone", "키이우에 드론 공격으로 2명 사망"],
      ["bombing", "Russian bombing destroys hospital in Sumy"],
      ["assault", "Russian assault on Avdiivka repelled"],
    ] as const) {
      expect(pickBannerArrival([...important, item(id, title)])?.item.id).toBe(id);
    }
  });

  it("전선(front) 속보도 본문에 실제 타격이 있으면 후보가 된다", () => {
    const front: ArrivalItem = {
      ...item("f", "전선 상황"),
      text: "아브디이우카 인근에서 포격으로 2명 사망",
      category: "front",
    };
    expect(pickBannerArrival([front])?.item.id).toBe("f");
    expect(pickBannerArrival([{ ...front, text: "훈련이 이어지고 있다" }])).toBeNull();
  });

  it("걸린 글이 없으면 맨 앞의 지정학 속보 하나", () => {
    const picked = pickBannerArrival([item("a", "키이우에 미사일 공습으로 5명 사망"), item("b", "하르키우 드론 공습으로 2명 사망")]);
    expect(picked?.item.id).toBe("a");
    expect(picked?.market).toBeNull();
  });

  it("전부 시황 기사면 null — 그때는 배너를 세우지 않는다", () => {
    expect(
      pickBannerArrival([
        item("a", "S&P 500 closes at record high"),
        item("b", "US producer prices rise 0.4% in November"),
      ]),
    ).toBeNull();
  });

  it("빈 목록은 null", () => {
    expect(pickBannerArrival([])).toBeNull();
  });
});

describe("위쪽 가운데 경보는 큰 것만, 큰 것부터", () => {
  const BASE = 1_000;
  const afterSettle = BASE + ARRIVAL_SETTLE_MS;

  beforeEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });
  afterEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  it("외교·훈련처럼 경보까지는 아닌 속보는 한 줄 알림만 뜨고 위쪽 경보는 없다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [item("b", "미국과 중국, 무역 협상 재개에 합의"), item("c", "한미 연합 훈련 시작"), item("a")],
        db: counts(),
      },
      afterSettle,
    );
    expect(getArrivalWatchState().notice?.kind).toBe("news");
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
  });

  it("같은 순간에 여러 건이 오면 더 큰 사건이 경보가 된다", () => {
    const picked = pickBannerArrival([
      item("a", "한미 연합 훈련 시작"),
      item("b", "이란, 호르무즈 해협 봉쇄 선언"),
      item("c", "키이우에 미사일 공습으로 5명 사망"),
    ]);
    expect(picked?.item.id).toBe("c");
  });

  it("심각도가 같으면 예측 마켓과 걸린 글이 먼저다", () => {
    const move: FlashMarketMove = { question: "키이우", probability: 0.3, change: 0.1, url: null };
    const picked = pickBannerArrival(
      [item("a", "하르키우 드론 공습으로 2명 사망"), item("b", "키이우에 미사일 공습으로 5명 사망")],
      (c) => (c.id === "b" ? move : null),
    );
    expect(picked?.item.id).toBe("b");
  });

  it("거시경제 큰 속보는 시황 필터에 걸리지 않고 경보 후보가 된다", () => {
    const picked = pickBannerArrival([item("a", "Fed cuts interest rates by 25 basis points")]);
    expect(picked?.item.id).toBe("a");
    expect(pickBannerArrival([item("b", "Dow Jones falls 320 points as Treasury yields climb")])).toBeNull();
  });

  it("경보 후보가 하나도 없으면 null", () => {
    expect(pickBannerArrival([item("a", "한미 연합 훈련 시작"), item("b", "G20 정상회의 개막")])).toBeNull();
  });
});

describe("국책·전략 인프라 투자 도착 → 금색(gold) 배너", () => {
  const BASE = 1_000;
  const afterSettle = BASE + ARRIVAL_SETTLE_MS;

  beforeEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  afterEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  it("AI 데이터센터 착공 속보는 분류가 capex로 바뀌고 금색 톤으로 선다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "b",
            title: "Meta breaks ground on $2 billion AI data center in Louisiana",
            lat: 30.5,
            lng: -91.2,
            source: "Reuters",
            category: "flash" as const,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.kind).toBe("breaking");
    expect(banner?.category).toBe("capex");
    expect(flashTone(banner!)).toBe("gold");
    expect(getFlashAlertState().edge?.category).toBe("capex");
    expect(flashTone(getFlashAlertState().edge!)).toBe("gold");
  });

  it("CHIPS Act 보조금·국부펀드 계약·원전 수주도 금색 배너로 선다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          item("b", "Commerce awards Micron $6.1 billion under CHIPS Act"),
          item("c", "두산에너빌리티, 체코 원전 24조원 수주"),
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.category).toBe("capex");
    expect(flashTone(banner!)).toBe("gold");
    expect([
      "Commerce awards Micron $6.1 billion under CHIPS Act",
      "두산에너빌리티, 체코 원전 24조원 수주",
    ]).toContain(banner?.title);
  });

  it("주가 기사 모양이어도 확정된 대형 투자가 제목에 있으면 시황 필터를 통과해 금색으로 선다", () => {
    // isFinanceOnlyBannerItem은 «stock» + «jumps» 때문에 시황으로 보지만, 커밋 $80B는 사건이다
    const title = "Nvidia stock jumps after committing $80 billion to AI data centers";
    const picked = pickBannerArrival([item("a", title)]);
    expect(picked?.item.id).toBe("a");

    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [{ id: "b", title, lat: 37.3, lng: -121.9, source: "CNBC" }, item("a")], db: counts() },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.category).toBe("capex");
    expect(flashTone(banner!)).toBe("gold");
  });

  it("루머·검토·전망과 주가 반응 기사는 금색 배너로 서지 않는다", () => {
    const rumored = [
      "Samsung may build $10 billion chip plant in Texas",
      "EU considering $5 billion CHIPS Act subsidy",
      "PIF in talks to invest $50 billion in AI data centers",
      "정부, AI 데이터센터 10조원 투자 검토 중",
      "국내 반도체 보조금 5조원 전망",
      "Chip stocks surge on CHIPS Act optimism",
      "반도체주 급등… CHIPS Act 수혜 기대감",
    ];
    for (const title of rumored) {
      expect(pickBannerArrival([item("x", title)])).toBeNull();
    }
  });

  it("분류가 «타격»인 속보는 capex 판별이 걸려도 타격 분류를 유지한다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "b",
            title: "Russian missile strike hits $10 billion semiconductor plant in Kyiv",
            lat: 50.45,
            lng: 30.52,
            source: "Reuters",
            category: "strike" as const,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.category).toBe("strike");
    expect(flashTone(banner!)).toBe("breaking");
  });
});

describe("글로벌 탄도미사일·ICBM 발사 도착 → ballistic_icbm 배너", () => {
  const BASE = 1_000;
  const afterSettle = BASE + ARRIVAL_SETTLE_MS;

  beforeEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  afterEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
  });

  it("공식 국방부·군 발표는 ballistic_icbm 분류로 서고, 단독·미검증 보도는 배너를 세우지 않는다", () => {
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);

    // 미검증 단독 보도 — 배너·번쩍임 없음
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "solo-1",
            title: "Russia test-fires Yars ICBM from Plesetsk",
            lat: 62.9,
            lng: 40.5,
            source: "Some Blog",
            category: "flash" as const,
            verdict: "solo" as const,
            tier1Confirmed: false,
            independentCount: 1,
            trustTier: 2,
            outletVetted: false,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    expect(getFlashAlertState().banner).toBeNull();

    resetArrivalWatch();
    resetFlashAlert();
    noteArrivalSnapshot({ news: [item("a")], db: counts() }, BASE);

    // 공식 국방부 발표 — ballistic_icbm 배너
    noteArrivalSnapshot(
      {
        news: [
          {
            id: "official-1",
            title: "Russia test-fires Yars ICBM from Plesetsk",
            lat: 62.9,
            lng: 40.5,
            source: "Russian Ministry of Defence",
            category: "flash" as const,
            verdict: "nodata" as const,
            tier1Confirmed: false,
            independentCount: 0,
            trustTier: 3,
            outletVetted: true,
          },
          item("a"),
        ],
        db: counts(),
      },
      afterSettle,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.category).toBe("ballistic_icbm");
    expect(flashTone(banner!)).toBe("breaking");
    expect(getFlashAlertState().edge?.category).toBe("ballistic_icbm");
  });
});
