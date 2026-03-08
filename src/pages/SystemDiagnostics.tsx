import { useEffect, useState } from 'react';
import { useAppData } from '../data/appData';

type StorageEstimate = { quota?: number; usage?: number };

export default function SystemDiagnostics() {
  const { pendingOps, readOnlyMode, invalidImportAttempts, auditLogs } = useAppData();
  const [online, setOnline] = useState<boolean>(navigator.onLine);
  const [estimate, setEstimate] = useState<StorageEstimate>({});

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!navigator.storage?.estimate) return;
    navigator.storage.estimate().then((e) => setEstimate({ quota: e.quota, usage: e.usage }));
  }, []);

  const usagePct =
    estimate.quota && estimate.usage ? Math.min(100, Math.round((estimate.usage / estimate.quota) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Diagnostic Systeme</h1>
        <p className="text-sm text-slate-500 font-medium mt-1">Etat runtime, stockage local, file offline et securite.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card title="Connexion" value={online ? 'En ligne' : 'Hors ligne'} tone={online ? 'emerald' : 'amber'} />
        <Card title="Mode ecriture" value={readOnlyMode ? 'Lecture seule' : 'Normal'} tone={readOnlyMode ? 'rose' : 'emerald'} />
        <Card title="Queue offline" value={`${pendingOps.length} op`} tone={pendingOps.length > 0 ? 'amber' : 'emerald'} />
        <Card title="Imports invalides" value={String(invalidImportAttempts)} tone={invalidImportAttempts > 0 ? 'amber' : 'emerald'} />
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">Stockage local</h2>
        <p className="text-sm text-slate-600">Utilisation estimee: {usagePct}%</p>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full bg-primary" style={{ width: `${usagePct}%` }} />
        </div>
        <p className="text-xs text-slate-500">
          Usage: {estimate.usage ? `${Math.round(estimate.usage / 1024)} KB` : 'n/a'} / Quota:{' '}
          {estimate.quota ? `${Math.round(estimate.quota / 1024)} KB` : 'n/a'}
        </p>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6">
        <h2 className="text-lg font-extrabold text-slate-900 mb-3">Dernieres entrees audit</h2>
        <div className="space-y-2 max-h-64 overflow-y-auto no-scrollbar">
          {auditLogs.slice(0, 12).map((a) => (
            <div key={a.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60">
              <p className="text-xs font-bold text-slate-800">{a.action}</p>
              <p className="text-[11px] text-slate-500">
                {a.target || 'n/a'} • {new Date(a.at).toLocaleString()}
              </p>
            </div>
          ))}
          {auditLogs.length === 0 && <p className="text-xs text-slate-500">Aucune entree.</p>}
        </div>
      </section>
    </div>
  );
}

function Card({ title, value, tone }: { title: string; value: string; tone: 'emerald' | 'amber' | 'rose' }) {
  const toneMap: Record<typeof tone, string> = {
    emerald: 'text-emerald-700 bg-emerald-50 border-emerald-100',
    amber: 'text-amber-700 bg-amber-50 border-amber-100',
    rose: 'text-rose-700 bg-rose-50 border-rose-100',
  };
  return (
    <div className={`rounded-2xl border p-4 ${toneMap[tone]}`}>
      <p className="text-[11px] uppercase tracking-widest font-bold opacity-70">{title}</p>
      <p className="text-xl font-extrabold mt-1">{value}</p>
    </div>
  );
}
