import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, Check, ChevronDown, Clock3, Copy, Crown, Flag, Link2, LockKeyhole, Minus, Play, Plus, RotateCcw,
  Send, Share2, Star, Trophy, UsersRound, X,
} from "lucide-react";
import { MAX_ROUNDS, type View } from "../lib/protocol";
import { Patente } from "./plate";
import { PlayerName } from "./player-name";
import { useCountdown, type Room } from "./use-room";
import { play } from "./audio";

type Props = { room: Room; view: View };

function Scores({ view }: { view: View }) {
  const lobby = view.phase === "lobby";
  const ranked = [...view.players].sort((a, b) => b.score - a.score);
  return (
    <section className="scores">
      <h3>{lobby ? <><UsersRound /> Jugadores <small>{ranked.length} / 8</small></> : <><Trophy /> Puntaje total</>}</h3>
      <ol>
        {ranked.map((player) => (
          <li key={player.id} className={player.id === view.me ? "mine" : ""}>
            <span className={`badge color-${view.players.indexOf(player) % 4}`}>{Array.from(player.name)[0].toUpperCase()}</span>
            <span className="player"><PlayerName name={player.name} />{player.id === view.me && <small> (vos)</small>}</span>
            {lobby ? player.id === view.host && <Crown aria-label="Anfitrión" /> : <b>{player.score} <small>pts</small></b>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Invitation({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  const [manualCopy, setManualCopy] = useState(false);
  const url = `${location.origin}/?sala=${code}`;
  const canShare = typeof navigator.share === "function";

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2600);
    return () => clearTimeout(timer);
  }, [message]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      play("tap");
      setMessage("¡Enlace copiado!");
    } catch {
      setManualCopy(true);
    }
  }

  async function shareLink() {
    try {
      await navigator.share({ title: "Patentes", text: `¡Jugá conmigo a Patentes! Sala ${code}\n${url}` });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyLink();
    }
  }

  return (
    <div className="invite">
      <button className="code" onClick={copyLink} aria-label={`Copiar enlace de la sala ${code}`}>{code} <Copy /></button>
      <div className="share-actions">
        {canShare && <button className="share" onClick={shareLink}><Share2 /> Compartir</button>}
        <button className="share" onClick={copyLink}><Link2 /> Copiar enlace</button>
      </div>
      {message && <p role="status">{message}</p>}
      {manualCopy && <label>Copiá este enlace
        <input readOnly value={url} onClick={event => event.currentTarget.select()} />
      </label>}
    </div>
  );
}

const roundCounts = Array.from({ length: MAX_ROUNDS }, (_, index) => index + 1);

function RoundSetting({ view, room }: Props) {
  const count = view.totalRounds;
  const change = (totalRounds: number) => room.request("setRounds", { totalRounds });
  return (
    <div className="round-setting">
      <h3 id="round-count"><Flag />Rondas</h3>
      {view.host === view.me ? <div className="round-picker">
        <button type="button" className="circle" aria-label="Una ronda menos"
          disabled={room.busy || count === 1} onClick={() => change(count - 1)}><Minus /></button>
        <div className="round-select">
          <select aria-labelledby="round-count" value={count} disabled={room.busy}
            onChange={event => change(Number(event.target.value))}>
            {roundCounts.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <ChevronDown aria-hidden="true" />
        </div>
        <button type="button" className="circle gold" aria-label="Una ronda más"
          disabled={room.busy || count === MAX_ROUNDS} onClick={() => change(count + 1)}><Plus /></button>
      </div> : <strong aria-live="polite">{count} {count === 1 ? "ronda" : "rondas"}</strong>}
    </div>
  );
}

function Lobby({ view, room }: Props) {
  const host = view.host === view.me;
  const waiting = view.players.length < 2;
  return (
    <section className="paper lobby">
      <h2>Sala de espera</h2>
      <p>Compartí el enlace para que tus amigos entren directo a esta sala.</p>
      <Invitation code={view.code} />
      <RoundSetting room={room} view={view} />
      <Scores view={view} />
      {room.error && <p role="alert">{room.error}</p>}
      {host && <button disabled={waiting || room.busy} className="button gold" onClick={() => room.request("start")}>
        <Play fill="currentColor" />Empezar partida
      </button>}
      {(waiting || !host) && <p className="waiting">{waiting ? "Esperando a otro jugador" : "Esperando que el anfitrión empiece"}<span>…</span></p>}
    </section>
  );
}

function Round({ view, room, seconds }: Props & { seconds: number }) {
  const [word, setWord] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const eligible = view.eligible.includes(view.me);
  const plate = view.plate!;
  const disabled = seconds === 0;
  return (
    <section className="paper round">
      <div className={`round-heading ${seconds <= 10 ? "urgent" : ""}`}>
        <h2><Flag />{view.round > view.totalRounds ? `Desempate ${view.round - view.totalRounds}` : `Ronda ${view.round} / ${view.totalRounds}`}</h2>
        <strong role="timer"><Clock3 />{seconds} s</strong>
        <div className="track"><div style={{ width: `${Math.min(100, seconds / 0.6)}%` }} /></div>
      </div>
      <Patente plate={plate} />
      <div className="value"><Star fill="currentColor" />{plate.value} {plate.value === 1 ? "punto" : "puntos"} por palabra</div>
      {eligible ? <>
        <p>Usá <strong>{plate.letters.split("").join(" → ")}</strong> en ese orden.</p>
        <form className="send" onSubmit={async event => {
          event.preventDefault();
          if (!word.trim() || room.busy || disabled) return;
          input.current?.focus();
          setWord("");
          if (!await room.request("word", { word, round: view.round })) {
            setWord(current => current || word);
            requestAnimationFrame(() => {
              if (input.current?.value === word) input.current.select();
            });
          }
        }}>
          <input autoCapitalize="off" autoComplete="off" spellCheck={false} maxLength={64}
            autoFocus enterKeyHint="send" autoCorrect="off" ref={input} disabled={disabled}
            aria-label="Tu palabra" placeholder={disabled ? "¡Tiempo!" : "Escribí una palabra"}
            value={word} onChange={event => {
              setWord(event.target.value);
              if (room.error) room.setError("");
            }} />
          <button className="button gold" aria-label="Enviar palabra" disabled={room.busy || disabled} onMouseDown={event => event.preventDefault()}><Send /></button>
        </form>
        {room.error && <p role="alert">{room.error}</p>}
        <div className="submitted">
          <h3>Tus palabras ({view.words.length}) <LockKeyhole aria-label="Solo vos podés verlas" /></h3>
          {view.words.length === 0 ? <p>Se revelan al terminar la ronda.</p> :
            <ul aria-live="polite">{[...view.words].reverse().map(w => <li key={w}>{w}</li>)}</ul>}
        </div>
      </> : <p>Solo juegan quienes empataron en el primer puesto. Podés seguir el desempate desde acá.</p>}
    </section>
  );
}

function Results({ view, room, seconds }: Props & { seconds: number }) {
  const finished = view.phase === "finished";
  const winner = view.players.find(p => p.id === view.winner);
  const ranked = [...view.results].sort((a,b) => b.points - a.points);
  return (
    <section className="paper results">
      {finished ? <>
        <Trophy className="cup" />
        <h2>{winner?.id === view.me ? "¡Ganaste!" : <>¡Ganó <PlayerName name={winner?.name} />!</>}</h2>
        <p>Fin de la partida · {winner?.score} puntos</p>
      </> : <>
        <h2>{view.round > view.totalRounds ? "Desempate" : `Ronda ${view.round}`} · Resultados</h2>
        <p className="next"><ArrowRight /> {view.winner ? "Resultado final" : view.round >= view.totalRounds ? "Desempate" : "Próxima ronda"} en {seconds} s</p>
      </>}
      {view.plate && ranked.length > 0 && <Patente plate={view.plate} />}
      <div className="breakdown">
        {ranked.map(result => (
          <div key={result.playerId}>
            <h3><span className="player"><PlayerName name={view.players.find(p => p.id === result.playerId)?.name} />{view.me === result.playerId && " (vos)"}</span>
              <strong>+{result.points} pts</strong></h3>
            {result.answers.length === 0 && <p>Sin respuestas</p>}
            <ul>
              {result.answers.map(answer => (
                <li key={answer.word} className={answer.valid ? "valid" : "invalid"}>
                  {answer.valid ? <Check aria-label="Válida" /> : <X aria-label="Rechazada" />}{answer.word}
                  {!answer.valid && <small>{answer.reason}</small>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {room.error && <p role="alert">{room.error}</p>}
      {finished && (view.me === view.host ?
        <button className="button gold" disabled={room.busy} onClick={() => room.request("rematch")}><RotateCcw />Volver a la sala</button>
        : <p className="waiting">Esperando al anfitrión para la revancha<span>…</span></p>)}
    </section>
  );
}

export function Table({ room, view }: Props) {
  const seconds = useCountdown(view.deadline, room.offset, view.phase === "round");
  return (
    <div className="table">
      <img className="small-title" src="/patentes.webp" alt="Patentes" width="1124" height="568" />
      {view.phase === "finished" && <div className="confetti" aria-hidden="true">
        {Array.from({ length: 50 }, (_, i) => <i key={i} style={{
          left: `${(i * 37) % 100}%`, animationDelay: `${i % 13 * 0.16}s`, animationDuration: `${2 + (i % 7) / 3}s`,
        }} />)}
      </div>}
      {view.phase === "lobby" ? <Lobby room={room} view={view} /> :
        <div className="board">
          {view.phase === "round" ?
            <Round key={view.round} view={view} room={room} seconds={seconds} /> :
            <Results key={view.phase} view={view} room={room} seconds={seconds} />}
          <aside className="paper">
            <Scores view={view} />
            <div className="room-number">Sala {view.code}</div>
          </aside>
        </div>}
    </div>
  );
}
