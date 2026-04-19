import { Stethoscope, Mail, Lock, Eye, EyeOff, ArrowRight, Headphones, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { BackendMode, UserRole } from '../stores/sessionStore';
import { ROUTES } from '../routes';
import { useThemeStore } from '../stores/themeStore';

export default function Login({
  onLogin,
  onGoogleLogin,
  googleEnabled,
}: {
  onLogin: (payload: { email: string; role: UserRole; password?: string; backendMode: BackendMode }) => Promise<void>;
  onGoogleLogin?: (idToken: string) => Promise<void>;
  googleEnabled?: boolean;
}) {
  const authModeEnv = import.meta.env.VITE_AUTH_MODE as BackendMode | undefined;
  const allowMockMode = (import.meta.env.VITE_ENABLE_MOCK_MODE as string | undefined) === '1';
  const backendMode: BackendMode = authModeEnv === 'mock' && allowMockMode ? 'mock' : 'api';
  const showRoleSelector = backendMode === 'mock';
  const googleClientId = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim();
  const showGoogleButton = backendMode === 'api' && Boolean(googleEnabled && onGoogleLogin && googleClientId);

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('medecin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleError, setGoogleError] = useState('');
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  useEffect(() => {
    if (!showGoogleButton || !onGoogleLogin || !googleButtonRef.current) return;

    let mounted = true;

    const renderGoogleButton = () => {
      if (!mounted) return;
      const google = (window as Window & { google?: any }).google;
      if (!google?.accounts?.id || !googleButtonRef.current) return;

      google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!mounted) return;
          const idToken = response?.credential?.trim();
          if (!idToken) {
            setGoogleError('Jeton Google manquant. Reessayez.');
            return;
          }
          setGoogleError('');
          setGoogleLoading(true);
          try {
            await onGoogleLogin(idToken);
          } catch (err) {
            setGoogleError(err instanceof Error ? err.message : 'Connexion Google impossible.');
          } finally {
            if (mounted) setGoogleLoading(false);
          }
        },
      });

      googleButtonRef.current.innerHTML = '';
      const width = Math.min(360, Math.max(220, googleButtonRef.current.clientWidth || 320));
      google.accounts.id.renderButton(googleButtonRef.current, {
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'pill',
        width,
      });
    };

    if ((window as Window & { google?: any }).google?.accounts?.id) {
      renderGoogleButton();
      return () => {
        mounted = false;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-google-identity="1"]');
    if (existingScript) {
      const onLoad = () => renderGoogleButton();
      const onError = () => setGoogleError('Impossible de charger Google Identity.');
      existingScript.addEventListener('load', onLoad);
      existingScript.addEventListener('error', onError);
      return () => {
        mounted = false;
        existingScript.removeEventListener('load', onLoad);
        existingScript.removeEventListener('error', onError);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = '1';
    script.onload = () => renderGoogleButton();
    script.onerror = () => setGoogleError('Impossible de charger Google Identity.');
    document.head.appendChild(script);

    return () => {
      mounted = false;
      script.onload = null;
      script.onerror = null;
    };
  }, [showGoogleButton, onGoogleLogin, googleClientId, theme]);

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-6 sm:px-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_15%,rgba(19,127,236,0.16),transparent_28%),radial-gradient(circle_at_88%_0%,rgba(19,127,236,0.12),transparent_25%),linear-gradient(180deg,#f8fbff_0%,#f2f7fc_100%)]" />
      <div className="pointer-events-none absolute -left-20 top-24 h-60 w-60 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-sky-100/70 blur-3xl" />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'}
        className="absolute right-4 top-4 z-20 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
      >
        {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        {theme === 'dark' ? 'Clair' : 'Sombre'}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/92 shadow-2xl shadow-slate-300/30 backdrop-blur-xl">
          <div className="bg-gradient-to-r from-primary to-sky-500 px-6 py-5 text-white sm:px-8">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20">
                <Stethoscope size={28} />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">MedPredict</h1>
                <p className="text-xs font-semibold text-blue-100">Plateforme clinique intelligente</p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-extrabold text-slate-900">Connexion securisee</h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                {showRoleSelector
                  ? 'Choisissez un role de demonstration puis connectez-vous.'
                  : 'Saisissez vos identifiants. Votre role est detecte automatiquement apres connexion.'}
              </p>
            </div>

            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!email.trim()) return;
                setError('');
                setLoading(true);
                try {
                  await onLogin({ email, role, password, backendMode });
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Connexion impossible');
                } finally {
                  setLoading(false);
                }
              }}
            >
              <div className="space-y-1.5">
                <label className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Email</label>
                <div className="group relative">
                  <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-primary" />
                  <input
                    aria-label="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    placeholder="docteur@cabinet.com"
                    className="w-full rounded-2xl border border-slate-200/80 bg-white py-3.5 pl-12 pr-4 text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-primary/10"
                  />
                </div>
              </div>

              {showRoleSelector ? (
                <div className="space-y-1.5">
                  <label className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Role</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="input" aria-label="Role">
                    <option value="admin">Admin</option>
                    <option value="medecin">Medecin</option>
                    <option value="secretaire">Secretaire</option>
                    <option value="patient">Patient</option>
                  </select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Mot de passe</label>
                <div className="group relative">
                  <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-primary" />
                  <input
                    aria-label="Mot de passe"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Mot de passe"
                    className="w-full rounded-2xl border border-slate-200/80 bg-white py-3.5 pl-12 pr-12 text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-primary/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {showGoogleButton ? (
                <div className="space-y-2">
                  <div className="relative flex items-center py-1">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">ou</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>
                  <div ref={googleButtonRef} className="flex min-h-[44px] items-center justify-center" />
                  {googleLoading ? <p className="text-[11px] font-semibold text-slate-500">Connexion Google...</p> : null}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={!email.trim() || loading}
                className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-sm font-extrabold text-white shadow-xl shadow-primary/25 transition-all hover:bg-blue-600 active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Connexion...' : 'Se connecter'}
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </button>
              {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}
              {googleError ? <p className="text-xs font-semibold text-rose-600">{googleError}</p> : null}
            </form>
          </div>

          <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-4 sm:px-8">
            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-semibold">
              <a
                href="mailto:pepemarcelloua@gmail.com"
                className="flex items-center gap-1.5 text-slate-500 transition-colors hover:text-slate-700"
              >
                <Headphones size={15} />
                Support
              </a>
              <span className="text-slate-300">|</span>
              <Link to={ROUTES.patientResults} className="text-slate-600 hover:text-slate-800 hover:underline">
                Resultats patient
              </Link>
              <span className="text-slate-300">|</span>
              <Link to={ROUTES.register} className="text-primary hover:underline">
                Pas de compte ? S inscrire
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
