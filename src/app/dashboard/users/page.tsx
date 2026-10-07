import { UsersManager } from "@/components/users/users-manager";
import { listAppUsers, listDnsServers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  try {
    const [users, servers] = await Promise.all([listAppUsers(), listDnsServers()]);
    return <UsersManager users={users} servers={servers} />;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível carregar as listas.";
    return (
      <p className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
        {message}
      </p>
    );
  }
}
