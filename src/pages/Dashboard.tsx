import {
  ArrowRight,
  BrainCircuit,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppData } from '../data/appData';
import { ROUTES } from '../routes';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';

type SecretaryStatusFilter = 'Tous' | 'Demande' | 'Confirme' | 'Planifie' | 'Termine' | 'Annule';
type SecretarySourceFilter = 'Tous' | 'patient' | 'staff';

function statusTone(status: string) {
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

export default function Dashboard() {
  const { patients, appointments, selectPatientByName } = useAppData();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const role = useSessionStore((s) => s.role);

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SecretaryStatusFilter>('Tous');
  const [sourceFilter, setSourceFilter] = useState<SecretarySourceFilter>('Tous');

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
      }),
    [],
  );

  const now = appointments[0];
  const upcoming = appointments.slice(0, 8);
  const completed = appointments.filter((a) => a.status === 'Termine').length;

  const dayAppointments = useMemo(
    () =>
      appointments.filter((apt) => {
        if (!apt.date) return true;
        return apt.date === selectedDate;
      }),
    [appointments, selectedDate],
  );

  const secretaryFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dayAppointments
      .filter((apt) => {
        const matchQuery =
          !q ||
          `${apt.patient} ${apt.doctor || ''} ${apt.reason} ${apt.time} ${apt.objective || ''} ${apt.symptoms || ''} ${apt.concerns || ''}`
            .toLowerCase()
            .includes(q);
        const matchStatus = statusFilter === 'Tous' || apt.status === statusFilter;
        const aptSource = apt.source || 'staff';
        const matchSource = sourceFilter === 'Tous' || aptSource === sourceFilter;
        return matchQuery && matchStatus && matchSource;
      })
      .sort((a, b) => `${a.date || selectedDate} ${a.time}`.localeCompare(`${b.date || selectedDate} ${b.time}`));
  }, [dayAppointments, query, selectedDate, sourceFilter, statusFilter]);

  const secretaryStats = useMemo(() => {
    const total = dayAppointments.length;
    const demandes = dayAppointments.filter((a) => a.status === 'Demande').length;
    const planifies = dayAppointments.filter((a) => a.status === 'Planifie').length;
    const confirmes = dayAppointments.filter((a) => a.status === 'Confirme').length;
    const termines = dayAppointments.filter((a) => a.status === 'Termine').length;
    return { total, demandes, planifies, confirmes, termines };
  }, [dayAppointments]);

  const pendingAssignments = useMemo(
    () => secretaryFiltered.filter((a) => a.status === 'Demande'),
    [secretaryFiltered],
  );

  const quickLinks = useMemo(() => {
    if (role === 'admin') {
      return [
        { to: ROUTES.admin, label: 'Administration', tone: 'bg-amber-100 text-amber-700 hover:bg-amber-200' },
        { to: ROUTES.audit, label: 'Audit', tone: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
        { to: ROUTES.settings, label: 'Parametres', tone: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
      ];
    }
    if (role === 'secretaire') {
      return [
        { to: ROUTES.appointments, label: 'Agenda RDV', tone: 'bg-primary/10 text-primary hover:bg-primary/20' },
        { to: ROUTES.patients, label: 'Patients', tone: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
        { to: ROUTES.addPatient, label: 'Ajouter patient', tone: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' },
      ];
    }
    return [
      { to: ROUTES.patients, label: 'Patients', tone: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
      { to: ROUTES.appointments, label: 'Rendez-vous', tone: 'bg-slate-100 text-slate-700 hover:bg-slate-200' },
      { to: ROUTES.consultation, label: 'Consultation', tone: 'bg-primary/10 text-primary hover:bg-primary/20' },
    ];
  }, [role]);

  const roleTitle = role === 'admin' ? 'Dashboard Administrateur' : role === 'secretaire' ? 'Dashboard Secretaire' : 'Dashboard Medecin';
  const roleSubtitle =
    role === 'admin'
      ? 'Supervision globale, securite et pilotage de l activite.'
      : role === 'secretaire'
      ? 'Pilotage accueil, triage des demandes patient et coordination des medecins.'
      : 'Suivi clinique, consultations et assistance diagnostique IA.';

  const openConsultation = (patientName: string) => {
    if (role === 'admin') {
      navigate(ROUTES.admin);
      return;
    }
    if (role !== 'medecin') {
      navigate(ROUTES.appointments);
      return;
    }
    const found = selectPatientByName(patientName);
    if (!found) {
      pushToast('Ce patient n est pas encore dans les dossiers.', 'error');
      navigate(ROUTES.addPatient);
      return;
    }
    navigate(ROUTES.consultation);
  };

  if (role === 'secretaire') {
    return (
      <div className="page-shell">
        <section className="surface-card p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{roleTitle}</h1>
              <p className="text-sm font-medium text-slate-500 mt-1">{roleSubtitle}</p>
              <p className="text-xs font-semibold text-slate-400 mt-2 capitalize">{todayLabel}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {quickLinks.map((link) => (
                <Link key={link.to} to={link.to} className={`px-3 py-2 rounded-xl text-xs font-bold ${link.tone}`}>
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatCard label="Total jour" value={String(secretaryStats.total)} />
            <StatCard label="Demandes" value={String(secretaryStats.demandes)} tone="amber" />
            <StatCard label="Planifies" value={String(secretaryStats.planifies)} tone="blue" />
            <StatCard label="Confirmes" value={String(secretaryStats.confirmes)} tone="emerald" />
            <StatCard label="Termines" value={String(secretaryStats.termines)} tone="teal" />
          </div>
        </section>

        <section className="surface-card p-3 sm:p-4">
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Rechercher rendez-vous"
                placeholder="Rechercher patient, motif, symptomes..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-slate-700"
              />
            </div>

            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600">
              <CalendarDays size={14} />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Date agenda"
                className="bg-transparent"
              />
            </label>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as SecretaryStatusFilter)}
              aria-label="Filtrer par statut"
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
              onChange={(e) => setSourceFilter(e.target.value as SecretarySourceFilter)}
              aria-label="Filtrer par source"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
            >
              <option value="Tous">Source: Tous</option>
              <option value="patient">Demandes patient</option>
              <option value="staff">Saisie interne</option>
            </select>
          </div>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
          <section className="xl:col-span-2 surface-card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Demandes a attribuer</h3>
              <Link to={ROUTES.appointments} className="text-xs font-bold text-primary hover:underline">
                Ouvrir l agenda complet
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {pendingAssignments.length === 0 ? (
                <p className="text-sm text-slate-500 font-medium">Aucune demande en attente sur cette selection.</p>
              ) : (
                pendingAssignments.map((apt) => (
                  <article key={apt.id} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-extrabold text-slate-900">{apt.patient}</h4>
                          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${statusTone(apt.status)}`}>
                            {apt.status}
                          </span>
                          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${sourceTone(apt.source)}`}>
                            {apt.source === 'patient' ? 'Patient' : 'Staff'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-600">{apt.date || selectedDate} - {apt.time} - {apt.reason}</p>
                      </div>
                      <button
                        onClick={() => navigate(ROUTES.appointments)}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-sm shadow-primary/20"
                      >
                        <ArrowRight size={14} />
                        Attribuer medecin
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <aside className="surface-card p-5 sm:p-6">
            <h3 className="text-lg font-extrabold text-slate-900">Agenda du jour</h3>
            <div className="mt-4 space-y-3">
              {secretaryFiltered.length === 0 ? (
                <p className="text-sm text-slate-500 font-medium">Aucun rendez-vous pour cette date.</p>
              ) : (
                secretaryFiltered.slice(0, 8).map((apt) => (
                  <div key={apt.id} className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900 truncate">{apt.patient}</p>
                      <p className="text-[11px] font-bold text-slate-500">{apt.time}</p>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 truncate">{apt.reason}</p>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{roleTitle}</h1>
            <p className="text-sm font-medium text-slate-500 mt-1">{roleSubtitle}</p>
            <p className="text-xs font-semibold text-slate-400 mt-2 capitalize">{todayLabel}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {quickLinks.map((link) => (
              <Link key={link.to} to={link.to} className={`px-3 py-2 rounded-xl text-xs font-bold ${link.tone}`}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Patients" value={String(patients.length)} tone="blue" icon={<Users size={16} />} />
        <StatCard label="Rendez-vous" value={String(appointments.length)} tone="indigo" icon={<Calendar size={16} />} />
        <StatCard label="Termines" value={String(completed)} tone="teal" icon={<CheckCircle2 size={16} />} />
        <StatCard
          label="Usage IA"
          value={`${Math.min(99, 70 + patients.length * 3)}%`}
          tone="amber"
          icon={<BrainCircuit size={16} />}
        />
      </section>

      <section className="surface-card overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-slate-900">Rendez-vous recents</h3>
          <Link to={ROUTES.appointments} className="text-xs font-bold text-primary hover:underline">Voir agenda</Link>
        </div>
        <div className="p-4 space-y-3">
          {upcoming.length === 0 ? (
            <p className="text-sm font-semibold text-slate-500">Aucun rendez-vous planifie.</p>
          ) : (
            upcoming.map((apt) => (
              <button
                key={apt.id}
                type="button"
                onClick={() => openConsultation(apt.patient)}
                className="w-full text-left rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-slate-900 truncate">{apt.patient}</p>
                  <p className="text-[11px] font-bold text-slate-500">{apt.time}</p>
                </div>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-600 font-semibold">
                  <Clock size={12} />
                  <span>{apt.reason}</span>
                  <span className={`ml-auto rounded-full border px-2 py-0.5 ${statusTone(apt.status)}`}>{apt.status}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </section>

      <section className="surface-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-slate-900">Suivi de performance</p>
            <p className="text-xs font-medium text-slate-500 mt-1">Vue rapide de l activite clinique et administrative.</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
            <TrendingUp size={14} />
            {appointments.length ? Math.round((completed / appointments.length) * 100) : 0}% completion
          </div>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone = 'slate',
  icon,
}: {
  label: string;
  value: string;
  tone?: 'slate' | 'blue' | 'indigo' | 'amber' | 'teal' | 'emerald';
  icon?: ReactNode;
}) {
  const toneClass =
    tone === 'blue'
      ? 'border-blue-100 bg-blue-50/50 text-blue-700'
      : tone === 'indigo'
      ? 'border-indigo-100 bg-indigo-50/50 text-indigo-700'
      : tone === 'amber'
      ? 'border-amber-100 bg-amber-50/50 text-amber-700'
      : tone === 'teal'
      ? 'border-teal-100 bg-teal-50/50 text-teal-700'
      : tone === 'emerald'
      ? 'border-emerald-100 bg-emerald-50/50 text-emerald-700'
      : 'border-slate-200 bg-white text-slate-900';

  return (
    <article className={`rounded-2xl border p-4 ${toneClass}`}>
      <div className="flex items-center gap-2">
        {icon}
        <p className="text-[10px] font-extrabold uppercase tracking-widest">{label}</p>
      </div>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
    </article>
  );
}

