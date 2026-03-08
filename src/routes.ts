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
