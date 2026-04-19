export type PatientStatus = 'Actif' | 'Inactif';
export type AppointmentStatus = 'Confirme' | 'Planifie' | 'Termine' | 'Annule' | 'Demande';

export type Patient = {
  id: string;
  name: string;
  status: PatientStatus;
  phone: string;
  blood: string;
  initials: string;
  tone: 'blue' | 'amber' | 'violet' | 'teal' | 'indigo';
  rare?: boolean;
  universal?: boolean;
  email?: string;
  dateOfBirth?: string;
  sex?: string;
  allergies?: string;
  history?: string;
  hospitalizations?: string;
  labResults?: string;
};

export type Appointment = {
  id: number;
  date?: string;
  time: string;
  patient: string;
  patientEmail?: string;
  doctor?: string;
  reason: string;
  status: AppointmentStatus;
  priority?: 'Haute';
  initials?: string;
  report?: boolean;
  objective?: string;
  symptoms?: string;
  concerns?: string;
  requestedBy?: string;
  source?: 'patient' | 'staff';
  consultationMode?: 'presentiel' | 'visio';
  meetingLink?: string;
  reminderDaySentAt?: string;
  reminderTwoHoursSentAt?: string;
};

export type Conversation = {
  id: number;
  name: string;
  role: string;
  lastMessage: string;
  time: string;
  unread: number;
  online?: boolean;
};

export type ChatMessage = {
  id: number;
  conversationId: number;
  fromMe: boolean;
  text: string;
  time: string;
};

export type AuditEntry = {
  id: string;
  at: string;
  actor: string;
  action: string;
  target?: string;
  details?: string;
};

export type PendingOp = {
  id: string;
  at: string;
  action: string;
  target?: string;
  details?: string;
};

export type AppState = {
  patients: Patient[];
  appointments: Appointment[];
  conversations: Conversation[];
  messages: ChatMessage[];
  auditLogs: AuditEntry[];
  pendingOps: PendingOp[];
  system: {
    readOnlyMode: boolean;
    invalidImportAttempts: number;
  };
};

type EncryptedBackup = {
  version: 'medpredict-backup-v1';
  alg: 'AES-GCM';
  iterations: number;
  saltB64: string;
  ivB64: string;
  cipherB64: string;
  checksumB64: string;
};

const STORAGE_KEY = 'medpredict.app.state.v1';
const SELECTED_PATIENT_KEY_SUFFIX = 'selected-patient.v1';
const PBKDF2_ITERATIONS = 250_000;
const today = new Date().toISOString().slice(0, 10);

function resolveStorageKey(scope?: string) {
  if (!scope) return STORAGE_KEY;
  return `${STORAGE_KEY}:${scope.toLowerCase()}`;
}

function resolveSelectedPatientKey(scope?: string) {
  return `${resolveStorageKey(scope)}:${SELECTED_PATIENT_KEY_SUFFIX}`;
}

export const initialState: AppState = {
  patients: [
    {
      id: '#MP-29381',
      name: 'Marcel Loua',
      status: 'Actif',
      phone: '+224 620 11 22 33',
      blood: 'O+',
      initials: 'ML',
      tone: 'blue',
      email: 'marcel.loua@medpredict.local',
      dateOfBirth: '1988-06-14',
      sex: 'M',
      allergies: 'Penicilline',
      history: 'Antecedent d hypertension arterielle. Suivi annuel cardiometabolique.',
      hospitalizations: 'Hospitalisation courte en 2023 pour bilan hypertensif et adaptation therapeutique.',
      labResults: 'Bilan lipidique legerement eleve. Glycemie a jeun stable. Creatininemie normale.',
    },
    {
      id: '#MP-82736',
      name: 'Yves Haba',
      status: 'Inactif',
      phone: '+224 621 44 55 66',
      blood: 'A-',
      initials: 'YH',
      tone: 'amber',
      email: 'yves.haba@medpredict.local',
      dateOfBirth: '1979-03-02',
      sex: 'M',
      allergies: 'Aucune connue',
      history: 'Ancien tabagisme. Douleurs thoraciques episodiques deja explorees.',
      hospitalizations: 'Passage aux urgences en 2024 pour douleur thoracique atypique sans complication.',
      labResults: 'ECG normal. Troponines negatives. Bilan sanguin rassurant.',
    },
    {
      id: '#MP-19283',
      name: 'Adelle Loua',
      status: 'Actif',
      phone: '+224 622 77 88 99',
      blood: 'AB+',
      initials: 'AL',
      tone: 'violet',
      rare: true,
      email: 'adelle.loua@medpredict.local',
      dateOfBirth: '1996-11-21',
      sex: 'F',
      allergies: 'Iode',
      history: 'Migraine chronique. Suivi ORL pour rhinite allergique.',
      hospitalizations: 'Aucune hospitalisation recente.',
      labResults: 'NFS et CRP normales. Test allergologique positif aux acariens.',
    },
    {
      id: '#MP-77382',
      name: 'Mouctar Camara',
      status: 'Actif',
      phone: '+224 623 10 20 30',
      blood: 'B+',
      initials: 'MC',
      tone: 'teal',
      email: 'mouctar.camara@medpredict.local',
      dateOfBirth: '1983-09-09',
      sex: 'M',
      allergies: 'Aucune connue',
      history: 'Dermatite atopique recurrente. Bonne reponse au traitement local.',
      hospitalizations: 'Aucune hospitalisation documentee.',
      labResults: 'Biopsie cutanee benigne. Pas d anomalie biologique associee.',
    },
    {
      id: '#MP-56473',
      name: 'Aissatou Diallo',
      status: 'Actif',
      phone: '+224 624 30 40 50',
      blood: 'O-',
      initials: 'AD',
      tone: 'indigo',
      universal: true,
      email: 'aissatou.diallo@medpredict.local',
      dateOfBirth: '1991-01-30',
      sex: 'F',
      allergies: 'Latex',
      history: 'Asthme leger intermittent. Vaccinations a jour.',
      hospitalizations: 'Observation de 24h en 2022 pour exacerbation asthmatique moderee.',
      labResults: 'EFR compatibles avec asthme intermittent. Saturation normale au repos.',
    },
  ],
  appointments: [
    { id: 1, date: today, time: '09:00', patient: 'Marcel Loua', patientEmail: 'marcel.loua@medpredict.local', doctor: 'Dr. Fatoumata Sylla', reason: 'Examen annuel', status: 'Confirme', source: 'staff', consultationMode: 'presentiel', reminderDaySentAt: new Date().toISOString() },
    { id: 2, date: today, time: '10:30', patient: 'Yves Haba', patientEmail: 'yves.haba@medpredict.local', doctor: 'Dr. Mamadou Bah', reason: 'Evaluation douleurs thoraciques', status: 'Planifie', priority: 'Haute', initials: 'YH', source: 'staff', consultationMode: 'presentiel', reminderTwoHoursSentAt: new Date().toISOString() },
    { id: 3, date: today, time: '11:15', patient: 'Adelle Loua', patientEmail: 'adelle.loua@medpredict.local', doctor: 'Dr. Fatoumata Sylla', reason: 'Visite de controle', status: 'Annule', source: 'staff', consultationMode: 'visio', meetingLink: 'https://meet.google.com/abc-defg-hij' },
    { id: 4, date: today, time: '13:00', patient: 'Mouctar Camara', patientEmail: 'mouctar.camara@medpredict.local', doctor: 'Dr. Aissatou Diallo', reason: 'Consultation dermatologie', status: 'Termine', report: true, initials: 'MC', source: 'staff', consultationMode: 'presentiel' },
  ],
  conversations: [
    { id: 1, name: 'Dr. Fatoumata Sylla', role: 'Cardiologie', lastMessage: 'Resultats analyses envoyes.', time: '09:42', unread: 2, online: true },
    { id: 2, name: 'Accueil Conakry', role: 'Secreteriat', lastMessage: '3 nouveaux patients a confirmer.', time: '08:15', unread: 0 },
    { id: 3, name: 'Dr. Mamadou Bah', role: 'Urgences', lastMessage: 'Besoin d un avis sur le dossier #P-2381', time: 'Hier', unread: 0 },
  ],
  messages: [
    { id: 1, conversationId: 1, fromMe: false, text: 'Bonjour, vous avez les resultats du patient P-2381 ?', time: '09:31' },
    { id: 2, conversationId: 1, fromMe: true, text: 'Oui, je viens de les recevoir. Je vous les partage.', time: '09:34' },
    { id: 3, conversationId: 1, fromMe: false, text: 'Parfait, merci.', time: '09:36' },
  ],
  auditLogs: [],
  pendingOps: [],
  system: {
    readOnlyMode: false,
    invalidImportAttempts: 0,
  },
};

function delay<T>(value: T, ms = 120) {
  return new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
}

function isValidState(input: unknown): input is Partial<AppState> {
  if (!input || typeof input !== 'object') return false;
  const state = input as Partial<AppState>;
  return Array.isArray(state.patients) && Array.isArray(state.appointments) && Array.isArray(state.conversations) && Array.isArray(state.messages);
}

function normalizeState(input: Partial<AppState>): AppState {
  return {
    patients: input.patients ?? initialState.patients,
    appointments: input.appointments ?? initialState.appointments,
    conversations: input.conversations ?? initialState.conversations,
    messages: input.messages ?? initialState.messages,
    auditLogs: input.auditLogs ?? [],
    pendingOps: input.pendingOps ?? [],
    system: input.system ?? initialState.system,
  };
}

export async function loadAppState(scope?: string): Promise<AppState> {
  try {
    const raw = window.localStorage.getItem(resolveStorageKey(scope));
    if (!raw) return delay(initialState);
    const parsed = JSON.parse(raw);
    if (!isValidState(parsed)) return delay(initialState);
    return delay(normalizeState(parsed));
  } catch {
    return delay(initialState);
  }
}

export async function saveAppState(state: AppState, scope?: string): Promise<void> {
  window.localStorage.setItem(resolveStorageKey(scope), JSON.stringify(state));
  await delay(undefined, 50);
}

export function exportAppStateJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function importAppStateJson(raw: string): AppState {
  const parsed = JSON.parse(raw);
  if (!isValidState(parsed)) {
    throw new Error('Format JSON invalide pour les donnees MedPredict.');
  }
  return normalizeState(parsed);
}

export async function resetAppState(scope?: string): Promise<AppState> {
  window.localStorage.removeItem(resolveStorageKey(scope));
  await delay(undefined, 50);
  return initialState;
}

export async function loadSelectedPatientId(scope?: string): Promise<string | null> {
  try {
    const value = window.localStorage.getItem(resolveSelectedPatientKey(scope));
    return delay(value, 30);
  } catch {
    return delay(null, 30);
  }
}

export async function saveSelectedPatientId(id: string | null, scope?: string): Promise<void> {
  const key = resolveSelectedPatientKey(scope);
  if (id) {
    window.localStorage.setItem(key, id);
  } else {
    window.localStorage.removeItem(key);
  }
  await delay(undefined, 30);
}

function toB64(bytes: Uint8Array) {
  let str = '';
  bytes.forEach((b) => {
    str += String.fromCharCode(b);
  });
  return btoa(str);
}

function fromB64(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS) {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'PBKDF2' }, false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data));
}

function ensurePassword(password: string) {
  if (!password || password.length < 6) throw new Error('Mot de passe requis (min 6 caracteres).');
}

export async function exportEncryptedAppState(state: AppState, password: string): Promise<string> {
  ensurePassword(password);
  const payload = new TextEncoder().encode(JSON.stringify(state));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload));
  const checksum = await sha256(payload);
  const out: EncryptedBackup = {
    version: 'medpredict-backup-v1',
    alg: 'AES-GCM',
    iterations: PBKDF2_ITERATIONS,
    saltB64: toB64(salt),
    ivB64: toB64(iv),
    cipherB64: toB64(encrypted),
    checksumB64: toB64(checksum),
  };
  return JSON.stringify(out, null, 2);
}

export function isEncryptedBackup(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedBackup>;
    return parsed.version === 'medpredict-backup-v1' && !!parsed.cipherB64 && !!parsed.checksumB64;
  } catch {
    return false;
  }
}

export async function importEncryptedAppState(raw: string, password: string): Promise<AppState> {
  ensurePassword(password);
  const parsed = JSON.parse(raw) as EncryptedBackup;
  if (parsed.version !== 'medpredict-backup-v1' || parsed.alg !== 'AES-GCM' || !parsed.checksumB64) throw new Error('Backup chiffre non reconnu.');
  const salt = fromB64(parsed.saltB64);
  const iv = fromB64(parsed.ivB64);
  const cipher = fromB64(parsed.cipherB64);
  const key = await deriveAesKey(password, salt, parsed.iterations || PBKDF2_ITERATIONS);
  let decrypted: ArrayBuffer;
  try {
    decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  } catch {
    throw new Error('Mot de passe incorrect ou backup corrompu.');
  }
  const json = new TextDecoder().decode(decrypted);
  const digest = await sha256(new Uint8Array(decrypted));
  if (toB64(digest) !== parsed.checksumB64) {
    throw new Error('Checksum invalide: backup altere ou incomplet.');
  }
  return importAppStateJson(json);
}
