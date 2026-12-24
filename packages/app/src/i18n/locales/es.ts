import { settingsPagesEs } from './settings-pages-ui';
import { automationUiEs } from './automation-ui';
import { sourcesUiEs } from './sources-ui';
import type { MessageCatalog } from '../types';
import { appliance } from './appliance';
import { startup } from './startup';
import { snmp } from './snmp';
import { resolverUiEs } from './resolver-ui';
import { settingsUiEs } from './settings-ui';
import { trapsUiEs } from './traps-ui';
import { queryUiEs } from './query-ui';
import { agentsUiEs } from './agents-ui';
import { toolsUiEs } from './tools-ui';
import { mibWorkspaceUiEs } from './mib-workspace-ui';
import { shellUiEs } from './shell-ui';
import { mibs } from './mibs';

import { toolScreensUiEs } from './tool-screens-ui';
import { liveMibsUiEs } from './live-mibs-ui';
import { mibEditorUiEs } from './mib-editor-ui';
import { toolExportsUiEs } from './tool-exports-ui';
const catalog: MessageCatalog = {
  toolExports: toolExportsUiEs,
  mibEditor: mibEditorUiEs,
  liveMibs: liveMibsUiEs,
  toolScreens: toolScreensUiEs,
  appliance: appliance.es,
  startup: startup.es,
  snmp: snmp.es,
  resolverUi: resolverUiEs,
  settingsUi: settingsUiEs,
  settingsPages: settingsPagesEs,
  automationUi: automationUiEs,
  sourcesUi: sourcesUiEs,
  trapsUi: trapsUiEs,
  queryUi: queryUiEs,
  agentsUi: agentsUiEs,
  toolsUi: toolsUiEs,
  mibWorkspaceUi: mibWorkspaceUiEs,
  shellUi: shellUiEs,
  common: {
    greeting: '¡Hola, {{name}}!',
    item_one: '{{count}} elemento',
    item_other: '{{count}} elementos',
    item_zero: 'Ningún elemento',
    item_two: '{{count}} elementos',
    item_few: '{{count}} elementos',
    item_many: '{{count}} elementos',
    escapedValue: 'Valor: {{value}}',
  },
  settings: {
    language: 'Idioma y región',
    system: 'Predeterminado del sistema',
    languageDescription:
      'Elige el idioma de la aplicación. El modo del sistema sigue la configuración regional del host. Los cambios de dirección de derecha a izquierda en la aplicación nativa requieren un reinicio confirmado.',
    languageReady: 'Preferencia de idioma guardada y dirección de diseño aplicada.',
    languageLoading: 'Cargando la preferencia de idioma guardada…',
    layoutDirectionRestartRequired:
      'El idioma está guardado, pero es necesario reiniciar la aplicación para aplicar su dirección de diseño.',
    layoutDirectionRestartAction: 'Reiniciar y aplicar la dirección',
    layoutDirectionRestartTitle: '¿Reiniciar MIB Beacon?',
    layoutDirectionRestartDescription:
      'La aplicación se reiniciará ahora para aplicar la dirección del idioma seleccionado. Los borradores sin guardar podrían perderse.',
    layoutDirectionRestartError: 'MIB Beacon no pudo reiniciarse automáticamente.',
  },
  mibs: mibs.es,
  diagnostics: {
    title: 'Diagnóstico local',
    noUpload: 'SIN ENVÍO AUTOMÁTICO',
    description: 'Revisá los archivos censurados antes de crear un ZIP local. MIB Beacon nunca envía este paquete automáticamente.',
    preview: 'Previsualizar paquete',
    create: 'Crear ZIP local',
    download: 'Descargar / compartir',
    discard: 'Eliminar ZIP',
    copyTemplate: 'Copiar plantilla de reporte',
    shareTemplate: 'Compartir plantilla de reporte',
    openGuide: 'Abrir guía de reporte',
    publicWarning: 'Los reportes de GitHub y sus adjuntos son públicos. Revisá cada archivo antes de adjuntarlo.',
    include: 'Archivos a incluir',
    inspect: 'Inspeccionar contenido censurado',
    identifiers: 'Conservar identificadores, opcional (los secretos siempre se censuran)',
    preserve: 'Conservar',
    redact: 'Censurar',
    network: 'red',
    filesystem: 'sistema de archivos',
    identity: 'identidad',
    secret: 'secretos',
    command: 'comandos',
    redactions: 'Censuras',
    note: 'Nota opcional (se censura antes de exportar)',
    noPreview: 'Todavía no hay vista previa. Previsualizá el paquete para inspeccionar cada archivo.',
    previousPage: 'Página anterior',
    nextPage: 'Página siguiente',
    queued: 'En cola',
    updating: 'Procesando…',
    previewReady: 'Vista previa lista. Creá el ZIP para exportar exactamente este contenido.',
    zipReady: 'ZIP listo en este equipo',
    retention: 'El motor conserva su copia hasta que la elimines o cierres este panel, y nunca más de 24 horas.',
    uncertain: 'El paquete no se regeneró. Reintentá descargar o compartir el ZIP existente.',
    copied: 'Plantilla copiada.',
    shareUnavailable: 'Este dispositivo no permite compartir archivos.',
    sectionSystem: 'Sistema',
    sectionCapabilities: 'Capacidades',
    sectionSettings: 'Ajustes (censurados)',
    sectionDatabase: 'Resumen de la base de datos',
    sectionRuntime: 'Historial de ejecución',
    sectionLogs: 'Registros (censurados)',
  },
  monitoring: {
    title: 'Exportaciones de monitoreo',
    description: 'Generá la entrada del generador de Prometheus o YAML de Zabbix a partir de las MIB cargadas. Las credenciales y direcciones de destino nunca van en la exportación.',
    includeDescriptions: 'Incluir descripciones',
    exportName: 'Nombre de la exportación',
    interval: 'Segundos de sondeo (5–86400)',
    labels: 'Etiquetas fijas (clave=valor, separadas por comas)',
    invalidLabels: 'Etiquetas no válidas',
    oid: 'OID o nombre de un objeto cargado',
    add: 'Agregar objeto',
    import: 'Importar / resolver MIB',
    notFound: 'Ningún objeto MIB cargado coincide. Importá o resolvé una MIB primero.',
    unsupported: 'Solo se pueden exportar escalares, columnas, tablas y filas.',
    selected: 'Objetos seleccionados',
    empty: 'Todavía no hay objetos. Agregá uno por OID o nombre.',
    remove: 'Quitar',
    clear: 'Vaciar selección',
    override: 'Ajustar',
    typeAuto: 'Tipo según la MIB',
    scale: 'Factor de escala',
    help: 'Texto de ayuda',
    lookups: 'Etiquetar filas con',
    preview: 'Previsualizar archivos',
    validate: 'Validar',
    save: 'Guardar borrador',
    render: 'Generar archivos',
    download: 'Descargar / compartir',
    delete: 'Eliminar borrador',
    unsaved: 'Cambios sin guardar: no se puede generar hasta guardar el borrador.',
    acknowledge: 'Acepto las advertencias',
    ready: 'Listo',
    working: 'Procesando…',
    revision: 'Revisión',
    saved: 'Borradores guardados',
    shareUnavailable: 'Este dispositivo no permite compartir archivos.',
  },
};

export default catalog;
