import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Filter, ArrowUpDown, UserPlus, Eye, Edit2, Trash2, ChevronLeft, ChevronRight, Phone, Droplets, X, CheckSquare, Loader2, CheckCircle2, Users, UserCheck, UserX, FileText } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { patientRecordPath, ROUTES } from '../routes';
import { useAppData } from '../data/appData';
import type { Patient } from '../services/mockApi';
import { useToast } from '../ui/toast';
import { useSessionStore } from '../stores/sessionStore';

const avatarTone: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-700',
  amber: 'bg-amber-100 text-amber-700',
  violet: 'bg-violet-100 text-violet-700',
  teal: 'bg-teal-100 text-teal-700',
  indigo: 'bg-indigo-100 text-indigo-700',
};

const PER_PAGE = 5;

export default function Patients() {
  const { patients, updatePatient, deleteManyPatients, restorePatients, setManyPatientStatus, selectPatient } = useAppData();
  const role = useSessionStore((s) => s.role);
  const canManage = role === 'medecin' || role === 'secretaire';
  const canOpenConsultation = role === 'medecin';
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Tous' | 'Actif' | 'Inactif'>('Tous');
  const [sortBy, setSortBy] = useState<'Recent' | 'AZ'>('Recent');
  const [editing, setEditing] = useState<Patient | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [undoBuffer, setUndoBuffer] = useState<Patient[]>([]);
  const [showUndo, setShowUndo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'success' | 'error' | 'info'>('info');
  const undoTimerRef = useRef<number | null>(null);

  const safeRun = async (op: Promise<unknown>, successMessage?: string) => {
    setBusy(true);
    try {
      await op;
      if (successMessage) {
        pushToast(successMessage, 'success');
        setStatusTone('success');
        setStatusLabel(successMessage);
      }
      return true;
    } catch {
      pushToast('Mode lecture seule actif.', 'error');
      setStatusTone('error');
      setStatusLabel('Mode lecture seule actif.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const filteredPatients = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = patients.filter((p) => {
      const searchable = `${p.name} ${p.id} ${p.phone}`.toLowerCase();
      const matchQuery = !q || searchable.includes(q);
      const matchStatus = statusFilter === 'Tous' || p.status === statusFilter;
      return matchQuery && matchStatus;
    });
    if (sortBy === 'AZ') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [patients, query, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredPatients.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredPatients.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const selectedCount = selectedIds.length;
  const allPageSelected = pageItems.length > 0 && pageItems.every((p) => selectedIds.includes(p.id));
  const activeCount = useMemo(() => patients.filter((p) => p.status === 'Actif').length, [patients]);
  const inactiveCount = Math.max(0, patients.length - activeCount);

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      if (allPageSelected) return prev.filter((id) => !pageItems.some((p) => p.id === id));
      const next = new Set(prev);
      pageItems.forEach((p) => next.add(p.id));
      return [...next];
    });
  };

  const removeWithUndo = async (items: Patient[]) => {
    if (items.length === 0) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoBuffer(items);
    setShowUndo(true);
    const ok = await safeRun(deleteManyPatients(items.map((i) => i.id)));
    if (!ok) return;
    undoTimerRef.current = window.setTimeout(() => {
      setShowUndo(false);
      setUndoBuffer([]);
      undoTimerRef.current = null;
    }, 8000);
  };

  const handleUndo = async () => {
    if (undoBuffer.length === 0) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const ok = await safeRun(restorePatients(undoBuffer));
    if (!ok) return;
    pushToast('Suppression annulee.', 'success');
    setUndoBuffer([]);
    setShowUndo(false);
    undoTimerRef.current = null;
  };

  const openConsultationFor = (id: string) => {
    if (!canOpenConsultation) {
      pushToast('Consultation reservee au medecin.', 'error');
      return;
    }
    selectPatient(id);
    navigate(ROUTES.consultation);
  };

  const openMedicalRecord = (id: string) => {
    selectPatient(id);
    navigate(patientRecordPath(id));
  };

  useEffect(
    () => () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    },
    [],
  );

  return (
    <div className="page-shell">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Repertoire des patients</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Gerez vos dossiers, antecedents medicaux et diagnostics.</p>
        </div>
        {canManage ? (
          <Link
            to={ROUTES.addPatient}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-primary hover:bg-blue-600 text-white px-5 py-3 rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-[0.98] font-bold text-sm"
          >
            <UserPlus size={18} />
            Ajouter patient
          </Link>
        ) : null}
      </div>

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Total dossiers</p>
            <span className="grid size-8 place-items-center rounded-xl bg-slate-100 text-slate-600">
              <Users size={16} />
            </span>
          </div>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{patients.length}</p>
        </article>

        <article className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-600">Patients actifs</p>
            <span className="grid size-8 place-items-center rounded-xl bg-white text-emerald-600 border border-emerald-100">
              <UserCheck size={16} />
            </span>
          </div>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{activeCount}</p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">Patients inactifs</p>
            <span className="grid size-8 place-items-center rounded-xl bg-white text-slate-600 border border-slate-200">
              <UserX size={16} />
            </span>
          </div>
          <p className="mt-1 text-2xl font-extrabold text-slate-700">{inactiveCount}</p>
        </article>

        <article className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-600">
              {canManage ? 'Selection active' : 'Resultats filtres'}
            </p>
            <span className="grid size-8 place-items-center rounded-xl bg-white text-blue-600 border border-blue-100">
              <CheckSquare size={16} />
            </span>
          </div>
          <p className="mt-1 text-2xl font-extrabold text-blue-700">{canManage ? selectedCount : filteredPatients.length}</p>
        </article>
      </section>

      <div className="surface-card p-3 sm:p-4">
        <div className="grid gap-3 xl:grid-cols-[1fr_auto] xl:items-end">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-2">Recherche patient</p>
            <div className="relative flex-1 group">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors" />
              <input
                aria-label="Rechercher un patient"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                type="text"
                placeholder="Nom, ID ou telephone..."
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <select
              value={statusFilter}
              aria-label="Filtrer par statut"
              onChange={(e) => {
                setStatusFilter(e.target.value as 'Tous' | 'Actif' | 'Inactif');
                setPage(1);
              }}
              className="px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
            >
              <option value="Tous">Tous</option>
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
            </select>

            <button
              onClick={() => setSortBy((s) => (s === 'Recent' ? 'AZ' : 'Recent'))}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all"
            >
              <ArrowUpDown size={16} />
              {sortBy === 'Recent' ? 'Recent' : 'A-Z'}
            </button>

            <button
              onClick={() => {
                setQuery('');
                setStatusFilter('Tous');
                setSortBy('Recent');
                setSelectedIds([]);
                setPage(1);
              }}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all"
            >
              <Filter size={16} />
              Reset
            </button>
          </div>
        </div>
      </div>

      {canManage && selectedCount > 0 && (
        <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-white p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-blue-700 text-sm font-bold">
              <CheckSquare size={16} />
              {selectedCount} patient(s) selectionne(s)
            </div>
            <p className="text-[11px] font-semibold text-blue-600 mt-1">Appliquez une action en lot pour accelerer le traitement administratif.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={() => { void safeRun(setManyPatientStatus(selectedIds, 'Actif'), 'Statut passe a Actif.'); }} className="px-3 py-2 rounded-lg bg-white border border-blue-200 text-blue-700 text-xs font-bold disabled:opacity-50">Activer</button>
            <button disabled={busy} onClick={() => { void safeRun(setManyPatientStatus(selectedIds, 'Inactif'), 'Statut passe a Inactif.'); }} className="px-3 py-2 rounded-lg bg-white border border-blue-200 text-blue-700 text-xs font-bold disabled:opacity-50">Desactiver</button>
            <button disabled={busy} onClick={() => setConfirmBulkDelete(true)} className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5">
              {busy ? <Loader2 size={12} className="animate-spin" /> : null}
              Supprimer
            </button>
            <button disabled={busy} onClick={() => setSelectedIds([])} className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-600 text-xs font-bold disabled:opacity-50">
              Vider
            </button>
          </div>
        </div>
      )}

      {statusLabel && (
        <div aria-live="polite" className={`p-3 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
          statusTone === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
            : statusTone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-blue-50 border-blue-200 text-blue-700'
        }`}>
          {statusTone === 'success' ? <CheckCircle2 size={16} /> : null}
          {statusLabel}
        </div>
      )}

      {filteredPatients.length === 0 ? (
        <div className="surface-card p-10 text-center border-2 border-dashed border-slate-200">
          <p className="text-base font-extrabold text-slate-900">Aucun patient trouve</p>
          <p className="text-sm font-medium text-slate-500 mt-1">Ajustez vos filtres ou ajoutez un nouveau dossier patient.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {pageItems.map((patient) => (
              <article key={patient.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {canManage ? <input type="checkbox" checked={selectedIds.includes(patient.id)} onChange={() => toggleSelection(patient.id)} /> : null}
                    <div className={`size-11 rounded-full border border-white shadow-sm grid place-items-center font-extrabold text-xs ${avatarTone[patient.tone]}`}>
                      {patient.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{patient.name}</p>
                      <p className="text-[11px] text-slate-500 font-semibold">{patient.id}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${patient.status === 'Actif' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                    {patient.status}
                  </span>
                </div>

                <div className="mt-3 space-y-2 text-xs font-medium text-slate-600">
                  <p className="flex items-center gap-2"><Phone size={13} className="text-slate-400" />{patient.phone}</p>
                  <div className="flex items-center gap-2"><Droplets size={13} className="text-slate-400" /><span className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[10px] font-extrabold border border-slate-200">{patient.blood}</span></div>
                </div>

                <div className={`mt-4 grid gap-2 ${canManage && canOpenConsultation ? 'grid-cols-4' : canManage ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  <button
                    onClick={() => openMedicalRecord(patient.id)}
                    className="h-10 rounded-xl border border-slate-200 text-slate-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-slate-50"
                  >
                    <FileText size={15} />
                    Dossier
                  </button>
                  {canOpenConsultation ? (
                    <button onClick={() => openConsultationFor(patient.id)} className="h-10 rounded-xl border border-slate-200 text-slate-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-slate-50"><Eye size={15} />Consul.</button>
                  ) : null}
                  {canManage ? (
                    <>
                      <button disabled={busy} onClick={() => setEditing(patient)} className="h-10 rounded-xl border border-slate-200 text-slate-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-slate-50 disabled:opacity-50"><Edit2 size={15} />Editer</button>
                      <button disabled={busy} onClick={() => { void removeWithUndo([patient]); pushToast('Patient supprime (annulable).', 'info'); setStatusTone('info'); setStatusLabel('Suppression en cours (annulable).'); }} className="h-10 rounded-xl border border-rose-200 text-rose-600 flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-rose-50 disabled:opacity-50"><Trash2 size={15} />Suppr.</button>
                    </>
                  ) : (
                    <div className="col-span-2 h-10 rounded-xl border border-slate-200 text-slate-500 text-xs font-bold flex items-center justify-center">Lecture seule</div>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="hidden md:block surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/50 border-b border-slate-200">
                    <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest w-12">
                      {canManage ? <input type="checkbox" checked={allPageSelected} onChange={toggleSelectPage} /> : null}
                    </th>
                    <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Nom / Prenom</th>
                    <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Statut</th>
                    <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Telephone</th>
                    <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Groupe sanguin</th>
                    <th className="px-6 py-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageItems.map((patient) => (
                    <tr key={patient.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        {canManage ? <input type="checkbox" checked={selectedIds.includes(patient.id)} onChange={() => toggleSelection(patient.id)} /> : null}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`size-10 rounded-full border border-white shadow-sm grid place-items-center font-extrabold text-xs ${avatarTone[patient.tone]}`}>
                            {patient.initials}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">{patient.name}</p>
                            <p className="text-[10px] font-bold text-slate-400">ID: {patient.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${patient.status === 'Actif' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                          {patient.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-slate-600">{patient.phone}</td>
                      <td className="px-6 py-4"><span className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[10px] font-extrabold border border-slate-200">{patient.blood}</span></td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            aria-label={`Voir dossier medical ${patient.name}`}
                            onClick={() => openMedicalRecord(patient.id)}
                            className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all"
                          >
                            <FileText size={16} />
                          </button>
                          {canOpenConsultation ? (
                            <button aria-label={`Ouvrir consultation ${patient.name}`} onClick={() => openConsultationFor(patient.id)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all"><Eye size={16} /></button>
                          ) : null}
                          {canManage ? (
                            <>
                              <button aria-label={`Editer ${patient.name}`} disabled={busy} onClick={() => setEditing(patient)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all disabled:opacity-50"><Edit2 size={16} /></button>
                              <button aria-label={`Supprimer ${patient.name}`} disabled={busy} onClick={() => { void removeWithUndo([patient]); pushToast('Patient supprime (annulable).', 'info'); setStatusTone('info'); setStatusLabel('Suppression en cours (annulable).'); }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all disabled:opacity-50"><Trash2 size={16} /></button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface-card px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-xs font-bold text-slate-400">
              Affichage de <span className="text-slate-900">{(safePage - 1) * PER_PAGE + 1}</span> a{' '}
              <span className="text-slate-900">{Math.min(safePage * PER_PAGE, filteredPatients.length)}</span> sur{' '}
              <span className="text-slate-900">{filteredPatients.length}</span> patients
            </p>
            <div className="flex items-center gap-1 self-end sm:self-auto">
              <button
                className="p-2 rounded-xl border border-slate-200 text-slate-400 disabled:opacity-50"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={16} />
              </button>
              <button className="size-8 rounded-xl bg-primary text-white text-xs font-bold">{safePage}</button>
              <button
                className="p-2 rounded-xl border border-slate-200 text-slate-400 disabled:opacity-50"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}

      {canManage && editing && (
        <EditPatientModal
          patient={editing}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            await updatePatient(editing.id, payload);
            setEditing(null);
          }}
        />
      )}

      {canManage && confirmBulkDelete && (
        <ConfirmDialog
          title="Supprimer la selection ?"
          description={`Vous allez supprimer ${selectedCount} patient(s). Cette action peut etre annulee pendant quelques secondes.`}
          confirmLabel="Supprimer"
          onCancel={() => setConfirmBulkDelete(false)}
          onConfirm={async () => {
            const items = patients.filter((p) => selectedIds.includes(p.id));
            setConfirmBulkDelete(false);
            await removeWithUndo(items);
            setSelectedIds([]);
            pushToast('Suppression en masse effectuee (annulable).', 'info');
            setStatusTone('info');
            setStatusLabel('Suppression en masse en cours (annulable).');
          }}
          busy={busy}
        />
      )}

      {showUndo && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-40 bg-slate-900 text-white rounded-xl px-4 py-3 shadow-xl flex items-center gap-3">
          <span className="text-sm font-semibold">{undoBuffer.length} patient(s) supprime(s)</span>
          <button onClick={handleUndo} className="text-xs font-extrabold underline">
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}

function EditPatientModal({
  patient,
  onClose,
  onSave,
}: {
  patient: Patient;
  onClose: () => void;
  onSave: (payload: Partial<Omit<Patient, 'id'>>) => Promise<void>;
}) {
  const [name, setName] = useState(patient.name);
  const [phone, setPhone] = useState(patient.phone);
  const [email, setEmail] = useState(patient.email || '');
  const [blood, setBlood] = useState(patient.blood);
  const [status, setStatus] = useState<'Actif' | 'Inactif'>(patient.status);
  const [allergies, setAllergies] = useState(patient.allergies || '');
  const [history, setHistory] = useState(patient.history || '');
  const [hospitalizations, setHospitalizations] = useState(patient.hospitalizations || '');
  const [labResults, setLabResults] = useState(patient.labResults || '');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-xl max-h-[90vh] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900">Modifier patient</h3>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
            <X size={16} />
          </button>
        </div>
        <div className="p-4 space-y-4 overflow-y-auto max-h-[calc(90vh-132px)]">
          <div className="grid gap-3 md:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Nom complet" aria-label="Nom complet" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="Telephone" aria-label="Telephone" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="Email" aria-label="Email patient" />
            <input value={blood} onChange={(e) => setBlood(e.target.value)} className="input" placeholder="Groupe sanguin" aria-label="Groupe sanguin" />
            <select value={status} onChange={(e) => setStatus(e.target.value as 'Actif' | 'Inactif')} className="input md:col-span-2" aria-label="Statut du patient">
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
            </select>
          </div>

          <textarea value={allergies} onChange={(e) => setAllergies(e.target.value)} className="input min-h-24" placeholder="Allergies" aria-label="Allergies" />
          <textarea value={history} onChange={(e) => setHistory(e.target.value)} className="input min-h-28" placeholder="Antecedents medicaux" aria-label="Antecedents medicaux" />
          <textarea value={hospitalizations} onChange={(e) => setHospitalizations(e.target.value)} className="input min-h-28" placeholder="Hospitalisations precedentes" aria-label="Hospitalisations precedentes" />
          <textarea value={labResults} onChange={(e) => setLabResults(e.target.value)} className="input min-h-28" placeholder="Examens biologiques / resultats" aria-label="Examens biologiques et resultats" />
        </div>
        <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-bold">Annuler</button>
          <button onClick={() => onSave({
            name: name.trim(),
            phone: phone.trim(),
            email: email.trim(),
            blood: blood.trim(),
            status,
            allergies: allergies.trim(),
            history: history.trim(),
            hospitalizations: hospitalizations.trim(),
            labResults: labResults.trim(),
          })} className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold">
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
  busy,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
  busy?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
        <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600">{description}</p>
        <div className="flex justify-end gap-2">
          <button aria-label="Annuler la suppression" disabled={busy} onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-bold disabled:opacity-50">
            Annuler
          </button>
          <button aria-label="Confirmer la suppression" disabled={busy} onClick={() => { void onConfirm(); }} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-bold disabled:opacity-50">
            {busy ? 'Traitement...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
