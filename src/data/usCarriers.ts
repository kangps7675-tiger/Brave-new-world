import type { ForeignCarrierInfo } from "@/data/foreignCarrierMeta";

export type UsCarrierStatus = "deployed" | "home" | "maintenance";

export type UsCarrier = {
  id: string;
  name: string;
  hull: string;
  lat: number;
  lng: number;
  status: UsCarrierStatus;
  location: string;
  airwing: string;
  notes: string;
  /** 이 위치를 준 공개 보도 시각 (ISO) — 시드 값이면 없음 */
  asOf?: string;
  evidenceUrl?: string;
  /**
   * 주간 USNI 트래커(배치 중인 함만 싣는다)가 나왔는데 이 함이 거기 없을 때, 그 트래커의 발행일(ISO).
   * 배치 중으로 적혀 있던 함이 빠졌다는 뜻이라 위치를 믿지 않는다(`buildCarrierSnapshot`이 단다).
   */
  trackerAbsentAsOf?: string;
  /**
   * 미 해군 외 함정이면 여기 그려진다. 없으면 기존 US Navy 항모.
   * 색·실루엣·소속·기준 시각·근거 링크를 이 안에 둔다.
   */
  foreign?: ForeignCarrierInfo;
};

export const US_CARRIER_STATUS_COLORS: Record<UsCarrierStatus, string> = {
  deployed: "#dc2626",
  home: "#f59e0b",
  maintenance: "#6b7280",
};

export const US_CARRIER_STATUS_LABELS: Record<UsCarrierStatus, string> = {
  deployed: "배치·작전",
  home: "항구·주둔",
  maintenance: "정비·대기",
};

export const US_CARRIER_STATUS_LABELS_EN: Record<UsCarrierStatus, string> = {
  deployed: "Deployed/Active",
  home: "In Port/Home",
  maintenance: "Maintenance",
};

/**
 * Dec 21, 2026 공개 보도 스냅샷 (USNI News Fleet and Marine Tracker: Dec. 21, 2026 · The War Zone Carrier Tracker: Dec. 21, 2026).
 * 런타임은 `/api/us-carriers/warm`이 USNI Fleet Tracker로 D1 스냅샷을 덮어쓴다.
 * 좌표는 대략 위치(항구·해역 대표점) — GPS가 아님.
 */
export const US_CARRIERS_SEED: UsCarrier[] = [
  {
    id: "cvn-68",
    name: "USS Nimitz",
    hull: "CVN 68",
    lat: 36.95,
    lng: -76.33,
    status: "home",
    location: "Naval Station Norfolk, VA (final homeport)",
    airwing: "None",
    notes:
      "Arrived at Naval Station Norfolk Jul 9, 2026 after its last deployment; service life extended to March 2027 before inactivation (Navy)",
    asOf: "2026-07-09",
    evidenceUrl:
      "https://www.navy.mil/Press-Office/News-Stories/display-news/Article/4540281/uss-nimitz-arrives-to-final-homeport-of-naval-station-norfolk/",
  },
  {
    id: "cvn-69",
    name: "USS Dwight D. Eisenhower",
    hull: "CVN 69",
    lat: 36.91,
    lng: -76.31,
    status: "home",
    location: "Norfolk, VA (Home Port · preparing early 2027 deployment)",
    airwing: "CVW-3",
    notes: "In port at Naval Station Norfolk; working up for an early 2027 deployment (TWZ Dec 21)",
    asOf: "2026-12-21",
    evidenceUrl:
      "https://www.twz.com/sea/carrier-tracker-december-21-2026-uss-george-h-w-bushs-middle-east-combat-deployment-extended",
  },
  {
    id: "cvn-70",
    name: "USS Carl Vinson",
    hull: "CVN 70",
    lat: 32.5,
    lng: -119.5,
    status: "deployed",
    location: "Eastern Pacific · near California (TSTA/FEP)",
    airwing: "CVW-2",
    notes: "Underway routine ops / training near California (USNI Aug 31)",
  },
  {
    id: "cvn-71",
    name: "USS Theodore Roosevelt",
    hull: "CVN 71",
    lat: 18.2,
    lng: 62.6,
    status: "deployed",
    location: "Arabian Sea · CENTCOM (CSG-9)",
    airwing: "CVW-11",
    notes: "Operating in the Arabian Sea supporting operations in the Middle East (USNI Dec 21); arrived mid-November, relieved George Washington",
    asOf: "2026-12-21",
    evidenceUrl: "https://news.usni.org/2026/12/21/usni-news-fleet-and-marine-tracker-dec-21-2026",
  },
  {
    id: "cvn-72",
    name: "USS Abraham Lincoln",
    hull: "CVN 72",
    lat: 47.57,
    lng: -122.64,
    status: "maintenance",
    location: "Naval Base Kitsap-Bremerton, WA (new homeport · DPIA at PSNS & IMF)",
    airwing: "None",
    notes:
      "Arrived at its new homeport Naval Base Kitsap Dec 12, 2026 for a docking planned incremental availability (Navy / Stars and Stripes)",
    asOf: "2026-12-12",
    evidenceUrl: "https://www.stripes.com/branches/navy/2026-12-14/lincoln-arrive-kitsap-home-port-23756850.html",
  },
  {
    id: "cvn-73",
    name: "USS George Washington",
    hull: "CVN 73",
    lat: 35.29,
    lng: 139.67,
    status: "home",
    location: "Yokosuka, Japan (Fleet Activities Yokosuka)",
    airwing: "CVW-5",
    notes: "In port at Fleet Activities Yokosuka after a 204-day deployment; last DesRon 15 escort USS Higgins returned Dec 18 (USNI Dec 21)",
    asOf: "2026-12-21",
    evidenceUrl: "https://news.usni.org/2026/12/21/usni-news-fleet-and-marine-tracker-dec-21-2026",
  },
  {
    id: "cvn-74",
    name: "USS John C. Stennis",
    hull: "CVN 74",
    lat: 37.0,
    lng: -76.4,
    status: "maintenance",
    location: "Newport News Shipyard, VA",
    airwing: "None",
    notes: "RCOH — multi-year yard period",
  },
  {
    id: "cvn-75",
    name: "USS Harry S. Truman",
    hull: "CVN 75",
    lat: 36.91,
    lng: -76.31,
    status: "home",
    location: "Norfolk, VA (Home Port)",
    airwing: "CVW-1",
    notes: "East Coast homeport (no open transit reported in late-Aug tracker)",
  },
  {
    id: "cvn-76",
    name: "USS Ronald Reagan",
    hull: "CVN 76",
    lat: 47.61,
    lng: -122.58,
    status: "maintenance",
    location: "PSNS & IMF, Bremerton, WA",
    airwing: "None",
    notes: "DPIA nearing completion — ops expected later (open press Aug 2026)",
  },
  {
    id: "cvn-77",
    name: "USS George H.W. Bush",
    hull: "CVN 77",
    lat: 19.0,
    lng: 61.0,
    status: "deployed",
    location: "Arabian Sea · CENTCOM (CSG-10 · 3rd deployment extension, 265+ days)",
    airwing: "CVW-7",
    notes: "Deployment extended a third time (Dec 17 letter); 265 days deployed as of Dec 21, operating in the Arabian Sea (TWZ Dec 21)",
    asOf: "2026-12-21",
    evidenceUrl:
      "https://www.twz.com/sea/carrier-tracker-december-21-2026-uss-george-h-w-bushs-middle-east-combat-deployment-extended",
  },
  {
    id: "cvn-78",
    name: "USS Gerald R. Ford",
    hull: "CVN 78",
    lat: 36.82,
    lng: -76.3,
    status: "maintenance",
    location: "Norfolk Naval Shipyard, Portsmouth, VA (first PIA)",
    airwing: "CVW-8",
    notes:
      "Moved to Norfolk Naval Shipyard Jul 7, 2026 for its first planned incremental availability after a 326-day deployment (Navy)",
    asOf: "2026-07-07",
    evidenceUrl:
      "https://www.navy.mil/Press-Office/News-Stories/display-news/Article/4537840/norfolk-naval-shipyard-welcomes-uss-gerald-r-ford-for-its-first-planned-increme/",
  },
];

export const US_CARRIER_BASE_PORTS = [
  { id: "san-diego", name: "San Diego", lat: 32.7, lng: -117.2 },
  { id: "norfolk", name: "Norfolk", lat: 36.9, lng: -76.3 },
  { id: "yokosuka", name: "Yokosuka", lat: 35.3, lng: 139.7 },
  { id: "bremerton", name: "Bremerton", lat: 47.6, lng: -122.6 },
] as const;
