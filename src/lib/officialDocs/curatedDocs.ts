/**
 * 과거 핵심 외교문서·조약·협정·팩트시트 큐레이션.
 *
 * 수집 피드(RSS·목록 페이지)는 최근 글만 물어 오므로, 지금도 서 있는 규범인데 몇십 년 전에 맺어진
 * 조약(유엔해양법협약·몽트뢰 협약·한미상호방위조약…)은 `official_doc_feed`에 들어오지 않는다.
 * 여기 목록은 그 빈 자리를 메우는 **손으로 고른 문서**다. 화면·메일의 「과거 근거 · N년 전」 슬롯은
 * 이 문서들을 최근 소식과 같은 규칙(`matchPolled`·`briefForEmail`)으로 고른다.
 *
 * 지키는 것
 *  - `url`은 발행 기관의 원문 페이지, `pdfUrl`은 그 기관이 올린 PDF 원문 주소다. 둘은 다른 칸이고, 둘 다
 *    실제로 열려서 200을 받은 주소만 넣는다(확인일은 verifiedAt). 추측·조합한 주소는 넣지 않는다.
 *  - `publishedAt`은 그 문서가 세상에 선 날(서명·채택일)이다. 그래야 「N년 전」이 사실과 맞는다.
 *  - `tags`는 수집분과 같은 형식이다: 희귀 지명 id(hormuz, bab…)와 `topic:<id>`(federalRegister.ts의 주제).
 *    이 태그가 오늘 속보·기사와 겹칠 때만 오래된 문서가 배경으로 붙는다(아무 옛 문서나 붙이지 않는다).
 *  - 요약은 우리가 쓴 것이고, 사실만 적는다. 조문 해석이나 전망은 쓰지 않는다.
 *
 * 이 목록은 `drizzle/0047_seed_key_diplomatic_treaties.sql`(생성물)과 1:1로 같아야 한다 —
 * `npm run docs:curated:sql`로 다시 만들고, `curatedDocs.test.ts`가 어긋남을 잡는다.
 */

/** 이 목록으로 넣은 행의 `feed` 값. 수집 피드와 구분해 보존 정리(RETENTION)에서 지우지 않는다. */
export const CURATED_DOC_FEED = "과거 조약·협정 원문(큐레이션)";

/** 원문 PDF 주소가 따로 없는 문서는 빈 문자열. */
export type CuratedDoc = {
  /** `official_doc_feed.id` — 원문 페이지 주소의 SHA-1 앞 20자(수집분과 같은 규칙) */
  id: string;
  issuerId: string;
  kind: "treaty" | "factsheet";
  weight: "agreed" | "unilateral";
  /** 한국어 제목 — 화면 기본값 */
  title: string;
  titleKo: string;
  titleEn: string;
  /** 서명·채택일(YYYY-MM-DD) */
  publishedAt: string;
  /** 발행 기관의 원문 페이지(검증된 주소) */
  url: string;
  /** 발행 기관이 올린 원문 PDF(검증된 주소). 없으면 "" */
  pdfUrl: string;
  /** 한국어 요약(사실만) */
  summary: string;
  summaryEn: string;
  tags: string;
  /** 문서를 낸 기관 */
  agency: string;
  /** 주소를 마지막으로 열어 확인한 날(YYYY-MM-DD) */
  verifiedAt: string;
};

const CHECKED = "2026-12-07";

export const CURATED_DOCS: readonly CuratedDoc[] = [
  {
    id: "308524e3ac2d04346fa8",
    issuerId: "us",
    kind: "treaty",
    weight: "agreed",
    title: "신전략무기감축조약(New START) — 전략공격무기의 추가 감축·제한 조치",
    titleKo: "신전략무기감축조약(New START) — 전략공격무기의 추가 감축·제한 조치",
    titleEn: "New START Treaty — Measures for the Further Reduction and Limitation of Strategic Offensive Arms",
    publishedAt: "2010-04-08",
    url: "https://www.state.gov/new-start-treaty",
    pdfUrl: "https://2009-2017.state.gov/documents/organization/140035.pdf",
    summary:
      "2010년 4월 8일 프라하에서 미국과 러시아가 서명하고 2011년 2월 5일 발효한 전략무기 감축 조약. 배치 ICBM·SLBM·중량폭격기를 700기, 배치 핵탄두를 1,550기, 발사대·폭격기를 800기로 제한하고 반기 데이터 교환과 현장 검증을 의무화했다. 2021년 2월 2026년 2월 4일까지 연장됐고, 러시아는 2023년 2월 이행 중단을 선언했다.",
    summaryEn:
      "Signed in Prague on 8 April 2010 and in force from 5 February 2011, the treaty caps deployed ICBMs, SLBMs and heavy bombers at 700, deployed warheads at 1,550 and launchers at 800, with twice-yearly data exchanges and on-site verification. It was extended in February 2021 to 4 February 2026; Russia announced in February 2023 that it would stop implementing it.",
    tags: "topic:defense-industry",
    agency: "U.S. Department of State",
    verifiedAt: CHECKED,
  },
  {
    id: "0b9dd99406c419965bb1",
    issuerId: "us",
    kind: "factsheet",
    weight: "unilateral",
    title: "미국 뉴스타트 집계 수치 팩트시트 (2023년 5월 12일)",
    titleKo: "미국 뉴스타트 집계 수치 팩트시트 (2023년 5월 12일)",
    titleEn: "U.S. New START Treaty Aggregate Numbers of Strategic Offensive Arms — Fact Sheet, May 12, 2023",
    publishedAt: "2023-05-12",
    url: "https://www.state.gov/new-start-treaty-aggregate-numbers-of-strategic-offensive-arms-5",
    pdfUrl:
      "https://www.state.gov/wp-content/uploads/2023/05/05-11-2023-FINAL-May-2023-NST-DATA-FACTSHEET-no-clear-page.pdf",
    summary:
      "미 국무부 군비통제·검증·준수국이 2023년 5월 12일 낸 팩트시트. 러시아가 뉴스타트 데이터 교환을 이행하지 않자 미국이 2023년 3월 1일 기준 집계를 자발적으로 공개했다. 배치 발사체 662기, 배치 핵탄두 1,419기, 발사대·폭격기 800기이고 러시아 수치는 '제공 없음'으로 적혀 있다.",
    summaryEn:
      "Fact sheet issued by the State Department's Bureau of Arms Control, Verification and Compliance on 12 May 2023. After Russia stopped providing data, the United States released its own aggregate numbers as of 1 March 2023: 662 deployed delivery vehicles, 1,419 deployed warheads and 800 launchers; Russia's figures are marked 'not provided'.",
    tags: "topic:defense-industry",
    agency: "Bureau of Arms Control, Verification and Compliance",
    verifiedAt: CHECKED,
  },
  {
    id: "b367c5835a666e792533",
    issuerId: "un",
    kind: "treaty",
    weight: "agreed",
    title: "핵확산금지조약(NPT)",
    titleKo: "핵확산금지조약(NPT)",
    titleEn: "Treaty on the Non-Proliferation of Nuclear Weapons (NPT)",
    publishedAt: "1968-07-01",
    url: "https://disarmament.unoda.org/en/our-work/weapons-mass-destruction/nuclear-weapons/treaty-non-proliferation-nuclear-weapons",
    pdfUrl: "https://treaties.un.org/doc/Publication/UNTS/Volume%20729/volume-729-I-10485-English.pdf",
    summary:
      "1968년 7월 1일 런던·모스크바·워싱턴에서 서명이 열리고 1970년 3월 5일 발효한 핵확산금지조약. 핵무기 보유국은 핵무기 이전을, 비보유국은 획득을 금지하고(제1·2조), IAEA 안전조치를 의무화하며(제3조), 평화적 이용(제4조)과 핵군축 협상(제6조)을 함께 규정한다. 1995년 무기한 연장됐다.",
    summaryEn:
      "Opened for signature in London, Moscow and Washington on 1 July 1968 and in force from 5 March 1970. Nuclear-weapon states undertake not to transfer nuclear weapons and non-nuclear states not to acquire them (Articles I-II), IAEA safeguards are required (Article III), and peaceful use (Article IV) and disarmament negotiations (Article VI) sit alongside. Extended indefinitely in 1995.",
    tags: "topic:defense-industry",
    agency: "UN Office for Disarmament Affairs",
    verifiedAt: CHECKED,
  },
  {
    id: "5069355be1d1203cdae2",
    issuerId: "un",
    kind: "treaty",
    weight: "agreed",
    title: "이란 핵합의(JCPOA)와 유엔 안보리 결의 2231(2015)",
    titleKo: "이란 핵합의(JCPOA)와 유엔 안보리 결의 2231(2015)",
    titleEn: "Joint Comprehensive Plan of Action (JCPOA) and UN Security Council Resolution 2231 (2015)",
    publishedAt: "2015-07-20",
    url: "https://main.un.org/securitycouncil/en/content/2231/background",
    pdfUrl: "https://www.iaea.org/sites/default/files/unsc_resolution2231-2015.pdf",
    summary:
      "2015년 7월 14일 빈에서 타결되고 7월 20일 유엔 안보리 결의 2231(2015)로 승인된 이란 핵합의. 결의 부속서 A가 합의 전문이다. 우라늄 농축도 3.67%·저장량 300kg 등의 제한과 IAEA 감시, 제재 해제와 스냅백(재적용) 절차를 담았다. 미국은 2018년 5월 탈퇴했다.",
    summaryEn:
      "Concluded in Vienna on 14 July 2015 and endorsed by UN Security Council Resolution 2231 (2015) on 20 July 2015; Annex A of the resolution is the full JCPOA text. It set enrichment and stockpile limits (3.67%, 300 kg), IAEA monitoring, sanctions relief and a snapback mechanism. The United States withdrew in May 2018.",
    tags: "topic:sanctions,topic:defense-industry",
    agency: "UN Security Council",
    verifiedAt: CHECKED,
  },
  {
    id: "423a1bcbd909aa73aa0a",
    issuerId: "un",
    kind: "treaty",
    weight: "agreed",
    title: "유엔해양법협약(UNCLOS)",
    titleKo: "유엔해양법협약(UNCLOS)",
    titleEn: "United Nations Convention on the Law of the Sea (UNCLOS)",
    publishedAt: "1982-12-10",
    url: "https://www.un.org/depts/los/convention_agreements/convention_overview_convention.htm",
    pdfUrl: "https://www.un.org/depts/los/convention_agreements/texts/unclos/unclos_e.pdf",
    summary:
      "1982년 12월 10일 몬테고베이에서 채택돼 1994년 11월 16일 발효한 유엔해양법협약. 영해 12해리, 접속수역 24해리, 배타적경제수역 200해리와 대륙붕, 국제항행에 사용되는 해협의 통항통과권(제3부), 심해저 자원 제도, 분쟁 해결(제15부)을 정한다.",
    summaryEn:
      "Adopted at Montego Bay on 10 December 1982 and in force from 16 November 1994. It sets the 12-nautical-mile territorial sea, the 24-mile contiguous zone, the 200-mile exclusive economic zone and continental shelf, transit passage through straits used for international navigation (Part III), the deep seabed regime and dispute settlement (Part XV).",
    tags: "",
    agency: "UN Division for Ocean Affairs and the Law of the Sea",
    verifiedAt: CHECKED,
  },
  {
    id: "8a41bdde0882aa8e4c6f",
    issuerId: "un",
    kind: "treaty",
    weight: "agreed",
    title: "해협 통항권(유엔해양법협약 제3부) — 호르무즈·바브엘만데브 통항의 법적 근거",
    titleKo: "해협 통항권(유엔해양법협약 제3부) — 호르무즈·바브엘만데브 통항의 법적 근거",
    titleEn: "UNCLOS Part III — Straits Used for International Navigation (transit passage)",
    publishedAt: "1982-12-10",
    url: "https://www.un.org/Depts/los/convention_agreements/texts/unclos/part3.htm",
    pdfUrl: "https://www.un.org/depts/los/convention_agreements/texts/unclos/unclos_e.pdf",
    summary:
      "유엔해양법협약 제3부(제34~45조)는 국제항행에 사용되는 해협에서 통항통과권(transit passage)을 보장하고, 당사국이 이를 정지할 수 없다고 규정한다(제44조). 호르무즈 해협과 바브엘만데브 해협의 통항이 이 규정의 적용 대상이며, 해협 연안국의 권한과 의무도 함께 정한다.",
    summaryEn:
      "Part III of UNCLOS (Articles 34-45) guarantees transit passage through straits used for international navigation and provides that it cannot be suspended (Article 44). Passage through the Strait of Hormuz and Bab el-Mandeb falls under this regime, which also sets the rights and duties of strait states.",
    tags: "hormuz,bab",
    agency: "UN Division for Ocean Affairs and the Law of the Sea",
    verifiedAt: CHECKED,
  },
  {
    id: "1a6418cf12e738363c3a",
    issuerId: "tr",
    kind: "treaty",
    weight: "agreed",
    title: "몽트뢰 협약 — 해협 통항 체제에 관한 협약",
    titleKo: "몽트뢰 협약 — 해협 통항 체제에 관한 협약",
    titleEn: "Convention Regarding the Regime of the Straits (Montreux Convention, 1936)",
    publishedAt: "1936-07-20",
    url: "https://treaties.un.org/pages/showDetails.aspx?objid=0800000280166981",
    pdfUrl: "https://treaties.un.org/doc/Publication/UNTS/LON/Volume%20173/v173.pdf",
    summary:
      "1936년 7월 20일 몽트뢰에서 서명해 같은 해 11월 9일 발효한 해협 통항 협약. 보스포루스·다르다넬스·마르마라해의 상선 통항은 평시에 자유롭게 보장하되, 비흑해 국가 군함은 동시 통과 총톤수를 4만5천 톤으로 제한하고 흑해 체류를 21일로 묶었다. 전쟁 또는 전쟁 위협 시 튀르키예가 통항을 제한할 수 있다(제20·21조).",
    summaryEn:
      "Signed at Montreux on 20 July 1936 and in force on 9 November 1936. Merchant shipping through the Bosphorus, the Sea of Marmara and the Dardanelles is free in peacetime, while warships of non-Black Sea powers are capped at 45,000 tons in transit and 21 days in the Black Sea. Turkey may restrict passage in war or imminent threat of war (Articles 20-21).",
    tags: "topic:defense-industry",
    agency: "League of Nations Treaty Series (registration 4015)",
    verifiedAt: CHECKED,
  },
  {
    id: "2d0f7180f0cbf8610850",
    issuerId: "eg",
    kind: "treaty",
    weight: "agreed",
    title: "콘스탄티노플 협약 — 수에즈 운하의 자유 항행 (1888)",
    titleKo: "콘스탄티노플 협약 — 수에즈 운하의 자유 항행 (1888)",
    titleEn: "Convention of Constantinople (1888) — Free Navigation of the Suez Maritime Canal",
    publishedAt: "1888-10-29",
    // 수에즈운하청의 안내 페이지는 응답이 1~2분 걸리거나 아예 끊겼다(2026-12-07). 문서 자체인 PDF를 원문 주소로 둔다.
    url: "https://www.suezcanal.gov.eg/English/About/CanalTreatiesAndDecrees/Documents/Constantiople%20Convention.pdf",
    pdfUrl: "",
    summary:
      "1888년 10월 29일 콘스탄티노플에서 영국·독일·오스트리아-헝가리·스페인·프랑스·이탈리아·네덜란드·러시아·오스만 제국이 맺은 수에즈 운하 자유항행 협약. 운하는 전시에도 모든 국기 선박에 개방되고 봉쇄 대상이 되지 않으며(제1조), 운하 안에서 적대 행위를 하지 않기로 했다(제4조). 홍해와 지중해를 잇는 통로의 지위를 정한 문서다.",
    summaryEn:
      "Convention signed at Constantinople on 29 October 1888 by Britain, Germany, Austria-Hungary, Spain, France, Italy, the Netherlands, Russia and the Ottoman Empire. The canal stays open to ships of all flags in war and peace and may never be blockaded (Article I), and no hostile acts are to be committed in the canal (Article IV). It defines the status of the Red Sea-Mediterranean passage.",
    tags: "red-sea",
    agency: "Suez Canal Authority",
    verifiedAt: CHECKED,
  },
  {
    id: "d04db7b308785246419b",
    issuerId: "pa",
    kind: "treaty",
    weight: "agreed",
    title: "파나마 운하 조약(토리호스-카터 조약, 1977)",
    titleKo: "파나마 운하 조약(토리호스-카터 조약, 1977)",
    titleEn: "Panama Canal Treaty (Torrijos-Carter Treaty, 1977)",
    publishedAt: "1977-09-07",
    url: "https://pancanal.com/en/torrijos-carter-treaty/",
    pdfUrl: "https://treaties.un.org/doc/Publication/UNTS/Volume%201280/volume-1280-I-21086-English.pdf",
    summary:
      "1977년 9월 7일 워싱턴에서 카터 미국 대통령과 토리호스 파나마 정부수반이 서명한 파나마 운하 조약. 1979년 10월 1일 발효와 함께 운하 통행·운영 권한을 넘겨받고 1999년 12월 31일 정오에 끝나 파나마가 단독 운영하게 했다. 같은 날 서명된 중립 조약은 운하의 영구 중립과 무차별 통항을 규정한다.",
    summaryEn:
      "Signed in Washington on 7 September 1977 by President Carter and Panamanian leader Omar Torrijos. In force from 1 October 1979, it gave the United States canal transit and operating rights until it terminated at noon on 31 December 1999, leaving Panama in sole charge. The Neutrality Treaty signed the same day provides for the canal's permanent neutrality and non-discriminatory transit.",
    tags: "",
    agency: "Panama Canal Authority",
    verifiedAt: CHECKED,
  },
  {
    id: "46894a4aab8f19b0215f",
    issuerId: "kr",
    kind: "treaty",
    weight: "agreed",
    title: "한미상호방위조약",
    titleKo: "한미상호방위조약",
    titleEn: "Mutual Defense Treaty between the Republic of Korea and the United States of America (1953)",
    publishedAt: "1953-10-01",
    url: "https://www.law.go.kr/LSW/trtyInfoP.do?chrClsCd=010202&mode=4&trtySeq=3315",
    pdfUrl: "https://treaties.un.org/doc/Publication/UNTS/Volume%20238/v238.pdf",
    summary:
      "1953년 10월 1일 워싱턴에서 변영태 외교장관과 존 포스터 덜레스 국무장관이 서명하고 1954년 11월 17일 발효한 한미상호방위조약. 태평양 지역의 무력공격을 공동 위험으로 규정하고 각자의 헌법 절차에 따라 행동할 것을 선언했으며(제3조), 미군의 한국 내 배치 권리를 인정했다(제4조). 기한 없이 유효하고 1년 통고로 종료할 수 있다.",
    summaryEn:
      "Signed in Washington on 1 October 1953 by Foreign Minister Pyun Yeong-tae and Secretary of State John Foster Dulles, in force from 17 November 1954. It treats an armed attack in the Pacific area as a common danger and commits each party to act in accordance with its constitutional processes (Article III), and grants the United States the right to station forces in Korea (Article IV). It has no fixed term and may be ended on one year's notice.",
    tags: "topic:defense-industry",
    agency: "대한민국 법제처 국가법령정보센터",
    verifiedAt: CHECKED,
  },
  {
    id: "4418fe694f4e8c7e1a3d",
    issuerId: "jp",
    kind: "treaty",
    weight: "agreed",
    title: "미일 상호협력 및 안전보장 조약(1960)",
    titleKo: "미일 상호협력 및 안전보장 조약(1960)",
    titleEn: "Treaty of Mutual Cooperation and Security between Japan and the United States of America (1960)",
    publishedAt: "1960-01-19",
    url: "https://treaties.un.org/Pages/showDetails.aspx?objid=080000028013964a",
    pdfUrl: "https://www.mod.go.jp/j/presiding/treaty/anpo/anpo.pdf",
    summary:
      "1960년 1월 19일 워싱턴에서 서명하고 같은 해 6월 23일 발효한 미일 상호협력 및 안전보장 조약. 일본 관리 아래 영토에 대한 무력공격을 공동 위험으로 규정하고(제5조), 미군의 시설·구역 사용을 인정했다(제6조). 10년 뒤부터 어느 쪽이든 1년 통고로 종료할 수 있고, 1951년 샌프란시스코 안보조약을 대체했다.",
    summaryEn:
      "Signed in Washington on 19 January 1960 and in force from 23 June 1960. It treats an armed attack on territories under Japanese administration as a common danger (Article V) and grants the United States use of facilities and areas in Japan (Article VI). After ten years either party may terminate on one year's notice; it replaced the 1951 San Francisco security treaty.",
    tags: "topic:defense-industry",
    agency: "Japan Ministry of Defense",
    verifiedAt: CHECKED,
  },
  {
    id: "35483c1eee27ac504baf",
    issuerId: "nato",
    kind: "treaty",
    weight: "agreed",
    title: "북대서양조약(NATO) — 제5조 집단방위",
    titleKo: "북대서양조약(NATO) — 제5조 집단방위",
    titleEn: "The North Atlantic Treaty (Washington Treaty, 1949) — Article 5",
    publishedAt: "1949-04-04",
    url: "https://www.nato.int/en/about-us/official-texts-and-resources/official-texts/1949/04/04/the-north-atlantic-treaty",
    pdfUrl:
      "https://nato.int/content/dam/nato/legacy-wcm/media_pdf/history_pdf/20161122_E1-founding-treaty-original-treaty_NN-en.pdf",
    summary:
      "1949년 4월 4일 워싱턴에서 서명하고 같은 해 8월 24일 발효한 북대서양조약. 유럽·북미에서 한 회원국에 대한 무력공격을 전체에 대한 공격으로 보아 각국이 필요한 조치를 취하도록 한 제5조가 핵심이다. 제6조가 적용 범위를, 제10조가 새 회원국 가입 절차를 정한다. 제5조는 2001년 9·11 이후 한 번 발동됐다.",
    summaryEn:
      "Signed in Washington on 4 April 1949 and in force from 24 August 1949. Article 5 treats an armed attack against one or more Allies in Europe or North America as an attack against all, and Article 6 defines the area covered; Article 10 sets out accession. Article 5 has been invoked once, after the 11 September 2001 attacks.",
    tags: "topic:defense-industry",
    agency: "NATO",
    verifiedAt: CHECKED,
  },
  {
    id: "b2fcb64f9e9a8efb633f",
    issuerId: "icrc",
    kind: "treaty",
    weight: "agreed",
    title: "제네바 협약 네 개와 추가의정서(1949)",
    titleKo: "제네바 협약 네 개와 추가의정서(1949)",
    titleEn: "The Geneva Conventions of 12 August 1949 and their Additional Protocols",
    publishedAt: "1949-08-12",
    url: "https://ihl-databases.icrc.org/en/ihl-treaties/gciv-1949",
    pdfUrl: "https://www.icrc.org/en/doc/assets/files/publications/icrc-002-0173.pdf",
    summary:
      "1949년 8월 12일 채택돼 1950년 10월 21일 발효한 제네바 협약 네 개. 전투 중 부상·병자, 해상에서 조난된 자, 포로, 민간인의 보호를 각각 규정하고, 모든 당사국에 최소한의 인도적 대우를 요구하는 공통 제3조를 둔다. 중대 위반(grave breach)을 범죄로 규정했고, 1977년 두 개의 추가의정서로 적용 범위를 넓혔다.",
    summaryEn:
      "The four Geneva Conventions, adopted on 12 August 1949 and in force from 21 October 1950, protect the wounded and sick in the field, the shipwrecked, prisoners of war and civilians respectively, with common Article 3 setting a minimum of humane treatment for all parties. Grave breaches are criminalised, and two Additional Protocols in 1977 extended their reach.",
    tags: "",
    agency: "International Committee of the Red Cross",
    verifiedAt: CHECKED,
  },
  {
    id: "5dca21dbe47fc56539f7",
    issuerId: "us",
    kind: "treaty",
    weight: "agreed",
    title: "미-우크라이나 양자안보협정(2024)",
    titleKo: "미-우크라이나 양자안보협정(2024)",
    titleEn: "Bilateral Security Agreement between the United States of America and Ukraine (2024)",
    publishedAt: "2024-06-13",
    url: "https://www.state.gov/ukraine-24-613",
    pdfUrl: "https://www.state.gov/wp-content/uploads/2024/07/24-613-Ukraine-Defense-revised.pdf",
    summary:
      "2024년 6월 13일 이탈리아 풀리아 G7 정상회의에서 미국과 우크라이나가 서명하고 서명과 동시에 발효한 양자안보협정. 무력공격이나 그 위협이 있으면 24시간 안에 최고위급 협의를 열고, 방산·정보·사이버 협력을 이어가며 우크라이나의 NATO 가입 경로를 지지한다. 기간은 10년이고 연장할 수 있으며, 미국 상원 비준을 거치지 않은 행정협정이다.",
    summaryEn:
      "Signed by the United States and Ukraine at the G7 summit in Puglia, Italy on 13 June 2024 and in force on signature. It provides for senior-level consultations within 24 hours of an armed attack or threat, continued defence-industrial, intelligence and cyber cooperation, and support for Ukraine's NATO path. It runs for ten years and is extendable; it is an executive agreement, not a ratified treaty.",
    tags: "topic:defense-industry",
    agency: "U.S. Department of State, Office of Treaty Affairs (TIAS 24-613)",
    verifiedAt: CHECKED,
  },
];
