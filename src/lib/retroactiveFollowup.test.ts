import { describe, expect, it } from "vitest";
import {
  RETRO_COPY,
  RETRO_FOLLOWUP_TTL_MS,
  adsbEmergencyEntry,
  buildRetroInsight,
  composeRetroPushMessage,
  energyAnomalyEntry,
  enqueueRetroSignal,
  firmsHotspotEntry,
  formatRetroDistanceKm,
  formatRetroGap,
  formatRetroNewsSource,
  formatRetroSignalLine,
  hasRelatedNewsAtSignal,
  hasRetroEventKeyword,
  marketFollowupEntry,
  matchRetroEventKeyword,
  parseRetroQueueJson,
  pruneRetroQueue,
  isRetroMatchVerified,
  isRetroNewsVerified,
  retroFollowupMatch,
  retroRelationOf,
  scanRetroFollowups,
  ukmtoIncidentEntry,
  type RetroFollowupEntry,
  type RetroNewsItem,
} from "@/lib/retroactiveFollowup";

const NOW = Date.parse("2026-12-19T13:30:00Z");
const MIN = 60_000;
const HOUR = 3_600_000;

function news(over: Partial<RetroNewsItem> & { id: string; title: string; text?: string }): RetroNewsItem {
  return {
    text: over.text ?? over.title,
    at: NOW + 30 * MIN,
    source: "Reuters",
    url: `https://news.test/${over.id}`,
    lat: null,
    lng: null,
    publishedAt: new Date(over.at ?? NOW + 30 * MIN).toISOString(),
    // 기본은 검증된 후속 속보 — 미검증 게이트 테스트는 이 값을 일부러 덮는다
    verdict: "confirmed",
    tier1Confirmed: true,
    independentCount: 2,
    trustTier: 1,
    outletVetted: true,
    ...over,
  };
}

const HORMUZ_MARKET = {
  id: "m-hormuz",
  question: "Strait of Hormuz closure by December 31?",
  eventTitle: "Strait of Hormuz closure",
  tags: "Iran, Strait of Hormuz",
  url: "https://polymarket.com/event/hormuz",
  focus: { lat: 26.6, lng: 56.3 },
};

function marketEntry() {
  return marketFollowupEntry({
    market: HORMUZ_MARKET,
    direction: "spike",
    delta: 0.082,
    at: NOW,
  });
}

const AMUAY = {
  id: "thermal:amuay:firms-1",
  kind: "thermal" as const,
  facilityId: "amuay",
  facilityNameKo: "아무아이 정유",
  facilityName: "Amuay refinery",
  facilityType: "refinery",
  countryCode: "VE",
  severity: "warning" as const,
  magnitudeOrFrp: 36.7,
  distanceKm: 4.2,
  lat: 11.74,
  lng: -70.2,
  eventLat: 11.75,
  eventLng: -70.21,
  occurredAt: "2026-12-19T12:00:00Z",
  sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@-70.210,11.750,8z",
};

describe("후속 교차확인 문구 — 인과를 단정하지 않는다", () => {
  it("관계 표기에 «가능성»과 «미확인»이 드러난다 (한·영)", () => {
    expect(RETRO_COPY.relation.signal_followup.ko).toContain("연관 가능성");
    expect(RETRO_COPY.relation.signal_followup.ko).toContain("미확인");
    expect(RETRO_COPY.relation.signal_followup.en).toContain("Possible link (unconfirmed)");
    expect(RETRO_COPY.relation.same_area.ko).toContain("직접 인과는 아직 확인되지 않음");
    expect(RETRO_COPY.relation.same_area.en).toContain("direct cause not confirmed");
    expect(RETRO_COPY.caveat.ko).toContain("평시 가동·별개 사안일 가능성 있음");
    expect(RETRO_COPY.caveat.en).toContain("routine operation");
    // «원인» «확인됨» 단정 표현이 없다
    const all = JSON.stringify(RETRO_COPY);
    expect(all).not.toContain("의 원인");
    expect(all).not.toContain("로 확인됨");
    expect(all).not.toMatch(/\bconfirmed cause\b/i);
  });

  it("푸시 본문에도 가능성·미확인이 함께 실린다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const message = composeRetroPushMessage(
      entry,
      {
        id: "n-1",
        title: "아무아이 정유에서 화재",
        source: "Reuters",
        at: NOW + 40 * MIN,
        url: "https://news.test/n-1",
        publishedAt: null,
      },
      "ko",
      NOW + 40 * MIN,
    );
    expect(message.title).toContain("후속 교차확인");
    // 시설·열점 신호는 «같은 지역·시간창» 문구로 — 직접 인과는 확인되지 않았다고 적는다
    expect(message.body).toContain("직접 인과는 아직 확인되지 않음");
    expect(message.body).toContain("평시 가동·별개 사안일 가능성 있음");
    expect(message.body).toContain("40분 전");

    const marketMessage = composeRetroPushMessage(
      marketEntry(),
      {
        id: "n-2",
        title: "Iran orders Strait of Hormuz closure",
        source: "Reuters",
        at: NOW + 35 * MIN,
        url: null,
        publishedAt: null,
      },
      "ko",
      NOW + 35 * MIN,
    );
    expect(marketMessage.body).toContain("후속 속보와 연관 가능성 (미확인)");

    const en = composeRetroPushMessage(
      entry,
      {
        id: "n-1",
        title: "Fire at Amuay refinery",
        source: "Reuters",
        at: NOW + 40 * MIN,
        url: null,
        publishedAt: null,
      },
      "en",
      NOW + 40 * MIN,
    );
    expect(en.title).toContain("Follow-up check");
    expect(en.body).toContain("Same area and time window — direct cause not confirmed");
    expect(en.body).toContain("Could be routine operation or an unrelated event");
    const enMarket = composeRetroPushMessage(
      marketEntry(),
      {
        id: "n-2",
        title: "Iran orders Strait of Hormuz closure",
        source: "Reuters",
        at: NOW + 35 * MIN,
        url: null,
        publishedAt: null,
      },
      "en",
      NOW + 35 * MIN,
    );
    expect(enMarket.body).toContain("Possible link (unconfirmed)");
  });

  it("① 원래 언제 무슨 신호가 떴는지 — «2시간 전 · 아무아이 정유 고열점 36.7MW» 꼴", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW - 2 * HOUR);
    expect(entry.titleKo).toBe("아무아이 정유 고열점 36.7MW");
    expect(entry.titleEn).toBe("Amuay refinery thermal hotspot 36.7MW");
    expect(formatRetroSignalLine(entry, NOW, false)).toBe("2시간 전 · 아무아이 정유 고열점 36.7MW");
    expect(formatRetroSignalLine(entry, NOW, true)).toBe("2h ago · Amuay refinery thermal hotspot 36.7MW");
  });

  it("② 후속 속보 출처·시각 줄", () => {
    expect(formatRetroNewsSource({ source: "Reuters", at: NOW - 12 * MIN }, NOW, false)).toBe("Reuters · 12분 전");
    expect(formatRetroNewsSource({ source: null, at: NOW - 12 * MIN }, NOW, true)).toBe("12m ago");
  });
});

describe("예측시장 급변 — 기존 issueMatchOf 규칙 재사용", () => {
  it("급변 제목에 질문·변동폭·방향이 들어가고 마켓 질문을 그대로 보관한다", () => {
    const entry = marketEntry();
    expect(entry.kind).toBe("market");
    expect(entry.eventGroup).toBe("market");
    expect(entry.titleKo).toContain("+8.2%p 급등");
    expect(entry.market?.question).toBe(HORMUZ_MARKET.question);
    expect(entry.lat).toBe(26.6);
    expect(entry.lng).toBe(56.3);
    expect(retroRelationOf(entry)).toBe("signal_followup");
  });

  it("같은 주체·행위의 후속 속보가 뜨면 한 번 발동하고, 그 뒤 다시 울리지 않는다", () => {
    const entry = marketEntry();
    const first = news({
      id: "n-1",
      title: "Iran orders Strait of Hormuz closure after tanker attack",
      text: "Iran orders Strait of Hormuz closure after tanker attack",
      at: NOW + 35 * MIN,
    });
    expect(retroFollowupMatch(entry, first, NOW + 35 * MIN)).toBe(true);

    const due = scanRetroFollowups([entry], [first], NOW + 35 * MIN);
    expect(due.fired).toHaveLength(1);
    expect(due.fired[0].entry.status).toBe("fired");
    expect(due.fired[0].entry.firedNews?.title).toBe(first.title);
    expect(due.fired[0].entry.firedNewsId).toBe("n-1");
    expect(due.fired[0].news.source).toBe("Reuters");

    // 중복 발동 방지 — 같은 신호는 다음 속보로 다시 울리지 않는다
    const second = news({
      id: "n-2",
      title: "Strait of Hormuz closure confirmed by Iran",
      at: NOW + 50 * MIN,
    });
    const again = scanRetroFollowups(due.queue, [second], NOW + 50 * MIN);
    expect(again.fired).toHaveLength(0);
  });

  it("다른 사안의 속보·신호 시각보다 한참 전 속보로는 울리지 않는다", () => {
    const entry = marketEntry();
    const unrelated = news({
      id: "n-other",
      title: "Iran inflation rises in November",
      at: NOW + 10 * MIN,
    });
    expect(retroFollowupMatch(entry, unrelated, NOW + 10 * MIN)).toBe(false);
    const earlier = news({
      id: "n-old",
      title: "Strait of Hormuz closure ordered by Iran",
      at: NOW - 30 * MIN,
    });
    expect(retroFollowupMatch(entry, earlier, NOW + 5 * MIN)).toBe(false);
  });

  it("신호가 뜬 당시 이미 관련 속보가 있었는지 12시간 안에서 되짚는다", () => {
    const entry = marketEntry();
    const covering = news({
      id: "n-cover",
      title: "Iran announces Strait of Hormuz closure",
      at: NOW - 3 * HOUR,
    });
    expect(hasRelatedNewsAtSignal(entry, [covering], NOW)).toBe(true);
    expect(hasRelatedNewsAtSignal(entry, [unrelatedNews()], NOW)).toBe(false);
  });
});

function unrelatedNews(): RetroNewsItem {
  return news({ id: "n-unrel", title: "Brazil soybean harvest expected to rise", at: NOW - HOUR });
}

describe("에너지 시설 이상 — 사건성 키워드 없이는 절대 울리지 않는다", () => {
  const entry = energyAnomalyEntry(AMUAY, NOW);

  it("시설 이름·별칭이 한국어·영어로 잡힌다", () => {
    expect(entry.kind).toBe("energy");
    expect(entry.eventGroup).toBe("incident");
    expect(entry.aliases).toContain("아무아이");
    expect(entry.aliases).toContain("amuay");
    expect(entry.radiusKm).toBe(50);
    expect(retroRelationOf(entry)).toBe("same_area");
  });

  it("같은 시설에서 폭발·화재·타격이 보도되면 매칭된다 (한국어)", () => {
    const ko = news({
      id: "n-ko-fire",
      title: "아무아이 정유에서 폭발… 대형 화재로 확산",
      at: NOW + HOUR,
    });
    expect(retroFollowupMatch(entry, ko, NOW + HOUR)).toBe(true);
  });

  it("영어 속보도 같은 기준으로 매칭된다", () => {
    const en = news({
      id: "n-en-fire",
      title: "Fire breaks out at Amuay refinery after explosion",
      at: NOW + HOUR,
    });
    expect(retroFollowupMatch(entry, en, NOW + HOUR)).toBe(true);
  });

  it("반도체 호황·풀가동·생산 확대·증설·실적 같은 평시 기사는 시설명이 나와도 막는다", () => {
    const routine = [
      "아무아이 정유, 반도체 경기 수요로 풀가동… 생산 확대 나선다",
      "아무아이 정유, 4분기 실적 호조… 증설 투자 검토",
      "아무아이 정유, 풀가동에도 생산량 유지… 가동률 최고치",
      "아무아이 정유, 공격적 증설 투자로 반도체용 특수가스 생산 늘려",
    ];
    for (const title of routine) {
      const item = news({ id: `n-routine-${title.length}`, title, at: NOW + HOUR });
      expect(retroFollowupMatch(entry, item, NOW + HOUR), title).toBe(false);
    }
  });

  it("영어 평시 기사(생산·실적·증설)도 막는다", () => {
    const routine = [
      "Amuay refinery runs at full capacity as chip demand surges",
      "Amuay refinery output rises on strong earnings, expansion planned",
      "Amuay oil terminal reports record throughput",
    ];
    for (const title of routine) {
      const item = news({ id: `n-en-${title.length}`, title, at: NOW + HOUR });
      expect(retroFollowupMatch(entry, item, NOW + HOUR), title).toBe(false);
    }
  });

  it("«가동 중단 없이» 같은 부정·유보 표현은 사건으로 읽지 않는다", () => {
    const denied = news({
      id: "n-denied",
      title: "아무아이 정유, 가동 중단 없이 정상 운영… 폭발 우려 일축",
      at: NOW + HOUR,
    });
    expect(retroFollowupMatch(entry, denied, NOW + HOUR)).toBe(false);
    const enDenied = news({
      id: "n-en-denied",
      title: "Amuay refinery operating normally, no fire reported",
      at: NOW + HOUR,
    });
    expect(retroFollowupMatch(entry, enDenied, NOW + HOUR)).toBe(false);
  });

  it("화재 기사라도 시설·반경 밖이면 울리지 않는다", () => {
    const elsewhere = news({
      id: "n-far",
      title: "Fire breaks out at a refinery in South Korea",
      at: NOW + HOUR,
      lat: 35.52,
      lng: 129.37,
    });
    expect(retroFollowupMatch(entry, elsewhere, NOW + HOUR)).toBe(false);
  });

  it("좌표 반경 안의 화재 기사는 시설명이 없어도 매칭된다", () => {
    const nearby = news({
      id: "n-near",
      title: "Explosion and fire at industrial plant",
      at: NOW + HOUR,
      lat: 11.78,
      lng: -70.15,
    });
    expect(retroFollowupMatch(entry, nearby, NOW + HOUR)).toBe(true);
  });

  it("지진 이상은 지진·사건 키워드로 매칭하고, 평시 가동 기사로는 울리지 않는다", () => {
    const quake = energyAnomalyEntry(
      {
        ...AMUAY,
        id: "seismic:q1:zaporizhzhia-npp",
        kind: "seismic",
        facilityId: "zaporizhzhia-npp",
        facilityNameKo: "자포리자 원전",
        facilityName: "Zaporizhzhia NPP",
        facilityType: "nuclear",
        countryCode: "UA",
        magnitudeOrFrp: 5.2,
        distanceKm: 18.4,
        lat: 47.512,
        lng: 34.585,
      },
      NOW,
    );
    expect(quake.titleKo).toBe("자포리자 원전 주변 지진 M5.2 (18km)");
    expect(quake.eventGroup).toBe("seismic");
    expect(
      retroFollowupMatch(
        quake,
        news({ id: "n-q", title: "자포리자 원전 인근 지진 규모 5.2", at: NOW + HOUR }),
        NOW + HOUR,
      ),
    ).toBe(true);
    expect(
      retroFollowupMatch(
        quake,
        news({ id: "n-q2", title: "Zaporizhzhia NPP hit by drone strike", at: NOW + HOUR }),
        NOW + HOUR,
      ),
    ).toBe(true);
    expect(
      retroFollowupMatch(
        quake,
        news({ id: "n-q3", title: "자포리자 원전, 반도체 수요로 가동률 상승", at: NOW + HOUR }),
        NOW + HOUR,
      ),
    ).toBe(false);
  });
});

describe("NASA FIRMS 위성 열점 이상 — 사건성 기사만 통과", () => {
  const nearAmuay = firmsHotspotEntry({ id: "f1", lat: 11.75, lng: -70.21, frp: 142.3 }, NOW);
  const remote = firmsHotspotEntry({ id: "f2", lat: 48.0, lng: 37.5, frp: 180 }, NOW);

  it("핵심 시설 근처 열점은 시설 이름을 달고 별칭으로 매칭된다", () => {
    expect(nearAmuay.titleKo).toBe("아무아이 정유 인근 위성 열점 142.3MW");
    expect(nearAmuay.aliases).toContain("아무아이");
    expect(
      retroFollowupMatch(
        nearAmuay,
        news({ id: "n-fire", title: "아무아이 정유 인근에서 화재 발생", at: NOW + HOUR }),
        NOW + HOUR,
      ),
    ).toBe(true);
  });

  it("열점이 시설 «풀가동» 때문에 잡혔을 수 있다 — 평시 생산 기사로는 울리지 않는다", () => {
    const routine = news({
      id: "n-chip",
      title: "반도체 공장 풀가동… 생산 확대에 열점 관측 늘어",
      text: "반도체 공장 풀가동… 생산 확대에 열점 관측 늘어",
      at: NOW + HOUR,
      lat: 11.76,
      lng: -70.22,
    });
    expect(retroFollowupMatch(nearAmuay, routine, NOW + HOUR)).toBe(false);
    const enRoutine = news({
      id: "n-chip-en",
      title: "Chip fab runs at full capacity, analysts raise earnings outlook",
      at: NOW + HOUR,
      lat: 48.01,
      lng: 37.49,
    });
    expect(retroFollowupMatch(remote, enRoutine, NOW + HOUR)).toBe(false);
  });

  it("좌표 반경 안의 폭발·화재 기사는 시설 이름이 없어도 매칭된다", () => {
    const hit = news({
      id: "n-blast",
      title: "Blast and fire reported at industrial site",
      at: NOW + HOUR,
      lat: 48.04,
      lng: 37.47,
    });
    expect(retroFollowupMatch(remote, hit, NOW + HOUR)).toBe(true);
  });

  it("반경 밖의 사건 기사나 별칭 없는 시설명 스침은 막는다", () => {
    const far = news({
      id: "n-far-blast",
      title: "Explosion reported at a plant in another region",
      at: NOW + HOUR,
      lat: 10.0,
      lng: -60.0,
    });
    expect(retroFollowupMatch(nearAmuay, far, NOW + HOUR)).toBe(false);
    // 원격 열점은 별칭이 없다 — 시설 이름이 멀리서 언급돼도 좌표 반경 밖이면 안 울린다
    const named = news({
      id: "n-name-far",
      title: "Amuay refinery fire under investigation",
      at: NOW + HOUR,
    });
    expect(retroFollowupMatch(remote, named, NOW + HOUR)).toBe(false);
    // 사건 키워드만 있고 좌표·별칭이 없으면 안 울린다
    const noSubject = news({ id: "n-nosub", title: "Explosion and fire reported", at: NOW + HOUR });
    expect(retroFollowupMatch(remote, noSubject, NOW + HOUR)).toBe(false);
  });
});

describe("물리 경보 — UKMTO·항공기 7700", () => {
  it("UKMTO 사건은 해역 별칭(한·영)과 좌표로 매칭하고 평시 기사는 막는다", () => {
    const entry = ukmtoIncidentEntry(
      {
        id: "ukmto-301",
        incidentNumber: 301,
        incidentTypeName: "Attack",
        lat: 12.2,
        lng: 45.1,
        region: "Gulf of Aden",
        place: "Gulf of Aden (Yemen)",
      },
      NOW,
    );
    expect(entry.titleKo).toContain("UKMTO #301");
    expect(entry.aliases).toContain("아덴만");
    expect(entry.eventGroup).toBe("maritime");
    expect(
      retroFollowupMatch(
        entry,
        news({ id: "n-uk", title: "아덴만에서 유조선 피격… 선원 대피", at: NOW + HOUR }),
        NOW + HOUR,
      ),
    ).toBe(true);
    expect(
      retroFollowupMatch(
        entry,
        news({ id: "n-uk2", title: "아덴만 해상 물동량 증가, 운임 상승", at: NOW + HOUR }),
        NOW + HOUR,
      ),
    ).toBe(false);
  });

  it("7700 비상 스쿽은 좌표 반경 + 항공 비상 키워드로 매칭된다", () => {
    const entry = adsbEmergencyEntry(
      {
        key: "abc123-7700-1",
        squawk: "7700",
        aircraft: { hex: "abc123", callsign: "KAL001", lat: 37.46, lng: 126.44 },
      },
      NOW,
    );
    expect(entry.titleKo).toBe("항공기 KAL001 · 7700 비상신호");
    expect(entry.aliases).toContain("kal001");
    expect(
      retroFollowupMatch(
        entry,
        news({
          id: "n-sq",
          title: "KAL001 aircraft declares emergency, diverts to Incheon",
          at: NOW + 20 * MIN,
          lat: 37.47,
          lng: 126.45,
        }),
        NOW + 20 * MIN,
      ),
    ).toBe(true);
    expect(
      retroFollowupMatch(
        entry,
        news({ id: "n-sq2", title: "Airline reports record quarterly earnings", at: NOW + 20 * MIN }),
        NOW + 20 * MIN,
      ),
    ).toBe(false);
  });
});

describe("대기열 — 12시간 보관·중복 방지·저장 복원", () => {
  it("같은 id는 한 번만 담고, 12시간이 지난 pending 항목은 버린다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const once = enqueueRetroSignal([], entry, NOW);
    const twice = enqueueRetroSignal(once, entry, NOW + MIN);
    expect(twice).toHaveLength(1);
    expect(twice[0].status).toBe("pending");
    expect(pruneRetroQueue(once, NOW + RETRO_FOLLOWUP_TTL_MS + 1)).toHaveLength(0);
    expect(pruneRetroQueue(once, NOW + RETRO_FOLLOWUP_TTL_MS - 1)).toHaveLength(1);
  });

  it("발동 기록은 울린 뒤 12시간까지 인박스에 남고 그 뒤 버린다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const firing = news({ id: "n-1", title: "아무아이 정유에서 화재", at: NOW + HOUR });
    const fired = scanRetroFollowups([entry], [firing], NOW + HOUR);
    expect(fired.queue[0].status).toBe("fired");
    expect(pruneRetroQueue(fired.queue, NOW + HOUR + RETRO_FOLLOWUP_TTL_MS - 1)).toHaveLength(1);
    expect(pruneRetroQueue(fired.queue, NOW + HOUR + RETRO_FOLLOWUP_TTL_MS + 1)).toHaveLength(0);
  });

  it("localStorage 문자열에서 대기 중·발동 기록을 그대로 되살린다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const firing = news({ id: "n-1", title: "아무아이 정유에서 화재", at: NOW + HOUR });
    const firedQueue = scanRetroFollowups([entry], [firing], NOW + HOUR).queue;
    const pending = marketEntry();
    const raw = JSON.stringify([...firedQueue, pending]);
    const restored = parseRetroQueueJson(raw, NOW + 2 * HOUR);
    expect(restored).toHaveLength(2);
    const fired = restored.find((item) => item.status === "fired");
    expect(fired?.firedNews?.title).toBe("아무아이 정유에서 화재");
    expect(fired?.firedNews?.source).toBe("Reuters");
    expect(restored.find((item) => item.status === "pending")?.id).toBe(pending.id);
    expect(parseRetroQueueJson("{broken", NOW)).toEqual([]);
    expect(parseRetroQueueJson(JSON.stringify([{ id: 1 }]), NOW)).toEqual([]);
  });

  it("신호 시각과 후속 속보 시각이 함께 남아 «언제 떴던 알림»을 그대로 보여 준다", () => {
    const entry = marketEntry();
    const firing = news({
      id: "n-2",
      title: "Iran announces Strait of Hormuz closure",
      at: NOW + 35 * MIN,
    });
    const { fired } = scanRetroFollowups([entry], [firing], NOW + 35 * MIN);
    const record: RetroFollowupEntry = fired[0].entry;
    expect(record.signaledAt).toBe(NOW);
    expect(record.firedNews?.at).toBe(NOW + 35 * MIN);
    expect(formatRetroSignalLine(record, NOW + 35 * MIN, false)).toContain("35분 전");
    expect(formatRetroNewsSource(record.firedNews!, NOW + 35 * MIN, false)).toBe("Reuters · 방금 전");
  });

  it("사건성 키워드 판정 — 평시 단어는 false, 사건 단어는 true", () => {
    expect(hasRetroEventKeyword("incident", "반도체 수요로 공장 풀가동 생산 확대")).toBe(false);
    expect(hasRetroEventKeyword("incident", "아무아이 정유 폭발 화재")).toBe(true);
    expect(hasRetroEventKeyword("incident", "refinery shutdown after leak")).toBe(true);
    expect(hasRetroEventKeyword("incident", "ceasefire holds as exports rise")).toBe(false);
    expect(hasRetroEventKeyword("aviation", "항공기 비상 착륙")).toBe(true);
    expect(hasRetroEventKeyword("market", "anything")).toBe(false);
  });
});

describe("1줄 인사이트 — 가진 값(시간차·거리·키워드·방향)만으로 «왜 연관됐을 가능성이 있는지»", () => {
  it("시간차·거리 표기는 1분 미만·없는 좌표를 지어내지 않는다", () => {
    expect(formatRetroGap(30 * 1000, false)).toBe("");
    expect(formatRetroGap(40 * MIN, false)).toBe("40분");
    expect(formatRetroGap(90 * MIN, false)).toBe("1시간 30분");
    expect(formatRetroGap(2 * HOUR, true)).toBe("2h");
    expect(formatRetroGap(90 * MIN, true)).toBe("1h 30m");
    expect(formatRetroDistanceKm(4.24)).toBe("4.2");
    expect(formatRetroDistanceKm(7.02)).toBe("7");
    expect(formatRetroDistanceKm(41.7)).toBe("42");
  });

  it("예측시장 급변 — 시간차·방향·변동폭을 쓰고 «가능성» 어조로 끝난다 (한·영)", () => {
    const entry = marketEntry();
    const insight = buildRetroInsight(entry, { title: "Iran closes Strait", at: NOW + 35 * MIN }, false);
    expect(insight).toBe(
      "시장 확률이 35분 먼저 +8.2%p 상승한 뒤 같은 사안 보도가 나와, 일부 현장 정보나 선행 매수가 먼저 반영됐을 가능성이 있습니다.",
    );
    expect(insight).toContain("가능성");
    expect(insight).not.toContain("의 원인");
    expect(insight).not.toContain("km");

    const en = buildRetroInsight(entry, { title: "Iran closes Strait", at: NOW + 35 * MIN }, true);
    expect(en).toBe(
      "Market odds rose +8.2%p 35m before the same-issue report — some field information or early positioning may have been priced in first.",
    );
    expect(en).toContain("may have");
    expect(en).not.toMatch(/\bconfirmed\b/i);
  });

  it("예측시장 — 하락 방향, 옛 저장 기록의 제목 추출, 방향조차 없을 때", () => {
    const drop = marketFollowupEntry({
      market: { ...HORMUZ_MARKET, id: "m-drop" },
      direction: "drop",
      delta: -0.05,
      at: NOW,
    });
    const dropText = buildRetroInsight(drop, { title: "x", at: NOW + 10 * MIN }, false);
    expect(dropText).toContain("10분 먼저 -5.0%p 하락한");
    expect(dropText).toContain("가능성");

    // move 필드가 없는 옛 기록도 제목에 남은 변동폭을 읽어 같은 문장을 만든다
    const legacy: RetroFollowupEntry = { ...marketEntry(), moveDirection: null, moveDelta: null };
    expect(buildRetroInsight(legacy, { title: "x", at: NOW + 35 * MIN }, false)).toContain(
      "+8.2%p 상승한",
    );

    // 제목에도 방향·숫자가 없으면 «움직인»으로만 말하고 퍼센트를 만들지 않는다
    const bare: RetroFollowupEntry = { ...legacy, titleKo: "Strait closure", titleEn: "Strait closure" };
    const bareText = buildRetroInsight(bare, { title: "x", at: NOW + 35 * MIN }, false);
    expect(bareText).toContain("움직인");
    expect(bareText).not.toContain("%p");
    expect(bareText).not.toContain("상승");
    expect(bareText).not.toContain("하락");
  });

  it("에너지 시설 — 같은 시설 반경 거리·시간차·걸린 키워드를 넣는다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const hit = news({
      id: "n-fire",
      title: "아무아이 정유에서 화재 발생",
      text: "아무아이 정유에서 화재 발생",
      at: NOW + HOUR,
      lat: 11.78,
      lng: -70.15,
    });
    const fired = scanRetroFollowups([entry], [hit], NOW + HOUR).fired[0].entry;
    expect(fired.firedNews?.lat).toBe(11.78);
    expect(fired.firedNews?.text).toContain("화재");

    const insight = buildRetroInsight(fired, fired.firedNews!, false);
    expect(insight).toBe(
      "같은 시설 반경 7km 안에서 1시간 뒤 '화재' 보도가 나와, 앞선 열점이 초기 이상 신호였을 가능성이 있습니다.",
    );
    expect(insight).toContain("가능성");
    expect(insight).not.toContain("확인됨");

    const enHit = news({
      id: "n-fire-en",
      title: "Fire at Amuay refinery",
      text: "Fire at Amuay refinery",
      at: NOW + 2 * HOUR,
      lat: 11.78,
      lng: -70.15,
    });
    const en = buildRetroInsight(entry, enHit, true);
    expect(en).toBe(
      "Within 7km of the same facility, a report mentioning 'fire' appeared 2h later — the earlier thermal hotspot may have been an early anomaly signal.",
    );
    expect(en).toContain("may have");
  });

  it("좌표가 없는 보도 — 거리를 지어내지 않고 같은 시설 언급으로만 말한다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const insight = buildRetroInsight(
      entry,
      { title: "아무아이 정유에서 화재", text: "아무아이 정유에서 화재", at: NOW + 40 * MIN },
      false,
    );
    expect(insight).toBe(
      "40분 뒤 같은 시설을 언급한 '화재' 보도가 나와, 앞선 열점이 초기 이상 신호였을 가능성이 있습니다.",
    );
    expect(insight).not.toContain("km");
    expect(insight).not.toContain("반경");

    // 글·좌표가 모두 없는 옛 기록 — 키워드도 거리도 없이 «관련 보도»로만
    const legacy = buildRetroInsight(entry, { title: "보도", at: NOW + HOUR }, false);
    expect(legacy).toBe("1시간 뒤 관련 보도가 나와, 앞선 열점이 초기 이상 신호였을 가능성이 있습니다.");
    expect(legacy).not.toContain("km");
    expect(legacy).not.toContain("'");
  });

  it("지진·NASA FIRMS 열점 — 신호 종류에 맞는 이름으로 말한다", () => {
    const quake = energyAnomalyEntry(
      {
        ...AMUAY,
        id: "seismic:q1",
        kind: "seismic",
        facilityId: "zaporizhzhia-npp",
        facilityNameKo: "자포리자 원전",
        facilityName: "Zaporizhzhia NPP",
        magnitudeOrFrp: 5.2,
        lat: 47.512,
        lng: 34.585,
      },
      NOW,
    );
    const q = buildRetroInsight(
      quake,
      { title: "자포리자 원전 인근 지진", text: "자포리자 원전 인근 지진", at: NOW + 30 * MIN },
      false,
    );
    expect(q).toContain("앞선 지진 관측이 초기 이상 신호였을 가능성이 있습니다");
    expect(q).toContain("'지진'");

    const firms = firmsHotspotEntry({ id: "f1", lat: 11.75, lng: -70.21, frp: 142.3 }, NOW);
    const f = buildRetroInsight(
      firms,
      {
        title: "Blast and fire reported at industrial site",
        text: "Blast and fire reported at industrial site",
        at: NOW + HOUR,
        lat: 11.76,
        lng: -70.22,
      },
      false,
    );
    expect(f).toContain("같은 지점 반경 1.6km 안에서");
    expect(f).toContain("'Blast' 보도가");
    expect(f).toContain("앞선 위성 열점이 초기 이상 신호였을 가능성이 있습니다");
  });

  it("UKMTO 해상 — 같은 해역 이름과 거리·키워드를 넣고, 없으면 해역 이름을 지어내지 않는다", () => {
    const entry = ukmtoIncidentEntry(
      {
        id: "ukmto-301",
        incidentNumber: 301,
        incidentTypeName: "Attack",
        lat: 12.2,
        lng: 45.1,
        region: "Gulf of Aden",
        place: "Gulf of Aden (Yemen)",
      },
      NOW,
    );
    const ko = buildRetroInsight(
      entry,
      {
        title: "아덴만에서 유조선 피격… 선원 대피",
        text: "아덴만에서 유조선 피격… 선원 대피",
        at: NOW + HOUR,
        lat: 12.25,
        lng: 45.15,
      },
      false,
    );
    expect(ko).toContain("신호 포착 지점 7.8km 안");
    expect(ko).toContain("같은 해역(아덴만)");
    expect(ko).toContain("1시간 뒤 '피격' 속보가 올라와, 동일 사안일 가능성이 있습니다.");

    const en = buildRetroInsight(
      entry,
      {
        title: "Attack on tanker in Gulf of Aden",
        text: "Attack on tanker in Gulf of Aden",
        at: NOW + HOUR,
        lat: 12.25,
        lng: 45.15,
      },
      true,
    );
    expect(en).toBe(
      "A report mentioning 'attack' appeared 1h later within 7.8km of the signal in the same waters (Gulf of Aden) — possibly the same incident.",
    );

    // 좌표가 없으면 거리를 빼고 «같은 해역»만, 글에 지명이 없으면 해역 이름도 빼고 «동일 사안»만
    const noCoords = buildRetroInsight(
      entry,
      { title: "아덴만 유조선 피격", text: "아덴만 유조선 피격", at: NOW + 30 * MIN },
      false,
    );
    expect(noCoords).toBe("같은 해역(아덴만)에서 30분 뒤 '피격' 속보가 올라와, 동일 사안일 가능성이 있습니다.");
    expect(noCoords).not.toContain("km");
    const bare = buildRetroInsight(entry, { title: "보도", at: NOW + 30 * MIN }, false);
    expect(bare).toBe("30분 뒤 관련 속보가 올라와, 동일 사안일 가능성이 있습니다.");
    expect(bare).not.toContain("해역");
  });

  it("항공기 7700 비상 스쿽 — 스쿽 지점 거리·콜사인·키워드를 넣는다", () => {
    const entry = adsbEmergencyEntry(
      {
        key: "abc123-7700-1",
        squawk: "7700",
        aircraft: { hex: "abc123", callsign: "KAL001", lat: 37.46, lng: 126.44 },
      },
      NOW,
    );
    const ko = buildRetroInsight(
      entry,
      {
        title: "KAL001 aircraft declares emergency, diverts to Incheon",
        text: "KAL001 aircraft declares emergency, diverts to Incheon",
        at: NOW + 20 * MIN,
        lat: 37.47,
        lng: 126.45,
      },
      false,
    );
    expect(ko).toBe(
      "신호 지점 1.4km 안·같은 기체(KAL001)에서 20분 뒤 'emergency' 속보가 올라와, 동일 사안일 가능성이 있습니다.",
    );
    expect(ko).toContain("가능성");
    const en = buildRetroInsight(
      entry,
      {
        title: "KAL001 aircraft declares emergency, diverts to Incheon",
        text: "KAL001 aircraft declares emergency, diverts to Incheon",
        at: NOW + 20 * MIN,
        lat: 37.47,
        lng: 126.45,
      },
      true,
    );
    expect(en).toContain("within 1.4km of the signal and matching aircraft KAL001");
    expect(en).toContain("possibly the same incident");
  });

  it("걸린 키워드는 화면 언어에 맞게 인용한다 (한·영 제목이 섞인 글)", () => {
    const mixed = "Fire at Amuay refinery\n아무아이 정유에서 화재 발생";
    expect(matchRetroEventKeyword("incident", mixed, "ko")).toBe("화재");
    expect(matchRetroEventKeyword("incident", mixed, "en")).toBe("Fire");
    expect(matchRetroEventKeyword("incident", "평시 생산 확대 기사", "ko")).toBeNull();
  });

  it("웹 푸시 본문에도 같은 1줄 인사이트가 실린다", () => {
    const entry = energyAnomalyEntry(AMUAY, NOW);
    const message = composeRetroPushMessage(
      entry,
      {
        id: "n-1",
        title: "아무아이 정유에서 화재",
        source: "Reuters",
        at: NOW + 40 * MIN,
        url: null,
        publishedAt: null,
        text: "아무아이 정유에서 화재",
        lat: 11.78,
        lng: -70.15,
      },
      "ko",
      NOW + 40 * MIN,
    );
    expect(message.body).toContain(
      "같은 시설 반경 7km 안에서 40분 뒤 '화재' 보도가 나와, 앞선 열점이 초기 이상 신호였을 가능성이 있습니다.",
    );
    expect(message.body).toContain("직접 인과는 아직 확인되지 않음");

    // 글·좌표·시설명이 모두 없는 옛 대기열 항목도 시간차만으로 문장이 성립한다
    const sparse = composeRetroPushMessage(entry, { id: "n-2", title: "보도", source: "AP", at: NOW + 40 * MIN, url: null, publishedAt: null }, "ko", NOW + 40 * MIN);
    expect(sparse.body).toContain("40분 뒤 관련 보도가 나와");
    expect(sparse.body).not.toContain("km");
  });
});


describe("검증된 후속 속보에만 발동한다 — 미검증은 워치를 소모하지 않는다", () => {
  it("isRetroNewsVerified — 근거·URL·출처 등급·확인 상태를 가린다", () => {
    const base = news({ id: "v-base", title: "Iran announces Strait of Hormuz closure", at: NOW + 35 * MIN });
    expect(isRetroNewsVerified(base)).toBe(true);
    // 근거·URL·출처 누락
    expect(isRetroNewsVerified({ ...base, url: null })).toBe(false);
    expect(isRetroNewsVerified({ ...base, url: "javascript:alert(1)" })).toBe(false);
    expect(isRetroNewsVerified({ ...base, source: "" })).toBe(false);
    expect(isRetroNewsVerified({ ...base, title: "  " })).toBe(false);
    // 단독 보도·자료 없음
    expect(isRetroNewsVerified({ ...base, verdict: "solo", tier1Confirmed: false, independentCount: 1, trustTier: 2 })).toBe(false);
    expect(isRetroNewsVerified({ ...base, verdict: "nodata", tier1Confirmed: false, independentCount: 0, trustTier: 2 })).toBe(false);
    // Tier 3은 Tier 1 교차확인·confirmed 없이는 막는다
    expect(isRetroNewsVerified({ ...base, verdict: "likely", tier1Confirmed: false, trustTier: 3 })).toBe(false);
    expect(isRetroNewsVerified({ ...base, verdict: "confirmed", tier1Confirmed: true, trustTier: 3 })).toBe(true);
    // 데스크 미확인 출처·검증 false
    expect(isRetroNewsVerified({ ...base, outletVetted: false })).toBe(false);
    expect(isRetroNewsVerified({ ...base, verified: false })).toBe(false);
    // 확인 정보가 아예 없는 LiveUA·전언·옛 기록
    expect(
      isRetroNewsVerified({
        title: "t",
        source: "Liveuamap",
        url: "https://x.test/1",
        at: NOW,
      }),
    ).toBe(false);
    // likely + 독립 매체 2곳 이상 / verified 매체 목록 / Tier 1 직접 보도
    expect(isRetroNewsVerified({ ...base, verdict: "likely", tier1Confirmed: false, independentCount: 2, trustTier: 2 })).toBe(true);
    expect(isRetroNewsVerified({ ...base, verdict: null, tier1Confirmed: null, independentCount: null, trustTier: undefined, outletVetted: undefined, verified: true })).toBe(true);
    expect(isRetroNewsVerified({ ...base, verdict: null, tier1Confirmed: null, independentCount: null, trustTier: 1 })).toBe(true);
    expect(isRetroNewsVerified({ ...base, verdict: null, tier1Confirmed: null, independentCount: null, trustTier: 2 })).toBe(false);
  });

  it("미검증 속보는 발동하지 않고 pending으로 남는다 — 검증된 속보가 나중에 오면 그때 발동한다", () => {
    const entry = marketEntry();
    const unverified = news({
      id: "n-solo",
      title: "Iran orders Strait of Hormuz closure after tanker attack",
      at: NOW + 35 * MIN,
      verdict: "solo",
      tier1Confirmed: false,
      independentCount: 1,
      trustTier: 2,
    });
    const first = scanRetroFollowups([entry], [unverified], NOW + 36 * MIN);
    expect(first.fired).toHaveLength(0);
    expect(first.queue[0].status).toBe("pending");

    const verified = news({
      id: "n-confirmed",
      title: "Iran orders Strait of Hormuz closure after tanker attack",
      at: NOW + 40 * MIN,
    });
    const second = scanRetroFollowups(first.queue, [verified], NOW + 41 * MIN);
    expect(second.fired).toHaveLength(1);
    expect(second.fired[0].news.id).toBe("n-confirmed");
    expect(second.fired[0].entry.firedNews?.verdict).toBe("confirmed");
    expect(isRetroMatchVerified(second.fired[0])).toBe(true);
  });

  it("isRetroMatchVerified — pending 신호·발동 속보와 다른 속보·근거 누락은 막는다", () => {
    const entry = marketEntry();
    const hit = news({ id: "n-1", title: "Iran orders Strait of Hormuz closure after tanker attack", at: NOW + 35 * MIN });
    const fired = scanRetroFollowups([entry], [hit], NOW + 36 * MIN).fired[0];
    expect(isRetroMatchVerified(fired)).toBe(true);
    // 아직 pending 상태인 신호
    expect(isRetroMatchVerified({ ...fired, entry: { ...fired.entry, status: "pending" } })).toBe(false);
    // 발동한 속보와 다른 속보
    expect(isRetroMatchVerified({ ...fired, news: { ...fired.news, id: "n-other" } })).toBe(false);
    // URL 누락·단독 보도
    expect(isRetroMatchVerified({ ...fired, news: { ...fired.news, url: null } })).toBe(false);
    expect(isRetroMatchVerified({ ...fired, news: { ...fired.news, verdict: "solo", tier1Confirmed: false, independentCount: 1, trustTier: 2 } })).toBe(false);
    expect(isRetroMatchVerified(null)).toBe(false);
  });
});
