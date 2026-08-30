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
      'Elige el idioma de la aplicación. El modo del sistema sigue la configuración regional del host; el árabe también cambia la dirección del documento en hosts web.',
    languageReady: 'Preferencia de idioma lista.',
    languageLoading: 'Cargando la preferencia de idioma guardada…',
  },
};

export default catalog;
