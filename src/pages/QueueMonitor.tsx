import { useAppData } from '../data/appData';
import { Play, FastForward, Trash2 } from 'lucide-react';
import { useToast } from '../ui/toast';

export default function QueueMonitor() {
  const { pendingOps, replayNextPendingOp, replayPendingOps, clearPendingOps } = useAppData();
  const { pushToast } = useToast();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Queue Monitor</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Suivi et replay detaille des operations offline.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={pendingOps.length === 0}
            onClick={async () => {
              const op = await replayNextPendingOp();
              pushToast(op ? `Operation rejouee: ${op.action}` : 'Aucune operation en attente.', op ? 'success' : 'info');
            }}
            className="h-11 px-4 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <Play size={16} />
            Rejouer 1
          </button>
          <button
            disabled={pendingOps.length === 0}
            onClick={async () => {
              const count = await replayPendingOps();
              pushToast(`${count} operation(s) rejouee(s).`, 'success');
            }}
            className="h-11 px-4 rounded-xl bg-primary text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <FastForward size={16} />
            Rejouer tout
          </button>
          <button
            disabled={pendingOps.length === 0}
            onClick={async () => {
              await clearPendingOps();
              pushToast('Queue nettoyee.', 'info');
            }}
            className="h-11 px-4 rounded-xl bg-rose-600 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <Trash2 size={16} />
            Vider
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 text-sm font-bold text-slate-700">
          {pendingOps.length} operation(s) en attente
        </div>
        <div className="max-h-[520px] overflow-y-auto no-scrollbar">
          {pendingOps.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Queue vide. Aucune operation offline en attente.</p>
          ) : (
            pendingOps.map((op, idx) => (
              <div key={op.id} className="p-4 border-b border-slate-100 last:border-b-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">{op.action}</p>
                  <span className="text-[11px] font-semibold text-slate-500">#{pendingOps.length - idx}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{op.target || 'n/a'} • {new Date(op.at).toLocaleString()}</p>
                {op.details && <p className="text-xs text-slate-600 mt-1">{op.details}</p>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
