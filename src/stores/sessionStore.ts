import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole = 'admin' | 'medecin' | 'secretaire' | 'patient';
export type BackendMode = 'mock' | 'api';

type SessionState = {
  authenticated: boolean;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string;
  role: UserRole;
  token: string;
  refreshToken: string;
  backendMode: BackendMode;
  login: (payload: {
    email: string;
    role: UserRole;
    token?: string;
    refreshToken?: string;
    backendMode?: BackendMode;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
  }) => void;
  setTokens: (payload: { token?: string; refreshToken?: string }) => void;
  updateProfile: (payload: { email?: string; firstName?: string; lastName?: string; avatarUrl?: string }) => void;
  logout: () => void;
  setBackendMode: (mode: BackendMode) => void;
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      authenticated: false,
      email: '',
      firstName: '',
      lastName: '',
      avatarUrl: '',
      role: 'medecin',
      token: '',
      refreshToken: '',
      backendMode: 'api',
      login: ({ email, role, token, refreshToken, backendMode, firstName, lastName, avatarUrl }) =>
        set({
          authenticated: true,
          email: email.trim().toLowerCase(),
          firstName: firstName?.trim() || '',
          lastName: lastName?.trim() || '',
          avatarUrl: avatarUrl?.trim() || '',
          role,
          token: token?.trim() || '',
          refreshToken: refreshToken?.trim() || '',
          backendMode: backendMode || 'api',
        }),
      setTokens: ({ token, refreshToken }) =>
        set((state) => ({
          token: token?.trim() || state.token,
          refreshToken: refreshToken?.trim() || state.refreshToken,
        })),
      updateProfile: ({ email, firstName, lastName, avatarUrl }) =>
        set((state) => ({
          email: email?.trim().toLowerCase() || state.email,
          firstName: firstName?.trim() ?? state.firstName,
          lastName: lastName?.trim() ?? state.lastName,
          avatarUrl: avatarUrl !== undefined ? avatarUrl : state.avatarUrl,
        })),
      logout: () =>
        set({
          authenticated: false,
          email: '',
          firstName: '',
          lastName: '',
          avatarUrl: '',
          role: 'medecin',
          token: '',
          refreshToken: '',
          backendMode: 'api',
        }),
      setBackendMode: (mode) => set({ backendMode: mode }),
    }),
    {
      name: 'medpredict.auth.session.v2',
      partialize: (state) => ({
        authenticated: state.authenticated,
        email: state.email,
        firstName: state.firstName,
        lastName: state.lastName,
        avatarUrl: state.avatarUrl,
        role: state.role,
        token: state.token,
        refreshToken: state.refreshToken,
        backendMode: state.backendMode,
      }),
    },
  ),
);

// Ensure persisted auth data is removed when explicitly logging out.
export function forceClearSession() {
  useSessionStore.setState({
    authenticated: false,
    email: '',
    firstName: '',
    lastName: '',
    avatarUrl: '',
    role: 'medecin',
    token: '',
    refreshToken: '',
    backendMode: 'api',
  });
  try {
    useSessionStore.persist.clearStorage();
  } catch {
    localStorage.removeItem('medpredict.auth.session.v2');
  }
}
