import { after } from "next/server";
import { Suspense } from "react";
import { getHeroes, getMatchHistory, getRank, getRankAssets, getSteamProfile } from "@/lib/data";
import { DeadlockApiError } from "@/lib/deadlock-api/client";
import type { PlayerMatchHistoryEntry, PlayerRank, RankAsset } from "@/lib/deadlock-api/types";
import { toSteamId64, type AccountId } from "@/lib/steam-id";
import { getDb } from "@/lib/storage/db";
import { purgePlayer, recordProfileView } from "@/lib/storage/repo";

// Invalid ids are rejected with a real 404 in src/proxy.ts, before streaming starts.

export default function PlayerPage({ params }: PageProps<"/player/[accountId]">) {
  return (
    <Suspense fallback={<p className="text-parchment/60">Opening the case file…</p>}>
      <Player params={params} />
    </Suspense>
  );
}

const isProtected = (r: PromiseSettledResult<unknown>) =>
  r.status === "rejected" && r.reason instanceof DeadlockApiError && r.reason.isProtected;

async function Player({ params }: Pick<PageProps<"/player/[accountId]">, "params">) {
  const accountId: AccountId = Number((await params).accountId);

  const results = await Promise.allSettled([getSteamProfile(accountId), getRank(accountId), getMatchHistory(accountId)]);
  // CLAUDE.md: a 403 anywhere means the player opted out. Show nothing about them.
  const db = getDb();
  if (results.some(isProtected)) {
    if (db) after(() => purgePlayer(db, accountId).catch((e) => console.error("purge failed", accountId, e)));
    return <p className="text-parchment/60">This player has opted out of public tracking.</p>;
  }
  const [profile, rank, history] = results.map((r) => (r.status === "fulfilled" ? r.value : null)) as [
    Awaited<ReturnType<typeof getSteamProfile>> | null,
    PlayerRank | null,
    PlayerMatchHistoryEntry[] | null,
  ];
  // Demand-driven storage (PLAN §6): persist after the response is sent, never blocking the page.
  if (db) {
    after(() =>
      recordProfileView(db, accountId, { profile, rank, history }).catch((e) =>
        console.error("recordProfileView failed", accountId, e),
      ),
    );
  }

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
          <RankLine rank={rank} ranks={await getRankAssets().catch(() => [])} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl text-brass">Recent matches</h2>
        <Matches history={history} />
      </section>
    </div>
  );
}

function RankLine({ rank, ranks }: { rank: PlayerRank | null; ranks: RankAsset[] }) {
  if (!rank) return <span className="text-sm text-parchment/60">Rank unavailable right now</span>;
  if (rank.badge === 0) return <span className="text-sm text-parchment/60">Unranked / in placements</span>;
  const tier = ranks.find((r) => r.tier === rank.rank);
  return (
    <span className="text-sm">
      {tier?.name ?? `Tier ${rank.rank}`} {rank.subrank}
    </span>
  );
}

const WIN = 1;
const LOSS = 2;
const OUTCOME_LABEL: Record<number, { label: string; className: string }> = {
  [WIN]: { label: "Win", className: "text-win" },
  [LOSS]: { label: "Loss", className: "text-blood" },
};

async function Matches({ history }: { history: PlayerMatchHistoryEntry[] | null }) {
  if (history === null) return <p className="text-blood">Match history is unavailable right now.</p>;
  if (history.length === 0) {
    return <p className="text-parchment/60">No matches found yet. Coverage depends on deadlock-api ingestion.</p>;
  }

  const heroes = await getHeroes().catch(() => new Map());
  const scored = history.filter((m) => m.player_match_outcome === WIN || m.player_match_outcome === LOSS);
  const wins = scored.filter((m) => m.player_match_outcome === WIN).length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-parchment/60">
        {history.length} matches on record
        {scored.length > 0 && <> · {Math.round((wins / scored.length) * 100)}% win rate</>}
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
          {history.slice(0, 20).map((m) => {
            const outcome = OUTCOME_LABEL[m.player_match_outcome] ?? { label: "—", className: "text-parchment/50" };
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
