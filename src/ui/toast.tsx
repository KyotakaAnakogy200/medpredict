import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

type ToastType = 'success' | 'error' | 'info';
type ToastItem = { id: string; message: string; type: ToastType };

type ToastContextType = {
  pushToast: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextType | null>(null);

function tone(type: ToastType) {
  if (type === 'success') return 'bg-emerald-600';
  if (type === 'error') return 'bg-rose-600';
  return 'bg-slate-900';
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const value = useMemo<ToastContextType>(
    () => ({
      pushToast: (message, type = 'info') => {
        const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        setToasts((prev) => [...prev, { id, message, type }]);
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 3200);
      },
    }),
    [],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[70] space-y-2 w-[min(92vw,360px)]">
        {toasts.map((t) => (
          <div key={t.id} className={`${tone(t.type)} text-white text-sm font-semibold px-4 py-3 rounded-xl shadow-lg`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}
