import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  ClipboardList,
  Download,
  Droplets,
  FileText,
  HeartPulse,
  Mail,
  Phone,
  ShieldAlert,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppData } from '../data/appData';
import { ROUTES } from '../routes';
import { djangoApi, type ConsultationRecord, type PrescriptionRecord } from '../services/djangoApi';
import { useSessionStore } from '../stores/sessionStore';
import { useToast } from '../ui/toast';
import { createStructuredPdfBlob } from '../utils/pdf';

type RecordTab = 'identite' | 'antecedents' | 'chronologie' | 'consultations' | 'ordonnances' | 'documents';

type TimelineItem = {
  id: string;
  type: 'rdv' | 'consultation';
  title: string;
  subtitle: string;
  status: string;
  timestamp: number;
  label: string;
};

function formatDate(value?: string) {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(value?: string) {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAppointmentDate(date?: string, time?: string) {
  if (!date && !time) return '-';
  if (!date) return time || '-';
  const stamp = `${date}T${time || '00:00'}`;
  const parsed = new Date(stamp);
  if (Number.isNaN(parsed.getTime())) return `${date}${time ? ` - ${time}` : ''}`;
  return parsed.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function excerpt(value?: string, limit = 180) {
  const clean = (value || '').trim();
  if (!clean) return '';
  if (clean.length <= limit) return clean;
  return `${clean.slice(0, limit).trim()}...`;
}

function toTimestamp(value?: string) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function PatientMedicalRecord() {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { patients, appointments, selectPatient } = useAppData();
  const backendMode = useSessionStore((s) => s.backendMode);
  const token = useSessionStore((s) => s.token);
  const firstName = useSessionStore((s) => s.firstName);
  const lastName = useSessionStore((s) => s.lastName);

  const [activeTab, setActiveTab] = useState<RecordTab>('identite');
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [downloadingExamId, setDownloadingExamId] = useState<number | null>(null);
  const [downloadingPrescriptionId, setDownloadingPrescriptionId] = useState<number | null>(null);

  const patient = useMemo(
    () => patients.find((row) => row.id === patientId) || null,
    [patientId, patients],
  );

  const apiConfig = useMemo(
    () => ({
      baseUrl: (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000',
      token: token || undefined,
    }),
    [token],
  );

  const doctorDisplayName = `${firstName} ${lastName}`.trim() || 'Equipe MedPredict';
  const isApiMode = backendMode === 'api' && Boolean(token);

  useEffect(() => {
    if (patient?.id) selectPatient(patient.id);
  }, [patient?.id, selectPatient]);

  useEffect(() => {
    if (!patient) return;
    if (!isApiMode) {
      setConsultations([]);
      setPrescriptions([]);
      setLoadingHistory(false);
      return;
    }

    let mounted = true;
    const load = async () => {
      try {
        setLoadingHistory(true);
        const [consultationRows, prescriptionRows] = await Promise.all([
          djangoApi.listConsultations(apiConfig, { patient: patient.id }),
          djangoApi.listPrescriptions(apiConfig, { patient: patient.id }),
        ]);
        if (!mounted) return;
        setConsultations(consultationRows);
        setPrescriptions(prescriptionRows);
      } catch (error) {
        if (!mounted) return;
        pushToast(error instanceof Error ? error.message : 'Chargement du dossier medical impossible', 'error');
      } finally {
        if (mounted) setLoadingHistory(false);
      }
    };

    void load();
    return () => {
      mounted = false;
    };
  }, [apiConfig, isApiMode, patient, pushToast]);

  const sortedConsultations = useMemo(
    () => [...consultations].sort((a, b) => toTimestamp(b.updated_at || b.created_at) - toTimestamp(a.updated_at || a.created_at)),
    [consultations],
  );

  const sortedPrescriptions = useMemo(
    () => [...prescriptions].sort((a, b) => toTimestamp(b.created_at) - toTimestamp(a.created_at)),
    [prescriptions],
  );

  const appointmentHistory = useMemo(() => {
    if (!patient) return [];
    const normalizedName = patient.name.toLowerCase();
    const normalizedMail = patient.email?.toLowerCase() || '';
    return [...appointments]
      .filter((apt) => {
        const patientName = apt.patient.toLowerCase();
        const patientEmail = apt.patientEmail?.toLowerCase() || '';
        return patientName === normalizedName || (normalizedMail && patientEmail === normalizedMail);
      })
      .sort((a, b) => {
        const left = new Date(`${a.date || '1970-01-01'}T${a.time || '00:00'}`).getTime();
        const right = new Date(`${b.date || '1970-01-01'}T${b.time || '00:00'}`).getTime();
        return right - left;
      });
  }, [appointments, patient]);

  const prescriptionsByConsultation = useMemo(() => {
    const map = new Map<number, PrescriptionRecord>();
    sortedPrescriptions.forEach((item) => {
      map.set(item.consultation, item);
    });
    return map;
  }, [sortedPrescriptions]);

  const documentRows = useMemo(
    () =>
      sortedConsultations
        .filter((consultation) => consultation.exam_document_name)
        .map((consultation) => ({
          id: consultation.id,
          fileName: consultation.exam_document_name || `examen-consultation-${consultation.id}.pdf`,
          createdAt: consultation.updated_at || consultation.created_at,
          diagnosis: consultation.diagnosis || 'Document d examen sans diagnostic renseigne',
        })),
    [sortedConsultations],
  );

  const timeline = useMemo(() => {
    const consultationItems: TimelineItem[] = sortedConsultations.map((consultation) => ({
      id: `consultation-${consultation.id}`,
      type: 'consultation',
      title: consultation.diagnosis || `Consultation #${consultation.id}`,
      subtitle: excerpt(consultation.clinical_exam || consultation.doctor_notes, 90) || 'Synthese clinique non renseignee',
      status: consultation.is_finalized ? 'Finalisee' : 'Brouillon',
      timestamp: toTimestamp(consultation.updated_at || consultation.created_at),
      label: formatDateTime(consultation.updated_at || consultation.created_at),
    }));

    const appointmentItems: TimelineItem[] = appointmentHistory.map((appointment) => ({
      id: `appointment-${appointment.id}`,
      type: 'rdv',
      title: appointment.reason,
      subtitle: appointment.doctor || 'Medecin a confirmer',
      status: appointment.status,
      timestamp: new Date(`${appointment.date || '1970-01-01'}T${appointment.time || '00:00'}`).getTime(),
      label: formatAppointmentDate(appointment.date, appointment.time),
    }));

    return [...consultationItems, ...appointmentItems].sort((a, b) => b.timestamp - a.timestamp);
  }, [appointmentHistory, sortedConsultations]);

  const recentTimeline = timeline.slice(0, 6);

  const latestConsultation = sortedConsultations[0] || null;
  const latestDiagnosis = latestConsultation?.diagnosis?.trim() || 'Aucun diagnostic enregistre';
  const riskSummary = [
    patient?.allergies?.trim(),
    patient?.history?.trim(),
    patient?.hospitalizations?.trim(),
    patient?.labResults?.trim(),
  ].filter(Boolean).length;

  const tabs = useMemo(
    () => [
      { id: 'identite', label: 'Identite' },
      { id: 'antecedents', label: 'Antecedents' },
      { id: 'chronologie', label: 'Chronologie', count: timeline.length },
      { id: 'consultations', label: 'Consultations', count: sortedConsultations.length },
      { id: 'ordonnances', label: 'Ordonnances', count: sortedPrescriptions.length },
      { id: 'documents', label: 'Documents', count: documentRows.length },
    ] satisfies Array<{ id: RecordTab; label: string; count?: number }>,
    [documentRows.length, sortedConsultations.length, sortedPrescriptions.length, timeline.length],
  );

  const exportMedicalRecordPdf = () => {
    if (!patient) return;
    try {
      setExportingPdf(true);
      const lines = [
        `Patient: ${patient.name}`,
        `Identifiant: ${patient.id}`,
        `Statut: ${patient.status}`,
        `Telephone: ${patient.phone || 'Non renseigne'}`,
        `Email: ${patient.email || 'Non renseigne'}`,
        `Date de naissance: ${patient.dateOfBirth ? formatDate(patient.dateOfBirth) : 'Non renseignee'}`,
        `Groupe sanguin: ${patient.blood || 'Non renseigne'}`,
        `Allergies: ${patient.allergies?.trim() || 'Aucune allergie renseignee'}`,
        `Historique medical: ${patient.history?.trim() || 'Aucun antecedent enregistre'}`,
        `Hospitalisations: ${patient.hospitalizations?.trim() || 'Aucune hospitalisation renseignee'}`,
        `Examens biologiques: ${patient.labResults?.trim() || 'Aucun resultat renseigne'}`,
        `Total consultations: ${sortedConsultations.length}`,
        `Total ordonnances: ${sortedPrescriptions.length}`,
        `Total rendez-vous: ${appointmentHistory.length}`,
        `Dernier diagnostic: ${latestDiagnosis}`,
        ...sortedConsultations.slice(0, 5).flatMap((consultation, index) => [
          `Consultation ${index + 1}: #${consultation.id}`,
          `Date consultation ${index + 1}: ${formatDateTime(consultation.created_at)}`,
          `Diagnostic consultation ${index + 1}: ${consultation.diagnosis || 'Non renseigne'}`,
          `Symptomes consultation ${index + 1}: ${(consultation.symptoms || []).join(', ') || 'Non renseignes'}`,
        ]),
      ];

      const pdf = createStructuredPdfBlob({
        title: 'Dossier medical patient',
        subtitle: `Patient ${patient.name} - MedPredict`,
        lines,
        footer: `Document confidentiel - Genere par ${doctorDisplayName}`,
      });

      downloadBlob(pdf, `dossier-medical-${slugify(patient.name || patient.id)}.pdf`);
      pushToast('Dossier medical exporte en PDF.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Export PDF impossible', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadExamDocument = async (consultationId: number, fileName: string) => {
    if (!isApiMode) {
      pushToast('Le telechargement des documents d examen requiert le backend actif.', 'info');
      return;
    }
    try {
      setDownloadingExamId(consultationId);
      const blob = await djangoApi.downloadConsultationExamFile(apiConfig, consultationId);
      downloadBlob(blob, fileName || `examen-consultation-${consultationId}.pdf`);
      pushToast('Document d examen telecharge.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Telechargement du document impossible', 'error');
    } finally {
      setDownloadingExamId(null);
    }
  };

  const handleDownloadPrescription = async (prescription: PrescriptionRecord) => {
    try {
      setDownloadingPrescriptionId(prescription.id);
      if (isApiMode) {
        const blob = await djangoApi.downloadPrescriptionPdfFile(apiConfig, prescription.consultation);
        downloadBlob(blob, `ordonnance-consultation-${prescription.consultation}.pdf`);
      } else {
        const blob = createStructuredPdfBlob({
          title: 'Ordonnance liee au dossier patient',
          subtitle: `Patient ${patient?.name || '-'}`,
          lines: [
            `Patient: ${patient?.name || '-'}`,
            `Consultation: ${prescription.consultation}`,
            ...(prescription.items.length
              ? prescription.items.flatMap((item, index) => [
                  `Medicament ${index + 1}: ${item.name}`,
                  `Posologie ${index + 1}: ${item.freq}`,
                  `Duree ${index + 1}: ${item.duration}`,
                  `Voie ${index + 1}: ${item.route}`,
                  `Instructions ${index + 1}: ${item.instructions}`,
                ])
              : ['Aucun traitement associe.']),
          ],
          footer: `Ordonnance MedPredict - ${doctorDisplayName}`,
        });
        downloadBlob(blob, `ordonnance-consultation-${prescription.consultation}.pdf`);
      }
      pushToast('Ordonnance telechargee.', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Telechargement ordonnance impossible', 'error');
    } finally {
      setDownloadingPrescriptionId(null);
    }
  };

  if (!patient) {
    return (
      <div className="page-shell">
        <section className="surface-card p-6 sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Dossier medical introuvable</h1>
              <p className="mt-1 text-sm font-medium text-slate-500">
                Le patient demande n existe pas ou n est plus charge dans cette session.
              </p>
            </div>
            <Link to={ROUTES.patients} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
              <ArrowLeft size={16} />
              Retour aux patients
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell space-y-6">
      <section className="surface-card p-6 sm:p-8">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="max-w-3xl">
            <div className="flex items-start gap-3">
              <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <ClipboardList size={26} />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">Dossier medical longitudinal</p>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">{patient.name}</h1>
                <p className="mt-1 text-sm font-medium text-slate-500">
                  ID patient: {patient.id} - Groupe sanguin: {patient.blood || 'Non renseigne'}
                </p>
              </div>
            </div>

            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600">
              Ce dossier centralise les informations d identification, les antecedents, les retours en consultation,
              les ordonnances et les documents d examen afin de reprendre rapidement le contexte si le patient revient.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="slate" label={`Statut: ${patient.status}`} />
              <Badge tone="emerald" label={`Dernier diagnostic: ${latestDiagnosis}`} />
              <Badge tone="blue" label={`Consultations: ${sortedConsultations.length}`} />
              <Badge tone="amber" label={`Facteurs cliniques: ${riskSummary}`} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft size={16} />
              Retour
            </button>
            <button
              type="button"
              onClick={exportMedicalRecordPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Download size={16} />
              {exportingPdf ? 'Export PDF...' : 'Exporter le dossier'}
            </button>
            <Link
              to={ROUTES.consultation}
              onClick={() => selectPatient(patient.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-blue-600"
            >
              <Stethoscope size={16} />
              Ouvrir la consultation
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard label="Consultations" value={String(sortedConsultations.length)} tone="slate" />
        <StatCard label="Rendez-vous" value={String(appointmentHistory.length)} tone="blue" />
        <StatCard label="Ordonnances" value={String(sortedPrescriptions.length)} tone="emerald" />
        <StatCard
          label="Derniere consultation"
          value={latestConsultation ? formatDateTime(latestConsultation.created_at) : 'Aucune'}
          tone="amber"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="space-y-6">
          <section className="surface-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <UserRound size={18} className="text-primary" />
              <h2 className="text-lg font-extrabold text-slate-900">Resume patient</h2>
            </div>
            <div className="mt-4 space-y-3">
              <InfoRow icon={<Phone size={15} />} label="Telephone" value={patient.phone || 'Non renseigne'} />
              <InfoRow icon={<Mail size={15} />} label="Email" value={patient.email || 'Non renseigne'} />
              <InfoRow icon={<Droplets size={15} />} label="Groupe sanguin" value={patient.blood || 'Non renseigne'} />
              <InfoRow
                icon={<HeartPulse size={15} />}
                label="Date de naissance"
                value={patient.dateOfBirth ? formatDate(patient.dateOfBirth) : 'Non renseignee'}
              />
            </div>
          </section>

          <section className="surface-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <CalendarClock size={18} className="text-blue-600" />
              <h2 className="text-lg font-extrabold text-slate-900">Chronologie recente</h2>
            </div>

            <div className="mt-4 space-y-3">
              {recentTimeline.length === 0 ? (
                <p className="text-sm font-medium text-slate-500">
                  Aucune activite clinique disponible pour ce patient.
                </p>
              ) : (
                recentTimeline.map((item) => (
                  <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest ${
                        item.type === 'consultation'
                          ? 'border border-emerald-100 bg-emerald-50 text-emerald-700'
                          : 'border border-blue-100 bg-blue-50 text-blue-700'
                      }`}>
                        {item.type === 'consultation' ? 'Consultation' : 'Rendez-vous'}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{item.status}</span>
                    </div>
                    <p className="mt-3 text-sm font-extrabold text-slate-900">{item.title}</p>
                    <p className="mt-1 text-xs font-medium text-slate-500">{item.subtitle}</p>
                    <p className="mt-2 text-[11px] font-semibold text-slate-500">{item.label}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </aside>

        <section className="surface-card p-5 sm:p-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Dossier detaille</h2>
              <p className="mt-1 text-sm font-medium text-slate-500">
                Naviguez entre l identite, les antecedents, les consultations, les ordonnances et les documents d examen.
              </p>
            </div>
            {loadingHistory ? (
              <span className="inline-flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">
                <span className="size-3 rounded-full border-2 border-sky-200 border-t-sky-600 animate-spin" />
                Chargement...
              </span>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition-all ${
                  activeTab === tab.id
                    ? 'border-primary bg-primary text-white shadow-lg shadow-primary/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
                {typeof tab.count === 'number' ? (
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {tab.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="mt-6">
            {activeTab === 'identite' ? (
              <div className="grid gap-4 md:grid-cols-2">
                <InfoBlock label="Identifiant patient" value={patient.id} />
                <InfoBlock label="Statut du dossier" value={patient.status} />
                <InfoBlock label="Nom complet" value={patient.name} />
                <InfoBlock label="Email" value={patient.email || 'Non renseigne'} />
                <InfoBlock label="Telephone" value={patient.phone || 'Non renseigne'} />
                <InfoBlock label="Date de naissance" value={patient.dateOfBirth ? formatDate(patient.dateOfBirth) : 'Non renseignee'} />
                <InfoBlock label="Groupe sanguin" value={patient.blood || 'Non renseigne'} />
                <InfoBlock label="Dernier diagnostic connu" value={latestDiagnosis} />
              </div>
            ) : null}

            {activeTab === 'antecedents' ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <InfoBlock label="Allergies connues" value={patient.allergies?.trim() || 'Aucune allergie renseignee.'} icon={<ShieldAlert size={16} />} />
                <InfoBlock label="Historique medical" value={patient.history?.trim() || 'Aucun antecedent enregistre.'} icon={<ClipboardList size={16} />} />
                <InfoBlock label="Hospitalisations precedentes" value={patient.hospitalizations?.trim() || 'Aucune hospitalisation renseignee.'} icon={<CalendarClock size={16} />} />
                <InfoBlock label="Examens biologiques / resultats" value={patient.labResults?.trim() || 'Aucun resultat renseigne.'} icon={<FileText size={16} />} />
                <InfoBlock
                  label="Retour clinique"
                  value={
                    latestConsultation
                      ? `Derniere consultation creee le ${formatDateTime(latestConsultation.created_at)}. Diagnostic: ${latestDiagnosis}.`
                      : 'Aucune consultation precedente n est encore enregistree.'
                  }
                  icon={<Stethoscope size={16} />}
                />
                <InfoBlock
                  label="Coordination rendez-vous"
                  value={
                    appointmentHistory.length > 0
                      ? `${appointmentHistory.length} rendez-vous retrouve(s) pour ce patient. Dernier motif: ${appointmentHistory[0]?.reason || '-'}.`
                      : 'Aucun rendez-vous historise dans la session actuelle.'
                  }
                  icon={<CalendarClock size={16} />}
                />
              </div>
            ) : null}

            {activeTab === 'chronologie' ? (
              <div className="space-y-4">
                {timeline.length === 0 ? (
                  <EmptyState
                    title="Aucune chronologie disponible"
                    description="Les rendez-vous et consultations du patient s afficheront ici par ordre chronologique."
                  />
                ) : (
                  timeline.map((item) => (
                    <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={item.type === 'consultation' ? 'emerald' : 'blue'} label={item.type === 'consultation' ? 'Consultation' : 'Rendez-vous'} />
                            <Badge tone="slate" label={item.status} />
                          </div>
                          <p className="mt-3 text-base font-extrabold text-slate-900">{item.title}</p>
                          <p className="mt-1 text-sm font-medium text-slate-600">{item.subtitle}</p>
                        </div>
                        <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                      </div>
                    </article>
                  ))
                )}
              </div>
            ) : null}

            {activeTab === 'consultations' ? (
              <div className="space-y-4">
                {sortedConsultations.length === 0 ? (
                  <EmptyState
                    title="Aucune consultation enregistree"
                    description={
                      isApiMode
                        ? 'Ce patient n a pas encore d historique clinique detaille dans la base actuelle.'
                        : 'Activez le backend pour charger l historique clinique complet du patient.'
                    }
                  />
                ) : (
                  sortedConsultations.map((consultation) => {
                    const linkedPrescription = prescriptionsByConsultation.get(consultation.id);
                    return (
                      <article key={consultation.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-base font-extrabold text-slate-900">Consultation #{consultation.id}</p>
                              <Badge
                                tone={consultation.is_finalized ? 'emerald' : 'amber'}
                                label={consultation.is_finalized ? 'Finalisee' : 'Brouillon'}
                              />
                            </div>
                            <p className="mt-1 text-xs font-semibold text-slate-500">
                              Creee le {formatDateTime(consultation.created_at)}
                              {consultation.finalized_at ? ` - Finalisee le ${formatDateTime(consultation.finalized_at)}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {consultation.exam_document_name ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void handleDownloadExamDocument(consultation.id, consultation.exam_document_name || `examen-consultation-${consultation.id}.pdf`);
                                }}
                                disabled={downloadingExamId === consultation.id}
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                              >
                                <Download size={14} />
                                {downloadingExamId === consultation.id ? 'Telechargement...' : 'Examen PDF'}
                              </button>
                            ) : null}
                            {linkedPrescription ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void handleDownloadPrescription(linkedPrescription);
                                }}
                                disabled={downloadingPrescriptionId === linkedPrescription.id}
                                className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                              >
                                <FileText size={14} />
                                {downloadingPrescriptionId === linkedPrescription.id ? 'Telechargement...' : 'Ordonnance PDF'}
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-4 grid gap-4 lg:grid-cols-2">
                          <InfoBlock label="Diagnostic" value={consultation.diagnosis || 'Non renseigne'} />
                          <InfoBlock label="Examen clinique" value={consultation.clinical_exam || 'Non renseigne'} />
                        </div>

                        <div className="mt-4">
                          <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">Symptomes notes</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {(consultation.symptoms || []).length === 0 ? (
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-500">
                                Aucun symptome consigne
                              </span>
                            ) : (
                              (consultation.symptoms || []).map((symptom) => (
                                <span key={`${consultation.id}-${symptom}`} className="rounded-full border border-primary/10 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary">
                                  {symptom}
                                </span>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="mt-4 grid gap-4 lg:grid-cols-2">
                          <InfoBlock label="Notes medecin" value={excerpt(consultation.doctor_notes, 260) || 'Aucune note medecin'} />
                          <InfoBlock
                            label="Synthese ordonnance"
                            value={
                              linkedPrescription
                                ? `${linkedPrescription.items.length} medicament(s) enregistres pour cette consultation.`
                                : 'Aucune ordonnance associee.'
                            }
                          />
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            ) : null}

            {activeTab === 'ordonnances' ? (
              <div className="space-y-4">
                {sortedPrescriptions.length === 0 ? (
                  <EmptyState
                    title="Aucune ordonnance disponible"
                    description="Les ordonnances generees pour ce patient apparaitront ici."
                  />
                ) : (
                  sortedPrescriptions.map((prescription) => (
                    <article key={prescription.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                          <p className="text-base font-extrabold text-slate-900">
                            Ordonnance liee a la consultation #{prescription.consultation}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-slate-500">
                            Creee le {prescription.created_at ? formatDateTime(prescription.created_at) : '-'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadPrescription(prescription);
                          }}
                          disabled={downloadingPrescriptionId === prescription.id}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Download size={14} />
                          {downloadingPrescriptionId === prescription.id ? 'Telechargement...' : 'Telecharger PDF'}
                        </button>
                      </div>

                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        {prescription.items.map((item, index) => (
                          <div key={`${prescription.id}-${item.name}-${index}`} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                            <p className="text-sm font-extrabold text-slate-900">{item.name}</p>
                            <div className="mt-2 space-y-1 text-xs font-medium text-slate-600">
                              <p>Posologie: {item.freq}</p>
                              <p>Duree: {item.duration}</p>
                              <p>Voie: {item.route}</p>
                              <p>Instructions: {item.instructions || 'Aucune instruction specifique'}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))
                )}
              </div>
            ) : null}

            {activeTab === 'documents' ? (
              <div className="space-y-4">
                {documentRows.length === 0 ? (
                  <EmptyState
                    title="Aucun document d examen"
                    description="Les PDF d examens joints depuis la consultation apparaitront ici."
                  />
                ) : (
                  documentRows.map((document) => (
                    <article key={document.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                          <p className="text-base font-extrabold text-slate-900">{document.fileName}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-500">
                            Consultation #{document.id} - {document.createdAt ? formatDateTime(document.createdAt) : '-'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadExamDocument(document.id, document.fileName);
                          }}
                          disabled={downloadingExamId === document.id}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Download size={14} />
                          {downloadingExamId === document.id ? 'Telechargement...' : 'Telecharger'}
                        </button>
                      </div>
                      <p className="mt-3 text-sm font-medium text-slate-600">{document.diagnosis}</p>
                    </article>
                  ))
                )}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}

function Badge({ label, tone }: { label: string; tone: 'slate' | 'blue' | 'emerald' | 'amber' }) {
  const toneClass =
    tone === 'blue'
      ? 'border-blue-100 bg-blue-50 text-blue-700'
      : tone === 'emerald'
        ? 'border-emerald-100 bg-emerald-50 text-emerald-700'
        : tone === 'amber'
          ? 'border-amber-100 bg-amber-50 text-amber-700'
          : 'border-slate-200 bg-white text-slate-600';

  return <span className={`rounded-full border px-3 py-1.5 text-xs font-bold ${toneClass}`}>{label}</span>;
}

function StatCard({ label, value, tone }: { label: string; value: string; tone: 'slate' | 'blue' | 'emerald' | 'amber' }) {
  const toneClass =
    tone === 'blue'
      ? 'border-blue-100 bg-blue-50/40 text-blue-700'
      : tone === 'emerald'
        ? 'border-emerald-100 bg-emerald-50/40 text-emerald-700'
        : tone === 'amber'
          ? 'border-amber-100 bg-amber-50/40 text-amber-700'
          : 'border-slate-200 bg-white text-slate-900';

  return (
    <article className={`rounded-2xl border p-4 ${toneClass}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
    </article>
  );
}

function InfoRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 text-slate-400">{icon}</div>
      <div>
        <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">{label}</p>
        <p className="mt-1 text-sm font-semibold text-slate-700">{value}</p>
      </div>
    </div>
  );
}

function InfoBlock({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-center gap-2">
        {icon ? <span className="text-slate-400">{icon}</span> : null}
        <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">{label}</p>
      </div>
      <p className="mt-2 text-sm font-medium leading-relaxed text-slate-700 whitespace-pre-line">{value}</p>
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
      <AlertCircle size={22} className="mx-auto text-slate-400" />
      <p className="mt-3 text-base font-extrabold text-slate-900">{title}</p>
      <p className="mt-1 text-sm font-medium text-slate-500">{description}</p>
    </div>
  );
}
