import { bounceGroup, teamFloor } from './program.mjs';

// Each lane is independent. A round sets both the time to read each choice
// and the speed/width of the green zone, without changing the player's
// preferred difficulty for free play or a planned series.
const deadlines = [4, 3.6, 3.2, 2.8, 2.5, 2.2, 1.9, 1.6];
function lane(plans) {
  return plans.map((plan, index) => ({
    plan,
    seconds: deadlines[index],
    level: index < 3 ? 0 : index < 6 ? 1 : 2,
  }));
}
const flick = { kind: 'flick' };
const wheel = { kind: 'wheel' };
const roundoff = { kind: 'roundoff' };
const spring = { kind: 'spring' };
const flip = (shape, twist, back = true) => ({ kind: 'flip', shape, twist, back });
const vault = (shape, twist = 0) => [{ kind: 'vault', shape, twist }];
const jump = (shape, twist = 0, back = false) => ({ kind: 'rebound', shape, twist, back });

export const courses = [
  lane([
    [flick],
    [roundoff, flick],
    [wheel, flick, flick],
    teamFloor,
    [spring, spring, flip('pike', 1, false)],
    [roundoff, flick, flick, flip('pike', 1)],
    [spring, roundoff, flick, flip('layout', 2)],
    [roundoff, flick, flick, flick, flip('layout', 4)],
  ]),
  lane([
    vault('jump'),
    vault('tuck'),
    vault('pike'),
    vault('layout', 1),
    vault('layout', 2),
    vault('layout', 3),
    vault('doubleTuck', 1),
    vault('doublePike', 2),
  ]),
  [], // Handstands use continuous balance controls.
  lane([
    [jump('star')],
    [jump('star'), jump('pikeJump')],
    [jump('tuckJump'), jump('straddle'), jump('star', 1)],
    [jump('star'), jump('tuck'), jump('tuck', 0, true)],
    [jump('straddle', 1), jump('pike'), jump('pike', 0, true)],
    [jump('tuck', 1), jump('layout', 1, true), jump('layout', 2)],
    [jump('pike', 1, true), jump('layout', 2), jump('doubleTuck')],
    [jump('layout', 2), jump('doubleTuck', 1, true), jump('doublePike', 2)],
  ]),
];

// The first unplayed round follows a continuous run of valid scores.
// Ignore malformed entries and scores beyond a gap in an old save.
export function readRoundScores(data) {
  return courses.map((rounds, branch) => {
    const scores = [];
    const source = data?.[branch];
    if (Array.isArray(source)) {
      for (const n of source.slice(0, rounds.length)) {
        if (!Number.isInteger(n) || n < 1 || n > 300) break;
        scores.push(n);
      }
    }
    return scores;
  });
}

// Floor choices describe the next skill. Once the gymnast takes off the
// direction, body shape and twist all belong to the skill already in flight.
export function roundTarget(plan, count, type, options) {
  const target = plan[type === 'free-floor' ? count : count - 1];
  return options.find((option) => {
    if (type === 'free-floor') return option.move.kind === (target?.kind ?? 'land');
    if (type === 'direction') return option.group === bounceGroup(target);
    if (type === 'shape') return option.shape === target.shape;
    if (type === 'twist') return option.twist === target.twist;
    return false;
  });
}
