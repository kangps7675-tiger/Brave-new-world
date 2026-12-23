import { describe, expect, it } from "vitest";
import { defenseOpsRelevant, spokespersonRelevant } from "./defenseRelevance";

describe("국방부·군 피드 관련성 게이트", () => {
  it("작전·전개·훈련·영공/해협 침범·미사일·ADIZ·무기체계·긴급성명은 남긴다", () => {
    expect(defenseOpsRelevant("North Korea fires ballistic missile toward the East Sea")).toBe(true);
    expect(defenseOpsRelevant("PLA aircraft crosses Taiwan Strait median line, ADIZ incursion")).toBe(true);
    expect(defenseOpsRelevant("Japanese Self-Defense Forces scramble jets after airspace violation")).toBe(true);
    expect(defenseOpsRelevant("Bundeswehr verlegt Truppen und übt Manöver in der Ostsee")).toBe(true);
    expect(defenseOpsRelevant("Estonian Division-led multinational exercise Pikne 2026 concludes")).toBe(true);
    expect(defenseOpsRelevant("España dirigirá en mayo de 2027 el ejercicio SEABORDER")).toBe(true);
    expect(defenseOpsRelevant("한미 국방장관회담 공동발표문")).toBe(true);
    expect(defenseOpsRelevant("국방부, 일 국가안전보장전략 독도 영유권 기술 관련 항의")).toBe(true);
    expect(defenseOpsRelevant("中共解放軍臺海周邊海、空域動態")).toBe(true);
    expect(defenseOpsRelevant("國防部發布新聞稿，針對「中共執行聯合戰備警巡」乙情說明")).toBe(true);
    expect(defenseOpsRelevant("北朝鮮のミサイル等関連情報（続報）について")).toBe(true);
    expect(defenseOpsRelevant("防衛政策｜「国家安全保障戦略」を掲載")).toBe(true);
    expect(defenseOpsRelevant("NATO fighter jets intercept Russian aircraft over Baltic Sea")).toBe(true);
  });

  it("행사·표창·복지·모집·인사·입찰·전자책 같은 잡음은 버린다", () => {
    expect(defenseOpsRelevant("국방부, 「대한민국의 미래, 국군사관학교」 전자책(e-book) 발간")).toBe(false);
    expect(defenseOpsRelevant("국방홍보원-국회사무처, 국민의 알 권리 증진 위한 방송 협력 강화")).toBe(false);
    expect(defenseOpsRelevant("6·25 전사자 발굴유해 213위 조국의 품으로")).toBe(false);
    expect(defenseOpsRelevant("陸軍司令部發布新聞稿，說明「115年國防知性之旅－成功嶺營區開放活動日期調整」乙情")).toBe(false);
    expect(defenseOpsRelevant("國防部發布新聞稿，針對「召開『薔琵颱風』災害應變中心管制會議」乙情說明")).toBe(false);
    expect(defenseOpsRelevant("防衛省について｜小田原防衛副大臣の動静（表敬、慰問）を更新")).toBe(false);
    expect(defenseOpsRelevant("報道・白書・広報イベント｜防衛問題セミナー情報を更新")).toBe(false);
    expect(defenseOpsRelevant("予算・調達｜内部部局（一般競争入札）を更新")).toBe(false);
    expect(defenseOpsRelevant("Rede von Boris Pistorius beim Zentralrat der Juden in Deutschland")).toBe(false);
    expect(defenseOpsRelevant("Gemeindetag des Zentralrats: Pistorius erinnert an Verantwortung")).toBe(false);
    expect(defenseOpsRelevant("Permanent Secretary honours U.S. Army service members with medals")).toBe(false);
    expect(defenseOpsRelevant("Margarita Robles a los integrantes de la BRILIB XLV condecorados hoy")).toBe(false);
    expect(defenseOpsRelevant("Weekly canteen menu for staff")).toBe(false);
    expect(defenseOpsRelevant("")).toBe(false);
  });

  it("잡음 낱말이 있어도 미사일 발사·침범처럼 명백한 긴급 사안은 남긴다", () => {
    expect(defenseOpsRelevant("Ceremony day: North Korea fires ballistic missile, airspace violation alert")).toBe(true);
    expect(defenseOpsRelevant("행사 안내와 무관하게 미사일 발사로 긴급 대응")).toBe(true);
  });

  it("HTML 조각·문자 참조가 섞여도 같은 판정을 낸다", () => {
    expect(defenseOpsRelevant("<b>Missile</b> launch&nbsp;test")).toBe(true);
    expect(defenseOpsRelevant("&lt;tag&gt; only markup")).toBe(false);
  });
});

describe("대변인·외교부 피드 관련성 게이트", () => {
  it("외교·안보·군사·분쟁·제재·정상회담 발표는 남긴다", () => {
    expect(spokespersonRelevant("MOFA response to China's Taiwan Affairs Office remarks")).toBe(true);
    expect(spokespersonRelevant("Joint Statement on North Korea sanctions")).toBe(true);
    expect(spokespersonRelevant("대한민국 통일부, 대북 정책 발표")).toBe(true);
    expect(spokespersonRelevant("高市総理は安全保障関連「三文書」閣議決定等についての会見を行いました")).toBe(true);
    expect(spokespersonRelevant("内閣官房長官談話を掲載しました")).toBe(true);
    expect(spokespersonRelevant("Press briefing on Ukraine ceasefire talks")).toBe(true);
  });

  it("국내 행사·복지·정착 지원·문화·세미나는 버린다", () => {
    expect(spokespersonRelevant("하나원 화천분소·화천군 업무협약 체결")).toBe(false);
    expect(spokespersonRelevant("「2026 평화 통일미래 콘텐츠 공모전」 시상식 개최")).toBe(false);
    expect(spokespersonRelevant("「남북 기후환경 민관협의회 학술 포럼」 개최")).toBe(false);
    expect(spokespersonRelevant("高市総理は国連加盟７０周年記念式典に出席しました")).toBe(false);
    expect(spokespersonRelevant("ポール・マーティン元カナダ首相の逝去を受けた弔意メッセージの発出")).toBe(false);
    expect(spokespersonRelevant("Parking FAQs")).toBe(false);
    expect(spokespersonRelevant("")).toBe(false);
  });
});

describe("러시아·중국·동유럽·북유럽·중동 확장 소스 관련성", () => {
  it("러시아어 크렘린·타스 기사에서 작전·무기·전개만 남긴다", () => {
    expect(defenseOpsRelevant("Расширенное заседание коллегии Минобороны")).toBe(true);
    expect(defenseOpsRelevant("Российские военные провели пуск ракеты и учения флота")).toBe(true);
    expect(defenseOpsRelevant("Поздравление с Днём работника органов безопасности")).toBe(false);
    expect(defenseOpsRelevant("250-летие Большого театра")).toBe(false);
    expect(defenseOpsRelevant("Ukrainian attack on Crimean Bridge sought to worsen Crimeans' quality of life")).toBe(true);
  });

  it("스웨덴·네덜란드·루마니아어 작전 기사와 잡음을 가른다", () => {
    expect(defenseOpsRelevant("Försvarsmakten genomför övning i Östersjön")).toBe(true);
    expect(defenseOpsRelevant("Defensie houdt oefening met gevechtsvliegtuigen")).toBe(true);
    expect(defenseOpsRelevant("România desfășoară exercițiu militar în Marea Neagră")).toBe(true);
    expect(defenseOpsRelevant("Ceremonii în memoria eroilor căzuți pentru victoria Revoluției Române")).toBe(false);
    expect(defenseOpsRelevant("Concurs de fotbal organizat de școală")).toBe(false);
    expect(defenseOpsRelevant("Laatste veteraan Slag in Javazee overleden")).toBe(false);
  });

  it("중국 국방부·외교부 간체 표기 기사에서 군사·외교 발표만 남긴다", () => {
    expect(defenseOpsRelevant("我国成功发射卫星互联网低轨32组卫星")).toBe(true);
    expect(defenseOpsRelevant("东部战区组织台海周边联合演训")).toBe(true);
    expect(defenseOpsRelevant("中国大市场 潜力如何变势能——学习领会中央经济工作会议精神述评之一")).toBe(false);
    expect(spokespersonRelevant("王毅会见吉尔吉斯斯坦外长库鲁巴耶夫")).toBe(true);
    expect(spokespersonRelevant("王毅宣布世界人工智能合作组织正式投入实体化运行")).toBe(true);
    expect(spokespersonRelevant("外交部举办庆祝活动")).toBe(false);
    expect(spokespersonRelevant("王毅会见吉尔吉斯斯坦外长库鲁巴耶夫")).toBe(true);
  });
});
