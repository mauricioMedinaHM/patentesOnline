import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { DEFAULT_ROUNDS, MAX_ROUNDS, type Player, type View } from "./protocol";
import { roomStore, type RoomStore } from "./store";
import { generatePlate, judgeWords, normalizeWord } from "./words";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PLAY_MS = 60_000;
const RESULTS_MS = 15_000;
const MAX_PLAYERS = 8;
const ACTIONS = new Set(["create", "join", "sync", "setRounds", "start", "word", "leave", "rematch"]);

type Member = Player & { tokenHash: string; words: string[] };
type Room = Omit<View, "me" | "host" | "now" | "players" | "words"> & {
  players: Member[];
  previousPlates: string[];
  savedAt: number;
};

type Options = {
  store?: RoomStore;
  clock?: () => number;
  draw?: typeof generatePlate;
};

type Reply = { view: View; token?: string } | { ok: true };

export class GameError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function codeForRoom() {
  return Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function register(input: unknown, players: Member[]) {
  const name = typeof input === "string" ? input.normalize("NFC").trim().replace(/ +/g, " ") : "";
  if (!name || name.length > 24 || /\p{C}/u.test(name)) {
    throw new GameError("Ingresá un nombre de hasta 24 caracteres.");
  }
  if (players.some((p) => !p.name.localeCompare(name, "es", { sensitivity: "base" }))) {
    throw new GameError("Ese nombre ya está en uso. Elegí otro.", 409);
  }
  const token = randomBytes(32).toString("base64url");
  const member: Member = { id: randomUUID(), name, score: 0, tokenHash: hash(token), words: [] };
  return { member, token };
}

function authenticate(room: Room, token: unknown) {
  const tokenHash = typeof token === "string" && token.length === 43 ? hash(token) : null;
  const member = room.players.find((player) => player.tokenHash === tokenHash);
  if (!member) throw new GameError("La sesión ya no es válida. Volvé a entrar.", 401);
  return member;
}

function view(room: Room, me: string, now: number): View {
  return {
    code: room.code,
    me,
    host: room.players[0].id,
    players: room.players.map(({ id, name, score }) => ({ id, name, score })),
    phase: room.phase,
    round: room.round,
    totalRounds: room.totalRounds,
    plate: room.plate,
    deadline: room.deadline,
    now,
    eligible: room.eligible,
    words: room.players.find((player) => player.id === me)!.words,
    results: room.results,
    winner: room.winner,
  };
}

function lobby(code: string, players: Member[], now: number, totalRounds = DEFAULT_ROUNDS): Room {
  return {
    code,
    players: players.map((p) => ({ ...p, score: 0, words: [] })),
    phase: "lobby",
    round: 0,
    totalRounds,
    plate: null,
    previousPlates: [],
    deadline: null,
    eligible: [],
    results: [],
    winner: null,
    savedAt: now,
  };
}

function leaders(room: Room) {
  const contenders = room.players.filter((p) => room.eligible.includes(p.id));
  const best = Math.max(...contenders.map((p) => p.score));
  return contenders.filter((p) => p.score === best).map((p) => p.id);
}

function beginRound(room: Room, now: number, draw: typeof generatePlate) {
  room.eligible = room.round < room.totalRounds ? room.players.map((p) => p.id) : leaders(room);
  room.phase = "round";
  room.round++;
  room.plate = draw(room.previousPlates);
  room.previousPlates.push(room.plate.letters);
  room.deadline = now + PLAY_MS;
  room.results = [];
  for (const player of room.players) player.words = [];
}

function endRound(room: Room, now: number) {
  const plate = room.plate!;
  room.phase = "results";
  room.deadline = now + RESULTS_MS;
  room.results = room.players
    .filter((p) => room.eligible.includes(p.id))
    .map((player) => {
      const answers = judgeWords(player.words, plate.letters);
      const points = answers.filter((answer) => answer.valid).length * plate.value;
      player.score += points;
      return { playerId: player.id, answers, points };
    });
  if (room.round >= room.totalRounds) {
    const top = leaders(room);
    if (top.length === 1) room.winner = top[0];
  }
}

function advance(room: Room, now: number, draw: typeof generatePlate) {
  while (room.deadline !== null && room.deadline <= now) {
    if (room.phase === "round") {
      endRound(room, room.deadline);
    } else if (room.winner) {
      room.phase = "finished";
      room.deadline = null;
    } else {
      beginRound(room, room.deadline, draw);
    }
  }
}

function submit(room: Room, player: Member, input: unknown, round: unknown) {
  if (room.phase !== "round" || round !== room.round) {
    throw new GameError("Esa ronda ya no está en juego.", 409);
  }
  if (!room.eligible.includes(player.id)) {
    throw new GameError("Solo juegan quienes empataron en el primer puesto.", 403);
  }
  const word = typeof input === "string" ? input.trim().normalize("NFC") : "";
  if (!/^[a-záéíóúüñ]{1,64}$/i.test(word)) {
    throw new GameError("Ingresá una sola palabra, sin espacios ni números.");
  }
  const key = normalizeWord(word);
  if (player.words.some((other) => normalizeWord(other) === key)) {
    throw new GameError("Ya mandaste esa palabra en esta ronda.", 409);
  }
  if (player.words.length >= 256) throw new GameError("Llegaste al límite de palabras.", 429);
  player.words.push(word);
}

function leave(room: Room, id: string, now: number) {
  room.players = room.players.filter((p) => p.id !== id);
  room.eligible = room.eligible.filter((playerId) => playerId !== id);
  room.results = room.results.filter((result) => result.playerId !== id);
  if (room.phase === "lobby") return room;
  if (!room.eligible.length || room.winner === id) return lobby(room.code, room.players, now, room.totalRounds);
  if (room.eligible.length === 1) {
    room.winner = room.eligible[0];
    if (room.phase === "round") {
      room.phase = "finished";
      room.deadline = null;
    }
  } else if (room.phase === "results" && room.round >= room.totalRounds) {
    const top = leaders(room);
    if (top.length === 1) room.winner = top[0];
  }
  return room;
}

export async function game(input: unknown, options: Options = {}): Promise<Reply> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new GameError("Solicitud inválida.");
  }
  const { action, code, name, token, word, round, totalRounds } = input as Record<string, unknown>;
  if (typeof action !== "string" || !ACTIONS.has(action)) throw new GameError("Acción desconocida.");
  const { store = roomStore(), clock = Date.now, draw = generatePlate } = options;
  if (action === "create") {
    const seat = register(name, []);
    for (let attempt = 0; attempt < 10; attempt++) {
      const now = clock();
      const room = lobby(codeForRoom(), [seat.member], now);
      if (await store.replace(room.code, null, JSON.stringify(room))) {
        return { view: view(room, seat.member.id, now), token: seat.token };
      }
    }
    throw new GameError("No pudimos crear la sala. Probá de nuevo.", 503);
  }
  const key = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{5}$/.test(key)) throw new GameError("Ingresá el código de 5 caracteres.");

  for (let attempt = 0; attempt < 24; attempt++) {
    const previous = await store.read(key);
    if (previous === null) throw new GameError("La sala no existe o ya venció.", 404);
    let room: Room = JSON.parse(previous);
    room.totalRounds ??= DEFAULT_ROUNDS;
    const now = clock();
    const deadline = room.deadline;
    const seat = action === "join" ? register(name, room.players) : null;
    const me = seat?.member ?? authenticate(room, token);
    advance(room, now, draw);
    switch (action) {
      case "join":
        if (room.phase !== "lobby") throw new GameError("La partida ya empezó.", 409);
        if (room.players.length >= MAX_PLAYERS) throw new GameError("La sala está llena.", 409);
        room.players.push(me);
        break;
      case "sync":
        if (deadline === room.deadline && now - room.savedAt < 300_000) {
          return { view: view(room, me.id, now) };
        }
        break;
      case "setRounds":
      case "start":
      case "rematch":
        if (room.players[0].id !== me.id) throw new GameError("Solo puede hacerlo el anfitrión.", 403);
        if (action === "rematch") {
          if (room.phase !== "finished") throw new GameError("La partida todavía no terminó.", 409);
          room = lobby(key, room.players, now, room.totalRounds);
          break;
        }
        if (room.phase !== "lobby") throw new GameError("La partida ya empezó.", 409);
        if (action === "setRounds") {
          if (typeof totalRounds !== "number" || !Number.isInteger(totalRounds) || totalRounds < 1 || totalRounds > MAX_ROUNDS) {
            throw new GameError(`Elegí entre 1 y ${MAX_ROUNDS} rondas.`);
          }
          room.totalRounds = totalRounds;
        } else {
          if (room.players.length < 2) throw new GameError("Esperá a otro jugador para empezar.", 409);
          beginRound(room, now, draw);
        }
        break;
      case "word":
        submit(room, me, word, round);
        break;
      case "leave":
        room = leave(room, me.id, now);
        break;
    }
    room.savedAt = now;
    const next = room.players.length ? JSON.stringify(room) : null;
    if (await store.replace(key, previous, next)) {
      if (action === "leave") return { ok: true };
      const result = view(room, me.id, now);
      return seat ? { view: result, token: seat.token } : { view: result };
    }
  }
  throw new GameError("La sala está ocupada. Probá de nuevo.", 409);
}
