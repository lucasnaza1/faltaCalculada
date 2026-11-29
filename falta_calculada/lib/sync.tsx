"use client";

/** SyncProvider — sincroniza o documento AppData com a API própria (Prisma/Postgres).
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
import type { PartnerInfo, UserDto } from "./auth/dto";

export type SyncStatus = "idle" | "syncing" | "synced" | "error";

/** peso do documento: nº de registros reais (matérias + faltas + eventos) */
function docWeight(d: AppData | null | undefined): number {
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
function hasSubjects(d: AppData | null | undefined): boolean {
  return !!d?.semesters?.some((s) => s.subjects.length > 0);
}

interface SyncState {
  /** usuário logado (null = deslogado) */
  session: UserDto | null;
  /** true quando a checagem inicial de sessão terminou */
  ready: boolean;
  status: SyncStatus;
  partner: PartnerInfo | null;
  partnerData: AppData | null;
  /** documento local do usuário logado (para checagens de UI) */
  sessionData: AppData | null;
  /** true quando a UI está exibindo os dados do parceiro (somente leitura) */
  viewingPartner: boolean;
  setViewingPartner: (v: boolean) => void;
  /** modo leitura: mutações bloqueadas */
  readOnly: boolean;
  refreshPartner: () => void;
  /** relê a sessão em /api/me (usado após login/cadastro) */
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SyncContext = createContext<SyncState | null>(null);

const PUSH_DEBOUNCE_MS = 1500;
const PARTNER_POLL_MS = 60_000;
const STORAGE_KEY = "falta-calculada:v1";

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<UserDto | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [partnerData, setPartnerData] = useState<AppData | null>(null);
  /** documento local — espelha o store para a UI */
  const localData = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [viewingPartner, setViewingPartnerState] = useState(false);

  const sessionRef = useRef<UserDto | null>(null);
  const revRef = useRef(0);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const setViewingPartner = useCallback((v: boolean) => {
    setViewingPartnerState(v);
  }, []);

  // ---------------------------------------------------------------- sessão
  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/me");
      if (!res.ok) {
        setSession(null);
        return;
      }
      const me = (await res.json()) as { user: UserDto };
      setSession(me.user);
    } catch {
      // rede fora: mantém o estado atual
    }
  }, []);

  useEffect(() => {
    let alive = true;
    // agendado fora do corpo do effect (evita cascata de setState síncrono)
    const kick = setTimeout(() => {
      void refreshSession().finally(() => {
        if (alive) setReady(true);
      });
    }, 0);
    return () => {
      alive = false;
      clearTimeout(kick);
    };
  }, [refreshSession]);

  // --------------------------------------------------------- push (debounce)
  const push = useCallback(async () => {
    if (!sessionRef.current) return;
    setStatus("syncing");
    try {
      const res = await fetch("/api/data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: getSnapshot(), rev: revRef.current }),
      });
      if (res.status === 409) {
        // outra sessão escreveu primeiro (last-write-wins) → adota o servidor
        const conflict = (await res.json()) as { data: AppData | null; rev: number };
        revRef.current = conflict.rev ?? 0;
        if (conflict.data) replaceData(conflict.data);
        setStatus("error");
        return;
      }
      if (!res.ok) {
        setStatus("error");
        return;
      }
      const out = (await res.json()) as { rev: number };
      revRef.current = out.rev ?? revRef.current;
      setStatus("synced");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    return subscribeMutations(() => {
      if (pushTimer.current) clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => void push(), PUSH_DEBOUNCE_MS);
    });
  }, [session, push]);

  // ------------------------------------------------------------- pull (login)
  const pull = useCallback(async () => {
    if (!sessionRef.current) return;
    // se há push pendente, não sobrescreve o local com o remoto (evita perder edição)
    if (pushTimer.current) return;
    setStatus("syncing");
    try {
      const res = await fetch("/api/data");
      if (!res.ok) {
        setStatus("error");
        return;
      }
      const remote = (await res.json()) as { data: AppData | null; rev: number };
      revRef.current = remote.rev ?? 0;

      const localDoc = getSnapshot();
      const localHasData = (() => {
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          return !!raw && (JSON.parse(raw) as AppData).semesters?.length > 0;
        } catch {
          return false;
        }
      })();

      const remoteW = docWeight(remote.data);
      const localW = localHasData ? docWeight(localDoc) : -1;

      if (remote.data && remoteW >= localW) {
        // nuvem igual ou mais completa → adota
        replaceData(remote.data);
        setStatus("synced");
      } else if (localHasData && localW > remoteW) {
        // local mais completo (conta nova com histórico local) → sobe o local
        const put = await fetch("/api/data", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: localDoc, rev: revRef.current }),
        });
        if (put.ok) {
          const out = (await put.json()) as { rev: number };
          revRef.current = out.rev ?? revRef.current;
          setStatus("synced");
        } else {
          setStatus("error");
        }
      } else {
        setStatus("idle");
      }
    } catch {
      setStatus("error");
    }
  }, []);

  // --------------------------------------------------------- parceiro (poll)
  const loadPartner = useCallback(async () => {
    if (!sessionRef.current) return;
    try {
      const res = await fetch("/api/couple");
      if (!res.ok) return;
      const out = (await res.json()) as {
        partner: PartnerInfo | null;
        partnerData: AppData | null;
      };
      setPartner(out.partner);
      setPartnerData(out.partnerData);
      if (!out.partner) setViewingPartnerState(false);
    } catch {
      // silencioso: o próximo poll tenta de novo
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    // agendado fora do corpo do effect (evita cascata de setState síncrono)
    const kick = setTimeout(() => {
      void pull();
      void loadPartner();
    }, 0);
    const id = setInterval(() => {
      void pull();
      void loadPartner();
    }, PARTNER_POLL_MS);
    const onFocus = () => {
      void pull();
      void loadPartner();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(kick);
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [session, pull, loadPartner]);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // mesmo se falhar, limpamos o estado local
    }
    revRef.current = 0;
    setSession(null);
    setPartner(null);
    setPartnerData(null);
    setViewingPartnerState(false);
  }, []);

  const value = useMemo<SyncState>(() => {
    // fallback: usuário sem registros próprios + parceiro com dados →
    // exibe os dados do parceiro automaticamente (somente leitura)
    const partnerFallback = !hasSubjects(localData) && hasSubjects(partnerData);

    return {
      session,
      ready,
      status,
      partner,
      partnerData,
      sessionData: localData,
      viewingPartner: partnerFallback || (viewingPartner && !!partnerData),
      setViewingPartner,
      readOnly: partnerFallback || (viewingPartner && !!partnerData),
      refreshPartner: () => void loadPartner(),
      refreshSession,
      signOut,
    };
  }, [
    session,
    ready,
    status,
    partner,
    partnerData,
    localData,
    viewingPartner,
    setViewingPartner,
    loadPartner,
    refreshSession,
    signOut,
  ]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncState {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync deve ser usado dentro de <SyncProvider>");
  return ctx;
}
