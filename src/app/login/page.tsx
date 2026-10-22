"use client";

import { useActionState } from "react";
import { Lock, Tv } from "lucide-react";

import { login } from "@/app/actions/auth";
import { Field, FormError, Input, PrimaryButton } from "@/components/ui/form";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(login, {});

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-edge bg-panel p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-xl bg-accent/15 text-accent">
            <Tv className="size-6" />
          </span>
          <h1 className="text-lg font-semibold text-white">SlimPlay</h1>
          <p className="text-sm text-zinc-500">Entre com o e-mail e a senha do seu acesso</p>
        </div>

        <form action={formAction} className="space-y-4">
          <Field label="E-mail">
            <Input type="email" name="email" autoComplete="username" required autoFocus placeholder="voce@email.com" />
          </Field>
          <Field label="Senha">
            <Input type="password" name="password" autoComplete="current-password" required />
          </Field>

          <FormError message={state?.error ?? null} />

          <PrimaryButton type="submit" disabled={pending} className="w-full">
            <Lock className="size-4" />
            {pending ? "Entrando..." : "Entrar"}
          </PrimaryButton>
        </form>
      </div>
    </div>
  );
}
