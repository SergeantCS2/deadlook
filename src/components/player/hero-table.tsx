import type { HeroAsset, PlayerHeroStats } from "@/lib/deadlock-api/types";
import { formatMinutes, winRate } from "@/lib/format";

export function HeroTable({ stats, heroes }: { stats: PlayerHeroStats[]; heroes: Map<number, HeroAsset> }) {
  const rows = [...stats].sort((a, b) => b.matches_played - a.matches_played);
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-parchment/50">
        <tr>
          <th className="py-1">Hero</th>
          <th>Matches</th>
          <th>Win rate</th>
          <th>KDA</th>
          <th>Time played</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-brass/20">
        {rows.map((h) => (
          <tr key={h.hero_id}>
            <td className="py-2">{heroes.get(h.hero_id)?.name ?? `Hero ${h.hero_id}`}</td>
            <td>{h.matches_played}</td>
            <td>{winRate(h.wins, h.matches_played)}</td>
            <td>{((h.kills + h.assists) / Math.max(1, h.deaths)).toFixed(2)}</td>
            <td>{formatMinutes(h.time_played)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
