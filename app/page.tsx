"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, BookOpen, Check, CirclePlus, KeyRound, LogOut, Music2,
  UsersRound, Volume2, VolumeX, X,
} from "lucide-react";
import { play, setMusic, setSound, unlockAudio } from "./audio";
import { useRoom, type Room } from "./use-room";
import { DEFAULT_ROUNDS, MAX_ROUNDS } from "../lib/protocol";
import { Patente } from "./plate";
import { isRosario } from "./player-name";
import { Table } from "./table";

type Panel = "create" | "join" | "rules" | "leave";

function AudioControls() {
  const [effects, effectsOn] = useState(true);
  const [radio, radioOn] = useState(false);
  useEffect(() => {
    const enabled = localStorage.getItem("patentes:sonido") !== "off";
    effectsOn(enabled);
    setSound(enabled);
    return () => setMusic(false);
  }, []);
  return (
    <div className="audio">
      <button className="circle" aria-label={radio ? "Pausar música" : "Activar música"} aria-pressed={radio}
        onClick={() => { radioOn(!radio); setMusic(!radio); }}>
        <Music2 />{!radio && <span className="muted" />}
      </button>
      <button className="circle" aria-label={effects ? "Silenciar efectos" : "Activar efectos"} aria-pressed={effects}
        onClick={() => {
          effectsOn(!effects);
          setSound(!effects);
          localStorage.setItem("patentes:sonido", effects ? "off" : "on");
          play("tap");
        }}>
        {effects ? <Volume2 /> : <VolumeX />}
      </button>
    </div>
  );
}

function Menu({ open }: { open: (panel: Panel) => void }) {
  return (
    <div className="menu">
      <h1 className="title">
        <img src="/patentes.webp" alt="Patentes" width="1124" height="568" fetchPriority="high" />
        <i /><i /><i />
      </h1>
      <nav aria-label="Menú principal">
        <button className="button gold" onClick={() => open("create")}><CirclePlus />Crear sala</button>
        <button className="button teal" onClick={() => open("join")}><UsersRound />Unirme a sala</button>
        <button className="button cream" onClick={() => open("rules")}><BookOpen />Cómo jugar</button>
      </nav>
    </div>
  );
}

function Rules({ close }: { close: () => void }) {
  return (
    <div className="rules">
      <h2 id="heading">Cómo jugar</h2>
      <Patente plate={{ letters: "CRT", digits: "123", value: 6 }} />
      <p>De <b>2 a 8 jugadores</b> compiten a la vez. En cada ronda tenés <b>60 segundos</b> para escribir todas las palabras que puedas.</p>
      <p>Usá las tres letras <b>en orden</b>. Podés agregar otras antes, entre ellas o al final.</p>
      <div className="examples">
        <span><Check /><b>C</b>A<b>R</b><b>T</b>A</span>
        <span><Check /><b>C</b>O<b>R</b><b>T</b>INA</span>
        <span><X />TRACTOR</span>
      </div>
      <p>Cada acierto suma los tres números de la chapa: <b>1 + 2 + 3 = 6 puntos</b>. El mínimo es 1. Los errores no restan.</p>
      <details>
        <summary>¿Qué palabras valen?</summary>
        <p>Palabras del diccionario español, incluidos plurales y verbos conjugados. No valen nombres propios, abreviaturas, números ni frases. La Ñ no aparece en las patentes, pero sí vale en las palabras y es distinta de la N. No importan mayúsculas, tildes ni diéresis.</p>
        <p>Si una letra se repite, necesitás usarla dos veces. Cada palabra cuenta una vez por persona y ronda. Todas las respuestas se revelan al terminar el tiempo.</p>
      </details>
      <p>El anfitrión elige entre <b>1 y {MAX_ROUNDS} rondas</b> en la sala de espera. Si no cambia la cantidad, se juegan {DEFAULT_ROUNDS}. Gana quien sume más puntos. Si hay empate en el primer puesto, solo quienes empataron siguen jugando hasta que haya un ganador.</p>
      <button className="button gold" onClick={close}>¡Entendido!</button>
    </div>
  );
}

function Entry({ room, join, close }: { room: Room; join: boolean; close: () => void }) {
  const invited = join && /^[A-Z0-9]{5}$/.test(room.invite);
  const [code, setCode] = useState(invited ? room.invite : "");
  const [name, setName] = useState(room.name);
  const ready = name.trim() && (!join || code.length === 5);
  return (
    <form className="entry" onSubmit={async event => {
      event.preventDefault();
      if (ready && await room.request(join ? "join" : "create", { name, code }) && !room.invite) close();
    }}>
      <h2 id="heading">{invited ? `Sala ${code}` : join ? "Unirme a sala" : "Crear sala"}</h2>
      {invited && <p>Ingresá tu nombre para sumarte.</p>}
      {join && !invited && <label>Código de sala
        <div className="code-input">
          <KeyRound />
          <input name="code" placeholder="ABCDE" required minLength={5} spellCheck={false}
            autoComplete="off" autoCapitalize="characters" autoCorrect="off" enterKeyHint="next"
            value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
            onKeyDown={event => {
              if (event.key === "Enter") {
                event.preventDefault();
                document.getElementById("player-name")?.focus();
              }
            }} />
        </div>
      </label>}
      <div className="name-row">
        <label htmlFor="player-name">Tu nombre</label>
        <div className={isRosario(name) ? "rosario" : undefined}>
          <input id="player-name" name="name" placeholder="Tu nombre" required maxLength={24} autoComplete="nickname"
            enterKeyHint="done" value={name} onChange={event => setName(event.target.value)} />
        </div>
        <button type="submit" disabled={room.busy || !ready} aria-busy={room.busy} className="button gold">
          <Check aria-hidden="true" />{room.busy ? "…" : "Listo"}
        </button>
      </div>
      {!join && <p>Vas a recibir un código para invitar a tus amigos.</p>}
      {room.error && <p role="alert">{room.error}</p>}
    </form>
  );
}

function Modal({ panel, room, close }: { panel: Panel; room: Room; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="paper" ref={ref} aria-labelledby="heading"
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === ref.current) close(); }}>
      <div className="modal-content">
        <button className="close" onClick={close} aria-label="Cerrar" autoFocus><X /></button>
        {panel === "rules" ? <Rules close={close} /> : panel === "leave" ?
          <div className="leave">
            <h2 id="heading">¿Salir de la sala?</h2>
            <p>Vas a dejar tu lugar en esta partida.</p>
            {room.error && <p role="alert">{room.error}</p>}
            <button className="button red" disabled={room.busy} onClick={async () => {
              if (await room.request("leave")) close();
            }}><LogOut />Salir de la sala</button>
            <button className="text-button" onClick={close}>Quedarme</button>
          </div>
          : <Entry room={room} join={panel === "join"} close={close} />}
      </div>
    </dialog>
  );
}

export default function Home() {
  const room = useRoom();
  const [panel, setPanel] = useState<Panel | null>(null);
  const active = panel || (room.invite ? "join" : null);
  function close() {
    if (room.busy) return;
    if (room.invite) room.reset();
    setPanel(null);
    room.setError("");
  }
  function open(next: Panel) {
    room.setError("");
    play("tap");
    setPanel(next);
  }
  return (
    <main className={room.view ? "playing" : ""} onClickCapture={unlockAudio} onKeyDownCapture={unlockAudio}>
      <div className="landscape" aria-hidden="true" />
      <AudioControls />
      {room.view ? <>
        <button className="circle back" aria-label="Salir de la sala" onClick={() => open("leave")}><ArrowLeft /></button>
        <Table room={room} view={room.view} />
      </> : room.restoring ?
        <div className="restore paper">
          <h2>Volviendo a la sala…</h2>
          <button className="text-button" onClick={room.reset}>Volver al menú</button>
        </div>
        : <Menu open={open} />}
      {active && <Modal panel={active} room={room} close={close} />}
      {room.offline && <div className="notice" role="status">Sin conexión. Reintentando…</div>}
      {!room.view && !active && room.error && <button className="notice" onClick={() => room.setError("")}>{room.error} <X /></button>}
    </main>
  );
}
