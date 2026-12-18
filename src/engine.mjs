import { canvasView } from './canvas.mjs';
import { makeView, cameras, danceCameras } from './view.mjs';
import { BALANCE_X, BED_X, BED_HEIGHT, BED_DIP, danceClip, danceCentre, paradeDuration } from './motion.mjs';
import * as look from './look.mjs';
import { editAvatar } from './editor.mjs';
import { paintAvatar } from './portrait.mjs';
import { setupRankings } from './rankings.mjs';
import { choiceSeconds, quickSeconds, scoreSeries } from './scorecard.mjs';
import * as program from './program.mjs';
import * as rounds from './rounds.mjs';
import * as dance from './dance.mjs';
import emblemData from '../assets/vgf.webp';
import routine from '../assets/fristaende.bin';

const clip = danceClip(routine);
const preview = danceCentre(clip, dance.balanceTime / clip.duration);
const emblem = new Image();
emblem.src = emblemData;
const ready = Promise.all([
  emblem.decode().catch(() => {}),
  document.fonts.load('36px Lilita').catch(() => {}),
  document.fonts.load('800 32px Nunito').catch(() => {}),
]);
function create(canvas) {
  const badge = emblem.naturalWidth ? emblem : null;
  return makeView(canvas, badge) ?? canvasView(canvas, badge);
}
window.Gymnast = {
  create,
  ready,
  cameras,
  danceCameras,
  paradeDuration,
  dance: { ...dance, clip, preview },
  program,
  rounds,
  scoring: { choiceSeconds, quickSeconds, scoreSeries },
  look,
  paintAvatar,
  setupRankings,
  editAvatar,
  BALANCE_X,
  BED_X,
  BED_HEIGHT,
  BED_DIP,
};
