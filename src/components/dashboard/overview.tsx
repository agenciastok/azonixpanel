import { MonitorSmartphone, Server, Trophy, Users } from "lucide-react";

import { formatDate } from "@/lib/access";
import { formatPlanUsage, planLabel } from "@/lib/plans";
import type { DashboardStats, SessionUser } from "@/lib/types";

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: typeof Server;
}) {
  return (
    <div className="rounded-xl border border-edge bg-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-zinc-500">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{value}</p>
          <p className="mt-1 text-sm text-zinc-500">{hint}</p>
        </div>
        <span className="grid size-10 place-items-center rounded-lg bg-accent/15 text-accent">
          <Icon className="size-5" />
        </span>
      </div>
    </div>
  );
}

export function DashboardOverview({ stats, session }: { stats: DashboardStats; session: SessionUser }) {
  const admin = session.role === "admin";

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-zinc-500">Olá, {session.name}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
          {admin ? "Visão geral do painel" : "Resumo das suas DNS"}
        </h1>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Dispositivos"
          value={stats.devices}
          hint="Aparelhos conectados"
          icon={MonitorSmartphone}
        />
        <StatCard
          label="Listas / usuários"
          value={stats.lists}
          hint="Credenciais vinculadas"
          icon={Users}
        />
        <StatCard
          label="DNS"
          value={`${stats.dnsActive}/${stats.dnsTotal}`}
          hint="Ativas / cadastradas"
          icon={Server}
        />
        {admin ? (
          <StatCard
            label="Acessos de painel"
            value={stats.resellers}
            hint="Revendedores criados"
            icon={Users}
          />
        ) : (
          <StatCard
            label="Plano"
            value={formatPlanUsage(stats.plan, stats.planActive)}
            hint={planLabel(stats.plan)}
            icon={Trophy}
          />
        )}
      </section>

      {stats.topDns && admin ? (
        <div className="rounded-xl border border-accent/30 bg-accent/10 px-5 py-4">
          <p className="text-xs uppercase tracking-wider text-green-300">DNS com mais usuários</p>
          <p className="mt-1 text-lg font-medium text-white">
            {stats.topDns.title}{" "}
            <span className="text-sm font-normal text-zinc-400">
              · {stats.topDns.devices} dispositivos · {stats.topDns.lists} listas
            </span>
          </p>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-edge bg-panel">
        <div className="border-b border-edge px-5 py-4">
          <h2 className="text-sm font-medium text-white">Resumo por DNS</h2>
          <p className="text-xs text-zinc-500">Ativos, vencimento e quantidade de aparelhos</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">DNS</th>
                {admin ? <th className="px-5 py-3 font-medium">Dono</th> : null}
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Vencimento</th>
                <th className="px-5 py-3 font-medium">Dispositivos</th>
                <th className="px-5 py-3 font-medium">Listas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge">
              {stats.dns.length === 0 ? (
                <tr>
                  <td colSpan={admin ? 6 : 5} className="px-5 py-10 text-center text-zinc-500">
                    Nenhuma DNS neste acesso.
                  </td>
                </tr>
              ) : (
                stats.dns.map((item) => (
                  <tr key={item.id} className="hover:bg-panel-raised/60">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-white">{item.title}</p>
                      <p className="font-mono text-xs text-zinc-500">{item.partner_code ?? "—"}</p>
                    </td>
                    {admin ? <td className="px-5 py-3.5 text-zinc-400">{item.ownerName ?? "Admin"}</td> : null}
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                          item.effectiveActive ? "bg-accent/15 text-green-300" : "bg-zinc-500/10 text-zinc-500"
                        }`}
                      >
                        {item.effectiveActive ? "Ativa" : "Inativa"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-zinc-300">{formatDate(item.expires_at)}</td>
                    <td className="px-5 py-3.5 font-medium text-white">{item.devices}</td>
                    <td className="px-5 py-3.5 text-zinc-300">{item.lists}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-edge bg-panel">
        <div className="border-b border-edge px-5 py-4">
          <h2 className="text-sm font-medium text-white">Últimos 20 dispositivos</h2>
          <p className="text-xs text-zinc-500">Listas mais recentes, sem carregar a base inteira</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">MAC</th>
                <th className="px-5 py-3 font-medium">DNS</th>
                <th className="px-5 py-3 font-medium">Usuário</th>
                <th className="px-5 py-3 font-medium">Cadastro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge">
              {stats.recent.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-zinc-500">
                    Nenhum dispositivo ainda.
                  </td>
                </tr>
              ) : (
                stats.recent.map((user) => (
                  <tr key={`${user.mac_address}-${user.list_id ?? "p"}`} className="hover:bg-panel-raised/60">
                    <td className="px-5 py-3.5 font-mono text-xs text-zinc-300">
                      {user.display_mac ?? user.mac_address}
                    </td>
                    <td className="px-5 py-3.5 text-zinc-300">
                      {user.dns_id == null ? "—" : `${user.dns_id} - ${user.dns_servers?.title ?? "DNS"}`}
                    </td>
                    <td className="px-5 py-3.5 text-zinc-300">{user.username || user.playlist_name || "—"}</td>
                    <td className="px-5 py-3.5 text-zinc-400">{formatDate(user.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
