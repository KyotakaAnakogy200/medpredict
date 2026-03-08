import { Mail, Shield, Workflow } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { djangoApi } from '../services/djangoApi';
import { useAppData } from '../data/appData';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';

function prettyRole(role: string) {
  if (role === 'admin') return 'Administrateur';
  if (role === 'medecin') return 'Medecin';
  if (role === 'patient') return 'Patient';
  return 'Secretaire';
}

export default function Profile() {
  const email = useSessionStore((s) => s.email);
  const firstName = useSessionStore((s) => s.firstName);
  const lastName = useSessionStore((s) => s.lastName);
  const avatarUrl = useSessionStore((s) => s.avatarUrl);
  const role = useSessionStore((s) => s.role);
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const { patients, appointments } = useAppData();
  const { pushToast } = useToast();
  const normalizedEmail = email.trim().toLowerCase();
  const myAppointments = useMemo(
    () =>
      appointments.filter(
        (apt) =>
          apt.requestedBy?.toLowerCase() === normalizedEmail ||
          apt.patientEmail?.toLowerCase() === normalizedEmail,
      ),
    [appointments, normalizedEmail],
  );

  const [formEmail, setFormEmail] = useState(email);
  const [formFirstName, setFormFirstName] = useState(firstName);
  const [formLastName, setFormLastName] = useState(lastName);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>(avatarUrl || '');
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const initials = useMemo(() => {
    const source = `${formFirstName} ${formLastName}`.trim() || formEmail.split('@')[0] || 'U';
    return source
      .split(/[ ._-]/)
      .filter(Boolean)
      .map((p) => p[0]?.toUpperCase())
      .join('')
      .slice(0, 2) || 'U';
  }, [formEmail, formFirstName, formLastName]);

  useEffect(() => {
    if (!avatarFile) return;
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  useEffect(() => {
    if (!avatarFile && !removeAvatar) {
      setAvatarPreview(avatarUrl || '');
    }
  }, [avatarUrl, avatarFile, removeAvatar]);

  const saveProfile = async () => {
    try {
      setSaving(true);
      if (backendMode === 'api') {
        if (!token) throw new Error('Session invalide. Reconnectez-vous.');
        const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000';
        const payload = new FormData();
        payload.append('email', formEmail.trim().toLowerCase());
        payload.append('first_name', formFirstName.trim());
        payload.append('last_name', formLastName.trim());
        if (newPassword || confirmPassword || currentPassword) {
          payload.append('current_password', currentPassword);
          payload.append('new_password', newPassword);
          payload.append('new_password_confirm', confirmPassword);
        }
        if (avatarFile) payload.append('avatar', avatarFile);
        if (removeAvatar) payload.append('clear_avatar', 'true');
        const updated = await djangoApi.updateProfile({ baseUrl, token }, payload);
        updateProfile({
          email: updated.email || formEmail,
          firstName: updated.first_name || formFirstName,
          lastName: updated.last_name || formLastName,
          avatarUrl: updated.avatar_url || '',
        });
      } else {
        if (newPassword || confirmPassword) {
          if (!newPassword || newPassword !== confirmPassword) {
            throw new Error('Le nouveau mot de passe est invalide.');
          }
        }
        updateProfile({ email: formEmail, firstName: formFirstName, lastName: formLastName, avatarUrl: removeAvatar ? '' : avatarPreview });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setAvatarFile(null);
      setRemoveAvatar(false);
      pushToast('Profil mis a jour avec succes.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Echec mise a jour profil', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-extrabold text-slate-900">Profil utilisateur</h1>
        <p className="text-sm text-slate-500 mt-1">Edition du compte connecte.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-2xl bg-primary/10 text-primary text-lg font-extrabold grid place-items-center overflow-hidden border border-slate-200">
            {avatarPreview && !removeAvatar ? (
              <img src={avatarPreview} alt="Avatar profil" className="size-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div>
            <p className="text-base font-extrabold text-slate-900">{formEmail || email}</p>
            <p className="text-xs font-semibold text-slate-500">{prettyRole(role)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
          <div>
            <label className="text-[11px] font-bold text-slate-500">Prenom</label>
            <input className="input mt-1" value={formFirstName} onChange={(e) => setFormFirstName(e.target.value)} placeholder="Prenom" aria-label="Prenom" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500">Nom</label>
            <input className="input mt-1" value={formLastName} onChange={(e) => setFormLastName(e.target.value)} placeholder="Nom" aria-label="Nom" />
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-slate-500">Email</label>
            <input className="input mt-1" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} placeholder="email@cabinet.com" aria-label="Email" />
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-slate-500">Photo de profil</label>
            <div className="mt-1 flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  setAvatarFile(e.target.files?.[0] || null);
                  setRemoveAvatar(false);
                }}
                className="text-xs font-semibold text-slate-600"
                aria-label="Photo de profil"
              />
              <button
                type="button"
                onClick={() => {
                  setAvatarFile(null);
                  setAvatarPreview('');
                  setRemoveAvatar(true);
                }}
                className="h-9 px-3 rounded-lg border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50"
              >
                Supprimer la photo
              </button>
            </div>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500">Mot de passe actuel</label>
            <input className="input mt-1" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Actuel" aria-label="Mot de passe actuel" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500">Nouveau mot de passe</label>
            <input className="input mt-1" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Nouveau" aria-label="Nouveau mot de passe" />
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-slate-500">Confirmer nouveau mot de passe</label>
            <input className="input mt-1" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirmation" aria-label="Confirmer le mot de passe" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void saveProfile()}
          disabled={saving}
          className="mt-5 h-11 px-5 rounded-xl bg-primary text-white text-sm font-bold disabled:opacity-60"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-6">
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            <div className="flex items-center gap-2 text-slate-600">
              <Shield size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">Role</span>
            </div>
            <p className="mt-2 text-sm font-extrabold text-slate-900">{prettyRole(role)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            <div className="flex items-center gap-2 text-slate-600">
              <Mail size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">Email</span>
            </div>
            <p className="mt-2 text-sm font-extrabold text-slate-900 break-all">{email}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            <div className="flex items-center gap-2 text-slate-600">
              <Workflow size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">{role === 'patient' ? 'Mes demandes' : 'Scope'}</span>
            </div>
            <p className="mt-2 text-sm font-extrabold text-slate-900">
              {role === 'patient' ? `${myAppointments.length} rendez-vous` : `${patients.length} patients / ${appointments.length} rdv`}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
