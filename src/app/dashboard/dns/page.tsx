import { DnsManager } from "@/components/dns/dns-manager";
import { listDnsServers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DnsPage() {
  const servers = await listDnsServers();
  return <DnsManager servers={servers} />;
}
