import type { MessageCatalog } from '../types';

const catalog: MessageCatalog = {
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
};

export default catalog;
