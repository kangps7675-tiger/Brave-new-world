import Link from "next/link";
import type { ReactNode } from "react";
import { GLOBE_ENTER_HREF } from "@/lib/navExits";
import type { RegionChannelConfig } from "@/lib/regionChannel/types";
import { DensityBadge } from "./DensityBadge";

/** 지역 채널 한 장의 겉틀. 안쪽 내용(지도·숫자 문단)은 채널이 넣는다 */
export function RegionChannelFrame({ config, children }: { config: RegionChannelConfig; children: ReactNode }) {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-12 text-white/80">
      <nav aria-label="이동" className="mb-8 text-xs text-white/40">
        <Link href={GLOBE_ENTER_HREF} className="underline underline-offset-4 hover:text-white/70">
          지구본으로
        </Link>
      </nav>
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-white">{config.title}</h1>
        <p className="mt-3 text-base leading-relaxed text-white/65">{config.intro}</p>
      </header>
      <div className="mt-6">
        <DensityBadge density={config.density} />
      </div>
      {children}
      {config.comingSoon.length > 0 ? (
        <section className="mt-12 border-t border-white/10 pt-6">
          <h2 className="text-sm font-semibold text-white/70">준비 중</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-white/50">
            {config.comingSoon.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
