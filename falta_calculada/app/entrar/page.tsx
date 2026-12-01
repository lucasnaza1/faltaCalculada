"use client";

/** Login / cadastro — e-mail + senha (API própria em /api/auth). */

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Loader2 } from "lucide-react";
import { useSync } from "@/lib/sync";

/** Lê a query string sem quebrar a hidratação (servidor → snapshot vazio). */
const assinarBusca = () => () => {};
const obterBusca = () => window.location.search;
const obterBuscaServidor = () => "";

export default function EntrarPage() {
  const router = useRouter();
  const { sessao, pronto, atualizarSessao } = useSync();
  const [modo, setModo] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // retorno do link de confirmação de e-mail (?verificado=1 / ?erro=…)
  const params = new URLSearchParams(
    useSyncExternalStore(assinarBusca, obterBusca, obterBuscaServidor),
  );
  const avisoUrl = params.get("verificado")
    ? "E-mail confirmado! Agora é só entrar."
    : null;
  const erroUrl = params.get("erro")
    ? "Não foi possível confirmar o e-mail. O link pode ter expirado — faça login e peça outro."
    : null;
  const avisoExibido = aviso ?? avisoUrl;
  const erroExibido = erro ?? erroUrl;

  // já logado → vai direto para a home
  useEffect(() => {
    if (pronto && sessao) router.replace("/");
  }, [pronto, sessao, router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setOcupado(true);
    try {
      const res = await fetch(`/api/auth/${modo === "signup" ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          senha,
          ...(modo === "signup" ? { nomeExibicao: nome.trim() } : {}),
        }),
      });
      const out = (await res.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!res.ok) {
        setErro(out?.error ?? "Não foi possível continuar.");
        return;
      }
      // atualiza a sessão no provider; o efeito acima leva para a home
      await atualizarSessao();
    } catch {
      setErro("Falha de conexão. Verifique sua internet e tente de novo.");
    } finally {
      setOcupado(false);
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
          {modo === "login"
            ? "Entre para sincronizar com seu parceiro(a)"
            : "Crie sua conta para começar o sync"}
        </p>
      </header>

      <form className="flex flex-col gap-4" onSubmit={enviar}>
        {modo === "signup" && (
          <label className="flex flex-col gap-1.5 text-sm">
            Seu nome (aparece para o parceiro)
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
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
            minLength={modo === "signup" ? 8 : 1}
            autoComplete={modo === "login" ? "current-password" : "new-password"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder={modo === "signup" ? "mínimo 8 caracteres" : ""}
            className="rounded-xl border border-white/10 bg-surface-raised px-3 py-2.5"
          />
        </label>

        {avisoExibido && (
          <p role="status" className="flex items-center gap-2 text-sm text-success">
            <Check className="h-4 w-4" aria-hidden /> {avisoExibido}
          </p>
        )}

        {erroExibido && (
          <p role="alert" className="text-sm text-danger">
            {erroExibido}
          </p>
        )}

        <button
          type="submit"
          disabled={ocupado}
          className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-white transition-colors hover:bg-primary-soft hover:text-black disabled:opacity-60"
        >
          {ocupado && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {modo === "login" ? "Entrar" : "Criar conta"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          setModo(modo === "login" ? "signup" : "login");
          setErro(null);
          setAviso(null);
        }}
        className="text-center text-sm text-muted underline-offset-4 hover:text-foreground hover:underline"
      >
        {modo === "login"
          ? "Não tem conta? Criar agora"
          : "Já tem conta? Entrar"}
      </button>
    </div>
  );
}
