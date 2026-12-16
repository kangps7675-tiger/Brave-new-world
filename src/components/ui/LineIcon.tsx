import type { ReactNode } from "react";

/**
 * 화면 곳곳의 이모지를 대신하는 선 아이콘. 24px 격자, 1.6px 선, 색은 부모 글자색을 따른다.
 * 새 단추에 이모지를 쓰지 않고 여기서 이름으로 고른다(CLAUDE.md 「UI 슬롭」).
 */
const PATHS = {
  news: (
    <>
      <path d="M5 4h11v16H7a2 2 0 0 1-2-2z" />
      <path d="M16 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h5" />
    </>
  ),
  trend: (
    <>
      <path d="M3 17l5-6 4 3 8-9" />
      <path d="M15 5h5v5" />
    </>
  ),
  play: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M10 9.5v5l4.5-2.5z" />
    </>
  ),
  anchor: (
    <>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v13M8 11h8M5 14a7 7 0 0 0 14 0" />
    </>
  ),
  record: <circle cx="12" cy="12" r="6" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  share: (
    <>
      <path d="M12 15V4M8 8l4-4 4 4" />
      <path d="M5 13v6h14v-6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  books: (
    <>
      <path d="M5 4h4v16H5zM11 4h4v16h-4z" />
      <path d="M17 6l3.5 1-3.5 13-3.5-1" />
    </>
  ),
  document: (
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4M10 12h5M10 16h5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type LineIconName = keyof typeof PATHS;

export function LineIcon({ name, size = 16 }: { name: LineIconName; size?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {PATHS[name]}
    </svg>
  );
}
