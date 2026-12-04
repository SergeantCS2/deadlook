import { SearchBox } from "@/components/search-box";

export default function Home() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-6 py-24 text-center">
      <h1 className="font-display text-5xl text-amber">Deadlook</h1>
      <p className="text-parchment/70">Look up any Deadlock player.</p>
      <SearchBox autoFocus />
      <p className="text-sm text-parchment/50">
        Tip: put this site in front of any Steam profile URL, e.g. <code>/steamcommunity.com/id/name</code>.
      </p>
    </div>
  );
}
