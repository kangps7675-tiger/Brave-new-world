import type { RegionChannelDensity } from "@/lib/regionChannel/types";

/** 채널이 쓰는 자료가 얼마나 촘촘한지. 등급과 그 뜻을 같이 보여 준다 */
export function DensityBadge({ density }: { density: RegionChannelDensity }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
      <p className="text-sm text-white/80">
        <span className="mr-2 inline-block rounded border border-white/25 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">
          자료 밀도 {density.grade}
        </span>
        {density.label}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-white/55">{density.note}</p>
    </div>
  );
}
