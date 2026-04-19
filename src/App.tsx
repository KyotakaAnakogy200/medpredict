import { Suspense, lazy, useMemo, type ReactNode } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import { ROUTES } from './routes';
import { AppDataProvider } from './data/appData';
import { ToastProvider } from './ui/toast';
import { forceClearSession, useSessionStore, type UserRole } from './stores/sessionStore';
import { djangoApi } from './services/djangoApi';

type RegisterResult = {
  status: 'logged_in' | 'pending_approval';
  message?: string;
};

const Layout = lazy(() => import('./components/Layout'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Patients = lazy(() => import('./pages/Patients'));
const PatientMedicalRecord = lazy(() => import('./pages/PatientMedicalRecord'));
const AddPatient = lazy(() => import('./pages/AddPatient'));
const Appointments = lazy(() => import('./pages/Appointments'));
const Consultation = lazy(() => import('./pages/Consultation'));
const AiExplainability = lazy(() => import('./pages/AiExplainability'));
const Prescription = lazy(() => import('./pages/Prescription'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Messages = lazy(() => import('./pages/Messages'));
const Audit = lazy(() => import('./pages/Audit'));
const QueueMonitor = lazy(() => import('./pages/QueueMonitor'));
const SystemDiagnostics = lazy(() => import('./pages/SystemDiagnostics'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const Settings = lazy(() => import('./pages/Settings'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Profile = lazy(() => import('./pages/Profile'));
const PatientResults = lazy(() => import('./pages/PatientResults'));
const PatientPortal = lazy(() => import('./pages/PatientPortal'));
const AccessDenied = lazy(() => import('./pages/AccessDenied'));

function getRoleLandingPath(role: UserRole) {
  if (role === 'patient') return ROUTES.patientPortal;
  return ROUTES.dashboard;
}

function PageLoader() {
  return (
    <div className="min-h-[40vh] grid place-items-center">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 shadow-sm">
        <span className="size-4 rounded-full border-2 border-slate-300 border-t-primary animate-spin" />
        Chargement de la page...
      </div>
    </div>
  );
}

function RequireAuth({ isAuthenticated, children }: { isAuthenticated: boolean; children: ReactNode }) {
  if (!isAuthenticated) return <Navigate to={ROUTES.login} replace />;
  return <>{children}</>;
}

function RoleGuard({
  role,
  allowed,
  children,
}: {
  role: UserRole;
  allowed: UserRole[];
  children: ReactNode;
}) {
  if (!allowed.includes(role)) return <AccessDenied redirectTo={getRoleLandingPath(role)} role={role} />;
  return <>{children}</>;
}

function ProtectedApp({
  onLogout,
  role,
  email,
  displayName,
  avatarUrl,
}: {
  onLogout: () => void;
  role: UserRole;
  email: string;
  displayName?: string;
  avatarUrl?: string;
}) {
  if (role === 'patient') {
    return (
      <Layout onLogout={onLogout} role={role} email={email} displayName={displayName} avatarUrl={avatarUrl}>
        <Routes>
          <Route path={ROUTES.dashboard} element={<Navigate to={ROUTES.patientPortal} replace />} />
          <Route path={ROUTES.dashboardAlias} element={<Navigate to={ROUTES.patientPortal} replace />} />
          <Route path={ROUTES.patientPortal} element={<PatientPortal />} />
          <Route path={ROUTES.profile} element={<Profile />} />
          <Route path="*" element={<Navigate to={ROUTES.patientPortal} replace />} />
        </Routes>
      </Layout>
    );
  }
  return (
    <Layout onLogout={onLogout} role={role} email={email} displayName={displayName} avatarUrl={avatarUrl}>
      <Routes>
        <Route path={ROUTES.dashboard} element={<Dashboard />} />
        <Route path={ROUTES.dashboardAlias} element={<Navigate to={ROUTES.dashboard} replace />} />
        <Route path={ROUTES.profile} element={<Profile />} />
        <Route path={ROUTES.patients} element={<RoleGuard role={role} allowed={['medecin', 'secretaire']}><Patients /></RoleGuard>} />
        <Route path={ROUTES.patientRecord} element={<RoleGuard role={role} allowed={['medecin', 'secretaire']}><PatientMedicalRecord /></RoleGuard>} />
        <Route path={ROUTES.addPatient} element={<RoleGuard role={role} allowed={['medecin', 'secretaire']}><AddPatient /></RoleGuard>} />
        <Route path={ROUTES.appointments} element={<RoleGuard role={role} allowed={['medecin', 'secretaire']}><Appointments /></RoleGuard>} />
        <Route path={ROUTES.consultation} element={<RoleGuard role={role} allowed={['medecin']}><Consultation /></RoleGuard>} />
        <Route path={ROUTES.aiExplainability} element={<RoleGuard role={role} allowed={['medecin']}><AiExplainability /></RoleGuard>} />
        <Route path={ROUTES.prescription} element={<RoleGuard role={role} allowed={['medecin']}><Prescription /></RoleGuard>} />
        <Route path={ROUTES.analytics} element={<RoleGuard role={role} allowed={['medecin']}><Analytics /></RoleGuard>} />
        <Route path={ROUTES.messages} element={<Messages />} />
        <Route path={ROUTES.audit} element={<RoleGuard role={role} allowed={['admin']}><Audit /></RoleGuard>} />
        <Route path={ROUTES.queueMonitor} element={<RoleGuard role={role} allowed={['admin']}><QueueMonitor /></RoleGuard>} />
        <Route path={ROUTES.systemDiagnostics} element={<RoleGuard role={role} allowed={['admin']}><SystemDiagnostics /></RoleGuard>} />
        <Route path={ROUTES.admin} element={<RoleGuard role={role} allowed={['admin']}><UserManagement /></RoleGuard>} />
        <Route path={ROUTES.settings} element={<RoleGuard role={role} allowed={['admin']}><Settings /></RoleGuard>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  const authenticated = useSessionStore((s) => s.authenticated);
  const email = useSessionStore((s) => s.email);
  const firstName = useSessionStore((s) => s.firstName);
  const lastName = useSessionStore((s) => s.lastName);
  const role = useSessionStore((s) => s.role);
  const avatarUrl = useSessionStore((s) => s.avatarUrl);
  const backendMode = useSessionStore((s) => s.backendMode);
  const googleClientId = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim();
  const login = useSessionStore((s) => s.login);
  const logout = useSessionStore((s) => s.logout);

  const authHandlers = useMemo(
    () => ({
      logout: () => {
        logout();
        forceClearSession();
      },
    }),
    [logout],
  );
  const displayName = `${firstName} ${lastName}`.trim();

  const handleLogin = async ({
    email,
    role: localRole,
    password,
    backendMode,
  }: {
    email: string;
    role: UserRole;
    password?: string;
    backendMode: 'mock' | 'api';
  }) => {
    if (backendMode === 'mock') {
      login({ email, role: localRole, backendMode: 'mock' });
      return;
    }
    if (!password?.trim()) {
      throw new Error('Mot de passe requis.');
    }
    const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000';
    const jwt = await djangoApi.obtainToken(
      { baseUrl },
      {
        username: email.trim().toLowerCase(),
        password: password.trim(),
      },
    );
    const me = await djangoApi.authMe({ baseUrl, token: jwt.access, refreshToken: jwt.refresh });
    login({
      email: me.email || email,
      role: me.role,
      token: jwt.access,
      refreshToken: jwt.refresh,
      backendMode: 'api',
      firstName: me.first_name || '',
      lastName: me.last_name || '',
      avatarUrl: me.avatar_url || '',
    });
  };


  const handleGoogleLogin = async (idToken: string) => {
    const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000';
    const auth = await djangoApi.googleLogin(
      { baseUrl },
      { id_token: idToken },
    );
    login({
      email: auth.me.email,
      role: auth.me.role,
      token: auth.access,
      refreshToken: auth.refresh,
      backendMode: 'api',
      firstName: auth.me.first_name || '',
      lastName: auth.me.last_name || '',
      avatarUrl: auth.me.avatar_url || '',
    });
  };
  const handleRegister = async ({
    email,
    firstName,
    lastName,
    role: localRole,
    password,
    passwordConfirm,
    backendMode,
    avatarFile,
  }: {
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    password: string;
    passwordConfirm: string;
    backendMode: 'mock' | 'api';
    avatarFile?: File | null;
  }): Promise<RegisterResult> => {
    if (password !== passwordConfirm) {
      throw new Error('Les mots de passe ne correspondent pas.');
    }
    if (backendMode === 'mock') {
      login({ email, role: localRole, backendMode: 'mock', firstName, lastName });
      return { status: 'logged_in' };
    }
    const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000';
    const normalizedEmail = email.trim().toLowerCase();
    let registerResult;
    if (avatarFile) {
      const form = new FormData();
      form.append('email', normalizedEmail);
      form.append('first_name', firstName.trim());
      form.append('last_name', lastName.trim());
      form.append('role', localRole);
      form.append('password', password.trim());
      form.append('password_confirm', passwordConfirm.trim());
      form.append('avatar', avatarFile);
      registerResult = await djangoApi.register({ baseUrl }, form);
    } else {
      registerResult = await djangoApi.register(
        { baseUrl },
        {
          email: normalizedEmail,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          role: localRole,
          password: password.trim(),
          password_confirm: passwordConfirm.trim(),
        },
      );
    }

    if (registerResult.requires_admin_approval) {
      return {
        status: 'pending_approval',
        message: registerResult.detail || 'Compte medecin cree. En attente de validation admin avant acces.',
      };
    }

    const jwt = await djangoApi.obtainToken(
      { baseUrl },
      {
        username: normalizedEmail,
        password: password.trim(),
      },
    );
    const me = await djangoApi.authMe({ baseUrl, token: jwt.access, refreshToken: jwt.refresh });
    login({
      email: me.email || email,
      role: me.role,
      token: jwt.access,
      refreshToken: jwt.refresh,
      backendMode: 'api',
      firstName: me.first_name || firstName,
      lastName: me.last_name || lastName,
      avatarUrl: me.avatar_url || '',
    });
    return { status: 'logged_in' };
  };

  const storageScope = backendMode === 'mock' ? 'shared' : email;

  return (
    <ToastProvider>
      <AppDataProvider storageScope={storageScope}>
        <Router>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route
                path={ROUTES.patientResults}
                element={<PatientResults />}
              />
              <Route
                path={ROUTES.login}
                element={
                  authenticated ? (
                    <Navigate to={getRoleLandingPath(role)} replace />
                  ) : (
                    <Login onLogin={handleLogin} onGoogleLogin={handleGoogleLogin} googleEnabled={Boolean(googleClientId)} />
                  )
                }
              />
              <Route
                path={ROUTES.register}
                element={
                  authenticated ? (
                    <Navigate to={getRoleLandingPath(role)} replace />
                  ) : (
                    <Register onRegister={handleRegister} onGoogleLogin={handleGoogleLogin} googleEnabled={Boolean(googleClientId)} />
                  )
                }
              />
              <Route
                path="/*"
                element={
                  <RequireAuth isAuthenticated={authenticated}>
                    <ProtectedApp onLogout={authHandlers.logout} role={role} email={email} displayName={displayName} avatarUrl={avatarUrl} />
                  </RequireAuth>
                }
              />
            </Routes>
          </Suspense>
        </Router>
      </AppDataProvider>
    </ToastProvider>
  );
}





