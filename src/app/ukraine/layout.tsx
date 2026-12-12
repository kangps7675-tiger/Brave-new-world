/** 문서형 화면: 지구본 셸의 `user-select: none`에서 빠져나온다(globals.css의 .doc-surface와 한 쌍) */
export default function UkraineLayout({ children }: { children: React.ReactNode }) {
  return <div className="doc-surface">{children}</div>;
}
