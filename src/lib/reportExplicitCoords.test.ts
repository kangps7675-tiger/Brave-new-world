import { describe, expect, it } from "vitest";
import {
  buildReportCoordPinFeatureCollection,
  classifyCoordContext,
  classifyCoordSource,
  findCoordContextKeywords,
  collectReportCoordRecords,
  extractReportCoords,
  groupReportCoordPins,
  isGovernmentHost,
  parseExplicitCoords,
  sentenceAround,
  validLatLon,
  type ReportCoordSource,
} from "./reportExplicitCoords";

describe("parseExplicitCoords — 명시 좌표만 읽는다", () => {
  it("도분초(DMS) 쌍을 읽고 원문 표기·문장 인용을 그대로 남긴다", () => {
    const text = "The facility sits at 36°04'12\"N, 120°19'30\"E on the coast.";
    const found = parseExplicitCoords(text);
    expect(found).toHaveLength(1);
    expect(found[0]!.precision).toBe("explicit-dms");
    expect(found[0]!.lat).toBeCloseTo(36 + 4 / 60 + 12 / 3600, 6);
    expect(found[0]!.lon).toBeCloseTo(120 + 19 / 60 + 30 / 3600, 6);
    expect(found[0]!.text).toBe("36°04'12\"N, 120°19'30\"E");
    expect(found[0]!.quote).toBe(text);
  });

  it("유니코드 도분초(′ ″)와 공백이 섞인 표기도 읽는다", () => {
    const found = parseExplicitCoords("Device at 36° 04′ 12″ N 120° 19′ 30″ E was seen.");
    expect(found).toHaveLength(1);
    expect(found[0]!.precision).toBe("explicit-dms");
    expect(found[0]!.lat).toBeCloseTo(36.07, 5);
    expect(found[0]!.lon).toBeCloseTo(120.325, 5);
    expect(found[0]!.text).toBe("36° 04′ 12″ N 120° 19′ 30″ E");
  });

  it("초가 없는 도분(DDM) 표기도 explicit-dms로 읽는다", () => {
    const found = parseExplicitCoords("Centered at 30°21′N 76°50′E, near the cantonment.");
    expect(found).toHaveLength(1);
    expect(found[0]!.precision).toBe("explicit-dms");
    expect(found[0]!.lat).toBeCloseTo(30 + 21 / 60, 6);
    expect(found[0]!.lon).toBeCloseTo(76 + 50 / 60, 6);
    expect(found[0]!.text).toBe("30°21′N 76°50′E");
  });

  it("소수 분이 있는 도분 표기도 읽는다", () => {
    const found = parseExplicitCoords("Site at 38°52.4′N, 125°25.1′E.");
    expect(found).toHaveLength(1);
    expect(found[0]!.lat).toBeCloseTo(38 + 52.4 / 60, 6);
    expect(found[0]!.lon).toBeCloseTo(125 + 25.1 / 60, 6);
  });

  it("십진 도 + 방위 표기를 explicit-decimal로 읽는다", () => {
    const found = parseExplicitCoords("The sites are centered on about 21.03°N 105.86°E, in the middle of the city.");
    expect(found).toHaveLength(1);
    expect(found[0]!.precision).toBe("explicit-decimal");
    expect(found[0]!.lat).toBeCloseTo(21.03, 6);
    expect(found[0]!.lon).toBeCloseTo(105.86, 6);
    expect(found[0]!.text).toBe("21.03°N 105.86°E");
  });

  it("남위·서경은 음수로 바꾼다", () => {
    const found = parseExplicitCoords("Reported at 33.86°S, 70.65°W by the survey team.");
    expect(found).toHaveLength(1);
    expect(found[0]!.lat).toBeCloseTo(-33.86, 6);
    expect(found[0]!.lon).toBeCloseTo(-70.65, 6);
  });

  it("lat/lon 라벨 표기를 읽는다", () => {
    const found = parseExplicitCoords("Coordinates: lat: 36.07, lon: 120.32 (from the report).");
    expect(found).toHaveLength(1);
    expect(found[0]!.precision).toBe("explicit-decimal");
    expect(found[0]!.lat).toBeCloseTo(36.07, 6);
    expect(found[0]!.lon).toBeCloseTo(120.32, 6);
    expect(found[0]!.text).toBe("lat: 36.07, lon: 120.32");
  });

  it("longitude를 먼저 쓴 라벨 표기도 읽는다", () => {
    const found = parseExplicitCoords("longitude: 120.32, latitude: 36.07");
    expect(found).toHaveLength(1);
    expect(found[0]!.lat).toBeCloseTo(36.07, 6);
    expect(found[0]!.lon).toBeCloseTo(120.32, 6);
  });

  it("부호가 붙은 십진 도 쌍을 읽는다", () => {
    const found = parseExplicitCoords("Point: -33.86°, 151.21°");
    expect(found).toHaveLength(1);
    expect(found[0]!.lat).toBeCloseTo(-33.86, 6);
    expect(found[0]!.lon).toBeCloseTo(151.21, 6);
  });

  it("좌표가 없는 글은 빈 배열을 돌려준다", () => {
    expect(parseExplicitCoords("China is building a nuclear submarine base, analysts said on Tuesday.")).toEqual([]);
    expect(parseExplicitCoords("")).toEqual([]);
    expect(parseExplicitCoords("Only words here, no numbers at all.")).toEqual([]);
  });

  it("방위 없는 각도·방위각은 좌표로 읽지 않는다", () => {
    // Arms Control Wonk류 기사에 나오는 순수 각도 표기
    expect(parseExplicitCoords("Site 17 lies between 160° and 170°, site 01 is just east of north.")).toEqual([]);
    expect(parseExplicitCoords("The four sites lie at bearings of 340°, 222°, 143° and 192°.")).toEqual([]);
    expect(parseExplicitCoords("Temperatures reached 36° and 38° inland.")).toEqual([]);
    expect(parseExplicitCoords("Wind from 120° at 10 knots.")).toEqual([]);
  });

  it("짝이 없는 위도 하나만 있는 표기는 좌표로 만들지 않는다", () => {
    expect(parseExplicitCoords("10° 52′ 40″N is obviously not a latitude in Vietnam.")).toEqual([]);
  });

  it("범위를 넘는 위도·경도는 버린다", () => {
    expect(parseExplicitCoords("Bad at 95.5°N, 120.3°E but still text.")).toEqual([]);
    expect(parseExplicitCoords("Bad at 36.5°N, 185.3°E but still text.")).toEqual([]);
    expect(parseExplicitCoords("Bad DMS 91°10'N 120°10'E here.")).toEqual([]);
  });

  it("분·초가 60 이상인 잘못된 도분초 표기는 버린다", () => {
    expect(parseExplicitCoords("Broken 36°65'10\"N 120°19'30\"E notation.")).toEqual([]);
    expect(parseExplicitCoords("Broken 36°04'75\"N 120°19'30\"E notation.")).toEqual([]);
  });

  it("(0, 0) 더미는 버린다", () => {
    expect(parseExplicitCoords("Default marker at 0°0'0\"N 0°0'0\"E.")).toEqual([]);
    expect(parseExplicitCoords("Placeholder lat: 0.0, lon: 0.0")).toEqual([]);
    expect(parseExplicitCoords("Center 0.00°N 0.00°E")).toEqual([]);
    // 적도 위 실제 지점(경도가 0이 아님)은 버리지 않는다
    const onEquator = parseExplicitCoords("Buoy at 0.00°N 30.50°E.");
    expect(onEquator).toHaveLength(1);
  });

  it("URL·JSON 안의 lat/lon 조각은 좌표로 읽지 않는다", () => {
    expect(parseExplicitCoords("Link https://globe.example/?icao=0087f0&lat=-29.793&lon=17.735&zoom=6")).toEqual([]);
    expect(parseExplicitCoords('{"latitude": -4.1062849, "longitude": 28.7033504}')).toEqual([]);
  });

  it("소수점을 문장 경계로 잘못 잘라 인용하지 않는다", () => {
    const text =
      "Analysts said the site sits at 30.36°N 76.85°E. That is 41 km south of Chandigarh and less than 25 km from the station.";
    const found = parseExplicitCoords(text);
    expect(found).toHaveLength(1);
    expect(found[0]!.quote).toBe("Analysts said the site sits at 30.36°N 76.85°E.");
  });

  it("소수점이 있는 숫자(9.4 nm)를 문장 끝으로 잘못 자르지 않는다", () => {
    const text =
      "Only one matches the pattern: 20° 52′ 40″N, 105° 54′ 27″E puts it 9.4 nm from the center at 163°, which is where an A17 belongs.";
    const found = parseExplicitCoords(text);
    expect(found).toHaveLength(1);
    expect(found[0]!.quote).toBe(text);
  });

  it("따옴표로 끝난 문장 인용도 온전히 남긴다", () => {
    const text = 'He said, "The site lies at 30.36°N 76.85°E." Next sentence starts here.';
    const found = parseExplicitCoords(text);
    expect(found).toHaveLength(1);
    expect(found[0]!.quote).toBe('He said, "The site lies at 30.36°N 76.85°E."');
  });

  it("같은 좌표 표기가 두 번 나와도 한 번만 돌려준다", () => {
    const found = parseExplicitCoords("At 30.36°N 76.85°E. Again at 30.36°N 76.85°E.");
    expect(found).toHaveLength(1);
  });

  it("한 글에 서로 다른 좌표가 둘이면 둘 다 읽는다", () => {
    const found = parseExplicitCoords(
      "Site A is at 30.36°N 76.85°E while site B sits at 30°21′N 76°50′E, said the report.",
    );
    expect(found).toHaveLength(2);
    expect(found.map((f) => f.precision).sort()).toEqual(["explicit-decimal", "explicit-dms"]);
  });
});

describe("신규·건설·확장 기지/시설 문맥 판별 (contextKind)", () => {
  it("신규 해군기지 건설 문맥이면 new-facility이고 원문 키워드를 남긴다", () => {
    const found = parseExplicitCoords(
      "North Korea is building a new naval base at 40.02°N 128.18°E, according to the report.",
    );
    expect(found).toHaveLength(1);
    expect(found[0]!.contextKind).toBe("new-facility");
    expect(found[0]!.contextKeywords).toEqual(expect.arrayContaining(["building", "new naval base"]));
    // 더 긴 표현(new naval base) 안의 짧은 키워드(new·base)는 중복으로 세지 않는다
    expect(found[0]!.contextKeywords.filter((k) => ["new", "base"].includes(k.toLowerCase()))).toEqual([]);
  });

  it("under construction·expanding 문맥도 new-facility다", () => {
    const a = parseExplicitCoords("The pier at 36.07°N 120.32°E is under construction, satellite images show.");
    expect(a[0]!.contextKind).toBe("new-facility");
    expect(a[0]!.contextKeywords).toContain("under construction");
    const b = parseExplicitCoords("China is expanding a submarine base near 22.10°N 113.50°E.");
    expect(b[0]!.contextKind).toBe("new-facility");
    expect(b[0]!.contextKeywords).toEqual(expect.arrayContaining(["expanding", "submarine base"]));
  });

  it("한국어 신규·건설 키워드도 잡는다", () => {
    const found = parseExplicitCoords("이 신규 잠수함 기지가 40.02°N 128.18°E에 건설 중이다.");
    expect(found).toHaveLength(1);
    expect(found[0]!.contextKind).toBe("new-facility");
    expect(found[0]!.contextKeywords).toEqual(expect.arrayContaining(["신규", "잠수함", "기지", "건설"]));
  });

  it("키워드가 없는 단순 위치·과거 사건 좌표는 general-coord이고 키워드는 비어 있다 (과잉 추측 금지)", () => {
    const plain = parseExplicitCoords("Shelling was reported near 48.50°N 37.80°E on Monday, officials said.");
    expect(plain).toHaveLength(1);
    expect(plain[0]!.contextKind).toBe("general-coord");
    expect(plain[0]!.contextKeywords).toEqual([]);

    const old = parseExplicitCoords("The 1944 battle took place around 49.20°N 35.10°E, historians note.");
    expect(old).toHaveLength(1);
    expect(old[0]!.contextKind).toBe("general-coord");
    expect(old[0]!.contextKeywords).toEqual([]);
  });

  it("좌표 문장이 아니라 앞뒤 문맥에 키워드가 있어도 잡는다", () => {
    const text =
      "Satellite imagery shows a new berth under construction. The quay is at 40.02°N 128.18°E. Analysts watch it closely.";
    const found = parseExplicitCoords(text);
    expect(found).toHaveLength(1);
    expect(found[0]!.contextKind).toBe("new-facility");
    expect(found[0]!.quote).toBe("The quay is at 40.02°N 128.18°E.");
  });

  it("classifyCoordContext는 키워드가 없으면 general-coord를 돌려준다", () => {
    expect(classifyCoordContext("coordinates at sea").contextKind).toBe("general-coord");
    expect(classifyCoordContext("a new airfield is planned").contextKind).toBe("new-facility");
    expect(findCoordContextKeywords("facility and facilities")).toEqual(["facility", "facilities"]);
  });

  it("new-facility 핀이 general-coord 핀보다 앞에 오고 같은 자리에서는 대표가 된다", () => {
    const general = extractReportCoords({
      id: "g",
      title: "Shelling report",
      url: "https://www.csis.org/analysis/shelling",
      at: "2026-12-30T00:00:00.000Z",
      source: "CSIS",
      origin: "research",
      text: "Shelling was reported near 40.02°N 128.18°E on Monday.",
    })[0]!;
    const newerGeneral = extractReportCoords({
      id: "g2",
      title: "Another report",
      url: "https://www.csis.org/analysis/other",
      at: "2026-12-31T00:00:00.000Z",
      source: "CSIS",
      origin: "research",
      text: "Fighting continued near 38.50°N 127.10°E this week.",
    })[0]!;
    const newFacility = extractReportCoords({
      id: "n",
      title: "New naval base",
      url: "https://www.csis.org/analysis/new-base",
      at: "2026-12-30T00:00:00.000Z",
      source: "CSIS",
      origin: "research",
      text: "North Korea is building a new naval base at 40.021°N 128.181°E.",
    })[0]!;
    expect(general.contextKind).toBe("general-coord");
    expect(newerGeneral.contextKind).toBe("general-coord");
    expect(newFacility.contextKind).toBe("new-facility");

    const pins = groupReportCoordPins([general, newerGeneral, newFacility]);
    expect(pins).toHaveLength(2);
    // 신규 기지 문맥 핀이 먼저
    expect(pins[0]!.contextKind).toBe("new-facility");
    expect(pins[0]!.reports[0]!.id).toBe(newFacility.id);
    expect(pins[0]!.contextKeywords.map((k) => k.toLowerCase())).toEqual(expect.arrayContaining(["new naval base", "building"]));
    expect(pins[1]!.contextKind).toBe("general-coord");
    expect(pins[1]!.contextKeywords).toEqual([]);

    // 같은 자리(1.2km 안)의 일반 좌표 보고는 신규 기지 문맥 핀 하나로 묶인다
    expect(pins[0]!.count).toBe(2);
    const fc = buildReportCoordPinFeatureCollection(pins);
    expect(fc.features[0]!.properties).toMatchObject({ contextKind: "new-facility", count: 2 });
  });

  it("extractReportCoords는 문맥 필드를 레코드에 그대로 남긴다", () => {
    const records = extractReportCoords({
      id: "csis-n",
      title: "China builds new submarine base",
      url: "https://www.csis.org/analysis/sub-base",
      at: "2027-01-01T00:00:00.000Z",
      source: "CSIS",
      origin: "research",
      text: "Imagery shows a new quay at 36.07°N 120.32°E.",
    });
    expect(records).toHaveLength(1);
    expect(records[0]!.contextKind).toBe("new-facility");
    expect(records[0]!.contextKeywords).toEqual(expect.arrayContaining(["new submarine base", "builds"]));
  });
});

describe("validLatLon", () => {
  it("범위 안 좌표만 통과한다", () => {
    expect(validLatLon(36.07, 120.32)).toEqual({ lat: 36.07, lon: 120.32 });
    expect(validLatLon(-90, 180)).toEqual({ lat: -90, lon: 180 });
    expect(validLatLon(90.0001, 0)).toBeNull();
    expect(validLatLon(0, -180.0001)).toBeNull();
    expect(validLatLon(0, 0)).toBeNull();
    expect(validLatLon(Number.NaN, 10)).toBeNull();
  });
});

describe("classifyCoordSource — 출처 도메인 화이트리스트", () => {
  it("공식 기관(.gov/.mil)을 official로 분류한다", () => {
    expect(classifyCoordSource("https://www.defense.gov/News/Release/")).toMatchObject({ tier: "official", whitelisted: true, domain: "defense.gov" });
    expect(classifyCoordSource("https://www.pacom.mil/Media/")).toMatchObject({ tier: "official", whitelisted: true, domain: "pacom.mil" });
    expect(classifyCoordSource("https://www.gov.uk/government/news/x")).toMatchObject({ tier: "official", whitelisted: true });
    expect(classifyCoordSource("https://www.iaea.org/news/x")).toMatchObject({ tier: "official", whitelisted: true });
    expect(isGovernmentHost("defense.gov")).toBe(true);
    expect(isGovernmentHost("example.com")).toBe(false);
  });

  it("연구기관 도메인을 research로 분류한다", () => {
    for (const url of [
      "https://www.csis.org/analysis/china-submarine-base",
      "https://beyondparallel.csis.org/something",
      "https://www.38north.org/2027/01/sinpo/",
      "https://fas.org/publication/nuclear/",
      "https://www.understandingwar.org/backgrounder/x",
      "https://www.iiss.org/online-analysis/x",
      "https://www.rusi.org/explore-our-research/x",
      "https://www.sipri.org/publications/x",
      "https://www.armscontrolwonk.com/archive/x",
    ]) {
      expect(classifyCoordSource(url), url).toMatchObject({ tier: "research", whitelisted: true });
    }
  });

  it("방산 전문매체를 press로 분류한다", () => {
    expect(classifyCoordSource("https://www.navalnews.com/naval-news/2027/01/x/")).toMatchObject({ tier: "press", whitelisted: true });
    expect(classifyCoordSource("https://www.janes.com/defence-news/x")).toMatchObject({ tier: "press", whitelisted: true });
  });

  it("화이트리스트 밖 도메인은 other로 표시한다", () => {
    const res = classifyCoordSource("https://random-blog.example/post/1");
    expect(res.tier).toBe("other");
    expect(res.whitelisted).toBe(false);
    expect(res.domain).toBe("random-blog.example");
    expect(classifyCoordSource("")).toEqual({ tier: "other", whitelisted: false, domain: "" });
  });

  it("csis.org를 사칭한 다른 도메인은 research가 아니다", () => {
    expect(classifyCoordSource("https://csis.org.evil.example/a")).toMatchObject({ tier: "other", whitelisted: false });
    expect(classifyCoordSource("https://notcsis.org/a")).toMatchObject({ tier: "other", whitelisted: false });
  });
});

describe("extractReportCoords / collectReportCoordRecords", () => {
  const base: ReportCoordSource = {
    id: "csis-1",
    title: "Sinpo South Shipyard activity",
    url: "https://www.csis.org/analysis/sinpo-activity",
    at: "2027-01-01T01:00:00.000Z",
    source: "CSIS",
    origin: "research",
    text: "A new quay appears at 40.02°N 128.18°E in imagery reviewed this month.",
  };

  it("원문 좌표를 출처·화이트리스트·시각과 함께 레코드로 만든다", () => {
    const records = extractReportCoords(base);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      lat: 40.02,
      lon: 128.18,
      coordText: "40.02°N 128.18°E",
      precision: "explicit-decimal",
      title: "Sinpo South Shipyard activity",
      source: "CSIS",
      domain: "csis.org",
      whitelist: { tier: "research", whitelisted: true, domain: "csis.org" },
      url: base.url,
      at: base.at,
      origin: "research",
    });
    expect(records[0]!.quote).toContain("40.02°N 128.18°E");
  });

  it("좌표가 없는 글은 빈 배열이다 (핀을 만들지 않는다)", () => {
    expect(extractReportCoords({ ...base, text: "No numbers here, only commentary about the shipyard." })).toEqual([]);
    expect(collectReportCoordRecords([base, { ...base, id: "x", text: "nothing here" }])).toHaveLength(1);
  });

  it("제목에만 좌표가 있어도 읽는다", () => {
    const records = extractReportCoords({ ...base, title: "Imagery of 40.02°N 128.18°E berth", text: "Summary without numbers." });
    expect(records).toHaveLength(1);
    expect(records[0]!.quote).toContain("40.02°N 128.18°E");
  });
});

describe("groupReportCoordPins — 겹침 방지", () => {
  const mk = (over: Partial<ReportCoordSource> & { id: string; text: string }) => {
    const src: ReportCoordSource = {
      id: over.id,
      title: over.title ?? `Report ${over.id}`,
      url: over.url ?? "https://www.csis.org/analysis/x",
      at: over.at ?? "2027-01-01T00:00:00.000Z",
      source: over.source ?? "CSIS",
      origin: over.origin ?? "research",
      text: over.text,
    };
    return extractReportCoords(src)[0]!;
  };

  it("1.2km 안쪽 보고를 한 핀으로 묶고 대표 보고(화이트리스트 우선)를 앞에 둔다", () => {
    const a = mk({ id: "a", text: "Site at 40.020°N 128.180°E per blog.", url: "https://random.example/x", source: "Blog" });
    const b = mk({ id: "b", text: "Site at 40.021°N 128.181°E per CSIS.", url: "https://www.csis.org/analysis/x" });
    const pins = groupReportCoordPins([a, b]);
    expect(pins).toHaveLength(1);
    expect(pins[0]!.count).toBe(2);
    expect(pins[0]!.reports[0]!.source).toBe("CSIS");
    expect(pins[0]!.lat).toBeCloseTo(40.021, 6);
    expect(pins[0]!.reports[1]!.source).toBe("Blog");
  });

  it("1.2km 넘게 떨어진 좌표는 별도 핀으로 둔다", () => {
    const a = mk({ id: "a", text: "Site A at 40.02°N 128.18°E." });
    const b = mk({ id: "b", text: "Site B at 40.12°N 128.18°E." });
    const pins = groupReportCoordPins([a, b]);
    expect(pins).toHaveLength(2);
  });

  it("같은 자리면 도분초 표기를 대표로 십진 표기보다 앞에 둔다", () => {
    const dec = mk({ id: "dec", text: "At 40.07°N 128.10°E." });
    const dms = mk({ id: "dms", text: "At 40°04′12″N 128°06′00″E." });
    const pins = groupReportCoordPins([dec, dms]);
    expect(pins).toHaveLength(1);
    expect(pins[0]!.precision).toBe("explicit-dms");
    expect(pins[0]!.coordText).toBe("40°04′12″N 128°06′00″E");
  });

  it("GeoJSON FeatureCollection은 핀마다 Point 하나를 만든다 (경도, 위도 순서)", () => {
    const rec = mk({ id: "a", text: "Site at 40.02°N 128.18°E." });
    const fc = buildReportCoordPinFeatureCollection(groupReportCoordPins([rec]));
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]!.geometry).toEqual({ type: "Point", coordinates: [128.18, 40.02] });
    expect(fc.features[0]!.properties).toMatchObject({ id: fc.features[0]!.id, precision: "explicit-decimal", count: 1 });
    expect(buildReportCoordPinFeatureCollection([]).features).toEqual([]);
  });
});

describe("sentenceAround", () => {
  it("좌표가 문장 가운데 있으면 그 문장을 잘라낸다", () => {
    const text = "First sentence. The base is at 36.07°N 120.32°E according to the report. Last sentence.";
    const start = text.indexOf("36.07");
    expect(sentenceAround(text, start, start + 16)).toBe("The base is at 36.07°N 120.32°E according to the report.");
  });

  it("줄바꿈을 넘어 문장을 합치지 않는다", () => {
    const text = "Title line\nBody says at 36.07°N 120.32°E here.\nNext line";
    const start = text.indexOf("36.07");
    expect(sentenceAround(text, start, start + 16)).toBe("Body says at 36.07°N 120.32°E here.");
  });
});
