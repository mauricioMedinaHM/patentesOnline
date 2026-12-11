# Diccionario del juego

`es.txt.br` se genera a partir de [RLA-ES 2.9, variante es_AR](https://github.com/sbosio/rla-es/releases/tag/v2.9), de Santiago Bosio y colaboradores. El original ofrece GPL 3+, LGPL 3+ o MPL 1.1+. Para el diccionario y los cambios que contiene esta carpeta se eligió la **Mozilla Public License 1.1**. Ver [licencia](MPL-1.1.txt), [autoría y créditos originales](README.txt) y [fuente original](https://github.com/sbosio/rla-es/tree/v2.9). Se distribuye sin garantía.

## Regeneración

Desde la raíz del proyecto, con Node 24, npm, `curl` y `unzip`:

```sh
node lib/lexicon/generate.mjs
```

El script descarga `es_AR.xpi` y la lista de abreviaturas de esa misma versión, verifica los SHA-256 y ejecuta `hunspell-reader@10.7.0` con `npx` en un directorio temporal. No se ejecuta al compilar ni al jugar. La app solo necesita el archivo `lib/lexicon/es.txt.br` en el sistema de archivos del servidor.

## Cambios respecto del original

- Se omiten las entradas con mayúsculas y las abreviaturas antes de expandir los afijos. `excluir.txt` descarta además algunas siglas y nombres que también aparecen en minúsculas. Cuando hay un significado común (por ejemplo, *sol*, *rosa* o *julio*), se acepta la palabra independientemente de sus mayúsculas: no se puede deducir el sentido de una respuesta aislada.
- `local.dic` agrega formas frecuentes, en particular del Río de la Plata. Usa las marcas de flexión de RLA-ES. Se expanden plurales, conjugaciones y demás formas reconocidas. No se aceptan flexiones inventadas en tiempo de juego.
- Tras normalizar, se conservan las palabras distintas de al menos tres letras del alfabeto español. Se igualan mayúsculas, tildes y diéresis, pero nunca `ñ` y `n`.
- Las patentes usan únicamente A–Z, nunca Ñ. Las palabras sí pueden incluir Ñ: «caña» sirve para CAA pero no para CNA. Las combinaciones salen de los lemas sin expandir. Cada lema cuenta una sola vez por combinación, aunque haya varias formas de elegir las tres posiciones. Se exigen al menos 65 lemas de hasta seis letras, de los cuales 15 deben tener hasta cinco. Para los ejemplos CRT y AAB del reglamento se exigen 25 y 4, respectivamente. La selección aleatoria excluye las combinaciones usadas hasta agotar el conjunto.

## Formato

Texto UTF-8 comprimido con Brotli. La primera línea contiene las patentes separadas por espacios. En la línea de índice `n` (desde cero) se concatenan en orden lexicográfico las palabras de `n` letras, sin separador. Esto permite búsqueda binaria por bloques de tamaño fijo sin crear un objeto por palabra. La carga es local y se hace una sola vez por proceso.
