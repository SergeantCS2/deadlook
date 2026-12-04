import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getHeroes, getMatchHistory, getRank, getRanks, getSteamProfile } from "@/lib/data";
import { DeadlockApiError } from "@/lib/deadlock-api/client";
import type { PlayerMatchHistoryEntry } from "@/lib/deadlock-api/types";
import { isValidAccountId, toSteamId64, type AccountId } from "@/lib/steam-id";

export default function PlayerPage({ params }: PageProps<"/player/[accountId]">) {
  return (
    <Suspense fallback={<p className="text-parchment/60">Opening the case file…</p>}>
      <Player params={params} />
    </Suspense>
  );
}

async function Player({ params }: Pick<PageProps<"/player/[accountId]">, "params">) {
  const { accountId: raw } = await params;
  const accountId = Number(raw);
  if (!/^\d+$/.test(raw) || !isValidAccountId(accountId)) notFound();

  const profile = await getSteamProfile(accountId).catch(() => null);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex items-center gap-4">
        {profile && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatarfull} alt="" width={96} height={96} className="rounded border border-brass" />
        )}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl text-amber">{profile?.personaname ?? `Player ${accountId}`}</h1>
          <a
            className="text-sm text-parchment/60 underline"
            href={`https://steamcommunity.com/profiles/${toSteamId64(accountId)}`}
          >
            Steam profile
          </a>
          <Suspense fallback={<span className="text-sm text-parchment/60">Rank…</span>}>
            <RankBadge accountId={accountId} />
          </Suspense>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl text-brass">Recent matches</h2>
        <Suspense fallback={<p className="text-parchment/60">Fetching matches…</p>}>
          <Matches accountId={accountId} />
        </Suspense>
      </section>
    </div>
  );
}

async function RankBadge({ accountId }: { accountId: AccountId }) {
  const [rank, ranks] = await Promise.all([getRank(accountId).catch(() => null), getRanks().catch(() => [])]);
  if (!rank || rank.badge === 0) return <span className="text-sm text-parchment/60">Unranked / in placements</span>;
  const tier = ranks.find((r) => r.tier === rank.rank);
  return (
    <span className="text-sm">
      {tier?.name ?? `Tier ${rank.rank}`} {rank.subrank}
    </span>
  );
}

const OUTCOME: Record<number, { label: string; className: string }> = {
  1: { label: "Win", className: "text-win" },
  2: { label: "Loss", className: "text-blood" },
};

async function Matches({ accountId }: { accountId: AccountId }) {
  let matches: PlayerMatchHistoryEntry[];
  try {
    matches = await getMatchHistory(accountId);
  } catch (e) {
    if (e instanceof DeadlockApiError && e.isProtected) {
      return <p className="text-parchment/60">This player has opted out of public tracking.</p>;
    }
    return <p className="text-blood">Match history is unavailable right now.</p>;
  }
  if (matches.length === 0) {
    return <p className="text-parchment/60">No matches found yet. Coverage depends on deadlock-api ingestion.</p>;
  }

  const heroes = await getHeroes().catch(() => new Map());
  const recent = matches.slice(0, 20);
  const wins = matches.filter((m) => m.player_match_outcome === 1).length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-parchment/60">
        {matches.length} matches on record · {Math.round((wins / matches.length) * 100)}% win rate
      </p>
      <table className="w-full text-left text-sm">
        <thead className="text-parchment/50">
          <tr>
            <th className="py-1">Hero</th>
            <th>Result</th>
            <th>K / D / A</th>
            <th>Souls</th>
            <th>Duration</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-brass/20">
          {recent.map((m) => {
            const outcome = OUTCOME[m.player_match_outcome] ?? { label: "—", className: "text-parchment/50" };
            return (
              <tr key={m.match_id}>
                <td className="py-2">{heroes.get(m.hero_id)?.name ?? `Hero ${m.hero_id}`}</td>
                <td className={outcome.className}>{outcome.label}</td>
                <td>
                  {m.player_kills} / {m.player_deaths} / {m.player_assists}
                </td>
                <td>{m.net_worth.toLocaleString("en-US")}</td>
                <td>{Math.round(m.match_duration_s / 60)}m</td>
                <td>{new Date(m.start_time * 1000).toISOString().slice(0, 10)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
