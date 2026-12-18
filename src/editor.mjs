import { paintAvatar } from './portrait.mjs';
import { skinTones, hairColors, hairStyles, eyeColors, defaultLook, cleanName, hex } from './look.mjs';

const glyph = (id) => '<svg aria-hidden="true" class="icon"><use href="#' + id + '"/></svg>';
const option = (key, n, body, label = '') =>
  '<button type="button" class="option-' +
  key +
  '" data-attr="' +
  key +
  '" data-value="' +
  n +
  '"' +
  (label ? ' aria-label="' + label + '" title="' + label + '"' : '') +
  '>' +
  body +
  '</button>';
function colors(title, key, list) {
  return (
    '<div class="color-row"><h3>' +
    title +
    '</h3><div class="paintbox" role="group" aria-label="' +
    title +
    '">' +
    list
      .map(([label, color], i) => option(key, i, '<span style="--swatch:' + hex(color) + '"></span>', label))
      .join('') +
    '</div></div>'
  );
}
const dice =
  '<svg aria-hidden="true" class="icon" viewBox="0 0 32 32"><g transform="rotate(12 16 16)">' +
  '<rect x="3" y="3" width="26" height="26" rx="6" fill="none" stroke="currentColor" stroke-width="2.6"/>' +
  '<g fill="currentColor"><circle cx="10" cy="10" r="2.25"/><circle cx="22" cy="10" r="2.25"/><circle cx="16" cy="16" r="2.25"/><circle cx="10" cy="22" r="2.25"/><circle cx="22" cy="22" r="2.25"/></g></g></svg>';

// Only fixed labels go into this markup. User names go to input.value or textContent.
export function editAvatar(panel, previous, persist, done, ding) {
  const draft = { ...(previous ?? defaultLook) };
  panel.innerHTML =
    '<div class="look-preview">' +
    '<div class="photo-frame">' +
    '<canvas id="look-picture" width="600" height="600" aria-label="Din gymnast"></canvas>' +
    '<button type="button" id="spin-left" aria-label="Vrid åt vänster">' +
    glyph('right') +
    '</button>' +
    '<button type="button" id="spin-right" aria-label="Vrid åt höger">' +
    glyph('right') +
    '</button>' +
    '<button type="button" id="zoom"><span>Hela kroppen</span>' +
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round">' +
    '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6M10 7v6"/></svg></button>' +
    '</div>' +
    '<div class="identity">' +
    '<label for="nickname">Namn</label>' +
    '<input id="nickname" maxlength="16" placeholder="Ditt smeknamn" aria-describedby="local-name" enterkeyhint="done" autocapitalize="words" autocomplete="off" spellcheck="false">' +
    '<div class="look-styles" role="group" aria-label="Grundstil">' +
    option('style', 0, 'Tjej') +
    option('style', 1, 'Kille') +
    '</div>' +
    '<small id="local-name" role="status">' +
    (persist ? 'Sparas bara här.' : 'Sparas tills du stänger spelet.') +
    '</small>' +
    '</div>' +
    '</div>' +
    '<div class="look-choices">' +
    '<div class="choice-title"><h3>Frisyr</h3><button type="button" id="shuffle">' +
    dice +
    'Slumpa</button></div>' +
    '<div class="cuts" role="group" aria-label="Frisyr">' +
    hairStyles.map((name, i) => option('cut', i, '<span style="--cut:' + i + '"></span>' + name)).join('') +
    '</div>' +
    colors('Hårfärg', 'hair', hairColors) +
    colors('Hudton', 'skin', skinTones) +
    colors('Ögonfärg', 'eyes', eyeColors) +
    '<div class="finishing">' +
    ['Glasögon', 'Fräknar']
      .map((name, i) => option(i ? 'freckles' : 'glasses', 1, '<span>' + glyph('check') + '</span>' + name))
      .join('') +
    '</div>' +
    '</div>' +
    '<button type="button" class="action purple" id="save-avatar">' +
    glyph('check') +
    'Spara gymnast</button>';
  const get = (q) => panel.querySelector(q);
  const input = get('#nickname'),
    canvas = get('#look-picture');
  input.value = draft.name;
  let angle = 0,
    full = false;
  const draw = () => paintAvatar(canvas, draft, full ? 'body' : 'studio', angle);
  const refresh = () => {
    for (const button of panel.querySelectorAll('[data-attr]')) {
      const { attr, value } = button.dataset;
      button.setAttribute('aria-pressed', Number(draft[attr]) === Number(value));
    }
    draw();
  };
  function randomize() {
    const n = (list) => Math.floor(Math.random() * list.length);
    Object.assign(draft, {
      skin: n(skinTones),
      hair: n(hairColors),
      eyes: n(eyeColors),
      cut: n(hairStyles),
      glasses: Math.random() < 0.3,
      freckles: Math.random() < 0.48,
    });
  }
  get('#shuffle').onclick = () => {
    randomize();
    angle = 0;
    refresh();
    ding();
  };
  for (const button of panel.querySelectorAll('[data-attr]')) {
    button.onclick = () => {
      const { attr, value } = button.dataset;
      if (attr === 'style' && Number(value) !== draft.style) {
        // Starting styles suggest a haircut. Every haircut is always available.
        if (draft.cut === 0 || draft.cut === 2) draft.cut = Number(value) === 1 ? 2 : 0;
      }
      draft[attr] = typeof draft[attr] === 'boolean' ? !draft[attr] : Number(value);
      refresh();
      ding();
    };
  }
  get('#zoom').onclick = (e) => {
    full = !full;
    e.currentTarget.classList.toggle('zoom-in', full);
    e.currentTarget.querySelector('span').textContent = full ? 'Ansiktet' : 'Hela kroppen';
    draw();
  };
  get('#spin-left').onclick = () => {
    angle -= Math.PI / 4;
    draw();
  };
  get('#spin-right').onclick = () => {
    angle += Math.PI / 4;
    draw();
  };
  let drag;
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, angle };
  };
  canvas.onpointermove = (e) => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    angle = drag.angle - ((e.clientX - drag.x) * Math.PI * 1.35) / canvas.clientWidth;
    draw();
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  const saveButton = get('#save-avatar');
  const help = get('#local-name');
  const message = help.textContent;
  input.oninput = () => {
    input.removeAttribute('aria-invalid');
    help.textContent = message;
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      input.blur();
    }
  };
  saveButton.onclick = () => {
    draft.name = cleanName(input.value);
    if (!draft.name) {
      input.setAttribute('aria-invalid', 'true');
      help.textContent = 'Skriv ett namn först.';
      input.focus();
      return;
    }
    done(draft);
  };
  refresh();
}
