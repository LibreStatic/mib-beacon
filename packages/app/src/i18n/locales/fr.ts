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
      "Choisissez la langue de l'application. Le mode système suit la langue de l'hôte. Les changements natifs vers une direction de droite à gauche nécessitent un redémarrage confirmé.",
    languageReady: 'Préférence de langue enregistrée et direction appliquée.',
    languageLoading: 'Chargement de la préférence de langue enregistrée…',
    layoutDirectionRestartRequired:
      "La langue est enregistrée, mais l'application doit redémarrer pour appliquer sa direction.",
    layoutDirectionRestartAction: 'Redémarrer et appliquer la direction',
    layoutDirectionRestartTitle: 'Redémarrer MIB Beacon ?',
    layoutDirectionRestartDescription:
      "L'application va redémarrer pour appliquer la direction de la langue sélectionnée. Les brouillons non enregistrés peuvent être perdus.",
    layoutDirectionRestartError: "MIB Beacon n'a pas pu redémarrer automatiquement.",
  },
};

export default catalog;
