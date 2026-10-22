import { DashboardOverview } from "@/components/dashboard/overview";
import { requireSession } from "@/lib/auth";
import { getDashboardStats } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSession();
  const stats = await getDashboardStats(session);
  return <DashboardOverview stats={stats} session={session} />;
}
