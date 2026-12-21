import { decodeHtmlEntities } from "@/lib/htmlEntities";
import type { DocKind, DocWeight, IssuerId } from "@/data/officialDocs";
import { classifyDocKind, weightOf } from "@/lib/officialDocs/classify";
import { agencyDocVerdict } from "@/lib/officialDocs/macroAgencies";
import { extractFeedMedia, type FeedMediaType } from "@/lib/officialDocs/media";
import { isPartyStatementRelevant } from "@/lib/officialDocs/partyStatements";

export type DocCandidate = {
  issuerId: IssuerId;
  title: string;
  url: string;
  /** YYYY-MM-DD, 읽지 못하면 null */
  publishedAt: string | null;
  kind: DocKind;
  weight: DocWeight;
  summary: string;
  /** 문서를 낸 기관(예: "Bureau of Industry and Security"). 모르면 없음. */
  agency?: string;
  /** 안보화된 주제 id(semiconductor·defense-industry…). 연방관보 읽기 함수가 붙인다. */
  topics?: string[];
  /** 발행처 피드가 직접 싣는 공식 사진·영상 주소(https만). 없으면 비어 있다. */
  mediaUrl?: string;
  mediaType?: FeedMediaType;
  mediaThumbUrl?: string;
  /** 수집원 규칙(작전·계약 필터)이 붙이는 추가 태그. 예: ticker:LMT, contract-usd:250000000 */
  tags?: string[];
  /** 교전국·당사자 피드로 들어온 문서의 진영(partyStatementFeeds.json). 당사자 피드가 아니면 없음 */
  partySide?: string;
};

function tag(block: string, name: string): string {
  const raw =
    block.match(new RegExp(`<${name}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${name}>`, "i")) ||
    block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
  if (!raw) return "";
  // CDATA 앞뒤에 줄바꿈·공백이 있으면 첫 정규식이 못 잡고 원문 안에 CDATA 껍데기가 남는다(국회예산정책처 피드)
  return decodeHtmlEntities(raw[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).trim();
}

function linkOf(block: string): string {
  const alt = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)?.[1];
  if (alt) return alt;
  const href = block.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1];
  return href ?? tag(block, "link");
}

/**
 * 피드 항목의 상대 주소를 절대 주소로 만든다(EIA 보도자료 피드는 `/pressroom/releases/press595.php` 꼴로 준다).
 * 기준은 피드 주소이고, 절대 주소는 그대로 둔다.
 */
function absoluteUrl(url: string, base?: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (!base) return url;
  try {
    return new URL(url, base).toString();
  } catch {
    return url;
  }
}

function isoDay(value: string): string | null {
  if (!value) return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString().slice(0, 10) : null;
}

/**
 * RSS·Atom을 후보로 바꾼다. 뉴스용 파서와 달리 제목을 자르지 않는다
 * ("Joint Statement - US and Japan" 같은 제목의 " - " 뒤를 매체명으로 오해하지 않는다).
 */
export function parseOfficialFeed(xml: string, issuerId: IssuerId, baseUrl?: string): DocCandidate[] {
  if (/^\s*<(!doctype\s+html|html)/i.test(xml)) return [];
  const blocks = Array.from(xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)).map((m) => m[1]);
  const entries = blocks.length > 0 ? blocks : Array.from(xml.matchAll(/<entry[\s>]([\s\S]*?)<\/entry>/gi)).map((m) => m[1]);
  const out: DocCandidate[] = [];
  for (const block of entries) {
    const title = tag(block, "title");
    const url = absoluteUrl(linkOf(block).trim(), baseUrl);
    if (!title || !/^https?:\/\//i.test(url)) continue;
    const kind = classifyDocKind(title);
    const media = extractFeedMedia(block);
    out.push({
      issuerId,
      title,
      url,
      publishedAt: isoDay(tag(block, "pubDate") || tag(block, "published") || tag(block, "updated")),
      kind,
      weight: weightOf(kind),
      summary: decodeHtmlEntities(
        (tag(block, "description") || tag(block, "summary")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
      ).trim().slice(0, 280),
      ...media,
    });
  }
  return out;
}

/**
 * 합의문·팩트시트·회담 요약·성명·조약만 남긴다. 연설·기자회견과 일반 보도자료는 --all일 때만.
 * 예외: 러시아 외무부는 사건이 생기면 보도자료("Press release on summoning the Ambassador of …")·대변인 브리핑·
 * 장관 발언으로 입장을 내므로, 러시아 문서는 종류와 상관없이 모두 남긴다.
 * 한국도 같다: 정책브리핑 RSS가 중단돼(2026-07-01) 외교부·국방부 보도자료 목록이 유일한 한국 수집원이고, 국문 제목은 분류기가 종류를 못 가른다.
 */
export function worthKeeping(row: DocCandidate): boolean {
  // 교전국·당사자 피드(러시아·중국·이란·후티·북한·이스라엘/헤즈볼라/하마스·우크라이나·쿠바·베네수엘라 국영·당 계열 매체 중계)는
  // 군사·외교·성명·대변인 브리핑 관련 글만 남긴다. 일상 기사는 버린다.
  if (row.partySide) return isPartyStatementRelevant(row.title, row.summary);
  // 거시 기관(연준·EIA·ECB·일본은행) 문서는 종류와 상관없이 이 기관 규칙으로만 가른다.
  // 통화정책 발표·연설은 분류기가 보도자료·발언으로 떨어뜨리는데, 그걸 버리면 금리·물가 근거가 통째로 사라진다.
  const macro = agencyDocVerdict(row);
  if (macro) return macro.keep;
  if (row.issuerId === "ru" || row.issuerId === "kr") return true;
  // 일본 방위성은 방위·북한 미사일 발표가 곧 정부 입장이라 모두 남긴다
  if (row.issuerId === "jp" && /(^|\.)mod\.go\.jp\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 중국 국방부 대변인 담화·답변과 외교부 정례 브리핑은 공식 입장이라 모두 남긴다(외교부 Top Stories는 기존 규칙 그대로 쓰이므로 같은 호스트의 다른 문서도 함께 남는다)
  if (row.issuerId === "cn" && /(^|\.)(mod|mfa|fmprc|mofcom)\.gov\.cn\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 인도 외교부 보도자료는 회담·방문·성명이 대부분이라 모두 남긴다
  if (row.issuerId === "in" && /(^|\.)mea\.gov\.in\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 호주 외교장관·국방부 보도자료는 성명·회담·제재 발표가 대부분이라 모두 남긴다
  if (row.issuerId === "au" && /(^|\.)(foreignminister|defence)\.gov\.au\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 이란 대통령실 소식은 대통령의 회담·성명이고, 국영통신 IRNA는 이란 정부 입장을 전하는 당사자 매체라 모두 남긴다(라벨에 국영 매체임을 표시)
  if (row.issuerId === "ir" && /(^|\.)(president\.ir|en\.irna\.ir)\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 조선중앙통신(KCNA)은 북한 당·정부의 공식 발표 창구라 영문 목록의 기사를 모두 남긴다
  if (row.issuerId === "kp" && /(^|\.)kcna\.kp\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 사우디 외교부 성명·소식은 장관 면담·공동선언·성명이 대부분이라 모두 남긴다
  if (row.issuerId === "sa" && /(^|\.)mofa\.gov\.sa\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 파키스탄 외교부 보도자료는 성명·방문 안내·대변인 브리핑이라 모두 남긴다
  if (row.issuerId === "pk" && /(^|\.)mofa\.gov\.pk\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 카타르 외교부 성명·소식은 총리 겸 외교장관의 중재·면담과 규탄 성명이라 모두 남긴다
  if (row.issuerId === "qa" && /(^|\.)mofa\.gov\.qa\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 우크라이나 외교부 소식은 장관 회담·통화·성명이라 모두 남긴다
  if (row.issuerId === "ua" && /(^|\.)mfa\.gov\.ua\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 라트비아·핀란드·몰도바 외교부 소식은 장관 회담·성명·제재 발표라 모두 남긴다
  if (row.issuerId === "lv" && /(^|\.)mfa\.gov\.lv\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  if (row.issuerId === "fi" && /(^|\.)um\.fi\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  if (row.issuerId === "md" && /(^|\.)mfa\.gov\.md\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 폴란드 외교부·국방부 소식은 장관 회담·성명·군 배치 발표라 모두 남긴다
  if (row.issuerId === "pl" && /(^|\.)gov\.pl\/web\/(diplomacy|national-defence)\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 대만: 국방부(중국 군 활동 일일 발표·보도자료)와 총통부는 속보 근거로 직접적이라 모두 남긴다(외교부는 기존 규칙)
  if (row.issuerId === "tw" && /(^|\.)(mnd\.gov\.tw|president\.gov\.tw)\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // 유엔 프레스(press.un.org)의 안보리 회의 보도와 사무총장 성명은 기구의 공식 기록이라 모두 남긴다.
  // 제목이 대개 보도문 모양이라 분류기가 press-release로 떨어뜨리는데, 그걸 버리면 안보리 기록이 통째로 사라진다.
  if (row.issuerId === "un" && /(^|\.)(press\.un\.org|news\.un\.org)\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  // IMO 보도브리핑(이사회 결정·성명·조사 발표)도 기구의 공식 입장이라 모두 남긴다.
  if (row.issuerId === "imo" && /(^|\.)imo\.org\//i.test(row.url.replace(/^https?:\/\//, ""))) return true;
  return row.kind !== "remarks" && row.kind !== "press-release";
}
