import {

  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Link2,
  Loader2,
  MoreVertical,
  Plus,
  Save,
  Search,
  Stethoscope,
  Trash2,
  UserRound,
  X,
  FilterX,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../data/appData';
import { ROUTES } from '../routes';
import { djangoApi } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';

type DoctorOption = {
  id: string;
  label: string;
};

function mapDoctorOptions(rows: Array<{ id: number; full_name?: string; first_name?: string; last_name?: string; email: string }>): DoctorOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: row.full_name || `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.email || `Medecin #${row.id}`,
  }));
}

const mockDoctorOptions: DoctorOption[] = [
  { id: 'mock-dr-1', label: 'Dr. Fatoumata Sylla' },
  { id: 'mock-dr-2', label: 'Dr. Mamadou Bah' },
  { id: 'mock-dr-3', label: 'Dr. Aissatou Diallo' },
];

type StatusFilter = 'Tous' | 'Demande' | 'Confirme' | 'Planifie' | 'Termine' | 'Annule';
type SourceFilter = 'Tous' | 'patient' | 'staff';

function consultationModeTone(mode?: 'presentiel' | 'visio') {
  if (mode === 'visio') return 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-100';
  return 'bg-cyan-50 text-cyan-700 border-cyan-100';
}

function statusTone(status: StatusFilter | string) {
  if (status === 'Demande') return 'bg-amber-50 text-amber-700 border-amber-100';
  if (status === 'Confirme') return 'bg-emerald-50 text-emerald-700 border-emerald-100';
  if (status === 'Planifie') return 'bg-blue-50 text-blue-700 border-blue-100';
  if (status === 'Termine') return 'bg-teal-50 text-teal-700 border-teal-100';
  if (status === 'Annule') return 'bg-rose-50 text-rose-700 border-rose-100';
  return 'bg-slate-50 text-slate-600 border-slate-200';
}

function sourceTone(source?: 'patient' | 'staff') {
  if (source === 'patient') return 'bg-violet-50 text-violet-700 border-violet-100';
  return 'bg-slate-50 text-slate-600 border-slate-200';
}

export default function Appointments() {
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Tous');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('Tous');
  const [openingPatient, setOpeningPatient] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [doctorOptions, setDoctorOptions] = useState<DoctorOption[]>(mockDoctorOptions);
  const [newDoctorId, setNewDoctorId] = useState('');
  const [newPatientId, setNewPatientId] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newTime, setNewTime] = useState('09:00');
  const [newReason, setNewReason] = useState('');
  const [newConsultationMode, setNewConsultationMode] = useState<'presentiel' | 'visio'>('presentiel');
  const [newMeetingLink, setNewMeetingLink] = useState('');
  const [assignment, setAssignment] = useState<Record<number, string>>({});
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [assignmentOptions, setAssignmentOptions] = useState<Record<number, DoctorOption[]>>({});
  const [loadingAssignmentOptions, setLoadingAssignmentOptions] = useState<Record<number, boolean>>({});
  const [meetingLinkDrafts, setMeetingLinkDrafts] = useState<Record<number, string>>({});
  const [savingMeetingId, setSavingMeetingId] = useState<number | null>(null);

  const {
    appointments,
    patients,
    selectPatientByName,
    addAppointment,
    assignAppointment,
    setAppointmentStatus,
    updateAppointmentMeetingLink,
    deleteAppointment,
  } = useAppData();

  const role = useSessionStore((s) => s.role);
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const canManage = role === 'secretaire';
  const canOpenConsultation = role === 'medecin';
  const canManageMeetingLink = role === 'secretaire' || role === 'medecin';
  const actorLabel = canManage ? 'Secretaire' : canOpenConsultation ? 'Medecin' : 'Utilisateur';
  const deferredQuery = useDeferredValue(query);

  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: token || undefined,
    }),
    [token],
  );

  useEffect(() => {
    if (!canManage) return;
    if (backendMode !== 'api' || !token) {
      setDoctorOptions(mockDoctorOptions);
      setNewDoctorId((prev) => (prev && mockDoctorOptions.some((d) => d.id === prev) ? prev : mockDoctorOptions[0]?.id || ''));
      return;
    }

    let mounted = true;
    setLoadingDoctors(true);

    djangoApi
      .listMedecins(apiConfig, { date: newDate, time: newTime })
      .then((rows) => {
        if (!mounted) return;
        const mapped = mapDoctorOptions(rows);
        setDoctorOptions(mapped);
        setNewDoctorId((prev) => (prev && mapped.some((d) => d.id === prev) ? prev : mapped[0]?.id || ''));
      })
      .catch((error) => {
        if (!mounted) return;
        setDoctorOptions([]);
        setNewDoctorId('');
        pushToast(error instanceof Error ? error.message : 'Chargement des medecins disponibles impossible.', 'error');
      })
      .finally(() => {
        if (mounted) setLoadingDoctors(false);
      });

    return () => {
      mounted = false;
    };
  }, [apiConfig, backendMode, canManage, newDate, newTime, pushToast, token]);

  const openConsultation = (patientName: string) => {
    if (!canOpenConsultation) {
      pushToast('Consultation reservee au medecin.', 'error');
      return;
    }
    setOpeningPatient(patientName);
    const found = selectPatientByName(patientName);
    if (!found) {
      pushToast('Patient non trouve dans les dossiers. Ajoutez-le d abord.', 'error');
      navigate(ROUTES.addPatient);
      setOpeningPatient(null);
      return;
    }
    navigate(ROUTES.consultation);
    setOpeningPatient(null);
  };

  const dayAppointments = useMemo(
    () =>
      appointments.filter((apt) => {
        if (!apt.date) return true;
        return apt.date === selectedDate;
      }),
    [appointments, selectedDate],
  );

  const filteredAppointments = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return dayAppointments
      .filter((a) => {
        const matchQuery =
          !q ||
          `${a.patient} ${a.doctor || ''} ${a.reason} ${a.time} ${a.objective || ''} ${a.symptoms || ''} ${a.concerns || ''} ${a.consultationMode || ''} ${a.meetingLink || ''}`
            .toLowerCase()
            .includes(q);
        const matchStatus = statusFilter === 'Tous' || a.status === statusFilter;
        const aptSource = a.source || 'staff';
        const matchSource = sourceFilter === 'Tous' || aptSource === sourceFilter;
        return matchQuery && matchStatus && matchSource;
      })
      .sort((a, b) => `${a.date || selectedDate} ${a.time}`.localeCompare(`${b.date || selectedDate} ${b.time}`));
  }, [dayAppointments, deferredQuery, selectedDate, sourceFilter, statusFilter]);

  const dayStats = useMemo(() => {
    const total = dayAppointments.length;
    const demandes = dayAppointments.filter((a) => a.status === 'Demande').length;
    const confirmes = dayAppointments.filter((a) => a.status === 'Confirme').length;
    const termines = dayAppointments.filter((a) => a.status === 'Termine').length;
    const patientRequests = dayAppointments.filter((a) => (a.source || 'staff') === 'patient').length;
    const assigned = dayAppointments.filter((a) => Boolean(a.doctor && a.doctor !== 'A attribuer')).length;
    return { total, demandes, confirmes, termines, patientRequests, assigned };
  }, [dayAppointments]);

  const hasActiveFilters = Boolean(query.trim()) || statusFilter !== 'Tous' || sourceFilter !== 'Tous';
  const isFiltering = query !== deferredQuery;

  useEffect(() => {
    if (!canManage) return;

    const pendingItems = dayAppointments.filter((apt) => apt.status === 'Demande' && apt.date && apt.time);
    if (pendingItems.length === 0) {
      setAssignmentOptions({});
      setLoadingAssignmentOptions({});
      return;
    }

    if (backendMode !== 'api' || !token) {
      const nextOptions = Object.fromEntries(pendingItems.map((apt) => [apt.id, mockDoctorOptions]));
      setAssignmentOptions(nextOptions);
      setLoadingAssignmentOptions({});
      return;
    }

    let mounted = true;
    setLoadingAssignmentOptions(Object.fromEntries(pendingItems.map((apt) => [apt.id, true])));

    Promise.all(
      pendingItems.map(async (apt) => {
        try {
          const rows = await djangoApi.listMedecins(apiConfig, {
            date: apt.date,
            time: apt.time,
            exclude_appointment_id: apt.id,
          });
          return [apt.id, mapDoctorOptions(rows)] as const;
        } catch {
          return [apt.id, []] as const;
        }
      }),
    ).then((entries) => {
      if (!mounted) return;
      setAssignmentOptions(Object.fromEntries(entries));
      setLoadingAssignmentOptions(Object.fromEntries(pendingItems.map((apt) => [apt.id, false])));
    });

    return () => {
      mounted = false;
    };
  }, [apiConfig, backendMode, canManage, dayAppointments, token]);

  return (
    <div className="page-shell space-y-6">
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Gestion des rendez-vous</h1>
            <p className="text-sm text-slate-500 font-medium mt-1">
              {canManage
                ? 'Attribuez rapidement chaque demande patient au medecin adequat.'
                : 'Consultez la planification de la journee et ouvrez les dossiers de consultation.'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600">Role: {actorLabel}</span>
              
              <span className="rounded-full border border-violet-100 bg-violet-50 px-2.5 py-1 text-violet-700">Demandes patient: {dayStats.patientRequests}</span>
              <span className="rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-emerald-700">Attribues: {dayStats.assigned}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">
              <CalendarDays size={16} />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-sm font-semibold text-slate-600 focus:outline-none"
                aria-label="Filtrer les rendez-vous par date"
              />
            </label>

            {canManage ? (
              <button
                onClick={() => {
                  setCreating(true);
                  window.setTimeout(() => {
                    setCreating(false);
                    setShowCreateModal(true);
                  }, 180);
                }}
                disabled={creating}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-blue-600 disabled:opacity-60"
              >
                {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                {creating ? 'Ouverture...' : 'Nouveau RDV'}
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Total</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{dayStats.total}</p>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-600">Demandes</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-700">{dayStats.demandes}</p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-600">Confirmes</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">{dayStats.confirmes}</p>
          </div>
          <div className="rounded-2xl border border-teal-100 bg-teal-50/50 p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-teal-600">Termines</p>
            <p className="mt-1 text-2xl font-extrabold text-teal-700">{dayStats.termines}</p>
          </div>
        </div>
        {isFiltering ? (
          <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
            <Loader2 size={13} className="animate-spin" />
            Filtrage en cours...
          </div>
        ) : null}
      </section>

      <section className="surface-card p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Rechercher un rendez-vous"
              placeholder="Rechercher patient, motif, symptomes..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-slate-700 placeholder:text-slate-400"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filtrer les rendez-vous par statut"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
          >
            <option value="Tous">Statut: Tous</option>
            <option value="Demande">Demande</option>
            <option value="Confirme">Confirme</option>
            <option value="Planifie">Planifie</option>
            <option value="Termine">Termine</option>
            <option value="Annule">Annule</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            aria-label="Filtrer les rendez-vous par source"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
          >
            <option value="Tous">Source: Tous</option>
            <option value="patient">Demandes patient</option>
            <option value="staff">Saisie interne</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('Tous');
              setSourceFilter('Tous');
            }}
            aria-label="Reinitialiser les filtres rendez-vous"
            disabled={!hasActiveFilters}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <FilterX size={14} />
            Reinitialiser
          </button>
        </div>
      </section>

      <section className="space-y-4">
        {filteredAppointments.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white/70 p-10 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">
              <CalendarDays size={22} />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Aucun rendez-vous pour ce filtre</h3>
            <p className="mt-1 text-sm text-slate-500">Modifiez les filtres ou creez un nouveau rendez-vous.</p>
          </div>
        ) : (
          filteredAppointments.map((apt) => (
            <article
              key={apt.id}
              className={`rounded-2xl border bg-white p-5 transition-all motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto] ${
                apt.status === 'Demande'
                  ? 'border-amber-200 shadow-sm shadow-amber-100/70'
                  : 'border-slate-200 hover:border-primary/30 hover:shadow-md hover:shadow-slate-200/60'
              }`}
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex gap-4">
                  <div className="w-20 shrink-0 text-center">
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">{apt.time}</p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{apt.date || selectedDate}</p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-900">{apt.patient}</h3>
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${statusTone(apt.status)}`}>
                        {apt.status}
                      </span>
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${sourceTone(apt.source)}`}>
                        {apt.source === 'patient' ? 'Demande patient' : 'Staff'}
                      </span>
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${consultationModeTone(apt.consultationMode)}`}>
                        {apt.consultationMode === 'visio' ? 'Visio' : 'Presentiel'}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-700">{apt.reason}</p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1">
                        <Stethoscope size={12} /> {apt.doctor || 'A attribuer'}
                      </span>
                      <span className="rounded-full bg-slate-50 px-2 py-1">
                        Mode: {apt.consultationMode === 'visio' ? 'Visio' : 'Presentiel'}
                      </span>
                      {apt.source === 'patient' && apt.patientEmail ? (
                        <span className="rounded-full bg-slate-50 px-2 py-1">Contact: {apt.patientEmail}</span>
                      ) : null}
                      <span className={`rounded-full px-2 py-1 ${apt.patientEmail ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {apt.patientEmail ? 'Rappels auto: J-1 + 2h' : 'Rappel email indisponible'}
                      </span>
                      {apt.reminderDaySentAt ? <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">J-1 envoye</span> : null}
                      {apt.reminderTwoHoursSentAt ? <span className="rounded-full bg-indigo-50 px-2 py-1 text-indigo-700">2h envoye</span> : null}
                    </div>

                    {apt.objective || apt.symptoms || apt.concerns ? (
                      <div className="flex flex-wrap gap-2 text-[11px] font-medium text-slate-500">
                        {apt.objective ? <span className="rounded-full bg-slate-50 px-2 py-1">Objectif: {apt.objective}</span> : null}
                        {apt.symptoms ? <span className="rounded-full bg-slate-50 px-2 py-1">Symptomes: {apt.symptoms}</span> : null}
                        {apt.concerns ? <span className="rounded-full bg-slate-50 px-2 py-1">Preoccupations: {apt.concerns}</span> : null}
                      </div>
                    ) : null}

                    {apt.consultationMode === 'visio' ? (
                      <div className="rounded-2xl border border-fuchsia-100 bg-fuchsia-50/60 p-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-fuchsia-700">Salle visio</p>
                            <p className="mt-1 text-xs font-medium text-fuchsia-900">
                              {apt.meetingLink ? 'Le lien de reunion est pret pour ce rendez-vous.' : 'Aucun lien de reunion n a encore ete renseigne.'}
                            </p>
                          </div>
                          {apt.meetingLink ? (
                            <a
                              href={apt.meetingLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-2 rounded-xl border border-fuchsia-200 bg-white px-3 py-2 text-sm font-bold text-fuchsia-700 hover:bg-fuchsia-100"
                            >
                              <ExternalLink size={14} />
                              Ouvrir le lien
                            </a>
                          ) : null}
                        </div>

                        {canManageMeetingLink ? (
                          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                            <label className="flex-1">
                              <span className="sr-only">Lien de reunion visio</span>
                              <div className="flex items-center gap-2 rounded-xl border border-fuchsia-200 bg-white px-3 py-2 text-sm text-slate-700">
                                <Link2 size={14} className="text-fuchsia-500" />
                                <input
                                  type="url"
                                  aria-label="Lien de reunion visio"
                                  placeholder="https://meet.google.com/..."
                                  value={meetingLinkDrafts[apt.id] ?? apt.meetingLink ?? ''}
                                  onChange={(e) =>
                                    setMeetingLinkDrafts((prev) => ({
                                      ...prev,
                                      [apt.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full bg-transparent outline-none placeholder:text-slate-400"
                                />
                              </div>
                            </label>
                            <button
                              type="button"
                              disabled={savingMeetingId === apt.id}
                              onClick={async () => {
                                try {
                                  setSavingMeetingId(apt.id);
                                  const nextLink = (meetingLinkDrafts[apt.id] ?? apt.meetingLink ?? '').trim();
                                  await updateAppointmentMeetingLink(apt.id, nextLink);
                                  pushToast(nextLink ? 'Lien visio enregistre.' : 'Lien visio retire.', 'success');
                                } catch (error) {
                                  pushToast(error instanceof Error ? error.message : 'Enregistrement du lien impossible', 'error');
                                } finally {
                                  setSavingMeetingId(null);
                                }
                              }}
                              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-fuchsia-600 px-4 text-sm font-bold text-white shadow-sm shadow-fuchsia-200 disabled:opacity-60"
                            >
                              {savingMeetingId === apt.id ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                              {savingMeetingId === apt.id ? 'Enregistrement...' : 'Enregistrer le lien'}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col items-stretch gap-2 lg:min-w-[250px]">
                  {canManage && apt.status === 'Demande' ? (
                    <>
                      {assignmentOptions[apt.id]?.length === 0 && !loadingAssignmentOptions[apt.id] ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                          Aucun medecin disponible sur ce creneau.
                        </div>
                      ) : null}
                      <select
                        value={assignment[apt.id] || ''}
                        onChange={(e) => setAssignment((prev) => ({ ...prev, [apt.id]: e.target.value }))}
                        aria-label="Selectionner un medecin"
                        className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700"
                        disabled={Boolean(loadingAssignmentOptions[apt.id]) || assigningId === apt.id || (assignmentOptions[apt.id]?.length === 0 && !loadingAssignmentOptions[apt.id])}
                      >
                        <option value="">
                          {loadingAssignmentOptions[apt.id]
                            ? 'Recherche des medecins disponibles...'
                            : assignmentOptions[apt.id]?.length
                              ? 'Choisir un medecin disponible'
                              : 'Aucun medecin disponible'}
                        </option>
                        {(assignmentOptions[apt.id] || []).map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={async () => {
                          const availableOptions = assignmentOptions[apt.id] || [];
                          const selectedId = assignment[apt.id] || availableOptions[0]?.id || '';
                          if (!selectedId) {
                            pushToast('Aucun medecin disponible pour ce creneau.', 'error');
                            return;
                          }
                          const label = availableOptions.find((d) => d.id === selectedId)?.label || 'Medecin';
                          try {
                            setAssigningId(apt.id);
                            await assignAppointment(apt.id, selectedId, label, 'Planifie');
                            pushToast('Rendez-vous attribue avec succes.', 'success');
                          } catch (error) {
                            pushToast(error instanceof Error ? error.message : 'Attribution impossible', 'error');
                          } finally {
                            setAssigningId(null);
                          }
                        }}
                        disabled={assigningId === apt.id || Boolean(loadingAssignmentOptions[apt.id]) || (assignmentOptions[apt.id]?.length === 0 && !loadingAssignmentOptions[apt.id])}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-sm shadow-primary/20 disabled:opacity-60"
                      >
                        {assigningId === apt.id ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                        {assigningId === apt.id ? 'Attribution...' : 'Attribuer au medecin'}
                      </button>
                    </>
                  ) : (
                    <>
                      {canOpenConsultation && apt.status !== 'Demande' ? (
                        <button
                          disabled={openingPatient === apt.patient}
                          onClick={() => openConsultation(apt.patient)}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          {openingPatient === apt.patient ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
                          {openingPatient === apt.patient ? 'Ouverture...' : 'Ouvrir consultation'}
                        </button>
                      ) : null}

                      {canManage && apt.status !== 'Termine' && apt.status !== 'Annule' ? (
                        <button
                          onClick={() => {
                            void setAppointmentStatus(apt.id, 'Termine');
                            pushToast('Rendez-vous marque comme termine.', 'success');
                          }}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          <CheckCircle2 size={14} />
                          Marquer termine
                        </button>
                      ) : null}

                      {canManage && apt.status !== 'Annule' ? (
                        <button
                          onClick={() => {
                            void setAppointmentStatus(apt.id, 'Annule');
                            pushToast('Rendez-vous annule.', 'info');
                          }}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-sm font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <X size={14} />
                          Annuler
                        </button>
                      ) : null}

                      {canManage ? (
                        <button
                          onClick={() => {
                            void deleteAppointment(apt.id);
                            pushToast('Rendez-vous supprime.', 'info');
                          }}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
                          aria-label={`Supprimer le rendez-vous ${apt.patient}`}
                        >
                          <Trash2 size={14} />
                          Supprimer
                        </button>
                      ) : (
                        <button
                          aria-label={`Options du rendez-vous ${apt.patient}`}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
                        >
                          <MoreVertical size={14} />
                          Options
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md surface-card shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <h3 className="text-base font-extrabold text-slate-900">Nouveau rendez-vous</h3>
              <button onClick={() => setShowCreateModal(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 p-4">
              <select
                value={newDoctorId}
                onChange={(e) => setNewDoctorId(e.target.value)}
                aria-label="Selectionner un medecin"
                className="input"
                disabled={loadingDoctors}
              >
                <option value="">
                  {loadingDoctors
                    ? 'Recherche des medecins disponibles...'
                    : doctorOptions.length
                      ? 'Selectionner un medecin disponible'
                      : 'Aucun medecin disponible'}
                </option>
                {doctorOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>

              <select value={newPatientId} onChange={(e) => setNewPatientId(e.target.value)} aria-label="Selectionner un patient" className="input">
                <option value="">Selectionner un patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">
                  <CalendarDays size={14} />
                  <input value={newDate} onChange={(e) => setNewDate(e.target.value)} type="date" aria-label="Date du rendez-vous" className="w-full bg-transparent" />
                </label>
                <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">
                  <Clock3 size={14} />
                  <input value={newTime} onChange={(e) => setNewTime(e.target.value)} type="time" aria-label="Heure du rendez-vous" className="w-full bg-transparent" />
                </label>
              </div>

              <input value={newReason} onChange={(e) => setNewReason(e.target.value)} aria-label="Motif du rendez-vous" placeholder="Motif" className="input" />

              <select
                value={newConsultationMode}
                onChange={(e) => setNewConsultationMode(e.target.value as 'presentiel' | 'visio')}
                aria-label="Mode de consultation"
                className="input"
              >
                <option value="presentiel">Consultation presentielle</option>
                <option value="visio">Consultation en visio</option>
              </select>

              {newConsultationMode === 'visio' ? (
                <input
                  value={newMeetingLink}
                  onChange={(e) => setNewMeetingLink(e.target.value)}
                  aria-label="Lien de reunion visio"
                  placeholder="Lien de reunion visio (optionnel)"
                  className="input"
                />
              ) : null}

              {canManage && !loadingDoctors && doctorOptions.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                  Aucun medecin n est disponible sur ce creneau. Modifiez la date ou l heure.
                </div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
              <button onClick={() => setShowCreateModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">
                Annuler
              </button>
              <button
                onClick={async () => {
                  if (!newDoctorId || !newPatientId || !newDate || !newTime || !newReason.trim()) {
                    pushToast('Medecin disponible, patient, date, heure et motif requis.', 'error');
                    return;
                  }
                  try {
                    const doctorLabel = doctorOptions.find((d) => d.id === newDoctorId)?.label || '';
                    await addAppointment({
                      doctorId: newDoctorId,
                      doctorName: doctorLabel,
                      patientId: newPatientId,
                      date: newDate,
                      time: newTime,
                      reason: newReason,
                      status: 'Planifie',
                      consultationMode: newConsultationMode,
                      meetingLink: newConsultationMode === 'visio' ? newMeetingLink : undefined,
                    });
                    pushToast('Rendez-vous cree.', 'success');
                    setShowCreateModal(false);
                    setNewReason('');
                    setNewConsultationMode('presentiel');
                    setNewMeetingLink('');
                  } catch (error) {
                    pushToast(error instanceof Error ? error.message : 'Creation RDV impossible', 'error');
                  }
                }}
                disabled={loadingDoctors || doctorOptions.length === 0}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white"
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


