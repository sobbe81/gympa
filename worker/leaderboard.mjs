import { DurableObject } from 'cloudflare:workers';
import { points, validAlias, validCard, validKey } from '../src/scorecard.mjs';

// The player key owns the results. Different players can use the same name.
export class Rankings extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.storage.transactionSync(() => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS profiles (
          id TEXT PRIMARY KEY, alias TEXT NOT NULL, folded TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS results (
          player TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
          attempt TEXT NOT NULL, level INTEGER NOT NULL, event INTEGER NOT NULL, score INTEGER NOT NULL,
          PRIMARY KEY (player, attempt, event)
        );
        CREATE INDEX IF NOT EXISTS by_level ON results (level, event, score DESC);
      `);
      // Old event records may come from different competitions. Copy each
      // original value, including the separately recorded total, exactly once.
      if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'records'").toArray().length) {
        this.sql.exec(`
          INSERT INTO profiles SELECT id, alias, folded FROM players;
          INSERT INTO results SELECT player, 'legacy-' || level, level, event, score FROM records;
          DROP TABLE records;
          DROP TABLE players;
        `);
      }
    });
  }

  list(level, id) {
    const alias = id ? this.sql.exec('SELECT alias FROM profiles WHERE id = ?', id).toArray()[0]?.alias : null;
    const boards = [[], [], [], [], []];
    // RANK gives ties the same medal (1, 1, 3). Include all of the current
    // player's attempts even outside the first hundred rows.
    const rows = this.sql.exec(`
      SELECT * FROM (
        SELECT event, alias, score, attempt, player = ? AS mine,
          RANK() OVER (PARTITION BY event ORDER BY score DESC) AS place,
          ROW_NUMBER() OVER (PARTITION BY event ORDER BY score DESC, folded, results.rowid DESC) AS row
        FROM results JOIN profiles ON profiles.id = player WHERE level = ?
      ) WHERE row <= 100 OR mine ORDER BY event, row
    `, id, level);
    for (const { event, alias, score, place, mine, attempt } of rows) {
      boards[event].push({ alias, score, place, mine: !!mine, ...(mine && { attempt }) });
    }
    return { alias: alias ?? null, boards };
  }

  // Older clients have no attempt ID. Treat each of their posts as a new finish.
  submit(id, { alias, level, scores, attempt = crypto.randomUUID() }) {
    return this.ctx.storage.transactionSync(() => {
      // Only a deliberate rename may change the alias. A delayed result
      // from another device must not bring an old nickname back.
      this.sql.exec('INSERT INTO profiles VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING', id, alias, alias.toLowerCase());
      // A retry after a lost response must never add a second set of rows.
      points(scores).forEach((score, event) => {
        this.sql.exec(`
          INSERT INTO results VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(player, attempt, event) DO NOTHING
        `, id, attempt, level, event, score);
      });
      return this.list(level, id);
    });
  }

  rename(id, alias) {
    this.sql.exec('UPDATE profiles SET alias = ?, folded = ? WHERE id = ?', alias, alias.toLowerCase(), id);
  }

  remove(id) {
    this.sql.exec('DELETE FROM profiles WHERE id = ?', id);
  }
}

async function playerId(secret) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = {
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    };
    const json = (body, status = 200) => Response.json(body, { status, headers });
    const error = (code, status) => json({ error: code }, status);
    if (url.pathname !== '/v1/results') return error('path', 404);
    if (origin && origin !== env.GAME_ORIGIN && origin !== url.origin) return error('origin', 403);
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '3600',
      } });
    }
    const read = request.method === 'GET';
    if (!read && !['POST', 'PATCH', 'DELETE'].includes(request.method)) return error('method', 405);
    const auth = request.headers.get('Authorization');
    const key = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
    if ((!read || auth !== null) && !validKey(key)) return error('key', 401);
    const id = key ? await playerId(key) : '';
    // workerd cannot emulate geographic placement in local development.
    const namespace = env.LOCAL_DEV === 'yes' ? env.RANKINGS : env.RANKINGS.jurisdiction('eu');
    const db = namespace.getByName('gympa-v1');
    if (read) {
      const level = url.searchParams.get('level');
      if (!/^[012]$/.test(level)) return error('level', 400);
      return json(await db.list(Number(level), id));
    }

    // Multiple gymnasts may share the same Wi-Fi. Don't store IP addresses.
    const { success } = await env.WRITES.limit({ key: request.headers.get('CF-Connecting-IP') || id });
    if (!success) return error('slow-down', 429);
    if (request.method === 'DELETE') {
      await db.remove(id);
      return json({ removed: true });
    }
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error('type', 415);
    if (Number(request.headers.get('Content-Length')) > 1024 || !request.body) return error('size', 413);
    let card;
    try {
      // Also bound streamed bodies when Content-Length isn't present.
      const bytes = new Uint8Array(1024);
      let size = 0;
      for await (const chunk of request.body) {
        if (size + chunk.length > bytes.length) return error('size', 413);
        bytes.set(chunk, size);
        size += chunk.length;
      }
      card = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
    } catch {
      return error('json', 400);
    }
    if (!validAlias(card?.alias)) return error('alias', 400);
    if (request.method === 'PATCH') {
      await db.rename(id, card.alias);
      return json({ alias: card.alias });
    }
    if (!validCard(card)) return error('card', 400);
    return json(await db.submit(id, card));
  },
};
