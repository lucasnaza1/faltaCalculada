"use client";

/** Login / cadastro — e-mail + senha (API própria em /api/auth). */

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Loader2 } from "lucide-react";
import { useSync } from "@/lib/sync";

/** Lê a query string sem quebrar a hidratação (servidor → snapshot vazio). */
const subscribeSearch = () => () => {};
const getSearchSnapshot = () => window.location.search;
const getSearchServerSnapshot = () => "";

export default function EntrarPage() {
  const router = useRouter();
  const { session, ready, refreshSession } = useSync();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // retorno do link de confirmação de e-mail (?verificado=1 / ?erro=…)
  const params = new URLSearchParams(
    useSyncExternalStore(subscribeSearch, getSearchSnapshot, getSearchServerSnapshot),
  );
  const urlNotice = params.get("verificado")
    ? "E-mail confirmado! Agora é só entrar."
    : null;
  const urlError = params.get("erro")
    ? "Não foi possível confirmar o e-mail. O link pode ter expirado — faça login e peça outro."
    : null;
  const shownNotice = notice ?? urlNotice;
  const shownError = error ?? urlError;

  // já logado → vai direto para a home
  useEffect(() => {
    if (ready && session) router.replace("/");
  }, [ready, session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode === "signup" ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(mode === "signup" ? { displayName: name.trim() } : {}),
        }),
      });
      const out = (await res.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!res.ok) {
        setError(out?.error ?? "Não foi possível continuar.");
        return;
      }
      // atualiza a sessão no provider; o efeito acima leva para a home
      await refreshSession();
    } catch {
      setError("Falha de conexão. Verifique sua internet e tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="pt-6 text-center">
        <Heart className="mx-auto h-8 w-8 text-primary" aria-hidden />
        <h1 className="mt-3 text-2xl font-bold tracking-tight">
          falta<span className="text-primary">Calculada</span>
        </h1>
        <p className="mt-1 text-sm text-muted">
          {mode === "login"
            ? "Entre para sincronizar com seu parceiro(a)"
            : "Crie sua conta para começar o sync"}
        </p>
      </header>

      <form className="flex flex-col gap-4" onSubmit={submit}>
        {mode === "signup" && (
          <label className="flex flex-col gap-1.5 text-sm">
            Seu nome (aparece para o parceiro)
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Ana"
              className="rounded-xl border border-white/10 bg-surface-raised px-3 py-2.5 placeholder:text-muted/60"
            />
          </label>
        )}

        <label className="flex flex-col gap-1.5 text-sm">
          E-mail
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
            className="rounded-xl border border-white/10 bg-surface-raised px-3 py-2.5 placeholder:text-muted/60"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Senha
          <input
            type="password"
            required
            minLength={mode === "signup" ? 8 : 1}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "signup" ? "mínimo 8 caracteres" : ""}
            className="rounded-xl border border-white/10 bg-surface-raised px-3 py-2.5"
          />
        </label>

        {shownNotice && (
          <p role="status" className="flex items-center gap-2 text-sm text-success">
            <Check className="h-4 w-4" aria-hidden /> {shownNotice}
          </p>
        )}

        {shownError && (
          <p role="alert" className="text-sm text-danger">
            {shownError}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-white transition-colors hover:bg-primary-soft hover:text-black disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {mode === "login" ? "Entrar" : "Criar conta"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "signup" : "login");
          setError(null);
          setNotice(null);
        }}
        className="text-center text-sm text-muted underline-offset-4 hover:text-foreground hover:underline"
      >
        {mode === "login"
          ? "Não tem conta? Criar agora"
          : "Já tem conta? Entrar"}
      </button>
    </div>
  );
}
