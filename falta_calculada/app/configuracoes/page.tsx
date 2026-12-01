"use client";

/** Configurações: aparência (tema), vínculo do casal, backup e logout. */

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Heart,
  Loader2,
  LogOut,
  MailWarning,
  Moon,
  Sun,
  Upload,
} from "lucide-react";
import { getSnapshot, importData } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { useTheme } from "@/lib/theme";
import type { AppData } from "@/lib/types";
import { PartnerSwitch } from "@/components/PartnerSwitch";

export default function ConfiguracoesPage() {
  const { sessao, parceiro, atualizarParceiro, sair } = useSync();
  const { theme, toggle } = useTheme();

  const [invite, setInvite] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [importedOk, setImportedOk] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendOk, setResendOk] = useState(false);

  useEffect(() => {
    if (!sessao) return;
    // carrega convite ativo (não usado, não expirado)
    void (async () => {
      try {
        const res = await fetch("/api/couple/invite");
        if (!res.ok) return;
        const out = (await res.json()) as { codigo: string | null };
        setInvite(out.codigo);
      } catch {
        // silencioso
      }
    })();
  }, [sessao]);

  const generateInvite = useCallback(async () => {
    setInviteBusy(true);
    try {
      const res = await fetch("/api/couple/invite", { method: "POST" });
      const out = (await res.json().catch(() => null)) as { codigo?: string } | null;
      if (res.ok && out?.codigo) setInvite(out.codigo);
    } finally {
      setInviteBusy(false);
    }
  }, []);

  async function acceptInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!sessao) return;
    setAcceptBusy(true);
    setAcceptError(null);
    try {
      const res = await fetch("/api/couple/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: codeInput.trim().toUpperCase() }),
      });
      const out = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.ok) {
        setAccepted(true);
        atualizarParceiro();
      } else {
        setAcceptError(
          out?.error ?? "Código inválido, expirado ou já usado. Peça um novo.",
        );
      }
    } catch {
      setAcceptError("Não foi possível aceitar o convite. Tente de novo.");
    } finally {
      setAcceptBusy(false);
    }
  }

  async function resendVerification() {
    setResendBusy(true);
    setResendOk(false);
    try {
      const res = await fetch("/api/auth/resend-verification", { method: "POST" });
      if (res.ok) setResendOk(true);
    } finally {
      setResendBusy(false);
    }
  }

  function exportBackup() {
    const doc = getSnapshot();
    const blob = new Blob([JSON.stringify(doc, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `faltacalculada-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite reimportar o mesmo arquivo depois
    if (!file) return;
    setBackupError(null);
    setImportedOk(false);
    try {
      const parsed = JSON.parse(await file.text()) as AppData;
      if (!parsed || !Array.isArray(parsed.semesters)) throw new Error("formato");
      const ok = window.confirm(
        "Isso substitui todos os dados atuais deste dispositivo. Continuar?",
      );
      if (!ok) return;
      importData(parsed);
      setImportedOk(true);
    } catch {
      setBackupError(
        "Não foi possível ler o arquivo. Use um backup gerado pelo app.",
      );
    }
  }

  // gate do AuthGate garante sessão; seguro apenas aguardar
  if (!sessao) {
    return <p className="pt-10 text-center text-muted">Carregando…</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Configurações</h1>
        <p className="mt-1 text-sm text-muted">
          {sessao.email}
          {parceiro && ` · conectado com ${parceiro.nomeExibicao}`}
        </p>
      </header>

      {/* -------------------------------------------- confirmação de e-mail */}
      {!sessao.emailVerificado && (
        <section
          aria-labelledby="verificar-email"
          className="flex flex-col gap-3 rounded-2xl border border-warning/30 bg-warning/10 p-4"
        >
          <h2 id="verificar-email" className="flex items-center gap-2 font-semibold">
            <MailWarning className="h-4 w-4 text-warning" aria-hidden />
            Confirme seu e-mail
          </h2>
          <p className="text-sm text-muted">
            Enviamos um link de confirmação para <strong>{sessao.email}</strong>.
            Confirmar mantém a conta protegida.
          </p>
          <button
            type="button"
            onClick={() => void resendVerification()}
            disabled={resendBusy}
            className="flex items-center justify-center gap-2 rounded-xl border border-soft py-2.5 text-sm font-medium text-muted transition-colors hover:text-foreground disabled:opacity-60"
          >
            {resendBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Reenviar e-mail
          </button>
          {resendOk && (
            <p className="flex items-center gap-2 text-sm text-success">
              <Check className="h-4 w-4" aria-hidden /> Link reenviado.
            </p>
          )}
        </section>
      )}

      {/* ------------------------------------------------------- aparência */}
      <section
        aria-labelledby="aparencia"
        className="flex flex-col gap-3 rounded-2xl border border-soft bg-surface p-4"
      >
        <h2 id="aparencia" className="font-semibold">
          Aparência
        </h2>
        <p className="text-sm text-muted">Escolha entre modo escuro e claro.</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tema">
          {(
            [
              { value: "dark", label: "Escuro", icon: Moon },
              { value: "light", label: "Claro", icon: Sun },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                if (theme !== value) toggle();
              }}
              aria-pressed={theme === value}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition-colors ${
                theme === value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-soft text-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* ------------------------------------------- visualização de dados */}
      <PartnerSwitch />

      {/* ------------------------------------------------- vínculo do casal */}
      {parceiro ? (
        <div className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm">
          <Heart className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
          <p>
            Vinculado com <strong>{parceiro.nomeExibicao}</strong>. Alterne entre
            os dados na seção &quot;Visualização de dados&quot; acima.
          </p>
        </div>
      ) : (
        <>
          <section
            aria-labelledby="gerar-codigo"
            className="flex flex-col gap-3 rounded-2xl border border-soft bg-surface p-4"
          >
            <h2 id="gerar-codigo" className="font-semibold">
              Convidar parceiro(a)
            </h2>
            <p className="text-sm text-muted">
              Gere um código e envie para seu parceiro(a). Ele vale 24h.
            </p>

            {invite ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
                <span className="font-mono text-2xl font-bold tracking-[0.3em] text-primary">
                  {invite}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(invite);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-soft p-2 text-sm text-muted transition-colors hover:text-foreground"
                  aria-label="Copiar código"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-success" aria-hidden />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden />
                  )}
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void generateInvite()}
                disabled={inviteBusy}
                className="flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-soft hover:text-black disabled:opacity-60"
              >
                {inviteBusy && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                )}
                Gerar código
              </button>
            )}
          </section>

          <section
            aria-labelledby="usar-codigo"
            className="flex flex-col gap-3 rounded-2xl border border-soft bg-surface p-4"
          >
            <h2 id="usar-codigo" className="font-semibold">
              Tem um código?
            </h2>
            {accepted ? (
              <p className="flex items-center gap-2 text-sm text-success">
                <Check className="h-4 w-4" aria-hidden /> Vinculado! Volte para
                a tela inicial.
              </p>
            ) : (
              <form className="flex gap-2" onSubmit={acceptInvite}>
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={6}
                  aria-label="Código do convite"
                  className="w-32 rounded-xl border border-soft bg-surface-raised px-3 py-2.5 text-center font-mono text-lg tracking-widest"
                />
                <button
                  type="submit"
                  disabled={acceptBusy || codeInput.length < 6}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-soft hover:text-black disabled:opacity-60"
                >
                  {acceptBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                  Vincular
                </button>
              </form>
            )}
            {acceptError && (
              <p role="alert" className="text-sm text-danger">
                {acceptError}
              </p>
            )}
          </section>
        </>
      )}

      {/* -------------------------------------------------- backup dos dados */}
      <section
        aria-labelledby="backup"
        className="flex flex-col gap-3 rounded-2xl border border-soft bg-surface p-4"
      >
        <h2 id="backup" className="font-semibold">
          Backup dos dados
        </h2>
        <p className="text-sm text-muted">
          Exporte uma cópia dos seus dados ou restaure a partir de um arquivo.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={exportBackup}
            className="flex items-center justify-center gap-2 rounded-xl border border-soft py-2.5 text-sm font-medium text-muted transition-colors hover:text-foreground"
          >
            <Download className="h-4 w-4" aria-hidden /> Exportar
          </button>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-soft py-2.5 text-sm font-medium text-muted transition-colors hover:text-foreground">
            <Upload className="h-4 w-4" aria-hidden /> Importar
            <input
              type="file"
              accept="application/json,.json"
              onChange={importBackup}
              className="hidden"
            />
          </label>
        </div>
        {importedOk && (
          <p className="flex items-center gap-2 text-sm text-success">
            <Check className="h-4 w-4" aria-hidden /> Dados restaurados.
          </p>
        )}
        {backupError && (
          <p role="alert" className="text-sm text-danger">
            {backupError}
          </p>
        )}
      </section>

      <button
        type="button"
        onClick={() => void sair()}
        className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-soft py-2.5 text-sm font-medium text-muted transition-colors hover:border-danger/40 hover:text-danger"
      >
        <LogOut className="h-4 w-4" aria-hidden /> Sair da conta
      </button>
    </div>
  );
}
