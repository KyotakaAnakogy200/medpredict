import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';

type PiePoint = {
  name: string;
  value: number;
  color: string;
};

type DashboardBloodChartCardProps = {
  pieData: PiePoint[];
};

export default function DashboardBloodChartCard({ pieData }: DashboardBloodChartCardProps) {
  return (
    <div className="surface-card p-6 [content-visibility:auto]">
      <h3 className="text-lg font-extrabold text-slate-900 mb-6">Repartition groupes sanguins</h3>

      {pieData.length === 0 ? (
        <p className="text-sm font-semibold text-slate-500">Aucune donnee patient disponible.</p>
      ) : (
        <div className="flex items-center gap-6">
          <div className="h-[160px] w-[160px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} innerRadius={50} outerRadius={70} paddingAngle={3} dataKey="value">
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 space-y-3">
            {pieData.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-xs font-bold text-slate-600">{item.name}</span>
                </div>
                <span className="text-xs font-extrabold text-slate-900">{item.value}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
