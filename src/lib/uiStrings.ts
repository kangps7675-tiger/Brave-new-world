import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsTheater } from "@/lib/news/types";
import type { ViewerMode } from "@/lib/viewPackages";

const UI = {
  close: { ko: "닫기", en: "Close" },
  cancel: { ko: "취소", en: "Cancel" },
  english: { ko: "English", en: "English" },
  korean: { ko: "한국어", en: "Korean" },
  displayLanguage: { ko: "표시 언어", en: "Display language" },
  displayLanguageHint: {
    ko: "지도 라벨 · 뉴스 · 인텔 패널 언어",
    en: "Map labels · news · intel panel language",
  },
  cityLabelsEn: { ko: "도시명 영문", en: "English place names" },
  cityLabelsKo: { ko: "도시명 한글", en: "Korean place names" },
  viewSettings: { ko: "보기 설정", en: "View settings" },
  viewSettingsHint: { ko: "전쟁 보기 · 경제 보기 모드", en: "Conflict view · economy view" },
  changeViewMode: { ko: "보기 모드 변경", en: "Change view mode" },
  resetCheckboxSettings: { ko: "체크박스 설정 초기화", en: "Reset checkbox settings" },
  layerHoverInfoToggle: {
    ko: "레이어 호버 데이터 패널",
    en: "Layer hover data panel",
  },
  layerHoverInfoHint: {
    ko: "레이어 목록·지도 위 피처에 마우스를 올리면 출처·설명이 뜹니다.",
    en: "Hover a layer row or map feature to see source & explanation.",
  },
  layers: { ko: "레이어", en: "Layers" },
  layerApplyConfirm: { ko: "설정하시겠습니까?", en: "Apply these layer settings?" },
  layerApplyConfirmHint: {
    ko: "이미 지도에 반영된 선택을 저장합니다.",
    en: "Save the layer choices already shown on the map.",
  },
  layerApplyConfirmYes: { ko: "설정", en: "Apply" },
  /** 상단 레이어 퀵 드롭다운 CTA — 즉시 반영 후 확정·닫기 */
  layerQuickApply: { ko: "설정하기", en: "Apply settings" },
  layerQuickApplyHint: {
    ko: "체크는 지도에 바로 반영됩니다. 확인 후 설정하기로 닫습니다.",
    en: "Checks apply to the map immediately. Tap Apply settings to close.",
  },
  timeScrubberAria: { ko: "기준일 시간 스크럽", en: "As-of date scrubber" },
  timeScrubberLabel: { ko: "기준일", en: "As of" },
  timeScrubberHistorical: {
    ko: "과거 스냅샷 · {date} (UTC) — 일별 랭크·긴장 지수",
    en: "Historical snapshot · {date} (UTC) — daily ranks & tension",
  },
  timeScrubberGoToday: { ko: "오늘로", en: "Back to today" },
  timeScrubberHint: {
    ko: "라이브 항적·화재 점은 이 날짜로 재생되지 않습니다. 현재 관측만 가능합니다.",
    en: "Live tracks and fire dots are not replayed for this date — live observation only.",
  },
  bottomDockToggleAria: {
    ko: "하단 창 전환 · 역사 영토 또는 주간 함선",
    en: "Bottom panel · territory or weekly ships",
  },
  bottomDockHistory: { ko: "히스토리", en: "History" },
  bottomDockNews: { ko: "뉴스", en: "News" },
  bottomDockHistoryHint: {
    ko: "일별 랭크·긴장 지수 기준일",
    en: "Daily ranks & tension as-of date",
  },
  bottomDockNewsHint: {
    ko: "속보·티어별 뉴스 독",
    en: "Breaking & tiered news dock",
  },
  layerDraftHint: {
    ko: "체크하면 바로 표시됩니다. 상단 「설정」을 누르면 선택한 상태가 그대로 저장됩니다.",
    en: "Checks apply right away. Press Apply to save the selection as-is.",
  },
  askLayersButton: { ko: "묻기", en: "Ask" },
  askLayersButtonHint: {
    ko: "질문하면 관련 지도 레이어를 켭니다",
    en: "Ask to turn on matching map layers",
  },
  purposeJobTitle: { ko: "무엇을 볼까요?", en: "What do you want to see?" },
  purposeJobSubtitle: {
    ko: "하나만 고르면 됩니다. 나중에 메뉴에서 다시 열 수 있어요.",
    en: "Pick one. You can reopen this from the menu anytime.",
  },
  purposeJobMaritime: { ko: "해운 위험 보기", en: "Shipping risk" },
  purposeJobMaritimeHint: {
    ko: "어느 배가 맞았나 · 항행경보 · 전쟁위험 보험료 · 주변 군함",
    en: "Which ship was hit · nav warnings · war-risk premiums · warships nearby",
  },
  purposeJobConflict: { ko: "전선·분쟁 보기", en: "Fronts & conflicts" },
  purposeJobConflictHint: {
    ko: "지정학 지도 · 인텔 피드",
    en: "Geopolitics map · intel feed",
  },
  purposeJobSatellite: { ko: "3D 관측 미리보기", en: "3D observatory preview" },
  purposeJobSatelliteHint: {
    ko: "30초 미리보기 · 전선 속보·항적 — 잠금 해제 후 풀 관측",
    en: "30s preview · frontline & tracks — unlock for full desk",
  },
  purposeJobEconomy: { ko: "시장·물류 보기", en: "Markets & logistics" },
  purposeJobEconomyHint: {
    ko: "초크포인트 · 티커 · 공급망",
    en: "Chokepoints · tickers · supply",
  },
  purposeJobAsk: { ko: "물어보기", en: "Ask the map" },
  purposeJobAskHint: {
    ko: "말로 레이어를 켜고 이동합니다",
    en: "Turn on layers by asking",
  },
  purposeJobBrowse: { ko: "그냥 둘러보기", en: "Just explore" },
  purposeJobMenu: { ko: "무엇을 볼까요?", en: "What to see?" },
  backToMap: { ko: "접기", en: "Collapse" },
  closeNewsDock: { ko: "뉴스 닫기 · 지구본만 보기", en: "Close news · map only" },
  closeNewsGlobeOnlyAria: { ko: "뉴스 닫기 · 지구본만 보기", en: "Close news · map only" },
  closeTelegramOsint: { ko: "텔레그램 OSINT 닫기", en: "Close Telegram OSINT" },
  closeTelegramOsintHint: {
    ko: "창을 닫으면 레이어 체크박스에서도 꺼집니다.",
    en: "Closing also turns off the layer checkbox.",
  },
  intelDragDismissTitle: { ko: "뉴스 창 내리기", en: "Pull down to close" },
  intelDragDismissBody: {
    ko: "위 핸들을 아래로 끌면 뉴스 창이 닫히고 지구본만 볼 수 있습니다.",
    en: "Drag the handle down to close the news panel and view the globe.",
  },
  intelDragDismissGotIt: { ko: "알겠어요", en: "Got it" },
  intelDockCollapseHint: {
    ko: "아래로 끌어 내리기",
    en: "Drag down to dismiss",
  },
  intelDockCollapseAria: {
    ko: "속보·뉴스 창 내리기",
    en: "Pull down news dock",
  },
  intelDockExpandHint: {
    ko: "올려서 속보·뉴스 다시 열기",
    en: "Pull up to restore headlines",
  },
  intelDockExpandAria: {
    ko: "속보 창 올리기",
    en: "Expand news dock",
  },
  intelDockGlobeFullscreen: {
    ko: "지구본 전체보기",
    en: "Fullscreen globe",
  },
  openOriginal: { ko: "원문 ↗", en: "Source ↗" },
  openPanel: { ko: "열기 ▶", en: "Open ▶" },
  translationKo: { ko: "한국어 번역", en: "Korean translation" },
  translationEn: { ko: "영문 표시", en: "English display" },
  tier3Toggle: { ko: "속보·관영", en: "Breaking · state media" },
  liveNews: { ko: "실시간 뉴스", en: "Live news" },
  theaterInsight: { ko: "오늘의 인사이트", en: "Today's insight" },
  telegramOsint: { ko: "텔레그램 OSINT", en: "Telegram OSINT" },
  conflictZone: { ko: "충돌지역", en: "Conflict zone" },
  intercontinental: { ko: "대륙간 갈등과 협력", en: "Intercontinental conflict & cooperation" },
  relatedNews: { ko: "관련 뉴스", en: "Related news" },
  noGdeltEvents: {
    ko: "이 지역·동맹 범위에 해당하는 GDELT 이벤트가 없습니다.",
    en: "No GDELT events match this region or alliance scope.",
  },
  modePickerTitle: { ko: "어떤 관점으로 볼까요?", en: "How would you like to view?" },
  modePickerSubtitle: {
    ko: "두 가지 보기 모드 중 하나를 선택하세요 · 상단에서 언제든 전환 가능",
    en: "Pick a view mode · switch anytime from the top bar",
  },
  modePickerDetailConflictTitle: {
    ko: "전쟁·안보 보기 — 어디를 먼저 볼까요?",
    en: "Conflict & security — where to focus first?",
  },
  modePickerDetailEconomyTitle: {
    ko: "경제·물류 보기 — 어느 허브로 갈까요?",
    en: "Economy & logistics — which hub first?",
  },
  modePickerDetailSubtitle: {
    ko: "관심 지역을 고르거나 자동으로 두면 신호가 이끕니다",
    en: "Pick a focus, or leave Auto and follow the signals",
  },
  domainGateTitle: { ko: "어느 창으로 들어설까요?", en: "Which window will you enter?" },
  domainUltraLiteOnHint: {
    ko: "켜짐 · 라이트 모드로 가볍게 입장 · 설정창 없이 시작",
    en: "On · Lite mode · light entry, no extra setup screens",
  },
  domainUltraLiteOffHint: {
    ko: "꺼짐 · 일반 모드 · 많은 레이어를 동시에 켤 수 있음",
    en: "Off · Standard mode · more layers can stay on together",
  },
  layerCapWarnTitle: { ko: "성능을 위해 일부 레이어를 껐습니다", en: "Some layers were turned off for performance" },
  layerCapWarnBody: {
    ko: "지도를 부드럽게 유지하려고 덜 쓰인 레이어를 잠시 껐습니다. 아래에서 [되돌리기]로 복구할 수 있습니다.",
    en: "Less-used layers were briefly turned off to keep the map smooth. Use Undo below to restore.",
  },
  layerCapWarnUltra: {
    ko: "라이트 모드에서는 동시에 켤 수 있는 레이어가 더 적습니다.",
    en: "Lite mode keeps fewer layers on at once.",
  },
  layerEvictTitle: { ko: "일부 레이어를 잠시 껐습니다", en: "Some layers paused" },
  /** {names} 자리에는 조사까지 붙인 레이어 이름이 들어간다(예: 「미 항공모함을」) — josa()로 만든다 */
  layerEvictBody: {
    ko: "{names} 잠시 껐습니다.",
    en: "Temporarily turned off: {names}.",
  },
  layerEvictUndo: { ko: "되돌리기", en: "Undo" },
  layerClickCautionTag: { ko: "부하 큼", en: "Heavy" },
  /** 활성 밀도 표시 — "상한" 단어 비노출 (P2-2) */
  layerCapTag: { ko: "가득", en: "Full" },
  layerCapDetailSuffix: { ko: "활성 {active}/{cap}", en: "on {active}/{cap}" },
  layerCapStatusOk: { ko: "활성 레이어 {active}/{cap}", en: "Active layers {active}/{cap}" },
  layerCapStatusFull: {
    ko: "활성 레이어 {active}/{cap} — 새 항목을 켜면 덜 쓴 레이어가 잠시 꺼집니다",
    en: "Active layers {active}/{cap} — enabling more pauses less-used layers",
  },
  layerClickCautionHint: {
    ko: "저사양 PC에서는 이 레이어를 켜면 화면이 느려질 수 있습니다.",
    en: "On low-spec PCs, enabling this layer may slow the display.",
  },
  /** 분석 패널 섹션 라벨 (P1-5) */
  analysisOriginalName: { ko: "원본 이름", en: "Original name" },
  analysisStatus: { ko: "상태", en: "Status" },
  analysisSituation: { ko: "전황 설명", en: "Situation" },
  analysisRegionOverview: { ko: "지역 개요", en: "Region overview" },
  analysisAiWarZone: { ko: "AI 전쟁지역 (데모)", en: "AI war zone (demo)" },
  analysisLivePosition: { ko: "실시간 위치", en: "Live position" },
  analysisDetail: { ko: "상세", en: "Details" },
  analysisEventMeta: { ko: "실제 이벤트 메타데이터", en: "Raw event metadata" },
  analysisSourceLink: { ko: "원문 링크", en: "Source link" },
  analysisNoSourceUrl: {
    ko: "GDELT 이벤트에 source URL이 없습니다.",
    en: "This GDELT event has no source URL.",
  },
  /** 하단 인텔 (P1-5) */
  intelStreamSyncing: { ko: "뉴스 스트림 동기화 중…", en: "Syncing news stream…" },
  /** 상단 nav (P1-5) */
  navPowderKeg: { ko: "역사지도", en: "History map" },
  navHubsMenu: { ko: "허브", en: "Hubs" },
  navAllyCountries: { ko: "우군 국가", en: "Allied states" },
  /** 공유 장면 카드 — 폰 (P2-3-A) */
  sceneCardKicker: { ko: "공유된 장면", en: "Shared view" },
  sceneCardWhat: { ko: "이 장면에서 보던 것", en: "What this view showed" },
  sceneCardCoordsOnly: {
    ko: "이름 붙은 지역 밖의 좌표입니다",
    en: "Coordinates outside a named region",
  },
  sceneCardDesktopCta: {
    ko: "데스크톱에서 지도로 열기",
    en: "Open the map on desktop",
  },
  sceneCardDesktopHint: {
    ko: "3D 지구본은 데스크톱·태블릿에서 동작합니다. 링크를 복사해 두었다가 큰 화면에서 열어 보세요.",
    en: "The 3D globe runs on desktop and tablet. Copy the link and open it on a larger screen.",
  },
  sceneCardCopyLink: { ko: "링크 복사", en: "Copy link" },
  sceneCardCopied: { ko: "복사했습니다", en: "Copied" },
  sceneCardDismiss: { ko: "오늘의 브리핑 보기", en: "See today's briefing" },
  /** 레이어 패널 탭 (P1-3) */
  layerTabLayers: { ko: "레이어", en: "Layers" },
  layerTabMain: { ko: "레이어 · 전선", en: "Layers · Front lines" },
  theaterCtaHint: { ko: "클릭하면 해당 전장 구역으로 확대됩니다", en: "Click to zoom into this theater" },
  layerTabSettings: { ko: "화면 설정", en: "Display" },
  layerTabData: { ko: "데이터 레이어", en: "Data layers" },
  /** 레이어 패널 — 심화 카테고리(지도 바탕·항적 등) */
  layerAdvanced: { ko: "고급", en: "Advanced" },
  layerAdvancedHint: {
    ko: "지도 바탕 · 항적 · 심화 항목",
    en: "Basemap · tracks · deeper layers",
  },
  /** 레이어 검색 (P1-3) */
  layerSearchPlaceholder: { ko: "레이어 검색…", en: "Search layers…" },
  layerSearchClear: { ko: "검색 지우기", en: "Clear search" },
  layerSearchCount: { ko: "{n}개 일치", en: "{n} matches" },
  layerSearchEmpty: {
    ko: "일치하는 레이어가 없습니다",
    en: "No layers match",
  },
  layerToggleAll: { ko: "전체", en: "All" },
  layerToggleOff: { ko: "끔", en: "Off" },
  layerCategoryCollapse: { ko: "접기", en: "Collapse" },
  layerCategoryExpand: { ko: "펼치기", en: "Expand" },
  hoverTapToPin: { ko: "탭하면 설명 고정", en: "Tap to pin tip" },
  hoverLayerPanel: { ko: "레이어 패널", en: "Layers" },
  hoverLayerPanelClose: { ko: "레이어 패널 닫기", en: "Close layers" },
  hoverLayerPanelHint: {
    ko: "지도에 표시할 항목을 켜고 끕니다.",
    en: "Toggle what appears on the map.",
  },
  hoverLayerPanelOpenAria: { ko: "레이어 패널 열기", en: "Open layers panel" },
  hoverHelp: { ko: "도움말", en: "Help" },
  hoverHelpHintConflict: {
    ko: "지정학 뷰어 사용법과 주요 레이어를 안내합니다.",
    en: "How to use the geopolitics viewer and key layers.",
  },
  hoverHelpHintEconomy: {
    ko: "지경학 뷰어 사용법과 시장·물류 레이어를 안내합니다.",
    en: "How to use the geoeconomics viewer and market layers.",
  },
  hoverHelpOpenAria: { ko: "도움말 열기", en: "Open help" },
  hoverSources: { ko: "자료출처", en: "Sources" },
  hoverSourcesHint: {
    ko: "미 항공우주국(NASA) 위성 열점 · ADS-B · MarineTraffic · Liveuamap, GDELT·VIINA 등 데이터 라이선스·출처·면책 안내를 봅니다.",
    en: "Licenses and attribution for NASA Satellite Thermal, ADS-B, MarineTraffic, Liveuamap, GDELT, VIINA, and more.",
  },
  hoverSourcesAria: { ko: "자료출처 및 라이선스", en: "Sources and licenses" },
  shareView: { ko: "공유", en: "Share" },
  hoverShareView: { ko: "화면 공유", en: "Share view" },
  hoverShareViewHint: {
    ko: "지금 보이는 지도를 워터마크 박힌 이미지로 저장하거나 공유합니다.",
    en: "Save or share the current map view as a watermarked image.",
  },
  hoverShareViewAria: { ko: "현재 화면 이미지로 공유", en: "Share current view as image" },
  hoverUsCarrierTrack: { ko: "미 항공모함 추적", en: "US carrier tracking" },
  hoverUsCarrierAll: {
    ko: "배치·항구 항모를 모두 표시합니다.",
    en: "Show deployed and in-port carriers.",
  },
  hoverUsCarrierDeployed: {
    ko: "작전 배치 항모만 표시합니다.",
    en: "Show deployed carriers only.",
  },
  hoverGpsJam: { ko: "GPS 재밍", en: "GPS jamming" },
  hoverGpsJamOff: {
    ko: "항공기 GNSS 이상 비율 셀을 켭니다. ADS-B·AIS와 같이 볼 수 있습니다.",
    en: "Show GNSS anomaly cells (aircraft reports). Works with ADS-B & AIS.",
  },
  hoverGpsJamOn: {
    ko: "GPSJam ON — ADS-B·AIS와 함께 표시. 재머 위치가 아닙니다.",
    en: "GPSJam ON with ADS-B & AIS. Not jammer locations.",
  },
  hoverGpsJamLoading: {
    ko: "GPSJam 데이터를 불러오는 중…",
    en: "Loading GPSJam data…",
  },
  hoverGpsJamError: {
    ko: "GPSJam 최신 CSV를 못 찾았습니다. 잠시 후 다시 켜 보세요.",
    en: "Latest GPSJam CSV missing — try again shortly.",
  },
  hoverLegendReopen: {
    ko: "닫힌 범례 패널을 다시 엽니다.",
    en: "Reopen the closed legend panel.",
  },
  hoverOpenArticle: { ko: "원문 기사", en: "Full article" },
  hoverOpenArticleHint: {
    ko: "외부 사이트에서 전체 기사를 엽니다.",
    en: "Open the full story on an external site.",
  },
  hoverStockTicker: { ko: "증시 티커", en: "Market ticker" },
  hoverStockTickerTheater: {
    ko: "모드별 시세 티커 (지정학 equity · 지경학 선물)",
    en: "Mode markets (conflict equities · economy futures)",
  },
  marketsStripTitle: { ko: "시장", en: "Markets" },
  marketsStripCalmHint: {
    ko: "등락은 전일 대비 · Yahoo Finance·Databento·미 연준(세인트루이스 연은) · 투자 권유 아님",
    en: "Change vs prior day · Yahoo Finance/Databento/US Federal Reserve (St. Louis Fed) · not advice",
  },
  marketsStripTheaterHint: {
    ko: "이 전장/권역 연관 시세 · 등락은 전일 대비 · 투자 권유 아님",
    en: "Theater/region-linked quotes · vs prior day · not advice",
  },
  marketsStripAlertHint: {
    ko: "연관 시세 · 전일대비 변동 강조 · 투자 권유 아님",
    en: "Linked quotes · prior-day moves · not advice",
  },
  hoverViewOnMap: { ko: "지도에서 보기", en: "View on map" },
  hoverViewOnMapHint: {
    ko: "뉴스 시트를 닫고 해당 전장 위치로 지구본이 이동합니다.",
    en: "Close the news sheet and fly the globe to that theater.",
  },
  hoverBackToMap: { ko: "지도로 돌아가기", en: "Back to map" },
  hoverBackToMapHint: {
    ko: "하단 뉴스 도크를 접고 지구본만 조작합니다.",
    en: "Collapse the bottom news dock and use the globe freely.",
  },
  hoverCloseNews: { ko: "뉴스 닫기", en: "Close news" },
  hoverCloseNewsHint: {
    ko: "하단 뉴스 창을 닫아 지구본이 가려지지 않게 합니다.",
    en: "Close the bottom news panel so the globe stays clear.",
  },
  hoverSheetNews: { ko: "뉴스", en: "News" },
  hoverSheetNewsHint: {
    ko: "Tier별 검증 보도·관영매체 속보 (RSS/GDELT)",
    en: "Tiered verified & state-media briefs (RSS/GDELT)",
  },
  hoverSheetViina: { ko: "VIINA 전선", en: "VIINA front" },
  hoverSheetViinaHint: {
    ko: "점령·경합 셀 기반 전선 이벤트 (화면 표시 전용)",
    en: "Front events from occupation/contest cells (display-only)",
  },
  hoverTier3Title: { ko: "관영·미검증 속보", en: "State / unverified briefs" },
  hoverTier3Hint: {
    ko: "관영매체·미검증 속보를 함께 봅니다. 사실 단정 전 참고용 신호입니다.",
    en: "State media and unverified briefs — treat as signals, not facts.",
  },
  hoverDisputeLegendTitle: { ko: "전쟁·외교 긴장 구역", en: "War & diplomatic tension zones" },
  hoverDisputeLegendSubtitle: {
    ko: "마우스 올리기 · 클릭 → 상세",
    en: "Hover · click for details",
  },
  hoverIntelFab: { ko: "시그널 · 원문 서랍", en: "Signal · original drawer" },
  hoverIntelFabHint: {
    ko: "트레이딩 · 시그널 · 자료·보고서 · 원문을 한 서랍에서 엽니다. 텔레그램 OSINT는 별도 패널입니다.",
    en: "Opens trading, signal, data·reports and original sources in one drawer. Telegram OSINT is a separate panel.",
  },
  hoverIntelFabOpenAria: { ko: "시그널 · 원문 서랍 열기", en: "Open signal & original drawer" },
  hoverEconomyFab: { ko: "경제·증시", en: "Markets" },
  hoverEconomyFabHint: {
    ko: "증시·매크로와 경제 RSS 헤드라인을 봅니다.",
    en: "View markets, macro, and economy RSS headlines.",
  },
  hoverEconomyFabOpenAria: { ko: "경제·증시 열기", en: "Open markets" },
  hoverTheaterAll: { ko: "전체", en: "All" },
  hoverTheaterAllHint: {
    ko: "모든 전장의 Tier별 뉴스를 표시합니다.",
    en: "Show tiered news for all theaters.",
  },
  hoverTheaterMeHint: {
    ko: "중동·이란·이스라엘·홍해 전선 뉴스만 필터링합니다.",
    en: "Filter to Middle East · Iran · Israel · Red Sea.",
  },
  hoverTheaterRuUaHint: {
    ko: "러시아·우크라이나 전선 뉴스만 필터링합니다.",
    en: "Filter to Russia–Ukraine front news.",
  },
  hoverTheaterCnTwHint: {
    ko: "대만해협·남중국해·중국 군사 뉴스만 필터링합니다.",
    en: "Filter to Taiwan Strait · South China Sea · China military.",
  },
  hoverTheaterKoreaHint: {
    ko: "한반도·북한 핵·미사일 관련 뉴스만 필터링합니다.",
    en: "Filter to Korean Peninsula · DPRK nuclear/missile.",
  },
  hoverTheaterJapanHint: {
    ko: "일본 안보·방위·해상 뉴스만 필터링합니다.",
    en: "Filter to Japan security · defense · maritime.",
  },
  hoverTheaterSouthAsiaHint: {
    ko: "인도·파키스탄·LAC 등 남아시아 뉴스만 필터링합니다.",
    en: "Filter to India · Pakistan · LAC / South Asia.",
  },
  hoverTheaterSeAsiaHint: {
    ko: "동남아·남중국해 전선·긴장 뉴스만 (사회이슈 제외).",
    en: "SE Asia · South China Sea frontline/tension only (no social issues).",
  },
  hoverTheaterSouthAmericaHint: {
    ko: "남미 전선·군사 긴장 뉴스만 (사회이슈 제외).",
    en: "South America frontline/military tension only (no social issues).",
  },
  hoverTheaterAfricaHint: {
    ko: "아프리카 전선·무력 분쟁 뉴스만 (사회이슈 제외).",
    en: "Africa frontline/armed conflict only (no social issues).",
  },
  hoverTheaterArcticHint: {
    ko: "북극 항로·하이노스·그린란드 안보 뉴스만 필터링합니다.",
    en: "Filter to Arctic routes · High North · Greenland security.",
  },
  hoverTheaterAtlanticHint: {
    ko: "북대서양·GIUK·NATO 해상 안보 뉴스만 필터링합니다.",
    en: "Filter to North Atlantic · GIUK · NATO maritime security.",
  },
  hoverTheaterGlobalHint: {
    ko: "글로벌 방산·안보 뉴스만 필터링합니다.",
    en: "Filter to global defense · security news.",
  },
  legendDropdown: { ko: "범례", en: "Legend" },
  legendOps: { ko: "작전중", en: "Ops" },
  legendUsCarriers: { ko: "미 항모 {n}척", en: "{n} US carriers" },
  legendShowAll: { ko: " · 전체 표시", en: " · show all" },
  legendAlwaysOn: { ko: " · 항상 표시", en: " · always on" },
  legendNewsAlert: { ko: "뉴스 알림", en: "News alert" },
  legendGdeltPin: { ko: "GDELT 속보 핀", en: "GDELT breaking pin" },
  legendWar: { ko: "전쟁", en: "War" },
  legendWarDetail: { ko: "군사 충돌", en: "Military clash" },
  legendDiplomatic: { ko: "외교", en: "Diplomacy" },
  legendDiplomaticDetail: { ko: "외교적 긴장", en: "Diplomatic tension" },
  legendAlliance: { ko: "동맹", en: "Alliance" },
  legendAllianceDetail: { ko: "동맹국 갈등", en: "Alliance friction" },
  legendProtest: { ko: "시위", en: "Protest" },
  legendProtestDetail: { ko: "집회·시위", en: "Rally · protest" },
  legendFresh: { ko: "최신", en: "Fresh" },
  legendFreshDetail: { ko: "속보 테두리", en: "Breaking border" },
  legendEconLane: { ko: "항로", en: "Lane" },
  legendEconLaneDetail: { ko: "해운로", en: "Shipping route" },
  legendEconChoke: { ko: "초크", en: "Choke" },
  legendEconChokeDetail: { ko: "물류 병목", en: "Logistics choke" },
  legendEconCritical: { ko: "핵심", en: "Critical" },
  legendEconCriticalDetail: { ko: "공급망 거점", en: "Supply hub" },
  legendEconPipe: { ko: "에너지", en: "Energy" },
  legendEconPipeDetail: { ko: "파이프·LNG", en: "Pipe · LNG" },
  legendUaTitle: { ko: "우크라이나 점령·주장", en: "Ukraine control · claims" },
  legendUaRuOcc: { ko: "RU 점령", en: "RU occupied" },
  legendUaUaOcc: { ko: "UA 점령", en: "UA controlled" },
  legendUaRuClaim: { ko: "RU 진격·주장", en: "RU claim / advance" },
  legendUaUaClaim: { ko: "UA 주장", en: "UA claim" },
  legendUaThinHatch: { ko: "얇은 실선 · 빗금", en: "Thin solid · hatch" },
  legendUaOrangeDash: { ko: "주황 점선 · 빗금", en: "Orange dashed · hatch" },
  legendUaSkyDash: { ko: "하늘색 점선 · 빗금", en: "Sky dashed · hatch" },
  legendUaRuAdvance: { ko: "RU 진격 방향", en: "RU advance direction" },
  legendUaDashArrow: { ko: "점선 화살", en: "Dashed arrow" },
  legendUaCombatRing: { ko: "충돌지역 링", en: "Combat ring" },
  legendUaCombatRingDetail: { ko: "반경 5km", en: "5 km radius" },
  legendDisputeBody: {
    ko: "전쟁구역(빨강)과 외교 긴장구역(주황)을 따로 켤 수 있습니다. 네모 틀 안에만 빗금이 그려지고, 가까이 확대하면 세부 구역이 먼저 보입니다.",
    en: "Toggle war zones (red) and diplomatic tension zones (orange) separately. Hatch draws only inside the box; zoom in to see finer segments first.",
  },
  legendDisputeCombat: { ko: "전쟁구역", en: "War zone" },
  legendDisputeDiplomatic: { ko: "외교적 긴장구역", en: "Diplomatic tension zone" },
  ariaClosePanel: { ko: "패널 닫기", en: "Close panel" },
  ariaCloseRegionNews: { ko: "지역 뉴스 패널 닫기", en: "Close regional news panel" },
  ariaCloseInfoPanel: { ko: "정보 패널 닫기", en: "Close info panel" },
  ariaCloseEconomyRegion: { ko: "경제 지역 패널 닫기", en: "Close economy region panel" },
  chromeUtilityHide: { ko: "숨기기", en: "Hide" },
  chromeUtilityShow: { ko: "버튼 보이기", en: "Show buttons" },
  chromeUtilityHideAria: {
    ko: "상단 유틸 버튼 숨기기",
    en: "Hide top utility buttons",
  },
  chromeUtilityShowAria: {
    ko: "상단 유틸 버튼 다시 보이기",
    en: "Show top utility buttons",
  },
  domainConflictTitle: { ko: "지정학", en: "Geopolitics" },
  domainConflictHint: {
    ko: "영토·분쟁·진영 — 어디서 싸우고 긴장하는지",
    en: "Territory · disputes · blocs — where fighting and tension are",
  },
  domainHistoryTitle: { ko: "역사", en: "History" },
  domainHistoryHint: {
    ko: "맥락·연표·에피소드 — 오늘과 잇는 이유",
    en: "Context · timeline · episodes — why today links to then",
  },
  domainPremiumTitle: { ko: "3D 라이브", en: "3D Live" },
  domainPremiumHint: {
    ko: "Cesium · LIVEUA 고충격 타전 · ADS-B · AIS · 시세",
    en: "Cesium · LIVEUA S-tier flash · ADS-B · AIS · tickers",
  },
  domainEconomyTitle: { ko: "지경학", en: "Geoeconomics" },
  domainEconomyHint: {
    ko: "진영·초크·공급 — 막힘이 시세에 닿는 구도",
    en: "Blocs · chokepoints · supply — where congestion frames markets",
  },
  welcomeLetterCta: { ko: "편지를 접고 출처 고지로", en: "Fold — sources disclosure next" },
  welcomeBriefBody: {
    ko: "전쟁과 이익이 한 화면을 나눠 쓰는 관측대.\n다음 양피지에서 데이터 출처·한계를 반드시 읽은 뒤 지정학·지경학 창을 고르십시오.",
    en: "An observatory where war and profit share one screen. Next you must read data sources and limits — then choose geopolitics or geoeconomics.",
  },
  welcomeBriefQuote: {
    ko: "\"보이는 모든 것은 지금 이곳에서 벌어지는 실제 상황이다.\"",
    en: "\"Everything you see is a real situation unfolding now.\"",
  },
  welcomeBriefCta: {
    ko: "[ 문을 열고 신세계로 ]",
    en: "[ OPEN THE DOOR — ENTER ]",
  },
  welcomeBriefReopen: {
    ko: "환영 메시지 다시 보기",
    en: "Read the welcome again",
  },
  welcomeLetterReopen: {
    ko: "환영 편지 읽기",
    en: "Read the welcome letter",
  },

  hubBriefCta: { ko: "편지를 접기", en: "Fold the letter" },
  entryCautionMustRead: { ko: "반드시 읽어 주십시오", en: "Please read this carefully" },
  entryCautionTitle: {
    ko: "이용 안내",
    en: "Before you continue",
  },
  entryCautionSubtitle: {
    ko: "공개 출처를 모아 보여주는 지정학·지경학 지도입니다. 접속 기록이 남습니다.",
    en: "This is a public-source geopolitics and geo-economics map. Sessions are logged.",
  },
  entryCautionPhase1: {
    ko: "IP와 브라우저 정보가 접속 기록에 남습니다. 무단 반출이나 스크레이핑은 금지됩니다.",
    en: "IP and browser details are logged. Unauthorized export or scraping is prohibited.",
  },
  /**
   * P1-10 — 캡 숫자 4개({uiCap}/{ultraCap}/{conflictCap}/{economyCap})를 걷어냈다.
   *
   * 면책 목적은 정당하지만 전달이 실패하고 있었다. 지도를 아직 못 본 사람에게
   * "패키지 hard cap 64"는 해독 불가능한 숫자다. 게다가 hard cap은 내부
   * 안전망이라 **사용자에게 보일 이유가 없다.**
   *
   * 면책은 숫자가 아니라 **결과와 대처**로 전달한다:
   *   "레이어를 많이 켜면 느려집니다 → 저사양이면 Ultra-Lite를 켜세요"
   * 정확한 상한은 레이어 패널의 상한 카운터가 상시 보여준다.
   */
  entryCautionPhase2: {
    ko: "전쟁·안보(전선)와 경제·물류(공급망·시장) 피드를 맞추는 중입니다. 레이어를 많이 켜면 지도가 느려질 수 있으니, 필요한 것만 켜 주십시오.",
    en: "Syncing conflict (theater) and economy (supply · markets) feeds. Enabling many layers can slow the map — turn on only what you need.",
  },
  entryCautionLagLabel: { ko: "성능", en: "Performance" },
  entryCautionLagBody: {
    ko: "레이어를 많이 켜면 지도가 느려질 수 있습니다. 컴퓨터 사양이 낮다면 아래에서 라이트 모드를 켜 주십시오. 무거운 레이어를 자동으로 줄입니다. 정확한 상한은 레이어 패널에서 확인할 수 있습니다.",
    en: "Enabling many layers can slow the map. On a low-spec machine, turn on Lite mode below — it trims the heaviest layers automatically. The exact limit is shown in the layers panel.",
  },
  entryCautionSoundLabel: { ko: "소리", en: "Sound" },
  entryCautionSoundBody: {
    ko: "체크박스만 켠다고 바로 소리가 나지는 않습니다. 전장·긴장 앰비언트는 카메라가 해당 지역에 들어올 때, 항모·선박·파이프 등 인프라는 지도에서 누를 때 납니다. 공습 사이렌은 칩·버튼 fly 전용입니다. 이어폰을 쓰시거나, 원치 않으면 아래에서 소리를 꺼 주십시오.",
    en: "A checkbox alone does not play sound. Theater/tension ambients start when the camera enters the area; carriers, ships, pipelines and other infrastructure play when you click them on the map. Air-raid sirens play only on alert-chip fly. Use headphones, or mute below.",
  },
  entryCautionSoundWhenTitle: { ko: "언제 소리가 나는가", en: "When sound plays" },
  entryCautionSoundWhen: {
    ko: "• 공습 사이렌: 경보 칩·버튼으로 그곳으로 날아갈 때만\n• 큰 속보만 SOS 모스 (작은 배너는 소리 없음)\n• 드론·미사일·화재음: 해당 레이어가 켜져 있고 화면에 들어올 때\n• 전선 교전음(우크라·중동만): 카메라가 실제 전쟁 전장에 들어와야 포격·총성 · 대만·한반도에서는 자동 무음\n• 대만해협: 시계 틱 · 한반도/고긴장: 낮은 울림 (긴장 지역 — 교전음 없음)\n• 멀리 볼 때: 도시 먼 뇌우 분위기음\n• 항모·선박·송유관 등: 지도에서 클릭할 때\n• 산호초 근처 항적: 화면에 보이면 아주 미세하게\n• 경제 분위기음: 송유관 > 데이터센터 > 항로 > LNG > 경제 중심 순\n• 선물 급등락: 상승/하락 모스 전보 · 일반 버튼 클릭은 무음",
    en: "• Air-raid siren: only when you fly to an alert chip/button\n• SOS Morse for major flashes only (small banners stay silent)\n• Drone / missile / fire sounds: layer on and in view\n• Frontline gunfire (Ukraine / Middle East only): camera over an active war theater — silent over Taiwan / Korea\n• Taiwan Strait tick · Korea / high-tension rumble (tension — no combat audio)\n• Zoomed out: distant city thunder mood\n• Carriers, ships, pipelines: on map click\n• Near-reef traffic: subtle auto when visible\n• Economy mood: pipelines > datacenters > sea lanes > LNG > hubs\n• Futures spikes: up/down Morse · normal UI clicks stay silent",
  },
  entryCautionPhase4: {
    ko: "본 피드는 공개 소스·와이어·위성·선박 오픈데이터를 가공한 상황판입니다. 공식 경보를 대체하지 않으며, 무단으로 반출하거나 왜곡하면 노드 접근이 차단될 수 있습니다. 벙커의 불빛이 꺼지지 않도록 감시 임무에 동참하시겠습니까?",
    en: "This feed is a situation board built from open sources, wires, and open vessel/satellite data — not a substitute for official alerts. Unauthorized export or distortion may terminate node access. Initialize as an autonomous intel observer?",
  },
  entryCautionCta: { ko: "확인했습니다 — 편지로", en: "Got it — continue to letter" },
  entryCautionCtaHint: {
    ko: "확인 후 환영 편지 → 전쟁·안보 / 경제·물류 선택",
    en: "After ACK → welcome letter → conflict / economy choice",
  },
  entryCautionSkip: { ko: "스킵 · 도메인", en: "SKIP · DOMAIN" },
  entryCautionSkipHint: {
    ko: "경고와 편지를 건너뛰고 전쟁·안보 / 경제·물류 선택으로 이동합니다",
    en: "Skip caution & letter — conflict / economy choice",
  },
  /** 하단 메인 CTA 옆 — 처음 방문자가 놓치기 쉬운 코너 스킵 대신 눈에 띄는 위치에 배치 */
  entryCautionSkipCta: { ko: "지금 바로 보기 →", en: "Skip straight to the map →" },
  domainGateSubtitle: {
    ko: "지금 세계 어디서 무슨 일이 벌어지는지, 지도 하나로.",
    en: "See where the world is tense today — on one map.",
  },
  domainGateDetailHint: {
    ko: "창을 고르면 바로 입장합니다. 버벅이면 아래 라이트 모드를 켜 주십시오.",
    en: "Pick a window and enter at once. If it lags, turn on Lite mode below.",
  },
  domainUltraLiteLabel: { ko: "라이트 모드 (저사양)", en: "Lite mode" },
  domainUltraLiteHook: {
    ko: "무거운 레이어·효과를 줄여 렉을 낮춥니다. 설정창 없이 가볍게 입장 — 내장 그래픽·8GB도 OK.",
    en: "Fewer heavy layers and effects, less lag — light entry with no setup. Fine for integrated GPUs & 8GB RAM.",
  },
  /** 상단 상시 토글 칩 — 버벅이면 누르면 무거운 레이어·효과를 끈다 */
  liteChipLabel: { ko: "라이트", en: "Lite" },
  liteChipLabelOn: { ko: "라이트 ON", en: "Lite ON" },
  liteChipAria: {
    ko: "버벅이면 켜세요 — 무거운 레이어·효과 자동 OFF",
    en: "Turn on if laggy — turns off heavy layers & effects",
  },
  /** 첫 진입 「무엇을 볼까요?」 카드 하단 1줄 안내 */
  purposeJobLiteHint: {
    ko: "버벅이면 상단 [라이트] 버튼으로 가볍게 전환할 수 있어요.",
    en: "If it lags, tap the [Lite] chip at the top to switch to a lighter view.",
  },
  soundOn: { ko: "소리 켜짐", en: "Sound on" },
  soundOff: { ko: "소리 꺼짐", en: "Sound muted" },
  soundToggleLabel: { ko: "소리 on/off", en: "Sound on/off" },
  soundMuteAria: { ko: "소리 끄기", en: "Mute sound" },
  soundUnmuteAria: { ko: "소리 켜기", en: "Unmute sound" },
  /** 소리를 끈 채 들어온 유저용 유도 (기본은 ON) */
  soundNudgeTitle: { ko: "소리를 켜면 더 생생합니다", en: "Sound makes it real" },
  soundNudgeBody: {
    ko: "공습 경보·속보 타전음이 실제 시각에 울립니다. 지금은 꺼져 있습니다.",
    en: "Air-raid sirens and breaking-news signals play in real time. Currently muted.",
  },
  soundNudgeAccept: { ko: "소리 켜기", en: "Turn on sound" },
  soundNudgeDismiss: { ko: "계속 끄기", en: "Stay muted" },
  /** FPS 프로브 → Ultra-Lite 자동 적용 + 결과 통보 (P2-2) */
  ultraLiteOfferTitle: { ko: "라이트 모드로 전환했습니다", en: "Switched to Lite mode" },
  ultraLiteOfferBody: {
    ko: "지도가 느려서 성능을 위해 라이트 모드를 적용했습니다. 원치 않으면 되돌릴 수 있습니다.",
    en: "The map was slow, so Lite mode was applied. You can undo if you prefer.",
  },
  ultraLiteOfferBodyCritical: {
    ko: "프레임이 크게 떨어져 라이트 모드를 적용했습니다. 지도를 계속 쓸 수 있게 우선 조치했습니다.",
    en: "Frame rate dropped hard, so Lite mode was applied so you can keep using the map.",
  },
  ultraLiteOfferAccept: { ko: "확인", en: "OK" },
  ultraLiteOfferDismiss: { ko: "되돌리기", en: "Undo" },
  ultraLiteOfferMeasured: { ko: "측정: 약 {fps}fps", en: "Measured: ~{fps}fps" },
  /** 레이어 패널 — 기존 하드코딩 한국어 대체 (EN 모드 누수 해소) */
  layerPerformance: { ko: "성능", en: "Performance" },
  layerUltraLiteHint: {
    ko: "저사양(내장 GPU·8GB)용 라이트 모드 — 핀 축소·무거운 레이어 자동 OFF",
    en: "Lite mode for low-end GPUs — fewer pins, heavy layers auto-off",
  },
  layerUltraLiteToggle: { ko: "라이트 모드 (저사양)", en: "Lite mode" },
  layerCapStatus: {
    ko: "일반 모드 · 현재 활성 {active}/{cap}",
    en: "Standard · active {active}/{cap}",
  },
  layerListLoading: { ko: "레이어 목록 준비 중…", en: "Loading layers…" },
  layerShowMore: { ko: "추천 외 {n}개 더 보기", en: "Show {n} more" },
  layerShowLess: { ko: "접기", en: "Show less" },
  layerBatchApplying: {
    ko: "레이어 일괄 적용 중… 잠시 후 지구본에 반영됩니다.",
    en: "Applying layers… the globe updates shortly.",
  },
  layerDataStatus: { ko: "데이터 상태", en: "Data status" },
  layerGeneratedAt: { ko: "마지막 갱신", en: "Last updated" },
  layerSnapshotNote: {
    ko: "고정 지도 자료는 약 6시간마다 새로고침됩니다. 화재·항공기·선박은 실시간입니다.",
    en: "Fixed map data refreshes about every 6 hours. Fires, aircraft, and ships are live.",
  },
  layerRailLoading: { ko: "철도 데이터 로딩 중…", en: "Loading rail data…" },
  layerCurrentScale: { ko: "현재 배율", en: "Current scale" },
  layerEventCount: { ko: "이벤트 {n}개", en: "{n} events" },
  layerOccupationOverview: { ko: "점령 개요", en: "Occupation overview" },
  layerOccupationZoomIn: { ko: "점령(줌인 필요)", en: "Occupation (zoom in)" },
  layerAisRefresh: { ko: "배 위치 새로고침", en: "Refresh vessel positions" },
  layerAisRefreshing: { ko: "배 위치 불러오는 중…", en: "Loading vessels…" },
  layerSnapshotSync: { ko: "지도 자료 다시 받기", en: "Refresh map data" },
  layerSnapshotSyncing: { ko: "지도 자료 받는 중…", en: "Refreshing map data…" },
  layerMetricDisputes: { ko: "로컬 분쟁", en: "Local disputes" },
  layerMetricRail: { ko: "철도", en: "Rail" },
  layerMetricCountries: { ko: "국가", en: "Countries" },
  layerMetricCityLabels: { ko: "도시 라벨", en: "City labels" },
  modePickerPreview: { ko: "시작하면 보이는 것", en: "What you'll see on start" },
  modePickerAdvancedShow: { ko: "레이어 직접 설정 (고급)", en: "Custom layers (advanced)" },
  modePickerAdvancedHide: { ko: "고급 옵션 숨기기", en: "Hide advanced options" },
  modePickerCustomLayers: { ko: "레이어 직접 설정", en: "Custom layers" },
  modePickerTheater: { ko: "관심 전장 (선택)", en: "Focus theater (optional)" },
  modePickerTheaterHint: {
    ko: "자동이면 실시간 신호 기준 가장 뜨거운 충돌지로 이동합니다",
    en: "Auto flies to the hottest conflict zone by live signals",
  },
  modePickerHub: { ko: "관심 허브 (선택)", en: "Focus hub (optional)" },
  modePickerHubHint: {
    ko: "자동이면 RSS·분쟁 신호 기준 가장 핫한 지정학·투자 허브로 이동합니다",
    en: "Auto flies to the hottest geopolitical · investment hub",
  },
  modeStartConflict: { ko: "전쟁·안보로 시작", en: "Start conflict view" },
  modeStartEconomy: { ko: "경제·물류로 시작", en: "Start economy view" },
  viewerModeLabel: { ko: "지금 볼 것", en: "What to watch" },
  modeConflict: { ko: "분쟁·전선", en: "Fronts" },
  modeConflictHint: {
    ko: "전선 · 분쟁 · 인텔 피드 — 오늘은 전쟁·안보만",
    en: "Fronts · disputes · intel — conflict only for now",
  },
  modeHistory: { ko: "역사", en: "History" },
  modeHistoryHint: {
    ko: "맥락 · 오늘과 잇기 · 에피소드 심화 · 연표",
    en: "Context · today’s link · episode deepen · timeline",
  },
  modeEconomy: { ko: "시장·물류", en: "Markets" },
  modeEconomyHint: {
    ko: "초크 · 티커 · 공급망 — 돈과 뱃길이 흔들리는 곳",
    en: "Chokepoints · tickers · supply — where money moves",
  },
  modePremium: { ko: "관측대", en: "Observatory" },
  modePremiumHint: {
    ko: "잠긴 3D 관측 · 30초 미리보기 후 잠금 해제",
    en: "Locked Live 3D · 30s preview then unlock",
  },
  modeSatellite: { ko: "관측대", en: "Observatory" },
  modeSatelliteHint: {
    ko: "잠긴 3D 관측 · 30초 미리보기 후 잠금 해제",
    en: "Locked Live 3D · 30s preview then unlock",
  },
  observeTracksInObserveTab: {
    ko: "항적은 관측대(실시간 3D)에서 볼 수 있습니다",
    en: "Tracks show in the Observatory (Live 3D) tab",
  },
  observeTracksOpenCta: {
    ko: "관측대 열기",
    en: "Open Observatory",
  },
  observeUnlockLocal: {
    ko: "관측대 잠금 해제",
    en: "Unlock observatory",
  },
  observePreviewLater: { ko: "나중에", en: "Later" },
  observeBackToFree: { ko: "무료 지도로", en: "Back to free map" },
  observeSensorTracks: { ko: "항적", en: "Tracks" },
  observeSensorFrontline: { ko: "전선", en: "Fronts" },
  observeSensorHazards: { ko: "화재·미사일", en: "Fire·missile" },
  observeSensorNeptun: { ko: "공중 위협", en: "Air threats" },
  breakingFlashGoToLocation: { ko: "위치로 가기", en: "Go to location" },
  breakingFlashGoObserve: { ko: "3D로 관측하기", en: "Observe in 3D" },
  breakingFlashSpaceKicker: { ko: "속보 공간", en: "Inside the report" },
  breakingFlashSpaceHint: {
    ko: "이 창 안입니다. Ctrl·Alt+드래그로 기울이고, 줌아웃으로는 나가지 않습니다.",
    en: "Inside this window. Ctrl/Alt+drag to tilt; zooming out will not leave it.",
  },
  liveuaFocusControlsHint: {
    ko: "Ctrl 또는 Alt + 드래그(또는 화살표)로 기울기·회전 · WASD로 이동",
    en: "Ctrl or Alt + drag (or arrows) to tilt/orbit · WASD to pan",
  },
  observeTiltHintTitle: {
    ko: "지금은 바로 위에서 내려다보는 중입니다",
    en: "You're looking straight down",
  },
  observeTiltHintBody: {
    ko: "기울여 보려면 Ctrl을 누른 채 드래그하세요. 키보드는 Alt + ↑↓로 기울이고, Alt + ←→로 돌립니다.",
    en: "Hold Ctrl and drag to tilt. On the keyboard, Alt + ↑↓ tilts and Alt + ←→ turns.",
  },
  observeTiltHintOk: { ko: "알겠어요", en: "Got it" },
  neptunMarkerCalloutTitle: {
    ko: "이게 실제 위협 추적 마커입니다",
    en: "These are the live threat track markers",
  },
  neptunMarkerCalloutBody: {
    ko: "NEPTUN 실시간 태그입니다. 삼각익=샤헤드형 드론, 활공날개=유도폭탄(KAB), 탄도형=이스칸데르식 미사일. 점·배지가 아니라 지도 위 실루엣이 추적 본체입니다.",
    en: "Live NEPTUN tags. Delta wing = Shahed-type UAV, winged body = guided glide bomb (KAB), finned rocket = Iskander-style ballistic. The silhouettes on the globe are the trackers—not dots or badges.",
  },
  neptunMarkerCalloutUav: { ko: "드론 (Shahed)", en: "UAV (Shahed)" },
  neptunMarkerCalloutKab: { ko: "유도폭탄", en: "Glide bomb" },
  neptunMarkerCalloutBallistic: { ko: "탄도미사일", en: "Ballistic" },
  neptunMarkerCalloutOk: { ko: "알겠어요", en: "Got it" },
  liveuaFocusShips: {
    ko: "해협 함선 AIS",
    en: "Strait ship AIS",
  },
  breakingFlashSpaceExit: { ko: "나가기", en: "Leave" },
  focusedSpaceKicker: { ko: "이 창", en: "This window" },
  focusedSpaceTitle: { ko: "이 위치", en: "This place" },
  historyWindowKicker: { ko: "역사 창", en: "History window" },
  historyWindowTitle: { ko: "분쟁사", en: "Conflict history" },
  cesiumRecordClip: { ko: "짧은 녹화", en: "Short clip" },
  cesiumRecordClipBusy: { ko: "녹화 중…", en: "Recording…" },
  cesiumRecordClipFail: { ko: "녹화 불가", en: "Record failed" },
  cesiumIonBadge: { ko: "Ion 고화질", en: "Ion HD" },
  liveuaFlashNextConflict: { ko: "전선 분쟁 지도로", en: "Open fronts map" },
  liveuaFlashNextEconomy: { ko: "시장·물류로", en: "Open markets" },
  liveuaFlashNextHint: {
    ko: "다음에 볼 곳",
    en: "Where next",
  },
  chromeAskShortcut: { ko: "묻기", en: "Ask" },
  chromeAskShortcutHint: {
    ko: "말로 레이어를 켜고 이동합니다",
    en: "Ask to turn on layers and fly",
  },
  liveuaFlashMarketTitle: {
    ko: "이 소식이 건드릴 수 있는 곳",
    en: "Where this may show up next",
  },
  liveuaFlashMarketWhy: {
    ko: "왜 시세·회랑과 이어지나?",
    en: "Why link to markets & routes?",
  },
  liveuaFlashPipelinesHint: {
    ko: "근처 송유·가스관 (잠깐 표시)",
    en: "Nearby oil/gas pipelines (brief)",
  },
  liveuaFlashMarketDisclaimer: {
    ko: "참고용입니다. 투자 권유가 아니며, 시세는 외부 링크로 엽니다.",
    en: "For context only — not investment advice. Quotes open externally.",
  },
  liveuaFeedStatusOk: { ko: "LIVEUA 연결", en: "LIVEUA linked" },
  liveuaFeedStatusIdle: { ko: "LIVEUA 대기", en: "LIVEUA idle" },
  liveuaFeedStatusError: { ko: "LIVEUA 오류", en: "LIVEUA error" },
  modeLive: { ko: "항적", en: "Tracks" },
  modeLiveHint: {
    ko: "ADS-B · AIS · GPS 재밍 (지정학 하위)",
    en: "ADS-B · AIS · GPS jam (under Geopolitics)",
  },
  modeStartLive: { ko: "항적으로 시작", en: "Start tracks view" },
  domainLiveTitle: { ko: "항적", en: "Tracks" },
  domainLiveHint: {
    ko: "항공기·선박이 움직이고, 어디서 GPS가 아픈지 봅니다.",
    en: "See aircraft & ships move — and where GPS hurts.",
  },
  basemapModeLabel: { ko: "지도 표시 모드", en: "Basemap mode" },
  basemapIntel: { ko: "인텔", en: "Intel" },
  basemapIntelHint: {
    ko: "위성 지형색 없이 시커먼 다크 지구본 · 야경·구름·열점·속보 핀·항모",
    en: "Dark globe without terrain color · night lights, clouds, hotspots, flash pins, carriers",
  },
  basemapTerrain: { ko: "지형", en: "Terrain" },
  basemapTerrainHint: {
    ko: "위성 지형(Blue Marble) 지구본 · 야경·구름·열점·속보 핀·항모",
    en: "Satellite terrain (Blue Marble) · night lights, clouds, hotspots, flash pins, carriers",
  },
  globeViewModeLabel: { ko: "지구본 보기 모드", en: "Globe view mode" },
  globeViewIntel: { ko: "인텔", en: "Intel" },
  globeViewIntelHint: {
    ko: "위성 지형색 없이 시커먼 다크 지구본 · 야경·구름·열점·속보 핀·항모",
    en: "Dark globe without terrain color · night lights, clouds, hotspots, flash pins, carriers",
  },
  globeViewTerrain: { ko: "지형", en: "Terrain" },
  globeViewTerrainHint: {
    ko: "위성 지형(Blue Marble) 지구본 · 야경·구름·열점·속보 핀·항모",
    en: "Satellite terrain (Blue Marble) · night lights, clouds, hotspots, flash pins, carriers",
  },

  intelNews: { ko: "Intel 뉴스", en: "Intel news" },
  intelEconomy: { ko: "경제·증시", en: "Markets" },
  heroAccordingTo: { ko: "에 따르면 ", en: " reports " },
  justNow: { ko: "방금", en: "just now" },
  minutesAgo: { ko: "분 전", en: "m ago" },
  hoursAgo: { ko: "시간 전", en: "h ago" },
  daysAgo: { ko: "일 전", en: "d ago" },
  itemsCount: { ko: "건", en: " items" },
  economyCount: { ko: "경제", en: "economy" },
  intelSheetNews: { ko: "Tier별 뉴스 · 분석", en: "Tier news · analysis" },
  /** 2026-12-26 하단 서랍 — 상위 탭 4개(트레이딩·시그널·자료·보고서·원문)와 안쪽 알약 */
  intelDrawerHandle: { ko: "시그널 · 원문", en: "Signal · Original" },
  intelDrawerFlashTab: { ko: "속보", en: "Flash" },
  intelDrawerFlashTitle: { ko: "읽은 속보", en: "Read flashes" },
  intelDrawerTradingTab: { ko: "트레이딩", en: "Trading" },
  intelDrawerSignalTab: { ko: "시그널", en: "Signal" },
  intelDrawerRegionTab: { ko: "권역", en: "Region" },
  intelDrawerReportsTab: { ko: "자료·보고서", en: "Data · Reports" },
  intelDrawerOriginalTab: { ko: "원문", en: "Original" },
  intelPillMarketMacro: { ko: "시장·거시", en: "Markets · Macro" },
  intelPillCorporate: { ko: "기업", en: "Corporate" },
  intelPillEnergy: { ko: "에너지·지진", en: "Energy · Quakes" },
  intelPillMaritime: { ko: "해양", en: "Maritime" },
  intelPillCorridors: { ko: "회랑", en: "Corridors" },
  intelPillOutage: { ko: "차단", en: "Blackout" },
  intelPillFilings: { ko: "긴급공시·무기수출", en: "Filings · Arms" },
  intelPillBoard: { ko: "보드", en: "Board" },
  intelPillEarly: { ko: "조기경보", en: "Early warning" },
  intelPillUkmto: { ko: "UKMTO", en: "UKMTO" },
  intelPillDefense: { ko: "국방부", en: "Defense" },
  intelPillMil: { ko: "군사동향", en: "Mil. Moves" },
  intelPillFront: { ko: "전선·육상", en: "Front · Ground" },
  intelPillTrend: { ko: "동향", en: "Trends" },
  intelPillVoices: { ko: "인물", en: "People" },
  intelPillShelf: { ko: "보고서함", en: "Reports" },
  intelPillThinkTank: { ko: "싱크탱크", en: "Think tanks" },
  intelPillPrimary: { ko: "1차 원문", en: "Primary records" },
  intelPillVideo: { ko: "영상", en: "Video" },
  intelPillGdelt: { ko: "GDELT", en: "GDELT" },
  intelPillViina: { ko: "VIINA", en: "VIINA" },
  intelPillTelegram: { ko: "텔레그램", en: "Telegram" },
  intelOriginalEmpty: { ko: "노트 보고서에서 「하단에서 원문 보기」를 누르면 여기에 원문이 열립니다.", en: "Pick View original in the note report to open the source article here." },
  /** 2026-12-27 하단 「원문」 탭 기본 화면 — 심층 1차 원문 · 참고문헌 목록 */
  intelRefsEyebrow: { ko: "심층 1차 원문 · 참고문헌", en: "Deep primary sources · references" },
  intelRefsIntro: {
    ko: "보고서·공식 문서·조약의 원문으로 바로 연결합니다. 저장된 검증 자료만 모았습니다.",
    en: "Straight links to the original reports, official documents and treaties. Only verified material we already hold.",
  },
  intelRefsAll: { ko: "전체", en: "All" },
  intelRefsEmpty: { ko: "아직 등록된 1차 원문이 없습니다.", en: "No primary references are registered yet." },
  intelRefsOpen: { ko: "원문 열기 ↗", en: "Open original ↗" },
  intelRefsDateUnknown: { ko: "날짜 미상", en: "date n/a" },
  intelRefsBack: { ko: "← 참고문헌 목록", en: "← Reference list" },
  intelRefsFilterAria: { ko: "참고문헌 유형 필터", en: "Reference type filter" },
  intelRefsListAria: { ko: "심층 1차 원문 참고문헌 목록", en: "Deep primary source reference list" },
  breakingFeedTitle: { ko: "속보 피드", en: "Breaking feed" },
  breakingFeedTab: { ko: "속보 피드", en: "Breaking feed" },
  breakingFeedUnread: { ko: "안읽음", en: "Unread" },
  breakingFeedEmpty: { ko: "이번 묶음에 들어온 속보가 없습니다.", en: "No flash in this batch yet." },
  intelSheetPeople: { ko: "주요국 조직도 및 인물동향", en: "Org chart & people watch" },
  intelSheetPeopleTab: { ko: "인물동향", en: "People" },
  hoverSheetPeople: { ko: "인물동향", en: "People watch" },
  hoverSheetPeopleHint: {
    ko: "속보 제목에 이름이 나온 조직도 인물과 최근 인사 교체. 이름을 누르면 그 사람의 칸이 열립니다.",
    en: "Leaders named in flash headlines, plus recent personnel changes. Open a name for the person's file.",
  },
  intelSheetTelegram: { ko: "텔레그램 OSINT · 절반", en: "Telegram OSINT · half" },
  intelSheetTelegramTab: { ko: "텔레그램", en: "Telegram" },
  intelSheetViina: { ko: "전선 · 누가 어디를 잡았나", en: "Fronts · who holds the ground" },
  intelSheetVideo: { ko: "동영상 뉴스 · 공신력 채널", en: "Video news · trusted channels" },
  intelSheetVideoTab: { ko: "동영상 뉴스", en: "Video" },
  intelSheetMarketMacro: { ko: "시장·거시 뉴스 · 중앙은행·원자재·전략산업", en: "Market & Macro · central banks, commodities, strategic industry" },
  intelSheetMarketMacroTab: { ko: "시장·거시 뉴스", en: "Market & Macro" },
  hoverSheetMarketMacro: { ko: "시장·거시 뉴스", en: "Market & Macro" },
  hoverSheetMarketMacroHint: {
    ko: "중앙은행·금리·국채·원자재·반도체·원전·조선·방산 대형 계약·국부펀드 사실 보도. 투자 권유 아님",
    en: "Central banks, rates, bonds, commodities, chips, nuclear, shipbuilding, defense contracts and sovereign funds — factual coverage, not investment advice",
  },
  intelSheetCorporate: { ko: "핵심 섹터 기업 뉴스", en: "Core-sector corporate news" },
  intelSheetCorporateTab: { ko: "기업", en: "Corporate" },
  hoverSheetCorporate: { ko: "기업 뉴스", en: "Corporate news" },
  hoverSheetCorporateHint: {
    ko: "방산·반도체·에너지·해운 핵심 상장사 보도만 공개 RSS에서 모읍니다. 투자 권유 아님",
    en: "Public RSS coverage of core listed firms in defense, semiconductors, energy and shipping. Not investment advice",
  },
  coreCompanyNewsHint: {
    ko: "핵심 산업 상장사의 확인 매체 보도만 모읍니다 · 공개 RSS · 투자 권유 아님",
    en: "Verified-outlet coverage of core-sector listed firms only · public RSS · not investment advice",
  },
  coreCompanyNewsLoading: { ko: "핵심 기업 뉴스 동기화 중", en: "Syncing core-sector corporate news" },
  coreCompanyNewsFailed: {
    ko: "핵심 기업 뉴스를 불러오지 못했습니다",
    en: "Could not load core-sector corporate news",
  },
  coreCompanyNewsEmpty: {
    ko: "확인된 최신 핵심 기업 뉴스 없음",
    en: "No confirmed core-sector corporate news right now",
  },
  coreCompanyNewsRetry: { ko: "다시 시도", en: "Try again" },
  coreCompanyNewsSectorFilterAria: { ko: "핵심 기업 뉴스 섹터", en: "Core corporate news sectors" },
  coreCompanySectorAll: { ko: "전체", en: "All" },
  coreCompanyNewsOpenAria: {
    ko: "새 탭에서 원문 기사 열기",
    en: "Open original article in a new tab",
  },
  marketMacroHint: {
    ko: "거시·전략산업 투자 사실 보도만 모읍니다 · 투자 권유 아님",
    en: "Factual macro & strategic-industry coverage only · not investment advice",
  },
  marketMacroEmpty: {
    ko: "확인된 최신 시장·거시 뉴스 없음",
    en: "No confirmed market & macro news right now",
  },
  marketMacroLoading: {
    ko: "시장·거시 뉴스 동기화 중",
    en: "Syncing market & macro news",
  },
  marketMacroFilterAria: { ko: "시장·거시 뉴스 갈래", en: "Market & macro categories" },
  marketMacroOpenOriginal: { ko: "원문 열기 ↗", en: "Open original ↗" },
  intelSheetEconomyNews: { ko: "경제 · RSS · 속보", en: "Economy · RSS · breaking" },
  intelSheetMarkets: { ko: "증시 · 매크로 · 지수", en: "Markets · macro · indices" },
  intelSheetMarketsTab: { ko: "증시", en: "Markets" },
  intelSheetMajors: { ko: "주요기업 · 대형 시총", en: "Majors · mega-caps" },
  intelSheetMajorsTab: { ko: "주요기업", en: "Majors" },
  intelSheetShippingChoke: {
    ko: "초크 · 항로 · 에너지·물류",
    en: "Chokes · lanes · energy logistics",
  },
  intelSheetShippingChokeTab: { ko: "해운·초크", en: "Shipping · choke" },
  intelSheetAviation: { ko: "항공 · 여객·유가", en: "Aviation · passenger · oil" },
  intelSheetAviationTab: { ko: "항공", en: "Aviation" },
  intelSheetDefense: { ko: "방산 · ETF·프라임", en: "Defense · ETF · primes" },
  intelSheetDefenseTab: { ko: "방산", en: "Defense" },
  hoverSheetDefenseHint: {
    ko: "방산 ETF·미 방산업체 소수 종목. 해석용 · 투자 권유 아님.",
    en: "Defense ETF and US primes — interpretive quotes, not advice.",
  },
  hoverSheetVideo: { ko: "동영상 뉴스", en: "Video news" },
  hoverSheetVideoHint: {
    ko: "BBC·Reuters·AP·Bloomberg 등 공신력 채널 최신 영상만. 메타만 폴링하고 재생은 클릭 시.",
    en: "Trusted outlets only (BBC, Reuters, AP, Bloomberg…). Metadata polls; play on click.",
  },
  hoverSheetTelegram: { ko: "텔레그램 OSINT", en: "Telegram OSINT" },
  hoverSheetTelegramHint: {
    ko: "절반 미리보기 · 전문은 t.me CTA. AI·RSS와 분리. 사실 단정 금지.",
    en: "Half preview · full post via t.me CTA. Separate from AI/RSS. No factual claims.",
  },
  aiDigestLabel: { ko: "AI 요약 (참고용)", en: "AI digest (for reference)" },
  aiDigestClose: { ko: "AI 요약 닫기", en: "Close AI digest" },
  aiDigestFail: {
    ko: "캐시된 요약이 없습니다. 원문·규칙 기반 메모만 표시합니다.",
    en: "No cached digest — showing source title and rule-based notes only.",
  },
  aiDigestPolicy: {
    ko: "검증 매체만 · 텔레그램 제외 · 사실 단정 금지",
    en: "Whitelist media only · Telegram excluded · no factual claims",
  },
  todayHotLabel: { ko: "오늘 핫한 곳", en: "Today's hotspot" },
  todayHotOpen: { ko: "지도 · 시트 열기", en: "Open map · sheet" },
  todayHotDismiss: { ko: "오늘은 숨기기", en: "Hide for today" },
  watchlistLabel: { ko: "관심종목", en: "Watchlist" },
  watchlistEmpty: {
    ko: "별표를 눌러 관심종목을 저장하세요 (이 기기에만).",
    en: "Star symbols to save a watchlist (this device only).",
  },
  marketsNotAdvice: {
    ko: "투자 권유 아님 · 해석용 시세 · 외부에서 보기",
    en: "Not investment advice · interpretive quotes · view externally",
  },
  marketsDatabentoFooter: {
    ko: "Databento(가능 시) · Yahoo fallback · 10분 캐시 · 투자 권유 아님",
    en: "Databento when available · Yahoo fallback · 10m cache · not advice",
  },
  marketsSpikeNow: { ko: "지금 SPIKE", en: "SPIKE now" },
  spikeTelegraphStamp: { ko: "전보 · DISPATCH", en: "DISPATCH" },
  spikeTelegraphHint: {
    ko: "선물 SPIKE · 투자 권유 아님 · 탭하면 증시",
    en: "Futures SPIKE · not advice · tap for markets",
  },
  spikeTelegraphDismiss: { ko: "닫기", en: "Dismiss" },
  spikeTelegraphTrendUp: { ko: "오름세", en: "Up" },
  spikeTelegraphTrendDown: { ko: "내림세", en: "Down" },
  openYahoo: { ko: "Yahoo에서 보기", en: "View on Yahoo" },
  addWatch: { ko: "관심 추가", en: "Add to watchlist" },
  removeWatch: { ko: "관심 해제", en: "Remove from watchlist" },
  econGenreBar: { ko: "뉴스 카테고리", en: "News categories" },
  econGenreAll: { ko: "전체", en: "All" },
  econGenreAllHint: {
    ko: "AI·빅테크 · 반도체 · 전기차 · 에너지 · 물류 · 인프라 · 거시 · 와이어",
    en: "AI · semis · EV · energy · shipping · infra · macro · wires",
  },
  worldTensionTitle: { ko: "DEFCON", en: "DEFCON" },
  worldTensionDeltaUp: { ko: "어제보다 {n}점 올라감", en: "up {n} from yesterday" },
  worldTensionDeltaDown: { ko: "어제보다 {n}점 내려감", en: "down {n} from yesterday" },
  worldTensionHint: {
    ko: "DEFCON 1~5 — 이 서비스 긴장점수(GTS)를 단계로 읽은 값입니다. 공식 군사 DEFCON 선언이 아니며, IEP 테러 지수·원유 WTI와 무관합니다.",
    en: "DEFCON 1–5 — a staged read of this app’s Global Tension Score (GTS). Not an official military DEFCON, not IEP GTI, not oil WTI.",
  },
  sesHint: {
    ko: "제재 회피 강도 — 섀도 플릿·원유·회랑 프록시로 제재 우회 압력을 0~100으로. OFAC 명단 전체·단속 예측이 아닙니다.",
    en: "Sanctions evasion intensity — shadow fleet, crude, corridor proxies → 0–100. Not a full OFAC list or enforcement forecast.",
  },
  sesDeltaUp: { ko: "직전보다 {n}점 올라감", en: "up {n} from prior" },
  sesDeltaDown: { ko: "직전보다 {n}점 내려감", en: "down {n} from prior" },
  westpacShipMovesNav: {
    ko: "서태평양 주간 함선 이동기",
    en: "Westpac Weekly Ship Moves",
  },
  westpacShipMovesNavHint: {
    ko: "공개 관측",
    en: "Public obs.",
  },
  disputesOverviewNav: {
    ko: "영토분쟁",
    en: "Territorial disputes",
  },
  disputesOverviewNavHint: {
    ko: "전체 목록",
    en: "Full archive",
  },
  regimeConflictsNav: {
    ko: "영토분쟁",
    en: "Territorial disputes",
  },
  regimeConflictsNavHint: {
    ko: "진영과 국경",
    en: "Bloc · border",
  },
  westpacShipMovesTitle: {
    ko: "주간 함선 이동 기록",
    en: "Weekly ship movement record",
  },
  westpacShipMovesDisclaimer: {
    ko: "공개 관측을 바탕으로 한 주간 기록입니다. 실시간 AIS 위치가 아닙니다.",
    en: "Public observation weekly record — not live AIS positions.",
  },
  westpacLocationUnknown: {
    ko: "공개된 위치 관측이 없습니다",
    en: "No public location fix",
  },
  westpacLocationBroad: {
    ko: "광역 해역으로 추정",
    en: "Estimated sea area",
  },
  westpacLocationUnresolved: {
    ko: "지명을 맞추지 못함",
    en: "Place unresolved",
  },
  westpacMapEligibleOnly: {
    ko: "지도에는 정밀·해협 핀과 광역 해역 추정(≈)만 올립니다. 좌표가 없는 건은 목록에만 남습니다.",
    en: "Map: precise/chokepoint pins + estimated sea areas (≈). Off-map items stay in the list.",
  },
  westpacFilterAll: { ko: "전체", en: "All" },
  westpacFilterOnMap: { ko: "지도", en: "On map" },
  westpacFilterOffMap: { ko: "미확정", en: "Unresolved" },
  westpacEmptyOnMapHint: {
    ko: "승인 기록은 있지만 지도에 올릴 좌표가 없습니다. 아래 미확정 목록을 확인하십시오.",
    en: "Approved records exist, but none have map coordinates yet. Check the unresolved list below.",
  },
  westpacConfidenceObserved: { ko: "직접 관측", en: "Observed" },
  westpacConfidenceReported: { ko: "보도 서술", en: "Reported" },
  westpacConfidenceEstimated: { ko: "추정", en: "Estimated" },
  westpacVesselUncertain: { ko: "식별이 불확실함", en: "ID uncertain" },
  westpacTrailLegend: {
    ko: "점 연결은 공개된 관측을 이은 선이며 실제 항적이 아닙니다. 전체/함선별 모드와 브리프로 경위를 읽으십시오.",
    en: "Lines connect public observations — not live tracks. Use All/Per-ship modes and the brief.",
  },
  westpacEmptyTimeline: {
    ko: "승인된 주간 기록이 아직 없습니다.",
    en: "No approved weekly records yet.",
  },
  westpacLoading: { ko: "불러오는 중…", en: "Loading…" },
  westpacExit: { ko: "나가기", en: "Exit" },
  westpacOpenSource: { ko: "출처", en: "Source" },
  westpacBriefOpen: { ko: "브리프 읽기", en: "Read brief" },
  sceneMissionEyebrow: { ko: "장면 모드", en: "Scene mode" },
  sceneMissionTitle: { ko: "어디로 들어갈까요?", en: "Where do you want to go?" },
  sceneMissionSubtitle: {
    ko: "한 장면을 고르면 카메라와 레이어가 맞춰집니다",
    en: "Pick a scene to frame the camera and layers",
  },
  sceneMissionStart: { ko: "장면으로 들어가기", en: "Enter a scene" },
  returnToGlobe: { ko: "지구로 돌아가기", en: "Return to globe" },
} as const;

export type UiStringKey = keyof typeof UI;

export function t(key: UiStringKey, lang: LabelLanguage): string {
  return UI[key][lang];
}

export const THEATER_LABELS: Record<LabelLanguage, Record<NewsTheater, string>> = {
  ko: {
    "middle-east": "중동",
    "russia-ukraine": "러·우",
    "china-taiwan": "중·대",
    korea: "한반도",
    japan: "일본",
    "south-asia": "남아시아",
    "southeast-asia": "동남아",
    "south-america": "남미",
    africa: "아프리카",
    arctic: "북극",
    atlantic: "대서양",
    global: "글로벌",
  },
  en: {
    "middle-east": "Middle East",
    "russia-ukraine": "Russia-Ukraine",
    "china-taiwan": "China-Taiwan",
    korea: "Korea",
    japan: "Japan",
    "south-asia": "South Asia",
    "southeast-asia": "SE Asia",
    "south-america": "South America",
    africa: "Africa",
    arctic: "Arctic",
    atlantic: "Atlantic",
    global: "Global",
  },
};

export function theaterLabel(theater: NewsTheater, lang: LabelLanguage): string {
  return THEATER_LABELS[lang][theater];
}

export const VIEW_THEATER_LABELS: Record<
  LabelLanguage,
  Record<
    | "auto"
    | "korea"
    | "japan"
    | "china-taiwan"
    | "russia-ukraine"
    | "middle-east"
    | "southeast-asia"
    | "south-america"
    | "africa"
    | "global",
    string
  >
> = {
  ko: {
    auto: "자동",
    korea: "한반도",
    japan: "일본",
    "china-taiwan": "대만",
    "russia-ukraine": "우크라",
    "middle-east": "중동",
    "southeast-asia": "동남아",
    "south-america": "남미",
    africa: "아프리카",
    global: "글로벌",
  },
  en: {
    auto: "Auto",
    korea: "Korea",
    japan: "Japan",
    "china-taiwan": "Taiwan",
    "russia-ukraine": "Ukraine",
    "middle-east": "Middle East",
    "southeast-asia": "SE Asia",
    "south-america": "South America",
    africa: "Africa",
    global: "Global",
  },
};

export const MODE_PICKER_CHROME: Record<
  ViewerMode,
  Record<LabelLanguage, { title: string; tagline: string; bullets: string[] }>
> = {
  conflict: {
    ko: {
      title: "지정학",
      tagline: "영토 · 분쟁 · 진영 · 실시간 전선",
      bullets: [
        "우크라이나 점령·주장 폴리곤",
        "분쟁 해역 · ADIZ · 도련선 · 동맹 진영",
        "배관·기지·항적·뉴스는 레이어 패널에서",
      ],
    },
    en: {
      title: "Geopolitics",
      tagline: "Territory · disputes · blocs · live fronts",
      bullets: [
        "Ukraine control / claim polygons",
        "Dispute seas · ADIZ · island chains · allied blocs",
        "Pipes, bases, tracks, news — from the layer panel",
      ],
    },
  },
  live: {
    ko: {
      title: "항적",
      tagline: "ADS-B · AIS · GPS 재밍",
      bullets: [
        "군·민 항공기와 선박을 같은 지도에서",
        "GPSJam — 항공기 GNSS 이상 셀 (재머 위치 아님)",
        "전선·시장 레이어 없음 — 움직임·항법",
      ],
    },
    en: {
      title: "Tracks",
      tagline: "ADS-B · AIS · GPS jam",
      bullets: [
        "Military & civil aircraft with vessels",
        "GPSJam — GNSS anomaly cells (not jammer sites)",
        "No frontline/markets — motion & navigation",
      ],
    },
  },
  economy: {
    ko: {
      title: "지경학",
      tagline: "진영 · 항구 · 항로",
      bullets: [
        "진영 폴리곤과 항구·항로·초크·공항 기본 표시",
        "배관·DC·AIS는 레이어 패널에서",
        "하단: 티커 + 시장 속보 (GDELT/TG 없음)",
      ],
    },
    en: {
      title: "Geoeconomics",
      tagline: "Blocs · lanes · chokepoints",
      bullets: [
        "Bloc polygons with sea lanes and chokepoints by default",
        "Pipes · DCs · AIS — from the layer panel",
        "Bottom: ticker + market headlines (no GDELT/TG)",
      ],
    },
  },
};

export function previewModeSelectionLocalized(
  mode: ViewerMode,
  lang: LabelLanguage,
  theaterLabel_: string,
  hubLabel: string,
  isAutoTheater: boolean,
  isAutoHub: boolean,
): string[] {
  const bullets = [...MODE_PICKER_CHROME[mode][lang].bullets];
  if (mode === "conflict") {
    bullets.push(
      isAutoTheater
        ? lang === "ko"
          ? "시작 시 지구본 전역 궤도 유지 (핫 지역 자동 이동 없음)"
          : "Start in global orbital view (no auto-fly to a hot zone)"
        : lang === "ko"
          ? `시작 시 ${theaterLabel_} 전장으로 카메라 이동`
          : `Camera starts at ${theaterLabel_} theater`,
    );
  } else if (mode === "economy") {
    bullets.push(
      isAutoHub
        ? lang === "ko"
          ? "시작 시 지구본 전역 궤도 유지 (핫 허브 자동 이동 없음)"
          : "Start in global orbital view (no auto-fly to a hub)"
        : lang === "ko"
          ? `시작 시 ${hubLabel} 허브로 카메라 이동`
          : `Camera starts at ${hubLabel} hub`,
    );
  } else {
    bullets.push(
      lang === "ko" ? "시작 시 지구본 전역 궤도 유지" : "Start in global orbital view",
    );
  }
  return bullets.slice(0, 6);
}

export function formatRelativeAge(pubDate: string, lang: LabelLanguage): string {
  const ts = Date.parse(pubDate);
  if (!Number.isFinite(ts)) return "";
  const minutes = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (minutes < 1) return t("justNow", lang);
  if (minutes < 60) return `${minutes}${t("minutesAgo", lang)}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}${t("hoursAgo", lang)}`;
  return `${Math.floor(hours / 24)}${t("daysAgo", lang)}`;
}
