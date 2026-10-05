"use client";

import { useMemo, useState, useTransition } from "react";
import { Eye, EyeOff, MonitorSmartphone, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { createAppUser, deleteAppUser, updateAppUser } from "@/app/actions/users";
import { Field, FormError, GhostButton, Input, PrimaryButton, Select } from "@/components/ui/form";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, isAppAccessValid, isPartnerClient, toDateInput } from "@/lib/access";
import type { AppUserWithDns, DnsServer } from "@/lib/types";

type FormState = {
  dns_id: string;
  mac_address: string;
  username: string;
  password: string;
  parental_pin: string;
  expires_at: string;
  is_activated: boolean;
};

const EMPTY: FormState = {
  dns_id: "",
  mac_address: "",
  username: "",
  password: "",
  parental_pin: "0000",
  expires_at: "",
  is_activated: false,
};

export function UsersManager({
  users,
  servers,
}: {
  users: AppUserWithDns[];
  servers: DnsServer[];
}) {
  const [editing, setEditing] = useState<AppUserWithDns | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [dnsFilter, setDnsFilter] = useState("");
  const [pending, startTransition] = useTransition();

  const usersByDns = useMemo(() => {
    const counts = new Map<number, number>();
    for (const user of users) {
      if (user.dns_id == null) continue;
      counts.set(user.dns_id, (counts.get(user.dns_id) ?? 0) + 1);
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (!dnsFilter) return users;
    const selectedId = Number(dnsFilter);
    return users.filter((user) => user.dns_id === selectedId);
  }, [users, dnsFilter]);

  const selectedServer = servers.find((server) => String(server.id) === dnsFilter);
  const selectedTotal = dnsFilter ? (usersByDns.get(Number(dnsFilter)) ?? 0) : users.length;

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, dns_id: servers[0] ? String(servers[0].id) : "" });
    setError(null);
    setOpen(true);
  }

  function openEdit(user: AppUserWithDns) {
    setEditing(user);
    setForm({
      dns_id: user.dns_id == null ? "" : String(user.dns_id),
      mac_address: user.mac_address,
      username: user.username,
      password: user.password,
      parental_pin: user.parental_pin,
      expires_at: toDateInput(user.expires_at),
      is_activated: user.is_activated,
    });
    setError(null);
    setOpen(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = editing
        ? await updateAppUser(editing.id, form)
        : await createAppUser(form);

      if (result.ok) setOpen(false);
      else setError(result.error);
    });
  }

  function remove(user: AppUserWithDns) {
    if (!window.confirm(`Deletar o dispositivo ${user.mac_address}?`)) return;

    startTransition(async () => {
      const result = await deleteAppUser(user.id);
      if (!result.ok) window.alert(result.error);
    });
  }

  function toggleReveal(id: number) {
    setRevealed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <PageHeader
        title="Gerenciamento de Usuários"
        subtitle={`${users.length} ${users.length === 1 ? "dispositivo vinculado" : "dispositivos vinculados"}`}
        action={
          <PrimaryButton type="button" onClick={openCreate} disabled={servers.length === 0}>
            <Plus className="size-4" />
            Vincular dispositivo
          </PrimaryButton>
        }
      />

      {servers.length === 0 ? (
        <p className="mb-6 rounded-lg border border-edge bg-panel-raised px-4 py-3 text-sm text-zinc-300">
          Cadastre ao menos uma DNS antes de vincular dispositivos.
        </p>
      ) : (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-edge bg-panel px-5 py-4">
          <label className="min-w-64 flex-1 space-y-1.5">
            <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <Search className="size-4 text-accent" />
              Pesquisar por DNS
            </span>
            <Select
              value={dnsFilter}
              onChange={(e) => setDnsFilter(e.target.value)}
              aria-label="Filtrar usuários por DNS"
            >
              <option value="">Todas as DNS</option>
              {servers.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.id} - {server.title}
                </option>
              ))}
            </Select>
          </label>

          <div className="rounded-lg border border-edge bg-surface px-4 py-2.5">
            <p className="text-xs uppercase tracking-wider text-zinc-500">
              {selectedServer ? `${selectedServer.id} - ${selectedServer.title}` : "Todas as DNS"}
            </p>
            <p className="mt-0.5 text-lg font-semibold text-white">
              {selectedTotal}{" "}
              <span className="text-sm font-normal text-zinc-400">
                {selectedTotal === 1 ? "usuário" : "usuários"}
              </span>
            </p>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-edge bg-panel">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">ID DNS</th>
              <th className="px-5 py-3.5 font-medium">Endereço MAC</th>
              <th className="px-5 py-3.5 font-medium">Nome de Usuário</th>
              <th className="px-5 py-3.5 font-medium">Senha</th>
              <th className="px-5 py-3.5 font-medium">PIN Parental</th>
              <th className="px-5 py-3.5 font-medium">Vencimento</th>
              <th className="px-5 py-3.5 font-medium">Acesso</th>
              <th className="px-5 py-3.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-14 text-center">
                  <MonitorSmartphone className="mx-auto mb-3 size-8 text-zinc-700" />
                  <p className="text-zinc-400">
                    {dnsFilter
                      ? "Nenhum usuário vinculado a esta DNS."
                      : "Nenhum dispositivo vinculado ainda."}
                  </p>
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => (
                <tr key={user.id} className="transition-colors hover:bg-panel-raised/60">
                  <td className="px-5 py-4">
                    {user.dns_id == null ? (
                      <span className="text-zinc-400">Pendente</span>
                    ) : (
                      <span className="text-zinc-200">
                        {user.dns_id} - {user.dns_servers?.title ?? "DNS"}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-300">{user.mac_address}</td>
                  <td className="px-5 py-4 text-zinc-300">{user.username}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-zinc-400">
                        {revealed.has(user.id) ? user.password : "•".repeat(8)}
                      </span>
                      <IconButton
                        label={revealed.has(user.id) ? "Ocultar senha" : "Mostrar senha"}
                        onClick={() => toggleReveal(user.id)}
                      >
                        {revealed.has(user.id) ? (
                          <EyeOff className="size-3.5" />
                        ) : (
                          <Eye className="size-3.5" />
                        )}
                      </IconButton>
                    </div>
                  </td>
                  <td className="px-5 py-4 font-mono text-zinc-400">{user.parental_pin}</td>
                  <td className="px-5 py-4 text-sm text-zinc-300">{formatDate(user.expires_at)}</td>
                  <td className="px-5 py-4">
                    <AccessBadge user={user} />
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      <IconButton label="Editar" onClick={() => openEdit(user)} disabled={pending}>
                        <Pencil className="size-4" />
                      </IconButton>
                      <IconButton
                        label="Deletar"
                        danger
                        onClick={() => remove(user)}
                        disabled={pending}
                      >
                        <Trash2 className="size-4" />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar dispositivo" : "Vincular dispositivo"}
        description="As credenciais são as do servidor parceiro que o app vai usar."
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="DNS">
            <Select
              value={form.dns_id}
              onChange={(e) => setForm({ ...form, dns_id: e.target.value })}
              required
            >
              <option value="" disabled>
                Selecione uma DNS
              </option>
              {servers.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.id} - {server.title}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Endereço MAC" hint="Formato AA:BB:CC:DD:EE:FF.">
            <Input
              value={form.mac_address}
              onChange={(e) => setForm({ ...form, mac_address: e.target.value })}
              placeholder="EE:9E:C1:11:E0:BE"
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Nome de usuário">
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="796889114"
                required
              />
            </Field>

            <Field label="Senha">
              <Input
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="377137574"
                required
              />
            </Field>
          </div>

          <Field label="PIN parental" hint="4 a 8 dígitos. Padrão: 0000.">
            <Input
              value={form.parental_pin}
              onChange={(e) => setForm({ ...form, parental_pin: e.target.value })}
              inputMode="numeric"
              maxLength={8}
              required
            />
          </Field>

          <Field label="Vencimento do MAC" hint="Opcional. Usado na ativação anual.">
            <Input
              type="date"
              value={form.expires_at}
              onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
            />
          </Field>

          <label className="flex items-center gap-3 rounded-lg border border-edge bg-surface px-3 py-2.5">
            <input
              type="checkbox"
              checked={form.is_activated}
              onChange={(e) => setForm({ ...form, is_activated: e.target.checked })}
              className="size-4 accent-red-600"
            />
            <span className="text-sm text-zinc-300">
              MAC ativado (anual/definitivo)
              <span className="block text-xs text-zinc-500">
                Sem isso, acesso direto sem partner_code expira em 7 dias.
              </span>
            </span>
          </label>

          <FormError message={error} />

          <div className="flex justify-end gap-2 pt-1">
            <GhostButton type="button" onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </GhostButton>
            <PrimaryButton type="submit" disabled={pending}>
              {pending ? "Salvando..." : editing ? "Salvar alterações" : "Vincular"}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

function AccessBadge({ user }: { user: AppUserWithDns }) {
  if (isPartnerClient(user)) {
    return (
      <span className="inline-flex rounded-full bg-zinc-500/10 px-2.5 py-1 text-xs font-medium text-zinc-300">
        Parceiro
      </span>
    );
  }

  if (user.is_activated && isAppAccessValid(user)) {
    return (
      <span className="inline-flex rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-red-300">
        Ativado
      </span>
    );
  }

  if (isAppAccessValid(user)) {
    return (
      <span className="inline-flex rounded-full bg-zinc-500/10 px-2.5 py-1 text-xs font-medium text-zinc-400">
        Teste 7 dias
      </span>
    );
  }

  return (
    <span className="inline-flex rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">
      Expirado
    </span>
  );
}
