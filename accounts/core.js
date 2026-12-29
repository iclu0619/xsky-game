import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore/lite';

const config = window.XSKY_FIREBASE;
export const enabled = Boolean(config && config.apiKey);
export let auth = null;
let db = null;
if (enabled) {
  const app = initializeApp(config);
  auth = getAuth(app);
  auth.languageCode = 'ko';
  db = getFirestore(app);
  if (config.emulator && location.hostname === 'localhost') {
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, 'localhost', 8085);
  }
}

export const currentUser = () => new Promise((done) => {
  const stop = onAuthStateChanged(auth, (u) => { stop(); done(u); });
});
const ref = (uid) => doc(db, 'users', uid);
export async function loadSave(uid) {
  const d = await getDoc(ref(uid));
  return d.exists() ? d.data() : null;
}
export const writeSave = (uid, save, savedAt) => setDoc(ref(uid), { save, savedAt, updated: serverTimestamp() });
export const deleteSave = (uid) => deleteDoc(ref(uid));
