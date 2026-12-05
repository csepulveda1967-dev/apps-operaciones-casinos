import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  Check,
  ClipboardList,
  Copy,
  Database,
  Edit2,
  ExternalLink,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import {
  AppDatabase,
  Compra,
  Insumo,
  InventarioSemanal,
  InventarioSemanalLinea,
  MovimientoStock,
  Proveedor,
  Sede,
  UnidadMedida,
} from '../../types/domain';
import {
  calcularDesviacionConsumo,
  calcularSugerenciasCompra,
  getLocalTodayISO,
  shiftDaysISO,
} from '../../services/calculations';
import { formatCurrency, formatDateCL, formatNumber, formatPercent } from '../../config/currency';
import { dataService } from '../../services/dataService';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface InventarioModuleProps {
  db: AppDatabase;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
  sedes?: Sede[];
  activeCasinoId?: string;
  onSelectCasino?: (casinoId: string) => void;
  onOpenCasinosManager?: () => void;
}

const CATEGORIAS_INSUMO: Insumo['categoria'][] = [
  'Proteínas',
  'Abarrotes',
  'Lácteos',
  'Verduras y Frutas',
  'Bebestibles',
  'Desechables',
];

const CATEGORIAS_PROVEEDOR: Array<Proveedor['categoriaPrincipal']> = [
  ...CATEGORIAS_INSUMO,
  'Multicategoría',
];

interface WspOrderGroup {
  key: string;
  proveedorNombre: string;
  telefonoWhatsapp: string;
  contactoNombre: string;
  condicionPago: string;
  sedeLabel: string;
  referencia: string;
  items: Array<{
    insumo: Insumo;
    cantidad: number;
    subtotal: number;
  }>;
  totalEstimado: number;
}

function cleanWhatsappDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

function buildWspMessage(group: WspOrderGroup, extraNote?: string): string {
  const lines: string[] = [
    `*SOLICITUD DE PEDIDO — CATERINGOPS*`,
    `Proveedor: ${group.proveedorNombre}`,
    group.contactoNombre ? `Atención: ${group.contactoNombre}` : '',
    `Referencia: ${group.referencia}`,
    `Destino / Sede: ${group.sedeLabel}`,
    `Fecha solicitud: ${formatDateCL(getLocalTodayISO())}`,
    '',
    '*Detalle de insumos solicitados:*',
    ...group.items.map(
      (it) =>
        `• ${it.insumo.nombre} (${it.insumo.codigo}): *${formatNumber(it.cantidad, it.insumo.unidad === 'un' ? 0 : 1)} ${it.insumo.unidad}* — Est. ${formatCurrency(it.subtotal)}`
    ),
    '',
    `*Total estimado:* ${formatCurrency(group.totalEstimado)}`,
    group.condicionPago ? `Condición de pago: ${group.condicionPago}` : '',
    extraNote?.trim() ? `Nota: ${extraNote.trim()}` : '',
    '',
    'Por favor confirmar recepción y horario de despacho. ¡Gracias!',
  ];
  return lines.filter((l, idx, arr) => !(l === '' && arr[idx - 1] === '')).join('\n').trim();
}

export const InventarioModule: React.FC<InventarioModuleProps> = ({
  db,
  onUpdateDb,
  sedes,
  activeCasinoId,
  onSelectCasino,
  onOpenCasinosManager,
}) => {
  const today = getLocalTodayISO();
  const [activeTab, setActiveTab] = useState<
    'maestro' | 'proveedores' | 'compras' | 'semanales' | 'movimientos'
  >('maestro');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [provSearch, setProvSearch] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Modal Insumo
  const [insumoModalOpen, setInsumoModalOpen] = useState(false);
  const [editingInsumoId, setEditingInsumoId] = useState<string | null>(null);
  const [insumoError, setInsumoError] = useState('');
  const [insumoForm, setInsumoForm] = useState({
    codigo: '',
    nombre: '',
    categoria: 'Proteínas' as Insumo['categoria'],
    unidad: 'kg' as UnidadMedida,
    precioUnitario: 3500,
    stockActual: 100,
    stockMinimo: 60,
    proveedorId: db.proveedores[0]?.id || '',
    proveedor: db.proveedores[0]?.nombre || '',
    consumoTeoricoMes: 300,
    consumoRealMes: 305,
  });

  // Modal Proveedor
  const [provModalOpen, setProvModalOpen] = useState(false);
  const [editingProvId, setEditingProvId] = useState<string | null>(null);
  const [provError, setProvError] = useState('');
  const [provForm, setProvForm] = useState({
    nombre: '',
    rut: '',
    contactoNombre: '',
    telefonoWhatsapp: '+569',
    email: '',
    categoriaPrincipal: 'Abarrotes' as Proveedor['categoriaPrincipal'],
    condicionPago: '30 días',
    diasEntrega: 2,
    notas: '',
  });

  // Modal Movimiento
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [movError, setMovError] = useState('');
  const [movForm, setMovForm] = useState({
    fecha: today,
    insumoId: db.insumos[0]?.id || '',
    sedeId: db.sedes[0]?.id || '',
    tipo: 'Entrada' as MovimientoStock['tipo'],
    cantidad: 25,
    motivo: 'Reposición bodega',
  });

  // Modal Resumen WSP
  const [wspModalOpen, setWspModalOpen] = useState(false);
  const [wspGroups, setWspGroups] = useState<WspOrderGroup[]>([]);
  const [wspActiveIdx, setWspActiveIdx] = useState(0);
  const [wspCustomNote, setWspCustomNote] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inventario Semanal por Contrato
  const [selectedContratoId, setSelectedContratoId] = useState<string>(db.contratos[0]?.id || '');
  const [selectedInvId, setSelectedInvId] = useState<string>('');
  const [draftInv, setDraftInv] = useState<InventarioSemanal | null>(null);
  const [newWeekModalOpen, setNewWeekModalOpen] = useState(false);
  const [newWeekError, setNewWeekError] = useState('');
  const [newWeekForm, setNewWeekForm] = useState({
    semanaLabel: `Semana vigente (${shiftDaysISO(today, -6).slice(5)} al ${today.slice(5)})`,
    fechaInicio: shiftDaysISO(today, -6),
    fechaFin: today,
    encargadoNombre: '',
  });
  const [addInsumoSemanalId, setAddInsumoSemanalId] = useState<string>('');

  const [deleteTarget, setDeleteTarget] = useState<Insumo | null>(null);
  const [deleteProvTarget, setDeleteProvTarget] = useState<Proveedor | null>(null);

  const proveedoresMap = useMemo(
    () => new Map(db.proveedores.map((p) => [p.id, p])),
    [db.proveedores]
  );
  const proveedoresByNameMap = useMemo(
    () => new Map(db.proveedores.map((p) => [p.nombre.toLowerCase(), p])),
    [db.proveedores]
  );
  const insumosMap = useMemo(() => new Map(db.insumos.map((i) => [i.id, i])), [db.insumos]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? '' : curr));
    }, 3500);
  };

  const resolveProveedor = (insumo: Insumo): Proveedor | undefined => {
    if (insumo.proveedorId && proveedoresMap.has(insumo.proveedorId)) {
      return proveedoresMap.get(insumo.proveedorId);
    }
    return proveedoresByNameMap.get(insumo.proveedor.toLowerCase());
  };

  const filteredInsumos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.insumos.filter((i) => {
      const matchSearch =
        !q ||
        i.codigo.toLowerCase().includes(q) ||
        i.nombre.toLowerCase().includes(q) ||
        i.proveedor.toLowerCase().includes(q);
      const matchCat = catFilter === 'Todas' || i.categoria === catFilter;
      return matchSearch && matchCat;
    });
  }, [db.insumos, search, catFilter]);

  const filteredProveedores = useMemo(() => {
    const q = provSearch.trim().toLowerCase();
    return db.proveedores.filter((p) => {
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.rut.toLowerCase().includes(q) ||
        p.contactoNombre.toLowerCase().includes(q) ||
        p.categoriaPrincipal.toLowerCase().includes(q)
      );
    });
  }, [db.proveedores, provSearch]);

  const sugerencias = useMemo(() => calcularSugerenciasCompra(db, 7), [db]);

  // Agrupación de compras sugeridas por proveedor para botón WSP
  const sugerenciasPorProveedor = useMemo<WspOrderGroup[]>(() => {
    const map = new Map<string, WspOrderGroup>();
    const sedeCentral = db.sedes[0]?.nombre || 'Bodega Central';

    for (const s of sugerencias) {
      const prov = resolveProveedor(s.insumo);
      const key = prov?.id || s.insumo.proveedor.toLowerCase();
      const existing = map.get(key);
      const item = {
        insumo: s.insumo,
        cantidad: s.cantidadSugerida,
        subtotal: s.costoEstimado,
      };
      if (existing) {
        existing.items.push(item);
        existing.totalEstimado += s.costoEstimado;
      } else {
        map.set(key, {
          key,
          proveedorNombre: prov?.nombre || s.insumo.proveedor,
          telefonoWhatsapp: prov?.telefonoWhatsapp || '',
          contactoNombre: prov?.contactoNombre || '',
          condicionPago: prov?.condicionPago || '',
          sedeLabel: sedeCentral,
          referencia: 'Reposición automática 7 días',
          items: [item],
          totalEstimado: s.costoEstimado,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalEstimado - a.totalEstimado);
  }, [sugerencias, db.sedes, proveedoresMap, proveedoresByNameMap]);

  // Inventarios semanales del contrato seleccionado
  const inventariosContrato = useMemo(
    () =>
      db.inventariosSemanales.filter((inv) => inv.contratoId === selectedContratoId),
    [db.inventariosSemanales, selectedContratoId]
  );

  useEffect(() => {
    const current = inventariosContrato.find((i) => i.id === selectedInvId);
    const target =
      current ||
      inventariosContrato.find((i) => i.estado === 'Abierto') ||
      inventariosContrato[0] ||
      null;
    if (target) {
      setSelectedInvId(target.id);
      setDraftInv({
        ...target,
        lineas: target.lineas.map((l) => ({ ...l })),
      });
    } else {
      setSelectedInvId('');
      setDraftInv(null);
    }
  }, [selectedContratoId, selectedInvId, inventariosContrato]);

  const openWspGroupsModal = (groups: WspOrderGroup[]) => {
    if (groups.length === 0) return;
    setWspGroups(groups);
    setWspActiveIdx(0);
    setWspCustomNote('');
    setCopiedKey(null);
    setWspModalOpen(true);
  };

  const openProveedorWsp = (prov: Proveedor) => {
    const provInsumos = db.insumos.filter(
      (i) => i.proveedorId === prov.id || i.proveedor.toLowerCase() === prov.nombre.toLowerCase()
    );
    const items = provInsumos.map((ins) => {
      const sug = sugerencias.find((s) => s.insumo.id === ins.id);
      const qty = sug
        ? sug.cantidadSugerida
        : Math.max(1, Math.round(Math.max(ins.stockMinimo - ins.stockActual, ins.stockMinimo * 0.5)));
      return {
        insumo: ins,
        cantidad: qty,
        subtotal: Math.round(qty * ins.precioUnitario),
      };
    });
    if (items.length === 0) {
      showToast(`El proveedor ${prov.nombre} aún no tiene insumos asociados en el maestro.`);
      return;
    }
    const totalEstimado = items.reduce((acc, it) => acc + it.subtotal, 0);
    openWspGroupsModal([
      {
        key: prov.id,
        proveedorNombre: prov.nombre,
        telefonoWhatsapp: prov.telefonoWhatsapp,
        contactoNombre: prov.contactoNombre,
        condicionPago: prov.condicionPago,
        sedeLabel: db.sedes[0]?.nombre || 'Bodega Central',
        referencia: 'Resumen de pedido directo a proveedor',
        items,
        totalEstimado,
      },
    ]);
  };

  const openNewInsumo = () => {
    const firstProv = db.proveedores[0];
    setEditingInsumoId(null);
    setInsumoForm({
      codigo: `INS-${String(db.insumos.length + 1).padStart(3, '0')}`,
      nombre: '',
      categoria: 'Abarrotes',
      unidad: 'kg',
      precioUnitario: 2000,
      stockActual: 100,
      stockMinimo: 50,
      proveedorId: firstProv?.id || '',
      proveedor: firstProv?.nombre || '',
      consumoTeoricoMes: 200,
      consumoRealMes: 200,
    });
    setInsumoError('');
    setInsumoModalOpen(true);
  };

  const openEditInsumo = (ins: Insumo) => {
    const matchedProv = resolveProveedor(ins);
    setEditingInsumoId(ins.id);
    setInsumoForm({
      codigo: ins.codigo,
      nombre: ins.nombre,
      categoria: ins.categoria,
      unidad: ins.unidad,
      precioUnitario: ins.precioUnitario,
      stockActual: ins.stockActual,
      stockMinimo: ins.stockMinimo,
      proveedorId: matchedProv?.id || '',
      proveedor: matchedProv?.nombre || ins.proveedor,
      consumoTeoricoMes: ins.consumoTeoricoMes,
      consumoRealMes: ins.consumoRealMes,
    });
    setInsumoError('');
    setInsumoModalOpen(true);
  };

  const handleSaveInsumo = (e: React.FormEvent) => {
    e.preventDefault();
    const codigo = insumoForm.codigo.trim().toUpperCase();
    const nombre = insumoForm.nombre.trim();
    const selectedProv = proveedoresMap.get(insumoForm.proveedorId);
    const proveedorNombre = selectedProv?.nombre || insumoForm.proveedor.trim();
    if (!codigo || !nombre || !proveedorNombre) {
      setInsumoError('Código, nombre y proveedor son obligatorios.');
      return;
    }
    if (insumoForm.precioUnitario <= 0 || insumoForm.stockActual < 0 || insumoForm.stockMinimo < 0) {
      setInsumoError('Precio debe ser mayor a 0 y stocks no pueden ser negativos.');
      return;
    }
    const dup = db.insumos.some(
      (i) =>
        (i.codigo.toUpperCase() === codigo || i.nombre.toLowerCase() === nombre.toLowerCase()) &&
        i.id !== editingInsumoId
    );
    if (dup) {
      setInsumoError('Ya existe un insumo con ese código o nombre.');
      return;
    }

    const id = editingInsumoId || dataService.generateId('ins');
    const obj: Insumo = {
      id,
      codigo,
      nombre,
      categoria: insumoForm.categoria,
      unidad: insumoForm.unidad,
      precioUnitario: Number(insumoForm.precioUnitario),
      stockActual: Number(insumoForm.stockActual),
      stockMinimo: Number(insumoForm.stockMinimo),
      proveedor: proveedorNombre,
      proveedorId: selectedProv?.id || undefined,
      consumoTeoricoMes: Number(insumoForm.consumoTeoricoMes) || 0,
      consumoRealMes: Number(insumoForm.consumoRealMes) || 0,
    };

    onUpdateDb((prev) => ({
      ...prev,
      insumos: editingInsumoId
        ? prev.insumos.map((i) => (i.id === editingInsumoId ? obj : i))
        : [obj, ...prev.insumos],
    }));
    setInsumoModalOpen(false);
  };

  const openNewProveedor = () => {
    setEditingProvId(null);
    setProvForm({
      nombre: '',
      rut: '',
      contactoNombre: '',
      telefonoWhatsapp: '+569',
      email: '',
      categoriaPrincipal: 'Abarrotes',
      condicionPago: '30 días',
      diasEntrega: 2,
      notas: '',
    });
    setProvError('');
    setProvModalOpen(true);
  };

  const openEditProveedor = (p: Proveedor) => {
    setEditingProvId(p.id);
    setProvForm({
      nombre: p.nombre,
      rut: p.rut,
      contactoNombre: p.contactoNombre,
      telefonoWhatsapp: p.telefonoWhatsapp,
      email: p.email,
      categoriaPrincipal: p.categoriaPrincipal,
      condicionPago: p.condicionPago,
      diasEntrega: p.diasEntrega,
      notas: p.notas || '',
    });
    setProvError('');
    setProvModalOpen(true);
  };

  const handleSaveProveedor = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = provForm.nombre.trim();
    const rut = provForm.rut.trim();
    const contacto = provForm.contactoNombre.trim();
    const wsp = provForm.telefonoWhatsapp.trim();
    if (!nombre || !rut || !contacto || cleanWhatsappDigits(wsp).length < 8) {
      setProvError('Razón social, RUT, contacto y número WhatsApp válido son obligatorios.');
      return;
    }
    const dup = db.proveedores.some(
      (p) =>
        (p.nombre.toLowerCase() === nombre.toLowerCase() || p.rut.toLowerCase() === rut.toLowerCase()) &&
        p.id !== editingProvId
    );
    if (dup) {
      setProvError('Ya existe un proveedor registrado con ese nombre o RUT.');
      return;
    }

    const id = editingProvId || dataService.generateId('prv');
    const obj: Proveedor = {
      id,
      nombre,
      rut,
      contactoNombre: contacto,
      telefonoWhatsapp: wsp,
      email: provForm.email.trim(),
      categoriaPrincipal: provForm.categoriaPrincipal,
      condicionPago: provForm.condicionPago.trim() || '30 días',
      diasEntrega: Math.max(0, Number(provForm.diasEntrega) || 1),
      notas: provForm.notas.trim() || undefined,
    };

    onUpdateDb((prev) => ({
      ...prev,
      proveedores: editingProvId
        ? prev.proveedores.map((p) => (p.id === editingProvId ? obj : p))
        : [obj, ...prev.proveedores],
      insumos: editingProvId
        ? prev.insumos.map((i) => (i.proveedorId === id ? { ...i, proveedor: nombre } : i))
        : prev.insumos,
    }));
    setProvModalOpen(false);
  };

  const handleSaveMovimiento = (e: React.FormEvent) => {
    e.preventDefault();
    const insumo = db.insumos.find((i) => i.id === movForm.insumoId);
    if (!insumo || movForm.cantidad <= 0 || !movForm.motivo.trim()) {
      setMovError('Selecciona un insumo, cantidad positiva y motivo.');
      return;
    }
    const delta =
      movForm.tipo === 'Entrada'
        ? Number(movForm.cantidad)
        : movForm.tipo === 'Ajuste'
          ? Number(movForm.cantidad)
          : -Number(movForm.cantidad);

    if (insumo.stockActual + delta < 0) {
      setMovError(`Stock insuficiente (${insumo.stockActual} ${insumo.unidad} disponibles).`);
      return;
    }

    const mov: MovimientoStock = {
      id: dataService.generateId('mov'),
      fecha: movForm.fecha,
      insumoId: insumo.id,
      sedeId: movForm.sedeId,
      tipo: movForm.tipo,
      cantidad: Number(movForm.cantidad),
      motivo: movForm.motivo.trim(),
      referencia: 'MANUAL',
    };

    onUpdateDb((prev) => ({
      ...prev,
      movimientosStock: [mov, ...prev.movimientosStock],
      insumos: prev.insumos.map((i) =>
        i.id === insumo.id
          ? {
              ...i,
              stockActual: Math.round((i.stockActual + delta) * 10) / 10,
              consumoRealMes:
                movForm.tipo === 'Salida' || movForm.tipo === 'Merma'
                  ? Math.round((i.consumoRealMes + Number(movForm.cantidad)) * 10) / 10
                  : i.consumoRealMes,
            }
          : i
      ),
    }));
    setMovModalOpen(false);
  };

  const handleGenerarCompra = (
    insumo: Insumo,
    cantidad: number,
    recibirDeInmediato: boolean,
    sedeIdOverride?: string
  ) => {
    const ocNumber = `OC-2026-${db.compras.length + 413}`;
    const sedeId = sedeIdOverride || db.sedes[0]?.id || 'sed-1';
    const compra: Compra = {
      id: dataService.generateId('cmp'),
      numeroOrden: ocNumber,
      fecha: today,
      insumoId: insumo.id,
      sedeId,
      cantidad,
      costoUnitario: insumo.precioUnitario,
      costoTotal: Math.round(cantidad * insumo.precioUnitario),
      proveedor: insumo.proveedor,
      estado: recibirDeInmediato ? 'Recibida' : 'Emitida',
    };

    onUpdateDb((prev) => ({
      ...prev,
      compras: [compra, ...prev.compras],
      insumos: recibirDeInmediato
        ? prev.insumos.map((i) =>
            i.id === insumo.id ? { ...i, stockActual: i.stockActual + cantidad } : i
          )
        : prev.insumos,
      movimientosStock: recibirDeInmediato
        ? [
            {
              id: dataService.generateId('mov'),
              fecha: today,
              insumoId: insumo.id,
              sedeId,
              tipo: 'Entrada',
              cantidad,
              motivo: `Recepción ${ocNumber}`,
              referencia: ocNumber,
            },
            ...prev.movimientosStock,
          ]
        : prev.movimientosStock,
    }));
  };

  const handleEmitirResumenComprasWsp = (group: WspOrderGroup) => {
    onUpdateDb((prev) => {
      let nextNum = prev.compras.length + 413;
      const nuevasCompras: Compra[] = group.items.map((it) => ({
        id: dataService.generateId('cmp'),
        numeroOrden: `OC-2026-${nextNum++}`,
        fecha: today,
        insumoId: it.insumo.id,
        sedeId: prev.sedes[0]?.id || 'sed-1',
        cantidad: it.cantidad,
        costoUnitario: it.insumo.precioUnitario,
        costoTotal: it.subtotal,
        proveedor: group.proveedorNombre,
        estado: 'Emitida',
      }));
      return {
        ...prev,
        compras: [...nuevasCompras, ...prev.compras],
      };
    });
    openWspGroupsModal([group]);
  };

  // Handlers de Inventario Semanal por Contrato
  const updateDraftLinea = (
    insumoId: string,
    field: keyof Omit<InventarioSemanalLinea, 'insumoId'>,
    value: number
  ) => {
    if (!draftInv || draftInv.estado !== 'Abierto') return;
    const safeVal = Math.max(0, Number(value) || 0);
    setDraftInv({
      ...draftInv,
      lineas: draftInv.lineas.map((l) =>
        l.insumoId === insumoId ? { ...l, [field]: safeVal } : l
      ),
    });
  };

  const handleSaveDraftSemanal = () => {
    if (!draftInv) return;
    onUpdateDb((prev) => ({
      ...prev,
      inventariosSemanales: prev.inventariosSemanales.map((inv) =>
        inv.id === draftInv.id ? draftInv : inv
      ),
    }));
    showToast('Borrador de inventario semanal guardado.');
  };

  const handleCerrarSemanal = () => {
    if (!draftInv) return;
    const cerrado: InventarioSemanal = {
      ...draftInv,
      estado: 'Cerrado',
      fechaCierre: today,
    };
    onUpdateDb((prev) => ({
      ...prev,
      inventariosSemanales: prev.inventariosSemanales.map((inv) =>
        inv.id === cerrado.id ? cerrado : inv
      ),
    }));
    setDraftInv(cerrado);
    showToast(`Cierre semanal registrado para ${cerrado.semanaLabel}.`);
  };

  const handleSolicitarPedidoSemanal = () => {
    if (!draftInv) return;
    const lineasConPedido = draftInv.lineas.filter((l) => l.cantidadSolicitada > 0);
    if (lineasConPedido.length === 0) {
      showToast('Ingresa cantidades mayores a 0 en "Cant. a pedir" antes de enviar la solicitud.');
      return;
    }

    const contrato = db.contratos.find((c) => c.id === draftInv.contratoId);
    const sede = db.sedes.find((s) => s.id === draftInv.sedeId);
    const actualizado: InventarioSemanal = {
      ...draftInv,
      estado: 'Pedido Solicitado',
      fechaCierre: draftInv.fechaCierre || today,
    };

    const groupsMap = new Map<string, WspOrderGroup>();
    const sedeLabel = sede ? `${sede.nombre} (${contrato?.codigo || ''})` : contrato?.codigo || 'Sede';

    onUpdateDb((prev) => {
      let ocSeq = prev.compras.length + 413;
      const nuevasCompras: Compra[] = [];

      for (const lin of lineasConPedido) {
        const ins = prev.insumos.find((i) => i.id === lin.insumoId);
        if (!ins) continue;
        const subtotal = Math.round(lin.cantidadSolicitada * ins.precioUnitario);
        nuevasCompras.push({
          id: dataService.generateId('cmp'),
          numeroOrden: `OC-2026-${ocSeq++}`,
          fecha: today,
          insumoId: ins.id,
          sedeId: draftInv.sedeId,
          cantidad: lin.cantidadSolicitada,
          costoUnitario: ins.precioUnitario,
          costoTotal: subtotal,
          proveedor: ins.proveedor,
          estado: 'Emitida',
        });
      }

      return {
        ...prev,
        inventariosSemanales: prev.inventariosSemanales.map((inv) =>
          inv.id === actualizado.id ? actualizado : inv
        ),
        compras: [...nuevasCompras, ...prev.compras],
      };
    });

    for (const lin of lineasConPedido) {
      const ins = insumosMap.get(lin.insumoId);
      if (!ins) continue;
      const prov = resolveProveedor(ins);
      const key = prov?.id || ins.proveedor.toLowerCase();
      const subtotal = Math.round(lin.cantidadSolicitada * ins.precioUnitario);
      const item = { insumo: ins, cantidad: lin.cantidadSolicitada, subtotal };
      const existing = groupsMap.get(key);
      if (existing) {
        existing.items.push(item);
        existing.totalEstimado += subtotal;
      } else {
        groupsMap.set(key, {
          key,
          proveedorNombre: prov?.nombre || ins.proveedor,
          telefonoWhatsapp: prov?.telefonoWhatsapp || '',
          contactoNombre: prov?.contactoNombre || '',
          condicionPago: prov?.condicionPago || '',
          sedeLabel,
          referencia: `Pedido Cierre ${draftInv.semanaLabel} · Encargado: ${draftInv.encargadoNombre}`,
          items: [item],
          totalEstimado: subtotal,
        });
      }
    }

    setDraftInv(actualizado);
    showToast('Cierre semanal procesado y órdenes de compra generadas.');
    openWspGroupsModal(Array.from(groupsMap.values()));
  };

  const handleOpenNewWeekModal = () => {
    const contrato = db.contratos.find((c) => c.id === selectedContratoId);
    const encargadoDefault = contrato
      ? db.empleados.find(
          (e) =>
            e.sedeId === contrato.sedeId &&
            (e.cargo === 'Bodeguero' || e.cargo === 'Chef Administrador')
        )?.nombre || 'Encargado de Sede'
      : 'Encargado de Sede';
    setNewWeekForm({
      semanaLabel: `Semana cierre (${shiftDaysISO(today, -6).slice(5)} al ${today.slice(5)})`,
      fechaInicio: shiftDaysISO(today, -6),
      fechaFin: today,
      encargadoNombre: encargadoDefault,
    });
    setNewWeekError('');
    setNewWeekModalOpen(true);
  };

  const handleCreateNewWeek = (e: React.FormEvent) => {
    e.preventDefault();
    const contrato = db.contratos.find((c) => c.id === selectedContratoId);
    if (!contrato) return;
    if (!newWeekForm.semanaLabel.trim() || !newWeekForm.encargadoNombre.trim()) {
      setNewWeekError('Nombre de semana y encargado son obligatorios.');
      return;
    }

    const ultimaSemana = inventariosContrato[inventariosContrato.length - 1];
    const baseLineas: InventarioSemanalLinea[] = ultimaSemana
      ? ultimaSemana.lineas.map((l) => ({
          insumoId: l.insumoId,
          stockInicial: l.stockFinalFisico,
          ingresosSemana: 0,
          consumoSemana: 0,
          mermaSemana: 0,
          stockFinalFisico: l.stockFinalFisico,
          cantidadSolicitada: 0,
        }))
      : db.insumos.slice(0, 8).map((ins) => ({
          insumoId: ins.id,
          stockInicial: Math.round(ins.stockMinimo * 0.6),
          ingresosSemana: 0,
          consumoSemana: 0,
          mermaSemana: 0,
          stockFinalFisico: Math.round(ins.stockMinimo * 0.6),
          cantidadSolicitada: 0,
        }));

    const nuevo: InventarioSemanal = {
      id: dataService.generateId('inv'),
      contratoId: contrato.id,
      sedeId: contrato.sedeId,
      semanaLabel: newWeekForm.semanaLabel.trim(),
      fechaInicio: newWeekForm.fechaInicio,
      fechaFin: newWeekForm.fechaFin,
      encargadoNombre: newWeekForm.encargadoNombre.trim(),
      estado: 'Abierto',
      observaciones: '',
      lineas: baseLineas,
    };

    onUpdateDb((prev) => ({
      ...prev,
      inventariosSemanales: [...prev.inventariosSemanales, nuevo],
    }));
    setSelectedInvId(nuevo.id);
    setNewWeekModalOpen(false);
    showToast(`Planilla "${nuevo.semanaLabel}" abierta para ${contrato.codigo}.`);
  };

  const handleAddInsumoToSemanal = () => {
    if (!draftInv || !addInsumoSemanalId || draftInv.estado !== 'Abierto') return;
    if (draftInv.lineas.some((l) => l.insumoId === addInsumoSemanalId)) return;
    const ins = insumosMap.get(addInsumoSemanalId);
    if (!ins) return;
    setDraftInv({
      ...draftInv,
      lineas: [
        ...draftInv.lineas,
        {
          insumoId: ins.id,
          stockInicial: 0,
          ingresosSemana: 0,
          consumoSemana: 0,
          mermaSemana: 0,
          stockFinalFisico: 0,
          cantidadSolicitada: 0,
        },
      ],
    });
    setAddInsumoSemanalId('');
  };

  const insumoColumns: ColumnDef<Insumo>[] = [
    {
      key: 'nombre',
      header: 'Insumo',
      sortValue: (i) => i.nombre,
      render: (i) => {
        const prov = resolveProveedor(i);
        return (
          <div>
            <p className="font-semibold text-slate-900">{i.nombre}</p>
            <p className="text-xs text-slate-500">
              <span className="font-mono-num">{i.codigo}</span> · {i.categoria} ·{' '}
              <span className="text-slate-700 font-medium">{prov?.nombre || i.proveedor}</span>
            </p>
          </div>
        );
      },
    },
    {
      key: 'precio',
      header: 'Precio unit.',
      align: 'right',
      sortValue: (i) => i.precioUnitario,
      render: (i) => (
        <span className="font-mono-num">
          {formatCurrency(i.precioUnitario)}/{i.unidad}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock / Mín.',
      align: 'right',
      sortValue: (i) => i.stockActual,
      render: (i) => {
        const critico = i.stockActual <= i.stockMinimo;
        return (
          <div className="text-right">
            <p className={`font-mono-num font-semibold ${critico ? 'text-rose-700' : 'text-slate-900'}`}>
              {formatNumber(i.stockActual, 1)} {i.unidad}
            </p>
            <p className="text-[11px] text-slate-400 font-mono-num">
              Mín: {formatNumber(i.stockMinimo, 1)}
            </p>
          </div>
        );
      },
    },
    {
      key: 'desviacion',
      header: 'Desv. consumo',
      align: 'right',
      sortValue: (i) =>
        calcularDesviacionConsumo(i.consumoRealMes, i.consumoTeoricoMes).desviacion,
      render: (i) => {
        const { desviacion, alertaSupera5Pct } = calcularDesviacionConsumo(
          i.consumoRealMes,
          i.consumoTeoricoMes
        );
        return (
          <div className="flex flex-col items-end gap-1">
            <StatusLabel
              label={`${desviacion >= 0 ? '+' : ''}${formatPercent(desviacion)}`}
              tone={alertaSupera5Pct ? 'danger' : 'success'}
            />
            <span className="text-[11px] text-slate-400 font-mono-num">
              {i.consumoRealMes} / {i.consumoTeoricoMes} {i.unidad}
            </span>
          </div>
        );
      },
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (i) => {
        const prov = resolveProveedor(i);
        return (
          <div className="inline-flex items-center gap-1">
            {prov && (
              <button
                type="button"
                onClick={() => openProveedorWsp(prov)}
                className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 whitespace-nowrap"
                title={`Enviar pedido por WhatsApp a ${prov.nombre}`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span className="hidden md:inline">WSP</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditInsumo(i)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label={`Editar ${i.nombre}`}
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(i)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
              aria-label={`Eliminar ${i.nombre}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const activeWspGroup = wspGroups[wspActiveIdx] || wspGroups[0];
  const activeWspMessage = activeWspGroup ? buildWspMessage(activeWspGroup, wspCustomNote) : '';
  const activeWspDigits = activeWspGroup ? cleanWhatsappDigits(activeWspGroup.telefonoWhatsapp) : '';
  const activeWspHref = activeWspDigits
    ? `https://wa.me/${activeWspDigits}?text=${encodeURIComponent(activeWspMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(activeWspMessage)}`;

  const casinoList = sedes && sedes.length > 0 ? sedes : db.sedes;
  const currentCasino =
    casinoList.find((s) => s.id === activeCasinoId) || casinoList[0];
  const valorInventarioCasino = useMemo(
    () =>
      db.insumos.reduce(
        (acc, ins) => acc + Math.round(ins.stockActual * ins.precioUnitario),
        0
      ),
    [db.insumos]
  );

  return (
    <div className="space-y-5">
      {casinoList.length > 0 && onSelectCasino && (
        <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-teal-950 truncate">
                Base de datos de inventario: {currentCasino?.nombre || 'Casino'}
              </p>
              <p className="text-[11px] text-teal-800/80 font-mono-num">
                {db.insumos.length} insumos · Valorizado en bodega: {formatCurrency(valorInventarioCasino)} ·{' '}
                {db.inventariosSemanales.length} cierres semanales
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Cambiar base de datos de casino en inventario"
              value={currentCasino?.id || ''}
              onChange={(e) => onSelectCasino(e.target.value)}
              className="px-3 py-1.5 min-h-[38px] text-xs font-medium text-slate-900 bg-white border border-teal-300 rounded-lg"
            >
              {casinoList.map((s) => (
                <option key={s.id} value={s.id}>
                  Casino: {s.nombre}
                </option>
              ))}
            </select>
            {onOpenCasinosManager && (
              <button
                type="button"
                onClick={onOpenCasinosManager}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-medium text-teal-900 bg-white border border-teal-300 rounded-lg hover:bg-teal-100/60 whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Copiar / BD Casinos</span>
              </button>
            )}
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs sm:text-sm font-medium text-teal-900 flex items-center justify-between gap-2">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg('')}
            className="text-xs text-teal-700 hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Barra de sub-módulos y acciones */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('maestro')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'maestro'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Maestro de insumos ({db.insumos.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('proveedores')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'proveedores'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ficha de proveedores ({db.proveedores.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('compras')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'compras'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Compras y pedidos WSP ({sugerencias.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('semanales')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'semanales'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Inventarios semanales ({db.inventariosSemanales.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('movimientos')}
            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'movimientos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kardex ({db.movimientosStock.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {sugerenciasPorProveedor.length > 0 && (
            <button
              type="button"
              onClick={() => openWspGroupsModal(sugerenciasPorProveedor)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-emerald-700" />
              <span>Resumen WSP compras</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMovError('');
              setMovForm((prev) => ({ ...prev, fecha: today }));
              setMovModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Movimiento stock</span>
          </button>
          {activeTab === 'proveedores' ? (
            <button
              type="button"
              onClick={openNewProveedor}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo proveedor</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewInsumo}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo insumo</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: MAESTRO DE INSUMOS */}
      {activeTab === 'maestro' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por código, insumo o proveedor..."
                className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Todas">Todas las categorías</option>
              {CATEGORIAS_INSUMO.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <DataTable
            data={filteredInsumos}
            columns={insumoColumns}
            keyExtractor={(i) => i.id}
            defaultSortKey="nombre"
          />
        </>
      )}

      {/* TAB 2: FICHA DE PROVEEDORES */}
      {activeTab === 'proveedores' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={provSearch}
                onChange={(e) => setProvSearch(e.target.value)}
                placeholder="Buscar proveedor por razón social, RUT, contacto o rubro..."
                className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={openNewProveedor}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar proveedor</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredProveedores.map((prov) => {
              const provInsumos = db.insumos.filter(
                (i) =>
                  i.proveedorId === prov.id ||
                  i.proveedor.toLowerCase() === prov.nombre.toLowerCase()
              );
              const bajosStock = provInsumos.filter((i) => i.stockActual <= i.stockMinimo).length;
              return (
                <div
                  key={prov.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {prov.nombre}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                          RUT {prov.rut} · {prov.categoriaPrincipal}
                        </p>
                      </div>
                      <StatusLabel
                        label={`${provInsumos.length} insumos`}
                        tone={bajosStock > 0 ? 'warning' : 'neutral'}
                      />
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 text-xs space-y-1">
                      <p className="text-slate-800">
                        <span className="text-slate-500">Contacto:</span>{' '}
                        <strong>{prov.contactoNombre}</strong>
                      </p>
                      <p className="text-slate-700 flex items-center gap-1.5 font-mono-num">
                        <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>{prov.telefonoWhatsapp}</span>
                      </p>
                      {prov.email && <p className="text-slate-500 truncate">{prov.email}</p>}
                      <p className="text-slate-600 pt-0.5">
                        Pago: <strong>{prov.condicionPago}</strong> · Lead time:{' '}
                        <strong className="font-mono-num">{prov.diasEntrega}d</strong>
                      </p>
                    </div>

                    {provInsumos.length > 0 && (
                      <div className="text-xs text-slate-600">
                        <p className="font-medium text-slate-700 mb-1">Insumos en catálogo:</p>
                        <p className="line-clamp-2 text-slate-500">
                          {provInsumos.map((i) => i.nombre).join(' · ')}
                        </p>
                      </div>
                    )}
                    {prov.notas && <p className="text-[11px] text-slate-500">{prov.notas}</p>}
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openProveedorWsp(prov)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Pedido WSP</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditProveedor(prov)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                        aria-label={`Editar ${prov.nombre}`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteProvTarget(prov)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                        aria-label={`Eliminar ${prov.nombre}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: COMPRAS SUGERIDAS Y RESUMEN WSP */}
      {activeTab === 'compras' && (
        <div className="space-y-5">
          {/* Resumen consolidado por proveedor con botón WSP */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Resumen de compras por proveedor (Envío rápido por WhatsApp)
                </h2>
                <p className="text-xs text-slate-500">
                  Agrupa automáticamente los quiebres proyectados a 7 días para emitir órdenes y enviar resumen WSP
                </p>
              </div>
              {sugerenciasPorProveedor.length > 0 && (
                <button
                  type="button"
                  onClick={() => openWspGroupsModal(sugerenciasPorProveedor)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap self-start sm:self-auto"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Abrir todos los resúmenes WSP ({sugerenciasPorProveedor.length})</span>
                </button>
              )}
            </div>

            {sugerenciasPorProveedor.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 text-center">
                No hay compras pendientes de consolidar por proveedor.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-4">
                {sugerenciasPorProveedor.map((grp) => (
                  <div
                    key={grp.key}
                    className="border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3 bg-slate-50/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {grp.proveedorNombre}
                          </p>
                          <p className="text-xs text-slate-500">
                            {grp.contactoNombre || 'Sin contacto'} ·{' '}
                            <span className="font-mono-num">{grp.telefonoWhatsapp || 'Sin WSP'}</span>
                          </p>
                        </div>
                        <span className="text-xs font-mono-num font-semibold text-teal-800">
                          {formatCurrency(grp.totalEstimado)}
                        </span>
                      </div>
                      <ul className="mt-2.5 space-y-1 text-xs text-slate-700">
                        {grp.items.map((it) => (
                          <li key={it.insumo.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{it.insumo.nombre}</span>
                            <span className="font-mono-num font-medium shrink-0">
                              {formatNumber(it.cantidad)} {it.insumo.unidad}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => handleEmitirResumenComprasWsp(grp)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Emitir OC y enviar WSP</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-semibold text-slate-900">
                Detalle de órdenes de compra sugeridas (proyección 7 días + stock mínimo)
              </h2>
            </div>
            {sugerencias.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                El inventario actual cubre la producción proyectada de los próximos 7 días.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/50">
                      <th className="px-4 py-2.5 font-medium">Insumo / Proveedor</th>
                      <th className="px-3 py-2.5 font-medium text-right">Stock actual</th>
                      <th className="px-3 py-2.5 font-medium text-right">Demanda 7d</th>
                      <th className="px-3 py-2.5 font-medium text-right">Sugerido comprar</th>
                      <th className="px-3 py-2.5 font-medium text-right">Total est.</th>
                      <th className="px-4 py-2.5 font-medium text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {sugerencias.map((s) => (
                      <tr key={s.insumo.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <StatusLabel
                              label={s.urgencia}
                              tone={s.urgencia === 'Crítica' ? 'danger' : 'warning'}
                            />
                            <span className="font-medium text-slate-900">{s.insumo.nombre}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{s.insumo.proveedor}</p>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatNumber(s.insumo.stockActual, 1)} {s.insumo.unidad}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatNumber(s.demandaPlanificada7Dias, 1)} {s.insumo.unidad}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-teal-800">
                          {formatNumber(s.cantidadSugerida)} {s.insumo.unidad}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatCurrency(s.costoEstimado)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleGenerarCompra(s.insumo, s.cantidadSugerida, true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 whitespace-nowrap"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Comprar y recibir</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-semibold text-slate-900">Historial de órdenes de compra</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="px-4 py-2.5 font-medium">OC / Fecha</th>
                    <th className="px-3 py-2.5 font-medium">Insumo</th>
                    <th className="px-3 py-2.5 font-medium text-right">Cantidad</th>
                    <th className="px-3 py-2.5 font-medium text-right">Total</th>
                    <th className="px-4 py-2.5 font-medium text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {db.compras.map((c) => {
                    const ins = db.insumos.find((i) => i.id === c.insumoId);
                    return (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-mono-num">
                          <p className="font-medium text-slate-900">{c.numeroOrden}</p>
                          <p className="text-xs text-slate-500">{formatDateCL(c.fecha)}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-slate-900">{ins?.nombre || '—'}</p>
                          <p className="text-xs text-slate-500">{c.proveedor}</p>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatNumber(c.cantidad)} {ins?.unidad}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-medium">
                          {formatCurrency(c.costoTotal)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <StatusLabel
                            label={c.estado}
                            tone={c.estado === 'Recibida' ? 'success' : 'warning'}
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

      {/* TAB 4: INVENTARIOS SEMANALES POR CONTRATO */}
      {activeTab === 'semanales' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {db.contratos.length === 0 ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex-1">
                Este casino aún no tiene contratos asignados. Registra un contrato para esta sede en el módulo Contratos para habilitar cierres semanales.
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row gap-3 flex-1">
                <div className="sm:w-80">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Contrato / Sede
                  </label>
                  <select
                    value={selectedContratoId}
                    onChange={(e) => {
                      setSelectedContratoId(e.target.value);
                      setSelectedInvId('');
                    }}
                    className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {db.contratos.map((c) => {
                      const cli = db.clientes.find((x) => x.id === c.clienteId);
                      const sede = db.sedes.find((s) => s.id === c.sedeId);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.codigo} — {sede?.nombre || cli?.razonSocial}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="sm:w-72">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Planilla semanal
                  </label>
                  <select
                    value={selectedInvId}
                    onChange={(e) => setSelectedInvId(e.target.value)}
                    className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {inventariosContrato.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.semanaLabel} [{inv.estado}]
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={db.contratos.length === 0}
              onClick={handleOpenNewWeekModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-40 whitespace-nowrap self-start lg:self-end"
            >
              <Plus className="w-4 h-4" />
              <span>Abrir nueva semana</span>
            </button>
          </div>

          {!draftInv ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              {db.contratos.length === 0
                ? 'Asigna un contrato a este casino para abrir su primera planilla semanal.'
                : 'Este contrato aún no tiene planillas de inventario semanal. Haz clic en "Abrir nueva semana".'}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Ficha de cabecera del inventario semanal */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CalendarCheck className="w-4 h-4 text-teal-700" />
                      <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                        {draftInv.semanaLabel}
                      </h2>
                      <StatusLabel
                        label={draftInv.estado}
                        tone={
                          draftInv.estado === 'Pedido Solicitado'
                            ? 'success'
                            : draftInv.estado === 'Cerrado'
                              ? 'accent'
                              : 'warning'
                        }
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Periodo: {formatDateCL(draftInv.fechaInicio)} al{' '}
                      {formatDateCL(draftInv.fechaFin)}
                      {draftInv.fechaCierre
                        ? ` · Cerrado el ${formatDateCL(draftInv.fechaCierre)}`
                        : ' · Pendiente de cierre semanal'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {draftInv.estado === 'Abierto' && (
                      <>
                        <button
                          type="button"
                          onClick={handleSaveDraftSemanal}
                          className="px-3.5 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          Guardar avance
                        </button>
                        <button
                          type="button"
                          onClick={handleCerrarSemanal}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-teal-900 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 whitespace-nowrap"
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          <span>Cerrar inventario</span>
                        </button>
                      </>
                    )}
                    {draftInv.estado !== 'Pedido Solicitado' && (
                      <button
                        type="button"
                        onClick={handleSolicitarPedidoSemanal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Solicitar pedido y enviar WSP</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Encargado de cierre en sede
                    </label>
                    <input
                      type="text"
                      disabled={draftInv.estado !== 'Abierto'}
                      value={draftInv.encargadoNombre}
                      onChange={(e) =>
                        setDraftInv({ ...draftInv, encargadoNombre: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Observaciones de cierre / incidencias de bodega
                    </label>
                    <input
                      type="text"
                      disabled={draftInv.estado !== 'Abierto'}
                      value={draftInv.observaciones || ''}
                      onChange={(e) =>
                        setDraftInv({ ...draftInv, observaciones: e.target.value })
                      }
                      placeholder="Ej. Conteo físico validado; ajustar reposición de proteínas para turno B..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {/* Resumen numérico del cierre semanal */}
                {(() => {
                  const totalPedidoClp = draftInv.lineas.reduce((acc, l) => {
                    const ins = insumosMap.get(l.insumoId);
                    return acc + Math.round(l.cantidadSolicitada * (ins?.precioUnitario || 0));
                  }, 0);
                  const lineasConDif = draftInv.lineas.filter((l) => {
                    const teor = Math.max(
                      0,
                      Math.round((l.stockInicial + l.ingresosSemana - l.consumoSemana - l.mermaSemana) * 10) / 10
                    );
                    return Math.abs(l.stockFinalFisico - teor) > 0.05;
                  }).length;
                  const itemsSolicitados = draftInv.lineas.filter((l) => l.cantidadSolicitada > 0).length;

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <p className="text-xs text-slate-500">Insumos en conteo</p>
                        <p className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">
                          {draftInv.lineas.length} ítems
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <p className="text-xs text-slate-500">Diferencias físico vs. teórico</p>
                        <p className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">
                          {lineasConDif} líneas
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                        <p className="text-xs text-emerald-900">
                          Valorizado solicitud ({itemsSolicitados} ítems)
                        </p>
                        <p className="text-lg font-bold font-mono-num text-emerald-950 mt-0.5">
                          {formatCurrency(totalPedidoClp)}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Tabla editable del cierre semanal */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Conteo físico y solicitud semanal de insumos
                  </h3>
                  {draftInv.estado === 'Abierto' && (
                    <div className="flex items-center gap-2">
                      <select
                        value={addInsumoSemanalId}
                        onChange={(e) => setAddInsumoSemanalId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">+ Agregar insumo a planilla...</option>
                        {db.insumos
                          .filter((i) => !draftInv.lineas.some((l) => l.insumoId === i.id))
                          .map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.codigo} — {i.nombre} ({i.unidad})
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={!addInsumoSemanalId}
                        onClick={handleAddInsumoToSemanal}
                        className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg disabled:opacity-40 whitespace-nowrap"
                      >
                        Agregar
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/40">
                        <th className="px-4 py-2.5 font-medium">Insumo / Proveedor</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Inicial</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Ingresos</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Consumo</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Merma</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Teórico</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Físico cierre</th>
                        <th className="px-2.5 py-2.5 font-medium text-right">Dif.</th>
                        <th className="px-4 py-2.5 font-medium text-right">Cant. a pedir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {draftInv.lineas.map((lin) => {
                        const ins = insumosMap.get(lin.insumoId);
                        if (!ins) return null;
                        const teorico = Math.max(
                          0,
                          Math.round(
                            (lin.stockInicial +
                              lin.ingresosSemana -
                              lin.consumoSemana -
                              lin.mermaSemana) *
                              10
                          ) / 10
                        );
                        const dif = Math.round((lin.stockFinalFisico - teorico) * 10) / 10;
                        const isOpen = draftInv.estado === 'Abierto';

                        return (
                          <tr key={lin.insumoId} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 min-w-[200px]">
                              <p className="font-medium text-slate-900">{ins.nombre}</p>
                              <p className="text-[11px] text-slate-500">
                                {ins.codigo} ({ins.unidad}) · {ins.proveedor}
                              </p>
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-mono-num text-slate-600">
                              {formatNumber(lin.stockInicial, 1)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                disabled={!isOpen}
                                value={lin.ingresosSemana}
                                onChange={(e) =>
                                  updateDraftLinea(
                                    lin.insumoId,
                                    'ingresosSemana',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 px-2 py-1 text-right text-xs font-mono-num border border-slate-200 rounded-md disabled:bg-slate-50"
                              />
                            </td>
                            <td className="px-2.5 py-2.5 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                disabled={!isOpen}
                                value={lin.consumoSemana}
                                onChange={(e) =>
                                  updateDraftLinea(
                                    lin.insumoId,
                                    'consumoSemana',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 px-2 py-1 text-right text-xs font-mono-num border border-slate-200 rounded-md disabled:bg-slate-50"
                              />
                            </td>
                            <td className="px-2.5 py-2.5 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                disabled={!isOpen}
                                value={lin.mermaSemana}
                                onChange={(e) =>
                                  updateDraftLinea(
                                    lin.insumoId,
                                    'mermaSemana',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-16 px-2 py-1 text-right text-xs font-mono-num border border-slate-200 rounded-md disabled:bg-slate-50"
                              />
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-mono-num font-medium text-slate-700">
                              {formatNumber(teorico, 1)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                disabled={!isOpen}
                                value={lin.stockFinalFisico}
                                onChange={(e) =>
                                  updateDraftLinea(
                                    lin.insumoId,
                                    'stockFinalFisico',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 px-2 py-1 text-right text-xs font-mono-num font-semibold border border-slate-300 rounded-md disabled:bg-slate-50"
                              />
                            </td>
                            <td
                              className={`px-2.5 py-2.5 text-right font-mono-num font-medium ${
                                dif < -0.5
                                  ? 'text-rose-700'
                                  : dif > 0.5
                                    ? 'text-teal-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {dif > 0 ? `+${formatNumber(dif, 1)}` : formatNumber(dif, 1)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  step="1"
                                  min={0}
                                  disabled={!isOpen}
                                  value={lin.cantidadSolicitada}
                                  onChange={(e) =>
                                    updateDraftLinea(
                                      lin.insumoId,
                                      'cantidadSolicitada',
                                      Number(e.target.value)
                                    )
                                  }
                                  className="w-20 px-2 py-1 text-right text-xs font-mono-num font-semibold text-emerald-900 bg-emerald-50/40 border border-emerald-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200"
                                />
                                <span className="text-[11px] text-slate-500">{ins.unidad}</span>
                              </div>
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
        </div>
      )}

      {/* TAB 5: KARDEX / MOVIMIENTOS */}
      {activeTab === 'movimientos' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Fecha</th>
                  <th className="px-3 py-2.5 font-medium">Tipo</th>
                  <th className="px-3 py-2.5 font-medium">Insumo</th>
                  <th className="px-3 py-2.5 font-medium">Sede</th>
                  <th className="px-3 py-2.5 font-medium text-right">Cantidad</th>
                  <th className="px-4 py-2.5 font-medium">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.movimientosStock.map((m) => {
                  const ins = db.insumos.find((i) => i.id === m.insumoId);
                  const sede = db.sedes.find((s) => s.id === m.sedeId);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono-num">{formatDateCL(m.fecha)}</td>
                      <td className="px-3 py-2.5">
                        <StatusLabel
                          label={m.tipo}
                          tone={
                            m.tipo === 'Entrada'
                              ? 'success'
                              : m.tipo === 'Merma'
                                ? 'danger'
                                : 'neutral'
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{ins?.nombre || '—'}</td>
                      <td className="px-3 py-2.5 text-slate-600">{sede?.nombre || 'Central'}</td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-medium">
                        {m.tipo === 'Entrada' ? '+' : '-'}
                        {formatNumber(m.cantidad, 1)} {ins?.unidad}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{m.motivo}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Insumo */}
      <Modal
        open={insumoModalOpen}
        onClose={() => setInsumoModalOpen(false)}
        title={editingInsumoId ? 'Editar insumo' : 'Nuevo insumo'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveInsumo} className="space-y-3.5">
          {insumoError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {insumoError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código *</label>
              <input
                type="text"
                required
                value={insumoForm.codigo}
                onChange={(e) => setInsumoForm({ ...insumoForm, codigo: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre insumo *</label>
              <input
                type="text"
                required
                value={insumoForm.nombre}
                onChange={(e) => setInsumoForm({ ...insumoForm, nombre: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Categoría</label>
              <select
                value={insumoForm.categoria}
                onChange={(e) =>
                  setInsumoForm({
                    ...insumoForm,
                    categoria: e.target.value as Insumo['categoria'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIAS_INSUMO.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unidad medida</label>
              <select
                value={insumoForm.unidad}
                onChange={(e) =>
                  setInsumoForm({ ...insumoForm, unidad: e.target.value as UnidadMedida })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="kg">Kilogramos (kg)</option>
                <option value="L">Litros (L)</option>
                <option value="un">Unidades (un)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Precio unitario *</label>
              <input
                type="number"
                min={1}
                required
                value={insumoForm.precioUnitario}
                onChange={(e) =>
                  setInsumoForm({ ...insumoForm, precioUnitario: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock actual</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={insumoForm.stockActual}
                onChange={(e) =>
                  setInsumoForm({ ...insumoForm, stockActual: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock mínimo</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={insumoForm.stockMinimo}
                onChange={(e) =>
                  setInsumoForm({ ...insumoForm, stockMinimo: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Consumo teór.</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={insumoForm.consumoTeoricoMes}
                onChange={(e) =>
                  setInsumoForm({ ...insumoForm, consumoTeoricoMes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Consumo real</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={insumoForm.consumoRealMes}
                onChange={(e) =>
                  setInsumoForm({ ...insumoForm, consumoRealMes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ficha de proveedor *
              </label>
              <select
                value={insumoForm.proveedorId}
                onChange={(e) => {
                  const id = e.target.value;
                  const prov = proveedoresMap.get(id);
                  setInsumoForm({
                    ...insumoForm,
                    proveedorId: id,
                    proveedor: prov ? prov.nombre : insumoForm.proveedor,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Otro proveedor (texto manual)</option>
                {db.proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({p.telefonoWhatsapp})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre proveedor *
              </label>
              <input
                type="text"
                required
                value={insumoForm.proveedor}
                onChange={(e) => setInsumoForm({ ...insumoForm, proveedor: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInsumoModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar insumo
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ficha de Proveedor */}
      <Modal
        open={provModalOpen}
        onClose={() => setProvModalOpen(false)}
        title={editingProvId ? 'Editar ficha de proveedor' : 'Nueva ficha de proveedor'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveProveedor} className="space-y-3.5">
          {provError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {provError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Razón social / Nombre *
              </label>
              <input
                type="text"
                required
                value={provForm.nombre}
                onChange={(e) => setProvForm({ ...provForm, nombre: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RUT *</label>
              <input
                type="text"
                required
                placeholder="76.123.456-7"
                value={provForm.rut}
                onChange={(e) => setProvForm({ ...provForm, rut: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contacto ejecutivo *
              </label>
              <input
                type="text"
                required
                value={provForm.contactoNombre}
                onChange={(e) => setProvForm({ ...provForm, contactoNombre: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                WhatsApp pedidos (+569...) *
              </label>
              <input
                type="text"
                required
                value={provForm.telefonoWhatsapp}
                onChange={(e) => setProvForm({ ...provForm, telefonoWhatsapp: e.target.value })}
                placeholder="+56982341120"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rubro principal</label>
              <select
                value={provForm.categoriaPrincipal}
                onChange={(e) =>
                  setProvForm({
                    ...provForm,
                    categoriaPrincipal: e.target.value as Proveedor['categoriaPrincipal'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIAS_PROVEEDOR.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Condición de pago
              </label>
              <input
                type="text"
                value={provForm.condicionPago}
                onChange={(e) => setProvForm({ ...provForm, condicionPago: e.target.value })}
                placeholder="30 días"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Días entrega
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={provForm.diasEntrega}
                onChange={(e) => setProvForm({ ...provForm, diasEntrega: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
              <input
                type="email"
                value={provForm.email}
                onChange={(e) => setProvForm({ ...provForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Notas logísticas
              </label>
              <input
                type="text"
                value={provForm.notas}
                onChange={(e) => setProvForm({ ...provForm, notas: e.target.value })}
                placeholder="Ventana horaria o días de reparto..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProvModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar proveedor
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Resumen WhatsApp de Compras */}
      <Modal
        open={wspModalOpen}
        onClose={() => setWspModalOpen(false)}
        title="Resumen de pedido para envío por WhatsApp (WSP)"
        maxWidthClass="max-w-2xl"
      >
        {activeWspGroup && (
          <div className="space-y-4">
            {wspGroups.length > 1 && (
              <div>
                <p className="text-xs font-medium text-slate-600 mb-1.5">
                  Selecciona proveedor ({wspGroups.length} órdenes agrupadas):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {wspGroups.map((grp, idx) => (
                    <button
                      key={grp.key}
                      type="button"
                      onClick={() => {
                        setWspActiveIdx(idx);
                        setCopiedKey(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        idx === wspActiveIdx
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {grp.proveedorNombre} ({grp.items.length})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-emerald-950 text-sm">
                  {activeWspGroup.proveedorNombre}
                </p>
                <p className="text-emerald-800 mt-0.5">
                  Contacto: {activeWspGroup.contactoNombre || 'Ejecutivo ventas'} ·{' '}
                  <span className="font-mono-num">
                    {activeWspGroup.telefonoWhatsapp || 'Sin número configurado'}
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right font-mono-num">
                <p className="text-emerald-800">{activeWspGroup.items.length} ítems</p>
                <p className="text-sm font-bold text-emerald-950">
                  {formatCurrency(activeWspGroup.totalEstimado)}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nota adicional para este despacho (opcional)
              </label>
              <input
                type="text"
                value={wspCustomNote}
                onChange={(e) => setWspCustomNote(e.target.value)}
                placeholder="Ej. Entregar antes de las 08:00 AM en portería norte..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Vista previa del mensaje WhatsApp
              </label>
              <pre className="w-full p-3.5 text-xs bg-slate-50 border border-slate-200 rounded-xl whitespace-pre-wrap font-sans text-slate-800 max-h-64 overflow-y-auto">
                {activeWspMessage}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(activeWspMessage);
                    setCopiedKey(activeWspGroup.key);
                  } catch {
                    setCopiedKey(activeWspGroup.key);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedKey === activeWspGroup.key ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" />
                    <span>Mensaje copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar resumen</span>
                  </>
                )}
              </button>
              <a
                href={activeWspHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir WhatsApp Web</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Abrir Nueva Semana de Inventario */}
      <Modal
        open={newWeekModalOpen}
        onClose={() => setNewWeekModalOpen(false)}
        title="Abrir planilla de inventario semanal"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateNewWeek} className="space-y-3.5">
          {newWeekError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {newWeekError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Etiqueta de la semana *
            </label>
            <input
              type="text"
              required
              value={newWeekForm.semanaLabel}
              onChange={(e) => setNewWeekForm({ ...newWeekForm, semanaLabel: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha inicio</label>
              <input
                type="date"
                value={newWeekForm.fechaInicio}
                onChange={(e) => setNewWeekForm({ ...newWeekForm, fechaInicio: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha término</label>
              <input
                type="date"
                value={newWeekForm.fechaFin}
                onChange={(e) => setNewWeekForm({ ...newWeekForm, fechaFin: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Encargado responsable *
            </label>
            <input
              type="text"
              required
              value={newWeekForm.encargadoNombre}
              onChange={(e) =>
                setNewWeekForm({ ...newWeekForm, encargadoNombre: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <p className="text-xs text-slate-500">
            El stock inicial se precarga desde el último cierre físico registrado en este contrato.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewWeekModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Crear planilla semanal
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Movimiento de Stock */}
      <Modal
        open={movModalOpen}
        onClose={() => setMovModalOpen(false)}
        title="Registrar movimiento de inventario"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveMovimiento} className="space-y-3.5">
          {movError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {movError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha</label>
              <input
                type="date"
                value={movForm.fecha}
                onChange={(e) => setMovForm({ ...movForm, fecha: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={movForm.tipo}
                onChange={(e) =>
                  setMovForm({ ...movForm, tipo: e.target.value as MovimientoStock['tipo'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Entrada">Entrada</option>
                <option value="Salida">Salida</option>
                <option value="Merma">Merma</option>
                <option value="Ajuste">Ajuste (+)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Insumo</label>
            <select
              value={movForm.insumoId}
              onChange={(e) => setMovForm({ ...movForm, insumoId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {db.insumos.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre} (Stock: {i.stockActual} {i.unidad})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sede</label>
              <select
                value={movForm.sedeId}
                onChange={(e) => setMovForm({ ...movForm, sedeId: e.target.value })}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Cantidad *</label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                required
                value={movForm.cantidad}
                onChange={(e) => setMovForm({ ...movForm, cantidad: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Motivo *</label>
            <input
              type="text"
              required
              value={movForm.motivo}
              onChange={(e) => setMovForm({ ...movForm, motivo: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMovModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Registrar
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar insumo"
        message={`¿Confirmas eliminar ${deleteTarget?.nombre || ''}?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          onUpdateDb((prev) => ({
            ...prev,
            insumos: prev.insumos.filter((i) => i.id !== deleteTarget.id),
          }));
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteProvTarget)}
        title="Eliminar proveedor"
        message={`¿Confirmas eliminar la ficha de ${deleteProvTarget?.nombre || ''}?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() => {
          if (!deleteProvTarget) return;
          onUpdateDb((prev) => ({
            ...prev,
            proveedores: prev.proveedores.filter((p) => p.id !== deleteProvTarget.id),
            insumos: prev.insumos.map((i) =>
              i.proveedorId === deleteProvTarget.id ? { ...i, proveedorId: undefined } : i
            ),
          }));
          setDeleteProvTarget(null);
        }}
        onCancel={() => setDeleteProvTarget(null)}
      />
    </div>
  );
};
