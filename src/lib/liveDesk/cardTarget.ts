/**
 * 실시간 속보 카드에서 원문으로 가는 주소.
 *
 * 카드 본문을 누르면 앱 안 사건 파일(`ParchmentDossier`)이 열린다 — 목록에서 나가지 않는다.
 * 기자·연구자가 원문을 바로 열 길은 카드 위의 작은 `↗` 하나로 남긴다.
 * 그 아이콘이 어디로 가는지가 여기 한 곳에 있다(화면에서 주소를 고르지 않는다).
 *
 * 순서: 라이브유에이맵 원 게시물(`liveua.sourceUrl`) → 카드 자체의 `url`.
 * http(s)가 아닌 주소(상대 경로·mailto·javascript)는 열지 않는다.
 */

const HTTP = /^https?:\/\//i;

type OriginalUrlSource = {
  url?: string | null;
  liveua?: { sourceUrl?: string | null } | null;
};

export function deskCardOriginalUrl(item: OriginalUrlSource): string | null {
  for (const raw of [item.liveua?.sourceUrl, item.url]) {
    const href = (raw ?? "").trim();
    if (HTTP.test(href)) return href;
  }
  return null;
}
