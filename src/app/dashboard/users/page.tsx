import { UsersManager } from "@/components/users/users-manager";
import { listAppUsers, listDnsServers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const [users, servers] = await Promise.all([listAppUsers(), listDnsServers()]);
  return <UsersManager users={users} servers={servers} />;
}
