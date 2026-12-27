/**
 * 지도 위 호버 — “이게 뭔지” 평문 설명.
 *
 * CursorHoverCard 는 이미 마우스 옆에 뜨지만, 파이프·케이블·항모 등은
 * 레이어 ID 매핑이 비어 짧은 이름만 보였다. 여기서 종류 → 레이어 ID → 설명.
 */

import type { TransportPath } from "@/data/geoTypes";
import { getSourceNote } from "@/data/sourceCatalog";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { HoverCard } from "@/components/globe/types";

type Bi = { ko: string; en: string };

function pick(bi: Bi, lang: LabelLanguage): string {
  return lang === "en" ? bi.en : bi.ko;
}

/** path.kind → sourceCatalog / 설명 키 */
export function layerIdFromPathKind(kind: TransportPath["kind"]): string | null {
  switch (kind) {
    case "oil-pipeline":
      return "oil-pipelines";
    case "gas-pipeline":
      return "gas-pipelines";
    case "subsea-pipeline":
      return "subsea-pipelines";
    case "shipping-lane":
      return "trade-routes";
    case "maritime-route":
      return "maritime-routes";
    case "submarine-cable":
      return "submarine-cables";
    case "bri-trade":
      return "bri-trade";
    case "strategic-corridor":
      return "strategic-corridors";
    case "us-dfc-supply":
      return "us-dfc-supply";
    case "axis-link":
      return "axis-network";
    case "crink-infra":
      return "crink-osm-infra";
    case "arms-embargo":
      return "arms-embargo-zones";
    case "lsib-boundary":
    case "country-border":
      return "lsib-boundary";
    case "rail":
      return "railroads";
    case "road":
      return "roads";
    case "gta-trade-measure":
      return "gta-interventions";
    case "recon-orbit":
      return "recon-satellites";
    case "coastline":
      return null;
    case "gev-track-trail":
      return null;
    case "dispute-zone":
    case "dispute-hatch":
    case "dispute-boundary":
      return "dispute-zones-me";
    case "conflict-hatch":
      return "conflict-zones";
    case "ship-movement-trail":
      return "weekly-ship-moves";
    case "neptun-trail":
    case "neptun-projection":
    case "neptun-trail-archived":
      return "neptun";
    case "ukraine-ru-front":
    case "ukraine-ua-front":
    case "ukraine-contested-front":
    case "ukraine-combat-zone":
    case "ukraine-ru-claim":
    case "ukraine-ua-claim":
    case "ukraine-ua-gain":
    case "ukraine-ru-occupied":
    case "ukraine-ua-occupied":
    case "ukraine-ru-occupied-hatch":
    case "ukraine-ua-occupied-hatch":
    case "ukraine-ru-claim-hatch":
    case "ukraine-ua-claim-hatch":
    case "ua-axis":
    case "ru-axis":
    case "ua-advance":
    case "ru-advance":
    case "msr":
      return "viina-ukraine-control";
    default:
      return null;
  }
}

/** static point.kind → 설명 키 */
export function layerIdFromStaticKind(kind: string): string | null {
  switch (kind) {
    case "military-base":
      return "military-bases";
    case "nuclear-site":
      return "nuclear-sites";
    case "resource":
      return "critical-minerals";
    case "lng-terminal":
      return "lng-terminals";
    case "oil-refinery":
      return "oil-refineries";
    case "dam":
      return "dams";
    case "cable-landing":
      return "submarine-cables";
    case "internet-exchange":
      return "internet-exchanges";
    case "refugee-camp":
      return "refugee-camps";
    case "ucdp-event":
      return "ucdp-events";
    case "ai-data-center":
      return "ai-data-centers";
    case "economic-center":
      return "economic-centers";
    case "sanctions-entity":
      return "sanctions-entities";
    case "chokepoint":
    case "logistics-hub":
    case "critical-node":
      return "critical-nodes";
    case "submarine-tunnel":
      return "tunnels";
    case "space-launch":
      return "space-launches";
    case "gem-coal-plant":
    case "gem-coal-mine":
    case "gem-coal-terminal":
    case "gem-nuclear":
    case "gem-solar":
    case "gem-wind":
    case "gem-hydro":
    case "gem-geothermal":
    case "gem-bioenergy":
    case "gem-oil-gas-plant":
    case "gem-oil-gas-extraction":
    case "gem-iron-ore":
    case "gem-cement":
    case "gem-steel":
    case "gem-chemical":
      return "gem-facilities";
    default:
      return null;
  }
}

/**
 * 모르는 사람도 읽히는 한두 문장.
 * 약어는 괄호로 풀어 씀.
 */
const LAYER_EXPLAIN: Record<string, Bi> = {
  "oil-pipelines": {
    ko: "원유·NGL(천연가스액)을 나르는 송유관입니다. GEM(Global Energy Monitor, 글로벌 에너지 모니터) 공개 목록을 지도에 올린 것이며, 실시간 유량이 아닙니다.",
    en: "Oil/NGL pipelines from GEM (Global Energy Monitor). Static infrastructure map — not live flow.",
  },
  "gas-pipelines": {
    ko: "천연가스를 나르는 전송관입니다. GEM(Global Energy Monitor) 공개 목록 기반이며, 실시간 공급량이 아닙니다.",
    en: "Gas transmission pipelines from GEM (Global Energy Monitor). Not live throughput.",
  },
  "subsea-pipelines": {
    ko: "바다 밑 석유·가스관입니다. GEM과 EMODnet(유럽 해양 관측·데이터망) 공개 자료를 합친 스냅샷입니다.",
    en: "Offshore oil/gas pipelines from GEM and EMODnet. A curated snapshot, not live sensors.",
  },
  "lng-terminals": {
    ko: "LNG(액화천연가스)를 싣고 내리는 터미널 위치입니다. GEM 공개 목록 기반입니다.",
    en: "LNG (liquefied natural gas) terminals from GEM.",
  },
  "oil-refineries": {
    ko: "석유를 휘발유·경유 등으로 가공하는 정유공장 위치입니다. Climate TRACE(CC BY 4.0) 공개 목록 기반입니다.",
    en: "Oil refineries from Climate TRACE (CC BY 4.0).",
  },
  "dams": {
    ko: "저수용량 1,000백만㎥↑ 또는 높이 100m↑ 같은 대형 댐 위치입니다. Global Dam Watch v1.0(CC BY 4.0) 공개 목록 기반입니다.",
    en: "Large dams (Global Dam Watch v1.0, CC BY 4.0).",
  },
  "gem-facilities": {
    ko: "발전·채굴·산업 시설 위치입니다. GEM(Global Energy Monitor)이 공개한 인프라 목록을 올립니다.",
    en: "Power, mining, and industrial sites from GEM (Global Energy Monitor).",
  },
  "trade-routes": {
    ko: "오래 쓰인 주요 해상 항로 패턴입니다. 지금 그 배를 따라가는 AIS(선박자동식별) 항적이 아닙니다.",
    en: "Schematic major shipping lanes — not live AIS vessel tracks.",
  },
  "maritime-routes": {
    ko: "항만·초크포인트를 이은 해상 운송 샘플 항로입니다. 점선으로 흐르며, 실제 배 한 척의 AIS 항적이 아닙니다.",
    en: "Sample maritime routes between ports/chokepoints (animated dashes) — not a live AIS track of one ship.",
  },
  countries: {
    ko: "국가 영토 윤곽입니다. 진영(NATO·CRINK 등) 색칠과는 다른 기본 지도 레이어입니다.",
    en: "Country territory outline — separate from alliance bloc fills.",
  },
  "crink-osm-infra": {
    ko: "CRINK권 OpenStreetMap 인프라(송전·파이프·철도·도로 등)입니다. 공개 지도 기반 스냅샷입니다.",
    en: "CRINK-area OSM infrastructure (power, pipes, rail, roads) — a public map snapshot.",
  },
  "east-asia-adiz": {
    ko: "동아시아 방공식별구역(ADIZ) 윤곽입니다. 영공이 아니라 식별·대응 구역입니다.",
    en: "East Asia ADIZ outlines — identification zones, not sovereign airspace.",
  },
  "lsib-boundary": {
    ko: "미국 국무부 LSIB 등 공개 국제 국경선입니다. 점선은 분쟁·미정 구간일 수 있습니다.",
    en: "International boundaries (e.g. US State Dept LSIB). Dashed segments may be disputed or unsettled.",
  },
  railroads: {
    ko: "철도 노선입니다. 공개 지도 데이터 기반이며 실시간 열차 위치가 아닙니다.",
    en: "Railway lines from public map data — not live train positions.",
  },
  roads: {
    ko: "주요 도로망입니다. 공개 지도 데이터 기반입니다.",
    en: "Major roads from public map data.",
  },
  "gta-interventions": {
    ko: "GTA(Global Trade Alert) 무역조치·개입 연결입니다. 국가 간 조치 관계를 호로 그립니다.",
    en: "GTA (Global Trade Alert) trade-measure links as arcs between countries.",
  },
  "submarine-cables": {
    ko: "바다 밑 통신 케이블·착륙점입니다. 인터넷·통신이 지나가는 공개 케이블 지도입니다.",
    en: "Undersea telecom cables and landings from public cable datasets.",
  },
  "critical-nodes": {
    ko: "끊기면 아픈 물류·에너지·통신 급소(초크포인트·핵심 거점)입니다. 공개 전략 거점을 모아 둔 레이어입니다.",
    en: "Strategic chokepoints and critical hubs — curated public geography, not secret intel.",
  },
  tunnels: {
    ko: "해저터널·관심 통로입니다. 우리가 큐레이션한 위치 목록입니다.",
    en: "Subsea tunnel / passage points from our curated seed list.",
  },
  "military-bases": {
    ko: "공개 지도의 군사기지입니다. 기본은 미군이며, 한국·일본·필리핀·동유럽 NATO는 레이어에서 따로 켭니다.",
    en: "Military installations from public geodata. US bases are on by default; ROK, Japan, Philippines, and eastern NATO are separate checkboxes.",
  },
  "us-carriers": {
    ko: "미 항모의 대략 위치입니다. USNI(미국해군협회) News·CENTCOM(미 중부사령부)·공개 보도를 종합한 스냅샷이며, 군 실시간 추적이 아닙니다.",
    en: "Approx. U.S. carrier positions from USNI News, CENTCOM, and open reporting — not live military tracking.",
  },
  "nuclear-sites": {
    ko: "원자력·핵 관련 공개 시설 위치입니다. IAEA(국제원자력기구)·NTI(핵위협방지구상) 등 공개 목록 기반입니다.",
    en: "Nuclear-related sites from public lists (IAEA, NTI, and similar).",
  },
  "critical-minerals": {
    ko: "주요 광물·자원 관련 지점입니다. 미 지질조사국(USGS) 등 공개 자료를 참고합니다.",
    en: "Mineral / resource points informed by the US Geological Survey (USGS) and public datasets.",
  },
  "resource-deposits": {
    ko: "자원 매장 범위의 개략 윤곽입니다. 우리가 정리한 외곽선이며 정확한 매장량이 아닙니다.",
    en: "Approximate deposit outlines we curated — not reserve estimates.",
  },
  "internet-exchanges": {
    ko: "인터넷 교환점(IXP) 등 네트워크 거점입니다.",
    en: "Internet exchange / network hubs.",
  },
  "ai-data-centers": {
    ko: "대형 AI·클라우드 데이터센터로 알려진 거점입니다. 공개 자료 기반입니다.",
    en: "Known large AI/cloud data-center hubs from public sources.",
  },
  "economic-centers": {
    ko: "금융·무역·도시 규모로 본 경제 중심지입니다.",
    en: "Economic hubs scored by finance, trade, and urban scale.",
  },
  "sanctions-entities": {
    ko: "제재 목록에 오른 대상의 공개 위치 힌트입니다. OFAC(미국 해외자산통제국)·UN(유엔)·EU(유럽연합) 등 공개 목록 기반입니다.",
    en: "Sanctions-list entities from OFAC, UN, EU, and similar public lists.",
  },
  "arms-embargo-zones": {
    ko: "무기 금수가 걸린 국가·구역입니다. 공개 제재·금수 목록 기반입니다.",
    en: "Arms-embargo countries/zones from public embargo lists.",
  },
  "refugee-camps": {
    ko: "난민 캠프 등 인도적 거점입니다. UNHCR(유엔난민기구) 계열 공개 자료 기반입니다.",
    en: "Refugee camps / humanitarian sites from UNHCR-linked public data.",
  },
  "ucdp-events": {
    ko: "UCDP(웁살라 분쟁데이터프로그램)가 기록한 과거 분쟁 사건입니다. 실시간 속보가 아닙니다.",
    en: "Historical conflict events from UCDP (Uppsala Conflict Data Program) — not live breaking news.",
  },
  "firms-fires": {
    ko: "미 항공우주국(NASA) 위성 열점입니다. 산불·공장·폭격 흔적이 섞일 수 있어, 전투로 단정하지 마십시오.",
    en: "NASA Satellite Thermal heat detections — wildfire, industry, and strikes can mix; not confirmed combat.",
  },
  ais: {
    ko: "AIS로 위치를 보내는 선박입니다. 군함·상선을 함께 보여 주며, 끈 배나 위장 송신은 빠지거나 틀릴 수 있습니다.",
    en: "Vessels broadcasting AIS — military and merchant ships together. Dark or spoofed ships may be missing or wrong.",
  },
  "disguised-vessels": {
    ko: "위장·다크플리트로 관심 있는 선박 시드입니다. GFW 키가 켜져 있으면 Global Fishing Watch의 AIS 꺼짐 의심·해상 접촉 이벤트도 함께 보여 줍니다. 둘 다 알고리즘·목록 추정이며 법적 확정이 아닙니다.",
    en: "Watchlist matches for disguised / dark-fleet vessels. With a Global Fishing Watch token, GFW AIS-disabling and at-sea encounter estimates are mixed in — algorithmic, not a legal finding.",
  },
  "air-traffic": {
    ko: "민항기 공개 항적(ADS-B)입니다. 수신 범위 밖은 안 보입니다. 항공기를 누르면 국가·기종 정보가 옆에 열립니다.",
    en: "Public civilian ADS-B tracks — outside coverage may be missing. Click an aircraft for country and airframe info.",
  },
  "military-activity": {
    ko: "군용기 공개 항적입니다. 항공기를 누르면 국가와 군사자산 정보가 옆에 열립니다.",
    en: "Military aircraft on public tracks. Click one for country and asset details.",
  },
  neptun: {
    ko: "우크라이나 상공의 드론·미사일 위협을 공개 지도(NEPTUN)로 따라갑니다. 비공식 자료입니다.",
    en: "Ukraine air threats (drones/missiles) from the NEPTUN public map — unofficial.",
  },
  "viina-ukraine-control": {
    ko: "누가 어디를 잡고 있는지 보여 주는 전선·통제면입니다. 우크라뿐 아니라 중동 전장도 LiveUA 공개 자료로 같이 볼 수 있습니다.",
    en: "Who holds what — front and control areas. Ukraine and other theaters from LiveUA open data.",
  },
  ukraine: {
    ko: "누가 어디를 잡고 있는지 보여 주는 전선·통제면입니다. 우크라뿐 아니라 중동 전장도 LiveUA 공개 자료로 같이 볼 수 있습니다.",
    en: "Who holds what — front and control areas. Ukraine and other theaters from LiveUA open data.",
  },
  "tzeva-adom": {
    ko: "이스라엘 민간 로켓·공습 경보 구역입니다. 공식 경보 피드 기반입니다.",
    en: "Israeli public rocket / air-raid alert areas.",
  },
  "ukmto-incidents": {
    ko: "UKMTO(영국해상통상부) 상선 보안 경보입니다.",
    en: "UKMTO merchant-vessel security warnings.",
  },
  "navarea-warnings": {
    ko: "NAVAREA 항행경보 — 선박이 피해야 할 해역 공지입니다.",
    en: "NAVAREA navigational warnings for mariners.",
  },
  "launch-impact-zones": {
    ko: "공식 항행경고·NOTAM에 발사체·탄도미사일·재진입·낙하물 위험구역이 적힌 것만 모은 레이어입니다. 빨간 점선과 앰버 빗금으로 표시하며, 발사·피격 여부는 공식 확인 전 단정하지 않습니다.",
    en: "Official warning / NOTAM zones that cite launch-vehicle, ballistic-missile, re-entry or falling-debris hazard wording — red dashed boundary with amber hatch. Launch or strike is not asserted until officially confirmed.",
  },
  "military-exercises": {
    ko: "공개 보도·항행 공지 기반 군사 훈련 구역입니다.",
    en: "Military exercise zones from open reporting / notices.",
  },
  "escalation-signals": {
    ko: "기사에 ‘임계선을 넘는’ 표현이 있는지 규칙으로 표시한 확전 신호입니다. 의도·확률 판정이 아닙니다.",
    en: "Rule-based escalation cues in news text — not intent or probability.",
  },
  "newfeeds-iran": {
    ko: "이란·중동 공격 관련 공개 소식 핀입니다.",
    en: "Iran / Middle East attack-related public news pins.",
  },
  "conflict-events": {
    ko: "전장 공격·교전 보도를 사건 단위로 묶은 핀입니다. 좌표는 지명이 맞을 때만 찍히며, 소스 수가 신뢰 등급입니다.",
    en: "Battlefield attack/clash reports clustered into incidents. Pins only when a place matches; source count is the confidence signal.",
  },
  "telegram-osint": {
    ko: "텔레그램 공개 채널 속보입니다. 미확인 전언이며 절반 미리보기만 보입니다.",
    en: "Telegram public-channel OSINT — unverified; half preview only.",
  },
  "conflict-zones": {
    ko: "뉴스·사건으로 추정한 긴장·충돌 구역입니다. 확정 전선이 아닐 수 있습니다.",
    en: "Tension / clash zones inferred from events — may not be a confirmed front.",
  },
  "dispute-zones-me": {
    ko: "영토·외교 분쟁·긴장 구역 표시입니다.",
    en: "Territorial / diplomatic dispute and tension outlines.",
  },
  "gps-interference": {
    ko: "항공기 GNSS(위성항법) 이상 비율로 추정한 GPS 간섭 구역입니다. 재머 위치가 아닙니다. 지자기 폭풍(Kp 5 이상) 때는 자연 요인으로도 이상 보고가 늘 수 있습니다.",
    en: "Estimated GPS interference from aircraft GNSS anomalies — not jammer locations. Geomagnetic storms (Kp 5 or higher) can also raise anomaly reports.",
  },
  "recon-satellites": {
    ko: "정찰 계열로 분류된 위성의 이론상 가시권입니다. 실제 촬영 활동이 아닙니다.",
    en: "Theoretical horizon of recon-family satellites — not proof of imaging.",
  },
  "space-launches": {
    ko: "우주 발사 관련 공개 일정·위치입니다.",
    en: "Public space-launch related points.",
  },
  "missile-silos": {
    ko: "미사일 사일로로 알려진 지점입니다. 공개 연구 자료를 모은 것이며, 전부 확인된 실전부대가 아닐 수 있습니다.",
    en: "Missile silo / candidate sites from open research — not all confirmed active.",
  },
  "strategic-missile-bases": {
    ko: "전략미사일 부대가 있는 곳으로 알려진 공개 지점입니다.",
    en: "Strategic missile basing points from open-source order of battle.",
  },
  "missile-launch-tests": {
    ko: "미사일 시험·발사와 관련된 공개 지점입니다.",
    en: "Missile test / launch related public sites.",
  },
  "axis-network": {
    ko: "중국·러시아·이란·북한(CRINK)과 파트너를 잇는 관계선입니다. 공개 자료로 그린 스케치이며, 비밀 동맹 점수가 아닙니다.",
    en: "CRINK axis (China, Russia, Iran, DPRK) hub links to partners — a public geopolitics sketch, not a secret alliance meter.",
  },
  "axis-hub": {
    ko: "CRINK 네 나라(중국·러시아·이란·북한) 영토를 빨간 면으로 표시합니다. 동맹 조약이 아니라 축 허브 윤곽입니다.",
    en: "CRINK hub countries (China, Russia, Iran, DPRK) as a red fill — hub outline, not a formal alliance treaty.",
  },
  "axis-satellite": {
    ko: "CRINK 축에 연계된 협력·파트너 영토입니다. 허브와 같은 빨강이지만 더 옅게 칠해 연계국임을 구분합니다.",
    en: "CRINK-aligned partner / spoke countries — same red family as hubs, painted lighter to mark the spoke tier.",
  },
  "allied-blocs": {
    ko: "진영 모드 ① 서방 / 반서방 — 대항 구도입니다. NATO·AUKUS·QUAD·미국 동맹과 CRINK 반서방이 정면으로 맞서고 억제하는 구도를 나라 면으로 칠합니다. Natural Earth 국경을 쓰며 정밀 영유권 주장이 아닙니다.",
    en: "Faction mode ① West / Anti-West — adversarial blocs: NATO, AUKUS, QUAD and US treaty allies against CRINK. Painted on Natural Earth borders — not a legal boundary claim.",
  },
  "swing-blocs": {
    ko: "진영 모드 ② 스윙 및 브릭스 — 대항 구도가 아니라 실리·줄타기 한 묶음입니다. 인도·사우디아라비아·UAE·튀르키예·브라질·인도네시아·남아공·이집트가 제재 우회·결제 통화·해협·원자재·양다리 방산으로 캐스팅보트를 쥡니다. 앰버/골드 국토 면은 어느 진영에도 속하지 않는다는 표시입니다.",
    en: "Faction mode ② Swing · BRICS+ — not an adversarial bloc but one hedging basket: India, Saudi Arabia, the UAE, Türkiye, Brazil, Indonesia, South Africa and Egypt hold swing votes through sanctions workarounds, payment currencies, chokepoints, resources and two-way defence ties. Amber/gold fill means it belongs to neither adversarial camp.",
  },
  "island-chains": {
    ko: "중국 도련선과 미국 인도·태평양 방어선·대만 화약고를 선으로 그린 대치 구도입니다. 공식 경계가 아닙니다.",
    en: "China island-chain lines, U.S. Indo-Pacific defense arcs, and Taiwan flashpoint sketch — not official borders.",
  },
  "gdelt-war": {
    ko: "전쟁·무력 충돌 관련 보도를 지도에 찍은 빨간 점입니다. GDELT 등 공개 사건 자료를 씁니다.",
    en: "War/conflict news dens as red map points from public event feeds such as GDELT.",
  },
  "news-stream-neon": {
    ko: "핵심 지역 뉴스입니다. 지정학에서는 전쟁·긴장 기사(빨간 네온), 지경학에서는 거시·시장 기사(초록 네온)만 올립니다.",
    en: "Regional news dens — conflict mode shows war/tension (red neon); economy mode shows macro/market only (green neon).",
  },
  firms: {
    ko: "미 항공우주국(NASA) 위성 열점입니다. 산불·공장·폭격 흔적이 섞일 수 있어, 전투로 단정하지 마십시오.",
    en: "NASA Satellite Thermal heat detections — wildfire, industry, and strikes can mix; not confirmed combat.",
  },
  "cloud-cover": {
    ko: "NOAA/NESDIS GMGSI 장파 적외(약 12µm) 전 지구 구름 합성입니다. 구름 꼭대기가 차가울수록 밝게 나오고, 맑은 하늘은 비워 둔니다. 1시간 간격이며 자료 지연은 2~3시간, 위성 고도 한계로 위도 ±72° 너머는 비어 있습니다.",
    en: "NOAA/NESDIS GMGSI longwave infrared (~12 µm) global cloud composite. Colder cloud tops show brighter; clear sky is left transparent. Hourly composite, pinned to the whole hour 3 h back (data lag 2–3 h); latitudes beyond ±72° are outside the geostationary view.",
  },
  "ai-dc": {
    ko: "대형 AI·클라우드 데이터센터로 알려진 거점입니다. 공개 자료 기반입니다.",
    en: "Known large AI/cloud data-center hubs from public sources.",
  },
  "bri-trade": {
    ko: "BRI(Belt and Road Initiative, 일대일로) 무역·운송 연결을 그린 선입니다.",
    en: "BRI (Belt and Road Initiative) trade/transport connectivity arcs.",
  },
  "strategic-corridors": {
    ko: "전략 물류·군수 회랑입니다. LOD는 BRI·초크·길이 등 정량 합성 점수(corridor-ranks)로 나뉩니다.",
    en: "Strategic logistics / military corridors. LOD uses composite quantitative ranks (BRI, choke, length).",
  },
  "us-dfc-supply": {
    ko: "DFC(미국 국제개발금융공사) 개발금융 공급망을 그린 선입니다.",
    en: "U.S. DFC (Development Finance Corporation) project connectivity arcs.",
  },
  "weekly-ship-moves": {
    ko: "주간 함선 이동 — USNI 등 공개 관측을 이은 연결선입니다. 연속 AIS 항적이 아닙니다.",
    en: "Weekly ship moves from open reports (e.g. USNI) — linked fixes, not continuous AIS tracks.",
  },
  "china-theater-incidents": {
    ko: "동아시아(대만·일본·필리핀·미·중) 대치·마찰 지점입니다. 공개 사건 앵커입니다.",
    en: "East Asia standoff / friction dens from open incident anchors.",
  },
  "korea-missile-incidents": {
    ko: "북한 미사일·무기 시험 관련 발생지 앵커입니다. 탄착 확정이 아닙니다.",
    en: "DPRK missile / weapons-test dens — not confirmed splash points.",
  },
  "ukraine-strikes-russia": {
    ko: "우크라이나가 러시아를 때렸다고 보도된 핫스팟입니다. 뉴스 스트림이 갱신되면 같이 최신화됩니다. 궤적은 미확인일 수 있습니다.",
    en: "Reported Ukraine→Russia strike hotspots. Updates with the news stream; trajectories may be unverified.",
  },
  "reef-watch": {
    ko: "남중국해 암초·시설 관심 지점입니다. ReefWatch 공개 피처 기반입니다.",
    en: "South China Sea reef / feature watch points from ReefWatch.",
  },
  "nuclear-warheads": {
    ko: "각국 핵탄두 보유 수 공개 통계(OWID·FAS 등)를 아이콘으로 보여 줍니다.",
    en: "National nuclear warhead stockpile figures (e.g. OWID / FAS) as icons.",
  },
};

export function explainLayer(layerId: string | null | undefined, lang: LabelLanguage): string | null {
  if (!layerId) return null;
  const aliases: Record<string, string> = {
    firms: "firms-fires",
    "ai-dc": "ai-data-centers",
    "gdelt-ocean": "gdelt-war",
    "gdelt-diplomatic": "gdelt-war",
    "gdelt-protest": "gdelt-war",
    "allied-logistics-corridors": "strategic-corridors",
    clouds: "cloud-cover",
  };
  const resolved = aliases[layerId] ?? layerId;
  const bi = LAYER_EXPLAIN[resolved] ?? LAYER_EXPLAIN[layerId];
  return bi ? pick(bi, lang) : null;
}

/** body가 비었을 때 평문 설명을 채운다. 있으면 유지하되, 진영 소속 설명 뒤에 레이어 한 줄을 보강. */
export function withLayerExplain(
  card: HoverCard,
  layerId: string | null,
  lang: LabelLanguage,
): HoverCard {
  if (!layerId || card.kind === "ocean" || card.kind === "military-zone") return card;
  const explain = explainLayer(layerId, lang);
  const note = getSourceNote(layerId);
  let next = card;
  if (explain) {
    const bodyTrim = card.body?.trim() ?? "";
    if (!bodyTrim) {
      next = { ...next, body: explain };
    } else if (
      (layerId === "allied-blocs" ||
        layerId === "swing-blocs" ||
        layerId === "axis-hub" ||
        layerId === "axis-satellite") &&
      !bodyTrim.includes(explain.slice(0, 12))
    ) {
      // 소속 설명 + 레이어 전체 의미
      next = { ...next, body: `${bodyTrim}\n\n${explain}` };
    }
  }
  if (note) {
    const caption = `${note.attribution} · ${note.cadence}`;
    if (!next.meta || !next.meta.includes(note.attribution)) {
      next = {
        ...next,
        meta: next.meta ? `${next.meta} · ${caption}` : caption,
      };
    }
  }
  return next;
}
