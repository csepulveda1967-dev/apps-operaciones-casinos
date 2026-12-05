import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { AppDatabase, Asistencia, Empleado, Turno } from '../../types/domain';
import { getLocalTodayISO, shiftDaysISO } from '../../services/calculations';
import { formatCurrency, formatDateCL, formatNumber } from '../../config/currency';
import { dataService } from '../../services/dataService';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { KpiCard } from '../ui/KpiCard';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface PersonalTurnosModuleProps {
  db: AppDatabase;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
}

const CARGOS: Empleado['cargo'][] = [
  'Chef Administrador',
  'Maestro de Cocina',
  'Ayudante de Cocina',
  'Nutricionista',
  'Auxiliar de Servicio',
  'Bodeguero',
];

const TURNOS: Turno[] = ['Mañana', 'Tarde', 'Noche'];

export const PersonalTurnosModule: React.FC<PersonalTurnosModuleProps> = ({
  db,
  onUpdateDb,
}) => {
  const today = getLocalTodayISO();
  const [activeTab, setActiveTab] = useState<'dotacion' | 'asistencia' | 'productividad'>('dotacion');
  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState('Todas');
  const [turnoFilter, setTurnoFilter] = useState('Todos');
  const [asistenciaFecha, setAsistenciaFecha] = useState(today);

  // Modal Empleado
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [empError, setEmpError] = useState('');
  const [empForm, setEmpForm] = useState({
    rut: '',
    nombre: '',
    cargo: 'Maestro de Cocina' as Empleado['cargo'],
    sedeId: db.sedes[0]?.id || '',
    turnoAsignado: 'Mañana' as Turno,
    sueldoBaseMensual: 850000,
    horasContratoSemanales: 44,
  });

  // Modal Asistencia
  const [asiModalOpen, setAsiModalOpen] = useState(false);
  const [asiForm, setAsiForm] = useState({
    fecha: today,
    empleadoId: db.empleados[0]?.id || '',
    estado: 'Presente' as Asistencia['estado'],
    horasTrabajadas: 9,
    horasExtra: 0,
  });

  const [deleteEmp, setDeleteEmp] = useState<Empleado | null>(null);

  const filteredEmpleados = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.empleados.filter((e) => {
      const matchQ =
        !q ||
        e.nombre.toLowerCase().includes(q) ||
        e.rut.toLowerCase().includes(q) ||
        e.cargo.toLowerCase().includes(q);
      const matchSede = sedeFilter === 'Todas' || e.sedeId === sedeFilter;
      const matchTurno = turnoFilter === 'Todos' || e.turnoAsignado === turnoFilter;
      return matchQ && matchSede && matchTurno;
    });
  }, [db.empleados, search, sedeFilter, turnoFilter]);

  const productividadPorSede = useMemo(() => {
    const minDate30 = shiftDaysISO(today, -29);
    return db.sedes.map((sede) => {
      const staff = db.empleados.filter((e) => e.sedeId === sede.id && e.activo);
      const costoPersonalMes = staff.reduce((acc, e) => acc + e.sueldoBaseMensual, 0);
      const raciones30 = db.racionesServidas
        .filter((r) => r.sedeId === sede.id && r.fecha >= minDate30 && r.fecha <= today)
        .reduce((acc, r) => acc + r.racionesServidas, 0);
      const racionesPorDia = raciones30 / 30;
      const productividadDia = staff.length > 0 ? racionesPorDia / staff.length : 0;
      const productividadMes = staff.length > 0 ? raciones30 / staff.length : 0;
      const contrato = db.contratos.find((c) => c.sedeId === sede.id);
      return {
        sede,
        contratoCodigo: contrato?.codigo || '—',
        dotacion: staff.length,
        costoPersonalMes,
        raciones30,
        productividadDia: Math.round(productividadDia),
        productividadMes: Math.round(productividadMes),
      };
    });
  }, [db, today]);

  const kpis = useMemo(() => {
    const activos = db.empleados.filter((e) => e.activo);
    const masaSalarial = activos.reduce((acc, e) => acc + e.sueldoBaseMensual, 0);
    const asiHoy = db.asistencias.filter((a) => a.fecha === asistenciaFecha);
    const presentesHoy = asiHoy.filter((a) => a.estado === 'Presente' || a.estado === 'Atraso').length;
    const ausentesHoy = asiHoy.filter((a) => a.estado === 'Ausente' || a.estado === 'Licencia').length;
    const totalRac30 = productividadPorSede.reduce((acc, s) => acc + s.raciones30, 0);
    const prodPromedioDia =
      activos.length > 0 ? Math.round(totalRac30 / 30 / activos.length) : 0;
    return {
      totalActivos: activos.length,
      masaSalarial,
      presentesHoy,
      ausentesHoy,
      prodPromedioDia,
    };
  }, [db.empleados, db.asistencias, asistenciaFecha, productividadPorSede]);

  const openNewEmpleado = () => {
    setEditingEmpId(null);
    setEmpForm({
      rut: '',
      nombre: '',
      cargo: 'Maestro de Cocina',
      sedeId: db.sedes[0]?.id || '',
      turnoAsignado: 'Mañana',
      sueldoBaseMensual: 850000,
      horasContratoSemanales: 44,
    });
    setEmpError('');
    setEmpModalOpen(true);
  };

  const openEditEmpleado = (e: Empleado) => {
    setEditingEmpId(e.id);
    setEmpForm({
      rut: e.rut,
      nombre: e.nombre,
      cargo: e.cargo,
      sedeId: e.sedeId,
      turnoAsignado: e.turnoAsignado,
      sueldoBaseMensual: e.sueldoBaseMensual,
      horasContratoSemanales: e.horasContratoSemanales,
    });
    setEmpError('');
    setEmpModalOpen(true);
  };

  const handleSaveEmpleado = (ev: React.FormEvent) => {
    ev.preventDefault();
    const rut = empForm.rut.trim();
    const nombre = empForm.nombre.trim();
    if (!rut || !nombre || !empForm.sedeId) {
      setEmpError('RUT, nombre completo y sede son obligatorios.');
      return;
    }
    if (empForm.sueldoBaseMensual <= 0) {
      setEmpError('El sueldo base mensual debe ser mayor a 0.');
      return;
    }
    const dup = db.empleados.some(
      (e) => e.rut.toLowerCase() === rut.toLowerCase() && e.id !== editingEmpId
    );
    if (dup) {
      setEmpError(`Ya existe un colaborador con el RUT ${rut}.`);
      return;
    }

    const id = editingEmpId || dataService.generateId('emp');
    const obj: Empleado = {
      id,
      rut,
      nombre,
      cargo: empForm.cargo,
      sedeId: empForm.sedeId,
      turnoAsignado: empForm.turnoAsignado,
      sueldoBaseMensual: Number(empForm.sueldoBaseMensual),
      horasContratoSemanales: Number(empForm.horasContratoSemanales) || 44,
      activo: true,
    };

    onUpdateDb((prev) => ({
      ...prev,
      empleados: editingEmpId
        ? prev.empleados.map((e) => (e.id === editingEmpId ? obj : e))
        : [obj, ...prev.empleados],
    }));
    setEmpModalOpen(false);
  };

  const handleSaveAsistencia = (ev: React.FormEvent) => {
    ev.preventDefault();
    const emp = db.empleados.find((e) => e.id === asiForm.empleadoId);
    if (!emp) return;

    onUpdateDb((prev) => {
      const existing = prev.asistencias.find(
        (a) => a.fecha === asiForm.fecha && a.empleadoId === emp.id
      );
      const obj: Asistencia = {
        id: existing?.id || dataService.generateId('asi'),
        fecha: asiForm.fecha,
        empleadoId: emp.id,
        sedeId: emp.sedeId,
        turno: emp.turnoAsignado,
        estado: asiForm.estado,
        horasTrabajadas:
          asiForm.estado === 'Ausente' || asiForm.estado === 'Licencia'
            ? 0
            : Number(asiForm.horasTrabajadas),
        horasExtra:
          asiForm.estado === 'Ausente' || asiForm.estado === 'Licencia'
            ? 0
            : Number(asiForm.horasExtra),
      };
      return {
        ...prev,
        asistencias: existing
          ? prev.asistencias.map((a) => (a.id === existing.id ? obj : a))
          : [obj, ...prev.asistencias],
      };
    });
    setAsistenciaFecha(asiForm.fecha);
    setAsiModalOpen(false);
  };

  const empColumns: ColumnDef<Empleado>[] = [
    {
      key: 'nombre',
      header: 'Colaborador',
      sortValue: (e) => e.nombre,
      render: (e) => (
        <div>
          <p className="font-semibold text-slate-900">{e.nombre}</p>
          <p className="text-xs text-slate-500 font-mono-num">
            {e.rut} · {e.cargo}
          </p>
        </div>
      ),
    },
    {
      key: 'sede',
      header: 'Sede asignada',
      sortValue: (e) => db.sedes.find((s) => s.id === e.sedeId)?.nombre || '',
      render: (e) => (
        <span className="text-slate-800">
          {db.sedes.find((s) => s.id === e.sedeId)?.nombre || '—'}
        </span>
      ),
    },
    {
      key: 'turno',
      header: 'Turno',
      sortValue: (e) => e.turnoAsignado,
      render: (e) => (
        <StatusLabel
          label={e.turnoAsignado}
          tone={
            e.turnoAsignado === 'Mañana'
              ? 'accent'
              : e.turnoAsignado === 'Tarde'
                ? 'neutral'
                : 'warning'
          }
        />
      ),
    },
    {
      key: 'sueldo',
      header: 'Costo mensual',
      align: 'right',
      sortValue: (e) => e.sueldoBaseMensual,
      render: (e) => (
        <span className="font-mono-num font-medium">{formatCurrency(e.sueldoBaseMensual)}</span>
      ),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (e) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEditEmpleado(e)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label={`Editar ${e.nombre}`}
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteEmp(e)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
            aria-label={`Eliminar ${e.nombre}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const asistenciasDelDia = useMemo(() => {
    return db.asistencias.filter(
      (a) =>
        a.fecha === asistenciaFecha &&
        (sedeFilter === 'Todas' || a.sedeId === sedeFilter)
    );
  }, [db.asistencias, asistenciaFecha, sedeFilter]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Dotación activa"
          value={formatNumber(kpis.totalActivos)}
          detail={`Distribuidos en ${db.sedes.length} sedes`}
        />
        <KpiCard
          label="Costo nómina mensual"
          value={formatCurrency(kpis.masaSalarial)}
          detail="Base imponible mensual asignada"
        />
        <KpiCard
          label={`Asistencia (${formatDateCL(asistenciaFecha)})`}
          value={`${kpis.presentesHoy} / ${kpis.presentesHoy + kpis.ausentesHoy}`}
          detail={`${kpis.ausentesHoy} ausencias o licencias`}
          tone={kpis.ausentesHoy > 2 ? 'warning' : 'positive'}
        />
        <KpiCard
          label="Productividad promedio"
          value={`${kpis.prodPromedioDia} rac/trab·día`}
          detail="Raciones servidas por trabajador/día"
          tone="positive"
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('dotacion')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'dotacion'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dotación y turnos ({db.empleados.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('asistencia')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'asistencia'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Asistencia y horas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('productividad')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'productividad'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Costo y productividad por sede
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setAsiForm((prev) => ({ ...prev, fecha: asistenciaFecha }));
              setAsiModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar asistencia</span>
          </button>
          <button
            type="button"
            onClick={openNewEmpleado}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo colaborador</span>
          </button>
        </div>
      </div>

      {activeTab === 'dotacion' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, RUT o cargo..."
                className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={sedeFilter}
              onChange={(e) => setSedeFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Todas">Todas las sedes</option>
              {db.sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
            <select
              value={turnoFilter}
              onChange={(e) => setTurnoFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Todos">Todos los turnos</option>
              {TURNOS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <DataTable
            data={filteredEmpleados}
            columns={empColumns}
            keyExtractor={(e) => e.id}
            defaultSortKey="nombre"
          />
        </>
      )}

      {activeTab === 'asistencia' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row gap-3">
            <input
              type="date"
              value={asistenciaFecha}
              onChange={(e) => setAsistenciaFecha(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
            />
            <select
              value={sedeFilter}
              onChange={(e) => setSedeFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Todas">Todas las sedes</option>
              {db.sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Colaborador</th>
                    <th className="px-3 py-2.5 font-medium">Sede</th>
                    <th className="px-3 py-2.5 font-medium">Turno</th>
                    <th className="px-3 py-2.5 font-medium text-right">Horas trab.</th>
                    <th className="px-3 py-2.5 font-medium text-right">H. extra</th>
                    <th className="px-4 py-2.5 font-medium text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {asistenciasDelDia.map((a) => {
                    const emp = db.empleados.find((e) => e.id === a.empleadoId);
                    const sede = db.sedes.find((s) => s.id === a.sedeId);
                    return (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {emp?.nombre || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{sede?.nombre || '—'}</td>
                        <td className="px-3 py-2.5">{a.turno}</td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatNumber(a.horasTrabajadas, 1)} h
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatNumber(a.horasExtra, 1)} h
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <StatusLabel
                            label={a.estado}
                            tone={
                              a.estado === 'Presente'
                                ? 'success'
                                : a.estado === 'Atraso'
                                  ? 'warning'
                                  : 'danger'
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'productividad' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Sede / Contrato</th>
                  <th className="px-3 py-2.5 font-medium text-right">Dotación</th>
                  <th className="px-3 py-2.5 font-medium text-right">Costo personal mes</th>
                  <th className="px-3 py-2.5 font-medium text-right">Raciones 30d</th>
                  <th className="px-3 py-2.5 font-medium text-right">Rac. / trabajador · mes</th>
                  <th className="px-4 py-2.5 font-medium text-right">Rac. / trabajador · día</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productividadPorSede.map((row) => (
                  <tr key={row.sede.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">{row.sede.nombre}</p>
                      <p className="text-xs text-slate-500 font-mono-num">{row.contratoCodigo}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">{row.dotacion}</td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatCurrency(row.costoPersonalMes)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatNumber(row.raciones30)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatNumber(row.productividadMes)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-teal-800">
                      {formatNumber(row.productividadDia)} rac/día
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Empleado */}
      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title={editingEmpId ? 'Editar colaborador' : 'Nuevo colaborador'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveEmpleado} className="space-y-3.5">
          {empError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {empError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RUT *</label>
              <input
                type="text"
                required
                value={empForm.rut}
                onChange={(e) => setEmpForm({ ...empForm, rut: e.target.value })}
                placeholder="18.234.567-8"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                value={empForm.nombre}
                onChange={(e) => setEmpForm({ ...empForm, nombre: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cargo *</label>
              <select
                value={empForm.cargo}
                onChange={(e) =>
                  setEmpForm({ ...empForm, cargo: e.target.value as Empleado['cargo'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CARGOS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sede *</label>
              <select
                value={empForm.sedeId}
                onChange={(e) => setEmpForm({ ...empForm, sedeId: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Turno</label>
              <select
                value={empForm.turnoAsignado}
                onChange={(e) =>
                  setEmpForm({ ...empForm, turnoAsignado: e.target.value as Turno })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {TURNOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sueldo base mensual
              </label>
              <input
                type="number"
                min={1}
                required
                value={empForm.sueldoBaseMensual}
                onChange={(e) =>
                  setEmpForm({ ...empForm, sueldoBaseMensual: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Horas/semana</label>
              <input
                type="number"
                min={10}
                max={45}
                value={empForm.horasContratoSemanales}
                onChange={(e) =>
                  setEmpForm({ ...empForm, horasContratoSemanales: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEmpModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar colaborador
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Asistencia */}
      <Modal
        open={asiModalOpen}
        onClose={() => setAsiModalOpen(false)}
        title="Registrar asistencia y horas"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveAsistencia} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
            <input
              type="date"
              required
              value={asiForm.fecha}
              onChange={(e) => setAsiForm({ ...asiForm, fecha: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Colaborador *</label>
            <select
              value={asiForm.empleadoId}
              onChange={(e) => setAsiForm({ ...asiForm, empleadoId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {db.empleados.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre} ({e.turnoAsignado})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
              <select
                value={asiForm.estado}
                onChange={(e) =>
                  setAsiForm({ ...asiForm, estado: e.target.value as Asistencia['estado'] })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Presente">Presente</option>
                <option value="Atraso">Atraso</option>
                <option value="Ausente">Ausente</option>
                <option value="Licencia">Licencia</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Horas trab.</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={asiForm.horasTrabajadas}
                onChange={(e) =>
                  setAsiForm({ ...asiForm, horasTrabajadas: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">H. extra</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={asiForm.horasExtra}
                onChange={(e) => setAsiForm({ ...asiForm, horasExtra: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAsiModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar asistencia
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteEmp)}
        title="Eliminar colaborador"
        message={`¿Confirmas eliminar a ${deleteEmp?.nombre || ''}?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() => {
          if (!deleteEmp) return;
          onUpdateDb((prev) => ({
            ...prev,
            empleados: prev.empleados.filter((e) => e.id !== deleteEmp.id),
          }));
          setDeleteEmp(null);
        }}
        onCancel={() => setDeleteEmp(null)}
      />
    </div>
  );
};
