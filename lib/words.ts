import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";

export type Plate = { letters: string; digits: string; value: number };
export type Answer = { word: string; valid: boolean; reason?: string };

export function normalizeWord(word: string): string {
  return word
    .trim()
    .normalize("NFC")
    .toLowerCase()
    .replaceAll("á", "a")
    .replaceAll("é", "e")
    .replaceAll("í", "i")
    .replaceAll("ó", "o")
    .replace(/[úü]/g, "u");
}

let lexicon: { plates: string[]; byLength: string[] } | undefined;

function getLexicon() {
  if (!lexicon) {
    const data = readFileSync(join(process.cwd(), "lib/lexicon/es.txt.br"));
    const byLength = brotliDecompressSync(data).toString("utf8").split("\n");
    lexicon = { plates: byLength[0].split(" "), byLength };
  }
  return lexicon;
}

function inDictionary(word: string): boolean {
  const entries = getLexicon().byLength[word.length];
  if (!entries) return false;
  let start = 0;
  let end = entries.length / word.length;
  while (start < end) {
    const mid = Math.floor((start + end) / 2);
    const candidate = entries.slice(mid * word.length, (mid + 1) * word.length);
    if (candidate === word) return true;
    if (candidate < word) start = mid + 1;
    else end = mid;
  }
  return false;
}

export function generatePlate(excludedLetters: string[] = []): Plate {
  const { plates } = getLexicon();
  const excluded = new Set(excludedLetters.map((letters) => letters.toUpperCase()));
  const available = plates.filter((letters) => !excluded.has(letters));
  const pool = available.length ? available : plates;
  const letters = pool[crypto.randomInt(pool.length)];
  const digits = String(crypto.randomInt(1000)).padStart(3, "0");
  const sum = Number(digits[0]) + Number(digits[1]) + Number(digits[2]);
  return { letters, digits, value: Math.max(1, sum) };
}

function inOrder(word: string, letters: string): boolean {
  let position = 0;
  for (const letter of letters) {
    const index = word.indexOf(letter, position);
    if (index === -1) return false;
    position = index + 1;
  }
  return true;
}

export function judgeWords(words: string[], letters: string): Answer[] {
  const required = normalizeWord(letters);
  const seen = new Set<string>();
  return words.map((input) => {
    const word = input.trim();
    const normalized = normalizeWord(word);
    if (!/^[a-zñ]+$/.test(normalized)) {
      return { word, valid: false, reason: "Usá una sola palabra, solo con letras." };
    }
    if (required.length !== 3 || !inOrder(normalized, required)) {
      const sequence = required.toUpperCase().split("").join(" → ");
      return { word, valid: false, reason: `Falta la secuencia ${sequence}.` };
    }
    if (seen.has(normalized)) {
      return { word, valid: false, reason: "Ya la usaste en esta ronda." };
    }
    if (!inDictionary(normalized)) {
      return { word, valid: false, reason: "No está en el diccionario." };
    }
    seen.add(normalized);
    return { word, valid: true };
  });
}
