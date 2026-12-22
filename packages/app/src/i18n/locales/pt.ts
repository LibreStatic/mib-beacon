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
      'Escolha o idioma do aplicativo. O modo do sistema segue a localidade do host. Mudanças nativas para a direção da direita para a esquerda exigem uma reinicialização confirmada.',
    languageReady: 'Preferência de idioma salva e direção do layout aplicada.',
    languageLoading: 'Carregando a preferência de idioma salva…',
    layoutDirectionRestartRequired:
      'O idioma foi salvo, mas é preciso reiniciar o aplicativo para aplicar a direção do layout.',
    layoutDirectionRestartAction: 'Reiniciar e aplicar a direção',
    layoutDirectionRestartTitle: 'Reiniciar o MIB Beacon?',
    layoutDirectionRestartDescription:
      'O aplicativo será reiniciado agora para aplicar a direção do idioma selecionado. Rascunhos não salvos podem ser perdidos.',
    layoutDirectionRestartError: 'Não foi possível reiniciar o MIB Beacon automaticamente.',
  },
};

export default catalog;
