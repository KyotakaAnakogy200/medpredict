import { CheckCircle2, Download, FileText, Plus, Printer, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppData } from '../data/appData';
import { djangoApi, type ConsultationRecord } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';
import { createStructuredPdfBlob } from '../utils/pdf';

type DraftPrescription = {
  name: string;
  dosage: string;
  frequency: string;
  durationValue: string;
  durationUnit: 'jours' | 'semaines';
  route: 'Orale' | 'Intraveineuse' | 'Topique';
  instructions: string;
};

type PrescriptionItem = {
  id: string;
  name: string;
  freq: string;
  duration: string;
  route: string;
  instructions: string;
};

const defaultDraft: DraftPrescription = {
  name: '',
  dosage: '',
  frequency: 'Deux fois par jour',
  durationValue: '7',
  durationUnit: 'jours',
  route: 'Orale',
  instructions: '',
};

function makePdfBlob(patientName: string, doctorName: string, today: string, items: PrescriptionItem[]): Blob {
  const lines = [
    `Patient: ${patientName}`,
    `Date: ${today}`,
    `Medecin: Dr ${doctorName}`,
    '--- Traitement ---',
    ...(items.length
      ? items.flatMap((item, index) => [
          `${index + 1}. ${item.name}`,
          `   Posologie: ${item.freq}`,
          `   Duree: ${item.duration}`,
          `   Voie: ${item.route}`,
          `   Instructions: ${item.instructions}`,
        ])
      : ['Aucun medicament ajoute.']),
    '--- Signature medecin ---',
    'Signature et cachet: _______________________________',
  ];
  return createStructuredPdfBlob({
    title: 'Ordonnance Medicale MedPredict',
    subtitle: 'Document professionnel - confidentiel',
    lines,
    footer: `Dr ${doctorName} - Prescription electronique`,
  });
}

function formatConsultationLabel(row: ConsultationRecord) {
  const date = row.created_at ? new Date(row.created_at).toLocaleDateString('fr-FR') : '-';
  return `Consultation #${row.id} - ${date}${row.diagnosis ? ` - ${row.diagnosis}` : ''}`;
}

export default function Prescription() {
  const { selectedPatient: patient } = useAppData();
  const [searchParams] = useSearchParams();
  const { pushToast } = useToast();
  const firstName = useSessionStore((s) => s.firstName);
  const lastName = useSessionStore((s) => s.lastName);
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

  const [draft, setDraft] = useState<DraftPrescription>(defaultDraft);
  const [items, setItems] = useState<PrescriptionItem[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [selectedConsultationId, setSelectedConsultationId] = useState<number | null>(null);
  const [prescriptionId, setPrescriptionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const ready = items.length > 0;
  const today = useMemo(
    () => new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
    [],
  );
  const doctorDisplayName = `${firstName} ${lastName}`.trim() || 'Medecin MedPredict';
  const queryConsultationId = Number(searchParams.get('consultationId') || '');
  const syncLabel = isApiMode ? 'En ligne' : 'Locale';
  const hasSelectedPatient = Boolean(patient?.id);
  const previewItems = useMemo(() => items.slice(0, 5), [items]);

  const mapApiItems = (rawItems: Array<{ name: string; freq: string; duration: string; route: string; instructions: string }>) =>
    rawItems.map((item, idx) => ({
      id: `${idx}_${Date.now()}`,
      name: item.name,
      freq: item.freq,
      duration: item.duration,
      route: item.route,
      instructions: item.instructions,
    }));

  const loadPrescriptionForConsultation = async (consultationId: number) => {
    if (!isApiMode) return;
    try {
      setLoading(true);
      const rows = await djangoApi.listPrescriptions(apiConfig, { consultation: consultationId });
      if (rows.length === 0) {
        setPrescriptionId(null);
        setItems([]);
        return;
      }
      const current = rows[0];
      setPrescriptionId(current.id);
      setItems(mapApiItems(current.items || []));
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Chargement ordonnance impossible', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!patient?.id || !isApiMode) {
      if (!isApiMode) return;
      setConsultations([]);
      setSelectedConsultationId(null);
      setPrescriptionId(null);
      setItems([]);
      return;
    }
    let mounted = true;
    const run = async () => {
      try {
        setLoading(true);
        const rows = await djangoApi.listConsultations(apiConfig, { patient: patient.id });
        if (!mounted) return;
        setConsultations(rows);
        if (rows.length === 0) {
          setSelectedConsultationId(null);
          setPrescriptionId(null);
          setItems([]);
          return;
        }
        const defaultConsultation =
          rows.find((c) => c.id === queryConsultationId)?.id || rows[0].id;
        setSelectedConsultationId(defaultConsultation);
      } catch (error) {
        if (!mounted) return;
        pushToast(error instanceof Error ? error.message : 'Chargement consultations impossible', 'error');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void run();
    return () => {
      mounted = false;
    };
  }, [patient?.id, isApiMode, apiConfig, queryConsultationId, pushToast]);

  useEffect(() => {
    if (!selectedConsultationId || !isApiMode) return;
    void loadPrescriptionForConsultation(selectedConsultationId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConsultationId, isApiMode]);

  const addItem = () => {
    const cleanName = draft.name.trim();
    const cleanDosage = draft.dosage.trim();
    if (!cleanName || !cleanDosage) {
      pushToast('Nom du medicament et dosage requis.', 'error');
      return;
    }

    const durationNumber = Number(draft.durationValue);
    if (!Number.isFinite(durationNumber) || durationNumber <= 0) {
      pushToast('Duree invalide.', 'error');
      return;
    }

    const item: PrescriptionItem = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${cleanName} ${cleanDosage}`.trim(),
      freq: draft.frequency,
      duration: `${durationNumber} ${draft.durationUnit}`,
      route: draft.route,
      instructions: draft.instructions.trim() || 'Prendre selon la prescription medicale.',
    };

    setItems((prev) => [item, ...prev]);
    setDraft((prev) => ({ ...prev, name: '', dosage: '', instructions: '' }));
    pushToast('Medicament ajoute a l ordonnance.', 'success');
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((p) => p.id !== id));
    pushToast('Medicament supprime.', 'info');
  };

  const resetDraftForm = () => {
    setDraft(defaultDraft);
    pushToast('Formulaire medicament reinitialise.', 'info');
  };

  const savePrescription = async (silent = false) => {
    if (!ready) {
      if (!silent) pushToast('Ajoutez au moins un medicament.', 'error');
      return false;
    }
    if (!isApiMode) {
      if (!silent) pushToast('Ordonnance sauvegardee localement.', 'success');
      return true;
    }
    if (!selectedConsultationId) {
      if (!silent) pushToast('Selectionnez une consultation.', 'error');
      return false;
    }
    try {
      setSaving(true);
      const payload = {
        consultation: selectedConsultationId,
        items: items.map((item) => ({
          name: item.name,
          freq: item.freq,
          duration: item.duration,
          route: item.route,
          instructions: item.instructions,
        })),
      };
      const saved = prescriptionId
        ? await djangoApi.updatePrescription(apiConfig, prescriptionId, payload)
        : await djangoApi.createPrescription(apiConfig, payload);
      setPrescriptionId(saved.id);
      if (!silent) pushToast(prescriptionId ? 'Ordonnance mise a jour.' : 'Ordonnance enregistree.', 'success');
      return true;
    } catch (error) {
      if (!silent) pushToast(error instanceof Error ? error.message : 'Enregistrement ordonnance impossible', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deletePrescription = async () => {
    if (!isApiMode) {
      setItems([]);
      setPrescriptionId(null);
      pushToast('Ordonnance locale supprimee.', 'info');
      return;
    }
    if (!prescriptionId) {
      setItems([]);
      pushToast('Aucune ordonnance en base pour cette consultation.', 'info');
      return;
    }
    try {
      await djangoApi.deletePrescription(apiConfig, prescriptionId);
      setPrescriptionId(null);
      setItems([]);
      pushToast('Ordonnance supprimee.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Suppression ordonnance impossible', 'error');
    }
  };

  const exportAsPdf = async () => {
    if (!ready) {
      pushToast('Ajoutez au moins un medicament avant export PDF.', 'error');
      return;
    }
    try {
      let blob: Blob;
      if (isApiMode && selectedConsultationId) {
        const persisted = await savePrescription(true);
        if (!persisted) {
          throw new Error('Enregistrement ordonnance impossible avant export PDF.');
        }
        blob = await djangoApi.downloadPrescriptionPdfFile(apiConfig, selectedConsultationId);
      } else {
        blob = makePdfBlob(patient?.name || 'Patient', doctorDisplayName, today, items);
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const patientSlug = (patient?.name || 'patient')
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '');
      const dateSlug = new Date().toISOString().slice(0, 10);
      link.download = `ordonnance-${patientSlug || 'patient'}-${dateSlug}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      pushToast('Ordonnance PDF telechargee.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Export PDF impossible', 'error');
    }
  };

  return (
    <div className="page-shell flex flex-col lg:flex-row gap-5 sm:gap-8">
      <div className="flex-1 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-blue-50 text-primary text-[10px] font-extrabold border border-blue-100 uppercase tracking-widest">
              ID Patient: {patient?.id || '#N/A'}
            </span>
            {selectedConsultationId ? (
              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-extrabold border border-indigo-100 uppercase tracking-widest">
                Consultation #{selectedConsultationId}
              </span>
            ) : null}
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-600 text-[10px] font-extrabold border border-emerald-100 uppercase tracking-widest">
              {ready ? 'Pret' : 'Brouillon'}
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-extrabold border border-blue-100 uppercase tracking-widest">
              {syncLabel}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-50 text-slate-700 text-[10px] font-extrabold border border-slate-200 uppercase tracking-widest">
              Dr: {doctorDisplayName}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Ordonnance</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">
            {patient ? `${patient.name} - ${patient.phone}` : 'Aucun patient selectionne'}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Medicaments</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{items.length}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Consultation</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{selectedConsultationId ? `#${selectedConsultationId}` : 'Non liee'}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Statut</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{ready ? 'Pret PDF' : 'Brouillon'}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Synchronisation</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{syncLabel}</p>
          </article>
        </div>

        {!patient ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-extrabold text-amber-800">Aucun patient selectionne. Selectionnez un patient avant de valider l ordonnance.</p>
          </div>
        ) : null}

        {isApiMode && hasSelectedPatient && loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-600">Chargement des consultations et de l ordonnance en cours...</p>
          </div>
        ) : null}

        {isApiMode ? (
          <div className="surface-card p-4 space-y-3">
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Consultation associee</p>
            <select
              value={selectedConsultationId || ''}
              onChange={(e) => setSelectedConsultationId(Number(e.target.value) || null)}
              className="input"
              aria-label="Selectionner une consultation"
            >
              <option value="">Selectionner une consultation</option>
              {consultations.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatConsultationLabel(c)}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 font-medium">
              {loading ? 'Chargement...' : prescriptionId ? `Ordonnance existante #${prescriptionId}` : 'Aucune ordonnance enregistree pour cette consultation.'}
            </p>
            {!loading && consultations.length === 0 ? (
              <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                Ce patient n a encore aucune consultation API. Creez d abord une consultation avant l ordonnance.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="surface-card p-4 sm:p-8 rounded-3xl space-y-6 sm:space-y-8">
          <div className="flex items-start gap-3">
            <div className="bg-primary/10 p-2 rounded-xl text-primary mt-0.5">
              <Plus size={20} />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">Ajouter un medicament</h3>
              <p className="text-xs font-medium text-slate-500 mt-1">Renseignez la molecule, le dosage, la frequence et les instructions patient.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <div className="md:col-span-2 space-y-2">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">Medicament</label>
              <div className="relative group">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors" />
                <input
                  type="text"
                  value={draft.name}
                  aria-label="Nom du medicament"
                  onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Ex. Amoxicilline"
                  className="w-full pl-12 pr-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">Dosage</label>
              <input
                type="text"
                value={draft.dosage}
                aria-label="Dosage du medicament"
                onChange={(e) => setDraft((prev) => ({ ...prev, dosage: e.target.value }))}
                placeholder="Ex. 500mg"
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">Frequence</label>
              <select
                value={draft.frequency}
                onChange={(e) => setDraft((prev) => ({ ...prev, frequency: e.target.value }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium"
                aria-label="Frequence de prise"
              >
                <option>Deux fois par jour</option>
                <option>Une fois par jour</option>
                <option>Toutes les 8 heures</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">Duree</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={draft.durationValue}
                  aria-label="Duree du traitement"
                  onChange={(e) => setDraft((prev) => ({ ...prev, durationValue: e.target.value }))}
                  className="w-24 px-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium text-center"
                />
                <select
                  value={draft.durationUnit}
                  onChange={(e) => setDraft((prev) => ({ ...prev, durationUnit: e.target.value as DraftPrescription['durationUnit'] }))}
                  className="flex-1 px-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium"
                  aria-label="Unite de duree"
                >
                  <option value="jours">Jours</option>
                  <option value="semaines">Semaines</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">Voie</label>
              <select
                value={draft.route}
                onChange={(e) => setDraft((prev) => ({ ...prev, route: e.target.value as DraftPrescription['route'] }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium"
                aria-label="Voie d administration"
              >
                <option value="Orale">Orale</option>
                <option value="Intraveineuse">Intraveineuse</option>
                <option value="Topique">Topique</option>
              </select>
            </div>
            <div className="md:col-span-2 space-y-2">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">Instructions</label>
              <textarea
                value={draft.instructions}
                aria-label="Instructions de prise"
                onChange={(e) => setDraft((prev) => ({ ...prev, instructions: e.target.value }))}
                placeholder="Ex. Prendre avec de la nourriture"
                className="w-full h-24 p-4 bg-slate-50 border-none rounded-xl text-sm focus:ring-4 focus:ring-primary/5 transition-all font-medium resize-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={addItem}
              className="w-full py-4 bg-primary text-white rounded-2xl font-extrabold text-sm shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all flex items-center justify-center gap-3"
            >
              <Plus size={18} />
              Ajouter a l ordonnance
            </button>
            <button
              onClick={resetDraftForm}
              className="w-full py-4 border border-slate-200 bg-white text-slate-700 rounded-2xl font-extrabold text-sm hover:bg-slate-50 transition-all flex items-center justify-center gap-2"
            >
              <RotateCcw size={16} />
              Reinitialiser formulaire
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-extrabold text-slate-900">Medicaments ({items.length})</h3>
          <div className="space-y-3">
            {items.length === 0 && (
              <div className="surface-muted p-4 border-dashed border-slate-300 text-sm font-semibold text-slate-500">
                Aucun medicament ajoute.
              </div>
            )}
            {items.map((p) => (
              <div key={p.id} className="surface-card p-4 flex items-center justify-between group hover:border-primary/30 transition-all motion-safe:transform-gpu motion-safe:hover:-translate-y-0.5 [content-visibility:auto]">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="size-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 truncate">{p.name}</h4>
                    <p className="text-[10px] font-medium text-slate-500 truncate">{p.freq} - {p.duration} - {p.route}</p>
                  </div>
                </div>
                <button onClick={() => removeItem(p.id)} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all">
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="w-full lg:w-[500px] shrink-0 space-y-4 sm:space-y-6">
        <div className="surface-card rounded-3xl overflow-hidden flex flex-col h-full">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2">
              <FileText size={20} className="text-primary" />
              <h3 className="text-lg font-extrabold text-slate-900">Apercu ordonnance PDF</h3>
            </div>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-600 text-[10px] font-extrabold border border-emerald-100 uppercase tracking-widest">
              {ready ? 'Pret a imprimer' : 'Incomplet'}
            </span>
          </div>

          <div className="p-4 sm:p-8 flex-1 overflow-y-auto no-scrollbar">
            <div className="bg-white border border-slate-100 shadow-2xl p-8 sm:p-10 aspect-[1/1.414] w-full relative overflow-hidden">
              <div className="flex justify-between items-start mb-8">
                <h2 className="text-xl font-extrabold text-primary">Cabinet Medical MedPredict</h2>
                <div className="size-14 bg-slate-100 rounded-lg flex items-center justify-center text-slate-300">
                  <FileText size={28} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 text-[10px] mb-8">
                <div>
                  <p className="text-slate-400 font-bold uppercase tracking-widest mb-1">Patient</p>
                  <p className="text-sm font-extrabold text-slate-900">{patient?.name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-slate-400 font-bold uppercase tracking-widest mb-1">Date</p>
                  <p className="text-sm font-extrabold text-slate-900">{today}</p>
                </div>
              </div>

              <div className="border-t border-slate-900 pt-6 mb-6">
                <h3 className="text-4xl font-serif italic text-slate-900 mb-6">Rx</h3>
                <div className="space-y-4">
                  {previewItems.map((p) => (
                    <div key={p.id} className="flex justify-between items-start border-b border-slate-50 pb-3">
                      <div className="min-w-0 pr-2">
                        <p className="text-sm font-extrabold text-slate-900">{p.name}</p>
                        <p className="text-[10px] text-slate-500 italic mt-1 truncate">{p.instructions}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-slate-900">{p.freq}</p>
                        <p className="text-[10px] text-slate-500 mt-1">{p.duration}</p>
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && <p className="text-sm font-semibold text-slate-500">Aucun medicament.</p>}
                </div>
              </div>

              <div className="mt-auto pt-8 flex justify-between items-end">
                <div className="text-[8px] text-slate-400 max-w-[220px]">
                  Ordonnance electronique generee depuis MedPredict.
                </div>
                <div className="text-right">
                  <div className="size-12 bg-slate-100 rounded-lg ml-auto mb-2 flex items-center justify-center text-slate-300">
                    <CheckCircle2 size={24} />
                  </div>
                  <p className="text-xs font-extrabold text-slate-900">Dr. {doctorDisplayName}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 border-t border-slate-100 grid grid-cols-2 gap-3">
            <button
              onClick={() => window.print()}
              disabled={!ready}
              className="py-3 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 transition-all disabled:opacity-50"
            >
              <Printer size={18} /> Imprimer
            </button>
            <button
              onClick={() => { void exportAsPdf(); }}
              disabled={!ready}
              className="py-3 rounded-xl bg-primary text-white font-bold text-sm shadow-xl shadow-primary/20 flex items-center justify-center gap-2 hover:bg-blue-600 transition-all disabled:opacity-50"
            >
              <Download size={18} /> PDF
            </button>
            <button
              onClick={() => {
                void savePrescription();
              }}
              disabled={saving}
              className="py-3 rounded-xl border border-emerald-200 text-emerald-700 font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-50 transition-all disabled:opacity-60"
            >
              <Save size={18} /> {saving ? 'Sauvegarde...' : 'Sauver'}
            </button>
            <button onClick={() => { void deletePrescription(); }} className="py-3 rounded-xl border border-rose-200 text-rose-600 font-bold text-sm flex items-center justify-center gap-2 hover:bg-rose-50 transition-all">
              <Trash2 size={18} /> Supprimer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}





