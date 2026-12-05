import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  ChefHat,
  ChevronDown,
  ChevronRight,
  Database,
  Edit2,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AppDatabase,
  CategoriaPlato,
  CicloDeMenu,
  MenuCompuesto,
  Plato,
  Receta,
  RecetaIngrediente,
  Sede,
  SegmentoCliente,
  TipoDeServicio,
} from '../../types/domain';
import {
  calcularCostoPlato,
  calcularCostoPorRacion,
  calcularMargenRacion,
} from '../../services/calculations';
import { formatCurrency, formatNumber, formatPercent } from '../../config/currency';
import { dataService } from '../../services/dataService';
import { ColumnDef, DataTable } from '../ui/DataTable';
import { Modal } from '../ui/Modal';
import { StatusLabel } from '../ui/StatusLabel';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface MenusRecetasModuleProps {
  db: AppDatabase;
  onUpdateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
  sedes?: Sede[];
  activeCasinoId?: string;
  onSelectCasino?: (casinoId: string) => void;
  onOpenCasinosManager?: () => void;
}

const DEFAULT_CATEGORIAS: CategoriaPlato[] = [
  'Desayunos',
  'Almuerzos',
  'Cenas',
  'Platos principales',
  'Sopas',
  'Ensaladas',
  'Postres',
  'Platos extras',
  'Cafetería',
  'Colaciones',
];
const SERVICIOS: TipoDeServicio[] = ['Desayuno', 'Almuerzo', 'Cena', 'Colación', 'Snack'];

function inferServicioPorCategoria(categoria: string): TipoDeServicio {
  const lower = categoria.toLowerCase();
  if (lower.includes('desayun')) return 'Desayuno';
  if (lower.includes('cena')) return 'Cena';
  if (lower.includes('colac')) return 'Colación';
  if (lower.includes('cafet') || lower.includes('snack')) return 'Snack';
  return 'Almuerzo';
}
const SEGMENTOS: Array<SegmentoCliente | 'General'> = [
  'General',
  'Minería',
  'Hospitales y Clínicas',
  'Educación',
  'Corporativo',
  'Catering Institucional',
];

interface PlatoRow {
  plato: Plato;
  receta?: Receta;
  costoBase: number;
  costoMerma: number;
  costoPlato: number;
}

export const MenusRecetasModule: React.FC<MenusRecetasModuleProps> = ({
  db,
  onUpdateDb,
  sedes,
  activeCasinoId,
  onSelectCasino,
  onOpenCasinosManager,
}) => {
  const [activeTab, setActiveTab] = useState<'calculadora' | 'recetas' | 'ciclo'>('calculadora');
  const [search, setSearch] = useState('');
  const [servicioFilter, setServicioFilter] = useState('Todos');
  const [categoriaFilter, setCategoriaFilter] = useState('Todas');
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    Desayunos: true,
    Almuerzos: true,
    'Platos principales': true,
  });

  // Modal Nueva Categoría
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catError, setCatError] = useState('');

  // Estado de Calculadora de Costeo
  const [calcModo, setCalcModo] = useState<'ficha' | 'menu'>('ficha');
  const [calcPlatoId, setCalcPlatoId] = useState<string>(db.platos[0]?.id || '');
  const [calcMenuId, setCalcMenuId] = useState<string>(db.menusCompuestos[0]?.id || '');
  const [calcRaciones, setCalcRaciones] = useState<number>(100);
  const [calcMermaOverride, setCalcMermaOverride] = useState<number | null>(null);
  const [calcIndirecto, setCalcIndirecto] = useState<number>(980);
  const [calcMargenObjetivo, setCalcMargenObjetivo] = useState<number>(30);
  const [calcContratoId, setCalcContratoId] = useState<string>(db.contratos[0]?.id || '');

  // Ciclo menú filtros
  const [selectedContratoId, setSelectedContratoId] = useState(db.contratos[0]?.id || '');
  const [selectedSemana, setSelectedSemana] = useState<number>(1);

  // Modal Plato + Receta
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlatoId, setEditingPlatoId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [platoForm, setPlatoForm] = useState({
    codigo: '',
    nombre: '',
    categoria: 'Almuerzos' as CategoriaPlato,
    tipoServicio: 'Almuerzo' as TipoDeServicio,
    porcentajeMerma: 7,
    tiempoPreparacionMin: 45,
    instrucciones: '',
    ingredientes: [] as RecetaIngrediente[],
  });

  // Modal Menú Compuesto
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [menuError, setMenuError] = useState('');
  const [menuForm, setMenuForm] = useState({
    codigo: '',
    nombre: '',
    tipoServicio: 'Almuerzo' as TipoDeServicio,
    segmentoObjetivo: 'General' as SegmentoCliente | 'General',
    platoIds: [] as string[],
    margenObjetivoPct: 30,
    costoIndirectoRacion: 980,
    descripcion: '',
  });

  // Modal Ciclo Menu slot
  const [cicloModalOpen, setCicloModalOpen] = useState(false);
  const [editingCiclo, setEditingCiclo] = useState<CicloDeMenu | null>(null);
  const [cicloForm, setCicloForm] = useState({
    contratoId: db.contratos[0]?.id || '',
    diaCiclo: 1,
    tipoServicio: 'Almuerzo' as TipoDeServicio,
    platoId: db.platos[0]?.id || '',
  });

  const [deletePlato, setDeletePlato] = useState<Plato | null>(null);
  const [deleteMenu, setDeleteMenu] = useState<MenuCompuesto | null>(null);

  const categoriasDisponibles = useMemo(() => {
    const base = db.categoriasPlato && db.categoriasPlato.length > 0 ? db.categoriasPlato : DEFAULT_CATEGORIAS;
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of [...base, ...db.platos.map((p) => p.categoria)]) {
      const clean = c.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    return list;
  }, [db.categoriasPlato, db.platos]);

  const insumosMap = useMemo(() => new Map(db.insumos.map((i) => [i.id, i])), [db.insumos]);
  const platosMap = useMemo(() => new Map(db.platos.map((p) => [p.id, p])), [db.platos]);
  const recetasMap = useMemo(() => new Map(db.recetas.map((r) => [r.platoId, r])), [db.recetas]);

  const platoRows = useMemo<PlatoRow[]>(() => {
    const q = search.trim().toLowerCase();
    return db.platos
      .map((plato) => {
        const receta = recetasMap.get(plato.id);
        const { costoBase, costoMerma, costoPlato } = calcularCostoPlato(
          plato,
          receta,
          insumosMap
        );
        return { plato, receta, costoBase, costoMerma, costoPlato };
      })
      .filter((r) => {
        const matchSearch =
          !q ||
          r.plato.codigo.toLowerCase().includes(q) ||
          r.plato.nombre.toLowerCase().includes(q) ||
          r.plato.categoria.toLowerCase().includes(q);
        const matchServ =
          servicioFilter === 'Todos' || r.plato.tipoServicio === servicioFilter;
        const matchCat =
          categoriaFilter === 'Todas' || r.plato.categoria === categoriaFilter;
        return matchSearch && matchServ && matchCat;
      });
  }, [db.platos, recetasMap, insumosMap, search, servicioFilter, categoriaFilter]);

  const categoriasAgrupadas = useMemo(() => {
    const isFiltering = Boolean(search.trim()) || servicioFilter !== 'Todos' || categoriaFilter !== 'Todas';
    const catsToShow =
      categoriaFilter === 'Todas'
        ? categoriasDisponibles
        : categoriasDisponibles.filter((c) => c === categoriaFilter);

    return catsToShow
      .map((categoria) => {
        const rows = platoRows.filter(
          (r) => r.plato.categoria.toLowerCase() === categoria.toLowerCase()
        );
        const promedioCosto =
          rows.length > 0
            ? Math.round(rows.reduce((acc, r) => acc + r.costoPlato, 0) / rows.length)
            : 0;
        return { categoria, rows, promedioCosto };
      })
      .filter((group) => {
        if (isFiltering && categoriaFilter === 'Todas') {
          return group.rows.length > 0;
        }
        return true;
      });
  }, [categoriasDisponibles, platoRows, search, servicioFilter, categoriaFilter]);

  const toggleCategory = (cat: string) => {
    setOpenCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const setAllCategoriesOpen = (open: boolean) => {
    const next: Record<string, boolean> = {};
    categoriasDisponibles.forEach((c) => {
      next[c] = open;
    });
    setOpenCategories(next);
  };

  // Cálculo detallado para la Calculadora de Costeo
  const calcResultado = useMemo(() => {
    const racionesSeguras = Math.max(1, Number(calcRaciones) || 1);
    const selectedMenu = db.menusCompuestos.find((m) => m.id === calcMenuId) || db.menusCompuestos[0];
    const selectedPlato = platosMap.get(calcPlatoId) || db.platos[0];

    const platosEvaluados: Plato[] =
      calcModo === 'menu'
        ? (selectedMenu?.platoIds || [])
            .map((id) => platosMap.get(id))
            .filter((p): p is Plato => Boolean(p))
        : selectedPlato
          ? [selectedPlato]
          : [];

    const mermaAplicada =
      calcMermaOverride !== null
        ? Math.max(0, calcMermaOverride)
        : platosEvaluados.length > 0
          ? Math.round(
              (platosEvaluados.reduce((acc, p) => acc + p.porcentajeMerma, 0) /
                platosEvaluados.length) *
                10
            ) / 10
          : 0;

    // Agregar ingredientes desde todos los platos seleccionados
    const ingAgg = new Map<
      string,
      { insumoId: string; gramajePorRacion: number; platosOrigen: string[] }
    >();

    let costoBaseExacto = 0;
    let costoMermaExacto = 0;

    for (const p of platosEvaluados) {
      const rec = recetasMap.get(p.id);
      if (!rec) continue;
      const mermaPct = calcMermaOverride !== null ? calcMermaOverride : p.porcentajeMerma;
      for (const ing of rec.ingredientes) {
        const ins = insumosMap.get(ing.insumoId);
        if (!ins) continue;
        const factor = ins.unidad === 'un' ? 1 : 0.001;
        const sub = ing.gramajePorRacion * factor * ins.precioUnitario;
        costoBaseExacto += sub;
        costoMermaExacto += sub * (Math.max(0, mermaPct) / 100);

        const prev = ingAgg.get(ing.insumoId);
        if (prev) {
          prev.gramajePorRacion += ing.gramajePorRacion;
          if (!prev.platosOrigen.includes(p.codigo)) prev.platosOrigen.push(p.codigo);
        } else {
          ingAgg.set(ing.insumoId, {
            insumoId: ing.insumoId,
            gramajePorRacion: ing.gramajePorRacion,
            platosOrigen: [p.codigo],
          });
        }
      }
    }

    const costoBase = Math.round(costoBaseExacto);
    const costoMerma = Math.round(costoMermaExacto);
    const costoPlato = Math.round(costoBaseExacto + costoMermaExacto);
    const costoPorRacion = calcularCostoPorRacion(costoPlato, Number(calcIndirecto) || 0);
    const costoTotalLote = costoPorRacion * racionesSeguras;
    const costoBaseLote = costoBase * racionesSeguras;

    const margenObjRatio = Math.min(0.85, Math.max(0.05, (Number(calcMargenObjetivo) || 30) / 100));
    const tarifaSugerida = Math.round(costoPorRacion / (1 - margenObjRatio));

    // Comparación con tarifa real del contrato seleccionado
    const servicioRef: TipoDeServicio =
      calcModo === 'menu'
        ? selectedMenu?.tipoServicio || 'Almuerzo'
        : selectedPlato?.tipoServicio || 'Almuerzo';
    const tarifarioContrato = db.tarifarios.find(
      (t) => t.contratoId === calcContratoId && t.tipoServicio === servicioRef
    );
    const tarifaContrato = tarifarioContrato?.tarifaRacion ?? 0;
    const { margen: margenContrato, margenPct: margenContratoPct } = calcularMargenRacion(
      tarifaContrato,
      costoPorRacion
    );

    const ingredientesDetalle = Array.from(ingAgg.values())
      .map((item) => {
        const ins = insumosMap.get(item.insumoId)!;
        const factor = ins.unidad === 'un' ? 1 : 0.001;
        const cantidadUnidadRacion = item.gramajePorRacion * factor;
        const cantidadLote = cantidadUnidadRacion * racionesSeguras;
        const costoRacion = cantidadUnidadRacion * ins.precioUnitario;
        const costoLote = costoRacion * racionesSeguras;
        const incidenciaPct = costoBaseExacto > 0 ? costoRacion / costoBaseExacto : 0;
        const stockSuficiente = ins.stockActual >= cantidadLote;

        return {
          insumo: ins,
          gramajePorRacion: item.gramajePorRacion,
          unidadReceta: ins.unidad === 'kg' ? 'g' : ins.unidad === 'L' ? 'ml' : 'un',
          cantidadLote,
          costoRacion,
          costoLote,
          incidenciaPct,
          stockSuficiente,
          platosOrigen: item.platosOrigen,
        };
      })
      .sort((a, b) => b.costoRacion - a.costoRacion);

    return {
      racionesSeguras,
      selectedMenu,
      selectedPlato,
      platosEvaluados,
      mermaAplicada,
      costoBase,
      costoMerma,
      costoPlato,
      costoPorRacion,
      costoTotalLote,
      costoBaseLote,
      tarifaSugerida,
      servicioRef,
      tarifaContrato,
      margenContrato,
      margenContratoPct,
      ingredientesDetalle,
    };
  }, [
    calcModo,
    calcPlatoId,
    calcMenuId,
    calcRaciones,
    calcMermaOverride,
    calcIndirecto,
    calcMargenObjetivo,
    calcContratoId,
    db.menusCompuestos,
    db.platos,
    db.tarifarios,
    platosMap,
    recetasMap,
    insumosMap,
  ]);

  const menusCatalogo = useMemo(() => {
    return db.menusCompuestos.map((menu) => {
      let costoPlatos = 0;
      const platosNombres: string[] = [];
      for (const pid of menu.platoIds) {
        const p = platosMap.get(pid);
        if (!p) continue;
        platosNombres.push(p.nombre);
        const { costoPlato } = calcularCostoPlato(p, recetasMap.get(pid), insumosMap);
        costoPlatos += costoPlato;
      }
      const costoPorRacion = calcularCostoPorRacion(costoPlatos, menu.costoIndirectoRacion);
      const ratio = Math.min(0.85, Math.max(0.05, menu.margenObjetivoPct / 100));
      const precioSugerido = Math.round(costoPorRacion / (1 - ratio));
      return {
        menu,
        platosNombres,
        costoPlatos,
        costoPorRacion,
        precioSugerido,
      };
    });
  }, [db.menusCompuestos, platosMap, recetasMap, insumosMap]);

  const loadPlatoInCalculator = (plato: Plato) => {
    setCalcModo('ficha');
    setCalcPlatoId(plato.id);
    setCalcMermaOverride(null);
    setActiveTab('calculadora');
  };

  const loadMenuInCalculator = (menu: MenuCompuesto) => {
    setCalcModo('menu');
    setCalcMenuId(menu.id);
    setCalcIndirecto(menu.costoIndirectoRacion);
    setCalcMargenObjetivo(menu.margenObjetivoPct);
    setCalcMermaOverride(null);
    setActiveTab('calculadora');
  };

  const openNewPlato = (categoriaInicial?: string) => {
    const cat = categoriaInicial || categoriasDisponibles[0] || 'Almuerzos';
    setEditingPlatoId(null);
    setPlatoForm({
      codigo: `PLT-${String(db.platos.length + 1).padStart(2, '0')}`,
      nombre: '',
      categoria: cat,
      tipoServicio: inferServicioPorCategoria(cat),
      porcentajeMerma: 7,
      tiempoPreparacionMin: 45,
      instrucciones: '',
      ingredientes: db.insumos[0]
        ? [{ insumoId: db.insumos[0].id, gramajePorRacion: 180 }]
        : [],
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveCategoria = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) {
      setCatError('Ingresa un nombre para la categoría.');
      return;
    }
    const exists = categoriasDisponibles.some(
      (c) => c.toLowerCase() === clean.toLowerCase()
    );
    if (exists) {
      setCatError('Esa categoría ya existe.');
      return;
    }
    onUpdateDb((prev) => ({
      ...prev,
      categoriasPlato: [...(prev.categoriasPlato || DEFAULT_CATEGORIAS), clean],
    }));
    setOpenCategories((prev) => ({ ...prev, [clean]: true }));
    setActiveTab('recetas');
    setCategoriaFilter('Todas');
    setNewCatName('');
    setCatError('');
    setCatModalOpen(false);
  };

  const openEditPlato = (row: PlatoRow) => {
    setEditingPlatoId(row.plato.id);
    setPlatoForm({
      codigo: row.plato.codigo,
      nombre: row.plato.nombre,
      categoria: row.plato.categoria,
      tipoServicio: row.plato.tipoServicio,
      porcentajeMerma: row.plato.porcentajeMerma,
      tiempoPreparacionMin: row.receta?.tiempoPreparacionMin ?? 45,
      instrucciones: row.receta?.instrucciones || '',
      ingredientes: row.receta ? row.receta.ingredientes.map((i) => ({ ...i })) : [],
    });
    setFormError('');
    setModalOpen(true);
  };

  const openNewMenu = () => {
    setEditingMenuId(null);
    setMenuForm({
      codigo: `MNU-${String(db.menusCompuestos.length + 1).padStart(2, '0')}`,
      nombre: '',
      tipoServicio: 'Almuerzo',
      segmentoObjetivo: 'General',
      platoIds: db.platos[0] ? [db.platos[0].id] : [],
      margenObjetivoPct: 30,
      costoIndirectoRacion: 980,
      descripcion: '',
    });
    setMenuError('');
    setMenuModalOpen(true);
  };

  const openEditMenu = (m: MenuCompuesto) => {
    setEditingMenuId(m.id);
    setMenuForm({
      codigo: m.codigo,
      nombre: m.nombre,
      tipoServicio: m.tipoServicio,
      segmentoObjetivo: m.segmentoObjetivo,
      platoIds: [...m.platoIds],
      margenObjetivoPct: m.margenObjetivoPct,
      costoIndirectoRacion: m.costoIndirectoRacion,
      descripcion: m.descripcion || '',
    });
    setMenuError('');
    setMenuModalOpen(true);
  };

  const previewCost = useMemo(() => {
    const tempPlato: Plato = {
      id: 'tmp',
      codigo: platoForm.codigo,
      nombre: platoForm.nombre,
      categoria: platoForm.categoria,
      tipoServicio: platoForm.tipoServicio,
      porcentajeMerma: Number(platoForm.porcentajeMerma) || 0,
      activo: true,
    };
    const tempReceta: Receta = {
      id: 'tmp',
      platoId: 'tmp',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: platoForm.tiempoPreparacionMin,
      instrucciones: platoForm.instrucciones,
      ingredientes: platoForm.ingredientes,
    };
    return calcularCostoPlato(tempPlato, tempReceta, insumosMap);
  }, [platoForm, insumosMap]);

  const previewMenuCost = useMemo(() => {
    let costoPlatos = 0;
    for (const pid of menuForm.platoIds) {
      const p = platosMap.get(pid);
      if (!p) continue;
      costoPlatos += calcularCostoPlato(p, recetasMap.get(pid), insumosMap).costoPlato;
    }
    const costoRacion = calcularCostoPorRacion(
      costoPlatos,
      Number(menuForm.costoIndirectoRacion) || 0
    );
    const ratio = Math.min(
      0.85,
      Math.max(0.05, (Number(menuForm.margenObjetivoPct) || 30) / 100)
    );
    const precioSugerido = Math.round(costoRacion / (1 - ratio));
    return { costoPlatos, costoRacion, precioSugerido };
  }, [menuForm, platosMap, recetasMap, insumosMap]);

  const handleSavePlato = (e: React.FormEvent) => {
    e.preventDefault();
    const codigo = platoForm.codigo.trim().toUpperCase();
    const nombre = platoForm.nombre.trim();
    if (!codigo || !nombre) {
      setFormError('Código y nombre del plato son obligatorios.');
      return;
    }
    if (platoForm.ingredientes.length === 0) {
      setFormError('La receta debe incluir al menos un ingrediente.');
      return;
    }
    if (platoForm.ingredientes.some((i) => i.gramajePorRacion <= 0)) {
      setFormError('Todos los gramajes o cantidades deben ser mayores a 0.');
      return;
    }
    const dup = db.platos.some(
      (p) =>
        (p.codigo.toUpperCase() === codigo || p.nombre.toLowerCase() === nombre.toLowerCase()) &&
        p.id !== editingPlatoId
    );
    if (dup) {
      setFormError('Ya existe un plato con ese código o nombre.');
      return;
    }

    const platoId = editingPlatoId || dataService.generateId('plt');
    const nuevoPlato: Plato = {
      id: platoId,
      codigo,
      nombre,
      categoria: platoForm.categoria,
      tipoServicio: platoForm.tipoServicio,
      porcentajeMerma: Number(platoForm.porcentajeMerma) || 0,
      activo: true,
    };

    const existingRec = db.recetas.find((r) => r.platoId === platoId);
    const nuevaReceta: Receta = {
      id: existingRec?.id || dataService.generateId('rec'),
      platoId,
      rendimientoRaciones: 1,
      tiempoPreparacionMin: Number(platoForm.tiempoPreparacionMin) || 30,
      instrucciones: platoForm.instrucciones.trim(),
      ingredientes: platoForm.ingredientes,
    };

    onUpdateDb((prev) => ({
      ...prev,
      categoriasPlato: (prev.categoriasPlato || DEFAULT_CATEGORIAS).some(
        (c) => c.toLowerCase() === nuevoPlato.categoria.toLowerCase()
      )
        ? prev.categoriasPlato
        : [...(prev.categoriasPlato || DEFAULT_CATEGORIAS), nuevoPlato.categoria],
      platos: editingPlatoId
        ? prev.platos.map((p) => (p.id === editingPlatoId ? nuevoPlato : p))
        : [nuevoPlato, ...prev.platos],
      recetas: existingRec
        ? prev.recetas.map((r) => (r.id === existingRec.id ? nuevaReceta : r))
        : [nuevaReceta, ...prev.recetas],
    }));
    setOpenCategories((prev) => ({ ...prev, [nuevoPlato.categoria]: true }));
    setCalcPlatoId(platoId);
    setModalOpen(false);
  };

  const handleSaveMenu = (e: React.FormEvent) => {
    e.preventDefault();
    const codigo = menuForm.codigo.trim().toUpperCase();
    const nombre = menuForm.nombre.trim();
    if (!codigo || !nombre) {
      setMenuError('Código y nombre del menú son obligatorios.');
      return;
    }
    if (menuForm.platoIds.length === 0) {
      setMenuError('Debes seleccionar al menos una ficha o plato para el menú.');
      return;
    }
    const dup = db.menusCompuestos.some(
      (m) =>
        (m.codigo.toUpperCase() === codigo || m.nombre.toLowerCase() === nombre.toLowerCase()) &&
        m.id !== editingMenuId
    );
    if (dup) {
      setMenuError('Ya existe un menú con ese código o nombre.');
      return;
    }

    const id = editingMenuId || dataService.generateId('men');
    const nuevoMenu: MenuCompuesto = {
      id,
      codigo,
      nombre,
      tipoServicio: menuForm.tipoServicio,
      segmentoObjetivo: menuForm.segmentoObjetivo,
      platoIds: menuForm.platoIds,
      margenObjetivoPct: Number(menuForm.margenObjetivoPct) || 28,
      costoIndirectoRacion: Number(menuForm.costoIndirectoRacion) || 0,
      descripcion: menuForm.descripcion.trim(),
    };

    onUpdateDb((prev) => ({
      ...prev,
      menusCompuestos: editingMenuId
        ? prev.menusCompuestos.map((m) => (m.id === editingMenuId ? nuevoMenu : m))
        : [nuevoMenu, ...prev.menusCompuestos],
    }));

    setCalcModo('menu');
    setCalcMenuId(id);
    setCalcIndirecto(nuevoMenu.costoIndirectoRacion);
    setCalcMargenObjetivo(nuevoMenu.margenObjetivoPct);
    setActiveTab('calculadora');
    setMenuModalOpen(false);
  };

  const handleSaveCiclo = (e: React.FormEvent) => {
    e.preventDefault();
    const semana = Math.ceil(cicloForm.diaCiclo / 7);
    onUpdateDb((prev) => {
      if (editingCiclo) {
        return {
          ...prev,
          ciclosMenu: prev.ciclosMenu.map((c) =>
            c.id === editingCiclo.id
              ? {
                  ...c,
                  diaCiclo: Number(cicloForm.diaCiclo),
                  semana,
                  tipoServicio: cicloForm.tipoServicio,
                  platoId: cicloForm.platoId,
                }
              : c
          ),
        };
      }
      const existing = prev.ciclosMenu.find(
        (c) =>
          c.contratoId === cicloForm.contratoId &&
          c.diaCiclo === Number(cicloForm.diaCiclo) &&
          c.tipoServicio === cicloForm.tipoServicio
      );
      if (existing) {
        return {
          ...prev,
          ciclosMenu: prev.ciclosMenu.map((c) =>
            c.id === existing.id ? { ...c, platoId: cicloForm.platoId } : c
          ),
        };
      }
      return {
        ...prev,
        ciclosMenu: [
          ...prev.ciclosMenu,
          {
            id: dataService.generateId('cic'),
            contratoId: cicloForm.contratoId,
            semana,
            diaCiclo: Number(cicloForm.diaCiclo),
            tipoServicio: cicloForm.tipoServicio,
            platoId: cicloForm.platoId,
          },
        ],
      };
    });
    setCicloModalOpen(false);
  };

  const columns: ColumnDef<PlatoRow>[] = [
    {
      key: 'plato',
      header: 'Plato y ficha técnica',
      sortValue: (r) => r.plato.nombre,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">
            <span className="font-mono-num text-xs text-slate-500 mr-1.5">{r.plato.codigo}</span>
            {r.plato.nombre}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {r.receta?.ingredientes.length || 0} ingredientes · {r.receta?.tiempoPreparacionMin || 0} min
          </p>
        </div>
      ),
    },
    {
      key: 'servicio',
      header: 'Servicio / Cat.',
      sortValue: (r) => r.plato.tipoServicio,
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{r.plato.tipoServicio}</p>
          <p className="text-slate-500">{r.plato.categoria}</p>
        </div>
      ),
    },
    {
      key: 'merma',
      header: 'Merma est.',
      align: 'right',
      sortValue: (r) => r.plato.porcentajeMerma,
      render: (r) => <span className="font-mono-num">{r.plato.porcentajeMerma}%</span>,
    },
    {
      key: 'costoBase',
      header: 'Costo insumos',
      align: 'right',
      sortValue: (r) => r.costoBase,
      render: (r) => <span className="font-mono-num">{formatCurrency(r.costoBase)}</span>,
    },
    {
      key: 'costoPlato',
      header: 'Costo plato (c/merma)',
      align: 'right',
      sortValue: (r) => r.costoPlato,
      render: (r) => (
        <span className="font-mono-num font-semibold text-slate-900">
          {formatCurrency(r.costoPlato)}
        </span>
      ),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => loadPlatoInCalculator(r.plato)}
            className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 whitespace-nowrap"
            title="Abrir en calculadora de costeo"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Costear</span>
          </button>
          <button
            type="button"
            onClick={() => openEditPlato(r)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label={`Editar ${r.plato.nombre}`}
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeletePlato(r.plato)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
            aria-label={`Eliminar ${r.plato.nombre}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const cicloDiasSemana = useMemo(() => {
    const startDia = (selectedSemana - 1) * 7 + 1;
    const endDia = selectedSemana * 7;
    const items = db.ciclosMenu.filter(
      (c) =>
        c.contratoId === selectedContratoId &&
        c.diaCiclo >= startDia &&
        c.diaCiclo <= endDia
    );
    const days = [];
    for (let d = startDia; d <= endDia; d++) {
      days.push({
        dia: d,
        servicios: items.filter((i) => i.diaCiclo === d),
      });
    }
    return days;
  }, [db.ciclosMenu, selectedContratoId, selectedSemana]);

  const casinoList = sedes && sedes.length > 0 ? sedes : db.sedes;
  const currentCasino =
    casinoList.find((s) => s.id === activeCasinoId) || casinoList[0];

  return (
    <div className="space-y-5">
      {/* Barra de Base de Datos de Menús por Casino */}
      {casinoList.length > 0 && onSelectCasino && (
        <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-teal-950 truncate">
                Base de datos de menús y recetas: {currentCasino?.nombre || 'Casino'}
              </p>
              <p className="text-[11px] text-teal-800/80">
                {db.platos.length} platos · {categoriasDisponibles.length} categorías ·{' '}
                {db.menusCompuestos.length} menús armados independientes para esta sede
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Cambiar base de datos de casino en menús"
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

      {/* Encabezado Calculadora de Recetas & Costeo de Menús (siguiendo referencia visual) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-amber-700">
            COSTEO DE RECETAS Y FICHAS TÉCNICAS
          </p>
          <div className="flex items-center gap-2.5 mt-1">
            <ChefHat className="w-6 h-6 text-amber-700 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
              Calculadora de Recetas y Costeo de Menús
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Costea cada plato o menú completo a partir de las materias primas del maestro. El costo total alimenta automáticamente el análisis de rentabilidad y contratos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNewCatName('');
              setCatError('');
              setCatModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Layers className="w-4 h-4 text-teal-700" />
            <span>+ Nueva categoría</span>
          </button>
          <button
            type="button"
            onClick={openNewMenu}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-medium text-amber-900 bg-amber-50/70 border border-amber-300 rounded-lg hover:bg-amber-100/70 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-amber-700" />
            <span>+ Crear Nuevo Menú</span>
          </button>
          <button
            type="button"
            onClick={() => openNewPlato()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Crear Nueva Ficha / Receta</span>
          </button>
        </div>
      </section>

      {/* Navegación por sub-pestañas */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('calculadora')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'calculadora'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Calculadora de costeo y menús
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recetas')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'recetas'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Categorías y platos ({db.platos.length} · {categoriasDisponibles.length} cat.)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ciclo')}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'ciclo'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Menú cíclico (14 días)
          </button>
        </div>

        {activeTab === 'ciclo' && (
          <button
            type="button"
            onClick={() => {
              setEditingCiclo(null);
              setCicloForm({
                contratoId: selectedContratoId,
                diaCiclo: (selectedSemana - 1) * 7 + 1,
                tipoServicio: 'Almuerzo',
                platoId: db.platos[0]?.id || '',
              });
              setCicloModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Asignar plato al ciclo</span>
          </button>
        )}
      </div>

      {/* TAB 1: CALCULADORA DE COSTEO Y MENÚS */}
      {activeTab === 'calculadora' && (
        <div className="space-y-5">
          {/* Panel interactivo de simulación */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => {
                    setCalcModo('ficha');
                    setCalcMermaOverride(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    calcModo === 'ficha'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Costear Ficha / Plato
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalcModo('menu');
                    setCalcMermaOverride(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    calcModo === 'menu'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Costear Menú Armado
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500 mr-1">Lote rápido:</span>
                {[1, 50, 150, 300].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setCalcRaciones(qty)}
                    className={`px-2.5 py-1 rounded-md border font-mono-num transition-colors ${
                      calcRaciones === qty
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {qty} rac.
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {calcModo === 'ficha' ? 'Ficha / Plato a costear' : 'Menú armado a costear'}
                </label>
                {calcModo === 'ficha' ? (
                  <select
                    value={calcPlatoId}
                    onChange={(e) => {
                      setCalcPlatoId(e.target.value);
                      setCalcMermaOverride(null);
                    }}
                    className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {categoriasDisponibles.map((cat) => {
                      const items = db.platos.filter(
                        (p) => p.categoria.toLowerCase() === cat.toLowerCase()
                      );
                      if (items.length === 0) return null;
                      return (
                        <optgroup key={cat} label={cat}>
                          {items.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.codigo} — {p.nombre} ({p.tipoServicio})
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                ) : (
                  <select
                    value={calcMenuId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setCalcMenuId(id);
                      const found = db.menusCompuestos.find((m) => m.id === id);
                      if (found) {
                        setCalcIndirecto(found.costoIndirectoRacion);
                        setCalcMargenObjetivo(found.margenObjetivoPct);
                      }
                      setCalcMermaOverride(null);
                    }}
                    className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {db.menusCompuestos.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.codigo} — {m.nombre}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Raciones lote
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={calcRaciones}
                  onChange={(e) => setCalcRaciones(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  % Merma simulación
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={calcMermaOverride ?? calcResultado.mermaAplicada}
                  onChange={(e) => setCalcMermaOverride(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Indirecto / ración
                </label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={calcIndirecto}
                  onChange={(e) => setCalcIndirecto(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Margen objetivo (%)
                </label>
                <input
                  type="number"
                  min={5}
                  max={80}
                  step={1}
                  value={calcMargenObjetivo}
                  onChange={(e) => setCalcMargenObjetivo(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[40px] text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
            </div>

            {/* Comparación contra contrato */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                <span>Platos incluidos:</span>
                {calcResultado.platosEvaluados.map((p) => (
                  <span
                    key={p.id}
                    className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-800 font-medium"
                  >
                    {p.codigo} · {p.nombre}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="text-xs text-slate-500 whitespace-nowrap">
                  Comparar tarifa contrato:
                </label>
                <select
                  value={calcContratoId}
                  onChange={(e) => setCalcContratoId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {db.contratos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 4 Resultados financieros en vivo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Costo insumos / ración</p>
                <p className="text-xl font-bold font-mono-num text-slate-900 mt-1">
                  {formatCurrency(calcResultado.costoBase)}
                </p>
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  + Merma ({formatNumber(calcResultado.mermaAplicada, 1)}%):{' '}
                  {formatCurrency(calcResultado.costoMerma)}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Costo plato + indirecto / ración</p>
                <p className="text-xl font-bold font-mono-num text-slate-900 mt-1">
                  {formatCurrency(calcResultado.costoPorRacion)}
                </p>
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  Plato {formatCurrency(calcResultado.costoPlato)} + Ind.{' '}
                  {formatCurrency(calcIndirecto)}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-teal-50/60 border border-teal-200">
                <p className="text-xs text-teal-800">
                  Costo total lote ({formatNumber(calcResultado.racionesSeguras)} rac.)
                </p>
                <p className="text-xl font-bold font-mono-num text-teal-900 mt-1">
                  {formatCurrency(calcResultado.costoTotalLote)}
                </p>
                <p className="text-xs text-teal-700 font-mono-num mt-0.5">
                  Solo materias primas: {formatCurrency(calcResultado.costoBaseLote)}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-amber-50/60 border border-amber-200">
                <p className="text-xs text-amber-900">
                  Tarifa sugerida ({calcMargenObjetivo}% margen)
                </p>
                <p className="text-xl font-bold font-mono-num text-amber-950 mt-1">
                  {formatCurrency(calcResultado.tarifaSugerida)}
                </p>
                <p className="text-xs text-amber-900 font-mono-num mt-0.5">
                  {calcResultado.tarifaContrato > 0
                    ? `Tarifa ${calcResultado.servicioRef}: ${formatCurrency(calcResultado.tarifaContrato)} (${formatPercent(calcResultado.margenContratoPct)} mg)`
                    : `Sin tarifario ${calcResultado.servicioRef} en contrato`}
                </p>
              </div>
            </div>
          </div>

          {/* Tabla explosión de materias primas */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Explosión de insumos y costos del maestro ({calcResultado.ingredientesDetalle.length} materias primas)
                </h3>
                <p className="text-xs text-slate-500">
                  Cantidades escaladas a {formatNumber(calcResultado.racionesSeguras)} raciones con verificación de stock disponible
                </p>
              </div>
              {calcModo === 'ficha' && calcResultado.selectedPlato && (
                <button
                  type="button"
                  onClick={() => {
                    const p = calcResultado.selectedPlato!;
                    openEditPlato({
                      plato: p,
                      receta: recetasMap.get(p.id),
                      costoBase: calcResultado.costoBase,
                      costoMerma: calcResultado.costoMerma,
                      costoPlato: calcResultado.costoPlato,
                    });
                  }}
                  className="text-xs font-medium text-teal-700 hover:underline self-start sm:self-auto whitespace-nowrap"
                >
                  Editar ficha técnica
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Insumo del maestro</th>
                    <th className="px-3 py-2.5 font-medium text-right">Precio unit.</th>
                    <th className="px-3 py-2.5 font-medium text-right">Dosis / rac.</th>
                    <th className="px-3 py-2.5 font-medium text-right">Req. lote</th>
                    <th className="px-3 py-2.5 font-medium text-right">Costo / rac.</th>
                    <th className="px-3 py-2.5 font-medium text-right">Costo lote</th>
                    <th className="px-3 py-2.5 font-medium text-right">Incid.</th>
                    <th className="px-4 py-2.5 font-medium text-right">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {calcResultado.ingredientesDetalle.map((item) => (
                    <tr key={item.insumo.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{item.insumo.nombre}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.insumo.codigo} · {item.platosOrigen.join(', ')}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num">
                        {formatCurrency(item.insumo.precioUnitario)}/{item.insumo.unidad}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num">
                        {formatNumber(item.gramajePorRacion, item.unidadReceta === 'un' ? 2 : 0)}{' '}
                        {item.unidadReceta}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-medium text-slate-900">
                        {formatNumber(item.cantidadLote, 2)} {item.insumo.unidad}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num">
                        {formatCurrency(item.costoRacion)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-medium">
                        {formatCurrency(item.costoLote)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-slate-600">
                        {formatPercent(item.incidenciaPct)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <StatusLabel
                          label={
                            item.stockSuficiente
                              ? `${formatNumber(item.insumo.stockActual, 1)} ${item.insumo.unidad}`
                              : `Falta (${formatNumber(item.insumo.stockActual, 1)})`
                          }
                          tone={item.stockSuficiente ? 'success' : 'danger'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Catálogo de Menús Armados */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Catálogo de menús armados ({menusCatalogo.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Combinaciones de fichas técnicas listas para costear y cotizar por segmento
                </p>
              </div>
              <button
                type="button"
                onClick={openNewMenu}
                className="text-xs font-medium text-amber-800 hover:underline whitespace-nowrap"
              >
                + Nuevo menú
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {menusCatalogo.map(({ menu, platosNombres, costoPlatos, costoPorRacion, precioSugerido }) => (
                <div
                  key={menu.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono-num text-slate-500">
                          {menu.codigo} · {menu.tipoServicio} · {menu.segmentoObjetivo}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                          {menu.nombre}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditMenu(menu)}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                          aria-label={`Editar ${menu.nombre}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteMenu(menu)}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                          aria-label={`Eliminar ${menu.nombre}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5">
                      Platos: {platosNombres.join(' + ')}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-mono-num space-x-3">
                      <span className="text-slate-600">
                        Directo: <strong>{formatCurrency(costoPlatos)}</strong>
                      </span>
                      <span className="text-slate-900">
                        Total/rac: <strong>{formatCurrency(costoPorRacion)}</strong>
                      </span>
                      <span className="text-teal-800">
                        Sugerido ({menu.margenObjetivoPct}%):{' '}
                        <strong>{formatCurrency(precioSugerido)}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadMenuInCalculator(menu)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 rounded-md hover:bg-teal-100 whitespace-nowrap"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>Simular</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORÍAS Y MENÚS DESPLEGABLES */}
      {activeTab === 'recetas' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar plato por código, nombre o categoría..."
                  className="w-full pl-9 pr-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={categoriaFilter}
                  onChange={(e) => setCategoriaFilter(e.target.value)}
                  className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Todas">Todas las categorías ({categoriasDisponibles.length})</option>
                  {categoriasDisponibles.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  value={servicioFilter}
                  onChange={(e) => setServicioFilter(e.target.value)}
                  className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Todos">Todos los servicios</option>
                  {SERVICIOS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>Menús desplegables por categoría:</span>
                <button
                  type="button"
                  onClick={() => setAllCategoriesOpen(true)}
                  className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 rounded-md hover:bg-teal-100 whitespace-nowrap"
                >
                  Expandir todas
                </button>
                <button
                  type="button"
                  onClick={() => setAllCategoriesOpen(false)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 whitespace-nowrap"
                >
                  Colapsar todas
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewCatName('');
                  setCatError('');
                  setCatModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Abrir nueva categoría</span>
              </button>
            </div>
          </div>

          {categoriasAgrupadas.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No se encontraron platos para los filtros aplicados.
            </div>
          ) : (
            <div className="space-y-3">
              {categoriasAgrupadas.map(({ categoria, rows, promedioCosto }) => {
                const isSearching = Boolean(search.trim()) || categoriaFilter !== 'Todas' || servicioFilter !== 'Todos';
                const isOpen = isSearching ? true : Boolean(openCategories[categoria]);
                return (
                  <div
                    key={categoria}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleCategory(categoria)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleCategory(categoria);
                        }
                      }}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 hover:bg-slate-100/70 transition-colors cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-600 shrink-0" />
                        )}
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {categoria}
                        </h3>
                        <StatusLabel
                          label={`${rows.length} ${rows.length === 1 ? 'plato' : 'platos'}`}
                          tone={rows.length > 0 ? 'accent' : 'neutral'}
                        />
                        {rows.length > 0 && (
                          <span className="hidden sm:inline text-xs font-mono-num text-slate-500">
                            Prom. costo: {formatCurrency(promedioCosto)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openNewPlato(categoria);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Agregar plato</span>
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-200">
                        {rows.length === 0 ? (
                          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                            <span>
                              Categoría <strong>{categoria}</strong> abierta y lista para registrar fichas técnicas.
                            </span>
                            <button
                              type="button"
                              onClick={() => openNewPlato(categoria)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 rounded-md hover:bg-teal-100 self-start sm:self-auto whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Crear primer plato en {categoria}</span>
                            </button>
                          </div>
                        ) : (
                          <DataTable
                            data={rows}
                            columns={columns}
                            keyExtractor={(r) => r.plato.id}
                            defaultSortKey="plato"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MENÚ CÍCLICO */}
      {activeTab === 'ciclo' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {db.contratos.length === 0 ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Este casino aún no tiene contratos vinculados. Crea un contrato para esta sede en el módulo Contratos para asignar su menú cíclico.
              </p>
            ) : (
              <select
                value={selectedContratoId}
                onChange={(e) => setSelectedContratoId(e.target.value)}
                className="px-3 py-2 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-white"
              >
                {db.contratos.map((c) => {
                  const cl = db.clientes.find((x) => x.id === c.clienteId);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.codigo} — {cl?.razonSocial}
                    </option>
                  );
                })}
              </select>
            )}

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {[1, 2].map((sem) => (
                <button
                  key={sem}
                  type="button"
                  onClick={() => setSelectedSemana(sem)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedSemana === sem
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semana {sem} (Días {(sem - 1) * 7 + 1}–{sem * 7})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {cicloDiasSemana.map((day) => (
              <div
                key={day.dia}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Día {day.dia} del ciclo
                  </h3>
                  <StatusLabel label={`${day.servicios.length} servicios`} tone="neutral" />
                </div>
                {day.servicios.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">Sin servicios programados.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {day.servicios.map((item) => {
                      const plato = platosMap.get(item.platoId);
                      const receta = recetasMap.get(item.platoId);
                      const { costoPlato } = plato
                        ? calcularCostoPlato(plato, receta, insumosMap)
                        : { costoPlato: 0 };
                      return (
                        <div
                          key={item.id}
                          className="py-2 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-teal-800">
                              {item.tipoServicio}
                            </p>
                            <p className="text-xs text-slate-800 truncate">
                              {plato?.nombre || '—'}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono-num">
                              Costo estándar: {formatCurrency(costoPlato)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCiclo(item);
                              setCicloForm({
                                contratoId: item.contratoId,
                                diaCiclo: item.diaCiclo,
                                tipoServicio: item.tipoServicio,
                                platoId: item.platoId,
                              });
                              setCicloModalOpen(true);
                            }}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 shrink-0"
                            aria-label="Cambiar plato del ciclo"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Plato y Receta */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlatoId ? 'Editar ficha técnica y receta' : 'Nueva ficha técnica / receta'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSavePlato} className="space-y-4">
          {formError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código *</label>
              <input
                type="text"
                required
                value={platoForm.codigo}
                onChange={(e) => setPlatoForm({ ...platoForm, codigo: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre del plato *
              </label>
              <input
                type="text"
                required
                value={platoForm.nombre}
                onChange={(e) => setPlatoForm({ ...platoForm, nombre: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Servicio</label>
              <select
                value={platoForm.tipoServicio}
                onChange={(e) =>
                  setPlatoForm({
                    ...platoForm,
                    tipoServicio: e.target.value as TipoDeServicio,
                  })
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Categoría</label>
              <select
                value={platoForm.categoria}
                onChange={(e) =>
                  setPlatoForm({
                    ...platoForm,
                    categoria: e.target.value as CategoriaPlato,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {categoriasDisponibles.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">% Merma est.</label>
              <input
                type="number"
                min={0}
                max={40}
                step="0.5"
                value={platoForm.porcentajeMerma}
                onChange={(e) =>
                  setPlatoForm({ ...platoForm, porcentajeMerma: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tiempo (min)</label>
              <input
                type="number"
                min={5}
                value={platoForm.tiempoPreparacionMin}
                onChange={(e) =>
                  setPlatoForm({
                    ...platoForm,
                    tiempoPreparacionMin: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-800">
                Ingredientes por ración (g para kg, ml para L, unidad directa para un)
              </p>
              <button
                type="button"
                onClick={() =>
                  setPlatoForm((prev) => ({
                    ...prev,
                    ingredientes: [
                      ...prev.ingredientes,
                      { insumoId: db.insumos[0]?.id || '', gramajePorRacion: 100 },
                    ],
                  }))
                }
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
              >
                + Agregar ingrediente
              </button>
            </div>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {platoForm.ingredientes.map((ing, idx) => {
                const ins = insumosMap.get(ing.insumoId);
                const unidadReceta = ins?.unidad === 'kg' ? 'g' : ins?.unidad === 'L' ? 'ml' : 'un';
                const costoIng = ins
                  ? Math.round(
                      ing.gramajePorRacion *
                        (ins.unidad === 'un' ? 1 : 0.001) *
                        ins.precioUnitario
                    )
                  : 0;
                return (
                  <div key={idx} className="p-2.5 grid grid-cols-12 gap-2 items-center">
                    <select
                      value={ing.insumoId}
                      onChange={(e) => {
                        const next = [...platoForm.ingredientes];
                        next[idx] = { ...ing, insumoId: e.target.value };
                        setPlatoForm({ ...platoForm, ingredientes: next });
                      }}
                      className="col-span-6 px-2.5 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-md bg-white"
                    >
                      {db.insumos.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nombre} ({formatCurrency(i.precioUnitario)}/{i.unidad})
                        </option>
                      ))}
                    </select>
                    <div className="col-span-3 flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min={0.1}
                        value={ing.gramajePorRacion}
                        onChange={(e) => {
                          const next = [...platoForm.ingredientes];
                          next[idx] = { ...ing, gramajePorRacion: Number(e.target.value) };
                          setPlatoForm({ ...platoForm, ingredientes: next });
                        }}
                        className="w-full px-2 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-md font-mono-num"
                      />
                      <span className="text-xs text-slate-500">{unidadReceta}</span>
                    </div>
                    <span className="col-span-2 text-right text-xs font-mono-num text-slate-700">
                      {formatCurrency(costoIng)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = platoForm.ingredientes.filter((_, i) => i !== idx);
                        setPlatoForm({ ...platoForm, ingredientes: next });
                      }}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-700"
                      aria-label="Quitar ingrediente"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              Costo insumos:{' '}
              <strong className="font-mono-num">{formatCurrency(previewCost.costoBase)}</strong>
            </span>
            <span>
              Ajuste merma ({formatNumber(platoForm.porcentajeMerma, 1)}%):{' '}
              <strong className="font-mono-num">{formatCurrency(previewCost.costoMerma)}</strong>
            </span>
            <span className="text-sm text-teal-800 font-semibold">
              Costo estándar plato:{' '}
              <span className="font-mono-num">{formatCurrency(previewCost.costoPlato)}</span>
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Instrucciones de preparación
            </label>
            <textarea
              rows={2}
              value={platoForm.instrucciones}
              onChange={(e) => setPlatoForm({ ...platoForm, instrucciones: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar ficha
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Crear / Editar Menú Compuesto */}
      <Modal
        open={menuModalOpen}
        onClose={() => setMenuModalOpen(false)}
        title={editingMenuId ? 'Editar menú armado' : 'Crear nuevo menú para costeo'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveMenu} className="space-y-4">
          {menuError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {menuError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código *</label>
              <input
                type="text"
                required
                value={menuForm.codigo}
                onChange={(e) => setMenuForm({ ...menuForm, codigo: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre del menú *
              </label>
              <input
                type="text"
                required
                value={menuForm.nombre}
                onChange={(e) => setMenuForm({ ...menuForm, nombre: e.target.value })}
                placeholder="Ej. Menú Almuerzo Ejecutivo + Postre"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Servicio</label>
              <select
                value={menuForm.tipoServicio}
                onChange={(e) =>
                  setMenuForm({ ...menuForm, tipoServicio: e.target.value as TipoDeServicio })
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Segmento</label>
              <select
                value={menuForm.segmentoObjetivo}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    segmentoObjetivo: e.target.value as SegmentoCliente | 'General',
                  })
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
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Indirecto / rac.
              </label>
              <input
                type="number"
                min={0}
                step={50}
                value={menuForm.costoIndirectoRacion}
                onChange={(e) =>
                  setMenuForm({ ...menuForm, costoIndirectoRacion: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Margen obj. (%)
              </label>
              <input
                type="number"
                min={5}
                max={80}
                value={menuForm.margenObjetivoPct}
                onChange={(e) =>
                  setMenuForm({ ...menuForm, margenObjetivoPct: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-800 mb-2">
              Selecciona los platos / fichas por categoría que componen este menú *
            </p>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-60 overflow-y-auto">
              {categoriasDisponibles.map((cat) => {
                const platosCat = db.platos.filter(
                  (p) => p.categoria.toLowerCase() === cat.toLowerCase()
                );
                if (platosCat.length === 0) return null;
                return (
                  <div key={cat}>
                    <div className="px-3 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      {cat}
                    </div>
                    <div className="divide-y divide-slate-100">
                      {platosCat.map((p) => {
                        const checked = menuForm.platoIds.includes(p.id);
                        const { costoPlato } = calcularCostoPlato(p, recetasMap.get(p.id), insumosMap);
                        return (
                          <label
                            key={p.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setMenuForm((prev) => ({
                                    ...prev,
                                    platoIds: e.target.checked
                                      ? [...prev.platoIds, p.id]
                                      : prev.platoIds.filter((id) => id !== p.id),
                                  }));
                                }}
                                className="w-4 h-4 accent-teal-700 shrink-0"
                              />
                              <span className="text-xs sm:text-sm text-slate-800 truncate">
                                <span className="font-mono-num text-xs text-slate-500 mr-1.5">
                                  {p.codigo}
                                </span>
                                {p.nombre} ({p.tipoServicio})
                              </span>
                            </span>
                            <span className="text-xs font-mono-num text-slate-700 shrink-0">
                              {formatCurrency(costoPlato)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              Costo fichas:{' '}
              <strong className="font-mono-num">{formatCurrency(previewMenuCost.costoPlatos)}</strong>
            </span>
            <span>
              Costo ración total:{' '}
              <strong className="font-mono-num">{formatCurrency(previewMenuCost.costoRacion)}</strong>
            </span>
            <span className="text-sm text-teal-800 font-semibold">
              Tarifa sugerida:{' '}
              <span className="font-mono-num">{formatCurrency(previewMenuCost.precioSugerido)}</span>
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descripción</label>
            <input
              type="text"
              value={menuForm.descripcion}
              onChange={(e) => setMenuForm({ ...menuForm, descripcion: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMenuModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700"
            >
              Guardar menú
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ciclo Menu */}
      <Modal
        open={cicloModalOpen}
        onClose={() => setCicloModalOpen(false)}
        title="Asignar plato en menú cíclico"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveCiclo} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Día del ciclo (1 a 14)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              value={cicloForm.diaCiclo}
              onChange={(e) => setCicloForm({ ...cicloForm, diaCiclo: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de servicio</label>
            <select
              value={cicloForm.tipoServicio}
              onChange={(e) =>
                setCicloForm({ ...cicloForm, tipoServicio: e.target.value as TipoDeServicio })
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
            <label className="block text-xs font-medium text-slate-700 mb-1">Plato asignado</label>
            <select
              value={cicloForm.platoId}
              onChange={(e) => setCicloForm({ ...cicloForm, platoId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {db.platos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.codigo} — {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCicloModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Guardar asignación
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletePlato)}
        title="Eliminar plato"
        message={`¿Confirmas eliminar el plato ${deletePlato?.nombre || ''}?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() => {
          if (!deletePlato) return;
          onUpdateDb((prev) => ({
            ...prev,
            platos: prev.platos.filter((p) => p.id !== deletePlato.id),
            recetas: prev.recetas.filter((r) => r.platoId !== deletePlato.id),
            menusCompuestos: prev.menusCompuestos.map((m) => ({
              ...m,
              platoIds: m.platoIds.filter((id) => id !== deletePlato.id),
            })),
          }));
          setDeletePlato(null);
        }}
        onCancel={() => setDeletePlato(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteMenu)}
        title="Eliminar menú"
        message={`¿Confirmas eliminar el menú ${deleteMenu?.nombre || ''}?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() => {
          if (!deleteMenu) return;
          onUpdateDb((prev) => ({
            ...prev,
            menusCompuestos: prev.menusCompuestos.filter((m) => m.id !== deleteMenu.id),
          }));
          setDeleteMenu(null);
        }}
        onCancel={() => setDeleteMenu(null)}
      />

      {/* Modal Nueva Categoría */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Abrir nueva categoría de platos / menú"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveCategoria} className="space-y-3.5">
          {catError && (
            <div className="p-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {catError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre de la categoría *
            </label>
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Ej. Dietas blandas, Panadería, Guarniciones, Vegetariano..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <p className="text-xs text-slate-500">
            Se creará como un menú desplegable en la vista de categorías y quedará disponible en fichas técnicas y calculadora.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Abrir categoría
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
