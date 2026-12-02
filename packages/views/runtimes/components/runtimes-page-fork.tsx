// Fork additions to the Runtimes page: the Accounts tab, the "environment on
// accounts" entry of the add menu and the runs-in-24h figure per machine.
// They live here so runtimes-page.tsx keeps only the hooks that mount them and
// an upstream merge does not collide with fork code.
import { useState, type ComponentType, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { KeyRound } from "@multica/ui/icons";
import { poolListOptions, subscriptionListOptions } from "@multica/core/subscriptions";
import { Skeleton } from "@multica/ui/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@multica/ui/components/ui/tabs";
import {
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@multica/ui/components/ui/dropdown-menu";
import { cn } from "@multica/ui/lib/utils";
import type { CollectionColumn } from "../../layout/collection-list";
import { PAGE_GUTTER, PAGE_RAIL } from "../../layout/page-header";
import { useNavigation } from "../../navigation";
import { useT } from "../../i18n";
import { AccountsOverview, NewPoolDialog } from "../accounts";
import { useMachineRunFacts } from "./machine-run-facts";
import type { RuntimeMachine } from "./runtime-machines";

const PAGE_TABS = ["environments", "accounts"] as const;
type PageTab = (typeof PAGE_TABS)[number];

export interface RuntimesPageFork {
  /** True while the Accounts tab replaces the runtime list. */
  accounts: boolean;
  /** Page title while the Accounts tab is open. */
  accountsTitle: string;
  /** Null for a reader who is not an instance admin: they cannot create an environment. */
  onAccountsEnvironment: (() => void) | null;
  tabs: ReactNode;
  accountsView: ReactNode;
  dialogs: ReactNode;
}

export function useRuntimesPageFork(wsId: string): RuntimesPageFork {
  const { t } = useT("runtimes");
  const navigation = useNavigation();
  const [newEnvironmentOpen, setNewEnvironmentOpen] = useState(false);
  // The tab is part of the address, so a link and a reload keep the same view.
  const tab: PageTab = navigation.searchParams.get("tab") === "accounts" ? "accounts" : "environments";
  const setTab = (next: PageTab) => {
    const params = new URLSearchParams(navigation.searchParams);
    if (next === "environments") params.delete("tab");
    else params.set("tab", next);
    const query = params.toString();
    navigation.replace(query ? `${navigation.pathname}?${query}` : navigation.pathname);
  };
  const pools = useQuery(poolListOptions());
  const subscriptions = useQuery(subscriptionListOptions());
  const canCreateEnvironment = pools.data?.can_manage === true;

  return {
    accounts: tab === "accounts",
    accountsTitle: t(($) => $.page.tabs.accounts),
    onAccountsEnvironment: canCreateEnvironment ? () => setNewEnvironmentOpen(true) : null,
    tabs: (
      <Tabs value={tab} onValueChange={(value) => setTab(value === "accounts" ? "accounts" : "environments")}>
        <div className={cn("h-12 shrink-0 overflow-x-auto border-b [-webkit-overflow-scrolling:touch]", PAGE_GUTTER)}>
          <TabsList variant="line" className="gap-0 p-0 group-data-horizontal/tabs:h-full">
            {PAGE_TABS.map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                className="h-full rounded-none px-2.5 text-label group-data-horizontal/tabs:after:bottom-0"
              >
                {t(($) => $.page.tabs[value])}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
    ),
    accountsView: (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn(PAGE_RAIL, PAGE_GUTTER, "flex flex-col gap-3 py-4 sm:py-6")}>
          <AccountsOverview mode="manage" />
        </div>
      </div>
    ),
    dialogs: canCreateEnvironment ? (
      <NewPoolDialog
        open={newEnvironmentOpen}
        onOpenChange={setNewEnvironmentOpen}
        wsId={wsId}
        subscriptions={subscriptions.data?.subscriptions ?? []}
      />
    ) : null,
  };
}

interface AddMenuItemProps {
  icon: ReactNode;
  title: string;
  description?: string;
  onClick: () => void;
}

/** The add menu's "environment on accounts" group; `Item` is the page's own menu row. */
export function AccountsAddMenuSection({
  onAccountsEnvironment,
  Item,
}: {
  onAccountsEnvironment: (() => void) | null;
  Item: ComponentType<AddMenuItemProps>;
}) {
  const { t } = useT("runtimes");
  if (!onAccountsEnvironment) return null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>{t(($) => $.page.add_menu.accounts)}</DropdownMenuLabel>
        <Item
          icon={<KeyRound className="size-4 text-muted-foreground" />}
          title={t(($) => $.page.add_menu.accounts_environment)}
          description={t(($) => $.page.add_menu.accounts_environment_hint)}
          onClick={onAccountsEnvironment}
        />
      </DropdownMenuGroup>
    </>
  );
}

export function machineRunsColumn<T>(
  header: string,
  machineOf: (row: T) => RuntimeMachine | null,
): CollectionColumn<T> {
  return {
    key: "runs",
    header,
    width: 104,
    align: "end",
    className: "tabular-nums",
    cell: (row) => {
      const machine = machineOf(row);
      return machine ? <MachineRunsCell machine={machine} /> : null;
    },
  };
}

function MachineRunsCell({ machine }: { machine: RuntimeMachine }) {
  const { t } = useT("runtimes");
  const facts = useMachineRunFacts(machine.runtimes);
  return (
    <span data-testid="machine-runs-24h">
      {facts.status === "loading" ? (
        <Skeleton className="h-4 w-8" />
      ) : facts.status === "error" ? (
        <span
          className="text-destructive"
          title={t(($) => $.page.rows.runs_unavailable)}
          aria-label={t(($) => $.page.rows.runs_unavailable)}
        >
          —
        </span>
      ) : (
        facts.runs
      )}
    </span>
  );
}

/** The runs column drops out below the wide breakpoint; the name cell carries the figure there. */
export function MachineRunsCompact({ machine }: { machine: RuntimeMachine }) {
  const { t } = useT("runtimes");
  const facts = useMachineRunFacts(machine.runtimes);
  return (
    <span
      className="shrink-0 tabular-nums text-muted-foreground @2xl:hidden"
      data-testid="machine-runs-24h-compact"
    >
      {facts.status === "ready"
        ? t(($) => $.page.rows.runs_24h, { count: facts.runs })
        : facts.status === "error"
          ? t(($) => $.page.rows.runs_unavailable)
          : null}
    </span>
  );
}
