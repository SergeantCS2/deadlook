import type { Metadata } from "next";
import { Josefin_Sans, Limelight } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const display = Limelight({ variable: "--font-display-face", weight: "400", subsets: ["latin"] });
const body = Josefin_Sans({ variable: "--font-body-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Deadlook", template: "%s · Deadlook" },
  description: "Fan-made Deadlock player tracker. Paste any Steam link, friend code or SteamID.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-brass/40 px-6 py-3">
          <Link href="/" className="font-display text-2xl tracking-wide text-amber">
            Deadlook
          </Link>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">{children}</main>
        <footer className="border-t border-brass/40 px-6 py-4 text-xs text-parchment/60">
          Deadlook is a fan-made project, not affiliated with or endorsed by Valve Corporation. Deadlock and
          related assets are trademarks and/or copyright of Valve Corporation. Data from{" "}
          <a className="underline" href="https://deadlock-api.com">
            deadlock-api.com
          </a>{" "}
          and{" "}
          <a className="underline" href="https://steamcommunity.com">
            Steam
          </a>
          .
        </footer>
      </body>
    </html>
  );
}
