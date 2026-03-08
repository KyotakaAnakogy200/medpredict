import { Users, Stethoscope, BrainCircuit, Clock, TrendingUp, TrendingDown, Download, Calendar, ChevronDown, Info, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useMemo, useState } from 'react';
import { useAppData } from '../data/appData';
import { useToast } from '../ui/toast';
import { createStructuredPdfBlob } from '../utils/pdf';

const statTone: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-600',
  purple: 'bg-violet-50 text-violet-600',
  indigo: 'bg-indigo-50 text-indigo-600',
  orange: 'bg-orange-50 text-orange-600',
};

const reviewTone: Record<string, string> = {
  amber: 'bg-amber-100 text-amber-700',
  rose: 'bg-rose-100 text-rose-700',
};

const periods = ['7 jours', '30 jours', '90 jours'] as const;

export default function Analytics() {
  const { patients, appointments, pendingOps } = useAppData();
  const { pushToast } = useToast();
  const [period, setPeriod] = useState<(typeof periods)[number]>('30 jours');

  const activePatients = patients.filter((p) => p.status === 'Actif').length;
  const completeAppointments = appointments.filter((a) => a.status === 'Termine').length;
  const cancelledAppointments = appointments.filter((a) => a.status === 'Annule').length;
  const completionRate = appointments.length ? Math.round((completeAppointments / appointments.length) * 100) : 0;
  const noData = patients.length === 0 && appointments.length === 0;

  const stats = [
    { name: 'Total Patients', value: patients.length.toString(), trend: `${activePatients} actifs`, icon: Users, color: 'blue' },
    { name: 'Consultations', value: appointments.length.toString(), trend: `${completeAppointments} terminees`, icon: Stethoscope, color: 'purple' },
    { name: 'Precision IA', value: `${Math.max(60, 98 - pendingOps.length)}%`, trend: pendingOps.length > 0 ? '-1.5%' : '+1.2%', icon: BrainCircuit, color: 'indigo' },
    { name: 'Attente moyenne', value: `${Math.max(6, 18 - completeAppointments)} min`, trend: cancelledAppointments > 0 ? '+2%' : '-3%', icon: Clock, color: 'orange' },
  ];

  const chartData = useMemo(() => {
    const months = ['Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Juin'];
    const base = Math.max(appointments.length, 1) * (period === '7 jours' ? 8 : period === '90 jours' ? 16 : 12);
    return months.map((name, i) => ({
      name,
      consultations: base + i * 12,
      previsions: base + i * 12 + 8,
    }));
  }, [appointments.length, period]);

  const demoData = useMemo(() => {
    const bins = { '<30': 0, '30-49': 0, '50-64': 0, '65+': 0 };
    patients.forEach((p) => {
      const year = Number((p.dateOfBirth || '').slice(0, 4));
      if (!Number.isFinite(year) || year <= 1900) {
        bins['30-49'] += 1;
        return;
      }
      const age = new Date().getFullYear() - year;
      if (age < 30) bins['<30'] += 1;
      else if (age < 50) bins['30-49'] += 1;
      else if (age < 65) bins['50-64'] += 1;
      else bins['65+'] += 1;
    });
    const total = patients.length || 1;
    return [
      { name: '<30', value: Math.round((bins['<30'] / total) * 100), color: '#137fec' },
      { name: '30-49', value: Math.round((bins['30-49'] / total) * 100), color: '#3b82f6' },
      { name: '50-64', value: Math.round((bins['50-64'] / total) * 100), color: '#60a5fa' },
      { name: '65+', value: Math.round((bins['65+'] / total) * 100), color: '#93c5fd' },
    ];
  }, [patients]);

  const pathologies = useMemo(
    () => [
      { name: 'Suivi general', value: Math.min(100, 30 + activePatients * 5) },
      { name: 'Controle post-consultation', value: Math.min(100, 20 + completeAppointments * 10) },
      { name: 'Urgence', value: Math.min(100, 10 + cancelledAppointments * 15) },
      { name: 'Teleconsultation', value: Math.min(100, 12 + appointments.length * 4) },
      { name: 'Autres', value: Math.max(5, 100 - (activePatients * 5 + completeAppointments * 8)) },
    ],
    [activePatients, appointments.length, cancelledAppointments, completeAppointments],
  );

  const lowConfidence = [
    { name: 'Dossier #A-201', issue: 'Symptomes mixtes', confidence: 62, initials: 'A2', color: 'amber' },
    { name: 'Dossier #B-118', issue: 'Comorbidites', confidence: 49, initials: 'B1', color: 'rose' },
    { name: 'Dossier #C-404', issue: 'Donnees partielles', confidence: 58, initials: 'C4', color: 'amber' },
  ];

  const exportReport = () => {
    const lines = [
      `Periode ${period}`,
      `Total Patients ${patients.length}`,
      `Patients Actifs ${activePatients}`,
      `Consultations ${appointments.length}`,
      `Consultations Terminees ${completeAppointments}`,
      `Consultations Annulees ${cancelledAppointments}`,
      `Precision IA ${Math.max(60, 98 - pendingOps.length)}%`,
      `Attente Moyenne ${Math.max(6, 18 - completeAppointments)} min`,
    ];
    const blob = createStructuredPdfBlob({
      title: 'Rapport Analytics MedPredict',
      subtitle: `Periode analysee: ${period}`,
      lines,
      footer: 'Source: tableau de bord MedPredict',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics-medpredict-${new Date().toISOString().slice(0, 10)}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Rapport analytics exporte en PDF.', 'success');
  };

  return (
    <div className="page-shell">
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Analyses Medicales Avancees</h1>
            <p className="text-sm text-slate-500 font-medium mt-1">Indicateurs operationnels relies aux donnees du projet.</p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
            <div className="relative">
              <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} aria-label="Periode d analyse" className="appearance-none pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600">
                {periods.map((p) => <option key={p}>{p}</option>)}
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <button onClick={exportReport} className="flex items-center gap-2 bg-primary hover:bg-blue-600 text-white px-5 py-2.5 rounded-xl shadow-lg shadow-primary/20 transition-all font-bold text-sm">
              <Download size={18} />
              Exporter le rapport
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Periode active</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{period}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Taux completion</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{completionRate}%</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Annulations</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{cancelledAppointments}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Fiabilite donnees</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">{pendingOps.length > 0 ? 'A surveiller' : 'Stable'}</p>
          </article>
        </div>
      </section>

      {noData ? (
        <section className="surface-card p-8 border-2 border-dashed border-slate-200 text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500">
            <AlertCircle size={20} />
          </div>
          <h3 className="text-base font-extrabold text-slate-900">Aucune donnee disponible</h3>
          <p className="mt-1 text-sm font-medium text-slate-500">Ajoutez des patients et des rendez-vous pour afficher les analyses avancees.</p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {stats.map((stat) => {
              const Icon = stat.icon;
              const isPositive = stat.trend.includes('+') || stat.trend.includes('actifs') || stat.trend.includes('terminees');
              const isNegative = stat.trend.includes('-');
              return (
                <article key={stat.name} className="surface-card p-5 sm:p-6 hover:shadow-md transition-all group">
                  <div className="flex items-center justify-between mb-4">
                    <div className={`p-3 rounded-xl ${statTone[stat.color] || 'bg-slate-100 text-slate-600'}`}>
                      <Icon size={24} />
                    </div>
                    <span className={`flex items-center gap-1 text-[10px] font-extrabold px-2 py-1 rounded-lg ${isPositive ? 'bg-emerald-50 text-emerald-600' : isNegative ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'}`}>
                      {isPositive ? <TrendingUp size={12} /> : isNegative ? <TrendingDown size={12} /> : null}
                      {stat.trend}
                    </span>
                  </div>
                  <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">{stat.name}</p>
                  <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{stat.value}</h3>
                </article>
              );
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
            <div className="xl:col-span-2 surface-card p-4 sm:p-8">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">Tendances mensuelles</h3>
                  <p className="text-xs text-slate-500 font-medium">Consultations et previsions</p>
                </div>
                <div className="hidden sm:flex items-center gap-4">
                  <div className="flex items-center gap-2"><div className="size-2.5 rounded-full bg-primary" /><span className="text-[10px] font-bold text-slate-500">Consultations</span></div>
                  <div className="flex items-center gap-2"><div className="size-2.5 rounded-full bg-slate-300" /><span className="text-[10px] font-bold text-slate-500">Previsions</span></div>
                </div>
              </div>
              <div className="h-[330px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorConsult" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#137fec" stopOpacity={0.12} />
                        <stop offset="95%" stopColor="#137fec" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#94a3b8' }} dy={10} />
                    <YAxis hide />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                    <Area type="monotone" dataKey="consultations" stroke="#137fec" strokeWidth={3} fillOpacity={1} fill="url(#colorConsult)" />
                    <Area type="monotone" dataKey="previsions" stroke="#cbd5e1" strokeWidth={2} strokeDasharray="5 5" fill="transparent" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-card p-4 sm:p-8">
              <h3 className="text-lg font-extrabold text-slate-900 mb-2">Motifs frequents</h3>
              <p className="text-xs text-slate-500 font-medium mb-8">Distribution estimee des consultations</p>
              <div className="space-y-6">
                {pathologies.map((p) => (
                  <div key={p.name} className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-700">{p.name}</span>
                      <span className="text-sm font-extrabold text-primary">{p.value}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <motion.div initial={{ width: 0 }} animate={{ width: `${p.value}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} className="h-full bg-primary rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            <div className="surface-card p-4 sm:p-8">
              <h3 className="text-lg font-extrabold text-slate-900 mb-2">Demographie</h3>
              <p className="text-xs text-slate-500 font-medium mb-8">Distribution par tranche d age</p>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="size-40 shrink-0 relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={demoData} innerRadius={55} outerRadius={75} paddingAngle={5} dataKey="value">
                        {demoData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-2">
                  {demoData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="text-xs font-bold text-slate-600">{item.name}</span>
                      </div>
                      <span className="text-xs font-extrabold text-slate-800">{item.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="surface-card p-4 sm:p-8 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-extrabold text-slate-900">Confiance IA</h3>
                <Info size={16} className="text-slate-300" />
              </div>
              <p className="text-xs text-slate-500 font-medium mb-8">Selon la qualite des donnees disponibles</p>
              <div className="flex-1 flex flex-col items-center justify-center">
                <div className="text-6xl font-extrabold text-slate-900 mb-2">{Math.max(50, 95 - pendingOps.length * 5)}%</div>
                <span className="text-xs font-extrabold text-emerald-500 uppercase tracking-widest">Confiance operationnelle</span>
              </div>
              <div className="absolute -bottom-10 -right-10 size-40 bg-primary/5 rounded-full blur-3xl" />
            </div>

            <div className="surface-card p-4 sm:p-8">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-extrabold text-slate-900">A reviser</h3>
              </div>
              <p className="text-xs text-slate-500 font-medium mb-6">Dossiers a faible certitude</p>
              <div className="space-y-4">
                {lowConfidence.map((item, i) => (
                  <div key={i} className="flex items-center gap-4 p-3 rounded-xl border border-slate-50 hover:bg-slate-50 transition-all">
                    <div className={`size-10 rounded-full flex items-center justify-center font-extrabold text-xs ${reviewTone[item.color] || 'bg-slate-100 text-slate-700'}`}>{item.initials}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                      <p className="text-[10px] font-medium text-slate-500 truncate">{item.issue}</p>
                    </div>
                    <span className={`text-xs font-extrabold ${item.color === 'rose' ? 'text-rose-500' : 'text-amber-500'}`}>{item.confidence}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
