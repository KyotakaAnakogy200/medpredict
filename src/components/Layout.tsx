import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Calendar,
  Stethoscope,
  BarChart3,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  ShieldCheck,
  ClipboardList,
  Activity,
  MonitorCheck,
  MessageSquare,
  FileText,
  UserPlus,
  LogOut,
  UserRound,
  BrainCircuit,
  Moon,
  Sun,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { ROUTES } from '../routes';
import { useAppData } from '../data/appData';
import type { UserRole } from '../stores/sessionStore';
import { useThemeStore } from '../stores/themeStore';

const commonLinks = [
  { name: 'Tableau de bord', icon: LayoutDashboard, path: ROUTES.dashboard },
  { name: 'Patients', icon: Users, path: ROUTES.patients },
  { name: 'Rendez-vous', icon: Calendar, path: ROUTES.appointments },
  { name: 'Messages', icon: MessageSquare, path: ROUTES.messages },
  { name: 'Profil', icon: UserRound, path: ROUTES.profile },
];

const medecinLinks = [
  ...commonLinks,
  { name: 'Consultations', icon: Stethoscope, path: ROUTES.consultation },
  { name: 'Explicabilite IA', icon: BrainCircuit, path: ROUTES.aiExplainability },
  { name: 'Ordonnances', icon: FileText, path: ROUTES.prescription },
  { name: 'Statistiques', icon: BarChart3, path: ROUTES.analytics },
];

const secretaireLinks = [
  ...commonLinks,
  { name: 'Ajouter patient', icon: UserPlus, path: ROUTES.addPatient },
];

const adminLinks = [
  { name: 'Tableau de bord', icon: LayoutDashboard, path: ROUTES.dashboard },
  { name: 'Messages', icon: MessageSquare, path: ROUTES.messages },
  { name: 'Profil', icon: UserRound, path: ROUTES.profile },
  { name: 'Administration', icon: ShieldCheck, path: ROUTES.admin },
  { name: 'Audit', icon: ClipboardList, path: ROUTES.audit },
  { name: 'Queue', icon: Activity, path: ROUTES.queueMonitor },
  { name: 'Systeme', icon: MonitorCheck, path: ROUTES.systemDiagnostics },
  { name: 'Parametres', icon: Settings, path: ROUTES.settings },
];

const patientLinks = [
  { name: 'Accueil', icon: LayoutDashboard, path: ROUTES.patientPortal },
  { name: 'Resultats', icon: FileText, path: ROUTES.patientResults },
  { name: 'Profil', icon: UserRound, path: ROUTES.profile },
];

function roleLabel(role: UserRole) {
  if (role === 'admin') return 'Administrateur';
  if (role === 'medecin') return 'Medecin';
  if (role === 'patient') return 'Patient';
  return 'Secretaire';
}

export default function Layout({
  children,
  onLogout,
  role,
  email,
  displayName,
  avatarUrl,
}: {
  children: React.ReactNode;
  onLogout: () => void;
  role: UserRole;
  email: string;
  displayName?: string;
  avatarUrl?: string;
}) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const { isHydrating } = useAppData();

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarUrl]);

  const isActivePath = (path: string) =>
    location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));

  const sidebarLinks =
    role === 'admin' ? adminLinks : role === 'medecin' ? medecinLinks : role === 'patient' ? patientLinks : secretaireLinks;

  const pageTitle = sidebarLinks.find((l) => isActivePath(l.path))?.name || 'MedPredict';
  const userDisplayName = displayName?.trim() || email || 'Utilisateur';
  const userInitials =
    userDisplayName
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => x[0]?.toUpperCase())
      .join('')
      .slice(0, 2) || 'U';

  return (
    <div className="flex h-dvh overflow-hidden bg-transparent">
      <aside className="hidden w-72 shrink-0 lg:flex flex-col border-r border-slate-200/70 bg-white/85 backdrop-blur-xl">
        <div className="p-6 flex flex-col h-full">
          <div className="mb-7 flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white/70 p-3">
            <div className="rounded-xl bg-primary/10 p-2 text-primary shadow-sm">
              <Stethoscope size={24} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold leading-none text-slate-900">MedPredict</h1>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Smart Medical Office</p>
            </div>
          </div>

          <nav className="flex-1 space-y-1.5 soft-scrollbar overflow-y-auto pr-1">
            {sidebarLinks.map((link) => {
              const Icon = link.icon;
              const isActive = isActivePath(link.path);
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-200 ${
                    isActive
                      ? 'bg-primary text-white shadow-lg shadow-primary/20 ring-1 ring-primary/20'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-primary'
                  }`}
                >
                  <Icon size={18} className={isActive ? 'text-white' : 'text-slate-400 group-hover:text-primary'} />
                  <span className={isActive ? 'font-extrabold' : 'font-semibold'}>{link.name}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-6 rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm">
            <div className="flex items-center gap-3">
              {avatarUrl && !avatarLoadError ? (
                <img
                  src={avatarUrl}
                  alt="Avatar"
                  className="size-10 rounded-full border-2 border-white object-cover shadow-sm"
                  onError={() => setAvatarLoadError(true)}
                />
              ) : (
                <div className="grid size-10 place-items-center rounded-full border-2 border-white bg-primary/10 text-xs font-extrabold text-primary shadow-sm">
                  {userInitials}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{userDisplayName}</p>
                <p className="truncate text-[11px] font-semibold text-slate-500">{roleLabel(role)}</p>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut size={14} />
              Deconnexion
            </button>
          </div>
        </div>
      </aside>

      {mobileMenuOpen && (
        <button
          aria-label="Fermer le menu"
          className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 h-dvh w-[84vw] max-w-[22rem] border-r border-slate-200 bg-white/95 backdrop-blur-xl transition-transform duration-200 lg:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-primary/10 p-2 text-primary">
              <Stethoscope size={22} />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 leading-none">MedPredict</h1>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Smart Medical Office</p>
            </div>
          </div>
          <button
            aria-label="Fermer"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="h-[calc(100dvh-80px)] overflow-y-auto p-4 space-y-1.5 soft-scrollbar">
          {sidebarLinks.map((link) => {
            const Icon = link.icon;
            const isActive = isActivePath(link.path);
            return (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                  isActive
                    ? 'bg-primary text-white shadow-md shadow-primary/20'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon size={18} />
                <span className={isActive ? 'font-extrabold' : 'font-semibold'}>{link.name}</span>
              </Link>
            );
          })}

          <div className="mt-4 border-t border-slate-100 pt-4 space-y-2">
            <button
              onClick={toggleTheme}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
            </button>
            <button
              onClick={onLogout}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <LogOut size={14} />
              Deconnexion
            </button>
          </div>
        </nav>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="shell-header sticky top-0 z-20 flex h-16 sm:h-20 items-center justify-between px-3 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{pageTitle}</h2>
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">Bon retour, {userDisplayName}</p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden md:block">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                aria-label="Recherche globale"
                title="Recherche globale"
                placeholder="Rechercher patients, dossiers..."
                className="w-64 rounded-xl border border-slate-200/80 bg-white/85 py-2 pl-10 pr-3 text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <button
              aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'}
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200/80 bg-white/90 p-2.5 text-slate-600 transition hover:bg-slate-50"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              aria-label="Ouvrir les notifications"
              className="relative rounded-xl border border-slate-200/80 bg-white/90 p-2.5 text-slate-600 transition hover:bg-slate-50"
            >
              <Bell size={19} />
              <span className="absolute right-2 top-2 size-2 rounded-full border-2 border-white bg-rose-500" />
            </button>
            <button
              onClick={onLogout}
              className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:flex"
            >
              <LogOut size={14} />
              Deconnexion
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl bg-primary p-2.5 text-white shadow-lg shadow-primary/25 lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu size={20} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-transparent px-3 py-3 pb-24 sm:px-6 sm:py-5 lg:px-8 lg:py-6 lg:pb-8 soft-scrollbar">
          {isHydrating ? (
            <div className="mx-auto w-full max-w-7xl space-y-4 sm:space-y-6">
              <div className="surface-card p-5 sm:p-6">
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700">
                  <span className="size-4 rounded-full border-2 border-slate-300 border-t-primary animate-spin" />
                  Synchronisation des donnees...
                </div>
                <p className="mt-2 text-xs font-medium text-slate-500">
                  Chargement des patients, rendez-vous et permissions de votre session.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="h-32 rounded-2xl border border-slate-200 bg-white animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="mx-auto w-full max-w-7xl"
            >
              {children}
            </motion.div>
          )}
        </div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/92 px-2 pb-1 pt-1 backdrop-blur-xl lg:hidden">
        <ul className="grid h-16 grid-cols-5 gap-1">
          {sidebarLinks.slice(0, 5).map((link) => {
            const Icon = link.icon;
            const isActive = isActivePath(link.path);
            return (
              <li key={link.path}>
                <Link
                  to={link.path}
                  className={`flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl transition ${
                    isActive ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <Icon size={17} />
                  <span className="line-clamp-1 px-1 text-center text-[10px] font-semibold leading-none">{link.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
