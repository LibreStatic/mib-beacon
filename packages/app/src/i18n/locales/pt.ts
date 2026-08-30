import type { MessageCatalog } from '../types';

const catalog: MessageCatalog = {
  common: {
    greeting: 'Olá, {{name}}!',
    item_one: '{{count}} item',
    item_other: '{{count}} itens',
    item_zero: 'Nenhum item',
    item_two: '{{count}} itens',
    item_few: '{{count}} itens',
    item_many: '{{count}} itens',
    escapedValue: 'Valor: {{value}}',
  },
  settings: { language: 'Idioma e região', system: 'Padrão do sistema' },
};

export default catalog;
