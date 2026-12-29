// Runs before the game: finds the signed-in player and their cloud save (read by scripts/career.gd).
import { enabled, currentUser, loadSave, writeSave } from './core.js';

const state = { enabled, uid: '', name: '', cloud: '', status: '' };
let pending = null, timer = 0, sending = Promise.resolve(), canUpload = false, late = false;

function flush() {
  clearTimeout(timer);
  if (!pending) return;
  const text = pending;
  pending = null;
  sending = sending.then(() => writeSave(state.uid, text, JSON.parse(text).saved_at)).then(
    () => { state.status = 'saved'; },
    () => { state.status = 'error'; pending = pending || text; });
}

state.save = (text) => {
  if (!state.uid || !canUpload) return;
  pending = text;
  clearTimeout(timer);
  timer = setTimeout(flush, 1000);
};
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
addEventListener('online', flush);
window.xskyAccount = state;

async function start() {
  if (!enabled) return;
  const user = await currentUser();
  if (!user) return;
  state.uid = user.uid;
  state.name = user.displayName || (user.email || '').split('@')[0];
  try {
    const d = await loadSave(user.uid);
    if (late) return;            // the game already started without it: do not upload over it
    state.cloud = d ? d.save : '';
    canUpload = true;            // never overwrite a cloud save that could not be read
    state.status = 'saved';
  } catch {
    state.status = 'error';
  }
}
// the game starts after this, or after 8 seconds without an answer
window.xskyAccountReady = Promise.race([start().catch(() => {}), new Promise((r) => setTimeout(() => { late = true; r(); }, 8000))]);
