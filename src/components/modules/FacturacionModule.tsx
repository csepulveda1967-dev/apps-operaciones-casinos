import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { AppDatabase, EstadoFactura, Liquidacion, Penalidad } from '../../types/domain';
import {
  calcularFacturacionPeriodo,
  getAntiguedadFacturaDias,
  getLocalMonthISO,
  getLocalTodayISO,
  shiftDaysISO,
} from '../../services/calculations';
import {
  formatCurrency,
  formatDateCL,
  formatMonthYearCL,
  formatNumber,
} from '../../config/currency';
import { dataService } from '../../services/dataService';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { KpiCard } from '../ui/KpiCard';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface FacturacionModuleProps {
  db: AppDatabase;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
}

const ESTADOS_FACTURA: EstadoFactura[] = ['Emitida', 'Enviada', 'Pagada', 'Vencida'];

export const FacturacionModule: React.FC<FacturacionModuleProps> = ({ db, onUpdateDb }) => {
  const today = getLocalTodayISO();
  const [activeTab, setActiveTab] = useState<'facturas' | 'penalidades'>('facturas');
  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<string>('Todos');

  // Modal Liquidación / Factura
  const [liqModalOpen, setLiqModalOpen] = useState(false);
  const [editingLiqId, setEditingLiqId] = useState<string | null>(null);
  const [liqError, setLiqError] = useState('');
  const [liqForm, setLiqForm] = useState({
    numeroFactura: '',
    contratoId: db.contratos[0]?.id || '',
    periodo: getLocalMonthISO(today),
    fechaEmision: today,
    fechaVencimiento: shiftDaysISO(today, 30),
    estado: 'Emitida' as EstadoFactura,
  });

  // Modal Penalidad
  const [penModalOpen, setPenModalOpen] = useState(false);
  const [penError, setPenError] = useState('');
  const [penForm, setPenForm] = useState({
    contratoId: db.contratos[0]?.id || '',
    fecha: today,
    concepto: '',
    monto: 150000,
  });

  const [deleteLiq, setDeleteLiq] = useState<Liquidacion | null>(null);

  const previewCalc = useMemo(
    () => calcularFacturacionPeriodo(liqForm.contratoId, liqForm.periodo, db),
    [liqForm.contratoId, liqForm.periodo, db]
  );

  const filteredLiquidaciones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.liquidaciones.filter((l) => {
      const contrato = db.contratos.find((c) => c.id === l.contratoId);
      const cliente = db.clientes.find((cl) => cl.id === contrato?.clienteId);
      const matchQ =
        !q ||
        l.numeroFactura.toLowerCase().includes(q) ||
        (contrato?.codigo || '').toLowerCase().includes(q) ||
        (cliente?.razonSocial || '').toLowerCase().includes(q);
      const matchEstado = estadoFilter === 'Todos' || l.estado === estadoFilter;
      return matchQ && matchEstado;
    });
  }, [db, search, estadoFilter]);

  const aging = useMemo(() => {
    const pendiente = db.liquidaciones.filter((l) => l.estado !== 'Pagada');
    let alDia = 0;
    let d1_30 = 0;
    let d31_60 = 0;
    let d60Plus = 0;
    let totalCobrado = 0;
    let totalFacturado = 0;

    for (const l of db.liquidaciones) {
      totalFacturado += l.montoTotal;
      if (l.estado === 'Pagada') {
        totalCobrado += l.montoTotal;
      } else {
        const diasVenc = getAntiguedadFacturaDias(l, today);
        if (diasVenc === 0) alDia += l.montoTotal;
        else if (diasVenc <= 30) d1_30 += l.montoTotal;
        else if (diasVenc <= 60) d31_60 += l.montoTotal;
        else d60Plus += l.montoTotal;
      }
    }

    const totalPorCobrar = alDia + d1_30 + d31_60 + d60Plus;
    const totalVencido = d1_30 + d31_60 + d60Plus;
    return {
      totalFacturado,
      totalCobrado,
      totalPorCobrar,
      totalVencido,
      alDia,
      d1_30,
      d31_60,
      d60Plus,
      countPendientes: pendiente.length,
    };
  }, [db.liquidaciones, today]);

  const openNewLiquidacion = () => {
    setEditingLiqId(null);
    setLiqForm({
      numeroFactura: `FAC-${1041 + db.liquidaciones.length}`,
      contratoId: db.contratos[0]?.id || '',
      periodo: getLocalMonthISO(today),
      fechaEmision: today,
      fechaVencimiento: shiftDaysISO(today, 30),
      estado: 'Emitida',
    });
    setLiqError('');
    setLiqModalOpen(true);
  };

  const openEditLiquidacion = (l: Liquidacion) => {
    setEditingLiqId(l.id);
    setLiqForm({
      numeroFactura: l.numeroFactura,
      contratoId: l.contratoId,
      periodo: l.periodo,
      fechaEmision: l.fechaEmision,
      fechaVencimiento: l.fechaVencimiento,
      estado: l.estado,
    });
    setLiqError('');
    setLiqModalOpen(true);
  };

  const handleSaveLiquidacion = (e: React.FormEvent) => {
    e.preventDefault();
    const num = liqForm.numeroFactura.trim().toUpperCase();
    if (!num || !liqForm.contratoId || !liqForm.periodo) {
      setLiqError('Número de factura, contrato y período son obligatorios.');
      return;
    }
    const dupNum = db.liquidaciones.some(
      (l) => l.numeroFactura.toUpperCase() === num && l.id !== editingLiqId
    );
    if (dupNum) {
      setLiqError(`Ya existe una factura con número ${num}.`);
      return;
    }
    const dupPeriodo = db.liquidaciones.some(
      (l) =>
        l.contratoId === liqForm.contratoId &&
        l.periodo === liqForm.periodo &&
        l.id !== editingLiqId
    );
    if (dupPeriodo) {
      setLiqError('Ya existe una liquidación para ese contrato y período.');
      return;
    }

    const id = editingLiqId || dataService.generateId('liq');
    const nuevaLiq: Liquidacion = {
      id,
      numeroFactura: num,
      contratoId: liqForm.contratoId,
      periodo: liqForm.periodo,
      fechaEmision: liqForm.fechaEmision,
      fechaVencimiento: liqForm.fechaVencimiento,
      fechaPago: liqForm.estado === 'Pagada' ? today : undefined,
      totalRacionesServidas: previewCalc.totalRacionesServidas,
      totalExtrasFacturables: previewCalc.totalExtrasFacturables,
      subtotalServicios: previewCalc.subtotalServicios,
      subtotalExtras: previewCalc.subtotalExtras,
      totalPenalidades: previewCalc.totalPenalidades,
      montoTotal: previewCalc.montoTotal,
      estado: liqForm.estado,
    };

    onUpdateDb((prev) => ({
      ...prev,
      liquidaciones: editingLiqId
        ? prev.liquidaciones.map((l) => (l.id === editingLiqId ? nuevaLiq : l))
        : [nuevaLiq, ...prev.liquidaciones],
    }));
    setLiqModalOpen(false);
  };

  const handleMarkPaid = (liq: Liquidacion) => {
    onUpdateDb((prev) => ({
      ...prev,
      liquidaciones: prev.liquidaciones.map((l) =>
        l.id === liq.id ? { ...l, estado: 'Pagada', fechaPago: today } : l
      ),
    }));
  };

  const handleSavePenalidad = (e: React.FormEvent) => {
    e.preventDefault();
    if (!penForm.contratoId || !penForm.concepto.trim() || penForm.monto <= 0) {
      setPenError('Contrato, concepto y monto mayor a 0 son obligatorios.');
      return;
    }
    const pen: Penalidad = {
      id: dataService.generateId('pen'),
      contratoId: penForm.contratoId,
      fecha: penForm.fecha,
      periodo: penForm.fecha.slice(0, 7),
      concepto: penForm.concepto.trim(),
      monto: Number(penForm.monto),
    };
    onUpdateDb((prev) => ({
      ...prev,
      penalidades: [pen, ...prev.penalidades],
    }));
    setPenModalOpen(false);
  };

  const columns: ColumnDef<Liquidacion>[] = [
    {
      key: 'factura',
      header: 'Factura / Período',
      sortValue: (l) => l.numeroFactura,
      render: (l) => {
        const contrato = db.contratos.find((c) => c.id === l.contratoId);
        const cliente = db.clientes.find((cl) => cl.id === contrato?.clienteId);
        return (
          <div>
            <p className="font-semibold text-slate-900 font-mono-num">{l.numeroFactura}</p>
            <p className="text-xs text-slate-600">{cliente?.razonSocial || '—'}</p>
            <p className="text-xs text-slate-400">
              {contrato?.codigo} · {formatMonthYearCL(l.periodo)}
            </p>
          </div>
        );
      },
    },
    {
      key: 'raciones',
      header: 'Servidas / Extras',
      align: 'right',
      sortValue: (l) => l.totalRacionesServidas,
      render: (l) => (
        <div className="font-mono-num text-xs">
          <p className="text-slate-900 font-medium">{formatNumber(l.totalRacionesServidas)} rac.</p>
          <p className="text-slate-500">+{formatNumber(l.totalExtrasFacturables)} extras</p>
        </div>
      ),
    },
    {
      key: 'penalidades',
      header: 'Penalidades',
      align: 'right',
      sortValue: (l) => l.totalPenalidades,
      render: (l) => (
        <span className="font-mono-num text-rose-700">
          {l.totalPenalidades > 0 ? `-${formatCurrency(l.totalPenalidades)}` : '—'}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Monto líquido',
      align: 'right',
      sortValue: (l) => l.montoTotal,
      render: (l) => (
        <span className="font-mono-num font-semibold text-slate-900">
          {formatCurrency(l.montoTotal)}
        </span>
      ),
    },
    {
      key: 'vencimiento',
      header: 'Vencimiento / Mora',
      sortValue: (l) => l.fechaVencimiento,
      render: (l) => {
        const mora = getAntiguedadFacturaDias(l, today);
        return (
          <div className="text-xs font-mono-num">
            <p>{formatDateCL(l.fechaVencimiento)}</p>
            <p className={mora > 0 ? 'text-rose-700 font-medium' : 'text-slate-400'}>
              {l.estado === 'Pagada'
                ? `Pagada ${formatDateCL(l.fechaPago || '')}`
                : mora > 0
                  ? `${mora} días vencida`
                  : 'Al día'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'estado',
      header: 'Estado',
      sortValue: (l) => l.estado,
      render: (l) => (
        <StatusLabel
          label={l.estado}
          tone={
            l.estado === 'Pagada'
              ? 'success'
              : l.estado === 'Vencida'
                ? 'danger'
                : l.estado === 'Enviada'
                  ? 'accent'
                  : 'warning'
          }
        />
      ),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (l) => (
        <div className="inline-flex items-center gap-1">
          {l.estado !== 'Pagada' && (
            <button
              type="button"
              onClick={() => handleMarkPaid(l)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50"
              title="Registrar pago"
              aria-label={`Marcar pagada ${l.numeroFactura}`}
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => openEditLiquidacion(l)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label={`Editar ${l.numeroFactura}`}
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteLiq(l)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
            aria-label={`Eliminar ${l.numeroFactura}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Total facturado"
          value={formatCurrency(aging.totalFacturado)}
          detail={`${db.liquidaciones.length} liquidaciones emitidas`}
        />
        <KpiCard
          label="Total recaudado"
          value={formatCurrency(aging.totalCobrado)}
          detail="Facturas pagadas"
          tone="positive"
        />
        <KpiCard
          label="Cuentas por cobrar"
          value={formatCurrency(aging.totalPorCobrar)}
          detail={`${aging.countPendientes} facturas pendientes`}
          tone={aging.totalPorCobrar > 0 ? 'warning' : 'positive'}
        />
        <KpiCard
          label="Saldo vencido"
          value={formatCurrency(aging.totalVencido)}
          detail="Cartera con mora activa"
          tone={aging.totalVencido > 0 ? 'danger' : 'positive'}
        />
      </div>

      {/* Antigüedad de cuentas por cobrar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Antigüedad de cuentas por cobrar
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Por vencer (Al día)</p>
            <p className="text-base font-semibold font-mono-num text-slate-900 mt-1">
              {formatCurrency(aging.alDia)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50/50 border border-amber-200">
            <p className="text-amber-800">Vencida 1–30 días</p>
            <p className="text-base font-semibold font-mono-num text-amber-900 mt-1">
              {formatCurrency(aging.d1_30)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-rose-50/50 border border-rose-200">
            <p className="text-rose-800">Vencida 31–60 días</p>
            <p className="text-base font-semibold font-mono-num text-rose-900 mt-1">
              {formatCurrency(aging.d31_60)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-300">
            <p className="text-rose-900">Vencida +60 días</p>
            <p className="text-base font-semibold font-mono-num text-rose-900 mt-1">
              {formatCurrency(aging.d60Plus)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('facturas')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'facturas'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Liquidaciones y facturas ({db.liquidaciones.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('penalidades')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'penalidades'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Penalidades ({db.penalidades.length})
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPenError('');
              setPenForm({
                contratoId: db.contratos[0]?.id || '',
                fecha: today,
                concepto: '',
                monto: 150000,
              });
              setPenModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar penalidad</span>
          </button>
          <button
            type="button"
            onClick={openNewLiquidacion}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Generar liquidación</span>
          </button>
        </div>
      </div>

      {activeTab === 'facturas' ? (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por N° factura, contrato o cliente..."
                className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Todos">Todos los estados</option>
              {ESTADOS_FACTURA.map((est) => (
                <option key={est} value={est}>
                  {est}
                </option>
              ))}
            </select>
          </div>

          <DataTable
            data={filteredLiquidaciones}
            columns={columns}
            keyExtractor={(l) => l.id}
            defaultSortKey="factura"
            defaultSortDir="desc"
          />
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Fecha / Período</th>
                  <th className="px-3 py-2.5 font-medium">Contrato</th>
                  <th className="px-3 py-2.5 font-medium">Concepto</th>
                  <th className="px-4 py-2.5 font-medium text-right">Monto descontado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.penalidades.map((p) => {
                  const contrato = db.contratos.find((c) => c.id === p.contratoId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono-num">
                        <p>{formatDateCL(p.fecha)}</p>
                        <p className="text-xs text-slate-400">{p.periodo}</p>
                      </td>
                      <td className="px-3 py-2.5 font-mono-num font-medium">
                        {contrato?.codigo || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{p.concepto}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-rose-700">
                        -{formatCurrency(p.monto)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Liquidación */}
      <Modal
        open={liqModalOpen}
        onClose={() => setLiqModalOpen(false)}
        title={editingLiqId ? 'Editar liquidación mensual' : 'Generar liquidación mensual'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveLiquidacion} className="space-y-4">
          {liqError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {liqError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">N° Factura *</label>
              <input
                type="text"
                required
                value={liqForm.numeroFactura}
                onChange={(e) => setLiqForm({ ...liqForm, numeroFactura: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contrato *</label>
              <select
                value={liqForm.contratoId}
                onChange={(e) => setLiqForm({ ...liqForm, contratoId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {db.contratos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Período *</label>
              <input
                type="month"
                required
                value={liqForm.periodo}
                onChange={(e) => setLiqForm({ ...liqForm, periodo: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha emisión</label>
              <input
                type="date"
                value={liqForm.fechaEmision}
                onChange={(e) => setLiqForm({ ...liqForm, fechaEmision: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vencimiento</label>
              <input
                type="date"
                value={liqForm.fechaVencimiento}
                onChange={(e) => setLiqForm({ ...liqForm, fechaVencimiento: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
              <select
                value={liqForm.estado}
                onChange={(e) =>
                  setLiqForm({ ...liqForm, estado: e.target.value as EstadoFactura })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {ESTADOS_FACTURA.map((est) => (
                  <option key={est} value={est}>
                    {est}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Cálculo automático transparente */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs">
            <p className="font-semibold text-slate-900">
              Cálculo automático del período ({formatMonthYearCL(liqForm.periodo)})
            </p>
            <div className="space-y-1 text-slate-600">
              {previewCalc.desglosePorServicio.length === 0 ? (
                <p>No hay raciones servidas registradas en este período.</p>
              ) : (
                previewCalc.desglosePorServicio.map((d) => (
                  <div key={d.tipoServicio} className="flex justify-between font-mono-num">
                    <span>
                      {d.tipoServicio}: {formatNumber(d.servidas)} serv. + {d.extras} ext. ×{' '}
                      {formatCurrency(d.tarifa)}
                    </span>
                    <span>{formatCurrency(d.subtotal)}</span>
                  </div>
                ))
              )}
              <div className="flex justify-between font-mono-num text-rose-700 pt-1 border-t border-slate-200">
                <span>Penalidades del período</span>
                <span>-{formatCurrency(previewCalc.totalPenalidades)}</span>
              </div>
              <div className="flex justify-between font-mono-num text-sm font-semibold text-teal-800 pt-1 border-t border-slate-200">
                <span>Total liquidación</span>
                <span>{formatCurrency(previewCalc.montoTotal)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLiqModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar factura
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Penalidad */}
      <Modal
        open={penModalOpen}
        onClose={() => setPenModalOpen(false)}
        title="Registrar penalidad contractual"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSavePenalidad} className="space-y-3.5">
          {penError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {penError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contrato *</label>
            <select
              value={penForm.contratoId}
              onChange={(e) => setPenForm({ ...penForm, contratoId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {db.contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
              <input
                type="date"
                required
                value={penForm.fecha}
                onChange={(e) => setPenForm({ ...penForm, fecha: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Monto *</label>
              <input
                type="number"
                min={1}
                required
                value={penForm.monto}
                onChange={(e) => setPenForm({ ...penForm, monto: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Concepto *</label>
            <input
              type="text"
              required
              value={penForm.concepto}
              onChange={(e) => setPenForm({ ...penForm, concepto: e.target.value })}
              placeholder="Ej. Incumplimiento horario de entrega"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPenModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar penalidad
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteLiq)}
        title="Eliminar factura"
        message={`¿Confirmas eliminar la factura ${deleteLiq?.numeroFactura || ''}?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() => {
          if (!deleteLiq) return;
          onUpdateDb((prev) => ({
            ...prev,
            liquidaciones: prev.liquidaciones.filter((l) => l.id !== deleteLiq.id),
          }));
          setDeleteLiq(null);
        }}
        onCancel={() => setDeleteLiq(null)}
      />
    </div>
  );
};
