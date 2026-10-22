"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, LogOut, Server, Tv, UserPlus, Users } from "lucide-react";

import { logout } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/types";

export function Sidebar({ session }: { session: SessionUser }) {
  const pathname = usePathname();
  const admin = session.role === "admin";

  const nav = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/dashboard/dns", label: "Gerenciamento de DNS", icon: Server },
    { href: "/dashboard/users", label: admin ? "Dispositivos" : "Meus dispositivos", icon: Users },
    ...(admin ? [{ href: "/dashboard/accounts", label: "Acessos do painel", icon: UserPlus }] : []),
  ];

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-edge bg-panel">
      <div className="flex items-center gap-3 border-b border-edge px-6 py-5">
        <span className="grid size-9 place-items-center rounded-lg bg-accent/15 text-accent">
          <Tv className="size-5" />
        </span>
        <div>
          <p className="text-sm font-semibold tracking-tight text-white">SlimPlay</p>
          <p className="text-xs text-zinc-500">{admin ? "Painel ADM" : "Painel do parceiro"}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {nav.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                active
                  ? "bg-accent/15 font-medium text-white"
                  : "text-zinc-400 hover:bg-panel-raised hover:text-zinc-100"
              }`}
            >
              <Icon className={`size-4.5 ${active ? "text-accent" : ""}`} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-edge p-3">
        <p className="truncate px-3 pb-2 text-xs text-zinc-500">{session.name}</p>
        <form action={logout}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-400 transition-colors hover:bg-panel-raised hover:text-zinc-100"
          >
            <LogOut className="size-4.5" />
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}
