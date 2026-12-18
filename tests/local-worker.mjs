import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../wrangler.json', import.meta.url)));
export const origin = config.vars.GAME_ORIGIN;
export function localWorker(options = {}) {
  const { name, ...limits } = config.ratelimits[0];
  return new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1',
    compatibilityDate: config.compatibility_date,
    modules: [config.main, 'src/scorecard.mjs'].map((path) => ({ type: 'ESModule', path })),
    durableObjects: { RANKINGS: { className: 'Rankings', useSQLite: true } },
    bindings: { ...config.vars, LOCAL_DEV: 'yes' },
    ratelimits: { [name]: limits },
    ...options,
  }));
}
