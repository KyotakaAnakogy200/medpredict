import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  exportAppStateJson,
  exportEncryptedAppState,
  importAppStateJson,
  importEncryptedAppState,
  isEncryptedBackup,
  initialState,
  loadAppState,
  loadSelectedPatientId,
  resetAppState,
  saveSelectedPatientId,
  saveAppState,
  type AppState,
  type Appointment,
  type AuditEntry,
  type ChatMessage,
  type Conversation,
  type Patient,
  type PendingOp,
} from '../services/mockApi';
import { djangoApi } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';

type CreatePatientInput = {
  firstName: string;
  lastName: string;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  blood?: string;
  sex?: string;
  allergies?: string;
  history?: string;
  hospitalizations?: string;
  labResults?: string;
};

type UpdatePatientInput = Partial<Omit<Patient, 'id'>>;
type CreateAppointmentInput = {
  patientId: string;
  doctorId?: string;
  doctorName?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  reason: string;
  status?: Appointment['status'];
  objective?: string;
  symptoms?: string;
  concerns?: string;
  requestedBy?: string;
  consultationMode?: Appointment['consultationMode'];
  meetingLink?: string;
};

type RequestAppointmentInput = {
  patientId?: string;
  patientName?: string;
  email: string;
  date: string;
  time: string;
  objective: string;
  symptoms?: string;
  concerns?: string;
  consultationMode?: Appointment['consultationMode'];
};

type AppDataContextType = {
  patients: Patient[];
  selectedPatient: Patient | null;
  appointments: Appointment[];
  refreshAppointments: () => Promise<void>;
  conversations: Conversation[];
  messages: ChatMessage[];
  auditLogs: AuditEntry[];
  pendingOps: PendingOp[];
  readOnlyMode: boolean;
  isHydrating: boolean;
  invalidImportAttempts: number;
  selectPatient: (id: string) => void;
  selectPatientByName: (name: string) => boolean;
  addPatient: (input: CreatePatientInput) => Promise<Patient>;
  updatePatient: (id: string, input: UpdatePatientInput) => Promise<void>;
  deleteManyPatients: (ids: string[]) => Promise<void>;
  restorePatients: (items: Patient[]) => Promise<void>;
  setManyPatientStatus: (ids: string[], status: 'Actif' | 'Inactif') => Promise<void>;
  addAppointment: (input: CreateAppointmentInput) => Promise<void>;
  requestAppointment: (input: RequestAppointmentInput) => Promise<void>;
  assignAppointment: (id: number, doctorId: string, doctorName: string, status?: Appointment['status']) => Promise<void>;
  setAppointmentStatus: (id: number, status: Appointment['status']) => Promise<void>;
  updateAppointmentMeetingLink: (id: number, meetingLink: string) => Promise<void>;
  deleteAppointment: (id: number) => Promise<void>;
  sendMessage: (conversationId: number, text: string) => Promise<void>;
  replayNextPendingOp: () => Promise<PendingOp | null>;
  replayPendingOps: () => Promise<number>;
  clearPendingOps: () => Promise<void>;
  exportData: () => string;
  exportEncryptedData: (password: string) => Promise<string>;
  importData: (rawJson: string, password?: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  resetData: () => Promise<void>;
  disableReadOnlyMode: () => Promise<void>;
};

const AppDataContext = createContext<AppDataContextType | null>(null);
const tones: Patient['tone'][] = ['blue', 'amber', 'violet', 'teal', 'indigo'];

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeInitials(firstName: string, lastName: string) {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}

function generatePatientId(existingCount: number) {
  return `#MP-${(90000 + existingCount * 37).toString().slice(0, 5)}`;
}

function nowAsHHMM() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function nowIso() {
  return new Date().toISOString();
}

function pad2(value: number) {
  return String(value).padStart(2, '0');
}

function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatLocalTime(date: Date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function apiCacheKey(scope?: string) {
  const safeScope = (scope || 'default').replace(/\s+/g, '_');
  return `medpredict.api.cache.${safeScope}`;
}

function loadApiCache(scope?: string): { patients: Patient[]; appointments: Appointment[] } | null {
  try {
    const raw = localStorage.getItem(apiCacheKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { patients?: Patient[]; appointments?: Appointment[] };
    if (!parsed || (!parsed.patients && !parsed.appointments)) return null;
    return {
      patients: Array.isArray(parsed.patients) ? parsed.patients : [],
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
    };
  } catch {
    return null;
  }
}

function saveApiCache(scope: string | undefined, payload: { patients: Patient[]; appointments: Appointment[] }) {
  try {
    localStorage.setItem(apiCacheKey(scope), JSON.stringify(payload));
  } catch {
    // ignore storage failures
  }
}

async function safeApi<T>(promise: Promise<T>) {
  try {
    const data = await promise;
    return { ok: true as const, data };
  } catch (error) {
    console.warn('API hydration error:', error);
    return { ok: false as const, error };
  }
}

function fromApiStatus(value: string): 'Actif' | 'Inactif' {
  return value === 'Actif' || value === 'Inactif' ? value : 'Actif';
}

const emptyRemoteState: AppState = {
  ...initialState,
  patients: [],
  appointments: [],
};

function sortAppointments(items: Appointment[]) {
  return [...items].sort((a, b) => `${b.date || ''} ${b.time}`.localeCompare(`${a.date || ''} ${a.time}`));
}

function fromApiPatient(raw: any, idx: number): Patient {
  const firstName = String(raw?.first_name || '').trim();
  const lastName = String(raw?.last_name || '').trim();
  const fullName = `${firstName} ${lastName}`.trim() || String(raw?.full_name || raw?.patient_id || 'Patient');
  const status = raw?.is_active === false ? 'Inactif' : 'Actif';
  const initials = makeInitials(firstName || fullName.split(' ')[0] || 'P', lastName || fullName.split(' ')[1] || 'P');
  return {
    id: String(raw?.id ?? raw?.patient_id ?? uid('p')),
    name: fullName,
    status: fromApiStatus(status),
    phone: String(raw?.phone || '-'),
    blood: String(raw?.blood_group || 'N/A'),
    initials,
    tone: tones[idx % tones.length],
    email: raw?.email || undefined,
    dateOfBirth: raw?.date_of_birth || undefined,
    sex: raw?.sex || undefined,
    allergies: raw?.allergies || undefined,
    history: raw?.history || undefined,
    hospitalizations: raw?.hospitalizations || undefined,
    labResults: raw?.lab_results || undefined,
  };
}

function toApiPatientPayload(
  input: CreatePatientInput | UpdatePatientInput | Record<string, unknown>,
  mode: 'create' | 'update' = 'create',
): Record<string, unknown> {
  const rawName = String((input as any).name || '').trim();
  const split = rawName ? rawName.split(' ') : [];
  const firstName = String((input as any).firstName || split[0] || '').trim();
  const lastName = String((input as any).lastName || split.slice(1).join(' ') || '').trim();
  if (mode === 'create') {
    return {
      first_name: firstName,
      last_name: lastName,
      email: (input as any).email || '',
      phone: (input as any).phone || '',
      date_of_birth: (input as any).dateOfBirth || null,
      blood_group: (input as any).blood || '',
      allergies: (input as any).allergies || '',
      history: (input as any).history || '',
      hospitalizations: (input as any).hospitalizations || '',
      lab_results: (input as any).labResults || '',
      is_active: (input as any).status ? (input as any).status === 'Actif' : true,
    };
  }

  const payload: Record<string, unknown> = {};
  if ((input as any).name !== undefined || (input as any).firstName !== undefined) payload.first_name = firstName;
  if ((input as any).name !== undefined || (input as any).lastName !== undefined) payload.last_name = lastName;
  if ((input as any).email !== undefined) payload.email = (input as any).email || '';
  if ((input as any).phone !== undefined) payload.phone = (input as any).phone || '';
  if ((input as any).dateOfBirth !== undefined) payload.date_of_birth = (input as any).dateOfBirth || null;
  if ((input as any).blood !== undefined) payload.blood_group = (input as any).blood || '';
  if ((input as any).allergies !== undefined) payload.allergies = (input as any).allergies || '';
  if ((input as any).history !== undefined) payload.history = (input as any).history || '';
  if ((input as any).hospitalizations !== undefined) payload.hospitalizations = (input as any).hospitalizations || '';
  if ((input as any).labResults !== undefined) payload.lab_results = (input as any).labResults || '';
  if ((input as any).status !== undefined) payload.is_active = (input as any).status === 'Actif';
  if ((input as any).is_active !== undefined) payload.is_active = Boolean((input as any).is_active);
  return payload;
}

function splitName(fullName?: string): { firstName: string; lastName: string } {
  const value = String(fullName || '').trim();
  if (!value) return { firstName: '', lastName: '' };
  const parts = value.split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || '' };
}

function fromApiAppointment(raw: any): Appointment {
  const startsAt = String(raw?.starts_at || '');
  let hhmm = startsAt.includes('T') ? startsAt.split('T')[1]?.slice(0, 5) : startsAt.slice(0, 5);
  let date = startsAt.includes('T') ? startsAt.split('T')[0] : startsAt.slice(0, 10);
  if (startsAt) {
    const localStart = new Date(startsAt);
    if (!Number.isNaN(localStart.getTime())) {
      hhmm = formatLocalTime(localStart);
      date = formatLocalDate(localStart);
    }
  }
  const apiStatus = String(raw?.status || '').toLowerCase();
  const source: 'patient' | 'staff' =
    String(raw?.source || '').toLowerCase() === 'patient' || String(raw?.requested_by_email || '').trim()
      ? 'patient'
      : 'staff';
  const patientRawValue = raw?.patient_name ?? raw?.patient ?? 'Patient';
  const patientRaw = patientRawValue === null || patientRawValue === undefined ? 'Patient' : String(patientRawValue);
  const patientLabel = patientRaw.includes(' - ') ? patientRaw.split(' - ').slice(1).join(' - ').trim() || patientRaw : patientRaw;
  const doctorValue = raw?.doctor_name ?? raw?.doctor;
  let doctorRaw = doctorValue === null || doctorValue === undefined ? '' : String(doctorValue).trim();
  if (doctorRaw.toLowerCase() === 'null' || doctorRaw.toLowerCase() === 'none') doctorRaw = '';

  let status: Appointment['status'] = 'Planifie';
  if (apiStatus === 'demande') status = 'Demande';
  else if (apiStatus === 'confirme') status = 'Confirme';
  else if (apiStatus === 'termine') status = 'Termine';
  else if (apiStatus === 'annule') status = 'Annule';

  if (status === 'Planifie' && source === 'patient' && !doctorRaw) {
    status = 'Demande';
  }

  const objective = String(raw?.reason || '').trim();
  const symptoms = String(raw?.patient_symptoms || raw?.symptoms || '').trim() || undefined;
  const concerns = String(raw?.patient_concerns || raw?.concerns || '').trim() || undefined;
  const requester = String(raw?.requested_by_email || '').trim() || undefined;
  const patientEmail = String(raw?.patient_email || raw?.requested_by_email || '').trim() || undefined;
  const consultationMode =
    String(raw?.consultation_mode || '').toLowerCase() === 'visio' ? 'visio' : 'presentiel';
  const meetingLink = String(raw?.meeting_link || '').trim() || undefined;
  const reminderDaySentAt = String(raw?.reminder_day_sent_at || '').trim() || undefined;
  const reminderTwoHoursSentAt = String(raw?.reminder_two_hours_sent_at || '').trim() || undefined;

  return {
    id: Number(raw?.id || 0),
    date: date || undefined,
    time: hhmm || '00:00',
    patient: patientLabel,
    patientEmail,
    doctor: doctorRaw || (source === 'patient' ? 'A attribuer' : 'Medecin non assigne'),
    reason: objective,
    status,
    initials: patientLabel
      .split(' ')
      .filter(Boolean)
      .map((w: string) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
    objective,
    symptoms,
    concerns,
    requestedBy: requester,
    source,
    consultationMode,
    meetingLink,
    reminderDaySentAt,
    reminderTwoHoursSentAt,
  };
}

function toApiAppointmentStatus(status: Appointment['status']): string {
  if (status === 'Confirme') return 'confirme';
  if (status === 'Termine') return 'termine';
  if (status === 'Annule') return 'annule';
  if (status === 'Demande') return 'demande';
  return 'planifie';
}

export function AppDataProvider({ children, storageScope }: { children: ReactNode; storageScope?: string }) {
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const authenticated = useSessionStore((s) => s.authenticated);
  const role = useSessionStore((s) => s.role);
  const [state, setState] = useState<AppState>(initialState);
  const [loaded, setLoaded] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialState.patients[0]?.id || null);
  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: token || undefined,
    }),
    [token],
  );

  const refreshAppointments = useCallback(async () => {
    if (backendMode !== "api" || !token) return;
    const raw = role === "patient"
      ? await djangoApi.listPatientAppointments(apiConfig)
      : await djangoApi.listAppointments(apiConfig);
    const appointments = sortAppointments((raw as any[]).map((a) => fromApiAppointment(a)));
    setState((prev) => ({ ...prev, appointments }));
  }, [apiConfig, backendMode, role, token]);

  const withAudit = (draft: AppState, action: string, target?: string, details?: string) => {
    const audit: AuditEntry = {
      id: uid('audit'),
      at: nowIso(),
      actor: storageScope || 'local',
      action,
      target,
      details,
    };
    const next = { ...draft, auditLogs: [audit, ...draft.auditLogs].slice(0, 300) };
    if (!navigator.onLine && action !== 'sync_queue' && action !== 'replay_op') {
      const op: PendingOp = { id: uid('op'), at: nowIso(), action, target, details };
      next.pendingOps = [op, ...next.pendingOps].slice(0, 200);
    }
    return next;
  };

  useEffect(() => {
    let mounted = true;

    if (!authenticated) {
      setState(backendMode === 'api' ? emptyRemoteState : initialState);
      setSelectedPatientId(null);
      setLoaded(true);
      return () => {
        mounted = false;
      };
    }

    // Avoid expensive/unauthorized API hydration before login.
    if (backendMode === 'api' && !token) {
      setState(emptyRemoteState);
      setSelectedPatientId(null);
      setLoaded(true);
      return () => {
        mounted = false;
      };
    }

    if (backendMode === 'api') {
      const cached = loadApiCache(storageScope);
      if (cached && (cached.patients.length || cached.appointments.length)) {
        setState((prev) => ({
          ...prev,
          patients: cached.patients.length ? cached.patients : prev.patients,
          appointments: cached.appointments.length ? cached.appointments : prev.appointments,
        }));
      } else {
        setState(emptyRemoteState);
      }

      if (role === 'patient') {
        Promise.all([
          safeApi(djangoApi.getMyPatientProfile(apiConfig)),
          safeApi(djangoApi.listPatientAppointments(apiConfig)),
          loadSelectedPatientId(storageScope),
        ]).then(([apiPatientResult, apiAppointmentsResult, selectedId]) => {
          if (!mounted) return;
          const nextPatients =
            apiPatientResult.ok && apiPatientResult.data
              ? [fromApiPatient(apiPatientResult.data, 0)]
              : null;
          const nextAppointments = apiAppointmentsResult.ok
            ? sortAppointments((apiAppointmentsResult.data as any[]).map((a) => fromApiAppointment(a)))
            : null;
          setState((prev) => ({
            ...prev,
            patients: nextPatients ?? prev.patients,
            appointments: nextAppointments ?? prev.appointments,
          }));
          if (nextPatients) {
            const validSelectedId =
              selectedId && nextPatients.some((p) => p.id === selectedId) ? selectedId : nextPatients[0]?.id || null;
            setSelectedPatientId(validSelectedId);
          }
          setLoaded(true);
        });
      } else {
        Promise.all([
          safeApi(djangoApi.listPatients(apiConfig)),
          safeApi(djangoApi.listAppointments(apiConfig)),
          loadSelectedPatientId(storageScope),
        ]).then(([apiPatientsResult, apiAppointmentsResult, selectedId]) => {
          if (!mounted) return;
          const nextPatients = apiPatientsResult.ok
            ? (apiPatientsResult.data as any[]).map((p, idx) => fromApiPatient(p, idx))
            : null;
          const nextAppointments = apiAppointmentsResult.ok
            ? sortAppointments((apiAppointmentsResult.data as any[]).map((a) => fromApiAppointment(a)))
            : null;
          setState((prev) => ({
            ...prev,
            patients: nextPatients ?? prev.patients,
            appointments: nextAppointments ?? prev.appointments,
          }));
          if (nextPatients) {
            const validSelectedId =
              selectedId && nextPatients.some((p) => p.id === selectedId) ? selectedId : nextPatients[0]?.id || null;
            setSelectedPatientId(validSelectedId);
          }
          setLoaded(true);
        });
      }
    } else {
      Promise.all([loadAppState(storageScope), loadSelectedPatientId(storageScope)]).then(([data, selectedId]) => {
        if (!mounted) return;
        setState(data);
        setSelectedPatientId(selectedId || data.patients[0]?.id || null);
        setLoaded(true);
      });
    }
    return () => {
      mounted = false;
    };
  }, [apiConfig, authenticated, backendMode, role, storageScope, token]);

  useEffect(() => {
    if (state.patients.length === 0) {
      setSelectedPatientId(null);
      return;
    }
    if (!selectedPatientId || !state.patients.some((p) => p.id === selectedPatientId)) {
      setSelectedPatientId(state.patients[0].id);
    }
  }, [selectedPatientId, state.patients]);

  const selectedPatient = useMemo(
    () => state.patients.find((p) => p.id === selectedPatientId) || state.patients[0] || null,
    [selectedPatientId, state.patients],
  );

  useEffect(() => {
    if (!loaded) return;
    saveAppState(state, storageScope);
  }, [loaded, state, storageScope]);

  useEffect(() => {
    if (!loaded || backendMode !== 'api') return;
    saveApiCache(storageScope, { patients: state.patients, appointments: state.appointments });
  }, [backendMode, loaded, state.appointments, state.patients, storageScope]);

  useEffect(() => {
    if (!loaded) return;
    void saveSelectedPatientId(selectedPatientId || null, storageScope);
  }, [loaded, selectedPatientId, storageScope]);

  useEffect(() => {
    const onOnline = () => {
      setState((prev) => {
        if (prev.pendingOps.length === 0) return prev;
        const replayAudits: AuditEntry[] = prev.pendingOps.map((op) => ({
          id: uid('audit'),
          at: nowIso(),
          actor: storageScope || 'local',
          action: 'replay_op',
          target: op.target,
          details: op.action,
        }));
        const syncAudit: AuditEntry = {
          id: uid('audit'),
          at: nowIso(),
          actor: storageScope || 'local',
          action: 'sync_queue',
          details: `${prev.pendingOps.length} operation(s) replayed`,
        };
        return {
          ...prev,
          pendingOps: [],
          auditLogs: [syncAudit, ...replayAudits, ...prev.auditLogs].slice(0, 300),
        };
      });
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [storageScope]);

  const value = useMemo<AppDataContextType>(
    () => ({
      patients: state.patients,
      selectedPatient,
      appointments: state.appointments,
      refreshAppointments,
      conversations: state.conversations,
      messages: state.messages,
      auditLogs: state.auditLogs,
      pendingOps: state.pendingOps,
      readOnlyMode: state.system.readOnlyMode,
      isHydrating: !loaded,
      invalidImportAttempts: state.system.invalidImportAttempts,
      selectPatient: (id) => setSelectedPatientId(id),
      selectPatientByName: (name) => {
        const normalized = name.trim().toLowerCase();
        if (!normalized) return false;
        const match =
          state.patients.find((p) => p.name.toLowerCase() === normalized) ||
          state.patients.find((p) => p.name.toLowerCase().includes(normalized) || normalized.includes(p.name.toLowerCase()));
        if (!match) return false;
        setSelectedPatientId(match.id);
        return true;
      },
      addPatient: async (input) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          const created = await djangoApi.createPatient(apiConfig, toApiPatientPayload(input, 'create'));
          const mapped = fromApiPatient(created as any, 0);
          setState((prev) =>
            withAudit(
              { ...prev, patients: [mapped, ...prev.patients.filter((p) => p.id !== mapped.id)] },
              'patient_create',
              mapped.id,
              mapped.name,
            ),
          );
          return mapped;
        }
        const firstName = input.firstName.trim();
        const lastName = input.lastName.trim();
        const newPatient: Patient = {
          id: generatePatientId(state.patients.length + 1),
          name: `${firstName} ${lastName}`.trim(),
          status: 'Actif',
          phone: input.phone?.trim() || '-',
          blood: input.blood?.trim() || 'N/A',
          initials: makeInitials(firstName || 'N', lastName || 'P'),
          tone: tones[state.patients.length % tones.length],
          email: input.email?.trim(),
          dateOfBirth: input.dateOfBirth,
          sex: input.sex,
          allergies: input.allergies?.trim(),
          history: input.history?.trim(),
          hospitalizations: input.hospitalizations?.trim(),
          labResults: input.labResults?.trim(),
        };
        setState((prev) => withAudit({ ...prev, patients: [newPatient, ...prev.patients] }, 'patient_create', newPatient.id, newPatient.name));
        return newPatient;
      },
      updatePatient: async (id, input) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          const payload = { ...input } as Record<string, unknown>;
          if (input.name && !('firstName' in (input as object)) && !('lastName' in (input as object))) {
            const { firstName, lastName } = splitName(input.name);
            payload.firstName = firstName;
            payload.lastName = lastName;
          }
          const updatedRaw = await djangoApi.updatePatient(apiConfig, id, toApiPatientPayload(payload as any, 'update'));
          const mapped = fromApiPatient(updatedRaw as any, 0);
          setState((prev) =>
            withAudit(
              { ...prev, patients: prev.patients.map((p) => (p.id === id ? { ...mapped, tone: p.tone } : p)) },
              'patient_update',
              id,
            ),
          );
          return;
        }
        setState((prev) => {
          const updated = prev.patients.map((p) => {
            if (p.id !== id) return p;
            const next = { ...p, ...input };
            if (input.name) {
              const parts = input.name.trim().split(' ');
              next.initials = makeInitials(parts[0] || p.initials[0], parts[1] || p.initials[1] || parts[0] || 'P');
            }
            return next;
          });
          return withAudit({ ...prev, patients: updated }, 'patient_update', id);
        });
      },
      deleteManyPatients: async (ids) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          await Promise.all(ids.map((id) => djangoApi.deletePatient(apiConfig, id)));
        }
        const setIds = new Set(ids);
        setState((prev) => withAudit({ ...prev, patients: prev.patients.filter((p) => !setIds.has(p.id)) }, 'patient_delete_many', ids.join(','), `${ids.length} items`));
      },
      restorePatients: async (items) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (items.length === 0) return;
        setState((prev) => {
          const existingIds = new Set(prev.patients.map((p) => p.id));
          const toAdd = items.filter((p) => !existingIds.has(p.id));
          return withAudit({ ...prev, patients: [...toAdd, ...prev.patients] }, 'patient_restore', undefined, `${toAdd.length} items`);
        });
      },
      setManyPatientStatus: async (ids, status) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          await Promise.all(
            ids.map((id) =>
              djangoApi.updatePatient(apiConfig, id, {
                is_active: status === 'Actif',
              }),
            ),
          );
        }
        const setIds = new Set(ids);
        setState((prev) =>
          withAudit(
            { ...prev, patients: prev.patients.map((p) => (setIds.has(p.id) ? { ...p, status } : p)) },
            'patient_status_many',
            ids.join(','),
            status,
          ),
        );
      },
      addAppointment: async (input) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        const patient = state.patients.find((p) => p.id === input.patientId);
        if (!patient) return Promise.reject(new Error('Patient introuvable.'));
        if (!input.date || !input.time || !input.reason.trim() || !String(input.doctorId || '').trim()) {
          return Promise.reject(new Error('Patient, medecin, date, heure et motif requis.'));
        }

        if (backendMode === 'api') {
          const patientPk = Number(input.patientId);
          const doctorPk = Number(input.doctorId);
          if (!Number.isInteger(patientPk) || patientPk <= 0) {
            return Promise.reject(new Error('Patient invalide pour la base API. Rechargez la liste des patients.'));
          }
          if (!Number.isInteger(doctorPk) || doctorPk <= 0) {
            return Promise.reject(new Error('Medecin invalide pour la base API. Rechargez la liste des medecins.'));
          }
          const start = new Date(`${input.date}T${input.time}:00`);
          const startsAt = start.toISOString();
          const [h, m] = input.time.split(':').map((n) => Number(n));
          const end = new Date(`${input.date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
          end.setMinutes(end.getMinutes() + 30);
          const endsAt = end.toISOString();
          const raw = await djangoApi.createAppointment(apiConfig, {
            patient: patientPk,
            doctor: doctorPk,
            starts_at: startsAt,
            ends_at: endsAt,
            reason: input.reason.trim(),
            status: toApiAppointmentStatus(input.status || 'Planifie'),
            consultation_mode: input.consultationMode || 'presentiel',
            meeting_link: input.meetingLink || '',
          });
          const mapped = fromApiAppointment(raw as any);
          setState((prev) =>
            withAudit(
              { ...prev, appointments: sortAppointments([mapped, ...prev.appointments.filter((item) => item.id !== mapped.id)]) },
              'appointment_create',
              String(mapped.id),
              mapped.patient,
            ),
          );
          try {
            await refreshAppointments();
          } catch {
            // keep optimistic local state if resync fails temporarily
          }
          return;
        }

        const created: Appointment = {
          id: Date.now(),
          date: input.date,
          time: input.time,
          patient: patient.name,
          patientEmail: patient.email,
          doctor: input.doctorName || 'Dr. Fatoumata Sylla',
          reason: input.reason.trim(),
          status: input.status || 'Planifie',
          initials: patient.initials,
          objective: input.objective,
          symptoms: input.symptoms,
          concerns: input.concerns,
          requestedBy: input.requestedBy,
          source: input.requestedBy ? 'patient' : 'staff',
          consultationMode: input.consultationMode || 'presentiel',
          meetingLink: input.meetingLink,
        };
        setState((prev) => withAudit({ ...prev, appointments: [created, ...prev.appointments] }, 'appointment_create', String(created.id), created.patient));
      },
      requestAppointment: async (input) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (!input.date || !input.time || !input.objective.trim()) {
          return Promise.reject(new Error('Date, heure et motif requis.'));
        }

        if (backendMode === 'api') {
          if (role !== 'patient') {
            return Promise.reject(new Error('Cette action est reservee au portail patient.'));
          }
          const raw = await djangoApi.createPatientAppointmentRequest(apiConfig, {
            date: input.date,
            time: input.time,
            objective: input.objective.trim(),
            symptoms: input.symptoms,
            concerns: input.concerns,
            consultation_mode: input.consultationMode || 'presentiel',
          });
          const mapped = fromApiAppointment(raw as any);
          setState((prev) =>
            withAudit(
              { ...prev, appointments: sortAppointments([mapped, ...prev.appointments.filter((item) => item.id !== mapped.id)]) },
              'appointment_request',
              String(mapped.id),
              mapped.patient,
            ),
          );
          try {
            await refreshAppointments();
          } catch {
            // keep optimistic local state if resync fails temporarily
          }
          return;
        }

        const normalizedEmail = input.email.trim().toLowerCase();
        const patient =
          (input.patientId ? state.patients.find((p) => p.id === input.patientId) : undefined) ||
          state.patients.find((p) => p.email?.toLowerCase() === normalizedEmail);
        if (!patient) return Promise.reject(new Error('Patient introuvable.'));
        const created: Appointment = {
          id: state.appointments.length + 1,
          date: input.date,
          time: input.time,
          patient: input.patientName || patient.name,
          patientEmail: input.email,
          doctor: 'A assigner',
          reason: input.objective,
          status: 'Demande',
          initials: patient.initials,
          objective: input.objective,
          symptoms: input.symptoms,
          concerns: input.concerns,
          requestedBy: input.email,
          source: 'patient',
          consultationMode: input.consultationMode || 'presentiel',
          meetingLink: undefined,
        };
        setState((prev) =>
          withAudit({ ...prev, appointments: [created, ...prev.appointments] }, 'appointment_request', String(created.id), created.patient),
        );
      },
      assignAppointment: async (id, doctorId, doctorName, status) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          const doctorPk = Number(doctorId);
          if (!Number.isInteger(doctorPk) || doctorPk <= 0) {
            return Promise.reject(new Error('Medecin invalide pour la base API.'));
          }
          const payload: Record<string, unknown> = { doctor: doctorPk };
          if (status) payload.status = toApiAppointmentStatus(status);
          const updatedRaw = await djangoApi.updateAppointment(apiConfig, id, payload);
          const mapped = fromApiAppointment(updatedRaw as any);
          setState((prev) =>
            withAudit(
              {
                ...prev,
                appointments: prev.appointments.map((a) =>
                  a.id === id ? { ...a, doctor: doctorName || mapped.doctor, status: status || mapped.status } : a,
                ),
              },
              'appointment_assign',
              String(id),
              doctorName,
            ),
          );
          try {
            await refreshAppointments();
          } catch {
            // keep optimistic local state if resync fails temporarily
          }
          return;
        }
        setState((prev) => {
          const updated = prev.appointments.map((a) => {
            if (a.id !== id) return a;
            const nextStatus = status || (a.status === 'Demande' ? 'Planifie' : a.status);
            return {
              ...a,
              doctor: doctorName,
              status: nextStatus,
              consultationMode: a.consultationMode || 'presentiel',
              meetingLink: a.meetingLink,
            };
          });
          return withAudit({ ...prev, appointments: updated }, 'appointment_assign', String(id), doctorName);
        });
      },
      setAppointmentStatus: async (id, status) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          const current = state.appointments.find((a) => a.id === id);
          if (!current) return;
          const updatedRaw = await djangoApi.updateAppointment(apiConfig, id, {
            status: toApiAppointmentStatus(status),
          });
          const mapped = fromApiAppointment(updatedRaw as any);
          setState((prev) =>
            withAudit(
              { ...prev, appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status: mapped.status } : a)) },
              'appointment_status',
              String(id),
              status,
            ),
          );
          try {
            await refreshAppointments();
          } catch {
            // keep optimistic local state if resync fails temporarily
          }
          return;
        }
        setState((prev) =>
          withAudit(
            { ...prev, appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status } : a)) },
            'appointment_status',
            String(id),
            status,
          ),
        );
      },
      updateAppointmentMeetingLink: async (id, meetingLink) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          const updatedRaw = await djangoApi.updateAppointmentMeetingLink(apiConfig, id, {
            meeting_link: meetingLink.trim(),
          });
          const mapped = fromApiAppointment(updatedRaw as any);
          setState((prev) =>
            withAudit(
              {
                ...prev,
                appointments: sortAppointments(
                  prev.appointments.map((a) =>
                    a.id === id
                      ? {
                          ...a,
                          date: mapped.date,
                          time: mapped.time,
                          patient: mapped.patient,
                          patientEmail: mapped.patientEmail,
                          doctor: mapped.doctor,
                          reason: mapped.reason,
                          status: mapped.status,
                          objective: mapped.objective,
                          symptoms: mapped.symptoms,
                          concerns: mapped.concerns,
                          source: mapped.source,
                          consultationMode: mapped.consultationMode,
                          meetingLink: mapped.meetingLink,
                        }
                      : a,
                  ),
                ),
              },
              'appointment_meeting_link',
              String(id),
              meetingLink.trim() || 'cleared',
            ),
          );
          try {
            await refreshAppointments();
          } catch {
            // keep optimistic local state if resync fails temporarily
          }
          return;
        }
        setState((prev) =>
          withAudit(
            {
              ...prev,
              appointments: prev.appointments.map((a) =>
                a.id === id ? { ...a, meetingLink: meetingLink.trim() || undefined } : a,
              ),
            },
            'appointment_meeting_link',
            String(id),
            meetingLink.trim() || 'cleared',
          ),
        );
      },
      deleteAppointment: async (id) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        if (backendMode === 'api') {
          await djangoApi.deleteAppointment(apiConfig, id);
          try {
            await refreshAppointments();
          } catch {
            // fallback to local optimistic removal below
          }
        }
        setState((prev) => withAudit({ ...prev, appointments: prev.appointments.filter((a) => a.id !== id) }, 'appointment_delete', String(id)));
      },
      sendMessage: async (conversationId, text) => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        const cleanText = text.trim();
        if (!cleanText) return;
        const message: ChatMessage = {
          id: state.messages.length + 1,
          conversationId,
          fromMe: true,
          text: cleanText,
          time: nowAsHHMM(),
        };
        setState((prev) =>
          withAudit(
            {
              ...prev,
              messages: [...prev.messages, message],
              conversations: prev.conversations.map((c) =>
                c.id === conversationId ? { ...c, lastMessage: cleanText, time: message.time, unread: 0 } : c,
              ),
            },
            'message_send',
            String(conversationId),
          ),
        );
      },
      replayNextPendingOp: async () => {
        if (state.pendingOps.length === 0) return null;
        const [last] = [...state.pendingOps].reverse();
        await sleep(80);
        setState((prev) => {
          const rest = prev.pendingOps.filter((op) => op.id !== last.id);
          const replayAudit: AuditEntry = {
            id: uid('audit'),
            at: nowIso(),
            actor: storageScope || 'local',
            action: 'replay_op',
            target: last.target,
            details: last.action,
          };
          return { ...prev, pendingOps: rest, auditLogs: [replayAudit, ...prev.auditLogs].slice(0, 300) };
        });
        return last;
      },
      replayPendingOps: async () => {
        const queue = [...state.pendingOps].reverse();
        if (queue.length === 0) return 0;
        for (let i = 0; i < queue.length; i += 1) {
          await sleep(80);
        }
        setState((prev) => {
          if (prev.pendingOps.length === 0) return prev;
          const replayAudits: AuditEntry[] = prev.pendingOps.map((op) => ({
            id: uid('audit'),
            at: nowIso(),
            actor: storageScope || 'local',
            action: 'replay_op',
            target: op.target,
            details: op.action,
          }));
          return withAudit({ ...prev, pendingOps: [], auditLogs: [...replayAudits, ...prev.auditLogs] }, 'sync_queue', undefined, `${prev.pendingOps.length} operation(s) replayed`);
        });
        return queue.length;
      },
      clearPendingOps: async () => {
        setState((prev) => withAudit({ ...prev, pendingOps: [] }, 'queue_clear'));
      },
      exportData: () => exportAppStateJson(state),
      exportEncryptedData: async (password) => exportEncryptedAppState(state, password),
      importData: async (rawJson, password) => {
        try {
          const parsed = isEncryptedBackup(rawJson) ? await importEncryptedAppState(rawJson, password || '') : importAppStateJson(rawJson);
          setSelectedPatientId(parsed.patients[0]?.id || null);
          setState(withAudit({ ...parsed, system: { ...parsed.system, invalidImportAttempts: 0, readOnlyMode: false } }, 'data_import'));
          return { ok: true };
        } catch (error) {
          setState((prev) => {
            const attempts = prev.system.invalidImportAttempts + 1;
            const lock = attempts >= 3;
            return withAudit(
              {
                ...prev,
                system: { ...prev.system, invalidImportAttempts: attempts, readOnlyMode: lock ? true : prev.system.readOnlyMode },
              },
              'data_import_failed',
              undefined,
              lock ? 'Lecture seule activee apres 3 echecs import.' : `Echec import #${attempts}`,
            );
          });
          return { ok: false, error: error instanceof Error ? error.message : 'Import impossible' };
        }
      },
      resetData: async () => {
        if (state.system.readOnlyMode) return Promise.reject(new Error('Mode lecture seule actif.'));
        const reset = await resetAppState(storageScope);
        setSelectedPatientId(reset.patients[0]?.id || null);
        setState(withAudit(reset, 'data_reset'));
      },
      disableReadOnlyMode: async () => {
        setState((prev) => withAudit({ ...prev, system: { ...prev.system, readOnlyMode: false, invalidImportAttempts: 0 } }, 'readonly_disabled'));
      },
    }),
    [apiConfig, backendMode, loaded, refreshAppointments, selectedPatient, state, storageScope],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error('useAppData must be used within AppDataProvider');
  return context;
}



















