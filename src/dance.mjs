// The menu illustration and preview both show the opening balance.
export const balanceTime = 4.7;

// Cue points are seconds in the original recording, independent of tempo.
export const sections = [
  [0, 'Balans på ett ben'],
  [6.4, 'Hjulning'],
  [12.6, 'Sidosteg'],
  [21.5, 'Vändning och hopp'],
  [30, 'Utfall'],
  [38, 'Hoppsteg'],
  [45, 'Ner på golvet'],
  [55.3, 'Grodstående'],
  [63.5, 'Sidostöd'],
  [70.2, 'Rullning'],
  [75.4, 'Armsvep'],
  [81.4, 'Upp från golvet'],
  [90.2, 'Benlyft'],
  [98, 'Danssteg'],
  [106.7, 'Hopp med skruv'],
  [111.5, 'Utfall och sträck'],
  [121.4, 'Slutpose'],
];

export function timeText(t) {
  const seconds = Math.floor(t);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

// The recording is the clock, even when muted. Reading its playhead on
// every draw keeps the choreography in sync on slower devices, too.
export function soundtrack(audio) {
  let request = 0;
  let silent = !!audio.error;
  function seek(time) {
    if (audio.readyState) audio.currentTime = time;
    else audio.onloadedmetadata = () => {
      audio.currentTime = time;
      audio.onloadedmetadata = null;
    };
  }
  function pause() {
    request++;
    audio.pause();
    audio.onloadedmetadata = null;
  }
  function play(time, speed, onBlocked) {
    const token = ++request;
    if (silent) return onBlocked?.();
    seek(time);
    audio.playbackRate = speed;
    audio.play().catch(() => {
      // Unsupported codecs or denied playback should still allow practice.
      // Ignore rejections from a play() superseded by a pause or seek.
      if (token !== request) return;
      if (onBlocked) onBlocked();
      else silent = true;
    });
  }
  function position(r, dt) {
    if (silent || audio.error) return r.time + dt * r.speed;
    if (audio.ended) return r.end;
    if (audio.seeking || !audio.readyState) return r.time;
    return Math.max(r.start, audio.currentTime);
  }
  return { seek, play, pause, position };
}
