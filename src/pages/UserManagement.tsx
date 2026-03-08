import { Search, UserPlus, ShieldCheck, Edit2, Lock, Ban, ChevronDown, Mail, X, Trash2, Users, FilterX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../data/appData';
import { useToast } from '../ui/toast';
import { djangoApi, type AdminUserRecord } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';

type StaffStatus = 'Actif' | 'Inactif' | 'Hors ligne';

type StaffUser = {
  id: number | string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string;
  role: 'Medecin' | 'Administrateur' | 'Secretaire' | 'Infirmier';
  dept: string;
  lastSeen: string;
  status: StaffStatus;
  initials: string;
  tone: 'blue' | 'violet' | 'orange' | 'teal';
};

const baseUsers: StaffUser[] = [
  { id: 'mock-1', name: 'Dr. Fatoumata Sylla', firstName: 'Fatoumata', lastName: 'Sylla', email: 'fatoumata.sylla@medpredict.com', role: 'Medecin', dept: 'Cardiologie', lastSeen: 'Il y a 2 min', status: 'Actif', initials: 'FS', tone: 'blue' },
  { id: 'mock-2', name: 'Mamadou Diallo', firstName: 'Mamadou', lastName: 'Diallo', email: 'mamadou.diallo@medpredict.com', role: 'Administrateur', dept: 'IT & Securite', lastSeen: 'Il y a 1h', status: 'Actif', initials: 'MD', tone: 'violet' },
  { id: 'mock-3', name: 'Bureau Accueil Conakry', firstName: 'Bureau', lastName: 'Conakry', email: 'accueil@medpredict.com', role: 'Secretaire', dept: 'Accueil', lastSeen: 'Hier', status: 'Hors ligne', initials: 'AC', tone: 'orange' },
  { id: 'mock-4', name: 'Dr. Mamadou Bah', firstName: 'Mamadou', lastName: 'Bah', email: 'mamadou.bah@medpredict.com', role: 'Medecin', dept: 'Neurologie', lastSeen: 'Il y a 3 jours', status: 'Inactif', initials: 'MB', tone: 'blue' },
  { id: 'mock-5', name: 'Aissatou Camara', firstName: 'Aissatou', lastName: 'Camara', email: 'aissatou.camara@medpredict.com', role: 'Infirmier', dept: 'Urgences', lastSeen: 'Il y a 10 min', status: 'Actif', initials: 'AC', tone: 'teal' },
];

const roleTone: Record<StaffUser['role'], string> = {
  Medecin: 'bg-blue-50 text-blue-700',
  Administrateur: 'bg-violet-50 text-violet-700',
  Secretaire: 'bg-orange-50 text-orange-700',
  Infirmier: 'bg-teal-50 text-teal-700',
};

const initialsTone: Record<StaffUser['tone'], string> = {
  blue: 'bg-blue-100 text-blue-700',
  violet: 'bg-violet-100 text-violet-700',
  orange: 'bg-orange-100 text-orange-700',
  teal: 'bg-teal-100 text-teal-700',
};

function toApiRole(role: StaffUser['role']): 'admin' | 'medecin' | 'secretaire' {
  if (role === 'Administrateur') return 'admin';
  if (role === 'Secretaire') return 'secretaire';
  return 'medecin';
}

function toUiRole(role: 'Medecin' | 'Administrateur' | 'Secretaire' | 'Infirmier') {
  return role === 'Infirmier' ? 'Medecin' : role;
}

function mapApiRole(role: AdminUserRecord['role']): StaffUser['role'] {
  if (role === 'admin') return 'Administrateur';
  if (role === 'secretaire') return 'Secretaire';
  return 'Medecin';
}

function mapApiUser(user: AdminUserRecord): StaffUser {
  const first = (user.first_name || '').trim();
  const last = (user.last_name || '').trim();
  const fullName = `${first} ${last}`.trim() || user.email;
  const role = mapApiRole(user.role);
  const initials = `${(first || user.email).charAt(0)}${(last || user.email).charAt(0)}`.toUpperCase();
  const tone: StaffUser['tone'] = role === 'Administrateur' ? 'violet' : role === 'Secretaire' ? 'orange' : 'blue';
  const dept = role === 'Administrateur' ? 'Administration' : role === 'Secretaire' ? 'Accueil' : 'Medecine generale';
  return {
    id: user.id,
    name: `${role === 'Medecin' ? 'Dr. ' : ''}${fullName}`.trim(),
    firstName: first || fullName.split(' ')[0] || '',
    lastName: last || fullName.split(' ').slice(1).join(' '),
    email: user.email,
    avatarUrl: user.avatar_url || undefined,
    role,
    dept,
    lastSeen: user.last_login ? 'Connecte recemment' : 'Jamais connecte',
    status: user.is_active ? 'Actif' : 'Inactif',
    initials,
    tone,
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

export default function UserManagement() {
  const { patients, readOnlyMode, pendingOps } = useAppData();
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const currentEmail = useSessionStore((s) => s.email);
  const { pushToast } = useToast();
  const [users, setUsers] = useState<StaffUser[]>(backendMode === 'api' ? [] : baseUsers);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'Tous' | StaffUser['role']>('Tous');
  const [statusFilter, setStatusFilter] = useState<'Tous' | StaffStatus>('Tous');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'Medecin' | 'Administrateur' | 'Secretaire'>('Secretaire');
  const [newPassword, setNewPassword] = useState('');
  const [newAvatarFile, setNewAvatarFile] = useState<File | null>(null);
  const [newAvatarPreview, setNewAvatarPreview] = useState('');
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<'Medecin' | 'Administrateur' | 'Secretaire'>('Secretaire');
  const [editStatus, setEditStatus] = useState<'Actif' | 'Inactif'>('Actif');
  const [editPassword, setEditPassword] = useState('');
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState('');
  const [clearEditAvatar, setClearEditAvatar] = useState(false);
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000';

  const loadApiUsers = async () => {
    if (backendMode !== 'api' || !token) return;
    setLoadingUsers(true);
    try {
      const apiUsers = await djangoApi.listAdminUsers({ baseUrl, token });
      setUsers(apiUsers.map(mapApiUser));
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    if (backendMode !== 'api') {
      setUsers(baseUsers);
      setLoadingUsers(false);
      return () => {
        mounted = false;
      };
    }
    if (!token) {
      setLoadingUsers(false);
      return () => undefined;
    }

    const load = async () => {
      setLoadingUsers(true);
      try {
        const apiUsers = await djangoApi.listAdminUsers({ baseUrl, token });
        if (!mounted) return;
        setUsers(apiUsers.map(mapApiUser));
      } catch (error) {
        if (!mounted) return;
        pushToast(error instanceof Error ? error.message : 'Chargement utilisateurs impossible', 'error');
      } finally {
        if (mounted) setLoadingUsers(false);
      }
    };

    void load();
    return () => {
      mounted = false;
    };
  }, [backendMode, baseUrl, token, pushToast]);

  useEffect(() => {
    if (!newAvatarFile) {
      setNewAvatarPreview('');
      return;
    }
    const preview = URL.createObjectURL(newAvatarFile);
    setNewAvatarPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [newAvatarFile]);

  useEffect(() => {
    if (!editAvatarFile) {
      setEditAvatarPreview('');
      return;
    }
    const preview = URL.createObjectURL(editAvatarFile);
    setEditAvatarPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [editAvatarFile]);

  const openCreateModal = () => {
    setNewFirstName('');
    setNewLastName('');
    setNewEmail('');
    setNewRole('Secretaire');
    setNewPassword('');
    setNewAvatarFile(null);
    setShowCreateModal(true);
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setNewFirstName('');
    setNewLastName('');
    setNewEmail('');
    setNewRole('Secretaire');
    setNewPassword('');
    setNewAvatarFile(null);
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEditingUser(null);
    setEditPassword('');
    setEditAvatarFile(null);
    setEditAvatarPreview('');
    setClearEditAvatar(false);
  };

  const openEditModal = (user: StaffUser) => {
    setEditingUser(user);
    setEditFirstName(user.firstName || '');
    setEditLastName(user.lastName || '');
    setEditEmail(user.email);
    setEditRole(toUiRole(user.role));
    setEditStatus(user.status === 'Actif' ? 'Actif' : 'Inactif');
    setEditPassword('');
    setEditAvatarFile(null);
    setClearEditAvatar(false);
    setShowEditModal(true);
  };

  const applyLocalUserPatch = (userId: number | string, patch: Partial<StaffUser>) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId) return u;
        const next = { ...u, ...patch };
        const role = next.role;
        const fullName = `${next.firstName || ''} ${next.lastName || ''}`.trim() || next.email;
        return {
          ...next,
          name: `${role === 'Medecin' ? 'Dr. ' : ''}${fullName}`.trim(),
          dept: role === 'Administrateur' ? 'Administration' : role === 'Secretaire' ? 'Accueil' : role === 'Infirmier' ? 'Urgences' : 'Medecine generale',
          tone: role === 'Administrateur' ? 'violet' : role === 'Secretaire' ? 'orange' : role === 'Infirmier' ? 'teal' : 'blue',
          initials: `${(next.firstName || next.email).charAt(0)}${(next.lastName || next.email).charAt(0)}`.toUpperCase(),
        };
      }),
    );
  };

  const handleToggleStatus = async (user: StaffUser) => {
    const nextStatus: 'Actif' | 'Inactif' = user.status === 'Actif' ? 'Inactif' : 'Actif';
    try {
      if (backendMode === 'api') {
        if (!token) throw new Error('Session admin invalide.');
        await djangoApi.adminUpdateUser({ baseUrl, token }, Number(user.id), {
          is_active: nextStatus === 'Actif',
        });
        await loadApiUsers();
      } else {
        applyLocalUserPatch(user.id, { status: nextStatus });
      }
      pushToast(`Utilisateur ${nextStatus === 'Actif' ? 'active' : 'desactive'}.`, 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Mise a jour utilisateur impossible', 'error');
    }
  };

  const handleRotateRole = async (user: StaffUser) => {
    const sequence: Array<'Medecin' | 'Secretaire' | 'Administrateur'> = ['Medecin', 'Secretaire', 'Administrateur'];
    const current = toUiRole(user.role);
    const nextRole = sequence[(sequence.indexOf(current) + 1) % sequence.length];
    try {
      if (backendMode === 'api') {
        if (!token) throw new Error('Session admin invalide.');
        await djangoApi.adminUpdateUser({ baseUrl, token }, Number(user.id), {
          role: toApiRole(nextRole),
        });
        await loadApiUsers();
      } else {
        applyLocalUserPatch(user.id, { role: nextRole });
      }
      pushToast(`Role modifie: ${nextRole}.`, 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Modification du role impossible', 'error');
    }
  };

  const handleDeleteUser = async (user: StaffUser) => {
    const ok = window.confirm(`Supprimer l utilisateur ${user.email} ?`);
    if (!ok) return;
    try {
      if (backendMode === 'api') {
        if (!token) throw new Error('Session admin invalide.');
        if (user.email.toLowerCase() === (currentEmail || '').toLowerCase()) {
          throw new Error('Vous ne pouvez pas supprimer votre propre compte.');
        }
        await djangoApi.adminDeleteUser({ baseUrl, token }, Number(user.id));
        await loadApiUsers();
      } else {
        setUsers((prev) => prev.filter((u) => u.id !== user.id));
      }
      pushToast('Utilisateur supprime.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Suppression utilisateur impossible', 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    if (!editFirstName.trim() || !editLastName.trim() || !editEmail.trim()) {
      pushToast('Prenom, nom et email requis.', 'error');
      return;
    }
    try {
      if (backendMode === 'api') {
        if (!token) throw new Error('Session admin invalide.');
        const hasAvatarPayload = Boolean(editAvatarFile) || clearEditAvatar;
        if (hasAvatarPayload) {
          const form = new FormData();
          form.append('first_name', editFirstName.trim());
          form.append('last_name', editLastName.trim());
          form.append('email', editEmail.trim().toLowerCase());
          form.append('role', toApiRole(editRole));
          form.append('is_active', editStatus === 'Actif' ? 'true' : 'false');
          if (editPassword.trim()) {
            form.append('password', editPassword.trim());
            form.append('password_confirm', editPassword.trim());
          }
          if (editAvatarFile) form.append('avatar', editAvatarFile);
          if (clearEditAvatar) form.append('clear_avatar', 'true');
          await djangoApi.adminUpdateUser({ baseUrl, token }, Number(editingUser.id), form);
        } else {
          const payload: Parameters<typeof djangoApi.adminUpdateUser>[2] = {
            first_name: editFirstName.trim(),
            last_name: editLastName.trim(),
            email: editEmail.trim().toLowerCase(),
            role: toApiRole(editRole),
            is_active: editStatus === 'Actif',
          };
          if (editPassword.trim()) {
            payload.password = editPassword.trim();
            payload.password_confirm = editPassword.trim();
          }
          await djangoApi.adminUpdateUser({ baseUrl, token }, Number(editingUser.id), payload);
        }
        await loadApiUsers();
      } else {
        const localAvatarUrl = clearEditAvatar
          ? ''
          : editAvatarFile
            ? await fileToDataUrl(editAvatarFile)
            : editingUser.avatarUrl;
        applyLocalUserPatch(editingUser.id, {
          firstName: editFirstName.trim(),
          lastName: editLastName.trim(),
          email: editEmail.trim().toLowerCase(),
          avatarUrl: localAvatarUrl,
          role: editRole,
          status: editStatus,
        });
      }
      pushToast('Utilisateur mis a jour.', 'success');
      closeEditModal();
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Mise a jour utilisateur impossible', 'error');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== 'Tous' && user.role !== roleFilter) return false;
      if (statusFilter !== 'Tous' && user.status !== statusFilter) return false;
      if (!q) return true;
      return [user.name, user.email, user.role, user.dept].some((field) => field.toLowerCase().includes(q));
    });
  }, [roleFilter, search, statusFilter, users]);

  const activeCount = filtered.filter((u) => u.status === 'Actif').length;
  const inactiveCount = filtered.filter((u) => u.status !== 'Actif').length;
  const totalCount = users.length;
  const hasActiveFilters = Boolean(search.trim()) || roleFilter !== 'Tous' || statusFilter !== 'Tous';
  const sessionLabel = token ? 'Session connectee' : 'Session locale';
  const newAvatarInitials = `${(newFirstName || newEmail || 'U').charAt(0)}${(newLastName || newEmail || 'U').charAt(0)}`.toUpperCase();
  const editAvatarSource = clearEditAvatar ? '' : editAvatarPreview || editingUser?.avatarUrl || '';
  const editAvatarInitials = `${(editFirstName || editEmail || 'U').charAt(0)}${(editLastName || editEmail || 'U').charAt(0)}`.toUpperCase();

  return (
    <div className="page-shell space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Gestion Utilisateurs</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Roles, acces et suivi operationnel de l equipe.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600">
              <Users size={12} />
              {sessionLabel}
            </span>
            {readOnlyMode && <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-700">Lecture seule active</span>}
          </div>
        </div>
        <div className="w-full md:w-auto grid sm:flex gap-3">
          <button
            onClick={() => pushToast(readOnlyMode ? 'Mode lecture seule actif.' : 'Parametres de permissions ouverts.', 'info')}
            className="flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 px-5 py-3 rounded-xl shadow-sm transition-all font-bold text-sm"
          >
            <ShieldCheck size={18} />
            Gerer les permissions
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 bg-primary hover:bg-blue-600 text-white px-5 py-3 rounded-xl shadow-lg shadow-primary/20 transition-all font-bold text-sm"
          >
            <UserPlus size={18} />
            Ajouter Utilisateur
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <article className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Utilisateurs filtres</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{filtered.length}</p>
          <p className="text-[11px] text-slate-500 font-semibold mt-1">Sur {totalCount} comptes</p>
        </article>
        <article className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Actifs</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{activeCount}</p>
        </article>
        <article className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Inactifs / Hors ligne</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{inactiveCount}</p>
        </article>
        <article className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Contexte systeme</p>
          <p className="text-sm font-bold text-slate-700 mt-1">{patients.length} patients</p>
          <p className="text-[11px] text-slate-500 font-semibold mt-1">{pendingOps.length} ops en file</p>
        </article>
      </div>

      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-col lg:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-xl group">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              value={search}
              aria-label="Rechercher un utilisateur"
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par nom, email, role..."
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-slate-400"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2">
            <div className="relative">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
                className="appearance-none w-full bg-slate-50 border border-slate-100 text-slate-700 py-3 pl-4 pr-10 rounded-xl text-xs font-bold focus:ring-2 focus:ring-primary/20 cursor-pointer"
                aria-label="Filtrer par role"
              >
                <option value="Tous">Role : Tous</option>
                <option value="Medecin">Medecin</option>
                <option value="Administrateur">Administrateur</option>
                <option value="Secretaire">Secretaire</option>
                <option value="Infirmier">Infirmier</option>
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="appearance-none w-full bg-slate-50 border border-slate-100 text-slate-700 py-3 pl-4 pr-10 rounded-xl text-xs font-bold focus:ring-2 focus:ring-primary/20 cursor-pointer"
                aria-label="Filtrer par statut"
              >
                <option value="Tous">Statut : Tous</option>
                <option value="Actif">Actif</option>
                <option value="Inactif">Inactif</option>
                <option value="Hors ligne">Hors ligne</option>
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>
            <button
              type="button"
              aria-label="Reinitialiser les filtres"
              onClick={() => {
                setSearch('');
                setRoleFilter('Tous');
                setStatusFilter('Tous');
              }}
              className="col-span-2 sm:col-span-1 h-11 sm:h-auto px-3 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-50"
              disabled={!hasActiveFilters}
            >
              <FilterX size={14} /> Reinitialiser
            </button>
        </div>
      </div>

      {loadingUsers && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm font-semibold text-slate-600">
          Chargement des utilisateurs...
        </div>
      )}

      {!loadingUsers && filtered.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center">
          <p className="text-base font-extrabold text-slate-800">Aucun utilisateur pour ces filtres</p>
          <p className="text-sm font-medium text-slate-500 mt-1">Modifiez la recherche ou reinitialisez les filtres pour afficher des comptes.</p>
        </div>
      )}

      <div className="grid gap-3 md:hidden">
        {filtered.map((user) => (
          <article key={String(user.id)} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.name} className="size-11 rounded-full object-cover border border-slate-200" />
                ) : (
                  <div className={`size-11 rounded-full grid place-items-center font-extrabold text-xs ${initialsTone[user.tone]}`}>{user.initials}</div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{user.name}</p>
                  <p className="text-[11px] text-slate-500 font-medium truncate">{user.email}</p>
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${roleTone[user.role]}`}>{user.role}</span>
            </div>

            <div className="mt-3 text-xs text-slate-600 space-y-1.5">
              <p><span className="font-semibold text-slate-500">Departement:</span> {user.dept}</p>
              <p><span className="font-semibold text-slate-500">Derniere connexion:</span> {user.lastSeen}</p>
              <p className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${user.status === 'Actif' ? 'bg-emerald-500' : user.status === 'Inactif' ? 'bg-rose-500' : 'bg-slate-300'}`} />
                <span className="font-semibold">{user.status}</span>
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <button onClick={() => openEditModal(user)} className="h-10 rounded-xl border border-slate-200 text-slate-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-slate-50"><Edit2 size={15} />Editer</button>
              <button onClick={() => { void handleRotateRole(user); }} className="h-10 rounded-xl border border-slate-200 text-slate-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-slate-50"><Lock size={15} />Role</button>
              <button onClick={() => { void handleToggleStatus(user); }} className="h-10 rounded-xl border border-rose-200 text-rose-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-rose-50"><Ban size={15} />Bloc.</button>
            </div>
            <button
              onClick={() => {
                void handleDeleteUser(user);
              }}
              className="mt-2 w-full h-10 rounded-xl border border-rose-200 text-rose-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-rose-50"
            >
              <Trash2 size={15} />
              Supprimer
            </button>
          </article>
        ))}
      </div>

      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200">
                <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Utilisateur</th>
                <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Role</th>
                <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Departement</th>
                <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Derniere connexion</th>
                <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Statut</th>
                <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((user) => (
                <tr key={String(user.id)} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {user.avatarUrl ? (
                        <img src={user.avatarUrl} alt={user.name} className="size-10 rounded-full object-cover border border-slate-200" />
                      ) : (
                        <div className={`size-10 rounded-full grid place-items-center font-extrabold text-xs ${initialsTone[user.tone]}`}>{user.initials}</div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-900">{user.name}</p>
                        <p className="text-[10px] font-medium text-slate-500">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${roleTone[user.role]}`}>{user.role}</span>
                  </td>
                  <td className="px-6 py-4 text-sm font-medium text-slate-600">{user.dept}</td>
                  <td className="px-6 py-4 text-sm font-medium text-slate-500">{user.lastSeen}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className={`size-2 rounded-full ${user.status === 'Actif' ? 'bg-emerald-500' : user.status === 'Inactif' ? 'bg-rose-500' : 'bg-slate-300'}`} />
                      <span className="text-xs font-bold text-slate-700">{user.status}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button aria-label={`Editer ${user.email}`} onClick={() => openEditModal(user)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all"><Edit2 size={16} /></button>
                      <button aria-label={`Changer role ${user.email}`} onClick={() => { void handleRotateRole(user); }} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all"><Lock size={16} /></button>
                      <button aria-label={`Changer statut ${user.email}`} onClick={() => { void handleToggleStatus(user); }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"><Ban size={16} /></button>
                      <button aria-label={`Supprimer ${user.email}`} onClick={() => { void handleDeleteUser(user); }} className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-all"><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-gradient-to-r from-primary to-blue-500 rounded-3xl p-5 sm:p-8 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-5 shadow-xl shadow-primary/10">
        <div className="flex items-start gap-4 sm:gap-6">
          <div className="bg-white/20 p-3 sm:p-4 rounded-2xl hidden sm:block">
            <Mail size={28} />
          </div>
          <div>
            <h3 className="font-extrabold text-lg sm:text-xl">Invitations en attente</h3>
            <p className="text-blue-100 text-sm mt-2 max-w-lg font-medium leading-relaxed">
              3 invitations utilisateurs n ont pas encore ete acceptees.
            </p>
          </div>
        </div>
        <button onClick={() => pushToast('Relance envoyee aux invites.', 'success')} className="w-full md:w-auto whitespace-nowrap bg-white text-primary px-6 py-3 rounded-xl text-sm font-extrabold shadow-lg hover:bg-blue-50 transition-all active:scale-95">
          Gerer les invitations
        </button>
      </div>

      {showEditModal && editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Modifier utilisateur</h3>
              <button
                onClick={closeEditModal}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} placeholder="Prenom" className="input" aria-label="Prenom" />
                <input value={editLastName} onChange={(e) => setEditLastName(e.target.value)} placeholder="Nom" className="input" aria-label="Nom" />
              </div>
              <input value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="email@medpredict.com" className="input" aria-label="Email" />
              <div className="grid grid-cols-2 gap-2">
                <select value={editRole} onChange={(e) => setEditRole(e.target.value as any)} className="input" aria-label="Role">
                  <option>Secretaire</option>
                  <option>Medecin</option>
                  <option>Administrateur</option>
                </select>
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as any)} className="input" aria-label="Statut">
                  <option>Actif</option>
                  <option>Inactif</option>
                </select>
              </div>
              <input
                value={editPassword}
                aria-label="Nouveau mot de passe"
                onChange={(e) => setEditPassword(e.target.value)}
                type="password"
                placeholder="Nouveau mot de passe (optionnel)"
                className="input"
              />
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70">
                <p className="text-[11px] font-bold text-slate-500 mb-2">Photo de profil</p>
                <div className="flex items-center gap-3">
                  <div className="size-12 rounded-full border border-slate-200 bg-white overflow-hidden grid place-items-center text-[11px] font-extrabold text-slate-500">
                    {editAvatarSource ? (
                      <img src={editAvatarSource} alt="Avatar utilisateur" className="size-full object-cover" />
                    ) : (
                      editAvatarInitials
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      setEditAvatarFile(e.target.files?.[0] || null);
                      setClearEditAvatar(false);
                    }}
                    className="text-xs font-semibold text-slate-600"
                    aria-label="Photo de profil utilisateur"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditAvatarFile(null);
                    setClearEditAvatar(true);
                  }}
                  className="mt-2 text-xs font-bold text-rose-600 hover:text-rose-700"
                >
                  Supprimer la photo
                </button>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={closeEditModal}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-bold"
              >
                Annuler
              </button>
              <button onClick={() => { void handleSaveEdit(); }} className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold">
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Ajouter un utilisateur</h3>
              <button onClick={closeCreateModal} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input value={newFirstName} onChange={(e) => setNewFirstName(e.target.value)} placeholder="Prenom" className="input" aria-label="Prenom" />
                <input value={newLastName} onChange={(e) => setNewLastName(e.target.value)} placeholder="Nom" className="input" aria-label="Nom" />
              </div>
              <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@medpredict.com" className="input" aria-label="Email" />
              <select value={newRole} onChange={(e) => setNewRole(e.target.value as any)} className="input" aria-label="Role">
                <option>Secretaire</option>
                <option>Medecin</option>
                <option>Administrateur</option>
              </select>
              <input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type="password" placeholder="Mot de passe" className="input" aria-label="Mot de passe" />
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70">
                <p className="text-[11px] font-bold text-slate-500 mb-2">Photo de profil</p>
                <div className="flex items-center gap-3">
                  <div className="size-12 rounded-full border border-slate-200 bg-white overflow-hidden grid place-items-center text-[11px] font-extrabold text-slate-500">
                    {newAvatarPreview ? (
                      <img src={newAvatarPreview} alt="Avatar nouveau compte" className="size-full object-cover" />
                    ) : (
                      newAvatarInitials
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setNewAvatarFile(e.target.files?.[0] || null)}
                    className="text-xs font-semibold text-slate-600"
                    aria-label="Photo de profil utilisateur"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setNewAvatarFile(null)}
                  className="mt-2 text-xs font-bold text-rose-600 hover:text-rose-700"
                >
                  Supprimer la photo
                </button>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
              <button onClick={closeCreateModal} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-bold">Annuler</button>
              <button
                onClick={async () => {
                  if (!newFirstName.trim() || !newLastName.trim() || !newEmail.trim() || newPassword.length < 6) {
                    pushToast('Nom, email et mot de passe (min 6) requis.', 'error');
                    return;
                  }
                  try {
                    if (backendMode === 'api') {
                      if (!token) throw new Error('Session admin invalide.');
                      const roleMap = { Administrateur: 'admin', Medecin: 'medecin', Secretaire: 'secretaire' } as const;
                      if (newAvatarFile) {
                        const form = new FormData();
                        form.append('email', newEmail.trim().toLowerCase());
                        form.append('first_name', newFirstName.trim());
                        form.append('last_name', newLastName.trim());
                        form.append('role', roleMap[newRole]);
                        form.append('password', newPassword);
                        form.append('password_confirm', newPassword);
                        form.append('avatar', newAvatarFile);
                        await djangoApi.adminCreateUser({ baseUrl, token }, form);
                      } else {
                        await djangoApi.adminCreateUser(
                          { baseUrl, token },
                          {
                            email: newEmail.trim().toLowerCase(),
                            first_name: newFirstName.trim(),
                            last_name: newLastName.trim(),
                            role: roleMap[newRole],
                            password: newPassword,
                            password_confirm: newPassword,
                          },
                        );
                      }
                      await loadApiUsers();
                    } else {
                      const localAvatarUrl = newAvatarFile ? await fileToDataUrl(newAvatarFile) : undefined;
                      const initials = `${newFirstName.trim().charAt(0)}${newLastName.trim().charAt(0)}`.toUpperCase();
                      const tone: StaffUser['tone'] = newRole === 'Administrateur' ? 'violet' : newRole === 'Secretaire' ? 'orange' : 'blue';
                      const dept = newRole === 'Administrateur' ? 'Administration' : newRole === 'Secretaire' ? 'Accueil' : 'Medecine generale';
                      setUsers((prev) => [
                        {
                          id: `mock-${Date.now()}`,
                          name: `${newRole === 'Medecin' ? 'Dr. ' : ''}${newFirstName.trim()} ${newLastName.trim()}`,
                          firstName: newFirstName.trim(),
                          lastName: newLastName.trim(),
                          email: newEmail.trim().toLowerCase(),
                          avatarUrl: localAvatarUrl,
                          role: newRole,
                          dept,
                          lastSeen: 'A l instant',
                          status: 'Actif',
                          initials,
                          tone,
                        },
                        ...prev,
                      ]);
                    }
                    pushToast('Utilisateur cree avec succes.', 'success');
                    closeCreateModal();
                  } catch (error) {
                    pushToast(error instanceof Error ? error.message : 'Creation utilisateur impossible', 'error');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold"
              >
                Creer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

