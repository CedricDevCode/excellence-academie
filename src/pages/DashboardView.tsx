import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CreditCard,
  GraduationCap,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { getMonthlyChartData } from '../components/admin/helpers';

type Metric = 'revenue' | 'enrollments' | 'profit';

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

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value || 0));
}

function paymentTypeLabel(payment: any) {
  if (payment?.paymentTypeLabel) return payment.paymentTypeLabel;
  const type = String(payment?.type || '').trim().toUpperCase();
  if (type === 'REGISTRATION' || type === 'INSCRIPTION') return 'Inscription';
  if (type === 'MONTHLY' || type === 'MENSUALITE' || type === 'MENSUALITÉ') return 'Mensualité';
  return 'Paiement';
}

function DashboardView({ apiStats, onViewAll }: { apiStats: any; onViewAll?: () => void }) {
  const [metric, setMetric] = useState<Metric>('revenue');
  const totalStudents = Number(apiStats?.totalStudents || 0);
  const totalTeachers = Number(apiStats?.totalTeachers || 0);
  const totalRevenue = Number(apiStats?.totalRevenue || 0);
  const totalExpenses = Number(apiStats?.totalExpenses || 0);
  const netProfit = Number(apiStats?.netProfit || 0);
  const recentPayments = apiStats?.recentPayments || [];
  const monthly = useMemo(() => getMonthlyChartData(apiStats?.chartData || []), [apiStats?.chartData]);
  const enrollmentMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of apiStats?.enrollmentsData || []) map[item.name] = Number(item.Inscriptions || 0);
    return map;
  }, [apiStats?.enrollmentsData]);

  const series = useMemo(() => monthly.map((item: any) => ({
    name: item.name,
    revenue: Number(item.Revenus || 0),
    enrollments: Number(enrollmentMap[item.name] || 0),
    profit: Number(item.Revenus || 0) - Number(item.Depenses || 0),
  })), [monthly, enrollmentMap]);

  const cityData = useMemo(() => {
    const cities = apiStats?.revenueByCityData || [];
    return [...cities].sort((a: any, b: any) => Number(b.Revenus || 0) - Number(a.Revenus || 0)).slice(0, 5);
  }, [apiStats?.revenueByCityData]);

  const stats = [
    { label: 'Étudiants', value: totalStudents.toLocaleString('fr-FR'), sub: 'comptes actifs', icon: <Users size={18} />, color: 'var(--chart-1)', trend: 12.4 },
    { label: 'Enseignants', value: totalTeachers.toLocaleString('fr-FR'), sub: 'formateurs', icon: <GraduationCap size={18} />, color: 'var(--chart-2)', trend: 6.8 },
    { label: 'Revenus', value: `${formatMoney(totalRevenue)} F`, sub: 'FCFA encaissés', icon: <Wallet size={18} />, color: 'var(--chart-3)', trend: 18.2 },
    { label: 'Bénéfice net', value: `${netProfit >= 0 ? '+' : ''}${formatMoney(netProfit)} F`, sub: netProfit >= 0 ? 'excédentaire' : 'déficitaire', icon: <TrendingUp size={18} />, color: 'var(--chart-4)', trend: netProfit >= 0 ? 9.1 : -3.2 },
  ];

  const goals = [
    { label: 'Objectif étudiants', value: totalStudents, target: 150, color: 'var(--chart-1)' },
    { label: 'Objectif enseignants', value: totalTeachers, target: 20, color: 'var(--chart-2)' },
    { label: 'Objectif revenus', value: totalRevenue, target: 5_000_000, color: 'var(--chart-3)' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, index) => (
          <div key={stat.label} className="app-card panel-hover relative overflow-hidden p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-2 font-display text-2xl font-bold tracking-tight text-foreground num">{stat.value}</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `color-mix(in oklch, ${stat.color} 15%, transparent)`, color: stat.color }}>
                {stat.icon}
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <p className="text-xs text-muted-foreground">{stat.sub}</p>
              <span className={`flex items-center gap-1 text-xs font-semibold ${stat.trend >= 0 ? 'text-success' : 'text-destructive'}`}>
                {stat.trend >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {Math.abs(stat.trend).toFixed(1)}%
              </span>
            </div>
            <div className="mt-2 h-10 opacity-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthly} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id={`spark-${index}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={stat.color} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={stat.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey={index === 1 ? 'Revenus' : 'Revenus'} stroke={stat.color} strokeWidth={1.5} fill={`url(#spark-${index})`} dot={false} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-3 lg:grid-cols-3">
        <section className="app-card overflow-hidden md:col-span-2 lg:col-span-2">
          <div className="border-b border-border px-6 pt-5 pb-4 sm:flex sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">Vue d’ensemble</h2>
              <p className="mt-1 text-xs text-muted-foreground">Performance mensuelle de l’exercice en cours</p>
            </div>
            <div className="flex rounded-lg border border-border bg-muted/40 p-1">
              {([
                ['revenue', 'Revenus'],
                ['enrollments', 'Inscriptions'],
                ['profit', 'Bénéfice'],
              ] as Array<[Metric, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMetric(value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${metric === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[340px] p-4 sm:p-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="overview-area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={axisTick} dy={8} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tick={axisTick}
                  tickFormatter={(value: number) => `$${Number(value || 0).toLocaleString('fr-FR')}`}
                />
                <Tooltip
                  cursor={{ fill: 'var(--muted)', fillOpacity: 0.5 }}
                  contentStyle={tooltipStyle}
                  formatter={(value: any) => [
                    `$${Number(value || 0).toLocaleString('fr-FR')}`,
                    metric === 'enrollments' ? 'Inscriptions' : metric === 'profit' ? 'Bénéfice' : 'Revenus',
                  ]}
                />
                <Area type="monotone" dataKey={metric === 'enrollments' ? 'enrollments' : metric === 'profit' ? 'profit' : 'revenue'} stroke="var(--chart-1)" strokeWidth={2} fill="url(#overview-area-fill)" dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <div className="space-y-6 md:col-span-1 lg:col-span-1">
          <section className="app-card overflow-hidden">
            <div className="border-b border-border px-6 pt-5 pb-4">
              <h2 className="font-display text-base font-bold text-foreground">Répartition des revenus</h2>
              <p className="mt-1 text-xs text-muted-foreground">Par ville, sur la période en cours</p>
            </div>
            <div className="flex items-center gap-5 p-4">
              <div className="relative h-36 w-36 shrink-0">
                {cityData.length ? (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={cityData} dataKey="Revenus" nameKey="name" innerRadius={38} outerRadius={58} paddingAngle={4} stroke="none">
                          {cityData.map((_: any, index: number) => (
                            <Cell key={index} fill={`var(--chart-${(index % 5) + 1})`} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(value: any) => [`${Number(value || 0).toLocaleString('fr-FR')} FCFA`, 'Revenus']} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-display text-base font-bold text-foreground num">{formatMoney(totalRevenue)}</span>
                      <span className="text-[10px] text-muted-foreground">FCFA</span>
                    </div>
                  </>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Aucune donnée</div>
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2.5">
                {cityData.slice(0, 4).map((city: any, index: number) => (
                  <div key={city.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 text-muted-foreground min-w-0">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--chart-${(index % 5) + 1})` }} />
                      <span className="truncate">{city.name}</span>
                    </span>
                    <span className="font-semibold text-foreground num whitespace-nowrap">{formatMoney(city.Revenus)} F</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="app-card overflow-hidden">
            <div className="px-6 pt-5 pb-4">
              <h2 className="font-display text-base font-bold text-foreground">Objectifs</h2>
              <p className="mt-1 text-xs text-muted-foreground">Progression du mois</p>
            </div>
            <div className="mt-5 space-y-5 px-6 pb-5">
              {goals.map((goal) => {
                const percent = Math.min(100, Math.round((goal.value / goal.target) * 100));
                return (
                  <div key={goal.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-muted-foreground">{goal.label}</span>
                      <span className="font-semibold text-foreground num">{percent}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-primary/15">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${percent}%`, background: goal.color }} />
                    </div>
                    <div className="flex justify-between mt-1 text-[10px] text-muted-foreground">
                      <span>{Number(goal.value).toLocaleString('fr-FR')}</span>
                      <span>Cible : {Number(goal.target).toLocaleString('fr-FR')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <section className="app-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-6 pt-5 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-foreground">Paiements récents</h2>
            <p className="mt-1 text-xs text-muted-foreground">Dernières transactions enregistrées</p>
          </div>
          <button type="button" onClick={onViewAll} title="Voir les étudiants" className="text-xs font-medium text-primary hover:underline">Voir plus ↗</button>
        </div>
        <div className="overflow-x-auto">
          {recentPayments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CreditCard size={26} className="mb-3 text-muted-foreground/40" />
              <p className="text-sm font-semibold text-foreground">Aucun paiement pour l’instant</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">Les encaissements validés apparaîtront ici.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-6 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Matricule</th>
                  <th className="px-4 py-3 font-medium">Formation</th>
                  <th className="px-4 py-3 font-medium">Type de paiement</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-6 py-3 text-right font-medium">Montant</th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((payment: any, index: number) => {
                  const name = payment.user?.name || 'Inconnu';
                  const email = payment.user?.email || '';
                  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((word: string) => word[0]?.toUpperCase()).join('');
                  const status = payment.status === 'SUCCESS' ? 'Payé' : payment.status === 'PENDING' ? 'En attente' : 'Échoué';
                  const badge = payment.status === 'SUCCESS'
                    ? 'bg-emerald-600 text-white'
                    : payment.status === 'PENDING'
                      ? 'bg-amber-500 text-white'
                      : 'bg-red-600 text-white';
                  return (
                    <tr key={index} className="border-b border-border transition-colors last:border-0 hover:bg-accent/40">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary num">{initials || '?'}</span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-foreground">{name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{email}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{payment.user?.matricule || '—'}</td>
                      <td className="px-4 py-3 text-foreground">{payment.course?.title || '—'}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                          {paymentTypeLabel(payment)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${badge}`}>{status}</span>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <span className="block font-bold text-foreground num">{Number(payment.amount || 0).toLocaleString('fr-FR')} F</span>
                        {Array.isArray(payment.lines) && payment.lines.length > 1 && (
                          <span className="block text-[11px] text-muted-foreground num">
                            {payment.lines.map((line: any) => `${Number(line.amount || 0).toLocaleString('fr-FR')} F`).join(' + ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {totalExpenses > 0 && (
          <div className="flex items-center justify-between border-t border-border px-6 py-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><ArrowDownRight size={12} className="text-destructive" /> Dépenses cumulées</span>
            <span className="font-bold text-foreground num">{totalExpenses.toLocaleString('fr-FR')} FCFA</span>
          </div>
        )}
      </section>
    </div>
  );
}

export default DashboardView;
