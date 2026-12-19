/**
 * 발트해 해저 인프라(케이블·가스관·전력선) 손상 지점 — 순수 데이터.
 *
 * `lib/russiaOsint.ts`의 하이브리드 교차감시와 지구본 「전략 거점」 레이어가 함께 읽는다.
 * 지구본 쪽이 h3 등 무거운 의존성 없이 읽을 수 있게 여기로 따로 둔다.
 * 좌표는 공개 연구·당국 발표·보도에서 옮겼고, 배후 귀속은 사건마다 다르다.
 */

export type BalticInfraKind = "cable" | "pipeline" | "power";

export type BalticInfraSegment = {
  id: string;
  nameKo: string;
  nameEn: string;
  kind: BalticInfraKind;
  /** 손상 확인 지점(공개 보도·연구 기준) */
  lat: number;
  lng: number;
  incidentDate: string;
  sourceUrl: string;
  noteKo: string;
  noteEn: string;
};

export const BALTIC_INFRA_KIND_LABEL: Record<BalticInfraKind, { ko: string; en: string }> = {
  cable: { ko: "해저 통신케이블", en: "Undersea telecom cable" },
  pipeline: { ko: "해저 가스관", en: "Undersea gas pipeline" },
  power: { ko: "해저 전력케이블", en: "Undersea power cable" },
};

/**
 * 발트해 해저 케이블·가스관 손상 지점 6곳. 좌표는 공개 연구·당국 발표·보도에서 옮겼다.
 * 노선 전체가 아니라 손상 지점(또는 사고 해역) 한 곳씩만 둔다. 배후 귀속은 사건마다 다르다.
 */
export const BALTIC_INFRA_SEGMENTS: readonly BalticInfraSegment[] = [
  {
    id: "nord-stream-1",
    nameKo: "노드스트림 1",
    nameEn: "Nord Stream 1",
    kind: "pipeline",
    lat: 55.5551,
    lng: 15.7968,
    incidentDate: "2022-09-26",
    sourceUrl: "https://www.brockmann-consult.de/allgemein/incident-at-the-nord-stream-gas-pipeline/",
    noteKo: "보른홀름 북동쪽 가스관 폭발 지점. 스웨덴·덴마크 수사는 2024년 종결됐다.",
    noteEn: "Gas pipeline explosion site north-east of Bornholm; Swedish and Danish probes closed in 2024.",
  },
  {
    id: "nord-stream-2",
    nameKo: "노드스트림 2",
    nameEn: "Nord Stream 2",
    kind: "pipeline",
    lat: 54.877,
    lng: 15.4089,
    incidentDate: "2022-09-26",
    sourceUrl: "https://www.brockmann-consult.de/allgemein/incident-at-the-nord-stream-gas-pipeline/",
    noteKo: "보른홀름 남동쪽 가스관 폭발 지점. 독일 수사가 남아 있다.",
    noteEn: "Gas pipeline explosion site south-east of Bornholm; the German investigation remains open.",
  },
  {
    id: "balticconnector",
    nameKo: "발틱커넥터 가스관",
    nameEn: "Balticconnector gas pipeline",
    kind: "pipeline",
    lat: 59.83,
    lng: 24.2,
    incidentDate: "2023-10-08",
    sourceUrl: "https://energywar.net/incident/balticconnector-anchor-damage-2023-10-08",
    noteKo: "핀란드만 가스관 손상 지점. 앵커 끌림이 원인으로 확인됐고 고의성은 미확인이다.",
    noteEn: "Gulf of Finland pipeline damage site; anchor drag established, intent unproven.",
  },
  {
    id: "bcs-east-west",
    nameKo: "BCS 이스트웨스트 케이블",
    nameEn: "BCS East-West Interlink cable",
    kind: "cable",
    lat: 56.744,
    lng: 19.913,
    incidentDate: "2024-11-17",
    sourceUrl: "https://sabotagewatch.com/incidents/bcs-east-west-interlink-cable-break-nov-2024",
    noteKo: "스웨덴 고틀란드~리투아니아 통신케이블 절단 지점.",
    noteEn: "Sweden (Gotland) to Lithuania telecom cable cut site.",
  },
  {
    id: "c-lion1",
    nameKo: "C-Lion1 케이블",
    nameEn: "C-Lion1 cable",
    kind: "cable",
    lat: 56.47,
    lng: 19.125,
    incidentDate: "2024-11-18",
    sourceUrl: "https://sabotagewatch.com/incidents/c-lion1-cable-break-nov-2024",
    noteKo: "핀란드~독일 통신케이블 절단 지점(외른섬 동쪽).",
    noteEn: "Finland to Germany telecom cable cut site, east of Öland.",
  },
  {
    id: "estlink-2",
    nameKo: "에스트링크 2 전력케이블",
    nameEn: "Estlink 2 power cable",
    kind: "power",
    lat: 59.6205,
    lng: 25.05,
    incidentDate: "2024-12-25",
    sourceUrl: "https://energywar.net/incident/estlink-2-eagle-s-cable-damage-2024-12-25",
    noteKo: "핀란드~에스토니아 전력케이블 손상 지점. 앵커 끌림 조사, 고의성은 미확인이다.",
    noteEn: "Finland to Estonia power cable damage site; anchor drag investigated, intent unproven.",
  },
];
