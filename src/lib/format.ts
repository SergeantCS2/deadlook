export const formatDate = (unixS: number) => new Date(unixS * 1000).toISOString().slice(0, 10);
export const formatMinutes = (seconds: number) => `${Math.round(seconds / 60)}m`;
export const formatSouls = (n: number) => n.toLocaleString("en-US");
export const winRate = (wins: number, games: number) => (games > 0 ? `${Math.round((wins / games) * 100)}%` : "—");
export const kda = (k: number, d: number, a: number) => `${k} / ${d} / ${a}`;
export const formatRegion = (r: string) => r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
