// Fork addition to the usage dashboard: the Subscriptions tab with plan
// headroom. It lives here so dashboard-page.tsx keeps only the mount points
// and an upstream merge does not collide with fork code.
import { TabsContent, TabsTrigger } from "@multica/ui/components/ui/tabs";
import { useT } from "../../i18n";
import { SubscriptionsContent } from "../../subscriptions";

export type ForkDashboardTab = "subscriptions";

/** The fork tab named by `?tab=`, or null when the value is not one. */
export function forkDashboardTab(value: string | null): ForkDashboardTab | null {
  return value === "subscriptions" ? value : null;
}

/** The time range, project and squad filters do not apply to a fork tab. */
export function hidesDashboardFilters(tab: string): boolean {
  return forkDashboardTab(tab) !== null;
}

export function ForkDashboardTabTriggers({ className }: { className: string }) {
  const { t } = useT("usage");
  return (
    <TabsTrigger value="subscriptions" className={className}>
      {t(($) => $.tab_subscriptions)}
    </TabsTrigger>
  );
}

export function ForkDashboardTabContents() {
  return (
    <TabsContent value="subscriptions">
      <SubscriptionsContent />
    </TabsContent>
  );
}
