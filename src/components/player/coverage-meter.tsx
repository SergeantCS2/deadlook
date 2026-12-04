import { Muted } from "@/components/section";
import { formatDate } from "@/lib/format";
import type { Coverage } from "@/lib/views/coverage";

const LABEL: Record<Coverage["level"], string> = {
  good: "Live — this player's matches are being collected as they happen.",
  partial: "Partial — we only have matches the community data pipeline happened to find.",
  stale: "Stale — no new matches found in over 30 days.",
  none: "No matches on record yet.",
  unknown: "Unknown — match history couldn't be loaded right now.",
};

export function CoverageMeter({ coverage }: { coverage: Coverage }) {
  return (
    <div className="rounded border border-brass/40 px-4 py-3 text-sm">
      <p>
        <span className="font-semibold text-amber">Coverage:</span> {LABEL[coverage.level]}
      </p>
      <Muted>
        {coverage.matchesOnRecord} matches on record
        {coverage.lastMatchAt && <> · latest {formatDate(coverage.lastMatchAt)}</>}
      </Muted>
      {!coverage.liveIngest && (
        <Muted>
          Missing games? Run the{" "}
          <a className="underline" href="https://deadlock-api.com/ingest-cache">
            deadlock-api ingest tool
          </a>{" "}
          to upload your matches; every tracker built on this data benefits.
        </Muted>
      )}
    </div>
  );
}
