import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileJson } from 'lucide-react';
import { AppDatabase } from '../../types/domain';
import {
  RentabilidadContrato,
  analizarRentabilidadContratos,
  getLocalMonthISO,
  getLocalTodayISO,
  shiftDaysISO,
} from '../../services/calculations';
import { formatCurrency, formatDateCL, formatNumber, formatPercent } from '../../config/currency';
import { dataService } from '../../services/dataService';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { KpiCard } from '../ui/KpiCard';
import { StatusLabel } from '../ui/StatusLabel';

interface ReportesModuleProps {
  db: AppDatabase;
}

export const ReportesModule: React.FC<ReportesModuleProps> = ({ db }) => {
  const today = getLocalTodayISO();
  const currentMonth = getLocalMonthISO(today);
  const [segmentFilter, setSegmentFilter] = useState('Todos');

  const rankingContratos = useMemo(() => {
    const all = analizarRentabilidadContratos(db, currentMonth, today);
    return all
      .filter((c) => segmentFilter === 'Todos' || c.segmento === segmentFilter)
      .sort((a, b) => b.margenMes - a.margenMes);
  }, [db, currentMonth, today, segmentFilter]);

  const resumenKPI = useMemo(() => {
    const prodHoy = db.producciones
      .filter((p) => p.fecha === today)
      .reduce((acc, p) => acc + p.racionesPlanificadas, 0);
    const servHoy = db.racionesServidas
      .filter((r) => r.fecha === today)
      .reduce((acc, r) => acc + r.racionesServidas, 0);
    const ingresos30 = rankingContratos.reduce((acc, c) => acc + c.ingresosMes, 0);
    const margen30 = rankingContratos.reduce((acc, c) => acc + c.margenMes, 0);
    const totalRac30 = rankingContratos.reduce((acc, c) => acc + c.racionesServidasMes, 0);
    return {
      prodHoy,
      servHoy,
      ingresos30,
      margen30,
      margenPct: ingresos30 > 0 ? margen30 / ingresos30 : 0,
      totalRac30,
    };
  }, [db, today, rankingContratos]);

  const tendenciaDiaria = useMemo(() => {
    const start = shiftDaysISO(today, -13);
    const days: Array<{ fecha: string; servidas: number; extras: number; noShow: number }> = [];
    for (let i = 0; i < 14; i++) {
      const f = shiftDaysISO(start, i);
      const racs = db.racionesServidas.filter((r) => r.fecha === f);
      days.push({
        fecha: f.slice(8, 10) + '/' + f.slice(5, 7),
        servidas: racs.reduce((acc, r) => acc + r.racionesServidas, 0),
        extras: racs.reduce((acc, r) => acc + r.racionesExtra, 0),
        noShow: racs.reduce((acc, r) => acc + r.ausenciasNoShow, 0),
      });
    }
    return days;
  }, [db.racionesServidas, today]);

  const rentabilidadSegmento = useMemo(() => {
    const map = new Map<string, { segmento: string; ingresos: number; margen: number }>();
    for (const c of rankingContratos) {
      const prev = map.get(c.segmento) || { segmento: c.segmento, ingresos: 0, margen: 0 };
      prev.ingresos += c.ingresosMes;
      prev.margen += c.margenMes;
      map.set(c.segmento, prev);
    }
    return Array.from(map.values()).map((s) => ({
      segmento: s.segmento,
      ingresosMM: Math.round((s.ingresos / 1000000) * 10) / 10,
      margenMM: Math.round((s.margen / 1000000) * 10) / 10,
    }));
  }, [rankingContratos]);

  const handleExportCSV = () => {
    const headers = [
      'Código Contrato',
      'Cliente',
      'Sede',
      'Segmento',
      'Estado',
      'Raciones 30d',
      'Ingresos CLP',
      'Costo Directo CLP',
      'Costo Indirecto CLP',
      'Margen CLP',
      'Margen %',
    ];
    const rows = rankingContratos.map((r) => [
      r.contrato.codigo,
      r.clienteNombre,
      r.sedeNombre,
      r.segmento,
      r.estadoReal,
      r.racionesServidasMes,
      r.ingresosMes,
      r.costoDirectoMes,
      r.costoIndirectoMes,
      r.margenMes,
      (r.margenPct * 100).toFixed(1) + '%',
    ]);
    dataService.exportToCSV(`reporte_rentabilidad_${today}.csv`, headers, rows);
  };

  const handleExportJSON = () => {
    const exportPayload = {
      generadoEn: today,
      resumenKPI,
      rankingContratos: rankingContratos.map((r) => ({
        codigo: r.contrato.codigo,
        cliente: r.clienteNombre,
        sede: r.sedeNombre,
        segmento: r.segmento,
        racionesServidasMes: r.racionesServidasMes,
        ingresosMes: r.ingresosMes,
        costoDirectoMes: r.costoDirectoMes,
        costoIndirectoMes: r.costoIndirectoMes,
        margenMes: r.margenMes,
        margenPct: Number((r.margenPct * 100).toFixed(2)),
      })),
    };
    dataService.exportToJSON(`reporte_ejecutivo_${today}.json`, exportPayload);
  };

  const columns: ColumnDef<RentabilidadContrato>[] = [
    {
      key: 'contrato',
      header: 'Ranking / Contrato',
      sortValue: (r) => r.contrato.codigo,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 font-mono-num">{r.contrato.codigo}</p>
          <p className="text-xs text-slate-600">{r.clienteNombre}</p>
          <p className="text-xs text-slate-400">
            {r.sedeNombre} · {r.segmento}
          </p>
        </div>
      ),
    },
    {
      key: 'raciones',
      header: 'Raciones 30d',
      align: 'right',
      sortValue: (r) => r.racionesServidasMes,
      render: (r) => <span className="font-mono-num">{formatNumber(r.racionesServidasMes)}</span>,
    },
    {
      key: 'ingresos',
      header: 'Ingresos',
      align: 'right',
      sortValue: (r) => r.ingresosMes,
      render: (r) => <span className="font-mono-num">{formatCurrency(r.ingresosMes)}</span>,
    },
    {
      key: 'margen',
      header: 'Margen neto',
      align: 'right',
      sortValue: (r) => r.margenMes,
      render: (r) => (
        <span className="font-mono-num font-semibold text-slate-900">
          {formatCurrency(r.margenMes)}
        </span>
      ),
    },
    {
      key: 'margenPct',
      header: 'Rentabilidad',
      align: 'right',
      sortValue: (r) => r.margenPct,
      render: (r) => (
        <StatusLabel
          label={formatPercent(r.margenPct)}
          tone={r.margenPct >= 0.25 ? 'success' : r.margenPct >= 0.16 ? 'warning' : 'danger'}
        />
      ),
    },
  ];

  const segmentosUnicos = Array.from(new Set(db.clientes.map((c) => c.segmento)));

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value)}
            className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="Todos">Todos los segmentos</option>
            {segmentosUnicos.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500">
            Corte al {formatDateCL(today)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
          >
            <FileJson className="w-4 h-4" />
            <span>Exportar JSON</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Servidas hoy"
          value={formatNumber(resumenKPI.servHoy)}
          detail={`Planificadas hoy: ${formatNumber(resumenKPI.prodHoy)}`}
        />
        <KpiCard
          label="Raciones período (30d)"
          value={formatNumber(resumenKPI.totalRac30)}
          detail="Acumulado de contratos filtrados"
        />
        <KpiCard
          label="Ingresos período (30d)"
          value={formatCurrency(resumenKPI.ingresos30)}
          detail="Facturación devengada estimada"
        />
        <KpiCard
          label="Margen consolidado"
          value={formatCurrency(resumenKPI.margen30)}
          detail={`Rentabilidad ${formatPercent(resumenKPI.margenPct)}`}
          tone={resumenKPI.margenPct >= 0.2 ? 'positive' : 'warning'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">
            Tendencia operativa diaria (últimos 14 días)
          </h2>
          <p className="text-xs text-slate-500 mb-4">Raciones servidas, extras y ausencias no-show</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={tendenciaDiaria} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="fecha" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatNumber(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="servidas"
                  name="Servidas"
                  stroke="#0f766e"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="noShow"
                  name="No-Show"
                  stroke="#d97706"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="extras"
                  name="Extras"
                  stroke="#334155"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">
            Ingresos y margen por segmento (MM CLP)
          </h2>
          <p className="text-xs text-slate-500 mb-4">Comparativo de desempeño por rubro de cliente</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rentabilidadSegmento}
                margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="segmento" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val) => `$${Number(val ?? 0)} MM`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ingresosMM" name="Ingresos (MM)" fill="#334155" radius={[4, 4, 0, 0]} />
                <Bar dataKey="margenMM" name="Margen (MM)" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Ranking de contratos por rentabilidad (últimos 30 días)
        </h2>
        <DataTable
          data={rankingContratos}
          columns={columns}
          keyExtractor={(r) => r.contrato.id}
          defaultSortKey="margen"
          defaultSortDir="desc"
        />
      </div>
    </div>
  );
};
