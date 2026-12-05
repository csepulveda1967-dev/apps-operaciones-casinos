import React from 'react';
import { Modal } from '../ui/Modal';
import { GLOBAL_CURRENCY_CONFIG } from '../../config/currency';

interface HelpAssumptionsModalProps {
  open: boolean;
  onClose: () => void;
}

export const HelpAssumptionsModal: React.FC<HelpAssumptionsModalProps> = ({
  open,
  onClose,
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ayuda, reglas de negocio y supuestos operativos"
      subtitle="Documentación transparente de fórmulas, criterios por defecto y modelo de datos"
      maxWidthClass="max-w-3xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
        >
          Entendido
        </button>
      }
    >
      <div className="space-y-6 text-sm text-slate-700 leading-relaxed">
        <section>
          <h3 className="text-sm font-semibold text-slate-900 mb-2">
            1. Fórmulas financieras y de costeo aplicadas
          </h3>
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50">
            <div className="p-3">
              <p className="font-medium text-slate-900">Costo estándar de plato</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Suma de (gramaje o cantidad convertida a la unidad de compra × precio unitario del insumo) × (1 + % de merma estándar del plato).
              </p>
            </div>
            <div className="p-3">
              <p className="font-medium text-slate-900">Costo por ración</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Costo de plato + costo indirecto asignado (remuneraciones de dotación activa + energía + logística mensual de la sede prorrateados por ración producida).
              </p>
            </div>
            <div className="p-3">
              <p className="font-medium text-slate-900">Margen por ración y porcentual</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Margen = tarifa del contrato − costo por ración. Margen % = margen ÷ tarifa.
              </p>
            </div>
            <div className="p-3">
              <p className="font-medium text-slate-900">Facturación del período</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Suma de (raciones servidas por tipo de servicio × tarifa contractual) + (raciones extras facturables × tarifa) − penalidades registradas del período.
              </p>
            </div>
            <div className="p-3">
              <p className="font-medium text-slate-900">Desviación de consumo de insumos</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Desviación = (consumo real − consumo teórico) ÷ consumo teórico. Cualquier insumo que supere +5,0% genera alerta automática en Dashboard, Inventario y Costos.
              </p>
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-slate-900 mb-2">
            2. Supuestos y valores por defecto adoptados
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
            <li>
              <strong>Moneda global configurable:</strong> Configurada por defecto en{' '}
              <span className="font-mono-num font-medium text-slate-900">
                {GLOBAL_CURRENCY_CONFIG.code} ({GLOBAL_CURRENCY_CONFIG.label})
              </span>{' '}
              con formato local y separador de miles en la constante global{' '}
              <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">GLOBAL_CURRENCY_CONFIG</code>.
            </li>
            <li>
              <strong>Conversión de unidades en recetas:</strong> Los insumos comprados en{' '}
              <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">kg</code> o{' '}
              <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">L</code> se dosifican en recetas en{' '}
              gramos (<code className="text-xs bg-slate-100 px-1 py-0.5 rounded">g</code>) o mililitros (
              <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">ml</code>) dividiendo por 1.000; los insumos en unidades (
              <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">un</code>) se descuentan 1 a 1.
            </li>
            <li>
              <strong>Vigencia de contratos:</strong> Se considera <em>Vencido</em> cuando la fecha de término es anterior a hoy; <em>Por vencer</em> cuando restan 45 días o menos; y <em>Vigente</em> cuando restan más de 45 días.
            </li>
            <li>
              <strong>Clasificación de platos (Ingeniería de Menú):</strong> <em>Estrella</em> si margen % ≥ 28% y volumen ≥ promedio de platos; <em>Margen Bajo</em> si margen % &lt; 22% o margen negativo; <em>Rentable</em> para el resto con margen saludable.
            </li>
            <li>
              <strong>Órdenes de compra sugeridas:</strong> Proyectan la demanda de los próximos 7 días a partir del ritmo reciente de producción + recetas estándar, sumando el stock mínimo de seguridad menos el stock actual.
            </li>
            <li>
              <strong>Persistencia y arquitectura:</strong> Toda la operación persiste en{' '}
              <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">localStorage</code> a través de una capa de servicios desacoplada (<code className="text-xs bg-slate-100 px-1 py-0.5 rounded">dataService</code>) preparada para conectarse a Firebase o Supabase sin reescribir las pantallas.
            </li>
          </ul>
        </section>
      </div>
    </Modal>
  );
};
