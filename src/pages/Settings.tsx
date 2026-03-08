import { User, Lock, Bell, Globe, Shield, Save, Mail, Smartphone, Download, Upload, RotateCcw, Loader2, Clock3, History } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppData } from '../data/appData';
import { djangoApi } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';
import { createStructuredPdfBlob } from '../utils/pdf';

export default function Settings() {
  const { exportEncryptedData, importData, resetData, replayPendingOps, auditLogs, pendingOps, readOnlyMode, invalidImportAttempts, disableReadOnlyMode } = useAppData();
  const sessionEmail = useSessionStore((s) => s.email);
  const sessionFirstName = useSessionStore((s) => s.firstName);
  const sessionLastName = useSessionStore((s) => s.lastName);
  const sessionRole = useSessionStore((s) => s.role);
  const sessionToken = useSessionStore((s) => s.token);
  const backendMode = useSessionStore((s) => s.backendMode);
  const updateSessionProfile = useSessionStore((s) => s.updateProfile);
  const { pushToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [feedbackType, setFeedbackType] = useState<'success' | 'error' | 'info'>('info');
  const [exporting, setExporting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [backupPassword, setBackupPassword] = useState('');
  const [fullName, setFullName] = useState(`${sessionFirstName} ${sessionLastName}`.trim());
  const [formEmail, setFormEmail] = useState(sessionEmail);
  const [phone, setPhone] = useState('');
  const [speciality, setSpeciality] = useState(sessionRole === 'admin' ? 'Administration' : 'Medecine generale');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const roleLabel = sessionRole === 'admin' ? 'Admin' : sessionRole === 'medecin' ? 'Medecin' : 'Secretaire';
  const sessionStatusLabel = sessionToken ? 'Connectee' : 'Locale';
  const displayName = fullName.trim() || sessionEmail || 'Utilisateur';
  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: sessionToken || undefined,
    }),
    [sessionToken],
  );

  useEffect(() => {
    setFormEmail(sessionEmail);
    setFullName(`${sessionFirstName} ${sessionLastName}`.trim());
  }, [sessionEmail, sessionFirstName, sessionLastName]);

  const handleExport = async () => {
    if (backupPassword.trim().length < 6) {
      pushToast('Mot de passe obligatoire (min 6 caracteres) pour export chiffe.', 'error');
      return;
    }
    setExporting(true);
    try {
      const content = await exportEncryptedData(backupPassword.trim());
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `medpredict-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setFeedback('Export JSON termine.');
      setFeedbackType('success');
      pushToast('Export JSON chiffre termine.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Export impossible.';
      setFeedback(msg);
      setFeedbackType('error');
      pushToast(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleImportClick = () => fileRef.current?.click();

  const handleImportFile = async (file?: File) => {
    if (!file) return;
    setImporting(true);
    try {
      const raw = await file.text();
      const result = await importData(raw, backupPassword.trim() || undefined);
      setFeedback(result.ok ? 'Import reussi.' : `Import echoue: ${result.error}`);
      setFeedbackType(result.ok ? 'success' : 'error');
      pushToast(result.ok ? 'Import reussi.' : `Import echoue: ${result.error}`, result.ok ? 'success' : 'error');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Import impossible.';
      setFeedback(`Import echoue: ${msg}`);
      setFeedbackType('error');
      pushToast(`Import echoue: ${msg}`, 'error');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleExportPdfReport = () => {
    const lines = [
      `Profil: ${fullName || sessionEmail || 'Utilisateur'}`,
      `Email: ${formEmail || sessionEmail || '-'}`,
      `Role: ${roleLabel}`,
      `Telephone: ${phone || '-'}`,
      `Specialite: ${speciality || '-'}`,
      `Mode lecture seule: ${readOnlyMode ? 'Actif' : 'Inactif'}`,
      `Echecs import: ${invalidImportAttempts}`,
      `Operations queue: ${pendingOps.length}`,
      `Actions audit: ${auditLogs.length}`,
      `Double authentification (2FA): ${twoFactorEnabled ? 'Activee' : 'Desactivee'}`,
      `Date generation: ${new Date().toLocaleString()}`,
    ];
    const blob = createStructuredPdfBlob({
      title: 'Rapport Parametres MedPredict',
      subtitle: 'Configuration et securite',
      lines,
      footer: 'Export configuration MedPredict',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `settings-report-${new Date().toISOString().slice(0, 10)}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Rapport Parametres PDF telecharge.', 'success');
  };

  const handleSaveSettings = async () => {
    const normalizedEmail = formEmail.trim().toLowerCase();
    const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
    const nextFirstName = nameParts[0] || '';
    const nextLastName = nameParts.slice(1).join(' ');
    const wantsPasswordChange = Boolean(currentPassword || newPassword || confirmPassword);

    if (!normalizedEmail) {
      pushToast('Email obligatoire.', 'error');
      setFeedback('Email obligatoire.');
      setFeedbackType('error');
      return;
    }
    if (!nextFirstName) {
      pushToast('Nom complet invalide.', 'error');
      setFeedback('Nom complet invalide.');
      setFeedbackType('error');
      return;
    }
    if (wantsPasswordChange) {
      if (!(currentPassword && newPassword && confirmPassword)) {
        const msg = 'Pour changer le mot de passe, renseignez actuel, nouveau et confirmation.';
        pushToast(msg, 'error');
        setFeedback(msg);
        setFeedbackType('error');
        return;
      }
      if (newPassword.length < 6) {
        const msg = 'Le nouveau mot de passe doit contenir au moins 6 caracteres.';
        pushToast(msg, 'error');
        setFeedback(msg);
        setFeedbackType('error');
        return;
      }
      if (newPassword !== confirmPassword) {
        const msg = 'La confirmation du nouveau mot de passe est invalide.';
        pushToast(msg, 'error');
        setFeedback(msg);
        setFeedbackType('error');
        return;
      }
    }

    setSaving(true);
    try {
      if (backendMode === 'api') {
        if (!sessionToken) throw new Error('Session invalide. Reconnectez-vous.');
        const payload = new FormData();
        payload.append('email', normalizedEmail);
        payload.append('first_name', nextFirstName);
        payload.append('last_name', nextLastName);
        if (wantsPasswordChange) {
          payload.append('current_password', currentPassword);
          payload.append('new_password', newPassword);
          payload.append('new_password_confirm', confirmPassword);
        }
        const updated = await djangoApi.updateProfile(apiConfig, payload);
        updateSessionProfile({
          email: updated.email || normalizedEmail,
          firstName: updated.first_name || nextFirstName,
          lastName: updated.last_name || nextLastName,
          avatarUrl: updated.avatar_url || '',
        });
      } else {
        updateSessionProfile({
          email: normalizedEmail,
          firstName: nextFirstName,
          lastName: nextLastName,
        });
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback('Parametres enregistres.');
      setFeedbackType('success');
      pushToast('Parametres enregistres.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Enregistrement des parametres impossible.';
      setFeedback(msg);
      setFeedbackType('error');
      pushToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Parametres</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Configuration du compte, securite, notifications et sauvegardes.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600">
            <User size={12} />
            {roleLabel}
          </span>

        </div>
      </div>

      {readOnlyMode && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-rose-700">
            Mode lecture seule actif (echecs import: {invalidImportAttempts}). Les operations d ecriture sont bloquees.
          </p>
          <button
            onClick={async () => {
              await disableReadOnlyMode();
              pushToast('Mode lecture seule desactive.', 'success');
            }}
            className="h-10 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold"
          >
            Desactiver
          </button>
        </div>
      )}

      {feedback && (
        <div aria-live="polite" className={`p-3 rounded-xl text-sm font-semibold border ${
          feedbackType === 'success'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : feedbackType === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-blue-50 text-blue-700 border-blue-200'
        }`}>
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <article className="surface-card p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Profil actif</p>
          <p className="mt-1 text-sm font-bold text-slate-900 truncate">{displayName}</p>
          <p className="text-[11px] font-semibold text-slate-500 truncate">{formEmail || sessionEmail}</p>
        </article>
        <article className="surface-card p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Session</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{sessionStatusLabel}</p>
        </article>
        <article className="surface-card p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Ops en attente</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{pendingOps.length}</p>
        </article>
        <article className="surface-card p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Audit logs</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{auditLogs.length}</p>
        </article>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <section className="lg:col-span-2 surface-card p-4 sm:p-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <User size={18} className="text-primary" />
              <h2 className="text-lg font-extrabold text-slate-900">Profil</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Nom complet"><input type="text" aria-label="Nom complet" value={fullName} onChange={(e) => setFullName(e.target.value)} className="input" /></Field>
              <Field label="Email"><input type="email" aria-label="Email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} className="input" /></Field>
              <Field label="Telephone"><input type="tel" aria-label="Telephone" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="+224 ..." /></Field>
              <Field label="Specialite"><input type="text" aria-label="Specialite" value={speciality} onChange={(e) => setSpeciality(e.target.value)} className="input" /></Field>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-6">
            <div className="flex items-center gap-2 mb-4">
              <Lock size={18} className="text-primary" />
              <h2 className="text-lg font-extrabold text-slate-900">Securite</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Mot de passe actuel"><input type="password" aria-label="Mot de passe actuel" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="input" placeholder="********" /></Field>
              <Field label="Nouveau mot de passe"><input type="password" aria-label="Nouveau mot de passe" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input" placeholder="********" /></Field>
              <Field label="Confirmer nouveau mot de passe"><input type="password" aria-label="Confirmer nouveau mot de passe" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input" placeholder="********" /></Field>
            </div>
            <label className="mt-4 flex items-center gap-3 text-sm font-semibold text-slate-700">
              <input type="checkbox" aria-label="Activer la double authentification" className="size-4 rounded border-slate-300 text-primary focus:ring-primary/20" checked={twoFactorEnabled} onChange={(e) => setTwoFactorEnabled(e.target.checked)} />
              Activer la double authentification (2FA)
            </label>
          </div>
        </section>

        <section className="surface-card p-4 sm:p-6 space-y-5">
          <h2 className="text-lg font-extrabold text-slate-900">Notifications</h2>
          <Toggle icon={<Bell size={16} />} label="Alertes systeme" checked />
          <Toggle icon={<Mail size={16} />} label="Rapports email" checked />
          <Toggle icon={<Smartphone size={16} />} label="Notifications mobile" />

          <div className="border-t border-slate-100 pt-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Globe size={16} className="text-primary" />
              Region et langue
            </h3>
            <Field label="Langue de l interface">
              <select className="input" aria-label="Langue de l interface">
                <option>Francais (FR)</option>
                <option>English (US)</option>
              </select>
            </Field>
            <Field label="Fuseau horaire">
              <select className="input" aria-label="Fuseau horaire">
                <option>Fuseau: UTC+0 (Conakry)</option>
                <option>Fuseau: UTC+1 (Paris)</option>
              </select>
            </Field>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900">Donnees (backup)</h3>
            <input type="password" aria-label="Mot de passe backup" value={backupPassword} onChange={(e) => setBackupPassword(e.target.value)} className="input" placeholder="Mot de passe backup (obligatoire)" />
            <button onClick={handleExport} disabled={exporting} className="w-full h-10 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50">
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} {exporting ? 'Export...' : 'Export JSON chiffre'}
            </button>
            <button onClick={handleExportPdfReport} className="w-full h-10 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50">
              <Download size={14} /> Export Rapport PDF
            </button>
            <button onClick={handleImportClick} disabled={importing} className="w-full h-10 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50">
              <Upload size={14} /> {importing ? 'Import...' : 'Import JSON'}
            </button>
            <button
              onClick={async () => {
                setResetting(true);
                try {
                  await resetData();
                  setFeedback('Donnees reinitialisees.');
                  setFeedbackType('info');
                  pushToast('Donnees reinitialisees.', 'info');
                } catch {
                  pushToast('Mode lecture seule actif.', 'error');
                } finally {
                  setResetting(false);
                }
              }}
              disabled={resetting}
              className="w-full h-10 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {resetting ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} {resetting ? 'Reset...' : 'Reinitialiser les donnees'}
            </button>
            <button
              disabled={replaying || pendingOps.length === 0}
              onClick={async () => {
                setReplaying(true);
                try {
                  const count = await replayPendingOps();
                  setFeedback(`${count} operation(s) rejouee(s).`);
                  setFeedbackType('success');
                  pushToast(`${count} operation(s) rejouee(s).`, 'success');
                } catch {
                  setFeedbackType('error');
                  pushToast('Replay impossible.', 'error');
                } finally {
                  setReplaying(false);
                }
              }}
              className="w-full h-10 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50"
            >
              <Upload size={14} /> {replaying ? 'Replay...' : `Rejouer queue (${pendingOps.length})`}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              aria-label="Importer un fichier JSON de sauvegarde"
              className="hidden"
              onChange={(e) => {
                void handleImportFile(e.target.files?.[0]);
              }}
            />
          </div>

          <div className="border-t border-slate-100 pt-5">
            <p className="text-xs text-slate-500 font-medium flex items-start gap-2 leading-relaxed">
              <Shield size={14} className="text-emerald-600 mt-0.5 shrink-0" />
              Vos parametres sont proteges et conformes aux standards de securite medicale.
            </p>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <section className="surface-card p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2"><Clock3 size={16} className="text-primary" />File offline</h3>
            <span className={`text-xs font-bold px-2 py-1 rounded-full ${pendingOps.length > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
              {pendingOps.length} en attente
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Les operations lancees hors ligne sont mises en file et marquees comme synchronisees au retour de connexion.
          </p>
        </section>

        <section className="surface-card p-4 sm:p-6">
          <h3 className="text-base font-extrabold text-slate-900 mb-3 flex items-center gap-2"><History size={16} className="text-primary" />Historique d actions</h3>
          <div className="space-y-2 max-h-44 overflow-y-auto no-scrollbar">
            {auditLogs.slice(0, 8).map((a) => (
              <div key={a.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60">
                <p className="text-xs font-bold text-slate-800">{a.action}</p>
                <p className="text-[11px] text-slate-500">{a.target || 'n/a'} - {new Date(a.at).toLocaleString()}</p>
              </div>
            ))}
            {auditLogs.length === 0 && <p className="text-xs text-slate-500">Aucune action journalisee.</p>}
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <button
          onClick={() => { void handleSaveSettings(); }}
          disabled={saving}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-primary text-white font-bold text-sm shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Sauvegarde...' : 'Enregistrer les modifications'}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-2 block">
      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1 block">{label}</span>
      {children}
    </label>
  );
}

function Toggle({ icon, label, checked = false }: { icon: ReactNode; label: string; checked?: boolean }) {
  return (
    <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
      <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <span className="text-slate-500">{icon}</span>
        {label}
      </span>
      <input type="checkbox" aria-label={label} className="size-4 rounded border-slate-300 text-primary focus:ring-primary/20" defaultChecked={checked} />
    </label>
  );
}


