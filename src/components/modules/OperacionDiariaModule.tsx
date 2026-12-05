import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search } from 'lucide-react';
import {
  AppDatabase,
  Merma,
  ProduccionDiaria,
  RacionServida,
  TipoDeServicio,
} from '../../types/domain';
import { getLocalTodayISO } from '../../services/calculations';
import { getCasinoDb, updateCasinoSlice } from '../../services/casinoDb';
import { formatCurrency, formatDateCL, formatNumber, formatPercent } from '../../config/currency';
import { dataService } from '../../services/dataService';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { KpiCard } from '../ui/KpiCard';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';

interface OperacionDiariaModuleProps {
  db: AppDatabase;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
}

interface OperacionRow {
  produccion: ProduccionDiaria;
  racion?: RacionServida;
  sedeNombre: string;
  contratoCodigo: string;
  platoNombre: string;
  cumplimiento: number;
}

const SERVICIOS: TipoDeServicio[] = ['Desayuno', 'Almuerzo', 'Cena', 'Colación', 'Snack'];

export const OperacionDiariaModule: React.FC<OperacionDiariaModuleProps> = ({
  db,
  onUpdateDb,
}) => {
  const today = getLocalTodayISO();
  const [selectedFecha, setSelectedFecha] = useState(today);
  const [selectedSedeId, setSelectedSedeId] = useState<string>('Todas');
  const [search, setSearch] = useState('');

  // Modal Operación (Producción + Raciones Servidas)
  const [opModalOpen, setOpModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [opError, setOpError] = useState('');
  const [opForm, setOpForm] = useState({
    fecha: today,
    contratoId: db.contratos[0]?.id || '',
    tipoServicio: 'Almuerzo' as TipoDeServicio,
    platoId: db.platos[0]?.id || '',
    racionesPlanificadas: 150,
    racionesProducidas: 150,
    racionesServidas: 145,
    ausenciasNoShow: 5,
    racionesExtra: 0,
    responsable: 'Chef Administrador',
    incidentes: '',
  });

  // Modal Merma
  const [mermaModalOpen, setMermaModalOpen] = useState(false);
  const [mermaError, setMermaError] = useState('');
  const [mermaForm, setMermaForm] = useState({
    fecha: today,
    sedeId: db.sedes[0]?.id || '',
    tipoServicio: 'Almuerzo' as TipoDeServicio,
    platoId: db.platos[0]?.id || '',
    insumoId: db.insumos[0]?.id || '',
    cantidadKgOUn: 2.5,
    causa: 'Sobreproducción' as Merma['causa'],
    observacion: '',
  });

  const rows = useMemo<OperacionRow[]>(() => {
    const q = search.trim().toLowerCase();
    return db.producciones
      .filter((p) => {
        const matchFecha = p.fecha === selectedFecha;
        const matchSede = selectedSedeId === 'Todas' || p.sedeId === selectedSedeId;
        return matchFecha && matchSede;
      })
      .map((produccion) => {
        const racion = db.racionesServidas.find((r) => r.produccionId === produccion.id);
        const sede = db.sedes.find((s) => s.id === produccion.sedeId);
        const contrato = db.contratos.find((c) => c.id === produccion.contratoId);
        const casinoDb = getCasinoDb(db, produccion.sedeId);
        const plato =
          casinoDb.platos.find((pl) => pl.id === produccion.platoId) ||
          db.platos.find((pl) => pl.id === produccion.platoId);
        const serv = racion?.racionesServidas ?? 0;
        return {
          produccion,
          racion,
          sedeNombre: sede?.nombre || '—',
          contratoCodigo: contrato?.codigo || '—',
          platoNombre: plato?.nombre || '—',
          cumplimiento:
            produccion.racionesPlanificadas > 0 ? serv / produccion.racionesPlanificadas : 0,
        };
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.sedeNombre.toLowerCase().includes(q) ||
          r.contratoCodigo.toLowerCase().includes(q) ||
          r.platoNombre.toLowerCase().includes(q) ||
          r.produccion.tipoServicio.toLowerCase().includes(q)
        );
      });
  }, [db, selectedFecha, selectedSedeId, search]);

  const opSelectedContrato = db.contratos.find((c) => c.id === opForm.contratoId);
  const opCasinoPlatos = useMemo(() => {
    if (!opSelectedContrato) return db.platos;
    const cPlatos = getCasinoDb(db, opSelectedContrato.sedeId).platos;
    return cPlatos.length > 0 ? cPlatos : db.platos;
  }, [db, opSelectedContrato]);

  const mermaCasinoInsumos = useMemo(() => {
    if (!mermaForm.sedeId) return db.insumos;
    const cInsumos = getCasinoDb(db, mermaForm.sedeId).insumos;
    return cInsumos.length > 0 ? cInsumos : db.insumos;
  }, [db, mermaForm.sedeId]);

  const mermasDelDia = useMemo(() => {
    return db.mermas.filter(
      (m) =>
        m.fecha === selectedFecha &&
        (selectedSedeId === 'Todas' || m.sedeId === selectedSedeId)
    );
  }, [db.mermas, selectedFecha, selectedSedeId]);

  const totals = useMemo(() => {
    const plan = rows.reduce((acc, r) => acc + r.produccion.racionesPlanificadas, 0);
    const prod = rows.reduce((acc, r) => acc + r.produccion.racionesProducidas, 0);
    const serv = rows.reduce((acc, r) => acc + (r.racion?.racionesServidas ?? 0), 0);
    const noShow = rows.reduce((acc, r) => acc + (r.racion?.ausenciasNoShow ?? 0), 0);
    const extras = rows.reduce((acc, r) => acc + (r.racion?.racionesExtra ?? 0), 0);
    const costoMerma = mermasDelDia.reduce((acc, m) => acc + m.costoEstimado, 0);
    return { plan, prod, serv, noShow, extras, costoMerma };
  }, [rows, mermasDelDia]);

  const openNewOperacion = () => {
    setEditingProdId(null);
    const defaultContratoObj =
      selectedSedeId !== 'Todas'
        ? db.contratos.find((c) => c.sedeId === selectedSedeId) || db.contratos[0]
        : db.contratos[0];
    const defaultPlatos = defaultContratoObj
      ? getCasinoDb(db, defaultContratoObj.sedeId).platos
      : db.platos;
    setOpForm({
      fecha: selectedFecha,
      contratoId: defaultContratoObj?.id || '',
      tipoServicio: 'Almuerzo',
      platoId: defaultPlatos[0]?.id || db.platos[0]?.id || '',
      racionesPlanificadas: 160,
      racionesProducidas: 160,
      racionesServidas: 155,
      ausenciasNoShow: 5,
      racionesExtra: 0,
      responsable: 'Jefe de Cocina',
      incidentes: '',
    });
    setOpError('');
    setOpModalOpen(true);
  };

  const openEditOperacion = (row: OperacionRow) => {
    setEditingProdId(row.produccion.id);
    setOpForm({
      fecha: row.produccion.fecha,
      contratoId: row.produccion.contratoId,
      tipoServicio: row.produccion.tipoServicio,
      platoId: row.produccion.platoId,
      racionesPlanificadas: row.produccion.racionesPlanificadas,
      racionesProducidas: row.produccion.racionesProducidas,
      racionesServidas: row.racion?.racionesServidas ?? 0,
      ausenciasNoShow: row.racion?.ausenciasNoShow ?? 0,
      racionesExtra: row.racion?.racionesExtra ?? 0,
      responsable: row.produccion.responsable,
      incidentes: row.racion?.incidentes || '',
    });
    setOpError('');
    setOpModalOpen(true);
  };

  const handleSaveOperacion = (e: React.FormEvent) => {
    e.preventDefault();
    const contrato = db.contratos.find((c) => c.id === opForm.contratoId);
    if (!contrato || !opForm.platoId || !opForm.fecha) {
      setOpError('Fecha, contrato y plato son obligatorios.');
      return;
    }
    if (opForm.racionesPlanificadas <= 0 || opForm.racionesProducidas < 0 || opForm.racionesServidas < 0) {
      setOpError('Las cantidades de raciones deben ser válidas.');
      return;
    }

    const dup = db.producciones.some(
      (p) =>
        p.fecha === opForm.fecha &&
        p.contratoId === opForm.contratoId &&
        p.tipoServicio === opForm.tipoServicio &&
        p.id !== editingProdId
    );
    if (dup) {
      setOpError(
        `Ya existe un registro de ${opForm.tipoServicio} para ese contrato en la fecha ${formatDateCL(opForm.fecha)}.`
      );
      return;
    }

    const prodId = editingProdId || dataService.generateId('prd');
    const nuevaProd: ProduccionDiaria = {
      id: prodId,
      fecha: opForm.fecha,
      contratoId: opForm.contratoId,
      sedeId: contrato.sedeId,
      tipoServicio: opForm.tipoServicio,
      platoId: opForm.platoId,
      racionesPlanificadas: Number(opForm.racionesPlanificadas),
      racionesProducidas: Number(opForm.racionesProducidas),
      costoIndirectoAsignado: 980,
      responsable: opForm.responsable.trim() || 'Chef Administrador',
    };

    const existingRac = db.racionesServidas.find((r) => r.produccionId === prodId);
    const nuevaRac: RacionServida = {
      id: existingRac?.id || dataService.generateId('rac'),
      produccionId: prodId,
      fecha: opForm.fecha,
      contratoId: opForm.contratoId,
      sedeId: contrato.sedeId,
      tipoServicio: opForm.tipoServicio,
      racionesServidas: Number(opForm.racionesServidas),
      ausenciasNoShow: Number(opForm.ausenciasNoShow),
      racionesExtra: Number(opForm.racionesExtra),
      incidentes: opForm.incidentes.trim() || undefined,
    };

    onUpdateDb((prev) => ({
      ...prev,
      producciones: editingProdId
        ? prev.producciones.map((p) => (p.id === editingProdId ? nuevaProd : p))
        : [nuevaProd, ...prev.producciones],
      racionesServidas: existingRac
        ? prev.racionesServidas.map((r) => (r.id === existingRac.id ? nuevaRac : r))
        : [nuevaRac, ...prev.racionesServidas],
    }));

    setSelectedFecha(opForm.fecha);
    setOpModalOpen(false);
  };

  const handleSaveMerma = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mermaForm.sedeId || mermaForm.cantidadKgOUn <= 0) {
      setMermaError('Sede y cantidad mayor a 0 son obligatorios.');
      return;
    }
    const casinoInsumos = getCasinoDb(db, mermaForm.sedeId).insumos;
    const insumo =
      casinoInsumos.find((i) => i.id === mermaForm.insumoId) ||
      db.insumos.find((i) => i.id === mermaForm.insumoId);
    const costoEstimado = insumo
      ? Math.round(insumo.precioUnitario * mermaForm.cantidadKgOUn)
      : Math.round(mermaForm.cantidadKgOUn * 3500);

    const mermaObj: Merma = {
      id: dataService.generateId('mer'),
      fecha: mermaForm.fecha,
      sedeId: mermaForm.sedeId,
      tipoServicio: mermaForm.tipoServicio,
      platoId: mermaForm.platoId || undefined,
      insumoId: mermaForm.insumoId || undefined,
      cantidadKgOUn: Number(mermaForm.cantidadKgOUn),
      unidadLabel: insumo?.unidad || 'kg',
      costoEstimado,
      causa: mermaForm.causa,
      observacion: mermaForm.observacion.trim() || 'Registro operativo diario',
    };

    onUpdateDb((prev) => {
      const nextWithMerma: AppDatabase = {
        ...prev,
        mermas: [mermaObj, ...prev.mermas],
      };
      if (!insumo) return nextWithMerma;
      return updateCasinoSlice(nextWithMerma, mermaForm.sedeId, (proj) => ({
        ...proj,
        movimientosStock: [
          {
            id: dataService.generateId('mov'),
            fecha: mermaForm.fecha,
            insumoId: insumo.id,
            sedeId: mermaForm.sedeId,
            tipo: 'Merma',
            cantidad: Number(mermaForm.cantidadKgOUn),
            motivo: `Merma: ${mermaForm.causa}`,
            referencia: mermaObj.id,
          },
          ...proj.movimientosStock,
        ],
      }));
    });

    setMermaModalOpen(false);
  };

  const columns: ColumnDef<OperacionRow>[] = [
    {
      key: 'sede',
      header: 'Sede / Contrato',
      sortValue: (r) => r.sedeNombre,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.sedeNombre}</p>
          <p className="text-xs text-slate-500 font-mono-num">{r.contratoCodigo}</p>
        </div>
      ),
    },
    {
      key: 'servicio',
      header: 'Servicio y plato',
      sortValue: (r) => r.produccion.tipoServicio,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.produccion.tipoServicio}</p>
          <p className="text-xs text-slate-500 max-w-xs truncate">{r.platoNombre}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Planif.',
      align: 'right',
      sortValue: (r) => r.produccion.racionesPlanificadas,
      render: (r) => (
        <span className="font-mono-num">{formatNumber(r.produccion.racionesPlanificadas)}</span>
      ),
    },
    {
      key: 'prod',
      header: 'Produc.',
      align: 'right',
      sortValue: (r) => r.produccion.racionesProducidas,
      render: (r) => (
        <span className="font-mono-num">{formatNumber(r.produccion.racionesProducidas)}</span>
      ),
    },
    {
      key: 'serv',
      header: 'Servidas',
      align: 'right',
      sortValue: (r) => r.racion?.racionesServidas ?? 0,
      render: (r) => (
        <span className="font-mono-num font-semibold text-slate-900">
          {formatNumber(r.racion?.racionesServidas ?? 0)}
        </span>
      ),
    },
    {
      key: 'noshow',
      header: 'No-Show / Extras',
      align: 'right',
      render: (r) => (
        <span className="font-mono-num text-xs text-slate-600">
          {r.racion?.ausenciasNoShow ?? 0} / +{r.racion?.racionesExtra ?? 0}
        </span>
      ),
    },
    {
      key: 'estado',
      header: 'Cumpl.',
      sortValue: (r) => r.cumplimiento,
      render: (r) => (
        <div className="space-y-1">
          <StatusLabel
            label={formatPercent(r.cumplimiento)}
            tone={r.cumplimiento >= 0.94 ? 'success' : r.cumplimiento >= 0.85 ? 'warning' : 'danger'}
          />
          {r.racion?.incidentes && (
            <p className="text-[11px] text-amber-800 max-w-[180px] truncate" title={r.racion.incidentes}>
              {r.racion.incidentes}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'acciones',
      header: 'Editar',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => openEditOperacion(r)}
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Editar servicio del día"
        >
          <Edit2 className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Filtros del día */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <input
            type="date"
            value={selectedFecha}
            onChange={(e) => setSelectedFecha(e.target.value)}
            className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
          />
          <select
            value={selectedSedeId}
            onChange={(e) => setSelectedSedeId(e.target.value)}
            className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="Todas">Todas las sedes</option>
            {db.sedes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar servicio o plato..."
              className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMermaError('');
              const targetSedeId = selectedSedeId !== 'Todas' ? selectedSedeId : db.sedes[0]?.id || '';
              const cInsumos = targetSedeId ? getCasinoDb(db, targetSedeId).insumos : db.insumos;
              setMermaForm((prev) => ({
                ...prev,
                fecha: selectedFecha,
                sedeId: targetSedeId,
                insumoId: cInsumos[0]?.id || prev.insumoId,
              }));
              setMermaModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar merma</span>
          </button>
          <button
            type="button"
            onClick={openNewOperacion}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Planificar / Registrar servicio</span>
          </button>
        </div>
      </div>

      {/* KPIs del día */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Planificadas"
          value={formatNumber(totals.plan)}
          detail={`Producidas: ${formatNumber(totals.prod)}`}
        />
        <KpiCard
          label="Raciones servidas"
          value={formatNumber(totals.serv)}
          detail={`Cumplimiento: ${totals.plan > 0 ? formatPercent(totals.serv / totals.plan) : '—'}`}
          tone="positive"
        />
        <KpiCard
          label="Ausencias / Extras"
          value={`${formatNumber(totals.noShow)} / +${formatNumber(totals.extras)}`}
          detail="No-show descontado y extras del día"
        />
        <KpiCard
          label="Mermas del día"
          value={formatCurrency(totals.costoMerma)}
          detail={`${mermasDelDia.length} registros de merma`}
          tone={totals.costoMerma > 40000 ? 'warning' : 'default'}
        />
      </div>

      {/* Tabla Planificado vs Servido */}
      <DataTable
        data={rows}
        columns={columns}
        keyExtractor={(r) => r.produccion.id}
        emptyTitle="Sin servicios registrados para esta fecha"
        emptyDescription="Selecciona otra fecha o registra la planificación del día."
        emptyAction={
          <button
            type="button"
            onClick={openNewOperacion}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
          >
            Registrar primer servicio
          </button>
        }
      />

      {/* Registro de mermas */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Mermas e incidentes registrados ({formatDateCL(selectedFecha)})
        </h2>
        {mermasDelDia.length === 0 ? (
          <p className="text-xs text-slate-500">No hay mermas registradas para los filtros actuales.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {mermasDelDia.map((m) => {
              const sede = db.sedes.find((s) => s.id === m.sedeId);
              const casinoInsumos = getCasinoDb(db, m.sedeId).insumos;
              const ins =
                casinoInsumos.find((i) => i.id === m.insumoId) ||
                db.insumos.find((i) => i.id === m.insumoId);
              return (
                <div key={m.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {sede?.nombre} · {m.tipoServicio} · {ins?.nombre || 'Preparación'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Causa: {m.causa} — {m.observacion}
                    </p>
                  </div>
                  <div className="text-left sm:text-right font-mono-num shrink-0">
                    <p className="text-sm font-semibold text-rose-700">
                      {formatCurrency(m.costoEstimado)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {m.cantidadKgOUn} {m.unidadLabel}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Operación */}
      <Modal
        open={opModalOpen}
        onClose={() => setOpModalOpen(false)}
        title={editingProdId ? 'Actualizar producción y servicio' : 'Registrar operación diaria'}
      >
        <form onSubmit={handleSaveOperacion} className="space-y-3.5">
          {opError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {opError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
              <input
                type="date"
                required
                value={opForm.fecha}
                onChange={(e) => setOpForm({ ...opForm, fecha: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contrato / Sede *</label>
              <select
                value={opForm.contratoId}
                onChange={(e) => {
                  const nextContratoId = e.target.value;
                  const nextContrato = db.contratos.find((c) => c.id === nextContratoId);
                  const nextPlatos = nextContrato
                    ? getCasinoDb(db, nextContrato.sedeId).platos
                    : db.platos;
                  setOpForm({
                    ...opForm,
                    contratoId: nextContratoId,
                    platoId: nextPlatos[0]?.id || opForm.platoId,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {db.contratos.map((c) => {
                  const s = db.sedes.find((sd) => sd.id === c.sedeId);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.codigo} — {s?.nombre}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Servicio *</label>
              <select
                value={opForm.tipoServicio}
                onChange={(e) =>
                  setOpForm({ ...opForm, tipoServicio: e.target.value as TipoDeServicio })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SERVICIOS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Plato principal (carta del casino) *
            </label>
            <select
              value={opForm.platoId}
              onChange={(e) => setOpForm({ ...opForm, platoId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {opCasinoPlatos.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.codigo} — {pl.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Planificadas</label>
              <input
                type="number"
                min={1}
                value={opForm.racionesPlanificadas}
                onChange={(e) =>
                  setOpForm({ ...opForm, racionesPlanificadas: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Producidas</label>
              <input
                type="number"
                min={0}
                value={opForm.racionesProducidas}
                onChange={(e) =>
                  setOpForm({ ...opForm, racionesProducidas: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Servidas</label>
              <input
                type="number"
                min={0}
                value={opForm.racionesServidas}
                onChange={(e) =>
                  setOpForm({ ...opForm, racionesServidas: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No-Show</label>
              <input
                type="number"
                min={0}
                value={opForm.ausenciasNoShow}
                onChange={(e) =>
                  setOpForm({ ...opForm, ausenciasNoShow: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Extras</label>
              <input
                type="number"
                min={0}
                value={opForm.racionesExtra}
                onChange={(e) =>
                  setOpForm({ ...opForm, racionesExtra: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Incidentes / observaciones
            </label>
            <input
              type="text"
              value={opForm.incidentes}
              onChange={(e) => setOpForm({ ...opForm, incidentes: e.target.value })}
              placeholder="Ej. Reposición tardía, cambio de guarnición..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar registro
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Merma */}
      <Modal
        open={mermaModalOpen}
        onClose={() => setMermaModalOpen(false)}
        title="Registrar merma operativa"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveMerma} className="space-y-3.5">
          {mermaError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {mermaError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
              <input
                type="date"
                required
                value={mermaForm.fecha}
                onChange={(e) => setMermaForm({ ...mermaForm, fecha: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sede / Casino *</label>
              <select
                value={mermaForm.sedeId}
                onChange={(e) => {
                  const nextSedeId = e.target.value;
                  const nextInsumos = getCasinoDb(db, nextSedeId).insumos;
                  setMermaForm({
                    ...mermaForm,
                    sedeId: nextSedeId,
                    insumoId: nextInsumos[0]?.id || mermaForm.insumoId,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {db.sedes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Insumo afectado</label>
              <select
                value={mermaForm.insumoId}
                onChange={(e) => setMermaForm({ ...mermaForm, insumoId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {mermaCasinoInsumos.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nombre} ({i.unidad})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cantidad *</label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                required
                value={mermaForm.cantidadKgOUn}
                onChange={(e) =>
                  setMermaForm({ ...mermaForm, cantidadKgOUn: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Servicio</label>
              <select
                value={mermaForm.tipoServicio}
                onChange={(e) =>
                  setMermaForm({ ...mermaForm, tipoServicio: e.target.value as TipoDeServicio })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SERVICIOS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Causa *</label>
              <select
                value={mermaForm.causa}
                onChange={(e) =>
                  setMermaForm({ ...mermaForm, causa: e.target.value as Merma['causa'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Sobreproducción">Sobreproducción</option>
                <option value="Error de cocción">Error de cocción</option>
                <option value="Vencimiento">Vencimiento</option>
                <option value="Almacenamiento">Almacenamiento</option>
                <option value="Devolución comensal">Devolución comensal</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observación</label>
            <input
              type="text"
              value={mermaForm.observacion}
              onChange={(e) => setMermaForm({ ...mermaForm, observacion: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMermaModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Registrar merma
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
