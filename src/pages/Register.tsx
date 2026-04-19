import { Stethoscope, Mail, Lock, Eye, EyeOff, ArrowRight, UserRound, Camera, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { BackendMode, UserRole } from '../stores/sessionStore';
import { ROUTES } from '../routes';
import { useThemeStore } from '../stores/themeStore';

export default function Register({
  onRegister,
  onGoogleLogin,
  googleEnabled,
}: {
  onRegister: (payload: {
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    password: string;
    passwordConfirm: string;
    backendMode: BackendMode;
    avatarFile?: File | null;
  }) => Promise<{ status: 'logged_in' | 'pending_approval'; message?: string }>;
  onGoogleLogin?: (idToken: string) => Promise<void>;
  googleEnabled?: boolean;
}) {
  const authModeEnv = import.meta.env.VITE_AUTH_MODE as BackendMode | undefined;
  const allowMockMode = (import.meta.env.VITE_ENABLE_MOCK_MODE as string | undefined) === '1';
  const backendMode: BackendMode = authModeEnv === 'mock' && allowMockMode ? 'mock' : 'api';
  const googleClientId = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim();
  const showGoogleButton = backendMode === 'api' && Boolean(googleEnabled && onGoogleLogin && googleClientId);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<UserRole>('patient');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview('');
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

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
            setGoogleError(err instanceof Error ? err.message : 'Inscription Google impossible.');
          } finally {
            if (mounted) setGoogleLoading(false);
          }
        },
      });

      googleButtonRef.current.innerHTML = '';
      const width = Math.min(420, Math.max(220, googleButtonRef.current.clientWidth || 360));
      google.accounts.id.renderButton(googleButtonRef.current, {
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        text: 'signup_with',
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
        className="relative z-10 w-full max-w-xl"
      >
        <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/92 shadow-2xl shadow-slate-300/30 backdrop-blur-xl">
          <div className="bg-gradient-to-r from-primary to-sky-500 px-6 py-5 text-white sm:px-8">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20">
                <Stethoscope size={28} />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">Creer un compte</h1>
                <p className="text-xs font-semibold text-blue-100">Inscription patient ou medecin</p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setError('');
                setSuccess('');
                setLoading(true);
                try {
                  const result = await onRegister({
                    email,
                    firstName,
                    lastName,
                    role,
                    password,
                    passwordConfirm,
                    backendMode,
                    avatarFile,
                  });
                  if (result.status === 'pending_approval') {
                    setSuccess(
                      result.message ||
                        'Compte medecin cree avec succes. Un administrateur doit maintenant l activer avant votre premiere connexion.',
                    );
                  }
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Inscription impossible');
                } finally {
                  setLoading(false);
                }
              }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="register-first-name" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                    Prenom
                  </label>
                  <input
                    id="register-first-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Fatoumata"
                    className="input"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="register-last-name" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                    Nom
                  </label>
                  <input
                    id="register-last-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Diallo"
                    className="input"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="register-email" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Email
                </label>
                <div className="group relative">
                  <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-primary" />
                  <input
                    id="register-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    placeholder="email@cabinet.com"
                    className="w-full rounded-2xl border border-slate-200/80 bg-white py-3.5 pl-12 pr-4 text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-primary/10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="register-role" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Role
                </label>
                <select
                  id="register-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="input"
                >
                  <option value="medecin">Medecin</option>
                  <option value="patient">Patient</option>
                </select>
                <p className="text-[11px] font-medium text-slate-500">
                  Les comptes administrateur et secretaire sont crees uniquement par l administration.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="register-avatar" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Photo de profil
                </label>
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3">
                  <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-white text-[10px] font-bold text-slate-400">
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="Apercu avatar" className="size-full object-cover" />
                    ) : (
                      'N/A'
                    )}
                  </div>
                  <label
                    htmlFor="register-avatar"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Camera size={14} />
                    Choisir une image
                  </label>
                  <input
                    id="register-avatar"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="register-password" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Mot de passe
                </label>
                <div className="group relative">
                  <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="register-password"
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
                    aria-label="Afficher ou masquer le mot de passe"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="register-password-confirm" className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Confirmation mot de passe
                </label>
                <div className="group relative">
                  <UserRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="register-password-confirm"
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    type={showConfirm ? 'text' : 'password'}
                    placeholder="Confirmer le mot de passe"
                    className="w-full rounded-2xl border border-slate-200/80 bg-white py-3.5 pl-12 pr-12 text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-primary/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-700"
                    aria-label="Afficher ou masquer la confirmation du mot de passe"
                  >
                    {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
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
                  <p className="text-[11px] font-semibold text-slate-500">Avec Google, un nouveau compte est cree en role patient.</p>
                  {googleLoading ? <p className="text-[11px] font-semibold text-slate-500">Inscription Google...</p> : null}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={!email.trim() || !password || !passwordConfirm || loading}
                className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-sm font-extrabold text-white shadow-xl shadow-primary/25 transition-all hover:bg-blue-600 active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Creation...' : 'S inscrire'}
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </button>
              {success ? <p className="text-xs font-semibold text-emerald-700">{success}</p> : null}
              {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}
              {googleError ? <p className="text-xs font-semibold text-rose-600">{googleError}</p> : null}
            </form>
          </div>

          <div className="border-t border-slate-100 bg-slate-50/80 p-5 text-center text-xs font-semibold text-slate-500">
            Deja un compte ?{' '}
            <Link to={ROUTES.login} className="text-primary hover:underline">
              Se connecter
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
