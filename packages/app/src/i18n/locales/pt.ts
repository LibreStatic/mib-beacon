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
  settings: {
    language: 'Idioma e região',
    system: 'Padrão do sistema',
    languageDescription:
      'Escolha o idioma do aplicativo. O modo do sistema segue a localidade do host; o árabe também altera a direção do documento em hosts web.',
    languageReady: 'Preferência de idioma pronta.',
    languageLoading: 'Carregando a preferência de idioma salva…',
  },
};

export default catalog;
