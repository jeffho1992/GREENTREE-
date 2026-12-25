import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getLocale, getT } from "@/lib/i18n";
import Nav, { type NavItem } from "@/components/Nav";
import LangToggle from "@/components/LangToggle";

export const metadata: Metadata = {
  title: "GreenTree Property Management",
  description: "UK rental property, lettings, compliance & landlord finance platform",
};

export const dynamic = "force-dynamic";

function BrandMark() {
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-xs">
      <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22v-7" />
        <path d="M9 22h6" />
        <path d="M12 3 5 11h4l-3 5h12l-3-5h4L12 3z" />
      </svg>
    </span>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const t = await getT();
  const isZh = locale === "zh";

  const items: NavItem[] = [
    { href: "/", label: t.nav.dashboard, icon: "dashboard", group: isZh ? "總覽" : "Overview" },
    { href: "/properties", label: t.nav.properties, icon: "properties", group: isZh ? "物業與租務" : "Portfolio" },
    { href: "/tenants", label: t.nav.tenants, icon: "tenants", group: isZh ? "物業與租務" : "Portfolio" },
    { href: "/tenancies", label: t.nav.tenancies, icon: "tenancies", group: isZh ? "物業與租務" : "Portfolio" },
    { href: "/rent", label: t.nav.rent, icon: "rent", group: isZh ? "營運與合規" : "Operations" },
    { href: "/documents", label: t.nav.documents, icon: "documents", group: isZh ? "營運與合規" : "Operations" },
    { href: "/maintenance", label: t.nav.maintenance, icon: "maintenance", group: isZh ? "營運與合規" : "Operations" },
    { href: "/inspections", label: t.nav.inspections, icon: "inspections", group: isZh ? "營運與合規" : "Operations" },
    { href: "/finance", label: t.nav.finance, icon: "finance", group: isZh ? "財務與報表" : "Finance & Docs" },
    { href: "/reports", label: t.nav.reports, icon: "reports", group: isZh ? "財務與報表" : "Finance & Docs" },
    { href: "/reminders", label: t.nav.reminders, icon: "reminders", group: isZh ? "系統" : "System" },
    { href: "/settings", label: t.nav.settings, icon: "settings", group: isZh ? "系統" : "System" },
  ];

  return (
    <html lang={isZh ? "zh-Hant" : "en"} className="h-full antialiased">
      <body className="min-h-full">
        <div className="flex min-h-screen flex-col md:flex-row">
          <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white py-5 dark:border-zinc-800 dark:bg-zinc-950 md:flex">
            <Link href="/" className="mb-5 flex items-center gap-2.5 px-5">
              <BrandMark />
              <div className="leading-tight">
                <div className="text-[15px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.appShort}</div>
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {isZh ? "英國物業管理平台" : "UK Lettings Platform"}
                </div>
              </div>
            </Link>
            <div className="flex-1 overflow-y-auto">
              <Nav items={items} />
            </div>
            <div className="mt-4 border-t border-zinc-100 px-5 pt-4 text-[11px] text-zinc-400 dark:border-zinc-800/80 dark:text-zinc-500">
              GreenTree PMS · UK Landlord Suite
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-zinc-200/80 bg-white/85 px-4 py-3 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/85 md:px-8">
              <Link href="/" className="flex items-center gap-2 md:hidden">
                <BrandMark />
                <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.appShort}</span>
              </Link>
              <div className="hidden items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 md:flex">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                <span>{isZh ? "英國租務合規與資產管理系統" : "UK Lettings, Compliance & Portfolio Finance"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/reports"
                  className="hidden rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 sm:inline-flex"
                >
                  {t.nav.reports}
                </Link>
                <LangToggle locale={locale} />
              </div>
            </header>

            <div className="border-b border-zinc-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950 md:hidden">
              <Nav items={items} horizontal />
            </div>

            <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-8">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
