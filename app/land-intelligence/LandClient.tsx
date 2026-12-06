"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { trackEvent } from "@/utils/mixpanel";

const LandApp = dynamic(() => import("./LandApp"), {
  ssr: false,
  // Follows the site theme (next-themes puts `dark` on <html> before paint), in the home page's colours.
  loading: () => <div role="status" className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-500 dark:bg-brand-900 dark:text-slate-400">
    <span aria-hidden="true" className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-500 dark:border-white/10 dark:border-t-indigo-300" />
    <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">Opening the map…</span>
  </div>,
});

export default function LandClient() {
  useEffect(() => { trackEvent("Land Intelligence Viewed", { page: "Land Intelligence" }); }, []);
  return <LandApp />;
}
