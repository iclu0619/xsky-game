import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider,
  sendPasswordResetEmail, sendEmailVerification, updateProfile, signOut, deleteUser, onAuthStateChanged,
  reauthenticateWithPopup, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { enabled, auth, loadSave, deleteSave } from './core.js';

const $ = (id) => document.getElementById(id);
const show = (id) => { for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.id !== id; };
const say = (text, bad = false) => { $('msg').textContent = text; $('msg').className = bad ? 'bad' : ''; };
const ERR = {
  'auth/email-already-in-use': '이미 가입된 이메일이에요. 로그인해 주세요.',
  'auth/invalid-email': '이메일 주소를 확인해 주세요.',
  'auth/weak-password': '비밀번호를 8자 이상으로 정해 주세요.',
  'auth/password-does-not-meet-requirements': '비밀번호를 더 길고 복잡하게 정해 주세요.',
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/user-not-found': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/user-disabled': '사용이 중지된 계정이에요.',
  'auth/too-many-requests': '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/popup-blocked': '팝업이 막혔어요. 브라우저에서 팝업을 허용해 주세요.',
  'auth/unauthorized-domain': '이 주소가 로그인 허용 목록에 없어요.',
};
const QUIET = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

function action(el, event, fn) {
  el.addEventListener(event, async (e) => {
    e.preventDefault();
    const buttons = document.querySelectorAll('button');
    buttons.forEach((b) => { b.disabled = true; });
    say('');
    try { await fn(e); } catch (x) {
      if (!QUIET.includes(x.code)) say(ERR[x.code] || `처리하지 못했어요. 잠시 뒤에 다시 해 주세요. (${x.code || '오류'})`, true);
    } finally { buttons.forEach((b) => { b.disabled = false; }); }
  });
}

// removes this account's copy of the save from the game's browser storage
const forgetLocal = (uid) => new Promise((done) => {
  const r = indexedDB.open('/userfs');
  r.onupgradeneeded = () => r.transaction.abort();   // the game has never run here
  r.onerror = () => done();
  r.onsuccess = () => {
    try {
      const t = r.result.transaction('FILE_DATA', 'readwrite');
      t.objectStore('FILE_DATA').delete(`/userfs/xsky_career_${uid}.json`);
      t.oncomplete = t.onerror = () => { r.result.close(); done(); };
    } catch { r.result.close(); done(); }
  };
});

async function profile(user) {
  $('who').textContent = user.displayName || user.email;
  $('mail').textContent = user.email || '';
  $('verify').hidden = user.emailVerified;
  $('delpw').hidden = !user.providerData.some((p) => p.providerId === 'password');
  show('profile');
  $('cloud').textContent = '저장 기록을 확인하는 중이에요.';
  try {
    const d = await loadSave(user.uid);
    $('cloud').textContent = d ? `마지막 저장: ${new Date(d.savedAt).toLocaleString('ko-KR')}` : '아직 저장된 기록이 없어요. 한 번 비행하면 자동으로 저장돼요.';
  } catch { $('cloud').textContent = '저장 기록을 불러오지 못했어요.'; }
}

if (!enabled) {
  show('off');
} else {
  onAuthStateChanged(auth, (u) => (u ? profile(u) : show('signin')));
  for (const a of document.querySelectorAll('[data-go]')) a.addEventListener('click', () => { say(''); show(a.dataset.go); });
  action($('f-in'), 'submit', () => signInWithEmailAndPassword(auth, $('in-mail').value, $('in-pw').value));
  action($('f-up'), 'submit', async () => {
    const { user } = await createUserWithEmailAndPassword(auth, $('up-mail').value, $('up-pw').value);
    await updateProfile(user, { displayName: $('up-name').value.trim() });
    await profile(user);
    await sendEmailVerification(user);
    say('가입했어요. 받은 편지함에서 이메일을 확인해 주세요.');
  });
  for (const b of document.querySelectorAll('.google')) {
    action(b, 'click', () => {
      if (b.dataset.new && !$('up-age').reportValidity()) return null;
      return signInWithPopup(auth, new GoogleAuthProvider());
    });
  }
  action($('f-reset'), 'submit', async () => {
    try { await sendPasswordResetEmail(auth, $('re-mail').value); } catch (x) { if (x.code !== 'auth/user-not-found') throw x; }
    show('signin');
    say('가입된 이메일이라면 비밀번호 재설정 메일이 도착해요.');
  });
  action($('verify'), 'click', async () => { await sendEmailVerification(auth.currentUser); say('확인 메일을 다시 보냈어요.'); });
  action($('out'), 'click', () => signOut(auth));
  action($('f-del'), 'submit', async () => {
    const user = auth.currentUser;
    if ($('delpw').hidden) await reauthenticateWithPopup(user, new GoogleAuthProvider());
    else await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, $('del-pw').value));
    await deleteSave(user.uid);
    await deleteUser(user);
    await forgetLocal(user.uid);
    say('계정과 저장 기록을 삭제했어요.');
  });
}
