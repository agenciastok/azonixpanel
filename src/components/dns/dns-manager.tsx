"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Pencil, Plus, RefreshCw, Server, Trash2 } from "lucide-react";

import { createDnsServer, deleteDnsServer, renewDnsServer, updateDnsServer } from "@/app/actions/dns";
import { Field, FormError, GhostButton, Input, PrimaryButton } from "@/components/ui/form";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, isDnsEffectivelyActive, toDateInput } from "@/lib/access";
import type { DnsServer, PanelUser } from "@/lib/types";

type FormState = {
  title: string;
  dns_url: string;
  status: boolean;
  expires_at: string;
  owner_id: string;
};

const EMPTY: FormState = { title: "", dns_url: "", status: true, expires_at: "", owner_id: "" };

export function DnsManager({
  servers,
  owners,
  canManage,
}: {
  servers: DnsServer[];
  owners: PanelUser[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<DnsServer | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setOpen(true);
  }

  function openEdit(server: DnsServer) {
    setEditing(server);
    setForm({
      title: server.title,
      dns_url: server.dns_url,
      status: server.status,
      expires_at: toDateInput(server.expires_at),
      owner_id: server.owner_id == null ? "" : String(server.owner_id),
    });
    setError(null);
    setOpen(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = editing
        ? await updateDnsServer(editing.id, form)
        : await createDnsServer(form);

      if (result.ok) setOpen(false);
      else setError(result.error);
    });
  }

  function renew(server: DnsServer) {
    startTransition(async () => {
      const result = await renewDnsServer(server.id);
      if (!result.ok) window.alert(result.error);
    });
  }

  function remove(server: DnsServer) {
    const confirmed = window.confirm(
      `Deletar a DNS "${server.title}"?\n\nSe houver listas vinculadas, a exclusão será bloqueada.`,
    );
    if (!confirmed) return;

    startTransition(async () => {
      const result = await deleteDnsServer(server.id);
      if (!result.ok) window.alert(result.error);
    });
  }

  return (
    <>
      <PageHeader
        title="Gerenciamento de DNS"
        subtitle={`${servers.length} ${servers.length === 1 ? "servidor cadastrado" : "servidores cadastrados"}. Um acesso pode ter várias DNS.`}
        action={
          canManage ? (
            <PrimaryButton type="button" onClick={openCreate}>
              <Plus className="size-4" />
              Nova DNS
            </PrimaryButton>
          ) : undefined
        }
      />

      {canManage ? null : (
        <p className="mb-6 rounded-lg border border-edge bg-panel-raised px-4 py-3 text-sm text-zinc-300">
          Você pode editar título e endereço das suas DNS. Para adicionar, excluir ou renovar, fale com o suporte.
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-edge bg-panel">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">ID</th>
              <th className="px-5 py-3.5 font-medium">Título</th>
              <th className="px-5 py-3.5 font-medium">Endereço DNS</th>
              <th className="px-5 py-3.5 font-medium">Código de Parceria</th>
              {canManage ? <th className="px-5 py-3.5 font-medium">Dono</th> : null}
              <th className="px-5 py-3.5 font-medium">Status</th>
              <th className="px-5 py-3.5 font-medium">Vencimento</th>
              <th className="px-5 py-3.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {servers.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 8 : 7} className="px-5 py-14 text-center">
                  <Server className="mx-auto mb-3 size-8 text-zinc-700" />
                  <p className="text-zinc-400">Nenhuma DNS cadastrada ainda.</p>
                  <p className="mt-1 text-xs text-zinc-600">
                    Cadastre a primeira para gerar o código de parceria.
                  </p>
                </td>
              </tr>
            ) : (
              servers.map((server) => (
                <tr key={server.id} className="transition-colors hover:bg-panel-raised/60">
                  <td className="px-5 py-4 font-mono text-zinc-500">{server.id}</td>
                  <td className="px-5 py-4 font-medium text-white">{server.title}</td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-400">{server.dns_url}</td>
                  <td className="px-5 py-4">
                    <PartnerCode code={server.partner_code} />
                  </td>
                  {canManage ? (
                    <td className="px-5 py-4 text-zinc-400">{server.panel_users?.name ?? "Admin"}</td>
                  ) : null}
                  <td className="px-5 py-4">
                    <StatusBadge active={isDnsEffectivelyActive(server)} />
                  </td>
                  <td className="px-5 py-4 text-sm text-zinc-300">
                    <span className={server.expires_at && !isDnsEffectivelyActive(server) ? "text-accent" : ""}>
                      {formatDate(server.expires_at)}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() => renew(server)}
                          disabled={pending}
                          title="Renovar +30 dias"
                          className="inline-flex items-center gap-1.5 rounded-md border border-edge px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-accent hover:bg-accent/10 hover:text-white disabled:opacity-40"
                        >
                          <RefreshCw className="size-3.5" />
                          Renovar
                        </button>
                      ) : null}
                      <IconButton label="Editar" onClick={() => openEdit(server)} disabled={pending}>
                        <Pencil className="size-4" />
                      </IconButton>
                      {canManage ? (
                        <IconButton
                          label="Deletar"
                          danger
                          onClick={() => remove(server)}
                          disabled={pending}
                        >
                          <Trash2 className="size-4" />
                        </IconButton>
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
        title={editing ? "Editar DNS" : "Nova DNS"}
        description={
          editing
            ? canManage
              ? `Código de parceria ${editing.partner_code} (não muda ao editar)`
              : "Você pode alterar título e endereço. Código, vencimento e exclusão ficam com o suporte."
            : "O código de parceria de 6 dígitos é gerado automaticamente."
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="Título">
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Nome da DNS"
              required
            />
          </Field>

          <Field label="Endereço DNS" hint="Inclua o protocolo e a porta.">
            <Input
              value={form.dns_url}
              onChange={(e) => setForm({ ...form, dns_url: e.target.value })}
              placeholder="http://servidor.com"
              required
            />
          </Field>

          {canManage ? (
            <>
              <Field label="Atrelar ao acesso" hint="Pode repetir o mesmo parceiro em várias DNS. Deixe em Admin se for da operação.">
                <select
                  value={form.owner_id}
                  onChange={(e) => setForm({ ...form, owner_id: e.target.value })}
                  className="w-full rounded-lg border border-edge bg-surface px-3 py-2.5 text-sm text-zinc-100 outline-none"
                >
                  <option value="">Admin</option>
                  {owners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name} — {owner.email}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Vencimento da mensalidade" hint="Data anterior a hoje desativa a DNS no banco.">
                <Input
                  type="date"
                  value={form.expires_at}
                  onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-3 rounded-lg border border-edge bg-surface px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.checked })}
                  className="size-4 accent-green-600"
                />
                <span className="text-sm text-zinc-300">
                  DNS ativa
                  <span className="block text-xs text-zinc-500">
                    Quando inativa, o handshake do app é recusado.
                  </span>
                </span>
              </label>
            </>
          ) : null}

          <FormError message={error} />

          <div className="flex justify-end gap-2 pt-1">
            <GhostButton type="button" onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </GhostButton>
            <PrimaryButton type="submit" disabled={pending}>
              {pending ? "Salvando..." : editing ? "Salvar alterações" : "Cadastrar DNS"}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

function PartnerCode({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false);
  const value = code ?? "";

  if (!value) {
    return <span className="text-zinc-500">—</span>;
  }

  function copy() {
    void navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      title="Copiar código"
      className="group inline-flex items-center gap-2 rounded-md bg-accent/10 px-2.5 py-1 font-mono text-sm tracking-widest text-green-300 transition-colors hover:bg-accent/20"
    >
      {value}
      {copied ? (
        <Check className="size-3.5 text-white" />
      ) : (
        <Copy className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        active ? "bg-accent/15 text-green-300" : "bg-zinc-500/10 text-zinc-500"
      }`}
    >
      <span className={`size-1.5 rounded-full ${active ? "bg-accent" : "bg-zinc-500"}`} />
      {active ? "Ativa" : "Inativa"}
    </span>
  );
}