import { User, Calendar, Phone, Mail, Download, Check, Stethoscope, Sparkles, ArrowLeft, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppData } from '../data/appData';
import { ROUTES } from '../routes';
import { useToast } from '../ui/toast';
import { useSessionStore } from '../stores/sessionStore';

type FormState = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phone: string;
  email: string;
  blood: string;
  sex: string;
  allergies: string;
  history: string;
  hospitalizations: string;
  labResults: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const initialForm: FormState = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  phone: '',
  email: '',
  blood: '',
  sex: '',
  allergies: '',
  history: '',
  hospitalizations: '',
  labResults: '',
};

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (!form.firstName.trim()) errors.firstName = 'Prenom requis.';
  if (!form.lastName.trim()) errors.lastName = 'Nom requis.';
  if (!form.dateOfBirth) errors.dateOfBirth = 'Date de naissance requise.';

  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Format email invalide.';
  }

  if (form.phone.trim() && !/^[+0-9()\s-]{8,20}$/.test(form.phone.trim())) {
    errors.phone = 'Format telephone invalide.';
  }

  if (form.history.length > 1000) errors.history = 'Maximum 1000 caracteres.';
  if (form.allergies.length > 500) errors.allergies = 'Maximum 500 caracteres.';
  if (form.hospitalizations.length > 1200) errors.hospitalizations = 'Maximum 1200 caracteres.';
  if (form.labResults.length > 1200) errors.labResults = 'Maximum 1200 caracteres.';
  return errors;
}

export default function AddPatient() {
  const navigate = useNavigate();
  const { addPatient } = useAppData();
  const { pushToast } = useToast();
  const role = useSessionStore((s) => s.role);
  const importRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (role !== 'secretaire' && role !== 'medecin') {
      pushToast('Acces reserve au medecin ou secretaire.', 'error');
      navigate(ROUTES.dashboard, { replace: true });
    }
  }, [navigate, pushToast, role]);

  if (role !== 'secretaire' && role !== 'medecin') return null;

  const isValid = useMemo(() => Object.keys(validate(form)).length === 0, [form]);

  const setField = (key: keyof FormState, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSave = async () => {
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await addPatient(form);
      setFeedback('Patient cree avec succes.');
      pushToast('Patient ajoute avec succes.', 'success');
      navigate(ROUTES.patients);
    } catch {
      setFeedback('Echec de la creation du patient.');
      pushToast('Echec de la creation du patient.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImportReference = async (file?: File) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as Partial<FormState>;
      setForm((prev) => ({
        ...prev,
        firstName: parsed.firstName ?? prev.firstName,
        lastName: parsed.lastName ?? prev.lastName,
        dateOfBirth: parsed.dateOfBirth ?? prev.dateOfBirth,
        phone: parsed.phone ?? prev.phone,
        email: parsed.email ?? prev.email,
        blood: parsed.blood ?? prev.blood,
        sex: parsed.sex ?? prev.sex,
        allergies: parsed.allergies ?? prev.allergies,
        history: parsed.history ?? prev.history,
        hospitalizations: parsed.hospitalizations ?? prev.hospitalizations,
        labResults: parsed.labResults ?? prev.labResults,
      }));
      setFeedback('Reference importee.');
      pushToast('Reference importee.', 'success');
    } catch {
      setFeedback('Fichier reference invalide (JSON attendu).');
      pushToast('Fichier reference invalide (JSON attendu).', 'error');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 pb-28">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Ajouter un Nouveau Patient</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Saisissez les details essentiels du patient.</p>
        </div>
        <button onClick={() => importRef.current?.click()} className="w-full md:w-auto flex items-center justify-center gap-2 bg-blue-50 text-primary px-5 py-3 rounded-xl font-bold text-sm hover:bg-blue-100 transition-all">
          <Download size={18} />
          Importer une reference
        </button>
        <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={(e) => { void handleImportReference(e.target.files?.[0]); }} />
      </div>

      {feedback && (
        <div aria-live="polite" className="p-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-sm font-semibold">
          {feedback}
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <section className="p-4 sm:p-8 border-b border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-blue-50 p-2 rounded-xl text-primary"><User size={20} /></div>
            <h3 className="text-lg font-extrabold text-slate-900">Informations Personnelles</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <Field label="Prenom *" error={errors.firstName}><input value={form.firstName} onChange={(e) => setField('firstName', e.target.value)} type="text" placeholder="ex. Jonathan" className="input" aria-label="Prenom du patient" /></Field>
            <Field label="Nom *" error={errors.lastName}><input value={form.lastName} onChange={(e) => setField('lastName', e.target.value)} type="text" placeholder="ex. Dupont" className="input" aria-label="Nom du patient" /></Field>
            <Field label="Date de naissance *" error={errors.dateOfBirth}>
              <div className="relative">
                <Calendar size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={form.dateOfBirth} onChange={(e) => setField('dateOfBirth', e.target.value)} type="date" className="input pr-11" aria-label="Date de naissance" />
              </div>
            </Field>
            <Field label="Telephone" error={errors.phone}>
              <div className="relative">
                <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={form.phone} onChange={(e) => setField('phone', e.target.value)} type="tel" placeholder="+33 6 00 00 00 00" className="input pl-12" aria-label="Telephone" />
              </div>
            </Field>
            <Field label="Email" className="md:col-span-2" error={errors.email}>
              <div className="relative">
                <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={form.email} onChange={(e) => setField('email', e.target.value)} type="email" placeholder="jonathan.dupont@exemple.com" className="input pl-12" aria-label="Email" />
              </div>
            </Field>
          </div>
        </section>

        <section className="p-4 sm:p-8 bg-slate-50/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-50 p-2 rounded-xl text-emerald-600"><Stethoscope size={20} /></div>
              <h3 className="text-lg font-extrabold text-slate-900">Informations Cliniques</h3>
            </div>
            <span className="w-fit flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-primary text-[10px] font-extrabold border border-blue-100 uppercase tracking-widest">
              <Sparkles size={12} /> Suggestions IA
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <Field label="Groupe sanguin">
              <select value={form.blood} onChange={(e) => setField('blood', e.target.value)} className="input" aria-label="Groupe sanguin">
                <option value="">Selectionner</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option><option>O+</option><option>O-</option>
              </select>
            </Field>
            <Field label="Sexe biologique">
              <select value={form.sex} onChange={(e) => setField('sex', e.target.value)} className="input" aria-label="Sexe biologique">
                <option value="">Selectionner</option><option>Homme</option><option>Femme</option><option>Autre</option>
              </select>
            </Field>
            <Field label="Allergies" className="md:col-span-2" error={errors.allergies}>
              <textarea value={form.allergies} onChange={(e) => setField('allergies', e.target.value)} placeholder="Allergies medicamenteuses, alimentaires ou environnementales..." className="input min-h-28" aria-label="Allergies" />
            </Field>
            <Field label="Antecedents medicaux" className="md:col-span-2" error={errors.history}>
              <textarea value={form.history} onChange={(e) => setField('history', e.target.value)} placeholder="Historique, chirurgies, pathologies chroniques..." className="input min-h-36" aria-label="Antecedents medicaux" />
            </Field>
            <Field label="Hospitalisations precedentes" className="md:col-span-2" error={errors.hospitalizations}>
              <textarea value={form.hospitalizations} onChange={(e) => setField('hospitalizations', e.target.value)} placeholder="Dates, motifs, services, suites d hospitalisation..." className="input min-h-32" aria-label="Hospitalisations precedentes" />
            </Field>
            <Field label="Examens biologiques / resultats" className="md:col-span-2" error={errors.labResults}>
              <textarea value={form.labResults} onChange={(e) => setField('labResults', e.target.value)} placeholder="NFS, CRP, glycémie, imagerie, observations importantes..." className="input min-h-32" aria-label="Examens biologiques et resultats" />
            </Field>
          </div>
        </section>
      </div>

      <div className="fixed left-0 right-0 bottom-16 lg:bottom-0 border-t border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex gap-3 justify-end">
          <button disabled={saving} onClick={() => navigate(-1)} className="flex-1 sm:flex-none sm:px-8 py-3 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
            <ArrowLeft size={16} />
            Annuler
          </button>
          <button
            onClick={handleSave}
            disabled={!isValid || saving}
            className="flex-1 sm:flex-none sm:px-8 py-3 rounded-xl bg-primary text-white font-bold text-sm shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, className = '', error, children }: { label: string; className?: string; error?: string; children: ReactNode }) {
  return (
    <div className={`space-y-2 ${className}`}>
      <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest ml-1">{label}</label>
      {children}
      {error && <p className="text-[11px] text-rose-600 font-semibold">{error}</p>}
    </div>
  );
}
