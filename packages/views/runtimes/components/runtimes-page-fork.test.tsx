import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@multica/core/i18n/react";
import { agentTaskSnapshotOptions } from "@multica/core/agents";
import { chatSessionsOptions } from "@multica/core/chat/queries";
import { runtimeProfileListOptions } from "@multica/core/runtimes";
import { qoderOptions, type QoderConnection } from "@multica/core/runtimes/qoder";
import { runtimeListOptions, runtimeRunFactsOptions } from "@multica/core/runtimes/queries";
import {
  poolListOptions,
  subscriptionDiscrepanciesOptions,
  subscriptionListOptions,
} from "@multica/core/subscriptions";
import type { AgentRuntime } from "@multica/core/types";
import {
  agentListOptions,
  memberListOptions,
} from "@multica/core/workspace/queries";
import enResources from "../../locales/en";
import { RuntimesPage } from "./runtimes-page";

const TEST_RESOURCES = { en: enResources };
const WS = "ws-test";

const navigationState = vi.hoisted(() => ({ search: "", replace: vi.fn() }));

vi.mock("@multica/core/hooks", () => ({ useWorkspaceId: () => "ws-test" }));
vi.mock("@multica/core/auth", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ isLoading: false, user: { id: "user-1" } }),
}));
vi.mock("@multica/core/paths", async () => {
  const actual = await vi.importActual<typeof import("@multica/core/paths")>("@multica/core/paths");
  return {
    useWorkspacePaths: () => ({ ...actual.paths.workspace("workspace-test"), runtimeDetail: (id: string) => `/runtimes/${id}` }),
    useRequiredWorkspaceSlug: () => "workspace-test",
  };
});
vi.mock("@multica/core/realtime", () => ({ useWSEvent: () => {} }));
vi.mock("@multica/core/onboarding", () => ({
  memberNeedsMikaSetup: () => false,
  useBootstrapMika: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("../../navigation", () => ({
  AppLink: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  rowLinkInteractiveProps: {},
  useNavigation: () => ({
    push: vi.fn(),
    replace: navigationState.replace,
    pathname: "/workspace-test/runtimes",
    searchParams: new URLSearchParams(navigationState.search),
  }),
  useIntentNavigate: () => vi.fn(),
  useRowLink: () => () => ({
    onClick: vi.fn(),
    onAuxClick: vi.fn(),
    onMouseEnter: vi.fn(),
  }),
}));

const NOW = Date.now();

function makeRuntime(overrides: Partial<AgentRuntime> = {}): AgentRuntime {
  return {
    id: "rt-claude",
    workspace_id: WS,
    daemon_id: "daemon-1",
    name: "Claude (dev-machine.local)",
    runtime_mode: "local",
    provider: "claude",
    launch_header: "",
    status: "online",
    device_info: "dev-machine.local · claude 1.0.0",
    metadata: {},
    owner_id: "user-1",
    visibility: "private",
    last_seen_at: new Date(NOW - 5_000).toISOString(),
    created_at: new Date(NOW - 60_000).toISOString(),
    updated_at: new Date(NOW - 60_000).toISOString(),
    ...overrides,
  };
}

function qoder(overrides: Partial<QoderConnection> = {}): QoderConnection {
  return {
    configured: false,
    available: true,
    name: "",
    baseUrl: "",
    environmentId: "",
    hasToken: false,
    repositories: [],
    enabled: false,
    status: "",
    lastError: "",
    maxConcurrency: 3,
    runTimeoutMinutes: 60,
    activeRuns: 0,
    queuedRuns: 0,
    ...overrides,
  };
}

function renderPage({
  runtimes = [makeRuntime()],
  connection = qoder(),
  desktop = false,
  instanceAdmin = false,
  runsByRuntime = {},
}: {
  /** `null` leaves the runtime list unseeded, so the page renders loading. */
  runtimes?: AgentRuntime[] | null;
  runsByRuntime?: Record<string, number>;
  connection?: QoderConnection;
  desktop?: boolean;
  instanceAdmin?: boolean;
} = {}) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  if (runtimes) qc.setQueryData(runtimeListOptions(WS).queryKey, runtimes);
  qc.setQueryData(runtimeProfileListOptions(WS).queryKey, []);
  qc.setQueryData(agentListOptions(WS).queryKey, []);
  qc.setQueryData(memberListOptions(WS).queryKey, []);
  qc.setQueryData(agentTaskSnapshotOptions(WS).queryKey, []);
  qc.setQueryData(chatSessionsOptions(WS).queryKey, []);
  qc.setQueryData(qoderOptions(WS).queryKey, connection);
  qc.setQueryData(poolListOptions().queryKey, { pools: [], can_manage: instanceAdmin });
  qc.setQueryData(subscriptionListOptions().queryKey, { subscriptions: [], can_manage: instanceAdmin });
  qc.setQueryData(subscriptionDiscrepanciesOptions().queryKey, []);
  for (const [runtimeId, runs] of Object.entries(runsByRuntime)) {
    qc.setQueryData(runtimeRunFactsOptions(runtimeId).queryKey, {
      runtime_id: runtimeId,
      selection_state: "active",
      machine_status: "online",
      run_facts_24h: { since: "", until: "", runs, unknown_account_runs: 0, accounts: {} },
    });
  }
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider locale="en" resources={TEST_RESOURCES}>
        <RuntimesPage
          {...(desktop
            ? {
                localDaemonId: "daemon-1",
                localMachineName: "Jiayuan's MacBook",
                hasLocalMachine: true,
              }
            : {})}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe("RuntimesPage fork additions", () => {
  beforeEach(() => {
    navigationState.search = "";
    navigationState.replace.mockClear();
  });

  it("keeps the machines on the first tab and moves to Accounts through the address", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("tab", { name: "Environments" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Accounts" }));
    expect(navigationState.replace).toHaveBeenCalledWith("/workspace-test/runtimes?tab=accounts");
  });

  it("opens the Accounts tab from the address and leaves the machine list out of it", async () => {
    navigationState.search = "tab=accounts";
    renderPage();
    expect(screen.getByRole("tab", { name: "Accounts" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("Machines")).not.toBeInTheDocument();
    expect(await screen.findByText(/View only|No subscriptions/i)).toBeInTheDocument();
  });

  it("offers an environment through accounts only to an instance admin", async () => {
    const user = userEvent.setup();
    const first = renderPage();
    await user.click(screen.getByRole("button", { name: "Add runtime" }));
    expect(within(await screen.findByRole("menu")).queryByText("Add an environment through accounts")).not.toBeInTheDocument();
    first.unmount();
    renderPage({ instanceAdmin: true });
    await user.click(screen.getByRole("button", { name: "Add runtime" }));
    expect(within(await screen.findByRole("menu")).getByText("Add an environment through accounts")).toBeInTheDocument();
  });

  it("shows the runs of the last 24 hours per machine, summed over its environments", () => {
    renderPage({
      runtimes: [makeRuntime(), makeRuntime({ id: "rt-codex", provider: "codex", name: "Codex (dev-machine.local)" })],
      runsByRuntime: { "rt-claude": 3, "rt-codex": 4 },
    });

    expect(screen.getByTestId("machine-runs-24h")).toHaveTextContent("7");
    expect(screen.getByTestId("machine-runs-24h-compact")).toHaveTextContent("Runs in 24 h: 7");
  });

  it("does not show a partial figure while a machine's run facts are still loading", () => {
    renderPage({
      runtimes: [makeRuntime(), makeRuntime({ id: "rt-codex", provider: "codex", name: "Codex (dev-machine.local)" })],
      runsByRuntime: { "rt-claude": 3 },
    });

    expect(screen.getByTestId("machine-runs-24h")).not.toHaveTextContent("3");
    expect(screen.getByTestId("machine-runs-24h-compact")).toBeEmptyDOMElement();
  });

});
