export function SearchBox({ defaultValue = "", autoFocus = false }: { defaultValue?: string; autoFocus?: boolean }) {
  return (
    <form action="/go" method="get" className="flex w-full gap-2">
      <input
        name="q"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        required
        aria-label="Steam profile link, friend code, SteamID, or name"
        placeholder="Steam profile link, friend code, SteamID, or name"
        className="flex-1 rounded border border-brass/60 bg-smoke px-3 py-2 text-parchment placeholder:text-parchment/40 focus:outline-none focus:ring-2 focus:ring-amber"
      />
      <button type="submit" className="rounded bg-amber px-4 py-2 font-semibold text-ink hover:bg-amber-glow">
        Search
      </button>
    </form>
  );
}
