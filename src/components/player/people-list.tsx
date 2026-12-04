import Link from "next/link";
import { Muted } from "@/components/section";
import type { SteamProfile } from "@/lib/deadlock-api/types";
import { winRate } from "@/lib/format";

export interface PersonStat {
  accountId: number;
  wins: number;
  matches: number;
}

/** Teammates or opponents. Only players with a public profile are shown (opted-out accounts are omitted upstream). */
export function PeopleList({ people, profiles, winLabel }: { people: PersonStat[]; profiles: Map<number, SteamProfile>; winLabel: string }) {
  const visible = people.filter((p) => profiles.has(p.accountId));
  if (visible.length === 0) return <Muted>No players on record.</Muted>;
  return (
    <ul className="divide-y divide-brass/20 rounded border border-brass/40 text-sm">
      {visible.map((p) => {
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
  );
}
