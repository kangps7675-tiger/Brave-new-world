"use client";

import Link from "next/link";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { GLOBE_ENTER_HREF } from "@/lib/navExits";

export function LandingOpenLink({ className, label }: { className: string; label?: string }) {
  const lang = useLandingLanguage();
  return (
    <Link href={GLOBE_ENTER_HREF} className={className}>
      {label ?? pick(lang, "지구본 열기", "Open the globe")}
    </Link>
  );
}
