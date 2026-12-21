import { decodeHtmlEntities } from "@/lib/htmlEntities";

/**
 * 주요국 군·국방부 공식 피드의 관련성 게이트.
 *
 * 국방부 RSS에는 작전·전개·훈련·영공/해협 침범·미사일·방공식별구역·무기체계·긴급성명이
 * 일상 행사·표창·복지·모집·인사 기사와 섞여 있다. 이 파일은 그 둘을 가른다.
 *
 * - `defenseOpsRelevant`: 국방부·군 피드용. 작전·전개·훈련·침범·미사일·ADIZ·무기체계·긴급성명만 남기고
 *   행사·표창·복지·모집·인사·입찰·전자책 같은 잡음을 버린다.
 * - `spokespersonRelevant`: 정부·외교부 대변인 브리핑 피드용. 외교·안보·군사·분쟁·제재·정상회담이 걸린
 *   발표만 남기고 국내 행사·복지·모집·문화 기사를 버린다.
 *
 * 문장이 아니라 제목+요약의 낱말로만 가른다. 통과했다고 안보 사안이라는 뜻은 아니다 — 최종 판단은 다른 단계가 한다.
 */

const OPS = new RegExp(
  [
    // 영어 — 작전·전개·훈련·작전환경·무기체계
    String.raw`\b(operations?|operational|deploy(?:s|ed|ing|ment|ments)?|troops?|task force|allied forces|joint forces|naval forces|air forces?|ground forces|special forces|strike group|military|nav(?:y|al)|army|air ?force|marines?|exercises?|drills?|war ?games?|mobility|mobiliz(?:e|ed|ation)|maneuvers?|manoeuvres?|patrols?|reconnaissance|surveillance|isr|intercept(?:s|ed|ion)?|scramble[sd]?|incursions?|intrusions?|violat(?:e|ed|es|ion|ions)|airspace|adiz|air defence|air defense|strait|chokepoints?|blockade[sd]?|live[- ]fire|combat|strikes?|airstrikes?|attacks?|bombardment|artillery|shelling|missiles?|rockets?|drones?|uavs?|aircraft|fighter jets?|bombers?|warships?|vessels?|fleet|carrier|submarines?|weapons?|arms|deterrence|readiness|emergency|evacuat(?:e|ed|ion|ions)|ceasefire|truce|launch(?:es|ed|ing)?|ballistic|hypersonic|cruise|nuclear|coast guard|border|territorial|sovereignty)\b`,
    // 한국어
    String.raw`작전|전개|배치|훈련|연습|기동|병력|무기|미사일|발사|영공|침범|월선|월북|해협|방공식별구역|ADIZ|방공|요격|출격|긴급|성명|공동발표|공동성명|경고|대비태세|태세|합동|한미|연합|북한|전선|포격|사격|실사격|해병대|해군|공군|육군|함정|항공기|전투기|폭격기|구축함|잠수함|항모|방산|무기체계|전력화|철수|증원|파병|정찰|감시|대응|사령부|주한미군|주일미군|태평양사령부|독도|영토|주권|항의|규탄|제재|동맹|안보|국방장관|국방부장관|회담|합참|합동참모본부|국군|군사|전쟁|분쟁|폭발|피격|공습|나포|억류`,
    // 일본어
    String.raw`作戦|展開|配備|部隊|訓練|演習|日米|同盟|安全保障|防衛政策|防衛力|ミサイル|発射|領空|侵入|スクランブル|航空自衛隊|海上自衛隊|陸上自衛隊|自衛隊|艦艇|哨戒機|戦闘機|迎撃|防空|領海|領土|尖閣|北朝鮮|中国|ロシア|ウクライナ|台湾|朝鮮半島|警戒監視|緊急|声明|談話|共同|米軍|在日米軍|合同委員会|統合|聯合|聯合|合同|軍艦|グレーゾーン|事案`,
    // 중국어(번체·간체) — 대만·중국 국방부 피드
    String.raw`共機|共艦|解放軍|臺海|台海|海峽|中線|空域|海空域|飛彈|導彈|偵獲|逾越|騷擾|擾臺|擾台|聯合戰備警巡|遠海長航|演訓|操演|實彈|測考|射擊|試射|飛試|軍演|演習|部署|兵力|戰備|警戒|監控|應處|驅離|防空|雷達|戰機|軍艦|公務船|海警|船舶|火箭|衛星發射|發射任務|警報|聲明|抗議|譴責|條約|協定|同盟|夥伴|漢光|兵推|教召|召集|動員|後備|戰力|巡航|護航|艦隊|無人機|反機|戰機|艦艇|飛彈|驅逐艦|巡防艦|潛艦`,
    // 독일어
    String.raw`Einsatz|Einsätze|Verlegung|verlegt|Truppen|Manöver|Übung|Patrouille|Aufklärung|Überwachung|Abschreckung|Verteidigung|Bündnis|NATO|Luftraum|Abfang|Alarm|Rakete|Marschflugkörper|Drohne|Kampfflugzeug|Kriegsschiff|Marine|Luftwaffe|Streitkräfte|Stationierung|Bereitschaft|Krise|Konflikt|Krieg|Angriff|Schlag|Waffe|Militär|Sanktion|Bedrohung|Zwischenfall|Verstoß|Grenze|Ostsee|Nordsee|Fregatte|U-Boot|Brigade|Division|unbemannt`,
    // 스페인어
    String.raw`operación|despliegue|tropas|ejército|armada|fuerzas armadas|maniobra|ejercicio|patrulla|vigilancia|reconocimiento|misil|dron|buque|fragata|submarino|espacio aéreo|ADIZ|defensa aérea|intercepta|incursión|intrusión|violación|estrecho|bloqueo|combate|arma|disuasión|emergencia|evacuación|OTAN|alerta|amenaza|conflicto|guerra|ataque|bombardeo|artillería|territorio|soberanía|declaración|comunicado`,
    // 노르웨이어
    String.raw`operasjon|utplassering|øvelse|beredskap|patrulje|overvåking|etterretning|missil|drone|jagerfly|krigsskip|marine|luftforsvar|luftrom|avskjæring|inntrengning|krenkelse|sund|blokade|angrep|krig|konflikt|evakuering|soldat|styrker`,
    // 에스토니아어
    String.raw`operatsioon|paigutus|õppus|valmisolek|patrull|luure|rakett|droon|hävituslennuk|sõjalaev|merevägi|maavägi|õhuvägi|õhuruum|õhutõrje|rünnak|sõda|konflikt|evakueerimine|sõdur|väeosa|lahing|harjutus|reserv`, 
    // 라트비아어
    String.raw`operācija|izvietojums|mācības|gatavība|patruļa|izlūkošana|raķete|drons|iznīcinātājs|karakuģis|jūras spēki|sauszemes spēki|gaisa spēki|gaisa telpa|pretgaisa|robeža|uzbrukums|karš|konflikts|evakuācija|kauja|aizsardzīb|militār|NATO|sadarbīb|ministr|Baltij`, 
    // 러시아어 — 크렘린·러시아 외무부·국방부
    String.raw`пуск|ракет|удар|обстрел|учени|учёб|развёрт|перехват|патрул|корабл|подлодк|авианос|истребител|бомбардировщ|беспилотн|дрон|воздушн|границ|вторжен|нарушен|атак|войск|боев|операц|тревог|ядерн|гиперзвук|гіперзвук|манёвр|маневр|переброс|вооружён|вооружен|оборон|военн|миноборон|штаб|флот|авиац|пво|разведк|наступлен|контратак|залп|эсминец|фрегат|бомбардиров|штурмов`, 
    // 스웨덴어
    String.raw`övning|operation|insats|utplacering|beredskap|patrull|spaning|underättelse|robot|missil|drönare|jaktflygplan|stridsfartyg|örlogsfartyg|luftrum|luftförsvar|gräns|kränkning|attack|krig|konflikt|soldat|trupp|förband|manöver|skjutning|vapensystem`, 
    // 네덜란드어
    String.raw`oefening|operatie|inzet|uitzending|missie|ontplooiing|gereedheid|patrouille|verkenning|raket|drone|gevechtsvliegtuig|marineschip|oorlogsschip|luchtruim|luchtverdediging|grens|schending|aanval|oorlog|conflict|soldaat|troep|eenheid|schietoefening|wapensysteem|manoeuvre`, 
    // 루마니아어
    String.raw`exercițiu|exercitiu|operațiune|operatiune|desfășurare|desfasurare|dislocare|trupă|trupe|militar|rachetă|racheta|dronă|drona|avion de luptă|navă militară|nava militara|spațiu aerian|spatiu aerian|apărare aeriană|apărare aeriana|graniță|granita|frontieră|frontiera|atac|război|razboi|conflict|soldat|patrulă|patrula|pregătire|pregatire|instruire|poligon|manevră|manevra|armament|Marea Neagră|Marea Neagra`, 
    // 중국어 간체 보충 — 중국 국방부·외교부 원문
    String.raw`发射|卫星|运载火箭|航母|舰艇|军舰|战机|轰炸机|无人机|反导|反舰|巡航|警巡|战备|军事|军演|演习|国防部|国防|导弹|火箭军|东部战区|南部战区|北部战区|西部战区|台海|南海|东海|钓鱼岛|仁爱礁|黄岩岛|海警|拦截|驱逐|伴航|侦察|预警|雷达|防空|实弹|射击|投送|登陆|两栖|联合|演练|训练|兵力|部队|军用|武器|装备|边境|主权|领土`,
    // 영어 보충 — 탄약·부품 등 무기체계 낱말
    String.raw`\b(?:munitions?|ordnance|sorties?|warships?|destroyers?|frigates?|carrier strike group|air defense|missile defense|ballistic|hypersonic|test launch|interceptors?|shell(?:s|ed|ing)?|offensive|frontline|front line)\b`, 
  ].join("|"),
  "i",
);

/** 잡음 — 행사·표창·복지·모집·인사·입찰·홍보물 */
const OPS_NOISE = new RegExp(
  [
    String.raw`\b(award(?:s|ed|ing)?|medals?|decorations?|honou?rs?|commendations?|ceremon(?:y|ies)|anniversary|commemorat\w*|celebrat\w*|festival|parade|welfare|recruitment|recruiting|enlist\w*|job fair|career fair|sports?|marathon|football|soccer|baseball|concert|exhibition|open house|holiday|christmas|new year|obituary|tribute|funeral|scholarship|donation|charity|volunteer\w*|school|students?|youth|kindergarten|ebook|e-book|book launch|newsletter|podcast|interview|column|tourism|concert|museum|heritage|consulate|honorary|memorandum of understanding|\bmou\b|arrangement|agreement|cooperation|partnership)\b`,
    String.raw`표창|포상|훈장|위촉|임명|승진|전역|취임|이임|감사패|유공|격려|위문|복지|모집|채용|공모|입찰|조달|계약|행사|기념|체육|마라톤|축구|야구|음악회|콘서트|전시|휴무|연휴|명절|설명회|간담회|좌담회|인터뷰|축사|기고|칼럼|전자책|발간|학술|간행물|유족|장례|발인|사진전|봉사|기부|후원|협약|감사|위로|휴가|전입|신병|입영|견학|방문|환영|만찬|오찬|조찬|접견|면담|친선|문화|관광|축제|공연|경연|대회|시상|수여|기증|캠페인|홍보|방송|알 권리|발굴|유해|전사자|보훈|참전|기념관|사관학교|전자 도서|웹툰|만화|퀴즈`,
    String.raw`表彰|表揚|頒獎|楷模|典禮|慶祝|紀念|活動|營隊|夏令營|招募|招生|徵才|職缺|說明會|福利|撫卹|褒揚|退伍|榮民|健保|醫療|體育|運動|馬拉松|路跑|音樂|藝文|展覽|參訪|拜會|歡迎|餐會|聯誼|聯歡|營區開放|役男|模範|傑出|優良|好人好事|頒授|授階|晉升|茶會|晚會|聯歡會|園遊會|研習|講座|夏令營|冬令營|志工|捐血|義診|慈善|公益|火警|火災|災害應變|颱風|離世|輕生|意外|車禍|莒光日|知性之旅|議員|立委|爆料|受困|搶救|送醫|殉職|消防|表彰|庆祝|纪念|活动|招募|招生|招聘|福利|慰问|老兵|医疗|体育|运动|马拉松|音乐|文艺|展览|参观|拜访|欢迎|宴会|联谊|表彰|授勋|晋升|茶话会|晚会|联欢|游园|研讨|讲座|志愿|献血|义诊|慈善|公益|火灾|事故|台风|牺牲|遇难|车祸|述评|评论|学习领会|工作会议|大市场|研讨|座谈会|培训班|展览会|博览会|文化节|电影节|招待会|演出`,
    String.raw`表彰|授与|式典|記念|スポーツ|マラソン|コンサート|展示|視察|動静|表敬|慰問|レセプション|観光|文化|芸術|祭|オリンピック|パラリンピック|皇室|園遊会|内閣支持|世論調査|物価高|賃上げ|春闘|年金|医療|福祉|保育|子育て|教育|大学|奨学金|就職|採用|募集|研修|講演|シンポジウム|セミナー|イベント|キャンペーン|博覧会|展覧会|コンクール|表彰式|卒業|入学|成人式|新年|正月|クリスマス|イルミネーション|予定|出張|公表情報|随意契約|落札|入札|調達公告|発令|人事`, 
    String.raw`Auszeichnung|Ehrung|Orden|Ehrenzeichen|Beförderung|Ernennung|Versetzung|Abschied|Verabschiedung|Pension|Ruhestand|Wohlfahrt|Fürsorge|Rekrutierung|Personalgewinnung|Personal|Wettbewerb|Sport|Marathon|Fußball|Konzert|Ausstellung|Feiertag|Weihnacht|Jahreswechsel|Jahresrückblick|Veteran|Gedenken|Trauer|Nachruf|Karriere|Bewerbung|Tag der offenen Tür|Gespräch|Treffen|Besuch|Ausbildung|Studium|Schule|Jugend|Rede|Ansprache|Gemeindetag|Zentralrat|Jahrestag|Empfang|Kongress|Tagung|Konferenz|Podium|Diskussion|Vorstellung|Appell|Gelöbnis|Vereidigung`,
    String.raw`condecoración|condecor\w*|medalla|premio|ascenso|nombramiento|despedida|jubilación|bienestar|reclutamiento|convocatoria|deporte|maratón|concierto|exposición|navidad|felicitación|visita|encuentro|reunión|jornada|seminario|curso|homenaje|tributo|fallecimiento|obituario|beca|concierto|museo`,
    String.raw`награжд|наград|поздравлен|приветств|встреч|разговор|телефонн|послан|назначен|отставк|указ|юбиле|концерт|фестивал|выставк|форум|совещан|заседани|съезд|визит|поездк|церемони|памят|праздник|школ|студент|вуз|университет|спорт|футбол|хокке|марафон|конкурс|олимпиад|выбор|перепис|посещ|осмотр|ветеран|геро|семь|дет|больниц|медицин`,
    String.raw`\b(?:pris|priset|medalj|ceremoni|minnes|jubileum|fest|konsert|utställning|mässa|besök|möte|konferens|seminarium|forum|rekrytering|utbildning|skola|elev|student|sport|fotboll|hockey|marathon|tävling|invigning|öppet hus|semester|jul|nyår)\b`,
    String.raw`\b(?:prijs|medaille|ceremonie|herdenking|jubileum|festival|concert|tentoonstelling|beurs|bezoek|overleg|conferentie|seminar|forum|werving|opleiding|school|student|sport|voetbal|hockey|marathon|wedstrijd|opening|open dag|vakantie|kerst|nieuwjaar)\b`,
    String.raw`\b(?:premiu|medalie|condecorare|ceremonie|comemorare|aniversar|festival|concert|expoziție|expozitie|vizită|vizita|întâlnire|intalnire|conferință|conferinta|seminar|forum|recrutare|angajare|școală|scoala|student|sport|fotbal|hochei|maraton|concurs|inaugurare|sărbătoare|sarbatoare|crăciun|craciun)\b`,
    String.raw`\b(?:ziedot|ziedotāj|labdar|bazār|bazaar|tirgus|koncert|festivāl|sport|bērn|skol|student|sievieš|ģimen|svētk|ziemassvētk|jaungad|izstād|muzej|tūrism|konferenc|seminār|forums)\b`,
  ].join("|"),
  "i",
);

/** 잡음이 섞여 있어도 이 낱말이 있으면 작전·긴급 사안으로 본다 */
const OPS_STRONG = new RegExp(
  [
    String.raw`\b(missile (?:launch|test|fired)|launch(?:ed|es)? (?:a )?(?:ballistic|missile|rocket)|airspace (?:violation|incursion|intrusion)|violated (?:the )?airspace|entered (?:the )?(?:airspace|adiz)|adiz|live[- ]fire|intercept(?:ed|s)?|scrambl(?:e|ed)|incursion|intrusion|blockade|airstrike|artillery|shelling|ceasefire|invasion|attack|strike|deployment|deployed|exercise|drill)\b`,
    String.raw`미사일 ?발사|탄도미사일|영공 ?침범|방공식별구역|ADIZ|요격|출격|실사격|포격|공습|피격|폭발|월선|해협|전개|배치|훈련|연습|전쟁|분쟁|나포|억류|긴급|성명|공동발표`,
    String.raw`ミサイル|発射|領空|侵入|スクランブル|迎撃|防空|実弾|射撃|演習|訓練|警戒|緊急声明|緊急談話|緊急警報|緊急事態|緊急対応|声明|談話|配備|展開|作戦|合同委員会`,
    String.raw`共機|共艦|解放軍|逾越|偵獲|實彈|射擊|試射|聯合戰備警巡|遠海長航|飛彈|飛試|警報|應處|戰備|演訓`,
    String.raw`Rakete|Luftraum|Abfang|Alarm|Übung|Manöver|Einsatz|Verlegung|Angriff|Krieg|Konflikt|Bedrohung|Zwischenfall`,
    String.raw`misil|espacio aéreo|intercepta|alerta|ejercicio|operación|despliegue|ataque|guerra|conflicto`,
    String.raw`missil|øvelse|beredskap|avskjæring|inntrengning|angrep|krig|konflikt|õppus|valmisolek|rünnak|lahing|mācības|gatavība|uzbrukums`,
    String.raw`пуск|ракет|удар|обстрел|учени|учёб|перехват|вторжен|нарушен|атак|операц|боев|тревог|переброс|оборон|военн|миноборон|наступлен|флот`,
    String.raw`övning|insats|robot|missil|kränkning|attack|skjutning|utplacering|stridsfartyg|jaktflygplan|beredskap`,
    String.raw`oefening|inzet|raket|drone|schending|aanval|schietoefening|gevechtsvliegtuig|marineschip|ontplooiing`,
    String.raw`exercițiu|exercitiu|operațiune|operatiune|rachetă|racheta|atac|desfășurare|desfasurare|avion de luptă|apărare aeriană|apărare aeriana|manevră|manevra|dislocare`,
  ].join("|"),
  "i",
);

function normalized(title: string, summary: string): string {
  return decodeHtmlEntities(`${title ?? ""} ${summary ?? ""}`)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 국방부·군 공식 피드: 작전·전개·훈련·침범·미사일·ADIZ·무기체계·긴급성명만 통과시킨다 */
export function defenseOpsRelevant(title: string, summary = ""): boolean {
  const text = normalized(title, summary);
  if (!text) return false;
  if (!OPS.test(text)) return false;
  if (OPS_NOISE.test(text) && !OPS_STRONG.test(text)) return false;
  return true;
}

const SPOKESPERSON = new RegExp(
  [
    String.raw`\b(foreign (?:affairs|policy|minister|ministry|relations)|diplomat\w*|embassy|consulate|treaty|alliance|summit|bilateral|multilateral|sovereignty|territorial|independence|United Nations|Security Council|sanctions?|export controls?|ceasefire|truce|human rights|peace|conflict|war\b|military|defen[cs]e|armed forces|missile|nuclear|proliferation|intelligence|cyber\w*|terror\w*|espionage|border|maritime|South China Sea|East China Sea|Taiwan|China|Chinese|North Korea|DPRK|Ukraine|Russia|Iran|Israel|Gaza|Hamas|Hezbollah|Houthi|Red Sea|Hormuz|Indo-Pacific|NATO|European Union|G7|G20|ASEAN|spokesperson|spokesman|spokeswoman|press (?:conference|briefing|secretary|statement)|statement|remarks|readout|call with|talks with|met with|condemn\w*|deplor\w*|urges?|expressed concern|invasion|aggression|annexation)\b`,
    String.raw`외교|외무|장관|차관|대사|정상회담|정상회의|한미|한일|한중|북한|대북|남북|비핵|핵|미사일|안보|군사|평화|분쟁|전쟁|휴전|제재|수출통제|유엔|나토|유럽연합|정상|회담|협상|평화|비핵화|한반도|판문점|DMZ|접경|이산가족|납북|탈북|인권|영토|주권|독도|동해|서해|남중국해|대만|중국|일본|러시아|우크라이나|이란|이스라엘|가자|중동|홍해|호르무즈|인도태평양|성명|대변인|브리핑|정례브리핑|논평|규탄|유감|환영|촉구|우려|항의|공동성명|공동발표|조약|협정|동맹|테러|사이버|포로|교전|공격|도발`,
    String.raw`安全保障|防衛|安保|ミサイル|北朝鮮|中国|台湾|ロシア|ウクライナ|外交|外務|首脳|会談|声明|談話|会見|制裁|領土|主権|核|自衛隊|米軍|日米|同盟|演習|訓練|尖閣|沖縄|経済安保|サミット|G7|G20|ASEAN|国連|平和|紛争|停戦|拉致|人権|サイバー|テロ|緊急|警報|避難|大使|領事|国際|条約|合意|共同|首脳会談|電話会談|外相|防衛相|官房長官|三文書|安保関連|安全保障関連`, 
    String.raw`國防|国防|外交|外務|兩岸|两岸|臺海|台海|中共|解放軍|飛彈|導彈|軍演|演習|共機|共艦|海峽|聲明|声明|譴責|谴责|抗議|抗议|關切|關切|合作|協定|條約|峰會|會談|會晤|訪問|美臺|美台|臺美|台美|區域和平|印太|南海|東海|東沙|太平島|友邦|邦交|大使|代表處|參與|國際組織|聯合國|WHO|WHA|貢獻|威|外长|部长|发言人|记者|会见|会谈|通话|出席|谈话|谴责|抗议|反对|制裁|出口管制|台湾|台海|朝鲜|半岛|俄罗斯|乌克兰|中东|伊朗|以色列|巴勒斯坦|美国|日本|欧盟|东盟|核|导弹|军演|演习|安全|合作|协定|条约|峰会|论坛|主权|领土|人权|内政|香港|新疆|西藏|一带一路脅|挑釁|灰色地帶|警戒|情勢|國防部|外交部|發言人`,
    String.raw`Verteidigung|Außenpolitik|Außenminister|Diplomat|Botschaft|Konsulat|Gipfel|Vertrag|Krieg|Konflikt|Sanktion|Embargo|NATO|Russland|Ukraine|China|Taiwan|Nordkorea|Iran|Israel|Nahost|Indopazifik|Sicherheit|Bundeswehr|Militär|Streitkräfte|Abhängigkeit|Lieferkette|Handel|Zoll`,
    // 스페인어·노르웨이어·에스토니아어·라트비아어는 외교·안보 낱말만
    String.raw`defensa|ejército|militar|seguridad|exteriores|asuntos exteriores|diplomacia|embajada|tratado|alianza|guerra|conflicto|armas|misil|nuclear|OTAN|ONU|sanciones|embargo|Ucrania|Rusia|China|Taiwán|Corea del Norte|Irán|Israel|Gaza|Oriente Medio|declaración|comunicado|forsvar|militær|sikkerhet|utenriks|diplomati|ambassade|traktat|allianse|krig|konflikt|våpen|missil|atomvåpen|NATO|FN|sanksjoner|Ukraina|Russland|Kina|Taiwan|Nord-Korea|Iran|Israel|Midtøsten|kaitse|julgeolek|väed|välisministeerium|NATO|liitlased|relvad|raketid|sõda|konflikt|aizsardzība|drošība|ārietes|NATO|sabiedrotie|ieroči|raķetes|karš|konflikts`,
  ].join("|"),
  "i",
);

/** 대변인·외교부 피드의 잡음 — 국내 행사·복지·모집·문화·정착 지원 */
const SPOKESPERSON_NOISE = new RegExp(
  [
    String.raw`\b(weekly menu|canteen|parking|hospice|recipe|scholarship|pension fund|lottery|housing|traffic|weather|obituary|funeral|wedding|festival|marathon|concert|exhibition|museum|tourism|promotion|personnel changes?)\b`,
    String.raw`하나원|정착지원|업무협약|위촉|협약|지역사회|복지|지원 사업|연수|간담회|세미나|설명회|채용|모집|공모|전시|행사|축제|공연|체육|문화|관광|청년|학생|장학|기부|봉사|자원봉사|인권위|캠페인|홍보|방송|전자책|발간|기념관|박물관|도서관|아카데미|교육원|대회|시상|표창|유족|장례|추모|위로|참배|방명록|축하|환영|만찬|오찬|조찬|다과|회의실|청사|이전|개청|준공|착공|신축|증축|준공식|업무 개시|출범|출범식|인수인계|마약|보건|의료|방역|구호품|식량 지원|개발 협력|ODA|무상원조|봉사단|파견단(?!.*(?:평화유지|PKO))|포럼|학술|협의회|공동학술|기후환경|평화경제특구`, 
    String.raw`表彰|授与|式典|記念|スポーツ|マラソン|コンサート|展示|視察|観光|文化|芸術|祭|オリンピック|パラリンピック|皇室|園遊会|内閣支持|世論調査|物価高|賃上げ|春闘|年金|医療|福祉|保育|子育て|教育|大学|奨学金|就職|採用|募集|研修|講演|シンポジウム|セミナー|イベント|キャンペーン|博覧会|展覧会|コンクール|表彰式|卒業|入学|成人式|新年|正月|クリスマス|イルミネーション|弔意|逝去|訃報|地震|震災|書簡|見舞い`,
    String.raw`表揚|頒獎|楷模|模範|慶祝|紀念|聯歡|餐會|茶會|晚會|園遊會|營隊|夏令營|冬令營|招生|徵才|職缺|福利|撫卹|榮民|健保|醫療|體育|馬拉松|路跑|音樂|藝文|展覽|參訪|拜會|歡迎|聯誼|役男|晉升|授階|退伍|志工|捐血|義診|慈善|公益|觀光|文化|藝術|學術研討|座談會|說明會|記者會(?!.*(?:國防|外交|兩岸|中共|飛彈|軍演))|招待会|文艺|演出|展览|比赛|运动会|奖学金|招聘|旅游|文化节|电影节|研讨会|座谈会|培训班|研修班|捐赠|义诊|庆祝|活动|举办`,
  ].join("|"),
  "i",
);

/** 대변인·외교부 공식 피드: 외교·안보·군사·분쟁·제재·정상회담이 걸린 발표만 통과시킨다 */
export function spokespersonRelevant(title: string, summary = ""): boolean {
  const text = normalized(title, summary);
  if (!text) return false;
  if (!SPOKESPERSON.test(text)) return false;
  if (SPOKESPERSON_NOISE.test(text)) return false;
  return true;
}
