import { DashboardApp } from "@/components/dashboard-app";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <>
      <div className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90 print:hidden">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-widest text-zinc-500">Skill</div>
            <div className="text-sm font-semibold">digilab-social-intel</div>
          </div>
          <ThemeToggle />
        </div>
      </div>
      <DashboardApp />
    </>
  );
}
