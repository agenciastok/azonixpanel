"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Pencil, Plus, Server, Trash2 } from "lucide-react";

import { createDnsServer, deleteDnsServer, updateDnsServer } from "@/app/actions/dns";
import { Field, FormError, GhostButton, Input, PrimaryButton } from "@/components/ui/form";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import type { DnsServer } from "@/lib/types";

type FormState = { title: string; dns_url: string; status: boolean };

const EMPTY: FormState = { title: "", dns_url: "", status: true };

export function DnsManager({ servers }: { servers: DnsServer[] }) {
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
    setForm({ title: server.title, dns_url: server.dns_url, status: server.status });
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

  function remove(server: DnsServer) {
    const confirmed = window.confirm(
      `Deletar a DNS "${server.title}"?\n\nTodos os dispositivos vinculados a ela também serão removidos.`,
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
        subtitle={`${servers.length} ${servers.length === 1 ? "servidor cadastrado" : "servidores cadastrados"}`}
        action={
          <PrimaryButton type="button" onClick={openCreate}>
            <Plus className="size-4" />
            Nova DNS
          </PrimaryButton>
        }
      />

      <div className="overflow-hidden rounded-xl border border-edge bg-panel">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">ID</th>
              <th className="px-5 py-3.5 font-medium">Título</th>
              <th className="px-5 py-3.5 font-medium">Endereço DNS</th>
              <th className="px-5 py-3.5 font-medium">Código de Parceria</th>
              <th className="px-5 py-3.5 font-medium">Status</th>
              <th className="px-5 py-3.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {servers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-14 text-center">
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
                  <td className="px-5 py-4">
                    <StatusBadge active={server.status} />
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      <IconButton label="Editar" onClick={() => openEdit(server)} disabled={pending}>
                        <Pencil className="size-4" />
                      </IconButton>
                      <IconButton
                        label="Deletar"
                        danger
                        onClick={() => remove(server)}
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
        title={editing ? "Editar DNS" : "Nova DNS"}
        description={
          editing
            ? `Código de parceria ${editing.partner_code} (não muda ao editar)`
            : "O código de parceria de 9 dígitos é gerado automaticamente."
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

          <label className="flex items-center gap-3 rounded-lg border border-edge bg-surface px-3 py-2.5">
            <input
              type="checkbox"
              checked={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.checked })}
              className="size-4 accent-indigo-500"
            />
            <span className="text-sm text-zinc-300">
              DNS ativa
              <span className="block text-xs text-zinc-500">
                Quando inativa, o handshake do app é recusado.
              </span>
            </span>
          </label>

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

function PartnerCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      title="Copiar código"
      className="group inline-flex items-center gap-2 rounded-md bg-accent/10 px-2.5 py-1 font-mono text-sm tracking-widest text-indigo-300 transition-colors hover:bg-accent/20"
    >
      {code}
      {copied ? (
        <Check className="size-3.5 text-emerald-400" />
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
        active ? "bg-emerald-500/10 text-emerald-400" : "bg-zinc-500/10 text-zinc-500"
      }`}
    >
      <span className={`size-1.5 rounded-full ${active ? "bg-emerald-400" : "bg-zinc-500"}`} />
      {active ? "Ativa" : "Inativa"}
    </span>
  );
}