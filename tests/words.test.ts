import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { brotliDecompressSync } from "node:zlib";
import { generatePlate, judgeWords, normalizeWord } from "../lib/words";

test("CRT: admite letras antes, entre y después, pero respeta el orden", () => {
  const answers = judgeWords(
    ["Carta", "Cortina", "Carretera", "Acróbata", "Tractor", "Casa"],
    "CRT",
  );
  assert.deepEqual(answers.map(({ valid }) => valid), [true, true, true, true, false, false]);
  assert.deepEqual(answers[3], { word: "Acróbata", valid: true });
  assert.match(answers[4].reason!, /C → R → T/);
  assert.deepEqual(judgeWords(["mar"], "MAR"), [{ word: "mar", valid: true }]);
});

test("cada repetición exige otra posición", () => {
  const answers = judgeWords(["acabado", "árbol", "abajo"], "AAB");
  assert.deepEqual(answers.map(({ valid }) => valid), [true, false, false]);
  assert.equal(judgeWords(["banana"], "AAA")[0].valid, true);
});

test("normaliza tildes y diéresis, no confunde la ñ con la n", () => {
  assert.equal(normalizeWord("  ÁéÍÓÚüNÑ  "), "aeiouunñ");
  assert.equal(normalizeWord("N\u0303andu\u0301"), "ñandu");
  assert.equal(judgeWords(["canción"], "CIO")[0].valid, true);
  assert.equal(judgeWords(["caña"], "CAA")[0].valid, true);
  assert.equal(judgeWords(["caña"], "CNA")[0].valid, false);
  assert.equal(judgeWords(["cigüeña"], "GUÑ")[0].valid, true);
  assert.equal(judgeWords(["ñandú"], "ÑND")[0].valid, true);
  assert.equal(judgeWords(["niño"], "NNO")[0].valid, false);
  assert.equal(judgeWords(["niño"], "NÑO")[0].valid, true);
  assert.equal(judgeWords(["cana"], "CÑA")[0].valid, false);
});

test("los duplicados solo se descartan dentro del lote de un jugador y una ronda", () => {
  const answers = judgeWords([" Pingüino ", "PINGUINO", "pingu\u0308ino", "pingüinos"], "PGU");
  assert.deepEqual(answers.map(({ valid }) => valid), [true, false, false, true]);
  assert.equal(answers[0].word, "Pingüino");
  assert.match(answers[1].reason!, /usaste/);
  assert.equal(judgeWords(["PINGUINO"], "PGU")[0].valid, true);
  assert.equal(judgeWords(["pingüino"], "INO")[0].valid, true);
  assert.deepEqual(judgeWords([], "CRT"), []);
});

test("admite plurales, conjugaciones, voseo y vocabulario rioplatense", () => {
  const words = [
    "árboles", "camiones", "lápices", "cantaron", "comiendo", "fuimos",
    "tenés", "querés", "podés", "vení", "jugás", "caminás", "hacés", "sos",
    "mate", "alfajor", "bondi", "pibes", "laburando", "milanesas", "ñoquis",
  ];
  for (const word of words) {
    const letters = normalizeWord(word).slice(0, 3);
    assert.equal(judgeWords([word], letters)[0].valid, true, word);
  }
});

test("rechaza nombres propios, abreviaturas, siglas, frases, símbolos e inventos", () => {
  for (const word of ["Juan", "Madrid", "María", "Pedro", "DNI", "etc", "aprox", "sra", "tel", "cortixyz"]) {
    const [answer] = judgeWords([word], normalizeWord(word).slice(0, 3));
    assert.equal(answer.valid, false, word);
    assert.match(answer.reason!, /diccionario/);
  }
  const invalid = ["", "123", "carta2", "carta!", "carta natal", "ca-rta", "ca\nrta", "car ta"];
  for (const answer of judgeWords(invalid, "CRT")) {
    assert.equal(answer.valid, false);
    assert.ok(answer.reason);
  }
});

test("genera tres letras y tres dígitos, evita repetir letras de rondas pasadas y suma los dígitos", () => {
  const previous: string[] = [];
  for (let i = 0; i < 20; i++) {
    const { letters, digits, value } = generatePlate(previous);
    assert.match(letters, /^[A-Z]{3}$/);
    assert.match(digits, /^\d{3}$/);
    assert.ok(!previous.includes(letters));
    assert.equal(value, Math.max(1, [...digits].reduce((sum, digit) => sum + Number(digit), 0)));
    previous.push(letters);
  }
});

test("conserva los ceros iniciales y 000 vale un punto", (context) => {
  context.mock.method(crypto, "randomInt", () => 0);
  const plate = generatePlate();
  assert.equal(plate.digits, "000");
  assert.equal(plate.value, 1);
});

test("todas las patentes usan solo A–Z y tienen varias soluciones cortas, incluso con letras repetidas", () => {
  const data = brotliDecompressSync(readFileSync("lib/lexicon/es.txt.br")).toString("utf8");
  const rows = data.split("\n");
  const plates = rows[0].split(" ");
  assert.ok(plates.length >= 400);
  assert.equal(new Set(plates).size, plates.length);
  for (const target of ["CAA", "AAB", "CRT"]) {
    const excluded = plates.filter((letters) => letters !== target);
    assert.equal(generatePlate(excluded).letters, target);
  }
  assert.ok(plates.includes(generatePlate(plates).letters));
  for (const letters of plates) {
    assert.match(letters, /^[A-Z]{3}$/);
    const pattern = new RegExp([...letters.toLowerCase()].join(".*"));
    const examples: string[] = [];
    for (let size = 3; size <= 5; size++) {
      for (let i = 0; i < rows[size].length && examples.length < 4; i += size) {
        const word = rows[size].slice(i, i + size);
        if (pattern.test(word)) examples.push(word);
      }
    }
    assert.equal(examples.length, 4, letters);
    assert.ok(judgeWords(examples, letters).every(({ valid }) => valid), letters);
  }
});
