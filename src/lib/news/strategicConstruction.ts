/**
 * 지정학과 맞닿은 국가 주도 건설 — 필성 님 기준(2026-12-23): 「국가가 주도한 건설 중에 지정학과 맞닿아 있는 것」은
 * 남기고, 연관 없는 건설·산업 기사는 거른다. 낱말 하나가 아니라 세 가지가 같이 걸려야 통과한다.
 *   1) 시설: 다리·터널·항만·활주로·레이더·인공섬·해저케이블·송유관·국경 도로처럼 이동·감시·보급 능력을 바꾸는 것
 *   2) 공사: 짓는다·잇는다·개통·완공·매립·확장
 *   3) 장소: 장기 사안 지도 안의 분쟁 지점(금문도·남중국해·실질통제선·크림·호르무즈 …) 또는 「상대국과의 국경」
 * 아파트·상가·공장·전력망처럼 장소가 분쟁 지점이 아닌 건설은 여기 걸리지 않는다.
 */

const FACILITY_RE =
  /\b(?:bridges?|tunnels?|(?:sea|deep[\s-]?water|naval|military)?\s?ports?|harbou?rs?|piers?|jett(?:y|ies)|runways?|airstrips?|airfields?|airports?|heliports?|helipads?|radars?|artificial islands?|outposts?|(?:military|naval|air) bases?|undersea cables?|subsea cables?|submarine cables?|pipelines?|railways?|rail (?:links?|lines?)|roads?|highways?|causeways?|dams?)\b|다리|교량|대교|터널|항만|항구|부두|활주로|비행장|공항|레이더|인공섬|전초기지|해군기지|공군기지|군사기지|해저\s?케이블|송유관|가스관|철도|도로|댐/i;

const BUILD_RE =
  /\b(?:build(?:s|ing)?|built|construct(?:s|ed|ing|ion)?|completes?|completed|completion|opens?|opened|opening|links?|linked|connects?|connected|connectivity|extends?|extended|extension|expands?|expanded|expansion|reclaim(?:s|ed|ing)?|reclamation|upgrades?|upgraded|deploys?|deployed)\b|건설|착공|완공|개통|연결|잇는|놓은|매립|확장|증설|구축/i;

/** 장기 사안 지도 안의 분쟁 지점 */
const HOTSPOT_RE =
  /\b(?:kinmen|quemoy|matsu|xiamen|penghu|taiwan strait|south china sea|spratlys?|paracels?|scarborough|mischief reef|fiery cross|subi reef|woody island|second thomas|senkaku|diaoyu|yonaguni|kurils?|line of actual control|\blac\b|ladakh|arunachal|aksai chin|doklam|galwan|gwadar|hambantota|djibouti|bab[\s-]?el[\s-]?mandeb|red sea|hormuz|crimea|kerch|kaliningrad|suwa[lł]ki|svalbard|greenland|arctic|dmz|northern limit line|\bnll\b|natuna|chabahar|panama canal|golan|west bank|sinai|rafah)\b|금문도|진먼|마쭈|샤먼|펑후|대만\s?해협|남중국해|스프래틀리|난사|파라셀|시사|스카버러|센카쿠|댜오위|요나구니|쿠릴|실질\s?통제선|라다크|아루나찰|과다르|함반토타|지부티|홍해|호르무즈|크림|케르치|칼리닌그라드|그린란드|북극|비무장\s?지대|북방한계선|골란|요르단강\s?서안|가자/i;

/** 상대국과 맞닿은 국경 — 「roads along China border」 */
const RIVAL_BORDER_RE =
  /\b(?:china|chinese|pakistan|russia|russian|north korea|iran|india|afghan(?:istan)?|belarus|israel|lebanon|syria)[\s-]+border\b|\bborder with (?:china|pakistan|russia|north korea|iran|india|afghanistan|belarus|israel|lebanon|syria)\b|(?:중국|파키스탄|러시아|북한|이란|인도)\s?(?:접경|국경)/i;

export function isStrategicConstruction(text: string | null | undefined): boolean {
  const t = text ?? "";
  if (!FACILITY_RE.test(t) || !BUILD_RE.test(t)) return false;
  return HOTSPOT_RE.test(t) || RIVAL_BORDER_RE.test(t);
}

/** 민간 기반시설 — 다리·터널·도로·철도·공항·댐. 레이더·기지·활주로 같은 군사 시설은 넣지 않는다 */
const CIVIL_FACILITY_RE =
  /\b(?:bridges?|tunnels?|roads?|highways?|expressways?|railways?|rail (?:links?|lines?)|metro|airports?|dams?|sea bridge)\b|다리|교량|대교|터널|도로|고속도로|철도|지하철|공항|댐/i;
const PLAN_RE =
  /\b(?:plans?|project|proposal|proposed|feasibility|inside the|explained|blueprint|tender)\b|계획|구상|사업|타당성/i;
const MILITARY_RE =
  /\b(?:military|army|navy|naval|troops?|soldiers?|missiles?|defen[cs]e|air force|pla\b|strikes?|struck|attacks?|drones?|shelling|bomb\w*|blew up|sabotage|war)\b|군사|군\s|공습|공격|미사일|드론|폭파/i;

/**
 * 분쟁 지점과 상관없는 민간 기반시설 계획·공사 — 안보 판에는 싣지 않는다
 * (2026-12-23 12차 점검: 「India to Sri Lanka by road? Inside the 30-km sea bridge plan」).
 */
export function isNonStrategicCivilConstruction(text: string | null | undefined): boolean {
  const t = text ?? "";
  if (!CIVIL_FACILITY_RE.test(t) || !(BUILD_RE.test(t) || PLAN_RE.test(t))) return false;
  if (MILITARY_RE.test(t)) return false;
  return !isStrategicConstruction(t);
}
