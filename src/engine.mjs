import { canvasView } from './canvas.mjs';
import { makeView, cameras } from './view.mjs';
import { BALANCE_X, BED_X, BED_HEIGHT, BED_DIP } from './motion.mjs';
import * as look from './look.mjs';
import { editAvatar } from './editor.mjs';
import { paintAvatar } from './portrait.mjs';
import * as program from './program.mjs';
import * as rounds from './rounds.mjs';
import emblemData from '../assets/vgf.webp';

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
  program,
  rounds,
  look,
  paintAvatar,
  editAvatar,
  BALANCE_X,
  BED_X,
  BED_HEIGHT,
  BED_DIP,
};
