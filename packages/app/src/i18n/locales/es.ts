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
  settings: { language: 'Idioma y región', system: 'Predeterminado del sistema' },
};

export default catalog;
