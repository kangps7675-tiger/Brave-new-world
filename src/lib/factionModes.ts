/**
 * 지구본 진영 모드 — 두 갈래로 분리한다(2026-12-21).
 *
 * ① `west`  서방 / 반서방 — **대항 구도**. NATO·동맹군과 CRINK 반서방이 정면으로
 *    맞서고 억제하는 구도다. 기존 진영 블록 음영(NATO·AUKUS·QUAD·CRINK·CSTO·양자조약)과
 *    CRINK 축 허브·위성국 면이 이 모드에 속한다.
 * ② `swing` 스윙 및 브릭스 — **실리·줄타기 한 묶음**. 어느 한쪽 진영의 편이 아니라
 *    제재 참여/우회, 결제 통화, 해협·원자재, 양다리 방산으로 캐스팅보트를 쥔
 *    비동맹·BRICS+ 핵심국 묶음이다(인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트).
 *    국토 면은 앰버/골드(#f59e0b) 계열로 따로 칠해 서방/반서방 색과 섞지 않는다.
 *
 * 두 모드는 서로 배타적이다 — 한쪽을 켜면 다른 쪽 국토 면은 내려간다.
 * 마스터 스위치(`showFactionColors`)를 끄면 두 모드 모두 국토 면을 숨긴다.
 */
export type FactionMode = "west" | "swing";

export const FACTION_MODES: readonly FactionMode[] = ["west", "swing"] as const;

export const DEFAULT_FACTION_MODE: FactionMode = "west";

/** 저장값·외부 입력을 두 모드 가운데 하나로 좁힌다 — 모르는 값은 기존 서방/반서방으로 */
export function parseFactionMode(value: unknown): FactionMode {
  return value === "swing" ? "swing" : "west";
}

export type FactionModeMeta = {
  id: FactionMode;
  /** 세그먼트 버튼 라벨 */
  ko: string;
  en: string;
  /** 좁은 자리(패널 행·표 등)에서 쓰는 짧은 이름 */
  shortKo: string;
  shortEn: string;
  /** 버튼에 마우스를 올렸을 때·스크린리더가 읽는 한 줄 — 대조 성격을 담는다 */
  hintKo: string;
  hintEn: string;
  /** 지구본 아래 범례 한 줄 — 대항 구도 vs 실리 한 묶음 */
  legendKo: string;
  legendEn: string;
  /** 레이어 패널 항목 설명 */
  panelKo: string;
  panelEn: string;
};

export const FACTION_MODE_META: Record<FactionMode, FactionModeMeta> = {
  west: {
    id: "west",
    ko: "서방 / 반서방",
    en: "West / Anti-West",
    shortKo: "서방/반서방",
    shortEn: "West/Anti-W",
    hintKo:
      "진영 모드 ① 서방 / 반서방 — 대항 구도: NATO·동맹 vs CRINK의 정면 충돌·억제 (파랑·보라 vs 빨강 국토 음영)",
    hintEn:
      "Faction mode ① West / Anti-West — adversarial blocs: NATO & allies vs CRINK (blue/purple vs red fills)",
    legendKo:
      "진영 모드 ① 서방 / 반서방 — 대항 구도: NATO·동맹 vs CRINK 정면 충돌·억제 (파랑·보라 vs 빨강 국토)",
    legendEn:
      "Faction mode ① West / Anti-West — adversarial blocs: NATO & allies vs CRINK (blue/purple vs red fills)",
    panelKo:
      "대항 구도 — NATO·AUKUS·QUAD·동맹 vs 반서방·CRINK 정면 충돌·억제 국토 음영",
    panelEn:
      "Adversarial blocs — NATO, AUKUS, QUAD and treaty allies vs CRINK (red) fills",
  },
  swing: {
    id: "swing",
    ko: "스윙 및 브릭스",
    en: "Swing · BRICS+",
    shortKo: "스윙·브릭스",
    shortEn: "Swing·BRICS",
    hintKo:
      "진영 모드 ② 스윙 및 브릭스 — 어느 편도 아닌 실리·줄타기 한 묶음: 제재 우회·결제 통화·해협·원자재 캐스팅보트 (앰버·골드 국토, 클릭 시 상세 카드)",
    hintEn:
      "Faction mode ② Swing · BRICS+ — one hedging basket: sanctions workarounds, payment currencies, chokepoint and resource swing votes (amber/gold fill, click for card)",
    legendKo:
      "진영 모드 ② 스윙 및 브릭스 — 실리·줄타기 한 묶음: 비동맹·BRICS+ 캐스팅보트, 제재 우회·해협·원자재 (앰버·골드 국토)",
    legendEn:
      "Faction mode ② Swing · BRICS+ — one hedging basket: non-aligned & BRICS+ swing votes, sanctions workarounds, chokepoints and resources (amber/gold fill)",
    panelKo:
      "실리·줄타기 한 묶음 — 인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트: 제재 우회·결제 통화·해협·원자재·양다리 방산 캐스팅보트",
    panelEn:
      "One hedging basket — India, Saudi Arabia, UAE, Türkiye, Brazil, Indonesia, South Africa, Egypt: sanctions workarounds, payment currencies, chokepoints, resources and two-way defence ties",
  },
};

/** 두 모드를 항상 이 순서로 보여 준다(세그먼트·목록 공용) */
export function factionModeOptions(): FactionModeMeta[] {
  return FACTION_MODES.map((id) => FACTION_MODE_META[id]);
}
