import { describe, expect, it } from "vitest";
import {
  classifySoftNews,
  isSportsOrEntertainmentText,
} from "@/lib/news/sportEntertainmentNoise";

/**
 * 2026-12-13 실서버 `?lang=en` Live flashes 맨 위에 올라온 기사.
 * 제목 그대로를 고정해 둔다 — 이 글이 다시 속보 후보가 되면 여기서 먼저 걸린다.
 */
const CRICKET_CASE =
  "IND vs SL: Virat Kohli's 53rd ODI ton lights up India-Sri Lanka clash…";

describe("스포츠·연예 기사 걸러 내기", () => {
  describe("스포츠로 본다", () => {
    it("실제 사례 — 53rd ODI ton 기사", () => {
      expect(classifySoftNews(CRICKET_CASE)).toBe("sports");
      expect(isSportsOrEntertainmentText(CRICKET_CASE)).toBe(true);
    });

    it("ODI가 빠져도 서수 타격 기록과 대진이 남으면 스포츠다", () => {
      expect(
        classifySoftNews("Kohli's 53rd ton lights up India-Sri Lanka clash"),
      ).toBe("sports");
    });

    it("크리켓 기록 낱말(wicket)만으로도 스포츠다", () => {
      expect(
        classifySoftNews("India bowl out Sri Lanka for 230, win by five wickets"),
      ).toBe("sports");
    });

    it("리그·대회 이름", () => {
      expect(classifySoftNews("IPL 2027 auction: franchises spend big")).toBe("sports");
      expect(classifySoftNews("T20 World Cup final: India set 176 for South Africa")).toBe(
        "sports",
      );
      expect(classifySoftNews("Novak Djokovic wins Wimbledon final in four sets")).toBe(
        "sports",
      );
      expect(classifySoftNews("Esports: T1 beat Gen.G to reach the LCK final")).toBe(
        "sports",
      );
    });

    it("축구·미식축구·농구 — 리그 이름이나 선수 이름이 붙으면 스포츠다", () => {
      expect(classifySoftNews("Manchester City beat Arsenal 2-1 in the Premier League")).toBe(
        "sports",
      );
      expect(classifySoftNews("Lakers edge Celtics 112-108 as LeBron James scores 30")).toBe(
        "sports",
      );
      expect(classifySoftNews("Chiefs win Super Bowl rematch in overtime")).toBe("sports");
    });

    it("종목 이름 + 경기 형태", () => {
      expect(classifySoftNews("Cricket: Sri Lanka name squad for the two-match series")).toBe(
        "sports",
      );
      expect(classifySoftNews("Football: home side loses the final on penalties")).toBe(
        "sports",
      );
      expect(classifySoftNews("Tennis: Alcaraz beats Sinner in five sets")).toBe("sports");
    });

    it("성만 나오는 크리켓 제목 — 기록을 만든 동작이 붙으면 스포츠다", () => {
      expect(
        classifySoftNews("India vs Sri Lanka: Fired-up Kohli slams statement century"),
      ).toBe("sports");
      expect(
        classifySoftNews("Rohit, Virat centuries power India to 340 against Sri Lanka"),
      ).toBe("sports");
      expect(
        classifySoftNews("Kohli, Rohit smash centuries but Sri Lanka bundle out India for 340"),
      ).toBe("sports");
      expect(classifySoftNews("Sri Lanka bowl; India pick Jadeja, Reddy and Kuldeep")).toBe(
        "sports",
      );
    });

    it("한국어 종목·기록 낱말", () => {
      expect(classifySoftNews("손흥민 멀티골, 토트넘 3-1 승리")).toBe("sports");
      expect(classifySoftNews("한국 야구대표팀, 아시안게임 4강 진출")).toBe("sports");
      expect(classifySoftNews("프로야구 개막전 매진… 홈런 4방")).toBe("sports");
    });
  });

  describe("연예로 본다", () => {
    it("영문 연예", () => {
      expect(classifySoftNews("Bollywood star's film tops the box office")).toBe(
        "entertainment",
      );
      expect(classifySoftNews("Grammy 2027 nominations announced")).toBe("entertainment");
      expect(classifySoftNews("K-pop group's album release breaks a Billboard record")).toBe(
        "entertainment",
      );
    });

    it("한국어 연예", () => {
      expect(classifySoftNews("아이돌 그룹 컴백… 음원 차트 1위")).toBe("entertainment");
      expect(classifySoftNews("영화제 시상식에서 연예인들 총출동")).toBe("entertainment");
    });
  });

  describe("지정학 기사는 건드리지 않는다", () => {
    it("clash가 실제 교전일 때", () => {
      expect(
        classifySoftNews("Clashes erupt along India-Pakistan border, two soldiers killed"),
      ).toBeNull();
      expect(
        classifySoftNews("Border clash leaves two Indian soldiers wounded in Ladakh"),
      ).toBeNull();
    });

    it("strike가 실제 타격일 때", () => {
      expect(classifySoftNews("Russia launches missile strike on Kyiv's power grid")).toBeNull();
      expect(classifySoftNews("Houthi drone strike hits tanker in Red Sea")).toBeNull();
    });

    it("경기장·경기 낱말이 섞여도 전장·사상 낱말이 있으면 지정학 기사다", () => {
      expect(
        classifySoftNews("Missile hits football stadium in Kharkiv, killing six"),
      ).toBeNull();
      expect(
        classifySoftNews("Strike on sports complex in Gaza wounds 12, officials say"),
      ).toBeNull();
      expect(
        classifySoftNews("Olympic truce broken as Russian offensive kills 20 in Mariupol"),
      ).toBeNull();
    });

    it("다른 군사 보도", () => {
      expect(classifySoftNews("India says Pakistan troops violated ceasefire along Line of Control")).toBeNull();
      expect(classifySoftNews("North Korea fires ballistic missile over Japan")).toBeNull();
      expect(classifySoftNews("Sri Lanka navy arrests Indian fishermen near Katchatheevu")).toBeNull();
      expect(classifySoftNews("China holds military drills near Taiwan")).toBeNull();
      expect(classifySoftNews("Ukraine repels Russian assault near Bakhmut")).toBeNull();
      expect(classifySoftNews("북한, 동해로 탄도미사일 발사")).toBeNull();
      expect(classifySoftNews("러시아군, 우크라이나 전력망 공습")).toBeNull();
    });

    it("외교 기사에 스친 종목 단어", () => {
      expect(
        classifySoftNews("Key players in the talks arrive in Geneva for a final round"),
      ).toBeNull();
      expect(
        classifySoftNews("Sporting events cancelled as security worsens in the region"),
      ).toBeNull();
    });

    it("이름이 겹치는 인물 — Oscar Arias는 연예가 아니다", () => {
      expect(classifySoftNews("Oscar Arias, former Costa Rica president, dies at 86")).toBeNull();
    });

    it("비유로 쓴 경기 낱말 — 주간 정리 기사", () => {
      expect(
        classifySoftNews(
          "AfD breaks through, Putin's four-hour marathon, bye-bye Bibi: The stories that shaped the week Germany's AfD won its first governorship, Putin held his annual Q&A",
        ),
      ).toBeNull();
      expect(classifySoftNews("Summit ends after marathon talks, leaders won a joint statement")).toBeNull();
      expect(classifySoftNews("Arab League won backing for the reconstruction plan")).toBeNull();
      expect(classifySoftNews("A century after the war, Europe hit a new low")).toBeNull();
      expect(classifySoftNews("China marks a century of humiliation")).toBeNull();
      expect(
        classifySoftNews(
          "AfD 돌파, 푸틴의 4시간 마라톤, 안녕 비비: 이번 주를 형성한 이야기들 독일 AfD가 첫 총재직을 획득했고",
        ),
      ).toBeNull();
    });
  });

  it("빈 문자열은 어느 쪽도 아니다", () => {
    expect(classifySoftNews("")).toBeNull();
    expect(classifySoftNews("   ")).toBeNull();
    expect(classifySoftNews(null)).toBeNull();
  });
});

describe("6차 점검 — 크리켓 선수·포지션 이름", () => {
  it("「spinner」와 선수 이름만 있는 크리켓 기사를 스포츠로 본다", () => {
    expect(
      classifySoftNews("'World-class spinner': Varun Chakravarthy hails Axar Patel after India's win over Sri Lanka"),
    ).toBe("sports");
  });
});
