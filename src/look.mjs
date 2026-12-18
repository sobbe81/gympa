// Store just the player's choices. The portrait and the 3D model are
// always regenerated locally, never stored as photos or sent over the LAN.
export const skinTones = [
  ['Ljus', 0xffd5b9, 0xf8837b],
  ['Persika', 0xffbd92, 0xf87769],
  ['Gyllene', 0xe59a60, 0xe95847],
  ['Ljusbrun', 0xc3794c, 0xd35440],
  ['Brun', 0x965132, 0xab3e2e],
  ['Mörkbrun', 0x603322, 0x953731],
];
export const hairColors = [
  ['Svart', 0x20161a, 0x413035, 0x150d13],
  ['Mörkbrun', 0x552015, 0x84331d, 0x38120f],
  ['Ljusbrun', 0x904524, 0xc7733b, 0x58240f],
  ['Röd', 0xb53812, 0xe86a1d, 0x78250d],
  ['Blond', 0xe5982b, 0xffcf65, 0x753208],
  ['Ljusblond', 0xfbd87e, 0xffedad, 0x955419],
  ['Rosa', 0xe94287, 0xff94be, 0x85204a],
  ['Lila', 0x7137b4, 0xb07bea, 0x402064],
];
export const eyeColors = [
  ['Mörkbruna', 0x542a1c],
  ['Bruna', 0x9f4e13],
  ['Gröna', 0x208157],
  ['Blå', 0x1870bd],
  ['Grå', 0x647b93],
];
export const hairStyles = ['Hästsvans', 'Puff', 'Kort', 'Knut', 'Lockar', 'Två tofsar'];
export const defaultLook = {
  name: '',
  style: 0,
  skin: 1,
  hair: 1,
  cut: 0,
  eyes: 1,
  freckles: false,
  glasses: false,
};
export function cleanName(name) {
  return typeof name === 'string'
    ? Array.from(
        name
          .normalize('NFC')
          .replace(/[\p{Cc}\p{Cf}]/gu, '')
          .trim()
          .replace(/\s+/gu, ' ')
      )
        .slice(0, 16)
        .join('')
    : '';
}
export function readAvatar(data) {
  const name = cleanName(data?.name);
  if (!name) return null;
  const valid = (key, n) =>
    Number.isInteger(data[key]) && data[key] >= 0 && data[key] < n ? data[key] : defaultLook[key];
  return {
    name,
    style: valid('style', 2),
    skin: valid('skin', skinTones.length),
    hair: valid('hair', hairColors.length),
    cut: valid('cut', hairStyles.length),
    eyes: valid('eyes', eyeColors.length),
    glasses: data.glasses === true,
    freckles: data.freckles === true,
  };
}
export function customColors(avatar) {
  const [, skin, cheek] = skinTones[avatar.skin];
  const [, hair, lights, shadow] = hairColors[avatar.hair];
  const [, eyes] = eyeColors[avatar.eyes];
  return { skin, cheek, hair, lights, shadow, eyes };
}
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const appearanceKey = (a) =>
  [a.style, a.skin, a.hair, a.cut, a.eyes, +a.glasses, +a.freckles].join('-');
