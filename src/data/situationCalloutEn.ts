/**
 * 상황 콜아웃(지도 위 주석 박스)의 영어 문구. 한국어 원문은 각 *SituationSeed / *MissileBeltSeed /
 * strategicFormations 에 있고, id 가 같은 항목끼리 짝이다. 영문 항목이 없으면 한국어 원문을 쓴다.
 */
export const SITUATION_CALLOUT_EN: Record<string, { title: string; body: string }> = {
  // 대만해협
  "tw-strait-center": { title: "Taiwan Strait center", body: "Sea and air patrols · blockade scenario (assessment)" },
  "tw-taipei": { title: "Taipei air-defense zone", body: "Political and population center · air-defense network" },
  "tw-kaohsiung": { title: "Kaohsiung port axis", body: "Logistics and navy · southern approach" },
  "tw-fujian-coast": { title: "Fujian coast", body: "Possible rocket-force and amphibious staging area (assessment)" },
  "tw-penghu": { title: "Penghu Islands", body: "Forward outpost in the middle of the Strait" },
  // 한반도
  "kr-dmz": { title: "DMZ contact line", body: "Artillery and guard posts · constant tension" },
  "kr-seoul": { title: "Seoul metro air defense", body: "Densely populated · within North Korean artillery range" },
  "kr-pyongyang": { title: "Pyongyang depth", body: "Command and missile base (assessment)" },
  "kr-west-sea": { title: "West Sea NLL", body: "Frequent naval clashes and patrols" },
  // 중국 미사일 벨트
  "cn-yumen": { title: "Yumen missile field", body: "PLARF silo field · ~119 silos · suspected ICBMs" },
  "cn-hami": { title: "Hami missile field", body: "PLARF silo field · ~110 silos · suspected ICBMs" },
  "cn-hanggin": { title: "Hanggin Banner missile field", body: "PLARF silo field · ~83 silos · suspected ICBMs" },
  // 이란 미사일 벨트
  "ir-natanz": { title: "Natanz", body: "Central belt · nuclear and missile base" },
  "ir-isfahan": { title: "Isfahan", body: "Central belt · industry and missile axis" },
  "ir-tehran": { title: "Tehran depth", body: "Command and air defense · strategic targets" },
  "ir-semnan": { title: "Semnan", body: "Eastern belt · suspected launch and testing" },
  "ir-shahroud": { title: "Shahroud", body: "Eastern belt · space and long-range axis" },
  "ir-khorramabad": { title: "Khorramabad area", body: "Western belt · suspected SRBM deployment" },
  "ir-bushehr": { title: "Bushehr–Gulf", body: "Western belt · coastal strike range" },
  // 북한 미사일 벨트
  "nk-sakkanmol": { title: "Sakkanmol base", body: "Tactical belt · from CSIS disclosure of undeclared bases (assessment)" },
  "nk-singye": { title: "Sinyang base", body: "Tactical belt · suspected short-range deployment" },
  "nk-kittaeryong": { title: "Kittaeryong · Kumchon-ri", body: "Tactical belt · SRBM and rocket-artillery range" },
  "nk-wonsan": { title: "Wonsan · Kalma", body: "Operational/tactical edge · cruise missiles and maritime targets" },
  "nk-sinpo": { title: "Sinpo (SLBM)", body: "Operational · east coast · submarine launches" },
  "nk-sino-ri": { title: "Sino-ri base", body: "Operational belt · active units (assessment)" },
  "nk-tongchang-ri": { title: "Tongchang-ri launch site", body: "Strategic axis · satellite and long-range launchers" },
  "nk-musudan-hwadae": { title: "Musudan · Hwadae", body: "Strategic · east coast · MRBM and test launches" },
  "nk-punggye": { title: "Punggye-ri", body: "Near the strategic belt · site of nuclear tests" },
  // 중동
  "me-natanz-corridor": { title: "Natanz–Isfahan axis", body: "Nuclear and missile base · strike corridor (assessment)" },
  "me-tehran-depth": { title: "Tehran depth", body: "Command and air defense · dense strategic targets" },
  "me-bandar-abbas": { title: "Bandar Abbas · Hormuz", body: "Navy and blockade · strait chokepoint" },
  "me-bushehr-kharg": { title: "Bushehr–Kharg", body: "Energy and nuclear power · Gulf strike range" },
  "me-iran-israel-corridor": { title: "Iran–Israel strike corridor", body: "Ballistic and UAV crossing routes (assessment)" },
  "me-tel-aviv-alert": { title: "Tel Aviv alert zone", body: "Air-raid sirens · defense of a dense population" },
  "me-dimona": { title: "Dimona area", body: "Strategic facility · alerts and air defense" },
  "me-gaza-belt": { title: "Gaza combat and bombardment zone", body: "Ongoing ground war and air strikes" },
  "me-lebanon-south": { title: "Southern Lebanon belt", body: "Hezbollah–Israel cross-border shelling" },
  "me-hormuz": { title: "Strait of Hormuz", body: "Maritime blockade and escorts · energy chokepoint" },
  // 러시아 미사일 벨트
  "ru-kozelsk": { title: "Kozelsk", body: "27th Army · Yars silos" },
  "ru-teykovo": { title: "Teykovo", body: "27th Army · Topol-M/Yars mobile" },
  "ru-tatishchevo": { title: "Tatishchevo", body: "27th Army · Topol-M silos" },
  "ru-dombarovsky": { title: "Dombarovsky", body: "31st Army · R-36/Avangard silos" },
  "ru-nizhny-tagil": { title: "Nizhny Tagil", body: "31st Army · Yars mobile" },
  "ru-uzhur": { title: "Uzhur", body: "33rd Army · R-36 silos" },
  "ru-novosibirsk": { title: "Novosibirsk", body: "33rd Army · Yars mobile" },
  "ru-irkutsk": { title: "Irkutsk", body: "33rd Army · Yars mobile" },
  // 지정학 개관
  "overview-dprk-missile": {
    title: "North Korean ballistic missile threat",
    body: "Development of short-range to intercontinental ballistic missiles continues (per government statements). It violates UN Security Council resolutions.",
  },
  "overview-crimea-annexation": {
    title: "Russia's annexation of Crimea",
    body: "Since the 2014 annexation, most UN member states have refused to recognize it, including in UN General Assembly Resolution 68/262.",
  },
  "overview-scs-ecs-clashes": {
    title: "South and East China Sea clashes",
    body: "Standoffs over sovereignty and freedom of navigation recur (per statements from the Philippines, Vietnam, Japan and others).",
  },
  // 해운 위험 개관
  "overview-hormuz": {
    title: "Strait of Hormuz",
    body: "The only sea route out for Gulf oil and LNG. When tanker seizures, mines or drones are reported, war-risk insurance premiums for this sea rise first.",
  },
  "overview-bab-el-mandeb": {
    title: "Bab el-Mandeb — mouth of the Red Sea",
    body: "A passage where Yemen's Houthi rebels have attacked passing merchant ships with drones, missiles and uncrewed boats. When risk rises, ships detour around the Cape of Good Hope and voyages grow 1–2 weeks longer.",
  },
  "overview-black-sea": {
    title: "Black Sea — ports and tankers",
    body: "A sea where Ukrainian and Russian ports and tankers are hit by drones, missiles and naval drones. When export ports are hit, grain and crude loadings stop or slip.",
  },
  // 우크라이나
  "callout-zaporizhzhia-axis": { title: "Ukraine's main axis of operation", body: "Verbove–Novoprokopivka" },
  "callout-ru-defense-in-depth": { title: "Russian defense in depth", body: "Three echelons of defensive positions (assessment)" },
  "callout-bakhmut": { title: "Contested ground · flank pressure", body: "Bakhmut city center and flanks" },
  "callout-tokmak": { title: "Key logistics hub", body: "Tokmak · MSR bottleneck" },
  "callout-msr-choke": { title: "Supply-route bottleneck", body: "Melitopol approaches" },
  "callout-kharkiv-axis": { title: "Kharkiv-direction pressure", body: "Northeast front fighting (assessment)" },
  "callout-kupiansk": { title: "Kupiansk axis", body: "Fighting east of the Oskil River" },
  // 지경학 개관
  "econ-overview-chokepoints": {
    title: "Hormuz · Red Sea · Taiwan Strait",
    body: "Bottlenecks for the world's oil and container volumes. A blockade or detour feeds straight into oil prices, freight rates and insurance premiums.",
  },
  "econ-overview-semiconductor": {
    title: "Semiconductor corridor",
    body: "The design, manufacturing and equipment chain linking Taiwan, Korea, Japan and the US. A supply disruption spreads into inventories and prices across industries.",
  },
  "econ-overview-dollar-hubs": {
    title: "Dollar and settlement hubs",
    body: "Trade settlement and foreign exchange concentrate in New York, London, Singapore and similar centers. Sanctions and clearing rules decide where money can flow.",
  },
};
