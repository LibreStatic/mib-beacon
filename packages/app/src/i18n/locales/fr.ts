import { settingsPagesFr } from './settings-pages-ui';
import { automationUiFr } from './automation-ui';
import { sourcesUiFr } from './sources-ui';
import type { MessageCatalog } from '../types';
import { appliance } from './appliance';
import { startup } from './startup';
import { snmp } from './snmp';
import { resolverUiFr } from './resolver-ui';
import { settingsUiFr } from './settings-ui';
import { trapsUiFr } from './traps-ui';
import { queryUiFr } from './query-ui';
import { agentsUiFr } from './agents-ui';
import { toolsUiFr } from './tools-ui';
import { mibWorkspaceUiFr } from './mib-workspace-ui';
import { shellUiFr } from './shell-ui';
import { mibs } from './mibs';

import { toolScreensUiFr } from './tool-screens-ui';
import { liveMibsUiFr } from './live-mibs-ui';
import { mibEditorUiFr } from './mib-editor-ui';
import { toolExportsUiFr } from './tool-exports-ui';
const catalog: MessageCatalog = {
  toolExports: toolExportsUiFr,
  mibEditor: mibEditorUiFr,
  liveMibs: liveMibsUiFr,
  toolScreens: toolScreensUiFr,
  appliance: appliance.fr,
  startup: startup.fr,
  snmp: snmp.fr,
  resolverUi: resolverUiFr,
  settingsUi: settingsUiFr,
  settingsPages: settingsPagesFr,
  automationUi: automationUiFr,
  sourcesUi: sourcesUiFr,
  trapsUi: trapsUiFr,
  queryUi: queryUiFr,
  agentsUi: agentsUiFr,
  toolsUi: toolsUiFr,
  mibWorkspaceUi: mibWorkspaceUiFr,
  shellUi: shellUiFr,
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
  mibs: mibs.fr,
  diagnostics: {
    title: 'Diagnostic local',
    noUpload: 'AUCUN ENVOI AUTOMATIQUE',
    description: 'Vérifiez les fichiers expurgés avant de créer un ZIP local. MIB Beacon n’envoie jamais ce paquet automatiquement.',
    preview: 'Prévisualiser le paquet',
    create: 'Créer le ZIP local',
    download: 'Télécharger / partager',
    discard: 'Supprimer le ZIP',
    copyTemplate: 'Copier le modèle de ticket',
    shareTemplate: 'Partager le modèle de ticket',
    openGuide: 'Ouvrir le guide de signalement',
    publicWarning: 'Les tickets GitHub et leurs pièces jointes sont publics. Vérifiez chaque fichier avant de le joindre.',
    include: 'Fichiers à inclure',
    inspect: 'Inspecter le contenu expurgé',
    identifiers: 'Conservation facultative des identifiants (les secrets sont toujours masqués)',
    preserve: 'Conserver',
    redact: 'Masquer',
    network: 'réseau',
    filesystem: 'système de fichiers',
    identity: 'identité',
    secret: 'secrets',
    command: 'commandes',
    redactions: 'Masquages',
    note: 'Note facultative (expurgée avant l’export)',
    noPreview: 'Pas encore d’aperçu. Prévisualisez le paquet pour inspecter chaque fichier.',
    previousPage: 'Page précédente',
    nextPage: 'Page suivante',
    queued: 'En file d’attente',
    updating: 'Traitement…',
    previewReady: 'Aperçu prêt. Créez le ZIP pour exporter exactement ce contenu.',
    zipReady: 'ZIP prêt en local',
    retention: 'Le moteur conserve sa copie jusqu’à sa suppression ou la fermeture de ce panneau, et jamais plus de 24 heures.',
    uncertain: 'Le paquet n’a pas été régénéré. Réessayez avec le ZIP existant.',
    copied: 'Modèle copié.',
    shareUnavailable: 'Le partage de fichiers est indisponible sur cet appareil.',
    sectionSystem: 'Système',
    sectionCapabilities: 'Fonctionnalités',
    sectionSettings: 'Réglages (expurgés)',
    sectionDatabase: 'Résumé de la base de données',
    sectionRuntime: 'Historique d’exécution',
    sectionLogs: 'Journaux (expurgés)',
  },
  monitoring: {
    title: 'Exports de supervision',
    description: 'Générez l’entrée du générateur Prometheus ou le YAML Zabbix à partir des MIB chargées. Les identifiants et adresses cibles ne figurent jamais dans l’export.',
    includeDescriptions: 'Inclure les descriptions',
    exportName: 'Nom de l’export',
    interval: 'Secondes d’interrogation (5–86400)',
    labels: 'Étiquettes fixes (clé=valeur, séparées par des virgules)',
    invalidLabels: 'Étiquettes non valides',
    oid: 'OID ou nom d’un objet chargé',
    add: 'Ajouter l’objet',
    import: 'Importer / résoudre une MIB',
    notFound: 'Aucun objet MIB chargé ne correspond. Importez ou résolvez d’abord une MIB.',
    unsupported: 'Seuls les scalaires, colonnes, tables et lignes sont exportables.',
    selected: 'Objets sélectionnés',
    empty: 'Aucune sélection. Ajoutez un objet par OID ou nom.',
    remove: 'Retirer',
    clear: 'Vider la sélection',
    override: 'Surcharger',
    typeAuto: 'Type issu de la MIB',
    scale: 'Facteur d’échelle',
    help: 'Texte d’aide',
    lookups: 'Nommer les lignes avec',
    preview: 'Prévisualiser les fichiers',
    validate: 'Valider',
    save: 'Enregistrer le brouillon',
    render: 'Générer les fichiers',
    download: 'Télécharger / partager',
    delete: 'Supprimer le brouillon',
    unsaved: 'Modifications non enregistrées : génération désactivée jusqu’à l’enregistrement.',
    acknowledge: 'Je prends acte des avertissements',
    ready: 'Prêt',
    working: 'Traitement…',
    revision: 'Révision',
    saved: 'Brouillons enregistrés',
    shareUnavailable: 'Le partage de fichiers est indisponible sur cet appareil.',
  },
};

export default catalog;
