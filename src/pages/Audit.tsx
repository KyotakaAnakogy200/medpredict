import { useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import { useAppData } from '../data/appData';
import { createStructuredPdfBlob } from '../utils/pdf';

export default function Audit() {
  const { auditLogs, pendingOps, replayPendingOps } = useAppData();
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('Tous');
  const [running, setRunning] = useState(false);

  const actions = useMemo(() => ['Tous', ...Array.from(new Set(auditLogs.map((a) => a.action)))], [auditLogs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs.filter((a) => {
      const matchAction = actionFilter === 'Tous' || a.action === actionFilter;
      const matchQuery = !q || `${a.action} ${a.target || ''} ${a.details || ''} ${a.actor}`.toLowerCase().includes(q);
      return matchAction && matchQuery;
    });
  }, [actionFilter, auditLogs, query]);

  const exportAudit = () => {
    const lines = filtered.slice(0, 60).map((a) => `${new Date(a.at).toLocaleString()} - ${a.actor} - ${a.action} - ${a.target || '-'} - ${a.details || '-'}`);
    const blob = createStructuredPdfBlob({
      title: 'Rapport Audit MedPredict',
      subtitle: `Filtre action: ${actionFilter} | Resultats: ${filtered.length}`,
      lines,
      footer: 'Trace applicative - MedPredict',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-${new Date().toISOString().slice(0, 10)}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Audit trail</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Journal des actions applicatives et synchronisation offline.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportAudit} className="h-11 px-4 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold flex items-center gap-2">
            <Download size={16} />
            Export audit
          </button>
          <button
            disabled={running || pendingOps.length === 0}
            onClick={async () => {
              setRunning(true);
              await replayPendingOps();
              setRunning(false);
            }}
            className="h-11 px-4 rounded-xl bg-primary text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw size={16} className={running ? 'animate-spin' : ''} />
            Rejouer queue ({pendingOps.length})
          </button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="w-full pl-9 pr-3 py-2.5 bg-slate-50 rounded-xl text-sm" placeholder="Recherche action, cible, details..." aria-label="Rechercher dans l audit" />
        </div>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="px-3 py-2.5 bg-slate-50 rounded-xl text-sm font-semibold text-slate-700" aria-label="Filtrer par action">
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200">
                <th className="px-4 py-3 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Date</th>
                <th className="px-4 py-3 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Acteur</th>
                <th className="px-4 py-3 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Action</th>
                <th className="px-4 py-3 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Cible</th>
                <th className="px-4 py-3 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 200).map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/40">
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600">{new Date(a.at).toLocaleString()}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600">{a.actor}</td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-800">{a.action}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{a.target || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{a.details || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
