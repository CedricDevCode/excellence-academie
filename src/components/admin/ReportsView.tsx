import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileText, TrendingUp, Wallet, Users, ArrowDownRight } from 'lucide-react';
import { getMonthlyChartData, downloadCsv, printReportHtml } from './helpers';

const tooltipStyle = {
  background: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: '0.625rem',
  boxShadow: '0 12px 30px -12px oklch(0% 0 0 / .35)',
  color: 'var(--popover-foreground)',
  fontSize: 12,
  padding: '8px 12px',
};

const axisTick = { fill: 'var(--muted-foreground)', fontSize: 11 };

export default function ReportsView({ apiStats }: { apiStats: any }) {
  const chartData = getMonthlyChartData(apiStats?.chartData || []);
  const enrollmentsData: Array<{ name: string; Inscriptions: number }> = apiStats?.enrollmentsData?.length ? apiStats.enrollmentsData : [{ name: 'Aucun', Inscriptions: 0 }];
  const revenueData = apiStats?.revenueByCityData?.length
    ? [...apiStats.revenueByCityData].sort((a: any, b: any) => b.Revenus - a.Revenus)
    : [{ name: 'Aucune', Revenus: 0 }];

  const totalRevenue = Number(apiStats?.totalRevenue || 0);
  const totalExpenses = Number(apiStats?.totalExpenses || 0);
  const netProfit = Number(apiStats?.netProfit || 0);
  const totalEnrollments = enrollmentsData.reduce((sum, item) => sum + Number(item.Inscriptions || 0), 0);

  const monthEnrollmentsMap = enrollmentsData.reduce((acc, item) => {
    acc[item.name] = Number(item.Inscriptions || 0);
    return acc;
  }, {} as Record<string, number>);

  const exportRows = chartData.map((item) => [
    item.name,
    String(item.Revenus),
    String(item.Depenses),
    String(monthEnrollmentsMap[item.name] || 0),
  ]);

  const handleExportCsv = () => {
    downloadCsv('rapport-financier.csv', [['Mois', 'Revenus', 'Dépenses', 'Inscriptions'], ...exportRows]);
  };

  const handleExportPdf = () => {
    printReportHtml('Rapport financier', {
      totalRevenue,
      totalExpenses,
      netProfit,
      chartData,
    });
  };

  const summary = [
    { label: 'Revenus totaux', value: totalRevenue, icon: <Wallet size={17} />, color: 'var(--chart-1)' },
    { label: 'Dépenses', value: totalExpenses, icon: <ArrowDownRight size={17} />, color: 'var(--chart-4)' },
    { label: 'Bénéfice net', value: netProfit, icon: <TrendingUp size={17} />, color: 'var(--chart-2)' },
    { label: 'Inscriptions', value: totalEnrollments, icon: <Users size={17} />, color: 'var(--chart-3)' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <FileText size={18} className="text-primary" /> Rapports & Statistiques
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Vue synthétique des revenus, dépenses et inscriptions.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={handleExportCsv} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-accent">
            <Download size={16} /> Exporter CSV
          </button>
          <button onClick={handleExportPdf} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            <FileText size={16} /> Exporter PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((item) => (
          <div key={item.label} className="app-card flex items-center justify-between p-5">
            <div>
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className="mt-1.5 font-display text-xl font-bold text-foreground num">{Number(item.value).toLocaleString('fr-FR')}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `color-mix(in oklch, ${item.color} 15%, transparent)`, color: item.color }}>
              {item.icon}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="app-card overflow-hidden">
          <div className="border-b border-border px-6 pt-5 pb-4">
            <h3 className="font-display text-base font-bold text-foreground">Tendance financière</h3>
            <p className="mt-1 text-xs text-muted-foreground">Évolution des revenus et dépenses jusqu’à aujourd’hui.</p>
          </div>
          <div className="h-72 p-4 sm:p-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="report-revenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="report-expense" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-4)" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="var(--chart-4)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={axisTick} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={axisTick} width={52} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value: any) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`} />
                <Legend iconType="circle" wrapperStyle={{ color: 'var(--muted-foreground)', fontSize: 12 }} />
                <Area type="monotone" dataKey="Revenus" stroke="var(--chart-1)" fill="url(#report-revenue)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
                <Area type="monotone" dataKey="Depenses" stroke="var(--chart-4)" fill="url(#report-expense)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="app-card overflow-hidden">
          <div className="border-b border-border px-6 pt-5 pb-4">
            <h3 className="font-display text-base font-bold text-foreground">Inscriptions par mois</h3>
            <p className="mt-1 text-xs text-muted-foreground">Nouveaux étudiants enregistrés.</p>
          </div>
          <div className="h-72 p-4 sm:p-6">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollmentsData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={axisTick} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={axisTick} width={40} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--muted)', fillOpacity: 0.5 }} />
                <Bar dataKey="Inscriptions" fill="var(--chart-3)" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="app-card overflow-hidden xl:col-span-2">
          <div className="border-b border-border px-6 pt-5 pb-4">
            <h3 className="font-display text-base font-bold text-foreground">Revenus par ville</h3>
            <p className="mt-1 text-xs text-muted-foreground">Classement des villes les plus contributrices.</p>
          </div>
          <div className="h-72 p-4 sm:p-6">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }} barCategoryGap="24%">
                <CartesianGrid strokeDasharray="3 6" horizontal={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis type="number" axisLine={false} tickLine={false} tick={axisTick} />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={axisTick} width={80} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--muted)', fillOpacity: 0.5 }} formatter={(value: any) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`} />
                <Bar dataKey="Revenus" fill="var(--chart-2)" radius={[0, 6, 6, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="app-card overflow-hidden">
          <div className="border-b border-border px-6 pt-5 pb-4">
            <h3 className="font-display text-base font-bold text-foreground">Répartition</h3>
            <p className="mt-1 text-xs text-muted-foreground">Revenus par ville</p>
          </div>
          <div className="relative h-56 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={revenueData} dataKey="Revenus" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3} stroke="none">
                  {revenueData.map((_: any, index: number) => (
                    <Cell key={index} fill={`var(--chart-${(index % 5) + 1})`} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(value: any) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-lg font-bold text-foreground num">{revenueData.length}</span>
              <span className="text-[11px] text-muted-foreground">villes</span>
            </div>
          </div>
          <div className="space-y-2 px-6 pb-5">
            {revenueData.slice(0, 4).map((city: any, index: number) => (
              <div key={city.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--chart-${(index % 5) + 1})` }} />
                  {city.name}
                </span>
                <span className="font-semibold text-foreground num">{Number(city.Revenus || 0).toLocaleString('fr-FR')}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
