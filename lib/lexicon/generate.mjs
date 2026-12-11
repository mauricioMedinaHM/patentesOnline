import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import { normalizeWord } from "../words.ts";

const folder = import.meta.dirname;
const temp = mkdtempSync(join(tmpdir(), "patentes-"));

function download(url, filename, checksum) {
  execFileSync("curl", ["-fsSL", url, "-o", filename], { cwd: temp });
  const data = readFileSync(join(temp, filename));
  if (createHash("sha256").update(data).digest("hex") !== checksum) {
    throw new Error(`Cambió el archivo de origen: ${filename}`);
  }
  return data;
}

function playablePlates(roots) {
  const counts = new Map();
  for (const word of roots) {
    if (word.length > 6) continue;
    const matches = new Set();
    for (let i = 0; i < word.length - 2; i++) {
      for (let j = i + 1; j < word.length - 1; j++) {
        for (let k = j + 1; k < word.length; k++) {
          matches.add(word[i] + word[j] + word[k]);
        }
      }
    }
    for (const match of matches) {
      const count = counts.get(match) ?? { short: 0, total: 0 };
      count.total++;
      if (word.length <= 5) count.short++;
      counts.set(match, count);
    }
  }
  const plates = [];
  for (const [letters, { short, total }] of counts) {
    if (!/^[a-z]{3}$/.test(letters)) continue;
    const common = short >= 15 && total >= 65;
    const example = ["crt", "aab"].includes(letters) && short >= 4 && total >= 25;
    if (common || example) plates.push(letters.toUpperCase());
  }
  return plates.sort();
}

try {
  download(
    "https://github.com/sbosio/rla-es/releases/download/v2.9/es_AR.xpi",
    "es_AR.xpi",
    "06a173f7ebe05e2fc1425268bbff39ed2453600f8b2e1677c680d707aff04716",
  );
  execFileSync("unzip", ["-q", "es_AR.xpi"], { cwd: temp });
  const abbreviations = download(
    "https://raw.githubusercontent.com/sbosio/rla-es/v2.9/ortografia/palabras/noRAE/Abreviaturas.txt",
    "abbreviations.txt",
    "ab55cd9256b1458f8c9098666b1772112fcd135ec862648dca59a4730c1119c3",
  );
  const omit = new Set(abbreviations.toString().split("\n"));
  const excluded = new Set(readFileSync(join(folder, "excluir.txt"), "utf8").trim().split(/\s+/));
  const allowed = (word) => /^[a-zñ]{3,}$/.test(word) && !excluded.has(word);
  const dictionary = join(temp, "dictionaries/es-AR.dic");
  const original = readFileSync(dictionary, "utf8").split("\n").slice(1);
  const additions = readFileSync(join(folder, "local.dic"), "utf8").trim().split("\n");
  const roots = new Set();
  const entries = [...original, ...additions].filter((entry) => {
    const [base] = entry.split("/");
    const normalized = normalizeWord(base);
    if (!base || omit.has(entry) || base !== base.toLowerCase() || excluded.has(normalized)) return false;
    if (allowed(normalized)) roots.add(normalized);
    return true;
  });
  writeFileSync(dictionary, `${entries.length}\n${entries.join("\n")}\n`);
  execFileSync("npx", ["--yes", "hunspell-reader@10.7.0", "words", dictionary, "-o", "words.txt"], {
    cwd: temp,
  });
  const words = new Set();
  for (const form of readFileSync(join(temp, "words.txt"), "utf8").split("\n")) {
    const word = normalizeWord(form);
    if (allowed(word)) words.add(word);
  }
  const plates = playablePlates(roots);
  const byLength = [[plates.join(" ")]];
  for (const word of [...words].sort()) {
    (byLength[word.length] ??= []).push(word);
  }
  const text = byLength.map((row) => row.join("")).join("\n");
  const compressed = brotliCompressSync(text, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 8 },
  });
  writeFileSync(join(folder, "es.txt.br"), compressed);
  for (const filename of ["README.txt", "MPL-1.1.txt"]) {
    const notice = readFileSync(join(temp, "dictionaries", filename), "utf8");
    writeFileSync(join(folder, filename), notice.trimEnd() + "\n");
  }
  console.log(`${words.size} palabras; ${plates.length} patentes; ${compressed.length} bytes.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
