import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Lock, Save, AlertCircle, Eye, EyeOff, ChevronDown, ChevronUp, Settings, AtSign, Loader2, CheckCircle2, Calendar, KeyRound } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { hashPinLayered, verifyPinLayered, encryptAppCredential, decryptAppCredential } from '../lib/encryption';
import { db } from '../lib/firebase';
import { useAppContext } from '../context/AppContext';
import { useBackButton } from '../hooks/useBackButton';
import { updateUserAccount, validatePassword, verifyUserPassword } from '../lib/userManager';

interface Props { onClose: () => void; initialSection?: 'none' | 'username' | 'password'; }
type CredSection = 'none' | 'username' | 'password';

const ADMIN_USERNAME_REGEX = /^[a-zA-Z0-9_.-]{2,32}$/;
const credentialInputClass =
  'w-full pl-10 pr-12 py-2.5 border border-slate-200 dark:border-slate-700/80 rounded-xl bg-white dark:bg-slate-900/60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none text-sm transition-all';

function getErrorMessage(err: unknown, fallback: string): string { return err instanceof Error ? err.message : fallback; }
function validateAdminUsername(u: string): string {
  const trimmed = u.trim();
  if (!trimmed) throw new Error('Username tidak boleh kosong.');
  if (trimmed.length < 2 || trimmed.length > 32) throw new Error('Username harus 2–32 karakter.');
  if (!ADMIN_USERNAME_REGEX.test(trimmed)) throw new Error('Username hanya boleh huruf, angka, _ . -');
  return trimmed.toLowerCase();
}
async function verifyAdminPassword(password: string): Promise<boolean> {
  const authRef = doc(db, 'settings', 'auth');
  const authSnap = await getDoc(authRef);
  if (!authSnap.exists()) return false;
  const data = authSnap.data();
  if (data.pinEncrypted) { try { const dec = decryptAppCredential(data.pinEncrypted); if (dec && dec === password) return true; } catch {} }
  if (data.pinHash && verifyPinLayered(password, data.pinHash)) return true;
  return false;
}

export default function SettingAkunModal({ onClose, initialSection = 'none' }: Props) {
  const { datePickerStyle, setDatePickerStyle, userRole, currentUser } = useAppContext();
  const [openSection, setOpenSection] = useState<CredSection>(initialSection);

  useBackButton(() => { if (openSection !== 'none') { setOpenSection('none'); return true; } return false; }, openSection !== 'none');

  const [currentAdminUsername, setCurrentAdminUsername] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [verifyPassForUsername, setVerifyPassForUsername] = useState('');
  const [showVerifyPass, setShowVerifyPass] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [usernameSuccess, setUsernameSuccess] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showOldPin, setShowOldPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  useEffect(() => {
    if (openSection !== 'username') { setNewUsername(''); setVerifyPassForUsername(''); setUsernameError(''); setUsernameSuccess(''); }
    if (openSection !== 'password') { setOldPin(''); setNewPin(''); setConfirmPin(''); setPassError(''); setPassSuccess(''); }
  }, [openSection]);

  useEffect(() => {
    if (userRole !== 'admin') return;
    getDoc(doc(db, 'settings', 'auth')).then(snap => setCurrentAdminUsername(snap.exists() ? (snap.data().adminUsername || 'admin') : 'admin')).catch(() => setCurrentAdminUsername('admin'));
  }, [userRole]);

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault(); setUsernameError(''); setUsernameSuccess('');
    let validated: string;
    try { validated = validateAdminUsername(newUsername); } catch (err) { setUsernameError(getErrorMessage(err, 'Username tidak valid.')); return; }
    if (!verifyPassForUsername) { setUsernameError('Konfirmasi password diperlukan.'); return; }
    setSavingUsername(true);
    try {
      const passOk = await verifyAdminPassword(verifyPassForUsername.substring(0, 128));
      if (!passOk) { setUsernameError('Password salah. Username tidak diubah.'); return; }
      await setDoc(doc(db, 'settings', 'auth'), { adminUsername: validated, updatedAt: Date.now() }, { merge: true });
      setCurrentAdminUsername(validated); setUsernameSuccess(`Username berhasil diubah menjadi "${validated}".`); setNewUsername(''); setVerifyPassForUsername('');
    } catch (err) { setUsernameError(getErrorMessage(err, 'Gagal menyimpan username.')); }
    finally { setSavingUsername(false); }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault(); setPassError(''); setPassSuccess('');
    const oldTrimmed = oldPin.substring(0, 128), newTrimmed = newPin.substring(0, 128), confirmTrimmed = confirmPin.substring(0, 128);
    if (!oldTrimmed || !newTrimmed || !confirmTrimmed) { setPassError('Semua kolom harus diisi.'); return; }
    if (newTrimmed !== confirmTrimmed) { setPassError('Password baru dan konfirmasi tidak cocok.'); return; }
    try { validatePassword(newTrimmed, 'Password baru'); } catch (err) { setPassError(getErrorMessage(err, 'Password tidak valid.')); return; }
    setSavingPass(true);
    try {
      if (userRole === 'admin') {
        const passOk = await verifyAdminPassword(oldTrimmed);
        if (!passOk) { setPassError('Password lama tidak valid.'); return; }
        await setDoc(doc(db, 'settings', 'auth'), { pinHash: hashPinLayered(newTrimmed), pinEncrypted: encryptAppCredential(newTrimmed), updatedAt: Date.now() }, { merge: true });
        setPassSuccess('Password berhasil diperbarui!'); setTimeout(() => onClose(), 1500);
      } else if (currentUser) {
        const valid = await verifyUserPassword(currentUser.username, oldTrimmed);
        if (!valid) { setPassError('Password lama tidak valid.'); return; }
        await updateUserAccount(currentUser.id, { password: newTrimmed });
        setPassSuccess('Password berhasil diperbarui!'); setTimeout(() => onClose(), 1500);
      }
    } catch (err) { setPassError(getErrorMessage(err, 'Terjadi kesalahan sistem.')); }
    finally { setSavingPass(false); }
  };

  const passFields = [
    { label: 'Password Lama', val: oldPin, set: setOldPin, show: showOldPin, toggle: () => setShowOldPin(!showOldPin), placeholder: 'Masukkan password lama' },
    { label: 'Password Baru', val: newPin, set: setNewPin, show: showNewPin, toggle: () => setShowNewPin(!showNewPin), placeholder: 'Min. 4 karakter' },
    { label: 'Konfirmasi Password Baru', val: confirmPin, set: setConfirmPin, show: showConfirmPin, toggle: () => setShowConfirmPin(!showConfirmPin), placeholder: 'Ulangi password baru' },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="modal-layer fixed inset-0 bg-slate-950/60 z-[200] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.85, y: 30 }} transition={{ duration: 0.18, ease: 'easeOut' }}
        style={{ width: 'min(100%, calc(100vw - var(--dev-panel-right-offset, 0px) - 2rem))', maxWidth: '28rem' }}
        className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl shadow-slate-950/20 h-auto max-h-[calc(100dvh-2rem)] border border-slate-200 dark:border-slate-700/80 overflow-hidden flex flex-col will-change-transform">
        <div className="flex justify-between items-center p-4 sm:p-5 border-b border-slate-200 dark:border-slate-700/80 shrink-0 bg-white/80 dark:bg-slate-800/80 backdrop-blur">
          <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2"><Settings className="w-5 h-5 text-blue-500" /> Pengaturan Akun</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"><X className="w-5 h-5" /></button>
        </div>

        <div className="overflow-y-auto flex-1 custom-scrollbar p-4 sm:p-5 space-y-4">
          <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700 rounded-2xl space-y-3 shadow-sm">
            <div>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2"><Calendar className="w-4 h-4 text-slate-500" /> Gaya Pemilih Tanggal</span>
              <span className="text-xs text-slate-400 dark:text-slate-500 block mt-0.5">Pilih tampilan kalender di aplikasi</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['modern', 'klasik'] as const).map((style) => (
                <button key={style} type="button" onClick={() => setDatePickerStyle(style)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${datePickerStyle === style ? 'bg-blue-600 border-blue-600 text-white shadow-sm' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                  {style === 'modern' ? 'Kalender Modern' : 'Klasik Dropdown'}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-sm bg-white dark:bg-slate-900/20">
            <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-700">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2"><KeyRound className="w-3.5 h-3.5" /> {userRole === 'admin' ? 'Akun Administrator' : 'Akun Saya'}</p>
              {userRole === 'admin' && currentAdminUsername && <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Username saat ini: <span className="font-bold text-slate-700 dark:text-slate-300">@{currentAdminUsername}</span></p>}
            </div>

            {userRole === 'admin' && (
              <div className="border-b border-slate-200 dark:border-slate-700">
                <button type="button" onClick={() => setOpenSection(openSection === 'username' ? 'none' : 'username')} className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors text-left">
                  <div className="flex items-center gap-2.5"><AtSign className="w-4 h-4 text-blue-500" /><span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">Ganti Username Admin</span></div>
                  {openSection === 'username' ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </button>
                <AnimatePresence>
                  {openSection === 'username' && (
                    <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} onSubmit={handleSaveUsername} className="px-4 pb-4 space-y-3 overflow-hidden">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Username Baru</label>
                        <div className="relative"><AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" /><input type="text" value={newUsername} onChange={e => setNewUsername(e.target.value.toLowerCase().replace(/\s/g, '').substring(0, 32))} className={credentialInputClass} placeholder="username baru" autoCapitalize="none" maxLength={32} /></div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Konfirmasi Password Admin</label>
                        <div className="relative"><Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" /><input type={showVerifyPass ? 'text' : 'password'} value={verifyPassForUsername} onChange={e => setVerifyPassForUsername(e.target.value.substring(0, 128))} className={credentialInputClass} placeholder="Masukkan password verifikasi" maxLength={128} /><button type="button" onClick={() => setShowVerifyPass(!showVerifyPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">{showVerifyPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
                      </div>
                      {usernameError && <div className="flex items-center gap-2 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-2.5 rounded-xl text-xs font-semibold"><AlertCircle className="w-4 h-4 shrink-0" /><span>{usernameError}</span></div>}
                      {usernameSuccess && <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 p-2.5 rounded-xl text-xs font-semibold"><CheckCircle2 className="w-4 h-4 shrink-0" /><span>{usernameSuccess}</span></div>}
                      <button type="submit" disabled={savingUsername} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex justify-center items-center gap-2 transition-colors shadow-sm">{savingUsername ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}{savingUsername ? 'Menyimpan...' : 'Simpan Username'}</button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            )}

            <div>
              <button type="button" onClick={() => setOpenSection(openSection === 'password' ? 'none' : 'password')} className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors text-left">
                <div className="flex items-center gap-2.5"><Lock className="w-4 h-4 text-blue-500" /><span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">Ganti Password</span></div>
                {openSection === 'password' ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>
              <AnimatePresence>
                {openSection === 'password' && (
                  <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} onSubmit={handleSavePassword} className="px-4 pb-4 space-y-3 overflow-hidden">
                    {passFields.map(f => (
                      <div key={f.label}>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{f.label}</label>
                        <div className="relative"><Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" /><input type={f.show ? 'text' : 'password'} value={f.val} onChange={e => f.set(e.target.value.substring(0, 128))} className={credentialInputClass} placeholder={f.placeholder} maxLength={128} /><button type="button" onClick={f.toggle} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">{f.show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
                      </div>
                    ))}
                    {passError && <div className="flex items-center gap-2 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-2.5 rounded-xl text-xs font-semibold"><AlertCircle className="w-4 h-4 shrink-0" /><span>{passError}</span></div>}
                    {passSuccess && <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 p-2.5 rounded-xl text-xs font-semibold"><CheckCircle2 className="w-4 h-4 shrink-0" /><span>{passSuccess}</span></div>}
                    <button type="submit" disabled={savingPass} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex justify-center items-center gap-2 transition-colors shadow-sm">{savingPass ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}{savingPass ? 'Menyimpan...' : 'Simpan Password'}</button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-white/95 p-3 dark:border-slate-700/80 dark:bg-slate-800/95 sm:p-4">
          <button type="button" onClick={onClose} className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700">Tutup</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
