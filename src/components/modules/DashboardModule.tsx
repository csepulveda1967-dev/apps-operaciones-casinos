import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { AppDatabase, NavSectionId } from '../../types/domain';
import {
  analizarRentabilidadContratos,
  calcularAlertasActivas,
  getLocalMonthISO,
  getLocalTodayISO,
  shiftDaysISO,
} from '../../services/calculations';
import { formatCurrency, formatDateCL, formatNumber, formatPercent } from '../../config/currency';
import { KpiCard } from '../ui/KpiCard';
import { StatusLabel } from '../ui/StatusLabel';

interface DashboardModuleProps {
  db: AppDatabase;
  onNavigate: (section: NavSectionId) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({ db, onNavigate }) => {
  const today = getLocalTodayISO();
  const currentMonth = getLocalMonthISO(today);

  const kpis = useMemo(() => {
    const prodHoy = db.producciones.filter((p) => p.fecha === today);
    const racHoy = db.racionesServidas.filter((r) => r.fecha === today);

    const planificadasHoy = prodHoy.reduce((acc, p) => acc + p.racionesPlanificadas, 0);
    const servidasHoy = racHoy.reduce((acc, r) => acc + r.racionesServidas, 0);
    const extrasHoy = racHoy.reduce((acc, r) => acc + r.racionesExtra, 0);
    const cumplimientoHoy = planificadasHoy > 0 ? servidasHoy / planificadasHoy : 0;

    const rentContratos = analizarRentabilidadContratos(db, currentMonth, today);
    const ingresosPeriodo = rentContratos.reduce((acc, c) => acc + c.ingresosMes, 0);
    const margenPeriodo = rentContratos.reduce((acc, c) => acc + c.margenMes, 0);
    const margenPctPeriodo = ingresosPeriodo > 0 ? margenPeriodo / ingresosPeriodo : 0;

    const contratosEnRiesgo = rentContratos.filter(
      (c) => c.estadoReal !== 'Vigente' || c.margenPct < 0.18
    );

    const alertas = calcularAlertasActivas(db, today);

    return {
      planificadasHoy,
      servidasHoy,
      extrasHoy,
      cumplimientoHoy,
      ingresosPeriodo,
      margenPeriodo,
      margenPctPeriodo,
      contratosEnRiesgo,
      rentContratos,
      alertas,
    };
  }, [db, today, currentMonth]);

  const tendencia30Dias = useMemo(() => {
    const startISO = shiftDaysISO(today, -29);
    const byDay = new Map<string, { fecha: string; label: string; planificadas: number; servidas: number }>();

    for (let i = 0; i < 30; i++) {
      const f = shiftDaysISO(startISO, i);
      byDay.set(f, {
        fecha: f,
        label: f.slice(8, 10) + '/' + f.slice(5, 7),
        planificadas: 0,
        servidas: 0,
      });
    }

    for (const p of db.producciones) {
      const item = byDay.get(p.fecha);
      if (item) item.planificadas += p.racionesPlanificadas;
    }
    for (const r of db.racionesServidas) {
      const item = byDay.get(r.fecha);
      if (item) item.servidas += r.racionesServidas;
    }

    return Array.from(byDay.values());
  }, [db.producciones, db.racionesServidas, today]);

  const rentabilidadPorContratoChart = useMemo(() => {
    return kpis.rentContratos.map((rc) => ({
      codigo: rc.contrato.codigo,
      ingresosM: Math.round(rc.ingresosMes / 1000000 * 10) / 10,
      margenM: Math.round(rc.margenMes / 1000000 * 10) / 10,
      margenPct: Math.round(rc.margenPct * 1000) / 10,
    }));
  }, [kpis.rentContratos]);

  const resumenSedesHoy = useMemo(() => {
    return db.sedes.map((sede) => {
      const contrato = db.contratos.find((c) => c.sedeId === sede.id);
      const cliente = db.clientes.find((cl) => cl.id === sede.clienteId);
      const plan = db.producciones
        .filter((p) => p.sedeId === sede.id && p.fecha === today)
        .reduce((acc, p) => acc + p.racionesPlanificadas, 0);
      const serv = db.racionesServidas
        .filter((r) => r.sedeId === sede.id && r.fecha === today)
        .reduce((acc, r) => acc + r.racionesServidas, 0);
      const noShow = db.racionesServidas
        .filter((r) => r.sedeId === sede.id && r.fecha === today)
        .reduce((acc, r) => acc + r.ausenciasNoShow, 0);
      return {
        sede,
        contratoCodigo: contrato?.codigo || '—',
        clienteNombre: cliente?.razonSocial || '—',
        plan,
        serv,
        noShow,
        cumplimiento: plan > 0 ? serv / plan : 0,
      };
    });
  }, [db, today]);

  return (
    <div className="space-y-6">
      {/* Encabezado contextual */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">
            Resumen ejecutivo calculado al {formatDateCL(today)} · Todos los valores en moneda local
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('operacion')}
            className="px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            Registrar operación de hoy
          </button>
        </div>
      </div>

      {/* 4 KPIs principales calculados desde datos reales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Raciones servidas hoy"
          value={formatNumber(kpis.servidasHoy)}
          detail={`Planificadas: ${formatNumber(kpis.planificadasHoy)} · Cumplimiento ${formatPercent(kpis.cumplimientoHoy)} · Extras: ${kpis.extrasHoy}`}
          tone={kpis.cumplimientoHoy >= 0.92 ? 'positive' : 'warning'}
          onClick={() => onNavigate('operacion')}
        />
        <KpiCard
          label="Margen operacional (30 días)"
          value={formatCurrency(kpis.margenPeriodo)}
          detail={`Margen ${formatPercent(kpis.margenPctPeriodo)} sobre ${formatCurrency(kpis.ingresosPeriodo)}`}
          tone={kpis.margenPctPeriodo >= 0.2 ? 'positive' : 'warning'}
          onClick={() => onNavigate('costos')}
        />
        <KpiCard
          label="Contratos en riesgo"
          value={formatNumber(kpis.contratosEnRiesgo.length)}
          detail={`De ${db.contratos.length} contratos activos · Vencimiento o margen < 18%`}
          tone={kpis.contratosEnRiesgo.length > 0 ? 'warning' : 'positive'}
          onClick={() => onNavigate('contratos')}
        />
        <KpiCard
          label="Alertas activas"
          value={formatNumber(kpis.alertas.length)}
          detail={`${kpis.alertas.filter((a) => a.severidad === 'alta').length} de prioridad alta (desviación >5%, stock, mora)`}
          tone={kpis.alertas.some((a) => a.severidad === 'alta') ? 'danger' : 'default'}
        />
      </div>

      {/* Gráficos principales */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tendencia de raciones (últimos 30 días)
              </h2>
              <p className="text-xs text-slate-500">
                Comparación diaria entre producción planificada y raciones servidas
              </p>
            </div>
          </div>
          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={tendencia30Dias} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} interval={4} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value) => formatNumber(Number(value ?? 0))}
                  contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="planificadas"
                  name="Planificadas"
                  stroke="#64748b"
                  fill="#e2e8f0"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="servidas"
                  name="Servidas"
                  stroke="#0f766e"
                  fill="#99f6e4"
                  fillOpacity={0.45}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Ingresos y margen por contrato (MM CLP)
            </h2>
            <p className="text-xs text-slate-500">
              Evaluación de últimos 30 días descontando costo directo e indirecto
            </p>
          </div>
          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rentabilidadPorContratoChart}
                margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="codigo" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value, name) =>
                    String(name ?? '').includes('%')
                      ? `${Number(value ?? 0)}%`
                      : `$${Number(value ?? 0)} MM`
                  }
                  contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ingresosM" name="Ingresos (MM)" fill="#334155" radius={[4, 4, 0, 0]} />
                <Bar dataKey="margenM" name="Margen (MM)" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Alertas activas + Pulso por sede */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Alertas operativas y contractuales
            </h2>
            <span className="text-xs text-slate-500 font-mono-num">
              {kpis.alertas.length} activas
            </span>
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto max-h-80">
            {kpis.alertas.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                Sin alertas activas en este momento.
              </p>
            ) : (
              kpis.alertas.slice(0, 10).map((alerta) => (
                <button
                  key={alerta.id}
                  type="button"
                  onClick={() => onNavigate(alerta.modulo)}
                  className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-slate-50 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusLabel
                        label={alerta.tipo}
                        tone={alerta.severidad === 'alta' ? 'danger' : 'warning'}
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        {alerta.titulo}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{alerta.detalle}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Operación del día por sede ({formatDateCL(today)})
              </h2>
              <p className="text-xs text-slate-500">
                Raciones planificadas, servidas y ausencias registradas hoy
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('operacion')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Ir a operación
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3 font-medium">Sede / Contrato</th>
                  <th className="py-2 px-2 font-medium text-right">Plan.</th>
                  <th className="py-2 px-2 font-medium text-right">Servidas</th>
                  <th className="py-2 px-2 font-medium text-right">No-Show</th>
                  <th className="py-2 pl-2 font-medium text-right">Cumpl.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {resumenSedesHoy.map((row) => (
                  <tr key={row.sede.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900">{row.sede.nombre}</p>
                      <p className="text-xs text-slate-500">
                        {row.contratoCodigo} · {row.clienteNombre}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num">
                      {formatNumber(row.plan)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num font-medium text-slate-900">
                      {formatNumber(row.serv)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-slate-600">
                      {formatNumber(row.noShow)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono-num">
                      {row.plan > 0 ? formatPercent(row.cumplimiento) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
