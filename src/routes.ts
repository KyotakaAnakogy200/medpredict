export const ROUTES = {
  login: '/login',
  register: '/register',
  patientPortal: '/patient',
  patientResults: '/patient-results',
  dashboard: '/',
  dashboardAlias: '/dashboard',
  profile: '/profile',
  patients: '/patients',
  addPatient: '/patients/add',
  patientRecord: '/patients/:patientId/record',
  appointments: '/appointments',
  consultation: '/consultation',
  aiExplainability: '/ai-explainability',
  prescription: '/consultation/prescription',
  analytics: '/analytics',
  messages: '/messages',
  audit: '/audit',
  queueMonitor: '/queue-monitor',
  systemDiagnostics: '/system-diagnostics',
  admin: '/admin',
  settings: '/settings',
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

export function patientRecordPath(patientId: string) {
  return `/patients/${encodeURIComponent(patientId)}/record`;
}
