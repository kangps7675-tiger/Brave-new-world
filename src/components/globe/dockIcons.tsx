import type { ReactNode } from "react";

/** 독 아이콘. 24px 격자에 1.6px 선 하나로 그린 선 아이콘이고, 색은 부모의 글자색을 따른다 */
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width="22"
      height="22"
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
    <rect x="9" y="3" width="6" height="5" rx="1" />
    <rect x="3" y="16" width="6" height="5" rx="1" />
    <rect x="15" y="16" width="6" height="5" rx="1" />
    <path d="M12 8v4M6 16v-4h12v4" />
  </Svg>
);

/** 색인함: 책갈피 */
export const IndexIcon = (
  <Svg>
    <path d="M6 3h12v18l-6-4-6 4z" />
  </Svg>
);

/** 예측시장: 오르내리는 선 */
export const MarketIcon = (
  <Svg>
    <path d="M3 17l5-6 4 3 8-9" />
    <path d="M15 5h5v5" />
  </Svg>
);
