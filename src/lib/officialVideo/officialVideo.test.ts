import { describe, expect, it } from "vitest";
import { OFFICIAL_PUBLIC_DOMAIN_VIDEOS } from "@/data/officialPublicDomainVideos";
import {
  OFFICIAL_VIDEO_PAGE_HOSTS,
  OFFICIAL_VIDEO_MEDIA_HOSTS,
  OFFICIAL_VIDEO_THUMB_HOSTS,
  dvidsIdFromPageUrl,
  officialVideoDateLabel,
  officialVideoDurationLabel,
  parseOfficialVideo,
  parseOfficialVideoList,
  sanitizeOfficialVideoMediaUrl,
  sanitizeOfficialVideoPageUrl,
  sanitizeOfficialVideoPosterUrl,
  type OfficialVideo,
} from "@/lib/officialVideo/officialVideo";

const VALID: OfficialVideo = {
  provider: "dvids",
  dvidsId: "1034784",
  virin: "270101-D-D0477-1002",
  title: "CENTCOM Initiates Major Combat Operations Against Iran's IRGC",
  sourceUrl:
    "https://www.dvidshub.net/video/1034784/centcom-initiates-major-combat-operations-against-irans-islamic-revolutionary-guard-corps-irgc",
  videoUrl: "https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_112242959/DOD_112242959.mp4",
  posterUrl:
    "https://d1ldvf68ux039x.cloudfront.net/thumbs/frames/video/2701/1034784/DOD_112242959.0000001/1000w_q95.jpg",
  date: "2027-01-01",
  credit: "U.S. Central Command",
  license: "public-domain",
  durationSec: 60,
  locationReleased: false,
  locationLabel: "(UNDISCLOSED LOCATION)",
};

describe("officialVideo — DVIDS 공식 공개 영상 허용 목록", () => {
  it("허용 호스트는 DVIDS 원문·CDN·썸네일 세 곳만", () => {
    expect(OFFICIAL_VIDEO_PAGE_HOSTS).toEqual(["www.dvidshub.net", "dvidshub.net"]);
    expect(OFFICIAL_VIDEO_MEDIA_HOSTS).toEqual(["d34w7g4gy10iej.cloudfront.net"]);
    expect(OFFICIAL_VIDEO_THUMB_HOSTS).toEqual(["d1ldvf68ux039x.cloudfront.net"]);
  });

  it("DVIDS 원문·MP4·썸네일 주소만 통과한다", () => {
    expect(sanitizeOfficialVideoPageUrl(VALID.sourceUrl)).toBe(VALID.sourceUrl);
    expect(sanitizeOfficialVideoMediaUrl(VALID.videoUrl)).toBe(VALID.videoUrl);
    expect(sanitizeOfficialVideoPosterUrl(VALID.posterUrl)).toBe(VALID.posterUrl);
    expect(dvidsIdFromPageUrl(VALID.sourceUrl)).toBe("1034784");
  });

  it("허용 밖 호스트·http·자격증명·쿼리·경로 이탈은 버린다", () => {
    // 임의의 제3자 호스트·임베드는 받지 않는다
    expect(sanitizeOfficialVideoMediaUrl("https://evil.example/video/2701/DOD_1/DOD_1.mp4")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net.evil.example/video/2701/DOD_1/DOD_1.mp4")).toBeNull();
    expect(sanitizeOfficialVideoPageUrl("https://www.youtube.com/watch?v=abc")).toBeNull();
    expect(sanitizeOfficialVideoPageUrl("https://dvidshub.net.evil.example/video/1034784/x")).toBeNull();
    // http·자격증명·포트·쿼리
    expect(sanitizeOfficialVideoMediaUrl("http://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_1/DOD_1.mp4")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("https://user:pass@d34w7g4gy10iej.cloudfront.net/video/2701/DOD_1/DOD_1.mp4")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net:8443/video/2701/DOD_1/DOD_1.mp4")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl(`${VALID.videoUrl}?x=1`)).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net/video/2701/../../etc/passwd.mp4")).toBeNull();
    // MP4 가 아닌 것·다른 경로
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_1/DOD_1.m3u8")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net/other/DOD_1.mp4")).toBeNull();
    // javascript: 같은 것
    expect(sanitizeOfficialVideoMediaUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl(null)).toBeNull();
    // 공백·제어문자 (주소 안쪽에 들어 있으면 버린다)
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_%0a1/DOD_1.mp4")).toBeNull();
    expect(sanitizeOfficialVideoMediaUrl("https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_1/DOD_ 1.mp4")).toBeNull();
  });

  it("parseOfficialVideo — 라이선스·VIRIN·날짜·좌표 규칙을 어기면 null", () => {
    expect(parseOfficialVideo(VALID)).not.toBeNull();
    expect(parseOfficialVideo({ ...VALID, license: "cc-by" })).toBeNull();
    expect(parseOfficialVideo({ ...VALID, license: "official-youtube" })).toBeNull();
    expect(parseOfficialVideo({ ...VALID, provider: "youtube" })).toBeNull();
    expect(parseOfficialVideo({ ...VALID, virin: "VIRIN-001" })).toBeNull();
    expect(parseOfficialVideo({ ...VALID, date: "2027-13-40" })).toBeNull();
    expect(parseOfficialVideo({ ...VALID, date: "" })).toBeNull();
    // 원문 주소의 영상 번호와 메타 번호가 다르면 버린다
    expect(parseOfficialVideo({ ...VALID, dvidsId: "1034785" })).toBeNull();
    // 위치 미공개인데 좌표를 달면 버린다 — 지어낸 핀을 그리지 않는다
    expect(parseOfficialVideo({ ...VALID, locationReleased: false, lat: 26.6, lng: 56.3 })).toBeNull();
    // 위치 공개면 좌표 허용, 범위 밖은 버린다
    expect(parseOfficialVideo({ ...VALID, locationReleased: true, lat: 26.6, lng: 56.3 })).not.toBeNull();
    expect(parseOfficialVideo({ ...VALID, locationReleased: true, lat: 195, lng: 56.3 })).toBeNull();
    // 허용 밖 포스터 주소
    expect(parseOfficialVideo({ ...VALID, posterUrl: "https://evil.example/p.jpg" })).toBeNull();
    // 너무 긴 제목·빈 제목
    expect(parseOfficialVideo({ ...VALID, title: "" })).toBeNull();
    expect(parseOfficialVideo({ ...VALID, title: "x".repeat(241) })).toBeNull();
    // 원시 값
    expect(parseOfficialVideo(null)).toBeNull();
    expect(parseOfficialVideo("https://www.dvidshub.net/video/1034784/x")).toBeNull();
  });

  it("parseOfficialVideoList 는 검사 통과분만 남기고 중복 번호를 버린다", () => {
    const list = parseOfficialVideoList([
      VALID,
      { ...VALID, videoUrl: "https://evil.example/x.mp4" },
      { ...VALID, title: "Duplicate id" },
      null,
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]!.dvidsId).toBe("1034784");
    expect(parseOfficialVideoList("nope")).toEqual([]);
  });

  it("카탈로그 4건 모두 실제 DVIDS 공개 기록 형식을 갖추고 검사를 통과한다", () => {
    expect(OFFICIAL_PUBLIC_DOMAIN_VIDEOS).toHaveLength(4);
    for (const v of OFFICIAL_PUBLIC_DOMAIN_VIDEOS) {
      const parsed = parseOfficialVideo(v);
      expect(parsed, v.dvidsId).not.toBeNull();
      expect(parsed!.provider).toBe("dvids");
      expect(parsed!.license).toBe("public-domain");
      expect(parsed!.locationReleased).toBe(false);
      expect(parsed!.lat).toBeUndefined();
      expect(parsed!.date).toBe("2027-01-01");
      expect(parsed!.sourceUrl).toContain(`/video/${parsed!.dvidsId}/`);
      expect(parsed!.videoUrl).toMatch(/^https:\/\/d34w7g4gy10iej\.cloudfront\.net\/video\/\d{4}\/DOD_\d+\/DOD_\d+\.mp4$/);
      expect(parsed!.credit).toBe("U.S. Central Command");
    }
    // 영상 번호는 서로 다르다
    expect(new Set(OFFICIAL_PUBLIC_DOMAIN_VIDEOS.map((v) => v.dvidsId)).size).toBe(4);
  });

  it("날짜·길이 표기", () => {
    expect(officialVideoDateLabel("2027-01-01")).toBe("2027.01.01");
    expect(officialVideoDateLabel("bad")).toBe("");
    expect(officialVideoDurationLabel(60)).toBe("1:00");
    expect(officialVideoDurationLabel(28)).toBe("0:28");
    expect(officialVideoDurationLabel(undefined)).toBe("");
    expect(officialVideoDurationLabel(0)).toBe("");
  });
});
