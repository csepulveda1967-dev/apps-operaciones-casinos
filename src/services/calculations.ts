import {
  AlertaOperativa,
  AppDatabase,
  ClasificacionRentabilidad,
  Contrato,
  Empleado,
  EstadoContrato,
  Insumo,
  Liquidacion,
  Plato,
  Receta,
  Sede,
  Tarifario,
  TipoDeServicio,
} from '../types/domain';

export function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMonthISO(dateISO: string = getLocalTodayISO()): string {
  return dateISO.slice(0, 7);
}

export function shiftDaysISO(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const t2 = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function calcularEstadoContrato(
  fechaFin: string,
  refISO: string = getLocalTodayISO()
): EstadoContrato {
  const dias = diffDaysISO(refISO, fechaFin);
  if (dias < 0) return 'Vencido';
  if (dias <= 45) return 'Por vencer';
  return 'Vigente';
}

/**
 * Regla de negocio:
 * Costo de plato = suma de (gramaje de insumo × precio unitario) ajustado por porcentaje de merma.
 * Nota: insumos en kg usan gramaje en gramos (/1000); en L usan ml (/1000); en un usan unidades directas.
 */
export function calcularCostoPlato(
  plato: Plato,
  receta: Receta | undefined,
  insumosMap: Map<string, Insumo>
): { costoBase: number; costoMerma: number; costoPlato: number } {
  if (!receta) {
    return { costoBase: 0, costoMerma: 0, costoPlato: 0 };
  }
  let costoBase = 0;
  for (const ing of receta.ingredientes) {
    const insumo = insumosMap.get(ing.insumoId);
    if (!insumo) continue;
    const factorConversion = insumo.unidad === 'un' ? 1 : 0.001;
    costoBase += ing.gramajePorRacion * factorConversion * insumo.precioUnitario;
  }
  const factorMerma = Math.max(0, plato.porcentajeMerma) / 100;
  const costoMerma = costoBase * factorMerma;
  const costoPlato = costoBase + costoMerma;
  return {
    costoBase: Math.round(costoBase),
    costoMerma: Math.round(costoMerma),
    costoPlato: Math.round(costoPlato),
  };
}

/**
 * Calcula costo indirecto prorrateado por ración en una sede:
 * (Costo dotación mensual + energía mensual + logística mensual) / raciones producidas mensuales.
 */
export function calcularCostoIndirectoPorRacionSede(
  sede: Sede | undefined,
  empleados: Empleado[],
  racionesProducidasMes: number
): number {
  if (!sede) return 950; // respaldo estándar si no hay sede asignada
  const costoPersonalMes = empleados
    .filter((e) => e.sedeId === sede.id && e.activo)
    .reduce((acc, e) => acc + e.sueldoBaseMensual, 0);
  const costoFijoIndirecto =
    costoPersonalMes + sede.costoEnergiaMensual + sede.costoLogisticaMensual;
  const divisor = Math.max(racionesProducidasMes, sede.capacidadComedor * 20, 1200);
  return Math.round(costoFijoIndirecto / divisor);
}

/**
 * Regla de negocio:
 * Costo por ración = costo de plato + costo indirecto asignado.
 */
export function calcularCostoPorRacion(
  costoPlato: number,
  costoIndirectoAsignado: number
): number {
  return Math.round(costoPlato + costoIndirectoAsignado);
}

/**
 * Regla de negocio:
 * Margen por ración = tarifa del contrato - costo por ración;
 * Margen porcentual = margen / tarifa.
 */
export function calcularMargenRacion(
  tarifa: number,
  costoPorRacion: number
): { margen: number; margenPct: number } {
  const margen = tarifa - costoPorRacion;
  const margenPct = tarifa > 0 ? margen / tarifa : 0;
  return { margen: Math.round(margen), margenPct };
}

/**
 * Regla de negocio:
 * Desviación de consumo = (consumo real - consumo teórico) / consumo teórico;
 * Genera alerta si supera el 5 %.
 */
export function calcularDesviacionConsumo(
  consumoReal: number,
  consumoTeorico: number
): { desviacion: number; alertaSupera5Pct: boolean } {
  if (consumoTeorico <= 0) {
    return { desviacion: 0, alertaSupera5Pct: false };
  }
  const desviacion = (consumoReal - consumoTeorico) / consumoTeorico;
  return {
    desviacion,
    alertaSupera5Pct: desviacion > 0.05,
  };
}

/**
 * Regla de negocio:
 * Facturación del período = suma(raciones servidas por tipo de servicio × tarifa)
 *                         + extras facturables - penalidades.
 */
export function calcularFacturacionPeriodo(
  contratoId: string,
  periodoYYYYMM: string,
  db: AppDatabase
): {
  totalRacionesServidas: number;
  totalExtrasFacturables: number;
  subtotalServicios: number;
  subtotalExtras: number;
  totalPenalidades: number;
  montoTotal: number;
  desglosePorServicio: Array<{
    tipoServicio: TipoDeServicio;
    servidas: number;
    extras: number;
    tarifa: number;
    subtotal: number;
  }>;
} {
  const tarifariosContrato = db.tarifarios.filter((t) => t.contratoId === contratoId);
  const tarifaMap = new Map<TipoDeServicio, number>();
  for (const t of tarifariosContrato) {
    tarifaMap.set(t.tipoServicio, t.tarifaRacion);
  }

  const registros = db.racionesServidas.filter(
    (r) => r.contratoId === contratoId && r.fecha.startsWith(periodoYYYYMM)
  );

  const grouped = new Map<TipoDeServicio, { servidas: number; extras: number }>();
  for (const r of registros) {
    const prev = grouped.get(r.tipoServicio) || { servidas: 0, extras: 0 };
    prev.servidas += r.racionesServidas;
    prev.extras += r.racionesExtra;
    grouped.set(r.tipoServicio, prev);
  }

  const desglosePorServicio: Array<{
    tipoServicio: TipoDeServicio;
    servidas: number;
    extras: number;
    tarifa: number;
    subtotal: number;
  }> = [];

  let totalRacionesServidas = 0;
  let totalExtrasFacturables = 0;
  let subtotalServicios = 0;
  let subtotalExtras = 0;

  for (const [tipoServicio, counts] of grouped.entries()) {
    const tarifa = tarifaMap.get(tipoServicio) ?? 0;
    const subServ = counts.servidas * tarifa;
    const subExt = counts.extras * tarifa;
    totalRacionesServidas += counts.servidas;
    totalExtrasFacturables += counts.extras;
    subtotalServicios += subServ;
    subtotalExtras += subExt;
    desglosePorServicio.push({
      tipoServicio,
      servidas: counts.servidas,
      extras: counts.extras,
      tarifa,
      subtotal: subServ + subExt,
    });
  }

  const totalPenalidades = db.penalidades
    .filter((p) => p.contratoId === contratoId && p.periodo === periodoYYYYMM)
    .reduce((acc, p) => acc + p.monto, 0);

  const montoTotal = Math.max(0, subtotalServicios + subtotalExtras - totalPenalidades);

  return {
    totalRacionesServidas,
    totalExtrasFacturables,
    subtotalServicios: Math.round(subtotalServicios),
    subtotalExtras: Math.round(subtotalExtras),
    totalPenalidades: Math.round(totalPenalidades),
    montoTotal: Math.round(montoTotal),
    desglosePorServicio,
  };
}

export interface AnalisisPlato {
  plato: Plato;
  costoBase: number;
  costoMerma: number;
  costoPlato: number;
  costoIndirecto: number;
  costoPorRacion: number;
  tarifaReferencia: number;
  margen: number;
  margenPct: number;
  racionesProducidasMes: number;
  clasificacion: ClasificacionRentabilidad;
}

export function analizarRentabilidadPlatos(
  db: AppDatabase,
  periodoYYYYMM: string = getLocalMonthISO()
): AnalisisPlato[] {
  const insumosMap = new Map(db.insumos.map((i) => [i.id, i]));
  const recetasMap = new Map(db.recetas.map((r) => [r.platoId, r]));

  // Tarifa promedio por tipo de servicio para comparar plato vs tarifa contractual
  const tarifaPorServicio = new Map<TipoDeServicio, number>();
  const serviceCounts = new Map<TipoDeServicio, number>();
  for (const t of db.tarifarios) {
    tarifaPorServicio.set(
      t.tipoServicio,
      (tarifaPorServicio.get(t.tipoServicio) || 0) + t.tarifaRacion
    );
    serviceCounts.set(t.tipoServicio, (serviceCounts.get(t.tipoServicio) || 0) + 1);
  }
  const avgTarifa = (tipo: TipoDeServicio): number => {
    const sum = tarifaPorServicio.get(tipo) || 0;
    const cnt = serviceCounts.get(tipo) || 1;
    return Math.round(sum / cnt) || 4500;
  };

  // Costo indirecto promedio ponderado de la empresa en el período
  const prodPeriodo = db.producciones.filter((p) => p.fecha.startsWith(periodoYYYYMM));
  const totalProdMes = prodPeriodo.reduce((acc, p) => acc + p.racionesProducidas, 0);
  const totalIndirectoMes = db.sedes.reduce((acc, s) => {
    const personal = db.empleados
      .filter((e) => e.sedeId === s.id && e.activo)
      .reduce((sum, e) => sum + e.sueldoBaseMensual, 0);
    return acc + personal + s.costoEnergiaMensual + s.costoLogisticaMensual;
  }, 0);
  const costoIndirectoGlobal = Math.round(
    totalIndirectoMes / Math.max(totalProdMes, 12000)
  );

  const prelim = db.platos.map((plato) => {
    const receta = recetasMap.get(plato.id);
    const { costoBase, costoMerma, costoPlato } = calcularCostoPlato(
      plato,
      receta,
      insumosMap
    );
    const prodsPlato = db.producciones.filter((p) => p.platoId === plato.id);
    const racionesProducidasMes = prodsPlato.reduce(
      (acc, p) => acc + p.racionesProducidas,
      0
    );
    const costoIndirecto =
      prodsPlato.length > 0
        ? Math.round(
            prodsPlato.reduce((acc, p) => acc + p.costoIndirectoAsignado, 0) /
              prodsPlato.length
          )
        : costoIndirectoGlobal;
    const costoPorRacion = calcularCostoPorRacion(costoPlato, costoIndirecto);
    const tarifaReferencia = avgTarifa(plato.tipoServicio);
    const { margen, margenPct } = calcularMargenRacion(tarifaReferencia, costoPorRacion);
    return {
      plato,
      costoBase,
      costoMerma,
      costoPlato,
      costoIndirecto,
      costoPorRacion,
      tarifaReferencia,
      margen,
      margenPct,
      racionesProducidasMes,
    };
  });

  const avgVolumen =
    prelim.reduce((acc, p) => acc + p.racionesProducidasMes, 0) /
    Math.max(prelim.length, 1);

  return prelim.map((item) => {
    let clasificacion: ClasificacionRentabilidad = 'Rentable';
    if (item.margenPct < 0.22 || item.margen <= 0) {
      clasificacion = 'Margen Bajo';
    } else if (item.margenPct >= 0.28 && item.racionesProducidasMes >= avgVolumen) {
      clasificacion = 'Estrella';
    } else {
      clasificacion = 'Rentable';
    }
    return {
      ...item,
      clasificacion,
    };
  });
}

export interface RentabilidadContrato {
  contrato: Contrato;
  clienteNombre: string;
  sedeNombre: string;
  segmento: string;
  racionesServidasMes: number;
  ingresosMes: number;
  costoDirectoMes: number;
  costoIndirectoMes: number;
  margenMes: number;
  margenPct: number;
  estadoReal: EstadoContrato;
}

export function analizarRentabilidadContratos(
  db: AppDatabase,
  periodoYYYYMM: string = getLocalMonthISO(),
  refISO: string = getLocalTodayISO()
): RentabilidadContrato[] {
  const globalInsumosMap = new Map(db.insumos.map((i) => [i.id, i]));
  const globalRecetasMap = new Map(db.recetas.map((r) => [r.platoId, r]));
  const globalPlatosMap = new Map(db.platos.map((p) => [p.id, p]));

  return db.contratos.map((contrato) => {
    const cliente = db.clientes.find((c) => c.id === contrato.clienteId);
    const sede = db.sedes.find((s) => s.id === contrato.sedeId);
    const cData = db.casinosData?.[contrato.sedeId];
    const insumosMap = cData ? new Map(cData.insumos.map((i) => [i.id, i])) : globalInsumosMap;
    const recetasMap = cData ? new Map(cData.recetas.map((r) => [r.platoId, r])) : globalRecetasMap;
    const platosMap = cData ? new Map(cData.platos.map((p) => [p.id, p])) : globalPlatosMap;

    // Si en el mes actual hay pocos días transcurridos (ej. día 4), usamos los últimos 30 días o el mes si tiene datos suficientes
    const racionesMes = db.racionesServidas.filter(
      (r) => r.contratoId === contrato.id && r.fecha.startsWith(periodoYYYYMM)
    );
    const useRolling30 = racionesMes.length < 5;
    const minDate30 = shiftDaysISO(refISO, -29);

    const racionesEval = useRolling30
      ? db.racionesServidas.filter(
          (r) => r.contratoId === contrato.id && r.fecha >= minDate30 && r.fecha <= refISO
        )
      : racionesMes;

    const prodsEval = useRolling30
      ? db.producciones.filter(
          (p) => p.contratoId === contrato.id && p.fecha >= minDate30 && p.fecha <= refISO
        )
      : db.producciones.filter(
          (p) => p.contratoId === contrato.id && p.fecha.startsWith(periodoYYYYMM)
        );

    const tarifarios = db.tarifarios.filter((t) => t.contratoId === contrato.id);
    const tarifaMap = new Map(tarifarios.map((t) => [t.tipoServicio, t.tarifaRacion]));

    let ingresosMes = 0;
    let racionesServidasMes = 0;
    for (const r of racionesEval) {
      const tarifa = tarifaMap.get(r.tipoServicio) || 0;
      ingresosMes += (r.racionesServidas + r.racionesExtra) * tarifa;
      racionesServidasMes += r.racionesServidas;
    }

    const penalidades = db.penalidades
      .filter((p) => p.contratoId === contrato.id && p.fecha >= minDate30)
      .reduce((acc, p) => acc + p.monto, 0);
    ingresosMes = Math.max(0, ingresosMes - penalidades);

    let costoDirectoMes = 0;
    let costoIndirectoMes = 0;
    for (const p of prodsEval) {
      const plato = platosMap.get(p.platoId) || globalPlatosMap.get(p.platoId);
      const receta = recetasMap.get(p.platoId) || globalRecetasMap.get(p.platoId);
      const { costoPlato } = plato
        ? calcularCostoPlato(plato, receta, insumosMap)
        : { costoPlato: 1850 };
      costoDirectoMes += costoPlato * p.racionesProducidas;
      costoIndirectoMes += p.costoIndirectoAsignado * p.racionesProducidas;
    }

    const costoTotal = costoDirectoMes + costoIndirectoMes;
    const margenMes = ingresosMes - costoTotal;
    const margenPct = ingresosMes > 0 ? margenMes / ingresosMes : 0;

    return {
      contrato,
      clienteNombre: cliente?.razonSocial || 'Cliente',
      sedeNombre: sede?.nombre || 'Sede',
      segmento: cliente?.segmento || 'Corporativo',
      racionesServidasMes,
      ingresosMes: Math.round(ingresosMes),
      costoDirectoMes: Math.round(costoDirectoMes),
      costoIndirectoMes: Math.round(costoIndirectoMes),
      margenMes: Math.round(margenMes),
      margenPct,
      estadoReal: calcularEstadoContrato(contrato.fechaFin, refISO),
    };
  });
}

export interface SugerenciaCompra {
  insumo: Insumo;
  demandaPlanificada7Dias: number;
  faltanteNeto: number;
  cantidadSugerida: number;
  costoEstimado: number;
  urgencia: 'Crítica' | 'Preventiva';
}

export function calcularSugerenciasCompra(
  db: AppDatabase,
  diasProyeccion = 7
): SugerenciaCompra[] {
  const recetasMap = new Map(db.recetas.map((r) => [r.platoId, r]));
  const platosMap = new Map(db.platos.map((p) => [p.id, p]));

  // Demanda diaria promedio por insumo calculada desde la producción reciente o comprometida
  const demandaPorInsumo = new Map<string, number>();

  // Usamos las últimas producciones de los últimos 7 días como proyección de la semana entrante
  const today = getLocalTodayISO();
  const hace7 = shiftDaysISO(today, -6);
  const prodsRecientes = db.producciones.filter((p) => p.fecha >= hace7 && p.fecha <= today);
  const factorEscala = prodsRecientes.length > 0 ? 1 : 7;

  for (const prod of prodsRecientes) {
    const plato = platosMap.get(prod.platoId);
    const receta = recetasMap.get(prod.platoId);
    if (!plato || !receta) continue;
    const mermaMult = 1 + plato.porcentajeMerma / 100;
    for (const ing of receta.ingredientes) {
      const insumo = db.insumos.find((i) => i.id === ing.insumoId);
      if (!insumo) continue;
      const factorConv = insumo.unidad === 'un' ? 1 : 0.001;
      const qty =
        prod.racionesPlanificadas * ing.gramajePorRacion * factorConv * mermaMult * factorEscala;
      demandaPorInsumo.set(insumo.id, (demandaPorInsumo.get(insumo.id) || 0) + qty);
    }
  }

  const sugerencias: SugerenciaCompra[] = [];
  for (const insumo of db.insumos) {
    const demanda7 = Math.round((demandaPorInsumo.get(insumo.id) || insumo.consumoTeoricoMes / 4) * (diasProyeccion / 7) * 10) / 10;
    const stockObjetivo = demanda7 + insumo.stockMinimo;
    const faltanteNeto = stockObjetivo - insumo.stockActual;
    if (faltanteNeto > 0 || insumo.stockActual <= insumo.stockMinimo) {
      const cantidadSugerida = Math.max(Math.ceil(faltanteNeto), Math.ceil(insumo.stockMinimo * 0.5));
      sugerencias.push({
        insumo,
        demandaPlanificada7Dias: demanda7,
        faltanteNeto: Math.max(0, Math.round(faltanteNeto * 10) / 10),
        cantidadSugerida,
        costoEstimado: Math.round(cantidadSugerida * insumo.precioUnitario),
        urgencia: insumo.stockActual <= insumo.stockMinimo ? 'Crítica' : 'Preventiva',
      });
    }
  }

  return sugerencias.sort((a, b) => {
    if (a.urgencia !== b.urgencia) return a.urgencia === 'Crítica' ? -1 : 1;
    return b.costoEstimado - a.costoEstimado;
  });
}

export function calcularAlertasActivas(
  db: AppDatabase,
  refISO: string = getLocalTodayISO()
): AlertaOperativa[] {
  const alertas: AlertaOperativa[] = [];

  // 1. Contratos vencidos o por vencer (<= 45 días) y alertas de reajuste (<= 30 días)
  for (const c of db.contratos) {
    const cliente = db.clientes.find((cl) => cl.id === c.clienteId);
    const sede = db.sedes.find((s) => s.id === c.sedeId);
    const estado = calcularEstadoContrato(c.fechaFin, refISO);
    if (estado === 'Vencido') {
      alertas.push({
        id: `al-cont-${c.id}`,
        tipo: 'Contrato',
        severidad: 'alta',
        titulo: `Contrato ${c.codigo} vencido`,
        detalle: `${cliente?.razonSocial || ''} (${sede?.nombre || ''}) venció el ${c.fechaFin}. Requiere renovación inmediata.`,
        modulo: 'contratos',
      });
    } else if (estado === 'Por vencer') {
      const dias = diffDaysISO(refISO, c.fechaFin);
      alertas.push({
        id: `al-cont-${c.id}`,
        tipo: 'Contrato',
        severidad: 'media',
        titulo: `Contrato ${c.codigo} por vencer en ${dias} días`,
        detalle: `${cliente?.razonSocial || ''} · Vigencia hasta ${c.fechaFin}.`,
        modulo: 'contratos',
      });
    }

    const diasReajuste = diffDaysISO(refISO, c.fechaProximoReajuste);
    if (diasReajuste <= 30 && diasReajuste >= -15 && estado !== 'Vencido') {
      alertas.push({
        id: `al-reaj-${c.id}`,
        tipo: 'Reajuste',
        severidad: diasReajuste <= 7 ? 'alta' : 'media',
        titulo: `Reajuste tarifario pendiente (${c.codigo})`,
        detalle: `${c.condicionReajuste} (+${c.porcentajeReajusteEstimado}%) programado para ${c.fechaProximoReajuste}.`,
        modulo: 'contratos',
      });
    }
  }

  // 2. Desviación de consumo > 5% y stock bajo mínimo (evaluando por casino si hay múltiples sedes)
  const multiSede = db.sedes.length > 1 && Boolean(db.casinosData);
  const fuentesInsumos = multiSede
    ? db.sedes.map((s) => ({
        sedeNombre: s.nombre,
        sedeId: s.id,
        insumos: db.casinosData?.[s.id]?.insumos || [],
      }))
    : [{ sedeNombre: db.sedes[0]?.nombre || '', sedeId: db.sedes[0]?.id || 'active', insumos: db.insumos }];

  for (const fuente of fuentesInsumos) {
    const prefix = multiSede ? `[${fuente.sedeNombre}] ` : '';
    for (const ins of fuente.insumos) {
      const { desviacion, alertaSupera5Pct } = calcularDesviacionConsumo(
        ins.consumoRealMes,
        ins.consumoTeoricoMes
      );
      if (alertaSupera5Pct) {
        alertas.push({
          id: `al-desv-${fuente.sedeId}-${ins.id}`,
          tipo: 'Desviación',
          severidad: desviacion > 0.12 ? 'alta' : 'media',
          titulo: `${prefix}Desviación +${(desviacion * 100).toFixed(1)}% en ${ins.nombre}`,
          detalle: `Real ${ins.consumoRealMes} ${ins.unidad} vs Teórico ${ins.consumoTeoricoMes} ${ins.unidad} (umbral 5%).`,
          modulo: 'costos',
        });
      }
      if (ins.stockActual <= ins.stockMinimo) {
        alertas.push({
          id: `al-stk-${fuente.sedeId}-${ins.id}`,
          tipo: 'Stock',
          severidad: ins.stockActual < ins.stockMinimo * 0.6 ? 'alta' : 'media',
          titulo: `${prefix}Stock crítico: ${ins.nombre}`,
          detalle: `Disponible ${ins.stockActual} ${ins.unidad} (mínimo ${ins.stockMinimo} ${ins.unidad}).`,
          modulo: 'inventario',
        });
      }
    }
  }

  // 3. Facturas vencidas
  for (const liq of db.liquidaciones) {
    if (
      liq.estado === 'Vencida' ||
      (liq.estado !== 'Pagada' && diffDaysISO(refISO, liq.fechaVencimiento) < 0)
    ) {
      const contrato = db.contratos.find((c) => c.id === liq.contratoId);
      const cliente = db.clientes.find((cl) => cl.id === contrato?.clienteId);
      alertas.push({
        id: `al-fac-${liq.id}`,
        tipo: 'Facturación',
        severidad: 'alta',
        titulo: `Factura ${liq.numeroFactura} vencida`,
        detalle: `${cliente?.razonSocial || contrato?.codigo || ''} · Venció ${liq.fechaVencimiento}.`,
        modulo: 'facturacion',
      });
    }
  }

  return alertas.sort((a, b) => (a.severidad === b.severidad ? 0 : a.severidad === 'alta' ? -1 : 1));
}

export function getAntiguedadFacturaDias(
  liq: Liquidacion,
  refISO: string = getLocalTodayISO()
): number {
  if (liq.estado === 'Pagada') return 0;
  const dias = diffDaysISO(liq.fechaVencimiento, refISO);
  return Math.max(0, dias);
}
