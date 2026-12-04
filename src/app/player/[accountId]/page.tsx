import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CoverageMeter } from "@/components/player/coverage-meter";
import { HeroTable } from "@/components/player/hero-table";
import { PeopleList, type PersonStat } from "@/components/player/people-list";
import { Muted, Section, Unavailable } from "@/components/section";
import {
  getEnemyStats,
  getHeroes,
  getHeroStats,
  getIngestStatus,
  getMateStats,
  getMatchHistory,
  getRank,
  getRankAssets,
  getRegion,
  getSteamProfile,
  getSteamProfiles,
} from "@/lib/data";
import type { Guarded } from "@/lib/deadlock-api/guard";
import type { PlayerMatchHistoryEntry, PlayerRank, RankAsset } from "@/lib/deadlock-api/types";
import { formatDate, formatMinutes, formatRegion, formatSouls, kda, winRate } from "@/lib/format";
import { type AccountId, toSteamId64 } from "@/lib/steam-id";
import { getDb } from "@/lib/storage/db";
import { knownOptOuts, schedulePurge, scheduleProfileView } from "@/lib/storage/observe";
import { getRankHistory } from "@/lib/storage/repo";
import { computeCoverage } from "@/lib/views/coverage";

// Invalid ids are rejected with a real 404 in src/proxy.ts, before streaming starts.

export default function PlayerPage({ params }: PageProps<"/player/[accountId]">) {
  return (
    <Suspense fallback={<Muted>Opening the case file…</Muted>}>
      <Player params={params} />
    </Suspense>
  );
}

const isOptedOut = (r: PromiseSettledResult<Guarded<unknown>>) => r.status === "fulfilled" && r.value.optedOut;
/** Data of a guarded read, or null when it failed (or, for secondary sections, opted out). */
const dataOf = <T,>(r: PromiseSettledResult<Guarded<T>> | Guarded<T> | null): T | null => {
  const g = r && "status" in r ? (r.status === "fulfilled" ? r.value : null) : r;
  return g && !g.optedOut ? g.data : null;
};

async function Player({ params }: Pick<PageProps<"/player/[accountId]">, "params">) {
  const accountId: AccountId = Number((await params).accountId);

  const [profileR, rankR, historyR] = await Promise.allSettled([
    getSteamProfile(accountId),
    getRank(accountId),
    getMatchHistory(accountId),
  ]);
  // CLAUDE.md: a 403 anywhere means the player opted out. Show nothing about them.
  if ([profileR, rankR, historyR].some(isOptedOut)) {
    schedulePurge(accountId);
    return <Muted>This player has opted out of public tracking.</Muted>;
  }
  const profile = dataOf(profileR);
  const rank = dataOf(rankR);
  const history = dataOf(historyR);

  // Demand-driven storage (PLAN §6): persisted after the response, humans viewing real accounts only.
  scheduleProfileView(accountId, { profile, rank, history }, (await headers()).get("user-agent"));

  return (
    <div className="flex flex-col gap-10">
      <section className="flex items-center gap-4">
        {profile && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatarfull} alt="" width={96} height={96} className="rounded border border-brass" />
        )}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl text-amber">{profile?.personaname ?? `Player ${accountId}`}</h1>
          <RankLine rank={rank} ranks={await getRankAssets().catch(() => [])} />
          <Suspense>
            <RegionLine accountId={accountId} />
          </Suspense>
          <a className="text-sm text-parchment/60 underline" href={`https://steamcommunity.com/profiles/${toSteamId64(accountId)}`}>
            Steam profile
          </a>
        </div>
      </section>

      <Suspense fallback={<Muted>Checking coverage…</Muted>}>
        <CoverageSection accountId={accountId} history={history} />
      </Suspense>

      <Suspense>
        <RankHistorySection accountId={accountId} />
      </Suspense>

      <Section title="Heroes">
        <Suspense fallback={<Muted>Tallying heroes…</Muted>}>
          <HeroesSection accountId={accountId} />
        </Suspense>
      </Section>

      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Teammates">
          <Suspense fallback={<Muted>Finding associates…</Muted>}>
            <PeopleSection accountId={accountId} kind="mates" />
          </Suspense>
        </Section>
        <Section title="Opponents">
          <Suspense fallback={<Muted>Finding rivals…</Muted>}>
            <PeopleSection accountId={accountId} kind="enemies" />
          </Suspense>
        </Section>
      </div>

      <Section title="Recent matches">
        <Matches history={history} />
      </Section>
    </div>
  );
}

function RankLine({ rank, ranks }: { rank: PlayerRank | null; ranks: RankAsset[] }) {
  if (!rank) return <span className="text-sm text-parchment/60">Rank unavailable right now</span>;
  if (rank.badge === 0) return <span className="text-sm text-parchment/60">Unranked / in placements</span>;
  return <span className="text-sm">{rankName(rank.rank, rank.subrank, ranks)}</span>;
}

/** Per-match badge after the match (tier = leading digits, subrank = last digit) and its change. */
function RankChange({ badge, delta, ranks }: { badge: number | null; delta: number | null; ranks: RankAsset[] }) {
  if (!badge) return <span className="text-parchment/40">—</span>;
  return (
    <span>
      {rankName(Math.floor(badge / 10), badge % 10, ranks)}
      {delta ? <span className={delta > 0 ? "text-win" : "text-blood"}> {delta > 0 ? `+${delta}` : delta}</span> : null}
    </span>
  );
}

const rankName = (tier: number, subrank: number, ranks: RankAsset[]) =>
  `${ranks.find((r) => r.tier === tier)?.name ?? `Tier ${tier}`} ${subrank}`;

async function RegionLine({ accountId }: { accountId: AccountId }) {
  const region = dataOf(await getRegion(accountId).catch(() => null));
  return region?.region ? <span className="text-sm text-parchment/60">{formatRegion(region.region)}</span> : null;
}

async function CoverageSection({ accountId, history }: { accountId: AccountId; history: PlayerMatchHistoryEntry[] | null }) {
  const ingest = dataOf(await getIngestStatus(accountId).catch(() => null));
  await connection(); // computeCoverage reads the current time: must run per request, not at prerender
  return <CoverageMeter coverage={computeCoverage(history, ingest)} />;
}

/** Our own archive (only exists for players looked up before). */
async function RankHistorySection({ accountId }: { accountId: AccountId }) {
  const db = getDb();
  if (!db) return null;
  const [snapshots, ranks] = await Promise.all([
    getRankHistory(db, accountId).catch(() => []),
    getRankAssets().catch(() => []),
  ]);
  if (snapshots.length < 2) return null;
  return (
    <Section title="Rank history">
      <ol className="flex flex-wrap gap-2 text-sm">
        {snapshots.map((s) => (
          <li key={s.capturedAt.toISOString()} className="rounded border border-brass/30 px-2 py-1">
            {s.badge === 0 ? "Unranked" : rankName(s.rank, s.subrank, ranks)}{" "}
            <span className="text-parchment/50">{s.capturedAt.toISOString().slice(0, 10)}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

async function HeroesSection({ accountId }: { accountId: AccountId }) {
  const [statsG, heroes] = await Promise.all([getHeroStats(accountId).catch(() => null), getHeroes().catch(() => new Map())]);
  const stats = dataOf(statsG);
  if (stats === null) return <Unavailable what="Hero stats" />;
  if (stats.length === 0) return <Muted>No hero stats yet.</Muted>;
  return <HeroTable stats={stats} heroes={heroes} />;
}

const TOP_PEOPLE = 10;

/** Loads teammates or opponents as PersonStat rows; null when unavailable. */
const PEOPLE = {
  mates: {
    title: "Teammates",
    winLabel: "together",
    load: async (id: AccountId): Promise<PersonStat[] | null> =>
      dataOf(await getMateStats(id).catch(() => null))?.map((m) => ({ accountId: m.mate_id, wins: m.wins, matches: m.matches_played })) ?? null,
  },
  enemies: {
    title: "Opponents",
    winLabel: "won vs",
    load: async (id: AccountId): Promise<PersonStat[] | null> =>
      dataOf(await getEnemyStats(id).catch(() => null))?.map((e) => ({ accountId: e.enemy_id, wins: e.wins, matches: e.matches_played })) ?? null,
  },
} as const;

async function PeopleSection({ accountId, kind }: { accountId: AccountId; kind: keyof typeof PEOPLE }) {
  const cfg = PEOPLE[kind];
  const rows = await cfg.load(accountId);
  if (rows === null) return <Unavailable what={cfg.title} />;
  const top = rows.sort((a, b) => b.matches - a.matches).slice(0, TOP_PEOPLE * 2); // headroom for hidden profiles
  const ids = top.map((p) => p.accountId);
  const [profiles, optedOut] = await Promise.all([getSteamProfiles(ids).catch(() => null), knownOptOuts(ids)]);
  if (profiles === null) return <Unavailable what={cfg.title} />;
  // Only players with a public profile who haven't opted out are shown.
  const visible = top.filter((p) => profiles.has(p.accountId) && !optedOut.has(p.accountId));
  return (
    <PeopleList
      people={visible.slice(0, TOP_PEOPLE)}
      hiddenCount={top.length - visible.length}
      profiles={profiles}
      winLabel={cfg.winLabel}
    />
  );
}

const WIN = 1;
const LOSS = 2;
const OUTCOME_LABEL: Record<number, { label: string; className: string }> = {
  [WIN]: { label: "Win", className: "text-win" },
  [LOSS]: { label: "Loss", className: "text-blood" },
};

async function Matches({ history }: { history: PlayerMatchHistoryEntry[] | null }) {
  if (history === null) return <Unavailable what="Match history" />;
  if (history.length === 0) return <Muted>No matches found yet.</Muted>;

  const [heroes, ranks] = await Promise.all([getHeroes().catch(() => new Map()), getRankAssets().catch(() => [])]);
  const scored = history.filter((m) => m.player_match_outcome === WIN || m.player_match_outcome === LOSS);
  const wins = scored.filter((m) => m.player_match_outcome === WIN).length;

  return (
    <div className="flex flex-col gap-3">
      <Muted>
        {history.length} matches on record
        {scored.length > 0 && <> · {winRate(wins, scored.length)} win rate</>}
      </Muted>
      <table className="w-full text-left text-sm">
        <thead className="text-parchment/50">
          <tr>
            <th className="py-1">Hero</th>
            <th>Result</th>
            <th>K / D / A</th>
            <th>Souls</th>
            <th>Rank</th>
            <th>Duration</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-brass/20">
          {history.slice(0, 20).map((m) => {
            const outcome = OUTCOME_LABEL[m.player_match_outcome] ?? { label: "—", className: "text-parchment/50" };
            return (
              <tr key={m.match_id}>
                <td className="py-2">
                  <Link className="underline decoration-brass/40 hover:text-amber" href={`/match/${m.match_id}`}>
                    {heroes.get(m.hero_id)?.name ?? `Hero ${m.hero_id}`}
                  </Link>
                </td>
                <td className={outcome.className}>{outcome.label}</td>
                <td>{kda(m.player_kills, m.player_deaths, m.player_assists)}</td>
                <td>{formatSouls(m.net_worth)}</td>
                <td>
                  <RankChange badge={m.ranked_display_badge} delta={m.ranked_delta} ranks={ranks} />
                </td>
                <td>{formatMinutes(m.match_duration_s)}</td>
                <td>{formatDate(m.start_time)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
