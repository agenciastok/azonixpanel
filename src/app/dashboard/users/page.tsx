import { UsersManager } from "@/components/users/users-manager";
import { isAdmin, requireSession } from "@/lib/auth";
import { listAppUsers, listDnsServers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const session = await requireSession();
  try {
    const [users, servers] = await Promise.all([listAppUsers(session, 20), listDnsServers(session)]);
    return <UsersManager users={users} servers={servers} canManage={isAdmin(session)} />;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível carregar as listas.";
    return (
      <p className="rounded-lg border border-green-900/60 bg-green-950/40 px-4 py-3 text-sm text-green-300">
        {message}
      </p>
    );
  }
}
