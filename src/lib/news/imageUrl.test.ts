import { describe, expect, it } from "vitest";
import { articleImageRejection, isPlausibleArticleImageUrl } from "@/lib/news/imageUrl";

describe("기사 사진 주소인가", () => {
  it("언론사 CDN의 실제 기사 사진은 통과시킨다", () => {
    const photos = [
      "https://www.reuters.com/resizer/v2/ABCDEF123.jpg?auth=abc",
      "https://ichef.bbci.co.uk/news/1024/branded_news/1A2B/production/_130000000_gettyimages-1234.jpg",
      "https://media.cnn.com/api/v1/images/stellar/prod/250101120000-gettyimages-1234567890.jpg",
      "https://dims.apnews.com/dims4/default/abc/2147483647/strip/true/crop/3000x2000+0+0/resize/1440x960!/quality/90/?url=https%3A%2F%2Fassets.apnews.com%2F1a.jpg",
      "https://www.aljazeera.com/wp-content/uploads/2026/01/AP260101123456.jpg?resize=1200%2C630",
      "https://i.guim.co.uk/img/media/abc/0_0_3000_1800/master/3000.jpg?width=1200",
      "https://cdn.example.org/image/abc123",
      "https://static.example.org/2026/12/11/drone-strike-odesa-port.webp",
      "https://img.example.org/pixel-9-review.jpg",
      "https://img.example.org/brandenburg-gate.jpg",
    ];
    for (const url of photos) {
      expect(articleImageRejection(url), url).toBeNull();
      expect(isPlausibleArticleImageUrl(url), url).toBe(true);
    }
  });

  it("로고·아이콘·벡터 파일은 사진이 아니다", () => {
    const rejected = [
      "https://www.example.com/logo.png",
      "https://www.example.com/assets/img/site-logo.png",
      "https://www.example.com/logos/reuters.png",
      "https://www.example.com/favicon.ico",
      "https://www.example.com/static/icon-192.png",
      "https://www.example.com/sprite/flags.png",
      "https://www.example.com/og-default.jpg",
      "https://www.example.com/img/default-image.png",
      "https://www.example.com/img/noimage.png",
      "https://www.example.com/brand/wordmark.png",
      "https://www.example.com/wp-content/themes/theme/assets/header.png",
      "https://www.example.com/chart.svg",
      "https://news.google.com/favicon.ico",
    ];
    for (const url of rejected) {
      expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    }
    expect(articleImageRejection("https://www.example.com/chart.svg")).toBe("vector");
  });

  it("워터마크가 박힌 스톡·에이전시 미리보기는 싣지 않는다", () => {
    const rejected = [
      "https://media.gettyimages.com/id/1234567890/photo/ukraine-soldier.jpg?s=612x612&w=gi",
      "https://image.shutterstock.com/image-photo/odesa-port-260nw-1234567.jpg",
      "https://c8.alamy.com/comp/2ABC123/odesa-port-2ABC123.jpg",
      "https://st.depositphotos.com/1001/1234/i/600/depositphotos_1234-stock-photo.jpg",
      "https://thumbs.dreamstime.com/z/odesa-1234.jpg",
      "https://previews.123rf.com/images/abc/abc123/odesa.jpg",
      "https://static.vecteezy.com/system/resources/thumbnails/1234.jpg",
      "https://stock.adobe.com/images/odesa/1234",
      "https://as1.ftcdn.net/v2/jpg/01/23/45/1000_F_1234.jpg",
      "https://www.rexfeatures.com/set/1234abc.jpg",
      "https://www.splashnews.com/images/1234.jpg",
      "https://cdnsp.zumapress.com/us/2026/01/01/1234.jpg",
      "https://imagery.example.com/photo.jpg?watermark=1",
      "https://imagery.example.com/preview-wm/1234.jpg",
      "https://imagery.example.com/comp-image/1234.jpg",
      "https://imagery.example.com/photo.jpg?wm=1",
    ];
    for (const url of rejected) {
      expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    }
    expect(articleImageRejection("https://media.gettyimages.com/id/123/photo/x.jpg")).toBe("stock-agency");
    expect(articleImageRejection("https://imagery.example.com/photo.jpg?wm=1")).toBe("watermark");
  });

  it("추적 픽셀·스페이서·플레이스홀더는 싣지 않는다", () => {
    const rejected = [
      "https://www.example.com/img/1x1.gif",
      "https://www.example.com/pixel.gif",
      "https://www.example.com/spacer.png",
      "https://www.example.com/tracking/open.gif",
      "https://www.facebook.com/tr?id=123&ev=PageView",
      "https://placehold.co/1200x630",
      "https://via.placeholder.com/1200x630.png",
      "https://picsum.photos/1200/630",
    ];
    for (const url of rejected) {
      expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    }
  });

  it("그림이 아닌 첨부(음성·문서)는 사진이 아니다", () => {
    for (const url of ["https://ex.com/podcast.mp3", "https://ex.com/briefing.pdf", "https://ex.com/feed.xml"]) {
      expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    }
  });

  it("http(s)가 아니거나 호스트를 읽을 수 없으면 싣지 않는다", () => {
    for (const url of ["", "data:image/png;base64,AAAA", "javascript:alert(1)", "not a url", "/relative/photo.jpg", "http://localhost:3000/a.jpg"]) {
      expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    }
    expect(isPlausibleArticleImageUrl("//cdn.example.org/a.jpg")).toBe(true);
  });

  it("작성자 얼굴·광고·피드 추적 이미지·이모지는 사진이 아니다", () => {
    const rejected = [
      "https://www.example.com/wp-content/uploads/authors/jane-doe.jpg",
      "https://www.example.com/img/headshots/jane.jpg",
      "https://www.example.com/img/jane-headshot.jpg",
      "https://www.example.com/uploads/byline/jane.png",
      "https://www.example.com/ads/summer-sale.jpg",
      "https://www.example.com/promo/top-banner.jpg",
      "https://feeds.feedburner.com/~ff/ExampleFeed?d=yIl2AUoC8zA",
      "https://feedproxy.google.com/~r/Example/~4/abc",
      "https://pixel.wp.com/b.gif?v=wpcom",
      "https://secure.gravatar.com/avatar/abc?s=96",
      "https://s.w.org/images/core/emoji/14.0.0/72x72/1f600.png",
      "https://images.taboola.com/taboola/image/fetch/abc.jpg",
      "https://tpc.googlesyndication.com/simgad/123",
    ];
    for (const url of rejected) expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    expect(articleImageRejection("https://feeds.feedburner.com/~ff/X")).toBe("ad-or-tracker");
  });

  it("주소에 작은 크기가 박힌 썸네일은 사진이 아니다", () => {
    const rejected = [
      "https://www.example.com/wp-content/uploads/2026/12/odesa-150x150.jpg",
      "https://www.example.com/wp-content/uploads/2026/12/odesa-100x100.jpg",
      "https://cdn.example.com/photo.jpg?w=100",
      "https://cdn.example.com/photo.jpg?width=120&height=80",
      "https://cdn.example.com/thumbs/100x100/photo.jpg",
      "https://cdn.example.com/photo.jpg?resize=120%2C80",
      "https://cdn.example.com/photo.jpg?w=1200&h=90",
    ];
    for (const url of rejected) expect(isPlausibleArticleImageUrl(url), url).toBe(false);
    expect(articleImageRejection("https://www.example.com/up/odesa-150x150.jpg")).toBe("too-small");
  });

  it("광고 규격과 띠 모양(가로세로 4배 넘는 그림)은 사진이 아니다", () => {
    expect(articleImageRejection("https://cdn.example.com/up/promo-728x90.png")).toBe("ad-size");
    expect(articleImageRejection("https://cdn.example.com/up/odesa-728x90.jpg")).toBe("ad-size");
    expect(articleImageRejection("https://cdn.example.com/photo.jpg?w=300&h=250")).toBe("ad-size");
    expect(articleImageRejection("https://cdn.example.com/photo.jpg?w=1600&h=300")).toBe("banner-shape");
  });

  it("큰 크기가 박힌 정상 사진은 통과한다", () => {
    const photos = [
      "https://www.example.com/wp-content/uploads/2026/12/odesa-1024x683.jpg",
      "https://cdn.example.com/photo.jpg?w=1200&h=630",
      "https://www.aljazeera.com/wp-content/uploads/2026/01/AP.jpg?resize=1200%2C630",
      "https://i.guim.co.uk/img/media/abc/0_0_3000_1800/master/3000.jpg?width=620&quality=85",
      "https://dims.apnews.com/dims4/default/abc/2147483647/strip/true/crop/3000x2000+0+0/resize/1440x960!/quality/90/?url=https%3A%2F%2Fassets.apnews.com%2F1a.jpg",
      "https://cdn.example.com/photo.jpg?w=800",
    ];
    for (const url of photos) expect(articleImageRejection(url), url).toBeNull();
  });
});
