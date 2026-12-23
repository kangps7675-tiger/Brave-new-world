import type { ReactNode } from "react";

/** 독 아이콘. 24px 격자에 1.6px 선 하나로 그린 선 아이콘이고, 색은 부모의 글자색을 따른다 */
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** 속보: 번개 */
export const FlashIcon = (
  <Svg>
    <path d="M13 2.5L4.5 13.5H11L10 21.5l8.5-11H12z" />
  </Svg>
);

/** 항로: 닻 */
export const RouteIcon = (
  <Svg>
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7v13M8 11h8M5 14a7 7 0 0 0 14 0" />
  </Svg>
);

/** 심층 보고: 문서 */
export const ReportIcon = (
  <Svg>
    <path d="M7 3h7l4 4v14H7z" />
    <path d="M14 3v4h4M10 12h5M10 16h5" />
  </Svg>
);

/** 조직도: 위 하나, 아래 둘이 이어진 칸 */
export const OrgIcon = (
  <Svg>
    <rect x="9" y="3" width="6" height="5" />
    <rect x="3" y="16" width="6" height="5" />
    <rect x="15" y="16" width="6" height="5" />
    <path d="M12 8v4M6 16v-4h12v4" />
  </Svg>
);

/** 색인함: 덮인 보관함 */
export const IndexIcon = (
  <Svg>
    <rect x="3" y="4" width="18" height="4" />
    <path d="M5 8v12h14V8M9 12h6" />
  </Svg>
);

/** 전쟁사: 펼친 책과 책갈피처럼 꽂힌 검 — 과거 사례를 견주는 색인 */
export const WarHistoryIcon = (
  <Svg>
    <path d="M12 5.5c-2.4-1.3-5.2-1.5-8-0.8v13c2.8-0.7 5.6-0.5 8 0.8 2.4-1.3 5.2-1.5 8-0.8v-13c-2.8-0.7-5.6-0.5-8 0.8z" />
    <path d="M12 5.5v13" />
    <path d="M19.5 2.5l-3.8 8.2" />
    <path d="M14.7 10.4l2.4 1.1" />
  </Svg>
);

/** 첩보전: 눈 — 서로를 지켜보는 세 진영 */
export const EspionageIcon = (
  <Svg>
    <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M12 2.5v2M12 19.5v2" />
  </Svg>
);

/** 예측시장: 오르내리는 선 */
export const MarketIcon = (
  <Svg>
    <path d="M3 17l5-6 4 3 8-9" />
    <path d="M15 5h5v5" />
  </Svg>
);

/** 선행 적중 기록: 초시계 — 신호가 뉴스보다 얼마나 먼저였는지 재는 시계 */
export const TrackIcon = (
  <Svg>
    <circle cx="12" cy="13" r="7.5" />
    <path d="M12 9.5V13l2.6 1.6" />
    <path d="M9.5 2.5h5" />
    <path d="M12 2.5v3" />
  </Svg>
);

/** 중·러·이·북 감시: 방사선 표시가 있는 감시판 */
export const CrinkWatchIcon = (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="1.6" />
    <path d="M12 10.4V5.2M10.6 12.9l-4.4 2.7M13.4 12.9l4.4 2.7" />
  </Svg>
);
