import { game, GameError } from "../../../lib/rooms";

export const runtime = "nodejs";
const MAX_BYTES = 2048;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Mandá la solicitud en formato JSON." }, 415);
  }
  if (Number(request.headers.get("content-length")) > MAX_BYTES) {
    return json({ error: "La solicitud es demasiado larga." }, 413);
  }
  let input: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return json({ error: "Falta la solicitud." }, 400);
    const bytes = new Uint8Array(MAX_BYTES);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > MAX_BYTES) {
        await reader.cancel();
        return json({ error: "La solicitud es demasiado larga." }, 413);
      }
      bytes.set(value, size);
      size += value.length;
    }
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return json({ error: "Solicitud inválida." }, 400);
  }
  try {
    return json(await game(input));
  } catch (error) {
    if (error instanceof GameError) return json({ error: error.message }, error.status);
    return json({ error: "No pudimos conectar con la sala. Probá de nuevo." }, 503);
  }
}
