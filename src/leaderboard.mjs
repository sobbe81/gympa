import { points, validAlias, validCard, validKey } from './scorecard.mjs';

const storageKey = 'gympastjarnan-topplistor-1';

function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((n) => n.toString(16).padStart(2, '0')).join('');
}

export function newCard(level, scores) {
  return { level, scores: [...scores], athlete: 'custom', attempt: newKey() };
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
  let pending = linked && Array.isArray(data.pending) ? data.pending.filter(validCard) : [];
  const local = Array.isArray(data.local) ? data.local.filter(validCard) : [];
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

  // Give queued cards from older versions a stable ID before the first retry.
  if (pending.some((card) => !card.attempt)) {
    for (const card of pending) card.attempt ??= newKey();
    persist();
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

  // Keep each finish until it is acknowledged, including identical scores.
  function sync() {
    if (sending) return sending;
    if (!pending.length) return Promise.resolve();
    sending = (async () => {
      issue = '';
      const results = new Map();
      while (pending.length) {
        const { level, scores, athlete, attempt } = pending[0];
        const result = await request('POST', profile.key, level, { level, scores, athlete, attempt, alias: profile.alias });
        if (validAlias(result.alias)) profile.alias = result.alias;
        results.set(level, result);
        pending.shift();
        persist();
      }
      return results;
    })().catch((err) => {
      issue = err.message === 'slow' ? 'slow' : 'network';
    }).finally(() => { sending = null; });
    return sending;
  }

  function localBoard(level, name) {
    const cards = local.filter((c) => c.level === level).reverse()
      .map((c) => ({ attempt: c.attempt, values: points(c.scores) }));
    return [0, 1, 2, 3, 4].map((column) => {
      const rows = cards.map(({ attempt, values }) => ({ alias: name, score: values[column], mine: true, attempt }));
      rows.sort((a, b) => b.score - a.score);
      rows.forEach((row, i) => {
        row.place = row.score === rows[i - 1]?.score ? rows[i - 1].place : i + 1;
      });
      return rows;
    });
  }

  return {
    online: !!endpoint,
    get alias() { return profile?.alias; },
    get stored() { return stored; },
    get issue() { return issue; },
    get pending() { return pending.length; },
    sync,
    async join(alias) {
      if (!endpoint || !validAlias(alias)) return false;
      if (sending) await sending;
      if (profile && profile.alias !== alias) {
        await request('PATCH', profile.key, null, { alias });
      }
      profile = { key: profile?.key ?? newKey(), alias };
      persist();
      if (pending.length) await sync();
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
      if (!card.attempt) card = newCard(card.level, card.scores);
      local.push(card);
      if (share && profile) pending.push(card);
      persist();
      if (share && profile) return (await sync())?.get(card.level);
    },
    async read(level, name) {
      if (!endpoint) return localBoard(level, name);
      if (pending.length) await sync();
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
