import Link from "next/link";
import { Suspense } from "react";
import { Muted, Unavailable } from "@/components/section";
import { getHeroes, getItems, getMatch, getSteamProfiles } from "@/lib/data";
import type { HeroAsset, SteamProfile } from "@/lib/deadlock-api/types";
import { formatDate, formatMinutes, formatSouls, kda } from "@/lib/format";
import type { MatchPlayerView } from "@/lib/views/match";

// Invalid match ids get a real 404 in src/proxy.ts.

export default function MatchPage({ params }: PageProps<"/match/[matchId]">) {
  return (
    <Suspense fallback={<Muted>Pulling the case file…</Muted>}>
      <Match params={params} />
    </Suspense>
  );
}

type Items = Awaited<ReturnType<typeof getItems>>;
const TEAM_NAME = ["Amber", "Sapphire"] as const;

async function Match({ params }: Pick<PageProps<"/match/[matchId]">, "params">) {
  const matchId = Number((await params).matchId);
  const match = await getMatch(matchId).catch(() => null);
  if (!match) return <Unavailable what={`Match ${matchId}`} />;

  const accountIds = match.teams.flat().map((p) => p.accountId);
  const [profiles, heroes, items] = await Promise.all([
    getSteamProfiles(accountIds).catch(() => new Map<number, SteamProfile>()),
    getHeroes().catch(() => new Map<number, HeroAsset>()),
    getItems().catch(() => new Map() as Items),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl text-amber">Case No. {match.matchId}</h1>
        <Muted>
          {formatDate(match.startTime)} · {formatMinutes(match.durationS)} · {TEAM_NAME[match.winningTeam] ?? "Unknown"} victory
        </Muted>
      </header>
      {match.teams.map((team, i) => (
        <section key={i} className="flex flex-col gap-2">
          <h2 className={`font-display text-xl ${i === 0 ? "text-amber" : "text-sapphire"}`}>
            {TEAM_NAME[i]} {match.winningTeam === i && <span className="text-win">· Won</span>}
          </h2>
          <TeamTable players={team} profiles={profiles} heroes={heroes} items={items} />
        </section>
      ))}
    </div>
  );
}

function TeamTable({
  players,
  profiles,
  heroes,
  items,
}: {
  players: MatchPlayerView[];
  profiles: Map<number, SteamProfile>;
  heroes: Map<number, HeroAsset>;
  items: Items;
}) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-parchment/50">
        <tr>
          <th className="py-1">Player</th>
          <th>Hero</th>
          <th>K / D / A</th>
          <th>Souls</th>
          <th>LH / D</th>
          <th>Lvl</th>
          <th>Build</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-brass/20">
        {players.map((p) => {
          const profile = profiles.get(p.accountId);
          return (
            <tr key={p.accountId} className="align-top">
              <td className="py-2">
                {/* Opted-out / unknown accounts are shown without name or link. */}
                {profile ? (
                  <Link className="underline decoration-brass/40 hover:text-amber" href={`/player/${p.accountId}`}>
                    {profile.personaname}
                  </Link>
                ) : (
                  <span className="text-parchment/50">Hidden player</span>
                )}
              </td>
              <td>{heroes.get(p.heroId)?.name ?? `Hero ${p.heroId}`}</td>
              <td>{kda(p.kills, p.deaths, p.assists)}</td>
              <td>{formatSouls(p.netWorth)}</td>
              <td>
                {p.lastHits} / {p.denies}
              </td>
              <td>{p.level}</td>
              <td className="max-w-xs text-xs text-parchment/70">
                {p.finalItemIds
                  .map((id) => items.get(id)?.name)
                  .filter(Boolean)
                  .join(", ") || "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
