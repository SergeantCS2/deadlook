import Link from "next/link";
import { Suspense } from "react";
import { Muted, Unavailable } from "@/components/section";
import { getHeroes, getItems, getMatch, getRankAssets, getSteamProfiles } from "@/lib/data";
import { knownOptOuts } from "@/lib/storage/observe";
import type { HeroAsset, RankAsset, SteamProfile } from "@/lib/deadlock-api/types";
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
const badgeName = (badge: number, ranks: RankAsset[]) =>
  `${ranks.find((r) => r.tier === Math.floor(badge / 10))?.name ?? `Tier ${Math.floor(badge / 10)}`} ${badge % 10}`;

async function Match({ params }: Pick<PageProps<"/match/[matchId]">, "params">) {
  const matchId = Number((await params).matchId);
  const match = await getMatch(matchId).catch(() => null);
  if (!match) return <Unavailable what={`Match ${matchId}`} />;

  const accountIds = match.teams.flat().map((p) => p.accountId);
  const [profilesOrNull, optedOut, heroes, items, ranks] = await Promise.all([
    getSteamProfiles(accountIds).catch(() => null),
    knownOptOuts(accountIds),
    getHeroes().catch(() => new Map<number, HeroAsset>()),
    getItems().catch(() => new Map() as Items),
    getRankAssets().catch(() => [] as RankAsset[]),
  ]);
  // Without profiles we can't tell who opted out, so don't show the scoreboard at all.
  if (profilesOrNull === null) return <Unavailable what="Scoreboard" />;
  const profiles = new Map([...profilesOrNull].filter(([id]) => !optedOut.has(id)));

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
          {match.averageBadge[i] ? <Muted>Average rank: {badgeName(match.averageBadge[i]!, ranks)}</Muted> : null}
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
          <th>Damage</th>
          <th>LH / D</th>
          <th>Lvl</th>
          <th>Build</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-brass/20">
        {players.map((p) => {
          const profile = profiles.get(p.accountId);
          // Opted-out / unknown accounts: show nothing about them, only that a seat was taken.
          if (!profile) {
            return (
              <tr key={p.accountId}>
                <td className="py-2 text-parchment/50" colSpan={8}>
                  Hidden player
                </td>
              </tr>
            );
          }
          return (
            <tr key={p.accountId} className="align-top">
              <td className="py-2">
                <Link className="underline decoration-brass/40 hover:text-amber" href={`/player/${p.accountId}`}>
                  {profile.personaname}
                </Link>
              </td>
              <td>{heroes.get(p.heroId)?.name ?? `Hero ${p.heroId}`}</td>
              <td>{kda(p.kills, p.deaths, p.assists)}</td>
              <td>{formatSouls(p.netWorth)}</td>
              <td>{p.heroDamage === null ? "—" : formatSouls(p.heroDamage)}</td>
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
