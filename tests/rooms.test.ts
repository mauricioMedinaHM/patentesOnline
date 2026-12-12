import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../app/api/game/route";
import { game, GameError } from "../lib/rooms";
import { memoryStore } from "../lib/store";

const plate = { letters: "CRT", digits: "123", value: 6 };

function fails(status: number) {
  return (error: unknown) => error instanceof GameError && error.status === status;
}

async function setup() {
  let now = 1_800_000_000_000;
  const clock = () => now;
  const store = memoryStore(clock);
  const send = (input: unknown) => game(input, { clock, store, draw: () => plate });
  const create = await send({ action: "create", name: "Ana" });
  assert("view" in create && create.token);
  const { code } = create.view;

  async function join(name: string) {
    const reply = await send({ action: "join", code: code.toLowerCase(), name });
    assert("view" in reply && reply.token);
    return { id: reply.view.me, token: reply.token };
  }

  async function play(token: string, action = "sync", fields = {}) {
    const reply = await send({ action, token, code, ...fields });
    assert("view" in reply);
    assert(!("token" in reply));
    return reply.view;
  }

  return {
    host: create.token,
    first: create.view,
    join,
    play,
    word: (token: string, word: string, round = 1) => play(token, "word", { word, round }),
    leave: (token: string) => send({ action: "leave", code, token }),
    tick: (ms: number) => { now += ms; },
  };
}

test("la sesión se recupera con el token, no con el nombre ni el ID público", async () => {
  const { first, host, play, join, leave } = await setup();
  assert.match(first.code, /^[A-Z2-9]{5}$/);
  assert.equal(first.phase, "lobby");
  assert.equal(first.host, first.me);
  assert.deepEqual(await play(host), first);
  await assert.rejects(play(first.me), fails(401));
  await assert.rejects(play(host, "start"), fails(409));
  await assert.rejects(join("  "), fails(400));
  await assert.rejects(join(" aNa "), fails(409));
  const guest = await join("Juan");
  await assert.rejects(play(guest.token, "start"), fails(403));
  assert.deepEqual(await leave(host), { ok: true });
  await assert.rejects(play(host), fails(401));
  const lobby = await play(guest.token);
  assert.equal(lobby.host, guest.id);
  assert.equal(lobby.phase, "lobby");
  assert.equal(lobby.winner, null);
  await leave(guest.token);
  await assert.rejects(play(guest.token), fails(404));
});

test("las salas inactivas vencen", async () => {
  const { host, tick, play } = await setup();
  tick(2 * 60 * 60 * 1000);
  await assert.rejects(play(host), fails(404));
});

test("solo el anfitrión elige una cantidad entera de rondas en la sala de espera", async () => {
  const { first, host, play, join, leave } = await setup();
  assert.equal(first.totalRounds, 10);
  for (const totalRounds of [0, -1, 100, 3.1, "4", undefined, null, true]) {
    await assert.rejects(play(host, "setRounds", { totalRounds }), fails(400));
  }
  assert.equal((await play(host)).totalRounds, 10);
  await play(host, "setRounds", { totalRounds: 99 });
  const guest = await join("Juan");
  assert.equal((await play(guest.token)).totalRounds, 99);
  await assert.rejects(play(guest.token, "setRounds", { totalRounds: 1 }), fails(403));
  await leave(host);
  assert.equal((await play(guest.token)).totalRounds, 99);
  await play(guest.token, "setRounds", { totalRounds: 7 });
  await join("Sol");
  const start = await play(guest.token, "start");
  assert.equal(start.totalRounds, 7);
  await assert.rejects(play(guest.token, "setRounds", { totalRounds: 2 }), fails(409));
});

test("una partida corta termina después de la última ronda elegida y conserva la cantidad en la revancha", async () => {
  const { host, join, play, word, tick } = await setup();
  const guest = await join("Luz");
  await play(host, "setRounds", { totalRounds: 2 });
  await play(host, "start");
  await word(guest.token, "carta");
  tick(60_000);
  assert.equal((await play(host)).winner, null);
  await assert.rejects(play(host, "setRounds", { totalRounds: 1 }), fails(409));
  tick(15_000);
  const last = await play(guest.token);
  assert.equal(last.round, 2);
  assert.equal(last.totalRounds, 2);
  tick(75_000);
  const finished = await play(host);
  assert.equal(finished.phase, "finished");
  assert.equal(finished.winner, guest.id);
  assert.equal((await play(host, "rematch")).totalRounds, 2);
  await play(host, "setRounds", { totalRounds: 12 });
  assert.equal((await play(guest.token)).totalRounds, 12);
});

test("con una ronda, el desempate empieza en la segunda y solo incluye a los líderes", async () => {
  const { host, first, join, play, word, tick } = await setup();
  const guest = await join("Luz");
  const other = await join("Paz");
  await play(host, "setRounds", { totalRounds: 1 });
  await play(host, "start");
  await word(host, "carta");
  await word(guest.token, "carta");
  tick(75_000);
  const extra = await play(other.token);
  assert.equal(extra.round, 2);
  assert.deepEqual(extra.eligible, [first.me, guest.id]);
  await assert.rejects(word(other.token, "carta", 2), fails(403));
  await word(host, "carta", 2);
  tick(75_000);
  assert.equal((await play(host)).winner, first.me);
});

test("una partida de más de diez rondas no termina antes de tiempo", async () => {
  const { host, join, play, word, tick } = await setup();
  const guest = await join("Luz");
  await play(host, "setRounds", { totalRounds: 11 });
  await play(host, "start");
  await word(guest.token, "carta");
  tick(10 * 75_000);
  const last = await play(host);
  assert.equal(last.round, 11);
  assert.equal(last.phase, "round");
  assert.equal(last.eligible.length, 2);
  tick(75_000);
  assert.equal((await play(host)).winner, guest.id);
});

test("ingresos simultáneos respetan el límite de ocho y hay un solo inicio", async () => {
  const { join, host, play } = await setup();
  const joins = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => join(`J${i}`)));
  assert.equal(joins.filter((result) => result.status === "fulfilled").length, 7);
  for (const result of joins) {
    if (result.status === "rejected") assert(fails(409)(result.reason));
  }
  const starts = await Promise.allSettled([play(host, "start"), play(host, "start")]);
  assert.equal(starts.filter((result) => result.status === "fulfilled").length, 1);
  const round = await play(host);
  assert.equal(round.players.length, 8);
  assert.deepEqual(round.eligible, round.players.map((p) => p.id));
  assert.equal(round.round, 1);
  assert.equal(round.deadline, round.now + 60_000);
  await assert.rejects(join("Pedro"), fails(409));
});

test("los envíos simultáneos son privados y se puntúan una sola vez al cumplirse los 60 s", async () => {
  const { first, play, join, host, word, tick } = await setup();
  const guest = await join("Pedro");
  await play(host, "start");
  await Promise.all([
    word(host, "carta"),
    word(host, "tractor"),
    word(guest.token, "Carta"),
    assert.rejects(word(host, "CÁRTA"), fails(409)),
  ]);
  await assert.rejects(word(host, "dos palabras"), fails(400));
  await assert.rejects(word(host, "cortina", 2), fails(409));
  tick(59_999);
  const hidden = await play(guest.token);
  assert.deepEqual(hidden.words, ["Carta"]);
  assert.deepEqual(hidden.results, []);
  assert.deepEqual(hidden.players.map((p) => p.score), [0, 0]);
  for (const secret of ["tractor", "tokenHash", host, guest.token]) {
    assert(!JSON.stringify(hidden).includes(secret));
  }
  tick(1);
  await assert.rejects(word(host, "cortina"), fails(409));
  const [a, b] = await Promise.all([play(host), play(guest.token)]);
  assert.equal(a.phase, "results");
  assert.equal(a.deadline, a.now + 15_000);
  assert.deepEqual(a.results, b.results);
  assert.equal(a.results[0].playerId, first.me);
  assert.deepEqual(a.results[0].answers.map((answer) => answer.valid), [true, false]);
  assert.deepEqual(a.results.map((result) => result.points), [6, 6]);
  assert.deepEqual(a.players.map((p) => p.score), [6, 6]);
  tick(14_999);
  assert.equal((await play(host)).phase, "results");
  tick(1);
  const next = await play(host);
  assert.equal(next.phase, "round");
  assert.equal(next.round, 2);
  assert.deepEqual(next.words, []);
  assert.deepEqual(next.results, []);
  await assert.rejects(word(host, "carta", 1), fails(409));
  await word(host, "carta", 2);
});

test("el reloj recupera rondas sin sondeos, muestra el último resultado y permite revancha", async () => {
  const { first, play, join, host, word, tick } = await setup();
  const guest = await join("Pedro");
  await play(host, "start");
  tick(9 * 75_000 + 20_000);
  const tenth = await word(host, "carta", 10);
  assert.equal(tenth.deadline, tenth.now + 40_000);
  tick(40_000);
  const last = await play(host);
  assert.equal(last.phase, "results");
  assert.equal(last.results[0].points, 6);
  assert.equal(last.winner, first.me);
  await assert.rejects(play(host, "rematch"), fails(409));
  tick(15_000);
  const final = await play(guest.token);
  assert.equal(final.phase, "finished");
  assert.equal(final.deadline, null);
  assert.equal(final.winner, first.me);
  assert.deepEqual(final.results, last.results);
  await assert.rejects(play(guest.token, "rematch"), fails(403));
  const lobby = await play(host, "rematch");
  assert.deepEqual(lobby, {
    ...first,
    now: final.now,
    players: final.players.map((p) => ({ ...p, score: 0 })),
  });
  assert.equal((await play(guest.token)).phase, "lobby");
});

test("solo quienes comparten el primer puesto juegan desempates hasta que haya ganador", async () => {
  const { first, play, join, host, word, tick } = await setup();
  const second = await join("Sol");
  const third = await join("Paz");
  await play(host, "start");
  await Promise.all([word(host, "carta"), word(second.token, "carta")]);
  tick(10 * 75_000);
  const extra = await play(third.token);
  assert.equal(extra.round, 11);
  assert.deepEqual(extra.eligible, [first.me, second.id]);
  await assert.rejects(word(third.token, "carta", 11), fails(403));
  tick(75_000);
  const next = await word(second.token, "carta", 12);
  assert.deepEqual(next.eligible, extra.eligible);
  tick(75_000);
  const final = await play(host);
  assert.equal(final.phase, "finished");
  assert.equal(final.winner, second.id);
  assert.deepEqual(final.players.map((p) => p.score), [6, 12, 0]);
  assert.deepEqual(final.results.map((result) => result.playerId), extra.eligible);
});

test("la salida durante una partida reasigna el anfitrión y no deja al último jugando solo", async () => {
  const { play, join, host, leave } = await setup();
  const second = await join("Sol");
  const third = await join("Paz");
  await play(host, "start");
  await leave(host);
  assert.equal((await play(second.token)).host, second.id);
  await leave(third.token);
  const final = await play(second.token);
  assert.equal(final.winner, second.id);
  assert.equal(final.phase, "finished");
});

test("la API rechaza JSON inválido y solicitudes demasiado largas sin cachear la respuesta", async () => {
  for (const [body, status] of [["{", 400], ["A".repeat(2049), 413]] as const) {
    const response = await POST(new Request("http://localhost/api/game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }));
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control")!, /no-store/);
    assert.deepEqual(Object.keys(await response.json()), ["error"]);
  }
});
