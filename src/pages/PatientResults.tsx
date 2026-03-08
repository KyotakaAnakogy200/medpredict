import { AlertTriangle, BrainCircuit, CheckCircle2, FileText, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ROUTES } from '../routes';
import { djangoApi, type PublicConsultationResult } from '../services/djangoApi';

function formatDate(value?: string | null) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('fr-FR');
}

export default function PatientResults() {
  const [searchParams] = useSearchParams();
  const [accessId, setAccessId] = useState(searchParams.get('id') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PublicConsultationResult | null>(null);

  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
    }),
    [],
  );

  const fetchResult = async (idInput?: string) => {
    const id = (idInput ?? accessId).trim();
    if (!id) {
      setError('Veuillez saisir votre identifiant de resultat.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const payload = await djangoApi.getPublicConsultationResult(apiConfig, id);
      setResult(payload);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Resultat introuvable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fromQuery = (searchParams.get('id') || '').trim();
    if (!fromQuery) return;
    setAccessId(fromQuery);
    void fetchResult(fromQuery);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-6 sm:py-10">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Acces patient aux resultats</h1>
              <p className="text-sm text-slate-500 font-medium mt-1">
                Entrez l identifiant securise recu par email pour consulter vos resultats.
              </p>
            </div>
            <Link to={ROUTES.login} className="text-xs font-bold text-primary hover:underline">
              Espace professionnel
            </Link>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={accessId}
                onChange={(e) => setAccessId(e.target.value.toUpperCase())}
                placeholder="Ex: MPR-XXXXXXXX..."
                className="w-full pl-9 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <button
              onClick={() => { void fetchResult(); }}
              disabled={loading}
              className="h-11 px-4 rounded-xl bg-primary text-white text-sm font-extrabold hover:bg-blue-600 disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : null}
              {loading ? 'Verification...' : 'Consulter'}
            </button>
          </div>

          {error ? (
            <div className="mt-4 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-sm font-semibold flex items-start gap-2">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              {error}
            </div>
          ) : null}
        </div>

        {result ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Patient</p>
                <p className="text-sm font-extrabold text-slate-900 mt-1">
                  {result.patient.first_name} {result.patient.last_name}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Finalise le</p>
                <p className="text-sm font-extrabold text-slate-900 mt-1">{formatDate(result.consultation.finalized_at)}</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Expire le</p>
                <p className="text-sm font-extrabold text-slate-900 mt-1">{formatDate(result.expires_at)}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 mb-2">
                <FileText size={16} className="text-primary" />
                <p className="text-sm font-extrabold text-slate-900">Diagnostic medical</p>
              </div>
              <p className="text-sm font-semibold text-slate-700">{result.consultation.diagnosis || 'Non renseigne.'}</p>
              <p className="text-xs text-slate-500 mt-2">{result.consultation.doctor_notes || 'Aucune note medecin.'}</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <p className="text-sm font-extrabold text-slate-900">Symptomes enregistres</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(result.consultation.symptoms || []).length === 0 ? (
                  <p className="text-xs font-medium text-slate-500">Aucun symptome renseigne.</p>
                ) : (
                  (result.consultation.symptoms || []).map((symptom) => (
                    <span key={symptom} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      {symptom}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 mb-3">
                <BrainCircuit size={16} className="text-primary" />
                <p className="text-sm font-extrabold text-slate-900">Analyse IA associee</p>
              </div>
              <div className="space-y-2">
                {(result.consultation.ai_predictions || []).length === 0 ? (
                  <p className="text-xs font-medium text-slate-500">Aucune suggestion IA enregistree.</p>
                ) : (
                  (result.consultation.ai_predictions || []).slice(0, 3).map((row) => (
                    <div key={`${row.disease}-${row.confidence}`} className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <p className="text-xs font-extrabold text-slate-900">{row.disease}</p>
                      <p className="text-[11px] font-semibold text-slate-600 mt-0.5">Confiance: {row.confidence}%</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800">
              {result.legal_notice || 'Outil d aide a la decision: ce resultat ne remplace pas un avis medical.'}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
