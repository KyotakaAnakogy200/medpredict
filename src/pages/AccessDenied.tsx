import { ArrowRight, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UserRole } from '../stores/sessionStore';

type AccessDeniedProps = {
  redirectTo: string;
  role: UserRole;
};

function roleLabel(role: UserRole) {
  if (role === 'admin') return 'Administrateur';
  if (role === 'medecin') return 'Medecin';
  if (role === 'secretaire') return 'Secretaire';
  return 'Patient';
}

export default function AccessDenied({ redirectTo, role }: AccessDeniedProps) {
  return (
    <div className="page-shell">
      <section className="surface-card p-6 sm:p-8 max-w-2xl">
        <div className="flex items-start gap-4">
          <div className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
            <ShieldAlert size={24} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Acces refuse</h1>
            <p className="mt-2 text-sm font-medium text-slate-600">
              Cette fonctionnalite n est pas disponible pour le role <span className="font-extrabold">{roleLabel(role)}</span>.
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              Utilisez les pages autorisees pour votre session.
            </p>

            <Link
              to={redirectTo}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-extrabold text-white shadow-sm shadow-primary/20"
            >
              Retour au tableau de bord
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
