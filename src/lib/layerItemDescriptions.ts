/** 레이어 토글 호버용 한 줄 설명 (한국어) */
export const LAYER_ITEM_DESCRIPTIONS: Partial<Record<string, string>> = {
  "city-labels": "켜면 주요 도시의 이름이 지도 위에 표시됩니다.",
  clouds:
    "켜면 NOAA 위성 적외로 잡은 전 지구 구름을 지구본 위에 은은하게 얹습니다. 약 3시간 전 합성이며, 확대하면 글자가 가려지지 않도록 스스로 사라집니다.",
  rail: "켜면 주요 철도망이 지도에 빛으로 표시됩니다.",
  ukraine: "켜면 우크라이나 전선의 점령·접촉선 상황을 볼 수 있습니다.",
  neptun:
    "켜면 우크라이나를 향하는 러시아 드론·미사일의 실제 궤적을 볼 수 있습니다.",
  "neptun-previous-trails":
    "켜면 이전에 관측된 드론·미사일 궤적 잔상을 함께 볼 수 있습니다.",
  disputes: "켜면 전쟁·외교 긴장 구역을 표시합니다.",
  "war-zones": "켜면 실전투·폭격급 전쟁구역을 빨간 빗금 상자로 표시합니다.",
  "diplomatic-tension": "켜면 외교적 긴장구역을 주황 빗금 상자로 표시합니다.",
  "conflict-zones":
    "켜면 분쟁+GDELT 밀도로 추정한 전쟁지역 데모(외부 AI API 없음)를 표시합니다.",
  "arms-embargo": "켜면 무기 금수 조치가 적용된 구역을 표시합니다.",
  ucdp: "켜면 UCDP 무력 충돌 사건 위치의 사상자(사망·부상)를 표시합니다. (부상은 UCDP 미집계)",
  "gdelt-war": "켜면 전투·군사 충돌 관련 뉴스 위치를 표시합니다.",
  "gdelt-diplomatic": "켜면 외교·회담 관련 뉴스 위치를 표시합니다.",
  "gdelt-alliance": "켜면 서방 동맹 마찰·IRN·중·러·북 축 관계 뉴스 위치를 표시합니다.",
  "gdelt-protest": "켜면 시위·사회 불안 관련 뉴스 위치를 표시합니다.",
  "axis-network":
    "지구본 위 관계선은 걷어 냈습니다. 오른쪽 「회랑」 탭에서 CRINK 축(중국·러시아·이란·북한) 허브와 파트너의 관계를 텍스트로 봅니다.",
  "strategic-corridors":
    "지구본 위 점선 회랑은 걷어 냈습니다. 오른쪽 「회랑」 탭에서 INSTC·미들 코리도·TSR 등 회랑의 이름·구간·상태·설명을 텍스트로 봅니다.",
  "bri-trade":
    "지구본 위 호는 걷어 냈습니다. 오른쪽 「회랑」 탭 BRI 목록에서 국가·도시별 운송시간 절감을 텍스트로 봅니다.",
  "telegram-osint": "켜면 공개 채널 속보의 약 절반 미리보기와 t.me 링크를 표시합니다. 전문은 텔레그램에서만.",
  "tzeva-adom": "켜면 이스라엘 로켓·공습 경보(체바 아돔) 발생 지역을 표시합니다.",
  "ukmto-incidents":
    "켜면 UKMTO(Royal Navy) 상선 피습·나포·의심활동 경보를 검은 원 빗금으로 표시합니다.",
  "navarea-warnings":
    "켜면 NAVAREA 항행경보(훈련·미사일 낙하지·케이블 작업 등)를 보라색 구역으로 표시합니다. 일본 근해·대만 주변 관심사 반영.",
  "launch-impact-zones":
    "켜면 공식 항행경고·NOTAM에서 탄도미사일·발사체·재진입·낙하물 위험구역이 적힌 경보만 골라 빨간 점선과 앰버 빗금으로 표시합니다. 원문에 좌표만 있으면 점 표식만, 도형이 없으면 아무것도 그리지 않습니다.",
  "oil-pipelines": "켜면 주요 송유관 노선을 표시합니다.",
  "gas-pipelines": "켜면 주요 천연가스관 노선을 표시합니다.",
  "lng-terminals": "켜면 LNG(액화천연가스) 수출입 터미널 위치를 표시합니다.",
  "oil-refineries":
    "켜면 정유공장 위치를 표시합니다. 공습·가동 중단 시 휘발유·디젤 가격 직결. Climate TRACE v6(CC BY 4.0) 공개 목록 기반입니다.",
  dams: "켜면 대형 댐 위치를 표시합니다. 파괴·차단 시 전력·식수·하류 도시 마비. Global Dam Watch v1.0(CC BY 4.0) 공개 목록 기반입니다.",
  "subsea-pipelines":
    "켜면 EMODnet 유럽 해역 해저 송유·가스관(Nord Stream 등)을 표시합니다.",
  "gem-coal-plants": "켜면 석탄 발전소를 표시합니다.",
  "gem-coal-mines": "켜면 석탄 광산을 표시합니다.",
  "gem-coal-terminals": "켜면 석탄 터미널을 표시합니다.",
  "gem-nuclear": "켜면 원자력 발전소를 표시합니다.",
  "gem-solar": "켜면 태양광 발전 단지를 표시합니다.",
  "gem-wind": "켜면 풍력 발전 단지를 표시합니다.",
  "gem-hydro": "켜면 수력 발전소를 표시합니다.",
  "gem-geothermal": "켜면 지열 발전소를 표시합니다.",
  "gem-bioenergy": "켜면 바이오에너지 발전 시설을 표시합니다.",
  "gem-oil-gas-plants": "켜면 석유·가스 화력 발전소를 표시합니다.",
  "gem-oil-gas-extraction": "켜면 석유·가스 채굴 지역을 표시합니다.",
  "gem-iron-ore": "켜면 철광산을 표시합니다.",
  "gem-cement": "켜면 시멘트 공장을 표시합니다.",
  "gem-steel": "켜면 철강 공장을 표시합니다.",
  "gem-chemicals": "켜면 화학 공장을 표시합니다.",
  resources: "켜면 주요 천연자원·광물 관련 거점을 표시합니다.",
  nuclear: "켜면 원자력 발전소·관련 시설 위치를 표시합니다.",
  shipping:
    "켜면 Benden Global Shipping Lanes(CC BY 4.0) 원본 좌표 항로를 반투명 시안 실선으로 표시합니다. Major/Middle/Minor 굵기 차이와 초크 구간 붉은 틴트만 적용합니다.",
  cables: "켜면 주요 해저 통신 케이블 경로를 표시합니다.",
  tunnels:
    "켜면 주요 해저터널(유로터널·세이칸 등)을 표시합니다. 켜는 순간에만 조회합니다.",
  ixp: "켜면 인터넷 교환점(IXP) 위치를 표시합니다.",
  "logistics-risk": "켜면 해협·운하 등 초크포인트와 물류 거점을 표시합니다.",
  "critical-nodes":
    "켜면 해상·케이블·에너지·금융 등 핵심 인프라 병목을 표시합니다.",
  ais: "켜면 AIS 선박 공개 항적(군함·상선)을 표시합니다. 지정학·지경학·항적 모드 모두에서 켤 수 있고, 끈 배나 위장 송신은 빠지거나 틀릴 수 있습니다.",
  "military-bases":
    "켜면 군사기지를 표시합니다. 기본은 미군만이며, 한국·일본·필리핀·동유럽 NATO는 각각 따로 켤 수 있습니다. 지정학 전용.",
  "military-bases-us":
    "켜면 미군 기지(본토·해외 주둔, 주일·주한 포함)를 표시합니다. 지정학 전용.",
  "military-bases-rok":
    "켜면 한국군 전선 부근 공군·해군 거점(OSM)을 표시합니다. 주한미군은 미군 레이어입니다.",
  "military-bases-japan":
    "켜면 자위대 전선 부근 공군·해군 거점(OSM)을 표시합니다. 주일미군은 미군 레이어입니다.",
  "military-bases-philippines":
    "켜면 필리핀군 1선 기지를 표시합니다. 미군 EDCA 거점은 미군 레이어입니다.",
  "military-bases-eastern-nato":
    "켜면 동유럽 NATO 전선 1선(폴란드·발트·핀란드·루마니아·슬로바키아) 기지를 표시합니다.",
  "strategic-missile":
    "켜면 중국 PLARF 사일로·러시아 RVSN 주둔지·인도·파키스탄 시험장 등 전략 미사일 시설을 표시합니다.",
  "missile-silos":
    "켜면 중국 PLARF 미사일 사일로군(위먼·하미·항긴기)의 확인 사일로 위치를 표시합니다. 위성영상 판독 결과이며 공식 확인이 아닙니다.",
  "strategic-missile-bases":
    "켜면 러시아 전략로켓군(RVSN) 사단 주둔지를 표시합니다. 좌표는 주둔 도시이지 발사 진지가 아닙니다.",
  "missile-test-sites":
    "켜면 인도·파키스탄 미사일 시험장 위치를 표시합니다. NTI/CNS 트래커 기준.",
  "missile-silo-fields":
    "켜면 PLARF 연구가 새 후보지를 찾으려 훑은 서부 중국 조사 격자를 표시합니다. 확인된 사일로가 아니며 3개 사일로군과 겹치지 않습니다.",
  "air-traffic":
    "켜면 민항기 공개 항적(ADS-B)을 표시합니다. 군용기는 「군용기」 레이어입니다. 수신 범위 밖은 안 보입니다.",
  "military-air":
    "켜면 군용기 공개 항적(ADS-B)을 기종별 실루엣으로 표시합니다. 지경학 모드에서는 사용하지 않습니다.",
  intel: "켜면 정찰·감시 등 정보 수집 거점을 표시합니다.",
  refugee: "켜면 난민 캠프·대규모 인구 이동 관련 지점을 표시합니다.",
  firms:
    "켜면 NASA FIRMS 위성 열감지를 전장 권역(우크·중동·홍해·대만·한반도·남중국해 등) 주변만 표시합니다. 전쟁 뉴스 근처는 폭격·화재 추정으로 강조됩니다.",
  cyber: "켜면 사이버 공격·침해 관련 사건 위치를 표시합니다.",
  election: "켜면 선거·정치 리스크와 관련된 사건 위치를 표시합니다.",
  space: "켜면 우주 발사·관련 활동 위치를 표시합니다.",
  "recon-satellites":
    "켜면 공개 TLE 기반 정찰·감시 위성 위치를 표시합니다(지정학 전용). 궤적선·가시권은 선택 시에만 보이며, 촬영 영역이 아닙니다.",
  "gps-interference":
    "켜면 GPSJam(항공기 GNSS 이상 보고) 기반 재밍 추정 히트맵을 표시합니다. ON 시 다른 레이어는 숨깁니다. 재밍원·장비 위치는 표시하지 않습니다.",
  economic: "켜면 주요 경제·금융 중심지 위치를 표시합니다.",
  "ai-dc": "켜면 AI·데이터센터 관련 거점 위치를 표시합니다.",
  "east-asia-neon":
    "켜면 동아시아 대치·발사 지점(중국 주변 해역·북한 시험)을 표시합니다. 탄착은 표시하지 않습니다.",
  "china-taiwan-incidents": "켜면 중국–대만 대치·마찰 지점을 표시합니다.",
  "china-japan-incidents": "켜면 중국–일본 대치·마찰 지점을 표시합니다.",
  "china-philippines-incidents": "켜면 중국–필리핀 남중국해 해상 충돌 지점을 표시합니다.",
  "us-china-incidents": "켜면 미국–중국 군사 마찰 지점을 표시합니다.",
  "reef-watch":
    "켜면 ReefWatch 남중국해 77개 암초·인공섬을 표시하고, OpenSky로 각 feature ±16km 근접 항적을 폴링합니다. 위성 변화 탐지 전체 파이프라인이 아니라 feature-centric 트래픽 브리지입니다.",
  "nk-missile-tests": "켜면 북한 미사일·무기 시험의 발사·실험 위치를 표시합니다.",
  "east-asia-adiz": "켜면 동아시아 방공식별구역(ADIZ)을 표시합니다.",
  "island-chains":
    "켜면 중국 도련선(적색 점선)과 미군 인도·태평양 방어선(청색 실선), 대만 화약고 펄스를 표시합니다. 기지에 마우스를 올리면 탐지 반경이 펼쳐집니다.",
  "newfeeds-iran":
    "켜면 이란 국영·공식 매체 공격 지점을 빨간 구체로 표시합니다. (UCDP 흰 네온과 별개)",
  "gdelt-ocean": "켜면 대양·해상 지정학 경쟁 관련 뉴스 위치를 표시합니다.",
  "energy-pipelines": "켜면 원유·가스 수송망(송유관·가스관·LNG)을 표시합니다.",
  "gem-resources": "켜면 발전·채굴·산업 시설을 자원 종류별로 표시합니다.",
  "energy-other": "켜면 광물 매장지와 원자력 시설을 표시합니다.",
  sanctions: "켜면 제재 대상 국가·기업과 관련된 지점을 표시합니다.",
};

export function getLayerItemDescription(itemId: string): string | undefined {
  return LAYER_ITEM_DESCRIPTIONS[itemId];
}
