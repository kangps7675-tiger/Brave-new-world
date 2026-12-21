-- 0067: 공식 피드가 직접 싣는 사진·영상 주소(media_url, media_type, media_thumb_url)
-- 발행처 피드의 enclosure·media:content·media:thumbnail·Atom enclosure에서 읽은 https 주소만 저장한다.
ALTER TABLE official_doc_feed ADD COLUMN media_url TEXT NOT NULL DEFAULT '';
ALTER TABLE official_doc_feed ADD COLUMN media_type TEXT NOT NULL DEFAULT '';
ALTER TABLE official_doc_feed ADD COLUMN media_thumb_url TEXT NOT NULL DEFAULT '';
