import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import {
  AppDatabase,
  Cliente,
  Contrato,
  EstadoContrato,
  Sede,
  SegmentoCliente,
  Tarifario,
  TipoDeServicio,
} from '../../types/domain';
import {
  calcularEstadoContrato,
  diffDaysISO,
  getLocalTodayISO,
  shiftDaysISO,
} from '../../services/calculations';
import { formatCurrency, formatDateCL, formatNumber } from '../../config/currency';
import { dataService } from '../../services/dataService';
import { buildEmptyCasinoDb } from '../../services/casinoDb';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface ContratosModuleProps {
  db: AppDatabase;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
}

const SEGMENTOS: SegmentoCliente[] = [
  'Minería',
  'Hospitales y Clínicas',
  'Educación',
  'Corporativo',
  'Catering Institucional',
];

const SERVICIOS: TipoDeServicio[] = [
  'Desayuno',
  'Almuerzo',
  'Cena',
  'Colación',
  'Snack',
];

interface ContratoRow {
  contrato: Contrato;
  cliente: Cliente | undefined;
  sede: Sede | undefined;
  tarifarios: Tarifario[];
  estadoCalculado: EstadoContrato;
  racionesDiaTotal: number;
  tarifaPromedio: number;
  diasParaVencer: number;
  diasParaReajuste: number;
}

export const ContratosModule: React.FC<ContratosModuleProps> = ({ db, onUpdateDb }) => {
  const today = getLocalTodayISO();
  const [activeTab, setActiveTab] = useState<'contratos' | 'clientes'>('contratos');
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<string>('Todos');
  const [estadoFilter, setEstadoFilter] = useState<string>('Todos');

  // Modal Contrato
  const [contratoModalOpen, setContratoModalOpen] = useState(false);
  const [editingContratoId, setEditingContratoId] = useState<string | null>(null);
  const [contratoForm, setContratoForm] = useState({
    codigo: '',
    clienteId: '',
    sedeId: '',
    fechaInicio: today,
    fechaFin: shiftDaysISO(today, 365),
    condicionReajuste: 'IPC semestral',
    fechaProximoReajuste: shiftDaysISO(today, 180),
    porcentajeReajusteEstimado: 3.5,
    penalidadIncumplimientoDesc: 'Multa por ración faltante según tarifario.',
    multaPorRacionFaltante: 4500,
    observaciones: '',
  });
  const [tarifaRows, setTarifaRows] = useState<
    Array<{ tipoServicio: TipoDeServicio; enabled: boolean; tarifaRacion: number; racionesComprometidasDia: number }>
  >([]);
  const [formError, setFormError] = useState('');

  // Modal Cliente
  const [clienteModalOpen, setClienteModalOpen] = useState(false);
  const [editingClienteId, setEditingClienteId] = useState<string | null>(null);
  const [clienteForm, setClienteForm] = useState({
    razonSocial: '',
    rut: '',
    segmento: 'Corporativo' as SegmentoCliente,
    contactoNombre: '',
    contactoEmail: '',
    contactoTelefono: '',
  });
  const [clienteError, setClienteError] = useState('');

  // Modal Sede
  const [sedeModalOpen, setSedeModalOpen] = useState(false);
  const [editingSedeId, setEditingSedeId] = useState<string | null>(null);
  const [sedeForm, setSedeForm] = useState({
    clienteId: '',
    nombre: '',
    ciudad: '',
    region: 'Metropolitana',
    capacidadComedor: 200,
    costoEnergiaMensual: 1200000,
    costoLogisticaMensual: 900000,
  });
  const [sedeError, setSedeError] = useState('');

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'contrato' | 'cliente' | 'sede';
    id: string;
    label: string;
  } | null>(null);

  const contratoRows = useMemo<ContratoRow[]>(() => {
    return db.contratos.map((contrato) => {
      const cliente = db.clientes.find((c) => c.id === contrato.clienteId);
      const sede = db.sedes.find((s) => s.id === contrato.sedeId);
      const tarifarios = db.tarifarios.filter((t) => t.contratoId === contrato.id);
      const estadoCalculado = calcularEstadoContrato(contrato.fechaFin, today);
      const racionesDiaTotal = tarifarios.reduce(
        (acc, t) => acc + t.racionesComprometidasDia,
        0
      );
      const tarifaPromedio =
        tarifarios.length > 0
          ? Math.round(
              tarifarios.reduce((acc, t) => acc + t.tarifaRacion, 0) / tarifarios.length
            )
          : 0;
      return {
        contrato,
        cliente,
        sede,
        tarifarios,
        estadoCalculado,
        racionesDiaTotal,
        tarifaPromedio,
        diasParaVencer: diffDaysISO(today, contrato.fechaFin),
        diasParaReajuste: diffDaysISO(today, contrato.fechaProximoReajuste),
      };
    });
  }, [db, today]);

  const filteredContratos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contratoRows.filter((row) => {
      const matchesSearch =
        !q ||
        row.contrato.codigo.toLowerCase().includes(q) ||
        (row.cliente?.razonSocial || '').toLowerCase().includes(q) ||
        (row.sede?.nombre || '').toLowerCase().includes(q);
      const matchesSegment =
        segmentFilter === 'Todos' || row.cliente?.segmento === segmentFilter;
      const matchesEstado =
        estadoFilter === 'Todos' || row.estadoCalculado === estadoFilter;
      return matchesSearch && matchesSegment && matchesEstado;
    });
  }, [contratoRows, search, segmentFilter, estadoFilter]);

  const openNewContrato = () => {
    const defaultCliente = db.clientes[0]?.id || '';
    const defaultSede = db.sedes.find((s) => s.clienteId === defaultCliente)?.id || db.sedes[0]?.id || '';
    setEditingContratoId(null);
    setContratoForm({
      codigo: `CNT-${String(db.contratos.length + 1).padStart(2, '0')}`,
      clienteId: defaultCliente,
      sedeId: defaultSede,
      fechaInicio: today,
      fechaFin: shiftDaysISO(today, 365),
      condicionReajuste: 'IPC semestral',
      fechaProximoReajuste: shiftDaysISO(today, 180),
      porcentajeReajusteEstimado: 3.5,
      penalidadIncumplimientoDesc: 'Multa por ración faltante sobre tolerancia 3%.',
      multaPorRacionFaltante: 4500,
      observaciones: '',
    });
    setTarifaRows(
      SERVICIOS.map((serv) => ({
        tipoServicio: serv,
        enabled: serv === 'Almuerzo',
        tarifaRacion: serv === 'Desayuno' ? 3200 : serv === 'Almuerzo' ? 5200 : serv === 'Cena' ? 4900 : 2500,
        racionesComprometidasDia: serv === 'Almuerzo' ? 150 : 80,
      }))
    );
    setFormError('');
    setContratoModalOpen(true);
  };

  const openEditContrato = (row: ContratoRow) => {
    setEditingContratoId(row.contrato.id);
    setContratoForm({
      codigo: row.contrato.codigo,
      clienteId: row.contrato.clienteId,
      sedeId: row.contrato.sedeId,
      fechaInicio: row.contrato.fechaInicio,
      fechaFin: row.contrato.fechaFin,
      condicionReajuste: row.contrato.condicionReajuste,
      fechaProximoReajuste: row.contrato.fechaProximoReajuste,
      porcentajeReajusteEstimado: row.contrato.porcentajeReajusteEstimado,
      penalidadIncumplimientoDesc: row.contrato.penalidadIncumplimientoDesc,
      multaPorRacionFaltante: row.contrato.multaPorRacionFaltante,
      observaciones: row.contrato.observaciones || '',
    });
    setTarifaRows(
      SERVICIOS.map((serv) => {
        const existing = row.tarifarios.find((t) => t.tipoServicio === serv);
        return {
          tipoServicio: serv,
          enabled: Boolean(existing),
          tarifaRacion: existing?.tarifaRacion ?? 4500,
          racionesComprometidasDia: existing?.racionesComprometidasDia ?? 100,
        };
      })
    );
    setFormError('');
    setContratoModalOpen(true);
  };

  const handleSaveContrato = (e: React.FormEvent) => {
    e.preventDefault();
    const codigoTrim = contratoForm.codigo.trim().toUpperCase();
    if (!codigoTrim || !contratoForm.clienteId || !contratoForm.sedeId) {
      setFormError('Código, cliente y sede son obligatorios.');
      return;
    }
    if (contratoForm.fechaFin < contratoForm.fechaInicio) {
      setFormError('La fecha de término debe ser posterior a la fecha de inicio.');
      return;
    }
    const duplicate = db.contratos.some(
      (c) => c.codigo.toUpperCase() === codigoTrim && c.id !== editingContratoId
    );
    if (duplicate) {
      setFormError(`Ya existe un contrato con el código ${codigoTrim}.`);
      return;
    }
    const enabledTarifas = tarifaRows.filter((t) => t.enabled);
    if (enabledTarifas.length === 0) {
      setFormError('Debes activar al menos un tipo de servicio en el tarifario.');
      return;
    }
    if (enabledTarifas.some((t) => t.tarifaRacion <= 0 || t.racionesComprometidasDia <= 0)) {
      setFormError('Las tarifas y raciones comprometidas deben ser mayores a 0.');
      return;
    }

    const contratoId = editingContratoId || dataService.generateId('cnt');
    const nuevoContrato: Contrato = {
      id: contratoId,
      codigo: codigoTrim,
      clienteId: contratoForm.clienteId,
      sedeId: contratoForm.sedeId,
      fechaInicio: contratoForm.fechaInicio,
      fechaFin: contratoForm.fechaFin,
      estado: calcularEstadoContrato(contratoForm.fechaFin, today),
      condicionReajuste: contratoForm.condicionReajuste.trim(),
      fechaProximoReajuste: contratoForm.fechaProximoReajuste,
      porcentajeReajusteEstimado: Number(contratoForm.porcentajeReajusteEstimado) || 0,
      penalidadIncumplimientoDesc: contratoForm.penalidadIncumplimientoDesc.trim(),
      multaPorRacionFaltante: Number(contratoForm.multaPorRacionFaltante) || 0,
      observaciones: contratoForm.observaciones.trim(),
    };

    const nuevosTarifarios: Tarifario[] = enabledTarifas.map((t, idx) => ({
      id: `tar-${contratoId}-${idx + 1}`,
      contratoId,
      tipoServicio: t.tipoServicio,
      tarifaRacion: Number(t.tarifaRacion),
      racionesComprometidasDia: Number(t.racionesComprometidasDia),
    }));

    onUpdateDb((prev) => {
      const contratosUpdated = editingContratoId
        ? prev.contratos.map((c) => (c.id === editingContratoId ? nuevoContrato : c))
        : [nuevoContrato, ...prev.contratos];
      const tarifariosUpdated = [
        ...prev.tarifarios.filter((t) => t.contratoId !== contratoId),
        ...nuevosTarifarios,
      ];
      return {
        ...prev,
        contratos: contratosUpdated,
        tarifarios: tarifariosUpdated,
      };
    });

    setContratoModalOpen(false);
  };

  const handleApplyReajuste = (row: ContratoRow) => {
    const pct = row.contrato.porcentajeReajusteEstimado || 3.5;
    const factor = 1 + pct / 100;
    onUpdateDb((prev) => ({
      ...prev,
      contratos: prev.contratos.map((c) =>
        c.id === row.contrato.id
          ? {
              ...c,
              fechaProximoReajuste: shiftDaysISO(today, 180),
              observaciones: `${c.observaciones ? c.observaciones + ' · ' : ''}Reajuste +${pct}% aplicado el ${formatDateCL(today)}`,
            }
          : c
      ),
      tarifarios: prev.tarifarios.map((t) =>
        t.contratoId === row.contrato.id
          ? { ...t, tarifaRacion: Math.round(t.tarifaRacion * factor) }
          : t
      ),
    }));
  };

  const openNewCliente = () => {
    setEditingClienteId(null);
    setClienteForm({
      razonSocial: '',
      rut: '',
      segmento: 'Corporativo',
      contactoNombre: '',
      contactoEmail: '',
      contactoTelefono: '',
    });
    setClienteError('');
    setClienteModalOpen(true);
  };

  const openEditCliente = (c: Cliente) => {
    setEditingClienteId(c.id);
    setClienteForm({
      razonSocial: c.razonSocial,
      rut: c.rut,
      segmento: c.segmento,
      contactoNombre: c.contactoNombre,
      contactoEmail: c.contactoEmail,
      contactoTelefono: c.contactoTelefono,
    });
    setClienteError('');
    setClienteModalOpen(true);
  };

  const handleSaveCliente = (e: React.FormEvent) => {
    e.preventDefault();
    const rs = clienteForm.razonSocial.trim();
    const rut = clienteForm.rut.trim();
    if (!rs || !rut || !clienteForm.contactoNombre.trim()) {
      setClienteError('Razón social, RUT y contacto son obligatorios.');
      return;
    }
    const dupRut = db.clientes.some(
      (c) => c.rut.toLowerCase() === rut.toLowerCase() && c.id !== editingClienteId
    );
    if (dupRut) {
      setClienteError(`Ya existe un cliente registrado con el RUT ${rut}.`);
      return;
    }
    const id = editingClienteId || dataService.generateId('cli');
    const clienteObj: Cliente = {
      id,
      razonSocial: rs,
      rut,
      segmento: clienteForm.segmento,
      contactoNombre: clienteForm.contactoNombre.trim(),
      contactoEmail: clienteForm.contactoEmail.trim(),
      contactoTelefono: clienteForm.contactoTelefono.trim(),
      activo: true,
    };
    onUpdateDb((prev) => ({
      ...prev,
      clientes: editingClienteId
        ? prev.clientes.map((c) => (c.id === editingClienteId ? clienteObj : c))
        : [clienteObj, ...prev.clientes],
    }));
    setClienteModalOpen(false);
  };

  const openNewSede = () => {
    setEditingSedeId(null);
    setSedeForm({
      clienteId: db.clientes[0]?.id || '',
      nombre: '',
      ciudad: '',
      region: 'Metropolitana',
      capacidadComedor: 220,
      costoEnergiaMensual: 1250000,
      costoLogisticaMensual: 950000,
    });
    setSedeError('');
    setSedeModalOpen(true);
  };

  const openEditSede = (s: Sede) => {
    setEditingSedeId(s.id);
    setSedeForm({
      clienteId: s.clienteId,
      nombre: s.nombre,
      ciudad: s.ciudad,
      region: s.region,
      capacidadComedor: s.capacidadComedor,
      costoEnergiaMensual: s.costoEnergiaMensual,
      costoLogisticaMensual: s.costoLogisticaMensual,
    });
    setSedeError('');
    setSedeModalOpen(true);
  };

  const handleSaveSede = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sedeForm.clienteId || !sedeForm.nombre.trim() || !sedeForm.ciudad.trim()) {
      setSedeError('Cliente, nombre de sede y ciudad son obligatorios.');
      return;
    }
    const dupSede = db.sedes.some(
      (s) =>
        s.clienteId === sedeForm.clienteId &&
        s.nombre.toLowerCase() === sedeForm.nombre.trim().toLowerCase() &&
        s.id !== editingSedeId
    );
    if (dupSede) {
      setSedeError('Este cliente ya posee una sede con ese nombre.');
      return;
    }
    const id = editingSedeId || dataService.generateId('sed');
    const sedeObj: Sede = {
      id,
      clienteId: sedeForm.clienteId,
      nombre: sedeForm.nombre.trim(),
      ciudad: sedeForm.ciudad.trim(),
      region: sedeForm.region.trim(),
      capacidadComedor: Number(sedeForm.capacidadComedor) || 100,
      costoEnergiaMensual: Number(sedeForm.costoEnergiaMensual) || 0,
      costoLogisticaMensual: Number(sedeForm.costoLogisticaMensual) || 0,
      activa: true,
    };
    onUpdateDb((prev) => ({
      ...prev,
      sedes: editingSedeId
        ? prev.sedes.map((s) => (s.id === editingSedeId ? sedeObj : s))
        : [sedeObj, ...prev.sedes],
      casinosData: editingSedeId
        ? prev.casinosData
        : {
            ...(prev.casinosData || {}),
            [id]: prev.casinosData?.[id] || buildEmptyCasinoDb(id),
          },
    }));
    setSedeModalOpen(false);
  };

  const executeDelete = () => {
    if (!deleteTarget) return;
    onUpdateDb((prev) => {
      if (deleteTarget.type === 'contrato') {
        return {
          ...prev,
          contratos: prev.contratos.filter((c) => c.id !== deleteTarget.id),
          tarifarios: prev.tarifarios.filter((t) => t.contratoId !== deleteTarget.id),
        };
      }
      if (deleteTarget.type === 'cliente') {
        return {
          ...prev,
          clientes: prev.clientes.filter((c) => c.id !== deleteTarget.id),
        };
      }
      return {
        ...prev,
        sedes: prev.sedes.filter((s) => s.id !== deleteTarget.id),
      };
    });
    setDeleteTarget(null);
  };

  const contratoColumns: ColumnDef<ContratoRow>[] = [
    {
      key: 'codigo',
      header: 'Contrato / Cliente',
      sortValue: (r) => r.contrato.codigo,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 font-mono-num">{r.contrato.codigo}</p>
          <p className="text-xs text-slate-600">{r.cliente?.razonSocial || '—'}</p>
          <p className="text-xs text-slate-400">
            {r.sede?.nombre || '—'} · {r.cliente?.segmento}
          </p>
        </div>
      ),
    },
    {
      key: 'vigencia',
      header: 'Vigencia',
      sortValue: (r) => r.contrato.fechaFin,
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono-num text-slate-800">
            {formatDateCL(r.contrato.fechaInicio)} – {formatDateCL(r.contrato.fechaFin)}
          </p>
          <p className="text-slate-500 mt-0.5">
            {r.diasParaVencer < 0
              ? `Venció hace ${Math.abs(r.diasParaVencer)} días`
              : `Restan ${r.diasParaVencer} días`}
          </p>
        </div>
      ),
    },
    {
      key: 'servicios',
      header: 'Servicios / Tarifario',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          {r.tarifarios.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-3">
              <span className="text-slate-600">{t.tipoServicio}</span>
              <span className="font-mono-num text-slate-900">
                {formatCurrency(t.tarifaRacion)} ({t.racionesComprometidasDia}/d)
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'raciones',
      header: 'Raciones/día',
      align: 'right',
      sortValue: (r) => r.racionesDiaTotal,
      render: (r) => (
        <span className="font-mono-num font-medium text-slate-900">
          {formatNumber(r.racionesDiaTotal)}
        </span>
      ),
    },
    {
      key: 'estado',
      header: 'Estado y reajuste',
      sortValue: (r) => r.estadoCalculado,
      render: (r) => {
        const tone =
          r.estadoCalculado === 'Vigente'
            ? 'success'
            : r.estadoCalculado === 'Por vencer'
              ? 'warning'
              : 'danger';
        const reajustePendiente = r.diasParaReajuste <= 30 && r.estadoCalculado !== 'Vencido';
        return (
          <div className="space-y-1.5">
            <StatusLabel label={r.estadoCalculado} tone={tone} />
            {reajustePendiente && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-amber-800">
                  Reajuste +{r.contrato.porcentajeReajusteEstimado}% ({formatDateCL(r.contrato.fechaProximoReajuste)})
                </span>
                <button
                  type="button"
                  onClick={() => handleApplyReajuste(r)}
                  className="text-[11px] font-medium text-teal-700 hover:underline whitespace-nowrap"
                >
                  Aplicar
                </button>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEditContrato(r)}
            aria-label={`Editar ${r.contrato.codigo}`}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setDeleteTarget({
                type: 'contrato',
                id: r.contrato.id,
                label: `contrato ${r.contrato.codigo}`,
              })
            }
            aria-label={`Eliminar ${r.contrato.codigo}`}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-tabs y botón principal */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('contratos')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'contratos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Contratos y tarifarios ({db.contratos.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('clientes')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'clientes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Clientes ({db.clientes.length}) y Sedes ({db.sedes.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'contratos' ? (
            <button
              type="button"
              onClick={openNewContrato}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo contrato</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={openNewCliente}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Nuevo cliente</span>
              </button>
              <button
                type="button"
                onClick={openNewSede}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva sede</span>
              </button>
            </>
          )}
        </div>
      </div>

      {activeTab === 'contratos' ? (
        <>
          {/* Barra de búsqueda y filtros */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por código, cliente o sede..."
                className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
            >
              <option value="Todos">Todos los segmentos</option>
              {SEGMENTOS.map((seg) => (
                <option key={seg} value={seg}>
                  {seg}
                </option>
              ))}
            </select>
            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
            >
              <option value="Todos">Todos los estados</option>
              <option value="Vigente">Vigente</option>
              <option value="Por vencer">Por vencer</option>
              <option value="Vencido">Vencido</option>
            </select>
          </div>

          <DataTable
            data={filteredContratos}
            columns={contratoColumns}
            keyExtractor={(r) => r.contrato.id}
            defaultSortKey="codigo"
          />
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Tabla de Clientes */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-semibold text-slate-900">Clientes institucionales</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {db.clientes.map((c) => (
                <div key={c.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{c.razonSocial}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      RUT {c.rut} · {c.segmento}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.contactoNombre} · {c.contactoEmail}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCliente(c)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                      aria-label={`Editar ${c.razonSocial}`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ type: 'cliente', id: c.id, label: c.razonSocial })
                      }
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                      aria-label={`Eliminar ${c.razonSocial}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tabla de Sedes */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-semibold text-slate-900">Sedes operativas</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {db.sedes.map((s) => {
                const cl = db.clientes.find((c) => c.id === s.clienteId);
                return (
                  <div key={s.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{s.nombre}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {cl?.razonSocial || '—'} · {s.ciudad}, {s.region}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                        Cap. {s.capacidadComedor} comensales · Energía {formatCurrency(s.costoEnergiaMensual)}/mes · Logística {formatCurrency(s.costoLogisticaMensual)}/mes
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditSede(s)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                        aria-label={`Editar ${s.nombre}`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: 'sede', id: s.id, label: s.nombre })
                        }
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                        aria-label={`Eliminar ${s.nombre}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Contrato */}
      <Modal
        open={contratoModalOpen}
        onClose={() => setContratoModalOpen(false)}
        title={editingContratoId ? 'Editar contrato y tarifario' : 'Nuevo contrato de alimentación'}
        maxWidthClass="max-w-3xl"
      >
        <form id="form-contrato" onSubmit={handleSaveContrato} className="space-y-4">
          {formError && (
            <div className="p-3 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Código contrato *
              </label>
              <input
                type="text"
                required
                value={contratoForm.codigo}
                onChange={(e) => setContratoForm({ ...contratoForm, codigo: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cliente *</label>
              <select
                value={contratoForm.clienteId}
                onChange={(e) => {
                  const newCli = e.target.value;
                  const firstSede = db.sedes.find((s) => s.clienteId === newCli)?.id || contratoForm.sedeId;
                  setContratoForm({ ...contratoForm, clienteId: newCli, sedeId: firstSede });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {db.clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.razonSocial}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sede *</label>
              <select
                value={contratoForm.sedeId}
                onChange={(e) => setContratoForm({ ...contratoForm, sedeId: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Inicio vigencia *</label>
              <input
                type="date"
                required
                value={contratoForm.fechaInicio}
                onChange={(e) => setContratoForm({ ...contratoForm, fechaInicio: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Término vigencia *</label>
              <input
                type="date"
                required
                value={contratoForm.fechaFin}
                onChange={(e) => setContratoForm({ ...contratoForm, fechaFin: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Próx. reajuste</label>
              <input
                type="date"
                value={contratoForm.fechaProximoReajuste}
                onChange={(e) =>
                  setContratoForm({ ...contratoForm, fechaProximoReajuste: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">% Reajuste est.</label>
              <input
                type="number"
                step="0.1"
                value={contratoForm.porcentajeReajusteEstimado}
                onChange={(e) =>
                  setContratoForm({
                    ...contratoForm,
                    porcentajeReajusteEstimado: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Condición de reajuste
              </label>
              <input
                type="text"
                value={contratoForm.condicionReajuste}
                onChange={(e) =>
                  setContratoForm({ ...contratoForm, condicionReajuste: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Multa base por ración faltante
              </label>
              <input
                type="number"
                min={0}
                value={contratoForm.multaPorRacionFaltante}
                onChange={(e) =>
                  setContratoForm({
                    ...contratoForm,
                    multaPorRacionFaltante: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-800 mb-2">
              Tarifario y raciones comprometidas por tipo de servicio
            </p>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {tarifaRows.map((row, idx) => (
                <div
                  key={row.tipoServicio}
                  className="p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <label className="sm:col-span-4 flex items-center gap-2 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      onChange={(e) => {
                        const next = [...tarifaRows];
                        next[idx] = { ...row, enabled: e.target.checked };
                        setTarifaRows(next);
                      }}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>{row.tipoServicio}</span>
                  </label>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-slate-500">Tarifa por ración</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!row.enabled}
                      value={row.tarifaRacion}
                      onChange={(e) => {
                        const next = [...tarifaRows];
                        next[idx] = { ...row, tarifaRacion: Number(e.target.value) };
                        setTarifaRows(next);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md disabled:bg-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-slate-500">Raciones/día comprom.</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!row.enabled}
                      value={row.racionesComprometidasDia}
                      onChange={(e) => {
                        const next = [...tarifaRows];
                        next[idx] = {
                          ...row,
                          racionesComprometidasDia: Number(e.target.value),
                        };
                        setTarifaRows(next);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md disabled:bg-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setContratoModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar contrato
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Cliente */}
      <Modal
        open={clienteModalOpen}
        onClose={() => setClienteModalOpen(false)}
        title={editingClienteId ? 'Editar cliente' : 'Nuevo cliente institucional'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveCliente} className="space-y-3.5">
          {clienteError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {clienteError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Razón social *</label>
            <input
              type="text"
              required
              value={clienteForm.razonSocial}
              onChange={(e) => setClienteForm({ ...clienteForm, razonSocial: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RUT *</label>
              <input
                type="text"
                required
                value={clienteForm.rut}
                onChange={(e) => setClienteForm({ ...clienteForm, rut: e.target.value })}
                placeholder="76.123.456-7"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Segmento *</label>
              <select
                value={clienteForm.segmento}
                onChange={(e) =>
                  setClienteForm({ ...clienteForm, segmento: e.target.value as SegmentoCliente })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SEGMENTOS.map((seg) => (
                  <option key={seg} value={seg}>
                    {seg}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre contacto *</label>
            <input
              type="text"
              required
              value={clienteForm.contactoNombre}
              onChange={(e) => setClienteForm({ ...clienteForm, contactoNombre: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={clienteForm.contactoEmail}
                onChange={(e) => setClienteForm({ ...clienteForm, contactoEmail: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={clienteForm.contactoTelefono}
                onChange={(e) =>
                  setClienteForm({ ...clienteForm, contactoTelefono: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClienteModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar cliente
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Sede */}
      <Modal
        open={sedeModalOpen}
        onClose={() => setSedeModalOpen(false)}
        title={editingSedeId ? 'Editar sede' : 'Nueva sede operativa'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveSede} className="space-y-3.5">
          {sedeError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {sedeError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cliente *</label>
            <select
              value={sedeForm.clienteId}
              onChange={(e) => setSedeForm({ ...sedeForm, clienteId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {db.clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.razonSocial}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre sede *</label>
            <input
              type="text"
              required
              value={sedeForm.nombre}
              onChange={(e) => setSedeForm({ ...sedeForm, nombre: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ciudad *</label>
              <input
                type="text"
                required
                value={sedeForm.ciudad}
                onChange={(e) => setSedeForm({ ...sedeForm, ciudad: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Región</label>
              <input
                type="text"
                value={sedeForm.region}
                onChange={(e) => setSedeForm({ ...sedeForm, region: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Capacidad</label>
              <input
                type="number"
                min={10}
                value={sedeForm.capacidadComedor}
                onChange={(e) =>
                  setSedeForm({ ...sedeForm, capacidadComedor: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Energía mensual est.
              </label>
              <input
                type="number"
                min={0}
                value={sedeForm.costoEnergiaMensual}
                onChange={(e) =>
                  setSedeForm({ ...sedeForm, costoEnergiaMensual: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Logística mensual est.
              </label>
              <input
                type="number"
                min={0}
                value={sedeForm.costoLogisticaMensual}
                onChange={(e) =>
                  setSedeForm({ ...sedeForm, costoLogisticaMensual: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSedeModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar sede
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Confirmar eliminación"
        message={`¿Seguro que deseas eliminar ${deleteTarget?.label || 'este registro'}? Esta acción actualizará la base operativa local.`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={executeDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
