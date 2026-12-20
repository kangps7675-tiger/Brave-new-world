/**
 * AIS 해역 상자 — AIS 수집기는 이 목록만 본다.
 *
 * 왜 따로 두나: aisstream.io 는 해역 면적에 상한이 없었지만 Open Waters AIS 는
 * 구독(그리고 /v1/vessels 의 bbox) 총면적에 상한이 있다. 익명 100, 개인 토큰 400,
 * Region 2,500, World 는 무제한(제곱도). 그래서 상자를 등급으로 나누고 면적 상한에
 * 맞춰 잘라 배치로 묶는다(`packAreaBatches`).
 *
 * tier "core" 는 트레이더가 매일 보는 길목(호르무즈·바브엘만데브·대만해협)의 좁은 상자다. 면적이
 * 작아 익명 등급(100 제곱도)에서도 배치 하나에 들어가고, 매 수집마다 맨 먼저 돈다.
 * tier "chokepoint" 는 지정학에서 먼저 봐야 하는 해역(초크포인트·중동·동북아)이라 자주 돌리고,
 * 자리보다 많으면 회차마다 돌아가며 받는다. "world" 는 회차를 나눠 돌면서 한 바퀴 돈다
 * (`selectAreaBatchesForRun`).
 *
 * 2026-12-20 점검: 익명 등급에서 chokepoint 배치가 18개인데 회차마다 앞 7개만 불러,
 * 페르시아만·호르무즈·아덴만 배치는 한 번도 불리지 않았다. 바브엘만데브(43.3°E)는 아덴만
 * 상자(44°E~) 밖이라 world 상자에만 걸려 수십 시간에 한 번 돌았다. 호르무즈·홍해 입구 0척의 원인이다.
 *
 * 형식: [[latMin, lonMin], [latMax, lonMax]]
 */

export type AisBbox = [[number, number], [number, number]];
export type AisAreaTier = "core" | "chokepoint" | "world";
export type AisArea = { box: AisBbox; tier: AisAreaTier };

/**
 * 핵심 길목 — 웹 표본(`src/lib/aisSampling.ts`의 CHOKEPOINT_BOXES)과 같은 좌표다.
 * 상태 점검(`src/lib/maritimeFreshness.ts`)도 같은 상자로 척수와 최신 위치 시각을 잰다.
 */
export const AIS_CORE_AREAS: AisArea[] = [
  { box: [[23.5, 53.5], [27.8, 58.5]], tier: "core" }, // 호르무즈 해협
  { box: [[11, 41], [16, 45.5]], tier: "core" }, // 바브엘만데브(홍해 남쪽 입구)
  { box: [[22, 117.5], [26.5, 121.5]], tier: "core" }, // 대만해협
];

export const AIS_AREAS: AisArea[] = [
  ...AIS_CORE_AREAS,
  // —— 전 지구 연안·항로 허브 (~ADSB_WORLD_HUBS 해역판) ——
  { box: [[30, -85], [42, -65]], tier: "world" }, // US East / Atlantic approaches
  { box: [[30, -130], [42, -112]], tier: "world" }, // US West
  { box: [[55, -170], [68, -140]], tier: "world" }, // Alaska / North Pacific
  { box: [[15, -165], [28, -150]], tier: "world" }, // Hawaii approaches
  { box: [[15, -110], [30, -85]], tier: "world" }, // Mexico / Gulf
  { box: [[-25, -60], [-2, -30]], tier: "world" }, // Brazil / South Atlantic
  { box: [[-25, -85], [-5, -65]], tier: "world" }, // Andes Pacific
  { box: [[-45, -75], [-28, -50]], tier: "world" }, // South Cone
  { box: [[42, -10], [58, 15]], tier: "world" }, // NW Europe / Channel
  { box: [[48, 25], [62, 50]], tier: "world" }, // Baltic–Barents approaches
  { box: [[68, 10], [75, 50]], tier: "world" }, // 북극: 노르웨이 북부·바렌츠해·무르만스크 (북동항로 서쪽 입구)
  { box: [[76, 8], [81, 32]], tier: "world" }, // 북극: 스발바르
  { box: [[60, 168], [68, 180]], tier: "world" }, // 북극: 베링해 서쪽·추코트카 (북동항로 동쪽 출구)
  { box: [[-5, -20], [18, 15]], tier: "world" }, // West Africa / Gulf of Guinea
  { box: [[-12, 25], [12, 50]], tier: "world" }, // East Africa / Indian Ocean west
  { box: [[-38, 10], [-18, 40]], tier: "world" }, // South Africa / Cape
  { box: [[12, 32], [32, 52]], tier: "world" }, // 중동·홍해
  { box: [[8, 65], [28, 90]], tier: "world" }, // India / Arabian Sea east
  { box: [[-5, 95], [12, 120]], tier: "world" }, // SE Asia / Malacca belt
  { box: [[20, 115], [42, 145]], tier: "world" }, // East Asia / NW Pacific
  { box: [[-40, 110], [-10, 155]], tier: "world" }, // Australia
  { box: [[-50, 160], [-32, 180]], tier: "world" }, // New Zealand
  { box: [[-40, -180], [-20, -160]], tier: "world" }, // South Pacific (dateline west)
  // —— 초크포인트 전용 — 초크포인트·지정학 우선 ——
  { box: [[44, 22], [56, 42]], tier: "chokepoint" }, // 동유럽·흑해
  { box: [[22, 118], [26, 121.5]], tier: "chokepoint" }, // 대만해협
  { box: [[6, 110], [12, 117]], tier: "chokepoint" }, // 남중국해 — 스프래틀리
  { box: [[19, 120], [22, 123]], tier: "chokepoint" }, // 바시해협
  { box: [[54.5, 9.5], [56.5, 13.5]], tier: "chokepoint" }, // 덴마크해협
  { box: [[59, 22], [60.5, 30.5]], tier: "chokepoint" }, // 핀란드만
  { box: [[41, 27], [47, 42]], tier: "chokepoint" }, // 흑해
  { box: [[64.3, -169], [66.5, -165]], tier: "chokepoint" }, // 베링 해협
  { box: [[66, -180], [72, -155]], tier: "chokepoint" }, // 추크치해
  { box: [[36.5, 47], [47, 55]], tier: "chokepoint" }, // 카스피해
  // —— 중동 — 초크포인트·지정학 우선 ——
  { box: [[23, 47], [31, 57]], tier: "chokepoint" }, // 페르시아만
  { box: [[22, 56], [27, 62]], tier: "chokepoint" }, // 호르무즈·오만만
  { box: [[8, 44], [16, 60]], tier: "chokepoint" }, // 아덴만·소코트라
  { box: [[30, 28], [37, 37]], tier: "chokepoint" }, // 동지중해·레반트
  // —— 남아시아 ——
  { box: [[18, 60], [25, 72]], tier: "world" }, // 파키스탄·구자라트 연안
  { box: [[5, 80], [22, 95]], tier: "world" }, // 벵골만
  { box: [[-5, 70], [8, 90]], tier: "world" }, // 스리랑카·인도양 북부
  // —— 동아시아·동북아 — 초크포인트·지정학 우선 ——
  { box: [[32, 119], [41, 127]], tier: "chokepoint" }, // 황해·발해·한반도 서해
  { box: [[33, 127], [46, 142]], tier: "chokepoint" }, // 동해(일본해)·대한해협
  { box: [[24, 120], [33, 132]], tier: "chokepoint" }, // 동중국해·난세이 제도
  { box: [[5, 118], [19, 128]], tier: "chokepoint" }, // 필리핀 해역
  // —— 북아시아(러시아 극동) ——
  { box: [[42, 130], [55, 142]], tier: "world" }, // 연해주·타타르 해협
  { box: [[45, 135], [60, 165]], tier: "world" }, // 오호츠크해
  { box: [[44, 155], [60, 170]], tier: "world" }, // 캄차카·쿠릴
  { box: [[55, 160], [66, 180]], tier: "world" }, // 서부 베링해
  // —— 북극해 ——
  { box: [[62, 0], [75, 45]], tier: "world" }, // 노르웨이해·바렌츠해
  { box: [[68, 45], [78, 90]], tier: "world" }, // 카라해·북동항로 서부
  { box: [[70, 90], [78, 180]], tier: "world" }, // 랍테프해·동시베리아해
  { box: [[68, -156], [76, -100]], tier: "world" }, // 보퍼트해·캐나다 북극
  { box: [[60, -45], [72, -10]], tier: "world" }, // 그린란드·아이슬란드
  { box: [[60, -80], [78, -45]], tier: "world" }, // 배핀만·데이비스 해협
  // —— 먼바다(대양 유역) ——
  { box: [[35, -55], [55, -15]], tier: "world" }, // 북대서양
  { box: [[-5, -45], [25, -20]], tier: "world" }, // 중부 대서양
  { box: [[-40, -30], [-15, 10]], tier: "world" }, // 남대서양
  { box: [[28, 150], [48, 180]], tier: "world" }, // 북서태평양 원양
  { box: [[28, -180], [48, -130]], tier: "world" }, // 북동태평양 원양
  { box: [[5, -175], [25, -120]], tier: "world" }, // 중부 태평양
  { box: [[-10, -120], [15, -85]], tier: "world" }, // 동태평양
  { box: [[-5, 130], [20, 175]], tier: "world" }, // 서태평양 적도
  { box: [[-30, 50], [0, 95]], tier: "world" }, // 중부 인도양
  { box: [[-45, 30], [-30, 110]], tier: "world" }, // 남인도양
  { box: [[-40, -160], [-10, -120]], tier: "world" }, // 남태평양 동부
  { box: [[15, -35], [35, -10]], tier: "world" }, // 아조레스·마데이라·카나리아 (북대서양 중부)
  { box: [[-30, 95], [-5, 130]], tier: "world" }, // 동인도양 (인도네시아·호주 서쪽)
];

/** 예전 이름 — aisstream 구독 시절의 평면 목록(문서·테스트 호환). */
export const AISSTREAM_BBOXES: AisBbox[] = AIS_AREAS.map((area) => area.box);

/** 상자 하나의 면적(제곱도). 경도가 날짜변경선을 넘는 상자는 폭을 360에서 접는다. */
export function bboxAreaDeg2(box: AisBbox): number {
  const latSpan = Math.abs(box[1][0] - box[0][0]);
  let lonSpan = Math.abs(box[1][1] - box[0][1]);
  if (lonSpan > 180) lonSpan = 360 - lonSpan;
  return latSpan * lonSpan;
}

export type AisAreaBatch = {
  tier: AisAreaTier;
  boxes: AisBbox[];
  areaDeg2: number;
};

/**
 * 면적 상한에 맞춰 상자를 띠로 자른다. 상한보다 큰 상자를 그냥 버리면 그 해역이 통째로
 * 빠지므로, 상한만큼씩 채우는 띠로 나눈다(마지막 띠만 작다). 반으로 계속 쪼개면
 * 조각이 커져 배치마다 빈자리가 남는다.
 */
export function splitBboxToCap(box: AisBbox, capDeg2: number): AisBbox[] {
  if (!Number.isFinite(capDeg2) || capDeg2 <= 0) return [box];
  const [[latMin, lonMin], [latMax, lonMax]] = box;
  const latSpan = Math.abs(latMax - latMin);
  let lonSpan = Math.abs(lonMax - lonMin);
  if (lonSpan > 180) lonSpan = 360 - lonSpan;
  if (latSpan * lonSpan <= capDeg2) return [box];
  if (latSpan === 0 || lonSpan === 0) return [box];

  const latSlices = Math.ceil(latSpan / (capDeg2 / lonSpan));
  const lonSlices = Math.ceil(lonSpan / (capDeg2 / latSpan));
  if (latSlices <= lonSlices) {
    const step = latSpan / latSlices;
    return Array.from({ length: latSlices }, (_, i) => {
      const from = latMin + step * i;
      const to = i === latSlices - 1 ? latMax : latMin + step * (i + 1);
      return [
        [Math.min(from, to), lonMin],
        [Math.max(from, to), lonMax],
      ] as AisBbox;
    });
  }
  const step = lonSpan / lonSlices;
  return Array.from({ length: lonSlices }, (_, i) => {
    const from = lonMin + step * i;
    const to = i === lonSlices - 1 ? lonMax : lonMin + step * (i + 1);
    return [
      [latMin, Math.min(from, to)],
      [latMax, Math.max(from, to)],
    ] as AisBbox;
  });
}

/** 큰 조각부터 빈 자리가 있는 첫 배치에 넣는다(first-fit decreasing). */
function firstFitDecreasing(boxes: AisBbox[], capDeg2: number): AisAreaBatch[] {
  const pieces = boxes
    .map((box) => ({ box, area: bboxAreaDeg2(box) }))
    .sort((a, b) => b.area - a.area);
  const batches: AisAreaBatch[] = [];
  for (const piece of pieces) {
    const target = batches.find((batch) => batch.areaDeg2 + piece.area <= capDeg2 + 1e-9);
    if (target) {
      target.boxes.push(piece.box);
      target.areaDeg2 += piece.area;
    } else {
      batches.push({ tier: "world", boxes: [piece.box], areaDeg2: piece.area });
    }
  }
  return batches;
}

/**
 * 상자를 면적 상한 안의 배치로 묶는다. core → chokepoint → world 순서다.
 * 한 배치의 boxes 총면적은 capDeg2 를 넘지 않는다(무제한이면 등급별로 한 배치).
 */
export function packAreaBatches(areas: AisArea[], capDeg2: number): AisAreaBatch[] {
  const batches: AisAreaBatch[] = [];
  for (const tier of ["core", "chokepoint", "world"] as const) {
    const pieces = areas
      .filter((area) => area.tier === tier)
      .flatMap((area) => splitBboxToCap(area.box, capDeg2));
    for (const batch of firstFitDecreasing(pieces, capDeg2)) {
      batches.push({ ...batch, tier });
    }
  }
  return batches;
}

export type AreaRunSelection = {
  /** 이번 회차에 부를 배치 (core → chokepoint → world) */
  selected: AisAreaBatch[];
  /** 전체 배치 수 */
  totalBatches: number;
  /** world 배치를 한 바퀴 도는 데 걸리는 회차 수 */
  runsPerSweep: number;
  /** 이번 회차가 world 배치를 모두 덮는지 */
  fullSweep: boolean;
};

/**
 * 회차마다 부를 배치를 고른다. core 는 매번 맨 먼저, chokepoint 는 자리만큼 돌아가며,
 * world 는 slot 을 옮겨 가며 조금씩. slot 은 10분 단위 시각에서 만든다 — 상태를 저장하지
 * 않아도 회차마다 다음 구역으로 넘어간다.
 */
export function selectAreaBatchesForRun(
  batches: AisAreaBatch[],
  options: { perRun: number; slot: number },
): AreaRunSelection {
  const perRun = Math.max(1, Math.floor(options.perRun));
  const total = batches.length;
  if (perRun >= total) {
    return { selected: [...batches], totalBatches: total, runsPerSweep: 1, fullSweep: true };
  }
  const slot = Math.floor(options.slot);
  const core = batches.filter((batch) => batch.tier === "core");
  const hot = batches.filter((batch) => batch.tier === "chokepoint");
  const world = batches.filter((batch) => batch.tier === "world");

  const selected: AisAreaBatch[] = core.slice(0, perRun);
  let remaining = perRun - selected.length;

  // world 배치가 남아 있으면 자리를 하나는 비워 둔다 — 초크포인트가 회차를 다 먹으면
  // 면적 상한이 작은 익명·개인 등급에서 먼바다가 영영 갱신되지 않는다.
  const worldReserve = world.length > 0 && remaining > 1 ? 1 : 0;
  const hotSlots = Math.min(hot.length, Math.max(0, remaining - worldReserve));
  if (hotSlots > 0) {
    // 자리보다 배치가 많으면 회차마다 시작점을 옮긴다 — 앞쪽 배치만 영원히 불리던 문제를 막는다
    const hotStart =
      hotSlots < hot.length ? (((slot * hotSlots) % hot.length) + hot.length) % hot.length : 0;
    for (let i = 0; i < hotSlots; i += 1) selected.push(hot[(hotStart + i) % hot.length]);
  }
  remaining = Math.max(0, perRun - selected.length);

  const fullSweep = world.length === 0 || remaining >= world.length;
  const stride = Math.max(1, Math.min(remaining, world.length));
  if (remaining > 0 && world.length > 0) {
    // 회차마다 stride 만큼 건너뛴 자리에서 시작한다 — 겹치지 않게 한 바퀴를 나눠 갖는다.
    const start = (((slot * stride) % world.length) + world.length) % world.length;
    for (let i = 0; i < remaining; i += 1) {
      selected.push(world[(start + i) % world.length]);
    }
  }
  const runsPerSweep = world.length === 0 ? 1 : Math.ceil(world.length / stride);
  return { selected, totalBatches: total, runsPerSweep, fullSweep };
}

