"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, MonitorSmartphone, Pencil, Plus, Trash2 } from "lucide-react";

import { createAppUser, deleteAppUser, updateAppUser } from "@/app/actions/users";
import { Field, FormError, GhostButton, Input, PrimaryButton, Select } from "@/components/ui/form";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import type { AppUserWithDns, DnsServer } from "@/lib/types";

type FormState = {
  dns_id: string;
  mac_address: string;
  username: string;
  password: string;
  parental_pin: string;
};

const EMPTY: FormState = {
  dns_id: "",
  mac_address: "",
  username: "",
  password: "",
  parental_pin: "0000",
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
  const [pending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, dns_id: servers[0] ? String(servers[0].id) : "" });
    setError(null);
    setOpen(true);
  }

  function openEdit(user: AppUserWithDns) {
    setEditing(user);
    setForm({
      dns_id: String(user.dns_id),
      mac_address: user.mac_address,
      username: user.username,
      password: user.password,
      parental_pin: user.parental_pin,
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
        <p className="mb-6 rounded-lg border border-amber-900/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-300">
          Cadastre ao menos uma DNS antes de vincular dispositivos.
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-edge bg-panel">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">ID DNS</th>
              <th className="px-5 py-3.5 font-medium">Endereço MAC</th>
              <th className="px-5 py-3.5 font-medium">Nome de Usuário</th>
              <th className="px-5 py-3.5 font-medium">Senha</th>
              <th className="px-5 py-3.5 font-medium">PIN Parental</th>
              <th className="px-5 py-3.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-14 text-center">
                  <MonitorSmartphone className="mx-auto mb-3 size-8 text-zinc-700" />
                  <p className="text-zinc-400">Nenhum dispositivo vinculado ainda.</p>
                </td>
              </tr>
            ) : (
              users.map((user) => (
                <tr key={user.id} className="transition-colors hover:bg-panel-raised/60">
                  <td className="px-5 py-4">
                    <span className="font-mono text-zinc-300">{user.dns_id}</span>
                    {user.dns_servers ? (
                      <span className="ml-2 text-xs text-zinc-600">{user.dns_servers.title}</span>
                    ) : null}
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
                  #{server.id} — {server.title} ({server.partner_code})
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
