import { NavLink, Outlet, useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../api/client";
import { toApiError } from "../api/errors";
import { useTheme } from "../useTheme";
import type { AppCapabilities } from "../api/capabilities";
import { docsUrlForVersion } from "../lib/docs";

/**
 * Polls the server liveness endpoint and exposes its state as a compact, hoverable indicator.
 * This checks BHTune's HTTP service only; it does not test OPC DA or another process driver.
 */
function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/api/health");
      if (error) throw toApiError(error, response);
      return data;
    },
    refetchInterval: 5000,
  });
}

function HealthIndicator({
  health,
}: {
  readonly health: ReturnType<typeof useHealth>;
}) {
  const status = getHealthStatus(health.isPending, health.isError);

  return (
    <div className="flex items-center gap-3 leading-none">
      <span
        aria-hidden="true"
        title={status.detail}
        className={`health-indicator-dot h-2.5 w-2.5 shrink-0 -translate-y-px rounded-full ${status.dot}`}
      />
      <output className="sr-only">
        {status.label}: {status.detail}
      </output>
      {health.data && (
        <span className="font-mono text-xs leading-none text-slate-500">
          v{health.data.version}
        </span>
      )}
    </div>
  );
}

type HealthStatus = {
  label: string;
  detail: string;
  dot: string;
};

function getHealthStatus(isPending: boolean, isError: boolean): HealthStatus {
  if (isPending) {
    return {
      label: "Connecting to BHTune server",
      detail: "Connecting… checking whether the BHTune server is reachable.",
      dot: "bg-slate-400",
    };
  }

  if (isError) {
    return {
      label: "BHTune server unavailable",
      detail:
        "Connection unavailable — unable to reach the BHTune server. Retrying automatically.",
      dot: "bg-red-400",
    };
  }

  return {
    label: "Connected to BHTune server",
    detail:
      "Connected — the BHTune HTTP service is reachable. This does not test OPC DA connectivity.",
    dot: "bg-emerald-400",
  };
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to Catppuccin ${nextTheme} theme`}
      title={`Switch to Catppuccin ${nextTheme} theme`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-500"
    >
      {theme === "dark" ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
        >
          <circle cx="12" cy="12" r="3.5" />
          <path
            strokeLinecap="round"
            d="M12 2.5v2M12 19.5v2M4.58 4.58l1.42 1.42M18 18l1.42 1.42M2.5 12h2M19.5 12h2M4.58 19.42 6 18M18 6l1.42-1.42"
          />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z"
          />
        </svg>
      )}
    </button>
  );
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
    isActive
      ? "bg-slate-800 text-slate-100"
      : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
  }`;

/** App-wide chrome: header nav + the health indicator, wrapping every route via `<Outlet/>`. */
export function AppLayout({
  capabilities,
}: {
  readonly capabilities: AppCapabilities;
}) {
  const health = useHealth();
  // `/runs/new` (the "Tune" nav item) is a descendant of `/runs`, so NavLink's default
  // prefix-based active matching would highlight "History" too whenever the user is
  // starting a new tune. Override History's active state to explicitly exclude that one
  // path, so exactly one nav item is ever highlighted at a time.
  const location = useLocation();
  const isHistoryActive =
    location.pathname === "/runs" ||
    (location.pathname.startsWith("/runs/") &&
      !location.pathname.startsWith("/runs/new"));

  const isDemo = capabilities.mode === "demo";
  const originMismatch =
    isDemo &&
    typeof window !== "undefined" &&
    window.location.origin !== capabilities.security.allowed_origin;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/40">
        <div className="mx-auto flex max-w-6xl flex-col items-stretch gap-4 px-4 py-4 min-[1025px]:flex-row min-[1025px]:items-center min-[1025px]:justify-between min-[1025px]:gap-4 min-[1025px]:px-6">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-3 min-[1025px]:justify-start min-[1025px]:gap-8">
            <span className="text-lg font-semibold tracking-tight">BHTune</span>
            <nav aria-label="Main navigation" className="flex flex-wrap gap-2">
              {capabilities.actions.start_simulator_tune && (
                <NavLink to="/runs/new" className={navLinkClass}>
                  Tune
                </NavLink>
              )}
              {capabilities.actions.list_history && (
                <NavLink
                  to="/runs"
                  className={() => navLinkClass({ isActive: isHistoryActive })}
                >
                  History
                </NavLink>
              )}
              {capabilities.actions.manage_templates && (
                <NavLink to="/templates" className={navLinkClass}>
                  Templates
                </NavLink>
              )}
              {capabilities.actions.manage_config && (
                <NavLink to="/config" className={navLinkClass}>
                  Config
                </NavLink>
              )}
            </nav>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 min-[1025px]:justify-end">
            <a
              href={docsUrlForVersion(health.data?.version)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-slate-400 transition-colors hover:bg-slate-900 hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-500"
              title={
                health.data
                  ? `Documentation for BHTune v${health.data.version}`
                  : "BHTune documentation"
              }
            >
              Docs
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="h-3.5 w-3.5"
              >
                <path d="M11 4h5v5M9 11l7-7M15 11v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
              </svg>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <ThemeToggle />
            <HealthIndicator health={health} />
          </div>
        </div>
      </header>
      {isDemo && (
        <div className="break-words border-b-2 border-amber-700 bg-amber-950/70 px-4 py-3 text-center text-sm text-amber-200 min-[1025px]:px-6">
          <strong>Demo mode — Simulator only.</strong> All measurements and PID
          results are synthetic. No OPC connection or plant write is possible.
          {capabilities.quotas &&
            ` History retains up to ${capabilities.quotas.retained_runs_per_visitor} synthetic runs.`}
          {capabilities.security.cookie &&
            ` This browser session expires after ${Math.round(capabilities.security.cookie.max_age_secs / 3600)} hours.`}
        </div>
      )}
      {originMismatch && (
        <div
          role="alert"
          className="break-words border-b border-red-800 bg-red-950/80 px-4 py-3 text-center text-sm text-red-200 min-[1025px]:px-6"
        >
          State-changing Demo actions are blocked at this address. Open the Demo
          through{" "}
          <a
            href={capabilities.security.allowed_origin}
            className="font-medium underline decoration-red-400 underline-offset-2"
          >
            {capabilities.security.allowed_origin}
          </a>{" "}
          instead.
        </div>
      )}
      <main
        className="mx-auto max-w-6xl px-4 py-6 min-[1025px]:px-6 min-[1025px]:py-8"
        data-doc-screenshot-content
      >
        <Outlet />
      </main>
    </div>
  );
}
