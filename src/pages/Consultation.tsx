import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  Download,
  FileText,
  Mic,
  Paperclip,
  Search,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAppData } from '../data/appData';
import { allSymptomsFr, getSymptomsByCategory, symptomCategoriesFr } from '../data/symptomsFr';
import { patientRecordPath, ROUTES } from '../routes';
import { djangoApi, type ConsultationRecord } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';

type DiagnosticCard = {
  name: string;
  confidence: number;
  description: string;
};

type AiPrediction = {
  disease: string;
  confidence: number;
  reason?: string;
  source?: string;
  model_confidence?: number;
  matched_symptoms?: string[];
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const fallbackDiagnostics: DiagnosticCard[] = [
  { name: 'Pharyngite virale', confidence: 88, description: 'Correspondances: fievre, toux seche, mal de gorge.' },
  { name: 'Grippe A', confidence: 45, description: 'Probabilite plus faible sans courbatures severes.' },
  { name: 'Angine streptococcique', confidence: 12, description: 'Peu probable. Aucun exsudat signale.' },
];

function mapAiToDiagnostics(predictions?: AiPrediction[]): DiagnosticCard[] {
  if (!predictions || predictions.length === 0) return fallbackDiagnostics;
  return predictions.slice(0, 3).map((p) => ({
    name: p.disease,
    confidence: Math.round(Number(p.confidence) || 0),
    description:
      p.reason?.trim()
      || (p.matched_symptoms && p.matched_symptoms.length > 0
        ? `Symptomes relies: ${p.matched_symptoms.join(', ')}.`
        : 'Suggestion IA basee sur les symptomes saisis.'),
  }));
}

function formatDate(value?: string) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('fr-FR');
}

function normalizeSymptom(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickRandomSymptomsFromCatalog(count = 8): string[] {
  const copy = [...allSymptomsFr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(1, Math.min(count, copy.length)));
}
export default function Consultation() {
  const { patients, selectedPatient, selectPatient } = useAppData();
  const { pushToast } = useToast();
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: token || undefined,
    }),
    [token],
  );
  const isApiMode = backendMode === 'api' && Boolean(token);

  const [symptoms, setSymptoms] = useState<string[]>(['Forte fievre', 'Toux seche', 'Fatigue']);
  const [symptomInput, setSymptomInput] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>(symptomCategoriesFr[0]?.id || 'general');
  const [clinicalExam, setClinicalExam] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [doctorNotes, setDoctorNotes] = useState('');
  const [analysisNote, setAnalysisNote] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticCard[]>(fallbackDiagnostics);
  const [aiLegalNotice, setAiLegalNotice] = useState(
    'Outil d aide: les resultats IA sont indicatifs et ne remplacent pas le diagnostic medical.',
  );
  const [history, setHistory] = useState<ConsultationRecord[]>([]);
  const [activeConsultationId, setActiveConsultationId] = useState<number | null>(null);
  const [examFile, setExamFile] = useState<File | null>(null);
  const [examDocumentUrl, setExamDocumentUrl] = useState('');
  const [examDocumentName, setExamDocumentName] = useState('');
  const [clearExamDocument, setClearExamDocument] = useState(false);
  const [isDownloadingExam, setIsDownloadingExam] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechMessage, setSpeechMessage] = useState('');
  const [resultAccessId, setResultAccessId] = useState('');
  const [resultAccessUrl, setResultAccessUrl] = useState('');
  const examInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const deferredSymptomInput = useDeferredValue(symptomInput);
  const categorySymptoms = useMemo(() => getSymptomsByCategory(activeCategoryId), [activeCategoryId]);
  const patientOptions = useMemo(
    () => patients.map((p) => ({ id: p.id, label: `${p.name} (${p.id})` })),
    [patients],
  );
  const filteredCategorySymptoms = useMemo(() => {
    const query = normalizeSymptom(deferredSymptomInput);
    if (!query) return categorySymptoms.slice(0, 24);
    return categorySymptoms
      .filter((symptom) => normalizeSymptom(symptom).includes(query))
      .slice(0, 24);
  }, [categorySymptoms, deferredSymptomInput]);
  const isFilteringSymptoms = normalizeSymptom(symptomInput) !== normalizeSymptom(deferredSymptomInput);
  const completionScore = useMemo(() => {
    let score = 0;
    if (symptoms.length > 0) score += 25;
    if (clinicalExam.trim()) score += 25;
    if (diagnosis.trim()) score += 25;
    if (doctorNotes.trim() || examFile || examDocumentName) score += 25;
    return score;
  }, [clinicalExam, diagnosis, doctorNotes, examDocumentName, examFile, symptoms.length]);

  useEffect(() => {
    const speechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    setSpeechSupported(Boolean(speechCtor));
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore stop errors on cleanup
        }
      }
    };
  }, []);

  const stopDictation = () => {
    if (!recognitionRef.current) return;
    try {
      recognitionRef.current.stop();
    } catch {
      // ignore stop errors
    }
    setIsListening(false);
    setSpeechMessage('Dictee vocale arretee.');
  };

  const startDictation = () => {
    if (!speechSupported) {
      pushToast('Dictee vocale non supportee sur ce navigateur.', 'error');
      return;
    }
    if (isListening) {
      stopDictation();
      return;
    }
    const speechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!speechCtor) {
      pushToast('Dictee vocale indisponible.', 'error');
      return;
    }
    if (!recognitionRef.current) {
      const recognition = new speechCtor();
      recognition.lang = 'fr-FR';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result?.isFinal) transcript += `${result[0]?.transcript || ''} `;
        }
        const clean = transcript.trim();
        if (!clean) return;
        setClinicalExam((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
        setSpeechMessage(`Texte ajoute: ${clean}`);
      };
      recognition.onerror = (event: any) => {
        setIsListening(false);
        const errorType = typeof event?.error === 'string' ? event.error : 'inconnue';
        pushToast(`Erreur dictee vocale: ${errorType}`, 'error');
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
    }
    try {
      recognitionRef.current.start();
      setIsListening(true);
      setSpeechMessage('Dictee vocale active...');
    } catch (error) {
      setIsListening(false);
      pushToast(error instanceof Error ? error.message : 'Impossible de demarrer la dictee vocale.', 'error');
    }
  };

  const clearForm = () => {
    stopDictation();
    setSymptoms([]);
    setSymptomInput('');
    setClinicalExam('');
    setDiagnosis('');
    setDoctorNotes('');
    setExamFile(null);
    setExamDocumentUrl('');
    setExamDocumentName('');
    setClearExamDocument(false);
    setDiagnostics(fallbackDiagnostics);
    setAnalysisNote('');
    setSpeechMessage('');
    setActiveConsultationId(null);
    setResultAccessId('');
    setResultAccessUrl('');
  };

  const hydrateFromConsultation = (item: ConsultationRecord) => {
    setActiveConsultationId(item.id);
    setSymptoms(item.symptoms || []);
    setClinicalExam(item.clinical_exam || '');
    setDiagnosis(item.diagnosis || '');
    setDoctorNotes(item.doctor_notes || '');
    setExamFile(null);
    setExamDocumentUrl(item.exam_document_url || '');
    setExamDocumentName(item.exam_document_name || '');
    setClearExamDocument(false);
    setDiagnostics(mapAiToDiagnostics(item.ai_predictions));
    setAiLegalNotice('Outil d aide: les resultats IA sont indicatifs et ne remplacent pas le diagnostic medical.');
    setAnalysisNote(`Consultation ${item.id} chargee.`);
    setResultAccessId(item.result_access_id || '');
    setResultAccessUrl(item.result_access_id ? `${window.location.origin}${ROUTES.patientResults}?id=${item.result_access_id}` : '');
  };

  const handleExamFileSelected = (file?: File | null) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      pushToast('Le document d examen doit etre un PDF.', 'error');
      return;
    }
    setExamFile(file);
    setExamDocumentName(file.name);
    setExamDocumentUrl('');
    setClearExamDocument(false);
    setAnalysisNote('Document PDF ajoute. Enregistrez la consultation pour le conserver.');
  };

  const removeExamDocument = () => {
    setExamFile(null);
    setExamDocumentUrl('');
    setExamDocumentName('');
    setClearExamDocument(Boolean(activeConsultationId));
    setAnalysisNote('Document d examen retire. Enregistrez pour appliquer le changement.');
  };

  const downloadExamDocument = async () => {
    if (examFile) {
      const localUrl = URL.createObjectURL(examFile);
      const link = document.createElement('a');
      link.href = localUrl;
      link.download = examFile.name;
      link.click();
      URL.revokeObjectURL(localUrl);
      return;
    }
    if (!isApiMode || !activeConsultationId || !examDocumentName) {
      pushToast('Aucun document d examen telechargeable.', 'info');
      return;
    }
    try {
      setIsDownloadingExam(true);
      const blob = await djangoApi.downloadConsultationExamFile(apiConfig, activeConsultationId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = examDocumentName || `examen-consultation-${activeConsultationId}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      pushToast('Document d examen PDF telecharge.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Telechargement du document impossible', 'error');
    } finally {
      setIsDownloadingExam(false);
    }
  };

  const loadHistory = async (targetConsultationId?: number) => {
    if (!selectedPatient?.id) {
      setHistory([]);
      setActiveConsultationId(null);
      return;
    }
    if (!isApiMode) {
      return;
    }
    try {
      setLoadingHistory(true);
      const rows = await djangoApi.listConsultations(apiConfig, { patient: selectedPatient.id });
      setHistory(rows);
      if (rows.length === 0) {
        setActiveConsultationId(null);
        return;
      }
      if (targetConsultationId) {
        const match = rows.find((r) => r.id === targetConsultationId);
        if (match) {
          hydrateFromConsultation(match);
          return;
        }
      }
      if (activeConsultationId) {
        const current = rows.find((r) => r.id === activeConsultationId);
        if (current) return;
      }
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Chargement historique impossible', 'error');
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    clearForm();
    if (selectedPatient?.id && isApiMode) {
      void loadHistory();
    } else {
      setHistory([]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPatient?.id, isApiMode]);

  const addSymptomValue = (rawValue: string) => {
    const clean = rawValue.trim();
    if (!clean) return;
    if (symptoms.some((s) => normalizeSymptom(s) === normalizeSymptom(clean))) {
      setAnalysisNote('Symptome deja ajoute.');
      return;
    }
    setSymptoms((prev) => [clean, ...prev].slice(0, 36));
    setAnalysisNote('Symptome ajoute.');
  };

  const addSymptom = () => {
    addSymptomValue(symptomInput);
    setSymptomInput('');
  };

  const addRandomSymptoms = () => {
    const pack = pickRandomSymptomsFromCatalog(8);
    setSymptoms((prev) => Array.from(new Set([...pack, ...prev])).slice(0, 36));
    setAnalysisNote('Pack aleatoire de symptomes ajoute.');
  };

  const handleAnalyze = async () => {
    if (symptoms.length === 0) {
      pushToast('Ajoutez au moins un symptome.', 'error');
      return;
    }
    setIsAnalyzing(true);
    setAnalysisNote('Analyse IA en cours...');
    try {
      if (isApiMode) {
        const result = await djangoApi.predictDiagnosis(apiConfig, symptoms);
        setDiagnostics(mapAiToDiagnostics(result.predictions));
        if (result.legal_notice?.trim()) {
          setAiLegalNotice(result.legal_notice.trim());
        }
        const recognized = result.metadata?.recognized_symptoms?.length || 0;
        const unknown = result.metadata?.unknown_symptoms?.length || 0;
        const coverage = typeof result.metadata?.coverage === 'number' ? result.metadata.coverage : null;
        setAnalysisNote(
          [
            `Analyse terminee: ${symptoms.length} symptome(s) saisi(s).`,
            `${recognized} reconnu(s)`,
            unknown > 0 ? `${unknown} non reconnu(s)` : null,
            coverage !== null ? `couverture ${coverage}%` : null,
          ]
            .filter(Boolean)
            .join(' | '),
        );
      } else {
        setDiagnostics(fallbackDiagnostics);
        setAiLegalNotice('Apercu IA affiche. Confirmez avec l evaluation clinique.');
        setAnalysisNote(`Analyse terminee: ${symptoms.length} symptome(s) evalue(s).`);
      }
    } catch (error) {
      setAnalysisNote('Analyse impossible.');
      pushToast(error instanceof Error ? error.message : 'Erreur analyse IA', 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!selectedPatient?.id) {
      pushToast('Selectionnez un patient.', 'error');
      return;
    }
    if (symptoms.length === 0) {
      pushToast('Ajoutez au moins un symptome.', 'error');
      return;
    }
    if (!isApiMode) {
      pushToast('Consultation conservee localement pour cette session.', 'info');
      return;
    }
    const patientPk = Number(selectedPatient.id);
    if (!Number.isInteger(patientPk) || patientPk <= 0) {
      pushToast('Patient invalide pour sauvegarde API.', 'error');
      return;
    }

    try {
      setIsSaving(true);
      const payload = {
        patient: patientPk,
        symptoms,
        clinical_exam: clinicalExam,
        diagnosis,
        doctor_notes: doctorNotes,
      };
      const hasDocumentMutation = Boolean(examFile) || clearExamDocument;
      const saved = hasDocumentMutation
        ? await (() => {
            const form = new FormData();
            form.append('patient', String(patientPk));
            form.append('symptoms', JSON.stringify(symptoms));
            form.append('clinical_exam', clinicalExam);
            form.append('diagnosis', diagnosis);
            form.append('doctor_notes', doctorNotes);
            if (examFile) form.append('exam_document', examFile);
            if (clearExamDocument) form.append('clear_exam_document', 'true');
            return activeConsultationId
              ? djangoApi.updateConsultation(apiConfig, activeConsultationId, form)
              : djangoApi.createConsultationRecord(apiConfig, form);
          })()
        : activeConsultationId
          ? await djangoApi.updateConsultation(apiConfig, activeConsultationId, payload)
          : await djangoApi.createConsultationRecord(apiConfig, payload);
      setActiveConsultationId(saved.id);
      setExamFile(null);
      setClearExamDocument(false);
      setExamDocumentUrl(saved.exam_document_url || '');
      setExamDocumentName(saved.exam_document_name || '');
      setDiagnostics(mapAiToDiagnostics(saved.ai_predictions));
      await loadHistory(saved.id);
      pushToast(activeConsultationId ? 'Consultation mise a jour.' : 'Consultation creee.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Sauvegarde consultation impossible', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeConsultationId) {
      pushToast('Aucune consultation selectionnee.', 'error');
      return;
    }
    if (!isApiMode) {
      clearForm();
      pushToast('Brouillon local supprime.', 'info');
      return;
    }
    try {
      await djangoApi.deleteConsultation(apiConfig, activeConsultationId);
      clearForm();
      await loadHistory();
      pushToast('Consultation supprimee.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Suppression consultation impossible', 'error');
    }
  };

  const handleFinalizeResults = async () => {
    if (!isApiMode) {
      pushToast('Finalisation indisponible dans cette configuration.', 'error');
      return;
    }
    if (!activeConsultationId) {
      pushToast('Enregistrez d abord la consultation.', 'error');
      return;
    }
    if (!diagnosis.trim()) {
      pushToast('Le diagnostic est requis avant finalisation.', 'error');
      return;
    }
    try {
      setIsFinalizing(true);
      const payload = await djangoApi.finalizeConsultationResults(apiConfig, activeConsultationId);
      setResultAccessId(payload.result_access_id);
      setResultAccessUrl(payload.public_url);
      setAnalysisNote(`Resultats finalises. ID securise: ${payload.result_access_id}. Email envoye a ${payload.recipient_email}.`);
      await loadHistory(activeConsultationId);
      pushToast('Resultats finalises et envoyes par email.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Finalisation des resultats impossible', 'error');
    } finally {
      setIsFinalizing(false);
    }
  };

  const prescriptionLink = activeConsultationId
    ? `${ROUTES.prescription}?consultationId=${activeConsultationId}`
    : ROUTES.prescription;
  const canGeneratePrescription = Boolean(selectedPatient) && (!isApiMode || Boolean(activeConsultationId));
  const hasExamDocument = Boolean(examFile || examDocumentName);
  const hasSelectedPatient = Boolean(selectedPatient?.id);

  return (
    <div className="page-shell grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 sm:gap-8 items-start">
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Nouvelle consultation</h1>
            <p className="text-sm text-slate-500 font-medium mt-1">
              {activeConsultationId ? `Consultation #${activeConsultationId}` : 'Nouveau dossier consultation'}
            </p>
            <div className="mt-3 w-full max-w-sm">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
                <span>Completude</span>
                <span>{completionScore}%</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${completionScore}%` }}
                  transition={{ duration: 0.25 }}
                  className="h-full rounded-full bg-primary"
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">

            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-extrabold border border-emerald-100 uppercase tracking-widest">
              Session active
            </span>
            {hasSelectedPatient ? (
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold border border-emerald-100 uppercase tracking-widest">
                Patient selectionne
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-[10px] font-extrabold border border-amber-100 uppercase tracking-widest">
                Patient requis
              </span>
            )}
          </div>
        </div>

        <div className="surface-card p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
          <div className="size-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 border-2 border-white shadow-sm shrink-0">
            <Search size={24} />
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Patient selectionne</p>
            {patients.length > 0 && (
              <select
                value={selectedPatient?.id || ''}
                onChange={(e) => selectPatient(e.target.value)}
                aria-label="Selectionner un patient" className="w-full sm:w-auto mb-3 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
              >
                {patientOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              {selectedPatient ? `${selectedPatient.name} - ID: ${selectedPatient.id}` : 'Patient non selectionne'}
            </h3>
            {selectedPatient ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to={patientRecordPath(selectedPatient.id)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <FileText size={14} />
                  Voir le dossier medical
                </Link>
                {selectedPatient.allergies ? (
                  <span className="max-w-full rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 break-words">
                    Allergies: {selectedPatient.allergies}
                  </span>
                ) : null}
                {selectedPatient.history ? (
                  <span className="max-w-full rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-[11px] font-bold text-blue-700 break-words">
                    Antecedents: {selectedPatient.history.length > 80 ? `${selectedPatient.history.slice(0, 80).trim()}...` : selectedPatient.history}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

{!hasSelectedPatient ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-extrabold text-amber-800">Selectionnez un patient pour demarrer la consultation et activer les actions d enregistrement.</p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-4 motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto]">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Symptomes</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{symptoms.length}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4 motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto]">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Historique</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{history.length}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4 motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto]">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Document examen</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{hasExamDocument ? 'PDF joint' : 'Aucun PDF'}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4 motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto]">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Statut</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{activeConsultationId ? 'Consultation enregistree' : 'Brouillon'}</p>
          </article>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-slate-900">Symptomes</h3>
            <button aria-label="Effacer tous les symptomes" className="text-primary text-xs font-bold hover:underline" onClick={() => setSymptoms([])}>
              Tout effacer
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Categories de symptomes</p>
            <div className="flex flex-wrap gap-2">
              {symptomCategoriesFr.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setActiveCategoryId(category.id)}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold transition-all ${
                    activeCategoryId === category.id
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {category.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative group">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              value={symptomInput}
              onChange={(e) => setSymptomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSymptom();
                }
              }}
              type="text"
              aria-label="Ajouter un symptome"
              placeholder="Rechercher des symptomes (ex. fievre, maux de tete)..."
              className="w-full pl-12 pr-4 py-4 bg-white border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-primary/5 transition-all placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/80 max-h-44 overflow-auto pr-2">
            {filteredCategorySymptoms.map((symptom) => (
              <button
                key={symptom}
                onClick={() => addSymptomValue(symptom)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
              >
                + {symptom}
              </button>
            ))}
          </div>

          {isFilteringSymptoms ? (
            <p className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary animate-pulse" />
              Filtrage des symptomes...
            </p>
          ) : null}

          {!isFilteringSymptoms && filteredCategorySymptoms.length === 0 ? (
            <p className="text-xs font-semibold text-slate-500">Aucun symptome correspondant pour cette recherche.</p>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <button onClick={addSymptom} className="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50">
              Ajouter ce symptome
            </button>
            <button onClick={addRandomSymptoms} className="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50">
              <Shuffle size={14} />
              Pack aleatoire
            </button>
          </div>

          <div className="flex flex-wrap gap-2 max-h-36 overflow-auto pr-2">
            {symptoms.length === 0 ? (
              <p className="text-xs font-semibold text-slate-500">Aucun symptome selectionne.</p>
            ) : (
              symptoms.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/5 text-primary border border-primary/10 text-xs font-bold"
                >
                  {s}
                  <button aria-label={`Retirer symptome ${s}`} onClick={() => setSymptoms(symptoms.filter((item) => item !== s))}>
                    <X size={14} />
                  </button>
                </span>
              ))
            )}
          </div>

          {analysisNote && (
            <p aria-live="polite" className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
              {analysisNote}
            </p>
          )}
        </div>
        <div className="space-y-4">
          <h3 className="text-lg font-extrabold text-slate-900">Examen clinique</h3>
          <div className="surface-card overflow-hidden group focus-within:ring-4 focus-within:ring-primary/5 transition-all">
            <textarea
              value={clinicalExam}
              onChange={(e) => setClinicalExam(e.target.value)}
              aria-label="Examen clinique" placeholder="Saisissez les observations cliniques..."
              className="w-full h-40 p-6 border-none focus:ring-0 text-sm font-medium text-slate-600 placeholder:text-slate-400 resize-none"
            />
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  aria-label="Dictee vocale"
                  onClick={startDictation}
                  className={`p-2 transition-colors ${isListening ? 'text-rose-600' : 'text-slate-400 hover:text-primary'}`}
                >
                  <Mic size={20} />
                </button>
                <button
                  aria-label="Joindre un document PDF"
                  onClick={() => examInputRef.current?.click()}
                  className="p-2 text-slate-400 hover:text-primary transition-colors"
                >
                  <Paperclip size={20} />
                </button>
                <button
                  aria-label="Ajouter une note medicale"
                  onClick={() => setDoctorNotes((prev) => (prev.trim() ? `${prev} - ` : '- '))}
                  className="p-2 text-slate-400 hover:text-primary transition-colors"
                >
                  <FileText size={20} />
                </button>
                <input
                  ref={examInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handleExamFileSelected(e.target.files?.[0] || null)}
                />
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {isListening ? 'Dictee active...' : 'Enregistrement auto...'}
              </span>
            </div>
          </div>
          {(speechMessage || !speechSupported || examDocumentName || examFile) && (
            <div className="space-y-2 max-h-72 overflow-auto pr-1">
              {speechMessage ? (
                <p className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
                  {speechMessage}
                </p>
              ) : null}
              {!speechSupported ? (
                <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Votre navigateur ne supporte pas la dictee vocale Web Speech API.
                </p>
              ) : null}
              {(examDocumentName || examFile) ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <p className="text-xs font-semibold text-slate-700 truncate">
                    Document examen: {examFile?.name || examDocumentName}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => { void downloadExamDocument(); }}
                      disabled={isDownloadingExam}
                      className="h-8 px-3 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:bg-white disabled:opacity-60 flex items-center gap-1.5"
                    >
                      <Download size={14} />
                      {isDownloadingExam ? 'Telechargement...' : 'Telecharger'}
                    </button>
                    <button
                      onClick={removeExamDocument}
                      className="h-8 px-3 rounded-lg border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50"
                    >
                      Retirer
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={diagnosis}
              aria-label="Diagnostic principal"
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Diagnostic principal"
              className="input"
            />
            <input
              value={doctorNotes}
              aria-label="Notes du medecin"
              onChange={(e) => setDoctorNotes(e.target.value)}
              placeholder="Notes medecin"
              className="input"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <button
              onClick={() => {
                void handleSave();
              }}
              disabled={isSaving || isFinalizing || !hasSelectedPatient}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-extrabold hover:bg-blue-600 disabled:opacity-60"
            >
              {isSaving ? 'Sauvegarde...' : activeConsultationId ? 'Mettre a jour' : 'Enregistrer'}
            </button>
            <button
              onClick={() => { void handleFinalizeResults(); }}
              disabled={isFinalizing || isSaving || !hasSelectedPatient}
              className="px-4 py-2 rounded-xl border border-emerald-200 text-emerald-700 text-xs font-extrabold hover:bg-emerald-50 disabled:opacity-60"
            >
              {isFinalizing ? 'Finalisation...' : 'Finaliser + Email patient'}
            </button>
            <button
              onClick={() => {
                void handleDelete();
              }}
              className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-extrabold hover:bg-rose-50"
            >
              Supprimer
            </button>
            <button onClick={clearForm} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-extrabold hover:bg-slate-50">
              Nouveau
            </button>
          </div>
        </div>

        <div className="surface-card p-4 sm:p-6 [content-visibility:auto]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-extrabold text-slate-900">Historique patient</h3>
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              {loadingHistory ? 'Chargement...' : `${history.length} consultation(s)`}
            </span>
          </div>
          {loadingHistory ? (
            <div className="space-y-2">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-14 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <p className="text-sm text-slate-500 font-medium">Aucune consultation enregistree pour ce patient.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-auto pr-1">
              {history.map((item) => (
                <button
                  key={item.id}
                  onClick={() => hydrateFromConsultation(item)}
                  className={`w-full text-left p-3 rounded-xl border transition-all motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 ${
                    activeConsultationId === item.id ? 'border-primary bg-primary/5' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-extrabold text-slate-900">
                    Consultation #{item.id} {item.diagnosis ? `- ${item.diagnosis}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {formatDate(item.created_at)}
                    {item.exam_document_name ? ` - PDF: ${item.exam_document_name}` : ''}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="w-full xl:w-[400px] shrink-0 space-y-6 xl:sticky xl:top-24">
        <div className="surface-card overflow-hidden flex flex-col h-full">
          <div className="p-6 border-b border-slate-100 flex items-center gap-2 bg-slate-50/50">
            <BrainCircuit size={20} className="text-primary" />
            <h3 className="text-lg font-extrabold text-slate-900">Synthese IA</h3>
          </div>

          <div className="p-6 space-y-6 flex-1">
            <button
              onClick={() => {
                void handleAnalyze();
              }}
              disabled={isAnalyzing || !hasSelectedPatient}
              className={`w-full py-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-3 transition-all ${
                isAnalyzing ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-primary text-white shadow-lg shadow-primary/20 hover:bg-blue-600'
              }`}
            >
              {isAnalyzing ? (
                <>
                  <div className="size-4 border-2 border-slate-300 border-t-slate-500 rounded-full animate-spin" />
                  Analyse en cours...
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Analyser avec IA
                </>
              )}
            </button>

            <div className="space-y-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Top 3 diagnostics</p>
              {diagnostics.map((diag, idx) => (
                <div key={diag.name} className={`p-4 rounded-2xl border motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto] ${idx === 0 ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white'}`}>
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-extrabold text-slate-900">{diag.name}</h4>
                    <span className={`px-2 py-1 rounded-full text-xs font-extrabold ${idx === 0 ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700'}`}>
                      {diag.confidence}%
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-slate-500 leading-relaxed">{diag.description}</p>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-100 flex gap-3">
              <AlertTriangle size={18} className="text-amber-500 shrink-0" />
              <p className="text-[10px] font-bold text-amber-800 leading-relaxed">
                {aiLegalNotice}
              </p>
            </div>

            {resultAccessId ? (
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50">
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">Acces patient securise</p>
                <p className="text-xs font-extrabold text-emerald-900 mt-1">{resultAccessId}</p>
                {resultAccessUrl ? (
                  <a href={resultAccessUrl} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-emerald-800 hover:underline mt-1 inline-block">
                    Ouvrir le portail patient
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="p-6 border-t border-slate-100">
            <Link
              to={prescriptionLink}
              className={`w-full py-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-3 transition-all group ${
                canGeneratePrescription ? 'bg-slate-900 text-white hover:bg-slate-800' : 'bg-slate-200 text-slate-500 pointer-events-none'
              }`}
            >
              Generer l ordonnance
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            {isApiMode && !activeConsultationId ? (
              <p className="text-[11px] text-slate-500 mt-2 font-medium">
                Enregistrez la consultation avant de generer l ordonnance.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}















