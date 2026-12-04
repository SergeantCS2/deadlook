import Link from "next/link";
import { Suspense } from "react";
import { SearchBox } from "@/components/search-box";
import { resolveVanity, searchPlayers } from "@/lib/data";
import { parseSteamInput } from "@/lib/steam-id";

export const metadata = { title: "Search" };

const ERROR_MESSAGES: Record<string, string> = {
  empty: "Enter a Steam profile link, friend code, SteamID, or name.",
  "out-of-range": "That number isn't a valid Steam account ID or SteamID64.",
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<SearchBox />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const error = typeof params.error === "string" ? (ERROR_MESSAGES[params.error] ?? null) : null;

  return (
    <>
      <SearchBox defaultValue={q} />
      {error && <p className="text-blood">{error}</p>}
      {q && !error && (
        <Suspense fallback={<p className="text-parchment/60">Searching…</p>}>
          <Candidates q={q} />
        </Suspense>
      )}
    </>
  );
}

async function Candidates({ q }: { q: string }) {
  const parsed = parseSteamInput(q);
  const [players, vanityId] = await Promise.all([
    searchPlayers(q).catch(() => null),
    parsed.kind === "vanityOrSearch" ? resolveVanity(parsed.vanity).catch(() => null) : null,
  ]);
  return (
    <div className="flex flex-col gap-4">
      {vanityId !== null && (
        <Link href={`/player/${vanityId}`} className="rounded border border-amber px-4 py-3 hover:bg-smoke">
          Steam custom URL <code>/id/{q}</code> belongs to account {vanityId} →
        </Link>
      )}
      <NameResults q={q} players={players} />
    </div>
  );
}

function NameResults({ q, players }: { q: string; players: Awaited<ReturnType<typeof searchPlayers>> | null }) {
  if (players === null) return <p className="text-blood">Search is unavailable right now. Try again shortly.</p>;
  if (players.length === 0) return <p className="text-parchment/60">No players found for “{q}”.</p>;

  return (
    <ul className="divide-y divide-brass/20 rounded border border-brass/40">
      {players.map((p) => (
        <li key={p.account_id}>
          <Link href={`/player/${p.account_id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-smoke">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.avatarmedium} alt="" width={40} height={40} className="rounded" />
            <span className="flex-1">{p.personaname}</span>
            <span className="text-sm text-parchment/50">{p.matches_played_last_30d ?? 0} matches / 30d</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
