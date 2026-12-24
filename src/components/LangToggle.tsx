"use client";

import { useRouter } from "next/navigation";
import { setLocale } from "@/lib/actions";
import type { Locale } from "@/lib/i18n";

export default function LangToggle({ locale }: { locale: Locale }) {
  const router = useRouter();
  const next: Locale = locale === "en" ? "zh" : "en";
  return (
    <button
      type="button"
      onClick={async () => {
        await setLocale(next);
        router.refresh();
      }}
      className="rounded-md border border-zinc-300 px-3 py-1 text-sm text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
    >
      {locale === "en" ? "中文" : "English"}
    </button>
  );
}
