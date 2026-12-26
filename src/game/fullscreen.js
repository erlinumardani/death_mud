// Full screen for the whole game: race, overlays and menus. Older Safari only knows the webkit names.
const root = document.documentElement;
const enter = root.requestFullscreen ?? root.webkitRequestFullscreen;
const exit = document.exitFullscreen ?? document.webkitExitFullscreen;

export const canFill = Boolean(enter && exit && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled));
export const isFull = () => Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);

// iPhones do not offer it to web pages; a game opened from the home screen fills the screen there
export const needsHomeScreen = !canFill && /iPhone|iPod/.test(navigator.userAgent) && /Safari\//.test(navigator.userAgent) && !navigator.standalone;

let asked = false; // the player used the game's own button, not Esc or a system gesture

// Works only straight from a click or key press. Returns false when the browser refuses.
export async function toggleFull() {
  if (!canFill) return false;
  asked = true;
  try {
    await (isFull() ? exit.call(document) : enter.call(root, { navigationUI: 'hide' }));
    return true;
  } catch {
    asked = false;
    return false;
  }
}

// run(full, asked) after every change, whoever caused it
export function onFull(run) {
  let was = isFull();
  const check = () => {
    const now = isFull();
    if (now === was) return;
    was = now;
    run(now, asked);
    asked = false;
  };
  document.addEventListener('fullscreenchange', check);
  document.addEventListener('webkitfullscreenchange', check);
}
