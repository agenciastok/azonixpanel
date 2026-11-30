"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2, UserPlus } from "lucide-react";

import {
  addDnsToReseller,
  createResellerAccount,
  deleteResellerAccount,
  setResellerStatus,
  updateResellerAccount,
} from "@/app/actions/accounts";
import { Field, FormError, GhostButton, Input, PrimaryButton, Select } from "@/components/ui/form";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, isTimestampActive, toDateInput } from "@/lib/access";
import { PANEL_PLANS, formatPlanUsage, planLabel, planLimit } from "@/lib/plans";
import type { PanelPlan, PanelUser } from "@/lib/types";

type DnsForm = { title: string; dns_url: string };

type FormState = {
  name: string;
  email: string;
  password: string;
  phone: string;
  telegram: string;
  dns: DnsForm[];
  plan: PanelPlan;
  expires_at: string;
};

const EMPTY_DNS: DnsForm = { title: "", dns_url: "" };

const EMPTY: FormState = {
  name: "",
  email: "",
  password: "",
  phone: "",
  telegram: "",
  dns: [{ ...EMPTY_DNS }],
  plan: "50",
  expires_at: "",
};

export function AccountsManager({ accounts }: { accounts: PanelUser[] }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PanelUser | null>(null);
  const [dnsTarget, setDnsTarget] = useState<PanelUser | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [editForm, setEditForm] = useState<Omit<FormState, "dns">>(EMPTY);
  const [extraDns, setExtraDns] = useState<DnsForm>(EMPTY_DNS);
  const [error, setError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [dnsError, setDnsError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function openEdit(account: PanelUser) {
    setEditing(account);
    setEditForm({
      name: account.name,
      email: account.email,
      password: "",
      phone: account.phone ?? "",
      telegram: account.telegram ?? "",
      plan: account.plan,
      expires_at: toDateInput(account.expires_at),
    });
    setEditError(null);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createResellerAccount(form);
      if (result.ok) {
        setOpen(false);
        setForm(EMPTY);
      } else {
        setError(result.error);
      }
    });
  }

  function submitEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setEditError(null);
    startTransition(async () => {
      const result = await updateResellerAccount(editing.id, editForm);
      if (result.ok) setEditing(null);
      else setEditError(result.error);
    });
  }

  function submitExtraDns(event: React.FormEvent) {
    event.preventDefault();
    if (!dnsTarget) return;
    setDnsError(null);
    startTransition(async () => {
      const result = await addDnsToReseller(dnsTarget.id, extraDns);
      if (result.ok) {
        setDnsTarget(null);
        setExtraDns(EMPTY_DNS);
      } else {
        setDnsError(result.error);
      }
    });
  }

  function toggle(account: PanelUser) {
    startTransition(async () => {
      const result = await setResellerStatus(account.id, !account.status);
      if (!result.ok) window.alert(result.error);
    });
  }

  function remove(account: PanelUser) {
    const count = account.dns_servers?.length ?? 0;
    const confirmed = window.confirm(
      `Excluir o acesso de ${account.name}?\n\nO login será removido. ${
        count === 1
          ? "A DNS fica no painel com o admin."
          : count > 1
            ? "As DNS ficam no painel com o admin."
            : "Nenhuma DNS será apagada."
      }`,
    );
    if (!confirmed) return;

    startTransition(async () => {
      const result = await deleteResellerAccount(account.id);
      if (!result.ok) window.alert(result.error);
    });
  }

  return (
    <>
      <PageHeader
        title="Acessos do painel"
        subtitle="Somente o admin cria, edita e exclui logins. Um acesso pode ter várias DNS."
        action={
          <PrimaryButton
            type="button"
            onClick={() => {
              setForm(EMPTY);
              setError(null);
              setOpen(true);
            }}
          >
            <Plus className="size-4" />
            Novo acesso
          </PrimaryButton>
        }
      />

      <div className="overflow-hidden rounded-xl border border-edge bg-panel">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-edge text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">Nome</th>
              <th className="px-5 py-3.5 font-medium">E-mail</th>
              <th className="px-5 py-3.5 font-medium">DNS</th>
              <th className="px-5 py-3.5 font-medium">Plano</th>
              <th className="px-5 py-3.5 font-medium">Telefone</th>
              <th className="px-5 py-3.5 font-medium">Vencimento</th>
              <th className="px-5 py-3.5 font-medium">Status</th>
              <th className="px-5 py-3.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {accounts.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-14 text-center">
                  <UserPlus className="mx-auto mb-3 size-8 text-zinc-700" />
                  <p className="text-zinc-400">Nenhum acesso de parceiro ainda.</p>
                </td>
              </tr>
            ) : (
              accounts.map((account) => {
                const active = account.status && isTimestampActive(account.expires_at);
                const servers = account.dns_servers ?? [];
                const atLimit =
                  planLimit(account.plan) != null &&
                  (account.active_devices ?? 0) >= (planLimit(account.plan) ?? 0);
                return (
                  <tr key={account.id} className="hover:bg-panel-raised/60">
                    <td className="px-5 py-4 font-medium text-white">{account.name}</td>
                    <td className="px-5 py-4 text-zinc-300">{account.email}</td>
                    <td className="px-5 py-4 text-zinc-300">
                      {servers.length === 0 ? (
                        <span className="text-zinc-500">—</span>
                      ) : (
                        <ul className="space-y-1">
                          {servers.map((server) => (
                            <li key={server.id}>
                              <span className="text-white">{server.title}</span>
                              {server.partner_code ? (
                                <span className="ml-2 font-mono text-xs text-zinc-500">{server.partner_code}</span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-zinc-200">{planLabel(account.plan)}</p>
                      <p className={`text-xs ${atLimit ? "text-accent" : "text-zinc-500"}`}>
                        {formatPlanUsage(account.plan, account.active_devices ?? 0)}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-zinc-400">{account.phone ?? "—"}</td>
                    <td className="px-5 py-4 text-zinc-300">{formatDate(account.expires_at)}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                          active ? "bg-accent/15 text-green-300" : "bg-zinc-500/10 text-zinc-500"
                        }`}
                      >
                        {active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => {
                            setDnsTarget(account);
                            setExtraDns(EMPTY_DNS);
                            setDnsError(null);
                          }}
                          className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-panel-raised disabled:opacity-40"
                        >
                          Adicionar DNS
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => toggle(account)}
                          className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-panel-raised disabled:opacity-40"
                        >
                          {account.status ? "Desativar" : "Ativar"}
                        </button>
                        <IconButton label="Editar acesso" onClick={() => openEdit(account)} disabled={pending}>
                          <Pencil className="size-4" />
                        </IconButton>
                        <IconButton label="Excluir acesso" danger onClick={() => remove(account)} disabled={pending}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Novo acesso de parceiro"
        description="Cadastre uma ou várias DNS. O código de parceria é gerado automaticamente. Esse usuário só poderá editar as DNS dele."
      >
        <form onSubmit={submit} className="space-y-4">
          <AccountFields form={form} setForm={setForm} passwordRequired />
          <div className="space-y-3 rounded-lg border border-edge bg-surface/60 p-3">
            <p className="text-sm font-medium text-zinc-300">DNS deste acesso</p>
            {form.dns.map((item, index) => (
              <div key={index} className="space-y-3 rounded-lg border border-edge bg-panel p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-wider text-zinc-500">DNS {index + 1}</p>
                  {form.dns.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          dns: form.dns.filter((_, current) => current !== index),
                        })
                      }
                      className="text-xs text-zinc-500 hover:text-green-300"
                    >
                      Remover
                    </button>
                  ) : null}
                </div>
                <Field label="Título da DNS">
                  <Input
                    value={item.title}
                    onChange={(e) => {
                      const dns = form.dns.map((current, currentIndex) =>
                        currentIndex === index ? { ...current, title: e.target.value } : current,
                      );
                      setForm({ ...form, dns });
                    }}
                    required
                  />
                </Field>
                <Field label="Endereço DNS" hint="Inclua o protocolo e a porta.">
                  <Input
                    value={item.dns_url}
                    onChange={(e) => {
                      const dns = form.dns.map((current, currentIndex) =>
                        currentIndex === index ? { ...current, dns_url: e.target.value } : current,
                      );
                      setForm({ ...form, dns });
                    }}
                    placeholder="http://servidor.com"
                    required
                  />
                </Field>
              </div>
            ))}
            <GhostButton
              type="button"
              onClick={() => setForm({ ...form, dns: [...form.dns, { ...EMPTY_DNS }] })}
              className="w-full"
            >
              <Plus className="size-4" />
              Adicionar outra DNS
            </GhostButton>
          </div>
          <FormError message={error} />
          <div className="flex justify-end gap-2 pt-1">
            <GhostButton type="button" onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </GhostButton>
            <PrimaryButton type="submit" disabled={pending}>
              {pending ? "Salvando..." : "Criar acesso"}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={editing != null}
        onClose={() => setEditing(null)}
        title={editing ? `Editar ${editing.name}` : "Editar acesso"}
        description="Deixe a senha em branco para manter a atual. O plano vale para todos os códigos deste acesso."
      >
        <form onSubmit={submitEdit} className="space-y-4">
          <AccountFields form={editForm} setForm={setEditForm} passwordRequired={false} />
          <FormError message={editError} />
          <div className="flex justify-end gap-2 pt-1">
            <GhostButton type="button" onClick={() => setEditing(null)} disabled={pending}>
              Cancelar
            </GhostButton>
            <PrimaryButton type="submit" disabled={pending}>
              {pending ? "Salvando..." : "Salvar alterações"}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={dnsTarget != null}
        onClose={() => setDnsTarget(null)}
        title={dnsTarget ? `Nova DNS para ${dnsTarget.name}` : "Nova DNS"}
        description="Essa DNS entra no mesmo login. O código de parceria é gerado automaticamente."
      >
        <form onSubmit={submitExtraDns} className="space-y-4">
          <Field label="Título da DNS">
            <Input
              value={extraDns.title}
              onChange={(e) => setExtraDns({ ...extraDns, title: e.target.value })}
              required
            />
          </Field>
          <Field label="Endereço DNS" hint="Inclua o protocolo e a porta.">
            <Input
              value={extraDns.dns_url}
              onChange={(e) => setExtraDns({ ...extraDns, dns_url: e.target.value })}
              placeholder="http://servidor.com"
              required
            />
          </Field>
          <FormError message={dnsError} />
          <div className="flex justify-end gap-2 pt-1">
            <GhostButton type="button" onClick={() => setDnsTarget(null)} disabled={pending}>
              Cancelar
            </GhostButton>
            <PrimaryButton type="submit" disabled={pending}>
              {pending ? "Salvando..." : "Adicionar DNS"}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

function AccountFields<T extends Omit<FormState, "dns">>({
  form,
  setForm,
  passwordRequired,
}: {
  form: T;
  setForm: (next: T) => void;
  passwordRequired: boolean;
}) {
  return (
    <>
      <Field label="Nome">
        <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label="E-mail (usuário de login)">
        <Input
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
        />
      </Field>
      <Field label="Senha" hint={passwordRequired ? "Mínimo de 8 caracteres." : "Deixe em branco para manter a senha atual."}>
        <Input
          type="password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required={passwordRequired}
          minLength={passwordRequired ? 8 : undefined}
          autoComplete="new-password"
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Telefone">
          <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <Field label="Telegram">
          <Input
            value={form.telegram}
            onChange={(e) => setForm({ ...form, telegram: e.target.value })}
            placeholder="@usuario"
          />
        </Field>
      </div>
      <Field label="Plano" hint="Limite de aparelhos distintos que podem entrar com os códigos deste acesso.">
        <Select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value as PanelPlan })} required>
          {PANEL_PLANS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Vencimento" hint="Data anterior a hoje desativa o acesso e as DNS no banco.">
        <Input
          type="date"
          value={form.expires_at}
          onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
        />
      </Field>
    </>
  );
}
