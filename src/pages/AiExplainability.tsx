import { Loader2, Plus, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { djangoApi, type PredictionResult } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';

const demoPredictions: PredictionResult = {
  predictions: [
    {
      disease: 'Grippe',
      confidence: 78.2,
      model_confidence: 71.4,
      matched_symptoms: ['Fievre', 'Toux', 'Fatigue'],
      reason: 'Correspondance forte avec les symptomes renseignes.',
      source: 'mock',
    },
    {
      disease: 'Covid-19',
      confidence: 16.1,
      model_confidence: 13.7,
      matched_symptoms: ['Fievre', 'Toux'],
      reason: 'Correspondance moderee, verification clinique recommandee.',
      source: 'mock',
    },
    {
      disease: 'Rhume',
      confidence: 5.7,
      model_confidence: 4.9,
      matched_symptoms: ['Toux'],
      reason: 'Correspondance faible, considerer des diagnostics alternatifs.',
      source: 'mock',
    },
  ],
  metadata: {
    recognized_symptoms: ['Fievre', 'Toux', 'Fatigue'],
    unknown_symptoms: [],
    coverage: 100,
    mode: 'mock',
  },
  legal_notice: 'Outil d aide a la decision: ce resultat ne remplace pas un avis medical.',
};

export default function AiExplainability() {
  const { pushToast } = useToast();
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const isApiMode = backendMode === 'api' && Boolean(token);
  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: token || undefined,
    }),
    [token],
  );

  const [symptoms, setSymptoms] = useState<string[]>(['fievre', 'toux']);
  const [symptomInput, setSymptomInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<PredictionResult>(demoPredictions);

  const addSymptom = () => {
    const clean = symptomInput.trim();
    if (!clean) return;
    if (symptoms.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      pushToast('Symptome deja ajoute.', 'info');
      return;
    }
    setSymptoms((prev) => [clean, ...prev]);
    setSymptomInput('');
  };

  const removeSymptom = (value: string) => {
    setSymptoms((prev) => prev.filter((s) => s !== value));
  };

  const analyze = async () => {
    if (symptoms.length === 0) {
      pushToast('Ajoutez au moins un symptome.', 'error');
      return;
    }
    try {
      setIsAnalyzing(true);
      if (!isApiMode) {
        setResult(demoPredictions);
        pushToast('Apercu IA charge.', 'info');
        return;
      }
      const payload = await djangoApi.predictDiagnosis(apiConfig, symptoms);
      setResult(payload);
      pushToast('Analyse IA terminee.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Analyse IA impossible', 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const metadata = result.metadata || {};
  const recognizedSymptoms = metadata.recognized_symptoms || [];
  const unknownSymptoms = metadata.unknown_symptoms || [];
  const coverage = typeof metadata.coverage === 'number' ? metadata.coverage : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Explicabilite IA</h1>
        <p className="text-sm text-slate-500 font-medium mt-1">Vue legere des predictions pour la consultation.</p>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={symptomInput}
            onChange={(e) => setSymptomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addSymptom();
              }
            }}
            placeholder="Ajouter un symptome (ex. dyspnee, fievre, toux)"
            className="input flex-1"
          />
          <button
            onClick={addSymptom}
            className="h-10 px-3 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
          >
            <Plus size={14} />
            Ajouter
          </button>
          <button
            onClick={() => {
              void analyze();
            }}
            disabled={isAnalyzing || symptoms.length === 0}
            className="h-10 px-4 rounded-xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-blue-600 disabled:opacity-60"
          >
            {isAnalyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Analyser
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {symptoms.map((s) => (
            <span
              key={s}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/5 text-primary border border-primary/10 text-xs font-bold"
            >
              {s}
              <button onClick={() => removeSymptom(s)} aria-label={`Retirer ${s}`}>
                <X size={12} />
              </button>
            </span>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600">
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">Couverture: {coverage}%</span>
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">{recognizedSymptoms.length} symptome(s) reconnu(s)</span>
          {unknownSymptoms.length > 0 ? (
            <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-700">{unknownSymptoms.length} non reconnu(s)</span>
          ) : null}
        </div>

        <div className="space-y-3">
          {(result.predictions || []).map((prediction) => (
            <article key={prediction.disease} className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-slate-900">{prediction.disease}</p>
                <p className="text-sm font-extrabold text-primary">{prediction.confidence}%</p>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, prediction.confidence))}%` }}
                />
              </div>
              {prediction.reason ? <p className="mt-2 text-xs text-slate-500">{prediction.reason}</p> : null}
            </article>
          ))}
          {(!result.predictions || result.predictions.length === 0) ? (
            <p className="text-sm font-semibold text-slate-500">Aucune prediction disponible.</p>
          ) : null}
        </div>

        <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800">
          {result.legal_notice || 'Outil d aide a la decision: ce resultat ne remplace pas un avis medical.'}
        </div>
      </section>
    </div>
  );
}


