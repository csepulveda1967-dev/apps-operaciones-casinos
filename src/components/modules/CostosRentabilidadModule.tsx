import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search } from 'lucide-react';
import { AppDatabase, ClasificacionRentabilidad } from '../../types/domain';
import {
  AnalisisPlato,
  analizarRentabilidadContratos,
  analizarRentabilidadPlatos,
  calcularDesviacionConsumo,
  getLocalMonthISO,
  getLocalTodayISO,
} from '../../services/calculations';
import { formatCurrency, formatNumber, formatPercent } from '../../config/currency';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { KpiCard } from '../ui/KpiCard';
import { StatusLabel } from '../ui/StatusLabel';

interface CostosRentabilidadModuleProps {
  db: AppDatabase;
}

export const CostosRentabilidadModule: React.FC<CostosRentabilidadModuleProps> = ({ db }) => {
  const today = getLocalTodayISO();
  const currentMonth = getLocalMonthISO(today);

  const [activeTab, setActiveTab] = useState<'platos' | 'contratos' | 'desviaciones'>('platos');
  const [search, setSearch] = useState('');
  const [clasificacionFilter, setClasificacionFilter] = useState<string>('Todas');

  const analisisPlatos = useMemo(
    () => analizarRentabilidadPlatos(db, currentMonth),
    [db, currentMonth]
  );

  const analisisContratos = useMemo(
    () => analizarRentabilidadContratos(db, currentMonth, today),
    [db, currentMonth, today]
  );

  const desviacionesInsumos = useMemo(() => {
    return db.insumos
      .map((ins) => {
        const { desviacion, alertaSupera5Pct } = calcularDesviacionConsumo(
          ins.consumoRealMes,
          ins.consumoTeoricoMes
        );
        const diferenciaQty = Math.round((ins.consumoRealMes - ins.consumoTeoricoMes) * 10) / 10;
        const impactoCosto = Math.round(diferenciaQty * ins.precioUnitario);
        return {
          insumo: ins,
          desviacion,
          alertaSupera5Pct,
          diferenciaQty,
          impactoCosto,
        };
      })
      .sort((a, b) => b.desviacion - a.desviacion);
  }, [db.insumos]);

  const filteredPlatos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analisisPlatos.filter((p) => {
      const matchQ =
        !q ||
        p.plato.nombre.toLowerCase().includes(q) ||
        p.plato.codigo.toLowerCase().includes(q) ||
        p.plato.tipoServicio.toLowerCase().includes(q);
      const matchClas =
        clasificacionFilter === 'Todas' || p.clasificacion === clasificacionFilter;
      return matchQ && matchClas;
    });
  }, [analisisPlatos, search, clasificacionFilter]);

  const summary = useMemo(() => {
    const estrellas = analisisPlatos.filter((p) => p.clasificacion === 'Estrella').length;
    const margenBajo = analisisPlatos.filter((p) => p.clasificacion === 'Margen Bajo').length;
    const avgMargenPct =
      analisisPlatos.reduce((acc, p) => acc + p.margenPct, 0) /
      Math.max(analisisPlatos.length, 1);
    const alertasDesv = desviacionesInsumos.filter((d) => d.alertaSupera5Pct);
    const impactoDesvTotal = alertasDesv.reduce((acc, d) => acc + Math.max(0, d.impactoCosto), 0);
    return {
      estrellas,
      margenBajo,
      avgMargenPct,
      alertasDesvCount: alertasDesv.length,
      impactoDesvTotal,
    };
  }, [analisisPlatos, desviacionesInsumos]);

  const chartPlatos = useMemo(() => {
    return analisisPlatos.slice(0, 10).map((p) => ({
      codigo: p.plato.codigo,
      costoPlato: p.costoPlato,
      costoIndirecto: p.costoIndirecto,
      margen: Math.max(0, p.margen),
    }));
  }, [analisisPlatos]);

  const clasificacionTone = (c: ClasificacionRentabilidad) =>
    c === 'Estrella' ? 'success' : c === 'Rentable' ? 'accent' : 'danger';

  const platoColumns: ColumnDef<AnalisisPlato>[] = [
    {
      key: 'plato',
      header: 'Plato / Servicio',
      sortValue: (p) => p.plato.nombre,
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-900">
            <span className="font-mono-num text-xs text-slate-500 mr-1.5">{p.plato.codigo}</span>
            {p.plato.nombre}
          </p>
          <p className="text-xs text-slate-500">{p.plato.tipoServicio}</p>
        </div>
      ),
    },
    {
      key: 'costoPlato',
      header: 'Costo plato',
      align: 'right',
      sortValue: (p) => p.costoPlato,
      render: (p) => <span className="font-mono-num">{formatCurrency(p.costoPlato)}</span>,
    },
    {
      key: 'indirecto',
      header: 'Indirecto',
      align: 'right',
      sortValue: (p) => p.costoIndirecto,
      render: (p) => (
        <span className="font-mono-num text-slate-600">{formatCurrency(p.costoIndirecto)}</span>
      ),
    },
    {
      key: 'costoRacion',
      header: 'Costo ración',
      align: 'right',
      sortValue: (p) => p.costoPorRacion,
      render: (p) => (
        <span className="font-mono-num font-medium text-slate-900">
          {formatCurrency(p.costoPorRacion)}
        </span>
      ),
    },
    {
      key: 'tarifa',
      header: 'Tarifa prom.',
      align: 'right',
      sortValue: (p) => p.tarifaReferencia,
      render: (p) => (
        <span className="font-mono-num">{formatCurrency(p.tarifaReferencia)}</span>
      ),
    },
    {
      key: 'margen',
      header: 'Margen / Ración',
      align: 'right',
      sortValue: (p) => p.margenPct,
      render: (p) => (
        <div className="text-right font-mono-num">
          <p className={p.margen >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-700'}>
            {formatCurrency(p.margen)}
          </p>
          <p className="text-[11px] text-slate-500">{formatPercent(p.margenPct)}</p>
        </div>
      ),
    },
    {
      key: 'clasificacion',
      header: 'Clasificación',
      sortValue: (p) => p.clasificacion,
      render: (p) => (
        <StatusLabel label={p.clasificacion} tone={clasificacionTone(p.clasificacion)} />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Margen promedio platos"
          value={formatPercent(summary.avgMargenPct)}
          detail="Sobre tarifa promedio contractual"
          tone={summary.avgMargenPct >= 0.25 ? 'positive' : 'warning'}
        />
        <KpiCard
          label="Platos Estrella"
          value={formatNumber(summary.estrellas)}
          detail="Alta rentabilidad (≥28%) y alto volumen"
          tone="positive"
        />
        <KpiCard
          label="Platos Margen Bajo"
          value={formatNumber(summary.margenBajo)}
          detail="Margen < 22% · Requieren ajuste receta"
          tone={summary.margenBajo > 0 ? 'warning' : 'positive'}
        />
        <KpiCard
          label="Desviaciones > 5%"
          value={formatNumber(summary.alertasDesvCount)}
          detail={`Sobrecosto estimado: ${formatCurrency(summary.impactoDesvTotal)}`}
          tone={summary.alertasDesvCount > 0 ? 'danger' : 'positive'}
        />
      </div>

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setActiveTab('platos')}
          className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'platos'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Rentabilidad por plato ({analisisPlatos.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('contratos')}
          className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'contratos'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Margen por contrato y sede ({analisisContratos.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('desviaciones')}
          className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'desviaciones'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Desviación consumo teórico vs real ({summary.alertasDesvCount} alertas)
        </button>
      </div>

      {activeTab === 'platos' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-1">
              Descomposición de tarifa: Costo directo + Indirecto + Margen (CLP)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Costo por ración = costo de plato (con merma) + costo indirecto prorrateado
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartPlatos} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="codigo" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0))}
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="costoPlato" name="Costo plato" stackId="a" fill="#475569" />
                  <Bar dataKey="costoIndirecto" name="Costo indirecto" stackId="a" fill="#94a3b8" />
                  <Bar
                    dataKey="margen"
                    name="Margen"
                    stackId="a"
                    fill="#0f766e"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar plato o servicio..."
                className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={clasificacionFilter}
              onChange={(e) => setClasificacionFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Todas">Todas las clasificaciones</option>
              <option value="Estrella">Estrella</option>
              <option value="Rentable">Rentable</option>
              <option value="Margen Bajo">Margen Bajo</option>
            </select>
          </div>

          <DataTable
            data={filteredPlatos}
            columns={platoColumns}
            keyExtractor={(p) => p.plato.id}
            defaultSortKey="margen"
            defaultSortDir="desc"
          />
        </>
      )}

      {activeTab === 'contratos' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Contrato / Sede</th>
                  <th className="px-3 py-2.5 font-medium text-right">Raciones 30d</th>
                  <th className="px-3 py-2.5 font-medium text-right">Ingresos</th>
                  <th className="px-3 py-2.5 font-medium text-right">Costo directo</th>
                  <th className="px-3 py-2.5 font-medium text-right">Costo indirecto</th>
                  <th className="px-3 py-2.5 font-medium text-right">Margen</th>
                  <th className="px-4 py-2.5 font-medium text-right">Margen %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analisisContratos.map((c) => (
                  <tr key={c.contrato.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900 font-mono-num">
                        {c.contrato.codigo}
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.sedeNombre} · {c.segmento}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatNumber(c.racionesServidasMes)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatCurrency(c.ingresosMes)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-slate-600">
                      {formatCurrency(c.costoDirectoMes)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-slate-600">
                      {formatCurrency(c.costoIndirectoMes)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(c.margenMes)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <StatusLabel
                        label={formatPercent(c.margenPct)}
                        tone={c.margenPct >= 0.25 ? 'success' : c.margenPct >= 0.16 ? 'warning' : 'danger'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'desviaciones' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-sm font-semibold text-slate-900">
              Control de consumo teórico vs real (umbral de alerta &gt; 5%)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Insumo</th>
                  <th className="px-3 py-2.5 font-medium text-right">Consumo teórico</th>
                  <th className="px-3 py-2.5 font-medium text-right">Consumo real</th>
                  <th className="px-3 py-2.5 font-medium text-right">Diferencia</th>
                  <th className="px-3 py-2.5 font-medium text-right">Impacto $</th>
                  <th className="px-4 py-2.5 font-medium text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {desviacionesInsumos.map((d) => (
                  <tr key={d.insumo.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">{d.insumo.nombre}</p>
                      <p className="text-xs text-slate-500">{d.insumo.categoria}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatNumber(d.insumo.consumoTeoricoMes, 1)} {d.insumo.unidad}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatNumber(d.insumo.consumoRealMes, 1)} {d.insumo.unidad}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      +{formatNumber(d.diferenciaQty, 1)} {d.insumo.unidad}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-rose-700">
                      {formatCurrency(d.impactoCosto)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <StatusLabel
                        label={
                          d.alertaSupera5Pct
                            ? `Alerta +${formatPercent(d.desviacion)}`
                            : `Normal +${formatPercent(d.desviacion)}`
                        }
                        tone={d.alertaSupera5Pct ? 'danger' : 'success'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
