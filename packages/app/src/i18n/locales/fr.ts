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
  settings: {
    language: 'Langue et région',
    system: 'Valeur système',
    languageDescription:
      "Choisissez la langue de l'application. Le mode système suit la langue de l'hôte ; l'arabe modifie aussi la direction du document sur les hôtes web.",
    languageReady: 'Préférence de langue prête.',
    languageLoading: 'Chargement de la préférence de langue enregistrée…',
  },
};

export default catalog;
