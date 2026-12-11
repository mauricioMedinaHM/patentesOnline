const TTL_SECONDS = 2 * 60 * 60;

export type RoomStore = {
  read(code: string): Promise<string | null>;
  replace(code: string, previous: string | null, next: string | null): Promise<boolean>;
};

export function memoryStore(now = Date.now): RoomStore {
  const rooms = new Map<string, { value: string; expires: number }>();

  function read(code: string) {
    const room = rooms.get(code);
    if (room && room.expires <= now()) rooms.delete(code);
    return rooms.get(code)?.value ?? null;
  }

  return {
    async read(code) {
      return read(code);
    },
    async replace(code, previous, next) {
      if (read(code) !== previous) return false;
      if (next === null) {
        rooms.delete(code);
      } else {
        const time = now();
        if (previous === null) {
          for (const [key, entry] of rooms) {
            if (entry.expires <= time) rooms.delete(key);
          }
        }
        rooms.set(code, { value: next, expires: time + TTL_SECONDS * 1000 });
      }
      return true;
    },
  };
}

const REPLACE = `
if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
if ARGV[2] == '' then
  redis.call('DEL', KEYS[1])
else
  redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
end
return 1`;

function redisStore(url: string, token: string): RoomStore {
  async function command(args: (string | number)[]) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Redis no disponible");
    const data = await response.json();
    if (data.error || !("result" in data)) throw new Error("Falló la consulta a Redis");
    return data.result;
  }

  return {
    async read(code) {
      return command(["GET", `patentes:v1:${code}`]);
    },
    async replace(code, previous, next) {
      return (
        (await command([
          "EVAL", REPLACE, 1, `patentes:v1:${code}`, previous ?? "", next ?? "", TTL_SECONDS,
        ])) === 1
      );
    },
  };
}

const local = globalThis as typeof globalThis & { patentesStore?: RoomStore };

export function roomStore(): RoomStore {
  const {
    UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN,
    KV_REST_API_URL,
    KV_REST_API_TOKEN,
    VERCEL,
    VERCEL_ENV,
  } = process.env;
  if (UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN) {
    return redisStore(UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN);
  }
  if (KV_REST_API_URL && KV_REST_API_TOKEN) {
    return redisStore(KV_REST_API_URL, KV_REST_API_TOKEN);
  }
  if (
    ((VERCEL || VERCEL_ENV) && VERCEL_ENV !== "development") ||
    UPSTASH_REDIS_REST_URL || UPSTASH_REDIS_REST_TOKEN || KV_REST_API_URL || KV_REST_API_TOKEN
  ) {
    throw new Error("Falta configurar Redis");
  }
  return (local.patentesStore ??= memoryStore());
}
