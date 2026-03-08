import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type ChartPoint = {
  name: string;
  value: number;
};

type DashboardAreaChartCardProps = {
  chartData: ChartPoint[];
  lastUpdatedLabel: string;
};

export default function DashboardAreaChartCard({ chartData, lastUpdatedLabel }: DashboardAreaChartCardProps) {
  return (
    <div className="surface-card p-4 sm:p-6 [content-visibility:auto]">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900">Charge de consultations</h3>
          <p className="text-xs text-slate-500 font-medium">Projection basee sur l activite actuelle</p>
        </div>
        <span className="text-[11px] font-semibold text-slate-500">Maj {lastUpdatedLabel}</span>
      </div>

      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#137fec" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#137fec" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#94a3b8' }} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#94a3b8' }} />
            <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
            <Area type="monotone" dataKey="value" stroke="#137fec" strokeWidth={3} fillOpacity={1} fill="url(#colorValue)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
