"use client";

import { useState, useTransition } from "react";
import { Plus, UserPlus } from "lucide-react";

import { createResellerAccount, setResellerStatus } from "@/app/actions/accounts";
import { Field, FormError, GhostButton, Input, PrimaryButton } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, isTimestampActive, toDateInput } from "@/lib/access";
import type { PanelUser } from "@/lib/types";

type FormState = {
  name: string;
  email: string;
  password: string;
  phone: string;
  telegram: string;
  dns_title: string;
  dns_url: string;
  expires_at: string;
};

const EMPTY: FormState = {
  name: "",
  email: "",
  password: "",
  phone: "",
  telegram: "",
  dns_title: "",
  dns_url: "",
  expires_at: "",
};

export function AccountsManager({ accounts }: { accounts: PanelUser[] }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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

  function toggle(account: PanelUser) {
    startTransition(async () => {
      const result = await setResellerStatus(account.id, !account.status);
      if (!result.ok) window.alert(result.error);
    });
  }

  return (
    <>
      <PageHeader
        title="Acessos do painel"
        subtitle="Somente o admin cria e-mail e senha. Cada cadastro gera uma DNS com código automático."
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
              <th className="px-5 py-3.5 font-medium">Telefone</th>
              <th className="px-5 py-3.5 font-medium">Telegram</th>
              <th className="px-5 py-3.5 font-medium">Vencimento</th>
              <th className="px-5 py-3.5 font-medium">Status</th>
              <th className="px-5 py-3.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {accounts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-14 text-center">
                  <UserPlus className="mx-auto mb-3 size-8 text-zinc-700" />
                  <p className="text-zinc-400">Nenhum acesso de parceiro ainda.</p>
                </td>
              </tr>
            ) : (
              accounts.map((account) => {
                const active = account.status && isTimestampActive(account.expires_at);
                return (
                  <tr key={account.id} className="hover:bg-panel-raised/60">
                    <td className="px-5 py-4 font-medium text-white">{account.name}</td>
                    <td className="px-5 py-4 text-zinc-300">{account.email}</td>
                    <td className="px-5 py-4 text-zinc-400">{account.phone ?? "—"}</td>
                    <td className="px-5 py-4 text-zinc-400">{account.telegram ?? "—"}</td>
                    <td className="px-5 py-4 text-zinc-300">{formatDate(account.expires_at)}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                          active ? "bg-accent/15 text-red-300" : "bg-zinc-500/10 text-zinc-500"
                        }`}
                      >
                        {active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => toggle(account)}
                        className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-panel-raised disabled:opacity-40"
                      >
                        {account.status ? "Desativar" : "Ativar"}
                      </button>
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
        description="O código de parceria da DNS é gerado automaticamente. Esse usuário só poderá editar as DNS dele."
      >
        <form onSubmit={submit} className="space-y-4">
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
          <Field label="Senha" hint="Mínimo de 8 caracteres.">
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={8}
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
          <Field label="Título da DNS">
            <Input value={form.dns_title} onChange={(e) => setForm({ ...form, dns_title: e.target.value })} required />
          </Field>
          <Field label="Endereço DNS" hint="Inclua o protocolo e a porta.">
            <Input
              value={form.dns_url}
              onChange={(e) => setForm({ ...form, dns_url: e.target.value })}
              placeholder="http://servidor.com"
              required
            />
          </Field>
          <Field label="Vencimento" hint="Expira o acesso e deixa a DNS inativa.">
            <Input
              type="date"
              value={form.expires_at}
              onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
            />
          </Field>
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
    </>
  );
}
