import { bestCards, points, validAlias, validCard, validKey } from './scorecard.mjs';

const storageKey = 'gympastjarnan-topplistor-1';

function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((n) => n.toString(16).padStart(2, '0')).join('');
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

export function leaderboard(endpoint) {
  const data = load();
  const linked = endpoint && validKey(data.key) && validAlias(data.alias);
  let profile = linked ? { key: data.key, alias: data.alias } : null;
  let pending = linked && Array.isArray(data.pending) ? bestCards(data.pending) : [];
  let local = Array.isArray(data.local) ? bestCards(data.local) : [];
  let sending;
  let issue = '';
  let stored = true;

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...profile, pending, local }));
      stored = true;
    } catch {
      stored = false;
    }
  }

  async function request(method, key, level, body) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint + (method === 'GET' ? '?level=' + level : ''), {
        method, signal: controller.signal, credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', redirect: 'error',
        headers: {
          ...(key && { Authorization: 'Bearer ' + key }),
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      });
      if (response.status === 409) throw new Error('alias');
      if (response.status === 429) throw new Error('slow');
      if (!response.ok) throw new Error('network');
      const result = await response.json();
      if (['GET', 'POST'].includes(method) && (!Array.isArray(result.boards) || result.boards.length !== 5)) {
        throw new Error('network');
      }
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  // At most one upload at a time. A retry or a second browser cannot lower
  // a record. Retain the original cards until the service acknowledges them.
  function sync() {
    if (sending) return sending;
    if (!pending.length) return Promise.resolve();
    sending = (async () => {
      issue = '';
      const results = new Map();
      while (pending.length) {
        const card = pending[0];
        const { level, scores, athlete } = card;
        const result = await request('POST', profile.key, level, { level, scores, athlete, alias: profile.alias });
        if (validAlias(result.alias)) profile.alias = result.alias;
        results.set(level, result);
        pending = pending.filter((c) => c !== card);
        persist();
      }
      return results;
    })().catch((err) => {
      issue = err.message === 'alias' || err.message === 'slow' ? err.message : 'network';
    }).finally(() => { sending = null; });
    return sending;
  }

  function localBoard(level, name) {
    const cards = local.filter((c) => c.level === level).map((c) => points(c.scores));
    return [0, 1, 2, 3, 4].map((column) => cards.length ? [{
      alias: name, score: Math.max(...cards.map((c) => c[column])), mine: true, place: 1,
    }] : []);
  }

  return {
    online: !!endpoint,
    get alias() { return profile?.alias; },
    get key() { return profile?.key; },
    get stored() { return stored; },
    get issue() { return issue; },
    get pending() { return pending.length; },
    sync,
    async join(alias) {
      if (!endpoint || !validAlias(alias)) return false;
      if (sending) await sending;
      if (profile && profile.alias !== alias && issue !== 'alias') {
        await request('PATCH', profile.key, null, { alias });
      }
      profile = { key: profile?.key ?? newKey(), alias };
      persist();
      if (pending.length) await sync();
      return true;
    },
    async recover(value) {
      const key = value.trim().replace(/[- ]/g, '').toLowerCase();
      if (profile || !validKey(key)) return false;
      const { alias } = await request('GET', key, 0);
      if (!validAlias(alias)) return false;
      profile = { key, alias };
      persist();
      return true;
    },
    async remove() {
      if (sending) await sending;
      if (!profile) return;
      await request('DELETE', profile.key);
      profile = null;
      pending = [];
      issue = '';
      persist();
    },
    async record(card, share) {
      if (!validCard(card)) return;
      local = bestCards([...local, card]);
      if (share && profile) pending = bestCards([...pending, card]);
      persist();
      if (share && profile) return (await sync())?.get(card.level);
    },
    async read(level, name) {
      if (!endpoint) return localBoard(level, name);
      if (pending.length && issue !== 'alias') await sync();
      const current = profile;
      const { alias, boards } = await request('GET', profile?.key, level);
      if (profile && profile === current && validAlias(alias) && profile.alias !== alias) {
        profile.alias = alias;
        persist();
      }
      return boards;
    },
  };
}
