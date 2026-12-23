"use client";

import { ParchmentLetter } from "@/components/ParchmentLetter";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { markAppUpdateSeen, type AppUpdate } from "@/lib/appUpdates";
import { trackEvent } from "@/lib/trackClient";

type Props = {
  lang: LabelLanguage;
  update: AppUpdate;
  onDismiss: () => void;
};

/**
 * 업데이트 안내 — 등불·웰컴과 같은 양피지.
 * 문구가 길어져도 편지 본문으로 읽히게.
 */
export function WhatsNewModal({ lang, update, onDismiss }: Props) {
  const ko = lang !== "en";
  const paragraphs = ko ? update.paragraphsKo : update.paragraphsEn;
  const title = ko ? update.titleKo : update.titleEn;

  function finish() {
    markAppUpdateSeen(update.id);
    trackEvent("whats_new_dismiss", { id: update.id, via: "dismiss" }, { lang: ko ? "ko" : "en" });
    onDismiss();
  }

  return (
    <ParchmentLetter
      lang={lang}
      title={title}
      paragraphs={paragraphs}
      backMark={ko ? "새 소식" : "What's new"}
      backSub={"CrossCheckGlobe"}
      ctaLabel={ko ? (update.ctaKo ?? "알겠어요") : (update.ctaEn ?? "Got it")}
      onContinue={finish}
      titleId="whats-new-title"
      zIndexClass="z-[800]"
    />
  );
}
