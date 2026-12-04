import Link from "next/link";
import { Muted } from "@/components/section";
import type { SteamProfile } from "@/lib/deadlock-api/types";
import { winRate } from "@/lib/format";

export interface PersonStat {
  accountId: number;
  wins: number;
  matches: number;
}

/** Teammates or opponents. The caller filters out hidden players and passes how many were hidden. */
export function PeopleList({
  people,
  hiddenCount,
  profiles,
  winLabel,
}: {
  people: PersonStat[];
  hiddenCount: number;
  profiles: Map<number, SteamProfile>;
  winLabel: string;
}) {
  const hiddenNote = hiddenCount > 0 && <Muted>{hiddenCount} player(s) without a public profile not shown.</Muted>;
  if (people.length === 0) return <>{hiddenNote || <Muted>No players on record.</Muted>}</>;
  return (
    <>
    <ul className="divide-y divide-brass/20 rounded border border-brass/40 text-sm">
      {people.map((p) => {
        const profile = profiles.get(p.accountId)!;
        return (
          <li key={p.accountId}>
            <Link href={`/player/${p.accountId}`} className="flex items-center gap-3 px-3 py-2 hover:bg-smoke">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={profile.avatar} alt="" width={24} height={24} className="rounded" />
              <span className="flex-1 truncate">{profile.personaname}</span>
              <span className="text-parchment/60">{p.matches} games</span>
              <span className="w-24 text-right">
                {winRate(p.wins, p.matches)} {winLabel}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
    {hiddenNote}
    </>
  );
}
