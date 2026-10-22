import { AccountsManager } from "@/components/accounts/accounts-manager";
import { requireAdmin } from "@/lib/auth";
import { listPanelUsers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  await requireAdmin();
  const accounts = await listPanelUsers();
  return <AccountsManager accounts={accounts} />;
}
