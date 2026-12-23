import { settingsPagesPt } from './settings-pages-ui';
import { automationUiPt } from './automation-ui';
import { sourcesUiPt } from './sources-ui';
import type { MessageCatalog } from '../types';
import { appliance } from './appliance';
import { startup } from './startup';
import { snmp } from './snmp';
import { resolverUiPt } from './resolver-ui';
import { settingsUiPt } from './settings-ui';
import { trapsUiPt } from './traps-ui';
import { queryUiPt } from './query-ui';
import { agentsUiPt } from './agents-ui';
import { toolsUiPt } from './tools-ui';
import { mibWorkspaceUiPt } from './mib-workspace-ui';
import { shellUiPt } from './shell-ui';
import { mibs } from './mibs';

import { toolScreensUiPt } from './tool-screens-ui';
import { liveMibsUiPt } from './live-mibs-ui';
import { mibEditorUiPt } from './mib-editor-ui';
import { toolExportsUiPt } from './tool-exports-ui';
const catalog: MessageCatalog = {
  toolExports: toolExportsUiPt,
  mibEditor: mibEditorUiPt,
  liveMibs: liveMibsUiPt,
  toolScreens: toolScreensUiPt,
  appliance: appliance.pt,
  startup: startup.pt,
  snmp: snmp.pt,
  resolverUi: resolverUiPt,
  settingsUi: settingsUiPt,
  settingsPages: settingsPagesPt,
  automationUi: automationUiPt,
  sourcesUi: sourcesUiPt,
  trapsUi: trapsUiPt,
  queryUi: queryUiPt,
  agentsUi: agentsUiPt,
  toolsUi: toolsUiPt,
  mibWorkspaceUi: mibWorkspaceUiPt,
  shellUi: shellUiPt,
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
  mibs: mibs.pt,
  diagnostics: {
    title: 'Diagnóstico local',
    noUpload: 'SEM ENVIO AUTOMÁTICO',
    description: 'Revise os arquivos censurados antes de criar um ZIP local. O MIB Beacon nunca envia este pacote automaticamente.',
    preview: 'Pré-visualizar pacote',
    create: 'Criar ZIP local',
    download: 'Baixar / compartilhar',
    discard: 'Excluir ZIP',
    copyTemplate: 'Copiar modelo de relato',
    shareTemplate: 'Compartilhar modelo de relato',
    openGuide: 'Abrir guia de relato',
    publicWarning: 'Os relatos no GitHub e seus anexos são públicos. Revise cada arquivo antes de anexá-lo.',
    include: 'Arquivos a incluir',
    inspect: 'Inspecionar conteúdo censurado',
    identifiers: 'Preservar identificadores, opcional (segredos são sempre censurados)',
    preserve: 'Preservar',
    redact: 'Censurar',
    network: 'rede',
    filesystem: 'sistema de arquivos',
    identity: 'identidade',
    secret: 'segredos',
    command: 'comandos',
    redactions: 'Censuras',
    note: 'Nota opcional (censurada antes da exportação)',
    noPreview: 'Ainda não há pré-visualização. Pré-visualize o pacote para inspecionar cada arquivo.',
    previousPage: 'Página anterior',
    nextPage: 'Próxima página',
    queued: 'Na fila',
    updating: 'Processando…',
    previewReady: 'Pré-visualização pronta. Crie o ZIP para exportar exatamente este conteúdo.',
    zipReady: 'ZIP pronto localmente',
    retention: 'O motor mantém sua cópia até você excluí-la ou fechar este painel, e nunca por mais de 24 horas.',
    uncertain: 'O pacote não foi recriado. Tente baixar ou compartilhar o ZIP existente.',
    copied: 'Modelo copiado.',
    shareUnavailable: 'O compartilhamento de arquivos não está disponível neste dispositivo.',
    sectionSystem: 'Sistema',
    sectionCapabilities: 'Recursos',
    sectionSettings: 'Configurações (censuradas)',
    sectionDatabase: 'Resumo do banco de dados',
    sectionRuntime: 'Histórico de execução',
    sectionLogs: 'Logs (censurados)',
  },
  monitoring: {
    title: 'Exportações de monitoramento',
    description: 'Gere a entrada do gerador do Prometheus ou YAML do Zabbix a partir das MIBs carregadas. Credenciais e endereços de destino nunca fazem parte da exportação.',
    includeDescriptions: 'Incluir descrições',
    exportName: 'Nome da exportação',
    interval: 'Segundos de consulta (5–86400)',
    labels: 'Rótulos fixos (chave=valor, separados por vírgula)',
    invalidLabels: 'Rótulos inválidos',
    oid: 'OID ou nome de um objeto carregado',
    add: 'Adicionar objeto',
    import: 'Importar / resolver MIB',
    notFound: 'Nenhum objeto MIB carregado corresponde. Importe ou resolva uma MIB primeiro.',
    unsupported: 'Somente escalares, colunas, tabelas e linhas podem ser exportados.',
    selected: 'Objetos selecionados',
    empty: 'Nada selecionado. Adicione um objeto por OID ou nome.',
    remove: 'Remover',
    clear: 'Limpar seleção',
    override: 'Ajustar',
    typeAuto: 'Tipo da MIB',
    scale: 'Fator de escala',
    help: 'Texto de ajuda',
    lookups: 'Rotular linhas com',
    preview: 'Pré-visualizar arquivos',
    validate: 'Validar',
    save: 'Salvar rascunho',
    render: 'Gerar arquivos',
    download: 'Baixar / compartilhar',
    delete: 'Excluir rascunho',
    unsaved: 'Alterações não salvas: a geração fica desativada até salvar o rascunho.',
    acknowledge: 'Reconheço os avisos',
    ready: 'Pronto',
    working: 'Processando…',
    revision: 'Revisão',
    saved: 'Rascunhos salvos',
    shareUnavailable: 'O compartilhamento de arquivos não está disponível neste dispositivo.',
  },
};

export default catalog;
