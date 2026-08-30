import type { MessageCatalog } from '../types';

const catalog: MessageCatalog = {
  common: {
    greeting: 'Hello, {{name}}!',
    item_one: '{{count}} item',
    item_other: '{{count}} items',
    item_zero: 'No items',
    item_two: '{{count}} items',
    item_few: '{{count}} items',
    item_many: '{{count}} items',
    escapedValue: 'Value: {{value}}',
  },
  settings: { language: 'Language & region', system: 'System default' },
};

export default catalog;
