import { useCallback, useEffect, useRef, useState } from "react";
import type { View } from "../lib/protocol";
import { play } from "./audio";

type Session = { code: string; token: string };
type Command = "create" | "join" | "setRounds" | "start" | "word" | "leave" | "rematch";
type Fields = { name?: string; word?: string; code?: string; round?: number; totalRounds?: number };

function storageKey(code: string) {
  return `patentes:${code}`;
}

export function useRoom() {
  const [session, setSession] = useState<Session | null>(null);
  const [invite, setInvite] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [name, setName] = useState("");
  const lastRequest = useRef(0);
  const sending = useRef(false);

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("sala")?.trim().toUpperCase();
    setName(localStorage.getItem("patentes:nombre") || "");
    if (!code) return;
    const token = sessionStorage.getItem(storageKey(code));
    if (token) setSession({ code, token });
    else setInvite(code);
  }, []);

  const reset = useCallback(() => {
    lastRequest.current++;
    if (session) sessionStorage.removeItem(storageKey(session.code));
    history.replaceState(null, "", "/");
    setSession(null);
    setView(null);
    setOffline(false);
    setError("");
    setInvite("");
  }, [session]);

  const request = useCallback(async (action: Command | "sync", fields?: Fields) => {
    const polling = action === "sync";
    if (sending.current) return false;
    if (!polling) {
      sending.current = true;
      setBusy(true);
      setError("");
    }
    const sequence = ++lastRequest.current;
    const started = Date.now();
    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...session, ...fields }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (sequence !== lastRequest.current) return false;
      if (response.status >= 500 && polling) throw new Error();
      setOffline(false);
      if (!response.ok) {
        if (session && [401, 404].includes(response.status)) reset();
        setError(data.error || "No se pudo completar la acción.");
        return false;
      }
      if (action === "leave") reset();
      else {
        const next: View = data.view;
        if (data.token) {
          sessionStorage.setItem(storageKey(next.code), data.token);
          const nickname = next.players.find(p => p.id === next.me)!.name;
          setName(nickname);
          localStorage.setItem("patentes:nombre", nickname);
          history.replaceState(null, "", `/?sala=${next.code}`);
          setSession({ code: next.code, token: data.token });
          setInvite("");
        }
        setView(next);
        setOffset(next.now - (started + Date.now()) / 2);
        if (action === "word") play("word");
      }
      return true;
    } catch {
      if (sequence === lastRequest.current) {
        if (polling) setOffline(true);
        else setError("No pudimos conectar. Revisá tu conexión y volvé a intentar.");
      }
      return false;
    } finally {
      if (!polling) {
        sending.current = false;
        setBusy(false);
      }
    }
  }, [session, reset]);

  const phase = view?.phase;
  const deadline = view?.deadline;
  const localDeadline = deadline ? deadline - offset : null;
  useEffect(() => {
    if (!session) return;
    let stopped = false;
    let syncing = false;
    let timer: ReturnType<typeof setTimeout>;
    function schedule(delay: number) {
      const untilEnd = localDeadline ? Math.max(250, localDeadline - Date.now() + 60) : delay;
      timer = setTimeout(sync, Math.min(delay, untilEnd));
    }
    async function sync() {
      if (syncing) return;
      syncing = true;
      clearTimeout(timer);
      await request("sync");
      syncing = false;
      if (stopped) return;
      schedule(delay());
    }
    const delay = () => document.hidden ? 6000 : phase === "round" ? 2400 : 1300;
    const onVisible = () => { if (!document.hidden) void sync(); };
    if (!phase) void sync();
    else schedule(delay());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session, request, phase, localDeadline]);

  useEffect(() => {
    if (phase === "round") play("round");
    if (phase === "results") play("end");
    if (phase === "finished") play("victory");
    if (phase) setError("");
  }, [phase]);

  return { view, name, invite, restoring: !!session && !view, request, reset, busy, offline, error, setError, offset };
}

export type Room = ReturnType<typeof useRoom>;

export function useCountdown(deadline: number | null, offset: number, ticking: boolean) {
  const [time, setTime] = useState(Date.now);
  useEffect(() => {
    if (!deadline) return;
    setTime(Date.now());
    const timer = setInterval(() => setTime(Date.now()), 150);
    return () => clearInterval(timer);
  }, [deadline]);
  const seconds = deadline ? Math.max(0, Math.ceil((deadline - time - offset) / 1000)) : 0;
  useEffect(() => {
    if (ticking && seconds > 0 && seconds <= 5) play("tick");
  }, [seconds, ticking]);
  return seconds;
}
