import type { MessageCatalog } from '../types';

const catalog: MessageCatalog = {
  common: {
    greeting: 'Bonjour, {{name}} !',
    item_one: '{{count}} élément',
    item_other: '{{count}} éléments',
    item_zero: 'Aucun élément',
    item_two: '{{count}} éléments',
    item_few: '{{count}} éléments',
    item_many: '{{count}} éléments',
    escapedValue: 'Valeur : {{value}}',
  },
  settings: { language: 'Langue et région', system: 'Valeur système' },
};

export default catalog;
