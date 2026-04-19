import { CalendarDays, CheckCircle2, Clock, Mail, MapPin, Phone, Send, Stethoscope } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppData } from '../data/appData';
import { djangoApi } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';

const CONTACT_EMAIL = 'pepemarcelloua@gmail.com';
const CONTACT_PHONE = '+2120631719319';

function buildSlots(startHour = 8, endHour = 18, stepMinutes = 30) {
  const slots: string[] = [];
  for (let hour = startHour; hour < endHour; hour += 1) {
    for (let minute = 0; minute < 60; minute += stepMinutes) {
      const hh = String(hour).padStart(2, '0');
      const mm = String(minute).padStart(2, '0');
      slots.push(`${hh}:${mm}`);
    }
  }
  return slots;
}

function statusChip(status: string) {
  if (status === 'Demande') return 'bg-amber-50 text-amber-700 border border-amber-100';
  if (status === 'Confirme') return 'bg-emerald-50 text-emerald-700 border border-emerald-100';
  if (status === 'Planifie') return 'bg-blue-50 text-blue-700 border border-blue-100';
  if (status === 'Termine') return 'bg-teal-50 text-teal-700 border border-teal-100';
  if (status === 'Annule') return 'bg-rose-50 text-rose-700 border border-rose-100';
  return 'bg-slate-50 text-slate-600 border border-slate-200';
}

export default function PatientPortal() {
  const { appointments, patients, addPatient, requestAppointment } = useAppData();
  const email = useSessionStore((s) => s.email);
  const firstName = useSessionStore((s) => s.firstName);
  const lastName = useSessionStore((s) => s.lastName);
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const { pushToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedTime, setSelectedTime] = useState('');
  const [consultationMode, setConsultationMode] = useState<'presentiel' | 'visio'>('presentiel');
  const [objective, setObjective] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [concerns, setConcerns] = useState('');
  const [formFirstName, setFormFirstName] = useState(firstName);
  const [formLastName, setFormLastName] = useState(lastName);
  const [submitting, setSubmitting] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [apiBusySlots, setApiBusySlots] = useState<string[] | null>(null);

  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: token || undefined,
    }),
    [token],
  );

  const slots = useMemo(() => buildSlots(), []);
  const normalizedEmail = email.trim().toLowerCase();

  const refreshAvailability = useCallback(
    async (dateValue: string) => {
      if (backendMode !== 'api' || !token) {
        setApiBusySlots(null);
        setAvailabilityLoading(false);
        return;
      }
      setAvailabilityLoading(true);
      try {
        const payload = await djangoApi.getAppointmentsAvailability(apiConfig, dateValue);
        const busy = payload.slots.filter((slot) => slot.occupied).map((slot) => slot.time);
        setApiBusySlots(busy);
      } catch {
        setApiBusySlots(null);
      } finally {
        setAvailabilityLoading(false);
      }
    },
    [apiConfig, backendMode, token],
  );

  useEffect(() => {
    void refreshAvailability(selectedDate);
  }, [refreshAvailability, selectedDate]);

  const occupiedSlots = useMemo(() => {
    if (apiBusySlots) return new Set(apiBusySlots);
    const busyStatuses = new Set(['Planifie', 'Confirme', 'Termine', 'Demande']);
    return new Set(
      appointments
        .filter((apt) => (apt.date || selectedDate) === selectedDate && busyStatuses.has(apt.status))
        .map((apt) => apt.time),
    );
  }, [apiBusySlots, appointments, selectedDate]);

  const occupiedCount = occupiedSlots.size;
  const availableCount = Math.max(0, slots.length - occupiedCount);

  const myRequests = useMemo(
    () =>
      [...appointments]
        .filter(
          (apt) =>
            apt.requestedBy?.toLowerCase() === normalizedEmail || apt.patientEmail?.toLowerCase() === normalizedEmail,
        )
        .sort((a, b) => `${b.date || ''} ${b.time}`.localeCompare(`${a.date || ''} ${a.time}`)),
    [appointments, normalizedEmail],
  );

  const displayName = `${formFirstName} ${formLastName}`.trim() || email.split('@')[0] || 'Patient';

  const ensureMockPatientRecord = async () => {
    const existing = patients.find((p) => p.email?.toLowerCase() === normalizedEmail);
    if (existing) return existing;
    return addPatient({
      firstName: formFirstName.trim() || 'Patient',
      lastName: formLastName.trim() || 'MedPredict',
      email: normalizedEmail,
    });
  };

  const handleRequest = async () => {
    if (!selectedTime) {
      pushToast('Selectionnez un creneau horaire.', 'error');
      return;
    }
    if (!objective.trim()) {
      pushToast('Precisez l objectif du rendez-vous.', 'error');
      return;
    }
    if (!formFirstName.trim() || !formLastName.trim()) {
      pushToast('Indiquez votre prenom et nom.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let patientId: string | undefined;
      if (backendMode !== 'api') {
        const patient = await ensureMockPatientRecord();
        patientId = patient.id;
      }

      if (formFirstName.trim() !== firstName.trim() || formLastName.trim() !== lastName.trim()) {
        updateProfile({ firstName: formFirstName, lastName: formLastName });
      }

      await requestAppointment({
        patientId,
        patientName: displayName,
        email: normalizedEmail,
        date: selectedDate,
        time: selectedTime,
        objective,
        symptoms: symptoms.trim() || undefined,
        concerns: concerns.trim() || undefined,
        consultationMode,
      });

      await refreshAvailability(selectedDate);

      pushToast('Demande envoyee. Le secretaire confirmera le medecin.', 'success');
      setObjective('');
      setSymptoms('');
      setConcerns('');
      setSelectedTime('');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Demande impossible', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-sky-50 p-6 sm:p-8"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 bottom-0 size-40 rounded-full bg-sky-100 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-primary/10 p-3 text-primary">
                <Stethoscope size={26} />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">Hopital MedPredict</h2>
                <p className="text-sm font-medium text-slate-500">Clinique intelligente de Conakry</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Bienvenue {displayName}. Choisissez un creneau disponible, indiquez votre objectif de consultation,
              vos symptomes et vos preoccupations. Le secretariat vous assigne ensuite au medecin adequat.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:w-[380px]">
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Disponibles</p>
              <p className="mt-2 text-2xl font-extrabold text-emerald-600">{availableCount}</p>
              <p className="text-xs font-medium text-slate-500">Creneaux du jour</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Occupes</p>
              <p className="mt-2 text-2xl font-extrabold text-rose-600">{occupiedCount}</p>
              <p className="text-xs font-medium text-slate-500">Creneaux reserves</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 sm:col-span-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Contact rapide</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
                <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-1.5 hover:text-primary">
                  <Mail size={14} /> {CONTACT_EMAIL}
                </a>
                <a href={`tel:${CONTACT_PHONE}`} className="inline-flex items-center gap-1.5 hover:text-primary">
                  <Phone size={14} /> +212 0631719319
                </a>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="grid gap-6 lg:grid-cols-[1.45fr,0.55fr]">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.04 }}
          className="surface-card p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">Choisir un creneau</h3>
              <p className="text-sm text-slate-500">Selectionnez une date puis un horaire libre.</p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">
              <CalendarDays size={16} />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Date du rendez-vous"
                className="bg-transparent text-sm font-semibold text-slate-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
              <span className="size-2 rounded-full bg-emerald-500" /> Disponible
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">
              <span className="size-2 rounded-full bg-rose-500" /> Occupe
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-primary">
              <span className="size-2 rounded-full bg-primary" /> Selectionne
            </span>
            {availabilityLoading ? <span className="text-slate-400">Mise a jour des disponibilites...</span> : null}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {slots.map((slot, idx) => {
              const occupied = occupiedSlots.has(slot);
              const selected = selectedTime === slot;
              return (
                <motion.button
                  key={slot}
                  type="button"
                  disabled={occupied}
                  onClick={() => setSelectedTime(slot)}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14, delay: idx * 0.004 }}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                    occupied
                      ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                      : selected
                        ? 'border-primary bg-primary/10 text-primary shadow-sm shadow-primary/10'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-primary/50 hover:-translate-y-[1px]'
                  }`}
                >
                  {slot}
                  <span className="block text-[10px] font-semibold">
                    {occupied ? 'Occupe' : selected ? 'Selectionne' : 'Disponible'}
                  </span>
                </motion.button>
              );
            })}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Prenom</label>
              <input value={formFirstName} onChange={(e) => setFormFirstName(e.target.value)} className="input" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Nom</label>
              <input value={formLastName} onChange={(e) => setFormLastName(e.target.value)} className="input" />
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Mode de consultation</label>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setConsultationMode('presentiel')}
                  className={`rounded-xl border px-4 py-3 text-sm font-bold transition-all ${
                    consultationMode === 'presentiel'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Consultation a l hopital
                </button>
                <button
                  type="button"
                  onClick={() => setConsultationMode('visio')}
                  className={`rounded-xl border px-4 py-3 text-sm font-bold transition-all ${
                    consultationMode === 'visio'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Consultation en visio
                </button>
              </div>
              <p className="text-xs font-medium text-slate-500">
                {consultationMode === 'visio'
                  ? 'Le secretariat confirmera ce rendez-vous en visio et vous communiquera les informations de connexion.'
                  : 'Le rendez-vous sera prepare comme consultation presentielle a l hopital.'}
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Objectif du rendez-vous</label>
              <input value={objective} onChange={(e) => setObjective(e.target.value)} className="input" placeholder="Ex: controle general, douleurs thoraciques" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Symptomes</label>
              <textarea value={symptoms} onChange={(e) => setSymptoms(e.target.value)} className="input min-h-[90px]" placeholder="Ex: fievre, toux, fatigue" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Preoccupations</label>
              <textarea value={concerns} onChange={(e) => setConcerns(e.target.value)} className="input min-h-[90px]" placeholder="Questions ou antecedents importants" />
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequest}
            disabled={submitting}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-primary/20 disabled:opacity-60"
          >
            <Send size={16} />
            {submitting ? 'Envoi...' : 'Envoyer la demande'}
          </button>
        </motion.section>

        <motion.aside
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.08 }}
          className="space-y-6"
        >
          <div className="surface-card p-6">
            <h4 className="text-sm font-extrabold text-slate-900">Informations pratiques</h4>
            <div className="mt-3 space-y-3 text-xs font-semibold text-slate-600">
              <p className="flex items-center gap-2"><MapPin size={14} /> Conakry, prise en charge sur rendez-vous</p>
              <p className="flex items-center gap-2"><Clock size={14} /> Horaires d accueil: 08:00 - 18:00</p>
              <p className="flex items-start gap-2"><CheckCircle2 size={14} className="mt-0.5 text-emerald-500" /> Le secretariat confirme ensuite le praticien disponible pour votre creneau.</p>
            </div>
          </div>
        </motion.aside>
      </div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.12 }}
        className="surface-card p-6 sm:p-8"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold text-slate-900">Mes demandes</h3>
          <span className="text-xs font-semibold text-slate-500">{myRequests.length} demande(s)</span>
        </div>

        <div className="mt-4 space-y-3">
          {myRequests.length === 0 ? (
            <p className="text-sm text-slate-500">Aucune demande enregistree pour le moment.</p>
          ) : (
            myRequests.map((apt) => (
              <div key={apt.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-extrabold text-slate-900">{apt.date || selectedDate} - {apt.time}</p>
                  <p className="text-xs font-medium text-slate-500">{apt.reason}</p>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                    Mode: {apt.consultationMode === 'visio' ? 'Visio' : 'Presentiel'}
                  </p>
                  {apt.consultationMode === 'visio' ? (
                    apt.meetingLink ? (
                      <a
                        href={apt.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-2 rounded-xl border border-fuchsia-200 bg-fuchsia-50 px-3 py-2 text-[11px] font-bold text-fuchsia-700 hover:bg-fuchsia-100"
                      >
                        Rejoindre la consultation en visio
                      </a>
                    ) : (
                      <p className="mt-1 text-[11px] font-semibold text-slate-500">
                        Le lien de visio vous sera communique des qu il sera prepare.
                      </p>
                    )
                  ) : null}
                  {apt.doctor && apt.doctor !== 'A attribuer' ? (
                    <p className="mt-1 text-[11px] font-semibold text-slate-500">Medecin assigne: {apt.doctor}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${statusChip(apt.status)}`}>
                    {apt.status}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">{apt.doctor || 'A attribuer'}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </motion.section>
    </div>
  );
}
