import { forceClearSession, useSessionStore, type UserRole } from '../stores/sessionStore';

export type ApiConfig = {
  baseUrl: string;
  token?: string;
  refreshToken?: string;
};

export type AuthMe = {
  id: number;
  email: string;
  first_name?: string;
  last_name?: string;
  role: UserRole;
  avatar_url?: string | null;
  requires_admin_approval?: boolean;
  detail?: string;
  welcome_email_sent?: boolean;
  welcome_email_status?: string;
};

export type PredictionResult = {
  predictions: Array<{
    disease: string;
    confidence: number;
    reason?: string;
    source?: string;
    model_confidence?: number;
    matched_symptoms?: string[];
  }>;
  metadata?: {
    recognized_symptoms?: string[];
    unknown_symptoms?: string[];
    coverage?: number;
    mode?: string;
  };
  legal_notice?: string;
};

export type AiModelInfo = {
  model_loaded: boolean;
  model_type: string;
  classes: string[];
  features: string[];
  synonym_groups: number;
  source: string;
};

export type AiAnalytics = {
  window_days: number;
  consultations_total: number;
  consultations_with_ai: number;
  ai_usage_rate: number;
  avg_top_confidence: number;
  top1_match_rate: number;
  top3_match_rate: number;
  source_breakdown: Array<{ source: string; count: number }>;
  top_predicted_diseases: Array<{ disease: string; count: number }>;
  top_final_diagnoses: Array<{ disease: string; count: number }>;
  top_symptoms: Array<{ symptom: string; count: number }>;
  generated_at: string;
};

export type ConsultationRecord = {
  id: number;
  patient: number;
  patient_name?: string;
  symptoms: string[];
  clinical_exam?: string;
  exam_document_url?: string | null;
  exam_document_name?: string | null;
  diagnosis?: string;
  doctor_notes?: string;
  ai_predictions?: Array<{
    disease: string;
    confidence: number;
    reason?: string;
    source?: string;
    model_confidence?: number;
    matched_symptoms?: string[];
  }>;
  is_finalized?: boolean;
  finalized_at?: string | null;
  result_access_id?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type FinalizeConsultationResultResponse = {
  consultation_id: number;
  result_access_id: string;
  expires_at: string;
  recipient_email: string;
  public_url: string;
  email_sent_at?: string | null;
};

export type PublicConsultationResult = {
  access_id: string;
  expires_at: string;
  patient: {
    id: string;
    first_name: string;
    last_name: string;
  };
  consultation: {
    id: number;
    finalized_at?: string | null;
    created_at?: string;
    symptoms?: string[];
    clinical_exam?: string;
    diagnosis?: string;
    doctor_notes?: string;
    ai_predictions?: Array<{
      disease: string;
      confidence: number;
      reason?: string;
      source?: string;
      model_confidence?: number;
      matched_symptoms?: string[];
    }>;
  };
  legal_notice?: string;
};

export type ConsultationPayload = {
  patient: number;
  symptoms: string[];
  clinical_exam?: string;
  exam_document?: File | null;
  clear_exam_document?: boolean;
  diagnosis?: string;
  doctor_notes?: string;
};

export type PrescriptionRecord = {
  id: number;
  consultation: number;
  patient_name?: string;
  items: Array<{
    name: string;
    freq: string;
    duration: string;
    route: string;
    instructions: string;
  }>;
  created_at?: string;
};

export type PrescriptionPayload = {
  consultation: number;
  items: Array<{
    name: string;
    freq: string;
    duration: string;
    route: string;
    instructions: string;
  }>;
};

export type AdminUserRecord = {
  id: number;
  email: string;
  first_name?: string;
  last_name?: string;
  role: UserRole;
  avatar_url?: string | null;
  is_active: boolean;
  date_joined?: string;
  last_login?: string | null;
};

export type MedecinRecord = {
  id: number;
  email: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
};

export type MedecinAvailabilityParams = {
  date?: string;
  time?: string;
  exclude_appointment_id?: number | string;
};

export type AppointmentAvailability = {
  date: string;
  slots: Array<{ time: string; occupied: boolean }>;
  occupied_count: number;
  available_count: number;
};

export type PatientAppointmentRequestPayload = {
  date: string;
  time: string;
  objective: string;
  symptoms?: string;
  concerns?: string;
  consultation_mode?: 'presentiel' | 'visio';
};

export type AppointmentMeetingLinkPayload = {
  meeting_link?: string;
};

export type AdminUserUpdatePayload = {
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: UserRole;
  is_active?: boolean;
  avatar?: File | null;
  clear_avatar?: boolean;
  password?: string;
  password_confirm?: string;
};

export type RegisterPayload = {
  email: string;
  first_name?: string;
  last_name?: string;
  role: UserRole;
  avatar?: File | null;
  password: string;
  password_confirm: string;
};

export type UpdateProfilePayload = {
  email?: string;
  first_name?: string;
  last_name?: string;
  avatar?: File | null;
  clear_avatar?: boolean;
  current_password?: string;
  new_password?: string;
  new_password_confirm?: string;
};

export type JwtPair = {
  access: string;
  refresh: string;
};

export type GoogleLoginResponse = JwtPair & {
  me: AuthMe;
  is_new_user?: boolean;
};

function buildQuery(params?: Record<string, string | number | undefined | null>) {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

function unavailableApiMessage(baseUrl: string) {
  return `Connexion impossible au backend (${baseUrl}). Verifiez que Django est lance sur le port 8000.`;
}

function extractErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;

  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();

  const message = (payload as { message?: unknown }).message;
  if (typeof message === 'string' && message.trim()) return message.trim();

  for (const value of Object.values(payload as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim()) {
      return value[0].trim();
    }
  }

  return null;
}

async function readErrorMessage(res: Response): Promise<string> {
  const text = await res.text();
  if (!text) return res.statusText || 'Erreur API';

  try {
    const parsed = JSON.parse(text) as unknown;
    return extractErrorMessage(parsed) || text;
  } catch {
    return text;
  }
}

function clearSessionAfterUnauthorized() {
  // Keep navigation in SPA mode to avoid hard reload loops on the login screen.
  forceClearSession();
}

async function request<T>(config: ApiConfig, path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const isFormDataBody = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  if (!isFormDataBody) headers.set('Content-Type', 'application/json');

  const withAuthHeader = (token?: string) => {
    const nextHeaders = new Headers(headers);
    if (token) nextHeaders.set('Authorization', `Bearer ${token}`);
    else nextHeaders.delete('Authorization');
    return nextHeaders;
  };

  const isAuthBootstrapPath =
    path.startsWith('/api/auth/token/') ||
    path.startsWith('/api/auth/register/') ||
    path.startsWith('/api/auth/google/');

  const fetchWithToken = (accessToken?: string) =>
    fetch(`${config.baseUrl}${path}`, { ...init, headers: withAuthHeader(accessToken) });

  let accessToken = config.token || useSessionStore.getState().token;
  let res: Response;
  try {
    res = await fetchWithToken(accessToken);
  } catch {
    throw new Error(unavailableApiMessage(config.baseUrl));
  }

  if (res.status === 401 && !isAuthBootstrapPath) {
    const refreshToken = config.refreshToken || useSessionStore.getState().refreshToken;
    if (refreshToken) {
      let refreshRes: Response;
      try {
        refreshRes = await fetch(`${config.baseUrl}/api/auth/token/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: refreshToken }),
        });
      } catch {
        throw new Error(unavailableApiMessage(config.baseUrl));
      }
      if (refreshRes.ok) {
        const refreshData = (await refreshRes.json()) as { access?: string; refresh?: string };
        if (refreshData.access) {
          const newAccess = refreshData.access;
          const newRefresh = refreshData.refresh || refreshToken;
          useSessionStore.getState().setTokens({ token: newAccess, refreshToken: newRefresh });
          accessToken = newAccess;
          try {
            res = await fetchWithToken(accessToken);
          } catch {
            throw new Error(unavailableApiMessage(config.baseUrl));
          }
        }
      } else {
        clearSessionAfterUnauthorized();
      }
    } else {
      clearSessionAfterUnauthorized();
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      if (isAuthBootstrapPath) {
        throw new Error('Identifiants invalides ou compte inactif.');
      }
      throw new Error('Session expiree. Reconnectez-vous.');
    }
    const message = await readErrorMessage(res);
    throw new Error(message);
  }
  if (res.status === 204) return {} as T;
  return (await res.json()) as T;
}

async function requestBlob(config: ApiConfig, path: string, init?: RequestInit): Promise<Blob> {
  const headers = new Headers(init?.headers);
  const isAuthBootstrapPath = path.startsWith('/api/auth/token/') || path.startsWith('/api/auth/register/') || path.startsWith('/api/auth/google/');

  const withAuthHeader = (token?: string) => {
    const nextHeaders = new Headers(headers);
    if (token) nextHeaders.set('Authorization', `Bearer ${token}`);
    else nextHeaders.delete('Authorization');
    return nextHeaders;
  };

  const fetchWithToken = (accessToken?: string) =>
    fetch(`${config.baseUrl}${path}`, { ...init, headers: withAuthHeader(accessToken) });

  let accessToken = config.token || useSessionStore.getState().token;
  let res: Response;
  try {
    res = await fetchWithToken(accessToken);
  } catch {
    throw new Error(unavailableApiMessage(config.baseUrl));
  }

  if (res.status === 401) {
    const refreshToken = config.refreshToken || useSessionStore.getState().refreshToken;
    if (refreshToken) {
      let refreshRes: Response;
      try {
        refreshRes = await fetch(`${config.baseUrl}/api/auth/token/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: refreshToken }),
        });
      } catch {
        throw new Error(unavailableApiMessage(config.baseUrl));
      }
      if (refreshRes.ok) {
        const refreshData = (await refreshRes.json()) as { access?: string; refresh?: string };
        if (refreshData.access) {
          const newAccess = refreshData.access;
          const newRefresh = refreshData.refresh || refreshToken;
          useSessionStore.getState().setTokens({ token: newAccess, refreshToken: newRefresh });
          accessToken = newAccess;
          try {
            res = await fetchWithToken(accessToken);
          } catch {
            throw new Error(unavailableApiMessage(config.baseUrl));
          }
        }
      } else {
        clearSessionAfterUnauthorized();
      }
    } else {
      clearSessionAfterUnauthorized();
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      if (isAuthBootstrapPath) {
        throw new Error('Identifiants invalides ou compte inactif.');
      }
      throw new Error('Session expiree. Reconnectez-vous.');
    }
    const message = await readErrorMessage(res);
    throw new Error(message);
  }
  return res.blob();
}

async function requestPublic<T>(config: ApiConfig, path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const isFormDataBody = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const isAuthBootstrapPath = path.startsWith('/api/auth/token/') || path.startsWith('/api/auth/register/') || path.startsWith('/api/auth/google/');
  if (!isFormDataBody) headers.set('Content-Type', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}${path}`, { ...init, headers });
  } catch {
    throw new Error(unavailableApiMessage(config.baseUrl));
  }
  if (!res.ok) {
    if (res.status === 401) {
      if (isAuthBootstrapPath) {
        throw new Error('Identifiants invalides ou compte inactif.');
      }
      throw new Error('Session expiree. Reconnectez-vous.');
    }
    const message = await readErrorMessage(res);
    throw new Error(message);
  }
  if (res.status === 204) return {} as T;
  return (await res.json()) as T;
}

export const djangoApi = {
  register: (config: ApiConfig, payload: RegisterPayload | FormData) =>
    request<AuthMe>(config, '/api/auth/register/', { method: 'POST', body: payload instanceof FormData ? payload : JSON.stringify(payload) }),
  obtainToken: (config: ApiConfig, payload: { username: string; password: string }) =>
    request<JwtPair>(config, '/api/auth/token/', { method: 'POST', body: JSON.stringify(payload) }),
  googleLogin: (config: ApiConfig, payload: { id_token: string }) =>
    request<GoogleLoginResponse>(config, '/api/auth/google/', { method: 'POST', body: JSON.stringify(payload) }),
  authMe: (config: ApiConfig) => request<AuthMe>(config, '/api/auth/me/'),
  updateProfile: (config: ApiConfig, payload: UpdateProfilePayload | FormData) =>
    request<AuthMe>(config, '/api/auth/profile/', { method: 'PATCH', body: payload instanceof FormData ? payload : JSON.stringify(payload) }),
  listMedecins: (config: ApiConfig, params?: MedecinAvailabilityParams) =>
    request<MedecinRecord[]>(config, `/api/auth/medecins/${buildQuery(params)}`),
  listAdminUsers: (config: ApiConfig) => request<AdminUserRecord[]>(config, '/api/auth/admin/users/'),
  adminCreateUser: (config: ApiConfig, payload: RegisterPayload | FormData) =>
    request<AuthMe>(config, '/api/auth/admin/users/', { method: 'POST', body: payload instanceof FormData ? payload : JSON.stringify(payload) }),
  adminUpdateUser: (config: ApiConfig, userId: number, payload: AdminUserUpdatePayload | FormData) =>
    request<AdminUserRecord>(config, `/api/auth/admin/users/${userId}/`, { method: 'PATCH', body: payload instanceof FormData ? payload : JSON.stringify(payload) }),
  adminDeleteUser: (config: ApiConfig, userId: number) =>
    request<unknown>(config, `/api/auth/admin/users/${userId}/`, { method: 'DELETE' }),
  listPatients: (config: ApiConfig) => request<unknown[]>(config, '/api/patients/'),
  getMyPatientProfile: (config: ApiConfig) => request<unknown>(config, '/api/patients/me/'),
  createPatient: (config: ApiConfig, payload: Record<string, unknown>) =>
    request<unknown>(config, '/api/patients/', { method: 'POST', body: JSON.stringify(payload) }),
  updatePatient: (config: ApiConfig, id: string, payload: Record<string, unknown>) =>
    request<unknown>(config, `/api/patients/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deletePatient: (config: ApiConfig, id: string) =>
    request<unknown>(config, `/api/patients/${id}/`, { method: 'DELETE' }),
  listAppointments: (config: ApiConfig) => request<unknown[]>(config, '/api/appointments/'),
  listPatientAppointments: (config: ApiConfig) => request<unknown[]>(config, '/api/appointments/patient/'),
  getAppointmentsAvailability: (config: ApiConfig, date: string) =>
    request<AppointmentAvailability>(config, `/api/appointments/availability/${buildQuery({ date })}`),
  createAppointment: (config: ApiConfig, payload: Record<string, unknown>) =>
    request<unknown>(config, '/api/appointments/', { method: 'POST', body: JSON.stringify(payload) }),
  createPatientAppointmentRequest: (config: ApiConfig, payload: PatientAppointmentRequestPayload) =>
    request<unknown>(config, '/api/appointments/patient/', { method: 'POST', body: JSON.stringify(payload) }),
  updateAppointment: (config: ApiConfig, id: string | number, payload: Record<string, unknown>) =>
    request<unknown>(config, `/api/appointments/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) }),
  updateAppointmentMeetingLink: (config: ApiConfig, id: string | number, payload: AppointmentMeetingLinkPayload) =>
    request<unknown>(config, `/api/appointments/${id}/meeting-link/`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteAppointment: (config: ApiConfig, id: string | number) =>
    request<unknown>(config, `/api/appointments/${id}/`, { method: 'DELETE' }),
  createConsultation: (config: ApiConfig, payload: Record<string, unknown>) =>
    request<unknown>(config, '/api/consultations/', { method: 'POST', body: JSON.stringify(payload) }),
  listConsultations: (config: ApiConfig, params?: { patient?: number | string }) =>
    request<ConsultationRecord[]>(config, `/api/consultations/${buildQuery(params)}`),
  createConsultationRecord: (config: ApiConfig, payload: ConsultationPayload | FormData) =>
    request<ConsultationRecord>(
      config,
      '/api/consultations/',
      { method: 'POST', body: payload instanceof FormData ? payload : JSON.stringify(payload) },
    ),
  updateConsultation: (config: ApiConfig, id: number | string, payload: Partial<ConsultationPayload> | FormData) =>
    request<ConsultationRecord>(
      config,
      `/api/consultations/${id}/`,
      { method: 'PATCH', body: payload instanceof FormData ? payload : JSON.stringify(payload) },
    ),
  finalizeConsultationResults: (config: ApiConfig, id: number | string) =>
    request<FinalizeConsultationResultResponse>(
      config,
      `/api/consultations/${id}/finalize-results/`,
      { method: 'POST' },
    ),
  downloadConsultationExamFile: (config: ApiConfig, id: number | string) =>
    requestBlob(config, `/api/consultations/${id}/exam-file/`),
  deleteConsultation: (config: ApiConfig, id: number | string) =>
    request<unknown>(config, `/api/consultations/${id}/`, { method: 'DELETE' }),
  listPrescriptions: (config: ApiConfig, params?: { consultation?: number | string; patient?: number | string }) =>
    request<PrescriptionRecord[]>(config, `/api/prescriptions/${buildQuery(params)}`),
  createPrescription: (config: ApiConfig, payload: PrescriptionPayload) =>
    request<PrescriptionRecord>(config, '/api/prescriptions/', { method: 'POST', body: JSON.stringify(payload) }),
  updatePrescription: (config: ApiConfig, id: number | string, payload: Partial<PrescriptionPayload>) =>
    request<PrescriptionRecord>(config, `/api/prescriptions/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deletePrescription: (config: ApiConfig, id: number | string) =>
    request<unknown>(config, `/api/prescriptions/${id}/`, { method: 'DELETE' }),
  createPrescriptionPdf: (config: ApiConfig, consultationId: string) =>
    request<{ url: string }>(config, `/api/prescriptions/${consultationId}/pdf/`),
  downloadPrescriptionPdfFile: (config: ApiConfig, consultationId: number | string) =>
    requestBlob(config, `/api/prescriptions/${consultationId}/pdf-file/`),
  getDashboardStats: (config: ApiConfig) => request<Record<string, unknown>>(config, '/api/dashboard/stats/'),
  predictDiagnosis: (config: ApiConfig, symptoms: string[]) =>
    request<PredictionResult>(config, '/api/ai/predict/', { method: 'POST', body: JSON.stringify({ symptoms }) }),
  getAiModelInfo: (config: ApiConfig) =>
    request<AiModelInfo>(config, '/api/ai/model-info/'),
  getAiAnalytics: (config: ApiConfig, days = 90) =>
    request<AiAnalytics>(config, `/api/ai/analytics/${buildQuery({ days })}`),
  getPublicConsultationResult: (config: ApiConfig, accessId: string) =>
    requestPublic<PublicConsultationResult>(config, `/api/public/results/${encodeURIComponent(accessId)}/`),
};







