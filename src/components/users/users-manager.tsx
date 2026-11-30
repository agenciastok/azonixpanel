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
  device_key: string;
  username: string;
  password: string;
  playlist_name: string;
  playlist_type: string;
  m3u_url: string;
  epg_url: string;
  parental_pin: string;
  expires_at: string;
  is_activated: boolean;
};

const EMPTY: FormState = {
  dns_id: "",
  mac_address: "",
  device_key: "",
  username: "",
  password: "",
  playlist_name: "",
  playlist_type: "",
  m3u_url: "",
  epg_url: "",
  parental_pin: "0000",
  expires_at: "",
  is_activated: false,
};

function rowKey(user: AppUserWithDns) {
  return `${user.mac_address}-${user.list_id ?? "pending"}`;
}

function listKind(user: AppUserWithDns) {
  if (user.m3u_url) return "M3U";
  if (user.dns_id != null) return "Xtream";
  return "Pendente";
}

export function UsersManager({
  users,
  servers,
  canManage,
}: {
  users: AppUserWithDns[];
  servers: DnsServer[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<AppUserWithDns | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [dnsFilter, setDnsFilter] = useState("");
  const [pending, startTransition] = useTransition();

  const deviceCount = useMemo(() => new Set(users.map((user) => user.mac_address)).size, [users]);

  const usersByDns = useMemo(() => {
    const counts = new Map<number | "pending", number>();
    for (const user of users) {
      const key = user.dns_id == null ? "pending" : user.dns_id;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (!dnsFilter) return users;
    if (dnsFilter === "pending") return users.filter((user) => user.dns_id == null);
    const selectedId = Number(dnsFilter);
    return users.filter((user) => user.dns_id === selectedId);
  }, [users, dnsFilter]);

  const selectedServer = servers.find((server) => String(server.id) === dnsFilter);
  const selectedTotal = dnsFilter
    ? (usersByDns.get(dnsFilter === "pending" ? "pending" : Number(dnsFilter)) ?? 0)
    : users.length;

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
      mac_address: user.display_mac ?? user.mac_address,
      device_key: user.device_key ?? "",
      username: user.username,
      password: user.password,
      playlist_name: user.playlist_name ?? "",
      playlist_type: user.playlist_type ?? "",
      m3u_url: user.m3u_url ?? "",
      epg_url: user.epg_url ?? "",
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
        ? await updateAppUser(editing.mac_address, form, editing.list_id)
        : await createAppUser(form);

      if (result.ok) setOpen(false);
      else setError(result.error);
    });
  }

  function remove(user: AppUserWithDns) {
    const label =
      user.list_id == null
        ? `Deletar o dispositivo ${user.mac_address}?`
        : `Deletar a lista ${user.list_id} do MAC ${user.mac_address}?`;
    if (!window.confirm(label)) return;

    startTransition(async () => {
      const result = await deleteAppUser(user.mac_address, user.list_id);
      if (!result.ok) window.alert(result.error);
    });
  }

  function toggleReveal(id: string) {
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
        subtitle={`Últimos ${users.length} registros · ${deviceCount} ${deviceCount === 1 ? "dispositivo" : "dispositivos"} nesta página`}
        action={
          canManage ? (
            <PrimaryButton type="button" onClick={openCreate}>
              <Plus className="size-4" />
              Adicionar lista
            </PrimaryButton>
          ) : undefined
        }
      />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-edge bg-panel px-5 py-4">
        <label className="min-w-64 flex-1 space-y-1.5">
          <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
            <Search className="size-4 text-accent" />
            Pesquisar por DNS
          </span>
          <Select
            value={dnsFilter}
            onChange={(e) => setDnsFilter(e.target.value)}
            aria-label="Filtrar listas por DNS"
          >
            <option value="">Todas as listas</option>
            <option value="pending">Sem DNS / M3U</option>
            {servers.map((server) => (
              <option key={server.id} value={server.id}>
                {server.id} - {server.title}
              </option>
            ))}
          </Select>
        </label>

        <div className="rounded-lg border border-edge bg-surface px-4 py-2.5">
          <p className="text-xs uppercase tracking-wider text-zinc-500">
            {dnsFilter === "pending"
              ? "Sem DNS / M3U"
              : selectedServer
                ? `${selectedServer.id} - ${selectedServer.title}`
                : "Todas as listas"}
          </p>
          <p className="mt-0.5 text-lg font-semibold text-white">
            {selectedTotal}{" "}
            <span className="text-sm font-normal text-zinc-400">
              {selectedTotal === 1 ? "lista" : "listas"}
            </span>
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-edge bg-panel">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">Lista</th>
              <th className="px-5 py-3.5 font-medium">ID DNS</th>
              <th className="px-5 py-3.5 font-medium">Endereço MAC</th>
              <th className="px-5 py-3.5 font-medium">Device Key</th>
              <th className="px-5 py-3.5 font-medium">Tipo</th>
              <th className="px-5 py-3.5 font-medium">Nome</th>
              <th className="px-5 py-3.5 font-medium">Usuário</th>
              <th className="px-5 py-3.5 font-medium">Senha</th>
              <th className="px-5 py-3.5 font-medium">PIN</th>
              <th className="px-5 py-3.5 font-medium">Vencimento</th>
              <th className="px-5 py-3.5 font-medium">Acesso</th>
              {canManage ? <th className="px-5 py-3.5 text-right font-medium">Ações</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 12 : 11} className="px-5 py-14 text-center">
                  <MonitorSmartphone className="mx-auto mb-3 size-8 text-zinc-700" />
                  <p className="text-zinc-400">
                    {dnsFilter
                      ? "Nenhuma lista encontrada neste filtro."
                      : "Nenhuma lista cadastrada ainda."}
                  </p>
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => (
                <tr key={rowKey(user)} className="transition-colors hover:bg-panel-raised/60">
                  <td className="px-5 py-4 font-mono text-xs text-zinc-400">
                    {user.list_id == null ? "—" : user.list_id}
                  </td>
                  <td className="px-5 py-4">
                    {user.dns_id == null ? (
                      <span className="text-zinc-400">—</span>
                    ) : (
                      <span className="text-zinc-200">
                        {user.dns_id} - {user.dns_servers?.title ?? "DNS"}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-300">
                    {user.display_mac ?? user.mac_address}
                    {user.display_mac ? (
                      <span className="mt-0.5 block text-[10px] uppercase tracking-wide text-zinc-500">Roku</span>
                    ) : null}
                  </td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-300">{user.device_key ?? "—"}</td>
                  <td className="px-5 py-4 text-zinc-300">{listKind(user)}</td>
                  <td className="max-w-40 truncate px-5 py-4 text-zinc-300" title={user.playlist_name ?? user.m3u_url ?? ""}>
                    {user.playlist_name || "—"}
                  </td>
                  <td className="px-5 py-4 text-zinc-300">{user.username || "—"}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-zinc-400">
                        {user.password
                          ? revealed.has(rowKey(user))
                            ? user.password
                            : "•".repeat(8)
                          : "—"}
                      </span>
                      {user.password ? (
                        <IconButton
                          label={revealed.has(rowKey(user)) ? "Ocultar senha" : "Mostrar senha"}
                          onClick={() => toggleReveal(rowKey(user))}
                        >
                          {revealed.has(rowKey(user)) ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                        </IconButton>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-5 py-4 font-mono text-zinc-400">{user.parental_pin}</td>
                  <td className="px-5 py-4 text-sm text-zinc-300">{formatDate(user.expires_at)}</td>
                  <td className="px-5 py-4">
                    <AccessBadge user={user} />
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      {canManage ? (
                        <>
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
                        </>
                      ) : null}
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
        title={editing ? "Editar lista" : "Adicionar lista"}
        description="Cada linha vem da tabela lists, com MAC e device key do aparelho."
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="DNS" hint="Opcional para listas M3U.">
            <Select value={form.dns_id} onChange={(e) => setForm({ ...form, dns_id: e.target.value })}>
              <option value="">Sem DNS</option>
              {servers.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.id} - {server.title}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Endereço MAC" hint="Android: MAC real. Roku: MAC virtual derivado do aparelho (não aleatório).">
              <Input
                value={form.mac_address}
                onChange={(e) => setForm({ ...form, mac_address: e.target.value })}
                placeholder="EE:9E:C1:11:E0:BE"
                required
              />
            </Field>
            <Field label="Device key" hint="6 dígitos. Opcional.">
              <Input
                value={form.device_key}
                onChange={(e) => setForm({ ...form, device_key: e.target.value })}
                placeholder="123456"
                inputMode="numeric"
                maxLength={6}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Nome de usuário">
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="796889114"
              />
            </Field>

            <Field label="Senha">
              <Input
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="377137574"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Nome da lista">
              <Input
                value={form.playlist_name}
                onChange={(e) => setForm({ ...form, playlist_name: e.target.value })}
                placeholder="testem3u"
              />
            </Field>
            <Field label="Tipo">
              <Select
                value={form.playlist_type}
                onChange={(e) => setForm({ ...form, playlist_type: e.target.value })}
              >
                <option value="">Não informado</option>
                <option value="xtream">Xtream</option>
                <option value="url">M3U / URL</option>
              </Select>
            </Field>
          </div>

          <Field label="URL M3U">
            <Input
              value={form.m3u_url}
              onChange={(e) => setForm({ ...form, m3u_url: e.target.value })}
              placeholder="http://servidor/get.php?..."
            />
          </Field>

          <Field label="URL EPG">
            <Input
              value={form.epg_url}
              onChange={(e) => setForm({ ...form, epg_url: e.target.value })}
              placeholder="http://servidor/xmltv.php"
            />
          </Field>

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
              className="size-4 accent-green-600"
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
              {pending ? "Salvando..." : editing ? "Salvar alterações" : "Adicionar"}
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
      <span className="inline-flex rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-green-300">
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
