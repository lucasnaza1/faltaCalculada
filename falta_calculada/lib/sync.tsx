"use client";

/** ProvedorSync — sincroniza o documento AppData com a API própria (Prisma/Postgres).
 *
 * Estratégia document-based (1 linha JSONB por usuário, versionada por `rev`):
 * - Pull ao logar / ao focar o app: heurística de "peso" decide quem vence.
 * - Push debounced após mutações locais; `rev` desatualizado → 409 → adota servidor.
 * - Primeiro login com localStorage populado e nuvem vazia → sobe o local.
 * - Poll do parceiro (60s + foco) alimenta o modo leitura.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { AppData } from "./types";
import {
  getSnapshot,
  getServerSnapshot,
  replaceData,
  subscribe,
  subscribeMutations,
} from "./store";
import type { InfoParceiro, UsuarioDto } from "./auth/dto";

export type EstadoSync = "idle" | "syncing" | "synced" | "error";

/** peso do documento: nº de registros reais (matérias + faltas + eventos) */
function pesoDocumento(d: AppData | null | undefined): number {
  if (!d?.semesters?.length) return -1;
  let w = 0;
  for (const sem of d.semesters) {
    w += sem.subjects.length;
    for (const sub of sem.subjects) w += sub.absences.length;
    w += sem.events.length;
  }
  return w;
}

/** documento tem ao menos uma matéria cadastrada? */
function temMaterias(d: AppData | null | undefined): boolean {
  return !!d?.semesters?.some((s) => s.subjects.length > 0);
}

interface EstadoSincronizacao {
  /** usuário logado (null = deslogado) */
  sessao: UsuarioDto | null;
  /** true quando a checagem inicial de sessão terminou */
  pronto: boolean;
  estado: EstadoSync;
  parceiro: InfoParceiro | null;
  dadosParceiro: AppData | null;
  /** documento local do usuário logado (para checagens de UI) */
  dadosSessao: AppData | null;
  /** true quando a UI está exibindo os dados do parceiro (somente leitura) */
  exibindoParceiro: boolean;
  definirExibindoParceiro: (v: boolean) => void;
  /** modo leitura: mutações bloqueadas */
  somenteLeitura: boolean;
  atualizarParceiro: () => void;
  /** relê a sessão em /api/me (usado após login/cadastro) */
  atualizarSessao: () => Promise<void>;
  sair: () => Promise<void>;
}

const ContextoSync = createContext<EstadoSincronizacao | null>(null);

const DEBOUNCE_PUSH_MS = 1500;
const INTERVALO_POLL_PARCEIRO_MS = 60_000;
const CHAVE_ARMAZENAMENTO = "falta-calculada:v1";

export function ProvedorSync({ children }: { children: React.ReactNode }) {
  const [sessao, setSessao] = useState<UsuarioDto | null>(null);
  const [pronto, setPronto] = useState(false);
  const [estado, setEstado] = useState<EstadoSync>("idle");
  const [parceiro, setParceiro] = useState<InfoParceiro | null>(null);
  const [dadosParceiro, setDadosParceiro] = useState<AppData | null>(null);
  /** documento local — espelha o store para a UI */
  const dadosLocais = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [exibindoParceiro, setExibindoParceiroEstado] = useState(false);

  const sessaoRef = useRef<UsuarioDto | null>(null);
  const revRef = useRef(0);
  const timerPush = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    sessaoRef.current = sessao;
  }, [sessao]);

  const definirExibindoParceiro = useCallback((v: boolean) => {
    setExibindoParceiroEstado(v);
  }, []);

  // ---------------------------------------------------------------- sessão
  const atualizarSessao = useCallback(async () => {
    try {
      const res = await fetch("/api/me");
      if (!res.ok) {
        setSessao(null);
        return;
      }
      const me = (await res.json()) as { usuario: UsuarioDto };
      setSessao(me.usuario);
    } catch {
      // rede fora: mantém o estado atual
    }
  }, []);

  useEffect(() => {
    let alive = true;
    // agendado fora do corpo do effect (evita cascata de setState síncrono)
    const kick = setTimeout(() => {
      void atualizarSessao().finally(() => {
        if (alive) setPronto(true);
      });
    }, 0);
    return () => {
      alive = false;
      clearTimeout(kick);
    };
  }, [atualizarSessao]);

  // --------------------------------------------------------- push (debounce)
  const enviar = useCallback(async () => {
    if (!sessaoRef.current) return;
    setEstado("syncing");
    try {
      const res = await fetch("/api/data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dados: getSnapshot(), rev: revRef.current }),
      });
      if (res.status === 409) {
        // outra sessão escreveu primeiro (last-write-wins) → adota o servidor
        const conflito = (await res.json()) as { dados: AppData | null; rev: number };
        revRef.current = conflito.rev ?? 0;
        if (conflito.dados) replaceData(conflito.dados);
        setEstado("error");
        return;
      }
      if (!res.ok) {
        setEstado("error");
        return;
      }
      const out = (await res.json()) as { rev: number };
      revRef.current = out.rev ?? revRef.current;
      setEstado("synced");
    } catch {
      setEstado("error");
    }
  }, []);

  useEffect(() => {
    if (!sessao) return;
    return subscribeMutations(() => {
      if (timerPush.current) clearTimeout(timerPush.current);
      timerPush.current = setTimeout(() => void enviar(), DEBOUNCE_PUSH_MS);
    });
  }, [sessao, enviar]);

  // ------------------------------------------------------------- pull (login)
  const receber = useCallback(async () => {
    if (!sessaoRef.current) return;
    // se há push pendente, não sobrescreve o local com o remoto (evita perder edição)
    if (timerPush.current) return;
    setEstado("syncing");
    try {
      const res = await fetch("/api/data");
      if (!res.ok) {
        setEstado("error");
        return;
      }
      const remoto = (await res.json()) as { dados: AppData | null; rev: number };
      revRef.current = remoto.rev ?? 0;

      const docLocal = getSnapshot();
      const localTemDados = (() => {
        try {
          const raw = window.localStorage.getItem(CHAVE_ARMAZENAMENTO);
          return !!raw && (JSON.parse(raw) as AppData).semesters?.length > 0;
        } catch {
          return false;
        }
      })();

      const pesoRemoto = pesoDocumento(remoto.dados);
      const pesoLocal = localTemDados ? pesoDocumento(docLocal) : -1;

      if (remoto.dados && pesoRemoto >= pesoLocal) {
        // nuvem igual ou mais completa → adota
        replaceData(remoto.dados);
        setEstado("synced");
      } else if (localTemDados && pesoLocal > pesoRemoto) {
        // local mais completo (conta nova com histórico local) → sobe o local
        const put = await fetch("/api/data", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dados: docLocal, rev: revRef.current }),
        });
        if (put.ok) {
          const out = (await put.json()) as { rev: number };
          revRef.current = out.rev ?? revRef.current;
          setEstado("synced");
        } else {
          setEstado("error");
        }
      } else {
        setEstado("idle");
      }
    } catch {
      setEstado("error");
    }
  }, []);

  // --------------------------------------------------------- parceiro (poll)
  const carregarParceiro = useCallback(async () => {
    if (!sessaoRef.current) return;
    try {
      const res = await fetch("/api/couple");
      if (!res.ok) return;
      const out = (await res.json()) as {
        parceiro: InfoParceiro | null;
        dadosParceiro: AppData | null;
      };
      setParceiro(out.parceiro);
      setDadosParceiro(out.dadosParceiro);
      if (!out.parceiro) setExibindoParceiroEstado(false);
    } catch {
      // silencioso: o próximo poll tenta de novo
    }
  }, []);

  useEffect(() => {
    if (!sessao) return;
    // agendado fora do corpo do effect (evita cascata de setState síncrono)
    const kick = setTimeout(() => {
      void receber();
      void carregarParceiro();
    }, 0);
    const id = setInterval(() => {
      void receber();
      void carregarParceiro();
    }, INTERVALO_POLL_PARCEIRO_MS);
    const onFocus = () => {
      void receber();
      void carregarParceiro();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(kick);
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [sessao, receber, carregarParceiro]);

  const sair = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // mesmo se falhar, limpamos o estado local
    }
    revRef.current = 0;
    setSessao(null);
    setParceiro(null);
    setDadosParceiro(null);
    setExibindoParceiroEstado(false);
  }, []);

  const value = useMemo<EstadoSincronizacao>(() => {
    // fallback: usuário sem registros próprios + parceiro com dados →
    // exibe os dados do parceiro automaticamente (somente leitura)
    const fallbackParceiro = !temMaterias(dadosLocais) && temMaterias(dadosParceiro);

    return {
      sessao,
      pronto,
      estado,
      parceiro,
      dadosParceiro,
      dadosSessao: dadosLocais,
      exibindoParceiro: fallbackParceiro || (exibindoParceiro && !!dadosParceiro),
      definirExibindoParceiro,
      somenteLeitura: fallbackParceiro || (exibindoParceiro && !!dadosParceiro),
      atualizarParceiro: () => void carregarParceiro(),
      atualizarSessao,
      sair,
    };
  }, [
    sessao,
    pronto,
    estado,
    parceiro,
    dadosParceiro,
    dadosLocais,
    exibindoParceiro,
    definirExibindoParceiro,
    carregarParceiro,
    atualizarSessao,
    sair,
  ]);

  return <ContextoSync.Provider value={value}>{children}</ContextoSync.Provider>;
}

export function useSync(): EstadoSincronizacao {
  const ctx = useContext(ContextoSync);
  if (!ctx) throw new Error("useSync deve ser usado dentro de <ProvedorSync>");
  return ctx;
}
