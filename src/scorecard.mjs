// The first four columns follow the order of the competition. Only a
// complete card can produce a fifth score. Practice never creates a card.
export const overall = 4;
export const choiceSeconds = 2;
export const quickSeconds = 0.5;

// Only successful hard competition runs supply choice times. Each choice
// carries equal weight, whether the event has two choices or nine.
export function scoreSeries(ratings, choiceTimes = []) {
  if (!ratings.length || choiceTimes.some((seconds) => seconds >= choiceSeconds)) {
    return { timing: 0, speed: 0, total: 0 };
  }
  const maxTiming = choiceTimes.length ? 240 : 300;
  const sum = ratings.reduce((value, r) => value + r.score, 0);
  const timing = Math.round(maxTiming * sum / (100 * ratings.length));
  const speedSum = choiceTimes.reduce((value, seconds) => {
    const fraction = (choiceSeconds - seconds) / (choiceSeconds - quickSeconds);
    return value + 60 * Math.min(1, fraction);
  }, 0);
  const speed = choiceTimes.length ? Math.round(speedSum / choiceTimes.length) : 0;
  return { timing, speed, total: timing + speed };
}

export const validLevel = (n) => Number.isInteger(n) && n >= 0 && n < 3;
export const validKey = (key) => typeof key === 'string' && /^[a-f0-9]{32}$/.test(key);
export function validCard(card) {
  return card?.athlete === 'custom' && validLevel(card.level) &&
    Array.isArray(card.scores) && card.scores.length === overall &&
    card.scores.every((n) => Number.isInteger(n) && n >= 0 && n <= 300);
}
export function points(scores) {
  return [...scores, scores.reduce((sum, n) => sum + n, 0)];
}

// Keep public aliases short. Local avatar names can still contain spaces,
// emojis and punctuation, but must never be published without a choice.
export function validAlias(value) {
  return typeof value === 'string' && value === value.normalize('NFC') &&
    value.length <= 16 && /^\p{L}+(?:[0-9]{1,2})?$/u.test(value) &&
    !/^(mira|ayla|leo)$/i.test(value);
}

// Keep at most five *real* scorecards per level during a network failure.
// Each surviving card owns a personal best. Never send a synthetic total.
export function bestCards(cards) {
  const winners = new Map();
  for (const card of cards) {
    if (!validCard(card)) continue;
    points(card.scores).forEach((score, column) => {
      const key = card.level * 5 + column;
      if (!winners.has(key) || winners.get(key).score < score) winners.set(key, { card, score });
    });
  }
  return [...new Set([...winners.values()].map(({ card }) => card))];
}
