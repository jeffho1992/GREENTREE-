import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getLocale, getT } from "@/lib/i18n";
import Nav from "@/components/Nav";
import LangToggle from "@/components/LangToggle";

export const metadata: Metadata = {
  title: "GreenTree Property Management",
  description: "UK rental property & lettings management",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const t = await getT();

  const items = [
    { href: "/", label: t.nav.dashboard },
    { href: "/properties", label: t.nav.properties },
    { href: "/tenants", label: t.nav.tenants },
    { href: "/tenancies", label: t.nav.tenancies },
    { href: "/rent", label: t.nav.rent },
    { href: "/documents", label: t.nav.documents },
    { href: "/maintenance", label: t.nav.maintenance },
    { href: "/finance", label: t.nav.finance },
    { href: "/inspections", label: t.nav.inspections },
    { href: "/reports", label: t.nav.reports },
    { href: "/reminders", label: t.nav.reminders },
    { href: "/settings", label: t.nav.settings },
  ];

  return (
    <html lang={locale === "zh" ? "zh-Hant" : "en"} className="h-full antialiased">
      <body className="min-h-full">
        <div className="flex min-h-screen flex-col md:flex-row">
          <aside className="hidden w-56 shrink-0 border-r border-zinc-200 bg-white py-5 dark:border-zinc-800 dark:bg-zinc-950 md:block">
            <Link href="/" className="mb-6 block px-6">
              <span className="text-lg font-bold text-green-800 dark:text-green-400">🌳 {t.appShort}</span>
            </Link>
            <Nav items={items} />
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950 md:justify-end md:px-6">
              <Link href="/" className="text-base font-bold text-green-800 dark:text-green-400 md:hidden">
                🌳 {t.appShort}
              </Link>
              <LangToggle locale={locale} />
            </header>
            <div className="border-b border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950 md:hidden">
              <Nav items={items} horizontal />
            </div>
            <main className="flex-1 p-4 md:p-6">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
