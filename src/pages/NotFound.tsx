import { Link } from 'react-router-dom';
import { Home, ArrowLeft } from 'lucide-react';
import { ROUTES } from '../routes';

export default function NotFound() {
  return (
    <div className="min-h-[60vh] grid place-items-center">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl shadow-sm p-8 text-center">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-primary">Erreur 404</p>
        <h1 className="mt-3 text-3xl font-extrabold text-slate-900">Page introuvable</h1>
        <p className="mt-2 text-sm text-slate-500 font-medium">
          La page demandee n existe pas ou a ete deplacee.
        </p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <Link
            to={ROUTES.dashboard}
            className="h-11 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-blue-600 transition-all"
          >
            <Home size={16} />
            Tableau de bord
          </Link>
          <button
            onClick={() => window.history.back()}
            className="h-11 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 transition-all"
          >
            <ArrowLeft size={16} />
            Retour
          </button>
        </div>
      </div>
    </div>
  );
}
