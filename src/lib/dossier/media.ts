/**
 * 사건 파일의 사진·영상 칸.
 *
 * 원 게시물에 붙은 사진·영상만 "그 게시물의 것"이라고 적는다. 우리가 찾아 붙인 사진은
 * 화면에서도 현장 사진으로 읽히지 않게 따로 표시해야 하므로, 이 파일은 그 구분을 값으로 만든다.
 */

export type MediaSlot =
  | { kind: "video"; url: string; poster: string | null; external: null }
  /** 유튜브는 페이지 안에서 재생하지 않고 썸네일 + 원문 링크로 보여 준다(임베드는 막히는 경우가 많다). */
  | { kind: "youtube"; url: string; poster: string | null; external: string }
  | { kind: "photo"; url: string; poster: null; external: null };

/** 유튜브 주소에서 영상 id만 뽑는다. watch·youtu.be·embed·shorts를 모두 받는다. */
export function youtubeIdOf(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.replace(/^\//, "").split("/")[0];
    return id && /^[\w-]{6,}$/.test(id) ? id : null;
  }
  if (host !== "youtube.com" && host !== "m.youtube.com" && host !== "music.youtube.com") return null;
  if (url.pathname === "/watch") {
    const id = url.searchParams.get("v");
    return id && /^[\w-]{6,}$/.test(id) ? id : null;
  }
  const m = url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/);
  return m ? m[1]! : null;
}

export function youtubeThumbnail(id: string): string {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

/**
 * 원 게시물이 준 영상 주소를 칸에 맞게 바꾼다. 유튜브면 썸네일, 그 밖의 mp4면 그대로 재생한다.
 * http(s)가 아니면 영상 칸을 열지 않는다(주소를 우리가 만들지 않는다).
 */
export function mediaFromVideo(raw: string | null | undefined, poster: string | null = null): MediaSlot | null {
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  const yt = youtubeIdOf(raw);
  if (yt) return { kind: "youtube", url: raw, poster: youtubeThumbnail(yt), external: `https://www.youtube.com/watch?v=${yt}` };
  return { kind: "video", url: raw, poster, external: null };
}

export function mediaFromPhotos(photos: readonly string[]): MediaSlot | null {
  const first = photos.find((p) => /^https?:\/\//i.test(p));
  return first ? { kind: "photo", url: first, poster: null, external: null } : null;
}

/** 사진·영상 위에 붙는 출처·확인 딱지. 현장 확인이 안 된 것을 현장 사진처럼 보이게 두지 않는다. */
export type MediaCaption = {
  /** "원 게시물 사진 · Liveuamap · 12:38 UTC" 같은 한 줄 */
  label: string;
  /** 현장 확인이 되지 않았다는 경고. 원 게시물 사진이면 null. */
  warning: string | null;
  /** 권리·출처 표기 */
  credit: string | null;
};
