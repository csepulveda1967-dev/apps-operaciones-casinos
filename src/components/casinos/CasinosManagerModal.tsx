import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Database,
  Download,
  Plus,
  UtensilsCrossed,
  Warehouse,
} from 'lucide-react';
import { AppDatabase, Sede } from '../../types/domain';
import {
  cloneCasinoCatalog,
  createNewCasinoInDb,
  getCasinoDb,
} from '../../services/casinoDb';
import { dataService } from '../../services/dataService';
import { formatCurrency, formatNumber } from '../../config/currency';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';

interface CasinosManagerModalProps {
  open: boolean;
  onClose: () => void;
  db: AppDatabase;
  activeCasinoId: string;
  viewScope: 'empresa' | 'casino';
  onSelectCasino: (casinoId: string, scope: 'empresa' | 'casino') => void;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
}

export const CasinosManagerModal: React.FC<CasinosManagerModalProps> = ({
  open,
  onClose,
  db,
  activeCasinoId,
  viewScope,
  onSelectCasino,
  onUpdateDb,
}) => {
  const [tab, setTab] = useState<'lista' | 'nuevo' | 'clonar'>('lista');
  const [feedback, setFeedback] = useState('');

  // Form Nuevo Casino
  const [nuevoError, setNuevoError] = useState('');
  const [nuevoForm, setNuevoForm] = useState({
    nombre: '',
    clienteId: db.clientes[0]?.id || '',
    ciudad: '',
    region: 'Metropolitana',
    capacidadComedor: 220,
    costoEnergiaMensual: 1100000,
    costoLogisticaMensual: 850000,
    modoInit: 'clonar' as 'clonar' | 'vacia',
    sourceCasinoId: db.sedes[0]?.id || '',
    copyMenus: true,
    copyInsumos: true,
    resetStockZero: true,
  });

  // Form Clonar entre Casinos
  const [cloneSourceId, setCloneSourceId] = useState(db.sedes[0]?.id || '');
  const [cloneTargetId, setCloneTargetId] = useState(db.sedes[1]?.id || db.sedes[0]?.id || '');
  const [cloneMenus, setCloneMenus] = useState(true);
  const [cloneInsumos, setCloneInsumos] = useState(false);
  const [cloneResetZero, setCloneResetZero] = useState(true);
  const [cloneError, setCloneError] = useState('');

  const casinoCards = useMemo(() => {
    return db.sedes.map((sede) => {
      const cData = getCasinoDb(db, sede.id);
      const cliente = db.clientes.find((c) => c.id === sede.clienteId);
      const contratosCount = db.contratos.filter((c) => c.sedeId === sede.id).length;
      const valorInventario = cData.insumos.reduce(
        (acc, ins) => acc + Math.round(ins.stockActual * ins.precioUnitario),
        0
      );
      return {
        sede,
        cliente,
        cData,
        contratosCount,
        valorInventario,
      };
    });
  }, [db]);

  const handleCreateCasino = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = nuevoForm.nombre.trim();
    const ciudad = nuevoForm.ciudad.trim();
    const region = nuevoForm.region.trim();
    if (!nombre || !ciudad || !region || !nuevoForm.clienteId) {
      setNuevoError('Nombre del casino, cliente, ciudad y región son obligatorios.');
      return;
    }
    const dup = db.sedes.some((s) => s.nombre.toLowerCase() === nombre.toLowerCase());
    if (dup) {
      setNuevoError('Ya existe un casino con ese nombre.');
      return;
    }

    const newId = dataService.generateId('sed');
    onUpdateDb((prev) =>
      createNewCasinoInDb(prev, {
        id: newId,
        nombre,
        ciudad,
        region,
        capacidadComedor: nuevoForm.capacidadComedor,
        clienteId: nuevoForm.clienteId,
        costoEnergiaMensual: nuevoForm.costoEnergiaMensual,
        costoLogisticaMensual: nuevoForm.costoLogisticaMensual,
        copyFromCasinoId: nuevoForm.modoInit === 'clonar' ? nuevoForm.sourceCasinoId : undefined,
        copyMenus: nuevoForm.modoInit === 'clonar' && nuevoForm.copyMenus,
        copyInsumos: nuevoForm.modoInit === 'clonar' && nuevoForm.copyInsumos,
        resetStockZero: nuevoForm.resetStockZero,
      })
    );

    onSelectCasino(newId, 'casino');
    setFeedback(`Base de datos creada para "${nombre}" y activada.`);
    setNuevoForm({
      ...nuevoForm,
      nombre: '',
      ciudad: '',
    });
    setNuevoError('');
    setTab('lista');
  };

  const handleCloneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSourceId || !cloneTargetId || cloneSourceId === cloneTargetId) {
      setCloneError('Selecciona un casino origen y un casino destino distintos.');
      return;
    }
    if (!cloneMenus && !cloneInsumos) {
      setCloneError('Selecciona al menos menús o catálogo de insumos para copiar.');
      return;
    }
    onUpdateDb((prev) =>
      cloneCasinoCatalog(prev, cloneSourceId, cloneTargetId, {
        copyMenus: cloneMenus,
        copyInsumos: cloneInsumos,
        resetStockZero: cloneResetZero,
      })
    );
    const destino = db.sedes.find((s) => s.id === cloneTargetId)?.nombre || 'Casino';
    setCloneError('');
    setFeedback(`Catálogo copiado hacia la base de datos de "${destino}".`);
    setTab('lista');
  };

  const handleExportCasino = (sede: Sede) => {
    const cData = getCasinoDb(db, sede.id);
    const safeName = sede.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    dataService.exportToJSON(`cateringops-bd-${safeName}.json`, {
      empresa: 'CateringOps',
      casino: sede,
      baseDeDatos: cData,
      exportadoEl: new Date().toISOString(),
    });
    setFeedback(`Base de datos de "${sede.nombre}" exportada en JSON.`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bases de datos por casino (Misma empresa)"
      subtitle="Cada casino opera con su propia base de menús, recetas e inventario independiente"
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {feedback && (
          <div className="px-3.5 py-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-teal-900 flex items-center justify-between gap-2">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback('')}
              className="text-teal-700 hover:underline"
            >
              Ocultar
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('lista')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'lista'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Casinos activos ({db.sedes.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setNuevoError('');
                setTab('nuevo');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'nuevo'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              + Nuevo casino (BD)
            </button>
            <button
              type="button"
              onClick={() => {
                setCloneError('');
                setTab('clonar');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'clonar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Copiar menús / insumos entre casinos
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectCasino(activeCasinoId, 'empresa');
              onClose();
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
              viewScope === 'empresa'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Vista consolidada Empresa
          </button>
        </div>

        {tab === 'lista' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[60vh] overflow-y-auto pr-1">
            {casinoCards.map(({ sede, cliente, cData, contratosCount, valorInventario }) => {
              const isSelected = activeCasinoId === sede.id;
              return (
                <div
                  key={sede.id}
                  className={`border rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/30'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {sede.nombre}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {cliente?.razonSocial || 'Cliente'} · {sede.ciudad}, {sede.region}
                        </p>
                      </div>
                      {isSelected ? (
                        <StatusLabel label="BD Activa" tone="accent" />
                      ) : (
                        <StatusLabel label={`${contratosCount} contrato(s)`} tone="neutral" />
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 border border-slate-200/70 rounded-lg p-2.5">
                      <div>
                        <p className="text-slate-500 flex items-center gap-1">
                          <UtensilsCrossed className="w-3 h-3" />
                          <span>Carta</span>
                        </p>
                        <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
                          {cData.platos.length} platos
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 flex items-center gap-1">
                          <Warehouse className="w-3 h-3" />
                          <span>Insumos</span>
                        </p>
                        <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
                          {cData.insumos.length} ítems
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Stock val.</p>
                        <p className="font-mono-num font-semibold text-teal-800 mt-0.5">
                          {formatCurrency(valorInventario)}
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500">
                      {cData.categoriasPlato.length} categorías de menú ·{' '}
                      {formatNumber(cData.inventariosSemanales.length)} cierres semanales · Cap.{' '}
                      {formatNumber(sede.capacidadComedor)} comensales
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCasino(sede.id, 'casino');
                        onClose();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg whitespace-nowrap ${
                        isSelected && viewScope === 'casino'
                          ? 'bg-teal-700 text-white'
                          : 'bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100'
                      }`}
                    >
                      {isSelected && viewScope === 'casino' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Trabajando en este casino</span>
                        </>
                      ) : (
                        <>
                          <Database className="w-3.5 h-3.5" />
                          <span>Abrir BD del casino</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportCasino(sede)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      title="Descargar respaldo JSON de este casino"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>JSON</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'nuevo' && (
          <form onSubmit={handleCreateCasino} className="space-y-3.5">
            {nuevoError && (
              <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
                {nuevoError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nombre del casino / sede *
                </label>
                <input
                  type="text"
                  required
                  value={nuevoForm.nombre}
                  onChange={(e) => setNuevoForm({ ...nuevoForm, nombre: e.target.value })}
                  placeholder="Ej. Casino Planta Antofagasta"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cliente institucional *
                </label>
                <select
                  value={nuevoForm.clienteId}
                  onChange={(e) => setNuevoForm({ ...nuevoForm, clienteId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {db.clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.razonSocial} ({c.segmento})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ciudad *</label>
                <input
                  type="text"
                  required
                  value={nuevoForm.ciudad}
                  onChange={(e) => setNuevoForm({ ...nuevoForm, ciudad: e.target.value })}
                  placeholder="Antofagasta"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Región *</label>
                <input
                  type="text"
                  required
                  value={nuevoForm.region}
                  onChange={(e) => setNuevoForm({ ...nuevoForm, region: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Capacidad comedor
                </label>
                <input
                  type="number"
                  min={20}
                  value={nuevoForm.capacidadComedor}
                  onChange={(e) =>
                    setNuevoForm({ ...nuevoForm, capacidadComedor: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <p className="text-xs font-semibold text-slate-800">
                Inicialización de base de datos del nuevo casino
              </p>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm cursor-pointer">
                  <input
                    type="radio"
                    name="modoInit"
                    checked={nuevoForm.modoInit === 'clonar'}
                    onChange={() => setNuevoForm({ ...nuevoForm, modoInit: 'clonar' })}
                    className="accent-teal-700"
                  />
                  <span>Clonar base desde otro casino existente</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm cursor-pointer">
                  <input
                    type="radio"
                    name="modoInit"
                    checked={nuevoForm.modoInit === 'vacia'}
                    onChange={() => setNuevoForm({ ...nuevoForm, modoInit: 'vacia' })}
                    className="accent-teal-700"
                  />
                  <span>Iniciar base de datos vacía (menú e inventario en blanco)</span>
                </label>
              </div>

              {nuevoForm.modoInit === 'clonar' && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200/70">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Casino plantilla de origen
                    </label>
                    <select
                      value={nuevoForm.sourceCasinoId}
                      onChange={(e) =>
                        setNuevoForm({ ...nuevoForm, sourceCasinoId: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {db.sedes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre} ({s.ciudad})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={nuevoForm.copyMenus}
                        onChange={(e) =>
                          setNuevoForm({ ...nuevoForm, copyMenus: e.target.checked })
                        }
                        className="accent-teal-700"
                      />
                      <span>Copiar carta de platos, categorías y recetas</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={nuevoForm.copyInsumos}
                        onChange={(e) =>
                          setNuevoForm({ ...nuevoForm, copyInsumos: e.target.checked })
                        }
                        className="accent-teal-700"
                      />
                      <span>Copiar maestro de insumos</span>
                    </label>
                    {nuevoForm.copyInsumos && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={nuevoForm.resetStockZero}
                          onChange={(e) =>
                            setNuevoForm({ ...nuevoForm, resetStockZero: e.target.checked })
                          }
                          className="accent-teal-700"
                        />
                        <span>Iniciar stock en 0</span>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTab('lista')}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
              >
                Volver
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                <Plus className="w-4 h-4" />
                <span>Crear base de datos del casino</span>
              </button>
            </div>
          </form>
        )}

        {tab === 'clonar' && (
          <form onSubmit={handleCloneSubmit} className="space-y-3.5">
            {cloneError && (
              <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
                {cloneError}
              </div>
            )}
            <p className="text-xs text-slate-600">
              Replica la carta de menús o el catálogo de insumos de un casino hacia otro. Luego cada casino podrá editar sus propios precios, gramajes y stocks sin afectar al resto.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Casino de origen
                </label>
                <select
                  value={cloneSourceId}
                  onChange={(e) => setCloneSourceId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {db.sedes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Casino de destino
                </label>
                <select
                  value={cloneTargetId}
                  onChange={(e) => setCloneTargetId(e.target.value)}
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

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloneMenus}
                  onChange={(e) => setCloneMenus(e.target.checked)}
                  className="accent-teal-700"
                />
                <span>Copiar categorías, platos, fichas técnicas y menús armados</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloneInsumos}
                  onChange={(e) => setCloneInsumos(e.target.checked)}
                  className="accent-teal-700"
                />
                <span>Copiar maestro de insumos y precios base</span>
              </label>
              {cloneInsumos && (
                <label className="flex items-center gap-2 pl-5 cursor-pointer text-slate-600">
                  <input
                    type="checkbox"
                    checked={cloneResetZero}
                    onChange={(e) => setCloneResetZero(e.target.checked)}
                    className="accent-teal-700"
                  />
                  <span>Reiniciar stock actual en 0 al copiar hacia el casino destino</span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTab('lista')}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
              >
                Volver
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                <Copy className="w-4 h-4" />
                <span>Copiar al casino destino</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
