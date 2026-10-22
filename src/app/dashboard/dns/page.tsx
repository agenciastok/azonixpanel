import { DnsManager } from "@/components/dns/dns-manager";
import { isAdmin, requireSession } from "@/lib/auth";
import { listDnsServers, listPanelUsers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DnsPage() {
  const session = await requireSession();
  const [servers, owners] = await Promise.all([
    listDnsServers(session),
    isAdmin(session) ? listPanelUsers() : Promise.resolve([]),
  ]);
  return <DnsManager servers={servers} owners={owners} canManage={isAdmin(session)} />;
}
