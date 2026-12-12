import type { Answer, Plate } from "./words";

export type { Answer, Plate };

export const DEFAULT_ROUNDS = 10;
export const MAX_ROUNDS = 99;

export type Player = { id: string; name: string; score: number };
export type Result = { playerId: string; answers: Answer[]; points: number };

export type View = {
  code: string;
  me: string;
  host: string;
  players: Player[];
  phase: "lobby" | "round" | "results" | "finished";
  round: number;
  totalRounds: number;
  plate: Plate | null;
  deadline: number | null;
  now: number;
  eligible: string[];
  words: string[];
  results: Result[];
  winner: string | null;
};
