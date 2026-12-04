export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-xl text-brass">{title}</h2>
      {children}
    </section>
  );
}

export const Muted = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-parchment/60">{children}</p>
);

export const Unavailable = ({ what }: { what: string }) => <p className="text-sm text-blood">{what} unavailable right now.</p>;
