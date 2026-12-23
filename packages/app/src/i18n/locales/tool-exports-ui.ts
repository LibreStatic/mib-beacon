/** Charts, switch map, Cisco snapshot and monitoring exports. */
export interface ToolExportsUiMessages {
  chartNotReady: string;
  chartRenderFailed: string;
  chartEncodeFailed: string;
  recentWatchValues: string;
  state_supported: string;
  state_partial: string;
  state_unsupported: string;
  state_failed: string;
  'state_missing-mib': string;
  state_cancelled: string;
  state_queued: string;
  state_running: string;
  state_completed: string;
  state_uncertain: string;
  state_added: string;
  state_removed: string;
  state_changed: string;
  'state_support-state-changed': string;
  state_appeared: string;
  state_disappeared: string;
  'state_moved-port': string;
  'state_ip-changed': string;
  'state_neighbor-changed': string;
  'state_confidence-changed': string;
  'state_evidence-changed': string;
  state_high: string;
  state_medium: string;
  state_low: string;
  ciscoTitle: string;
  ciscoNoTarget: string;
  addSnmpTarget: string;
  ciscoProbeFirst: string;
  addTarget: string;
  probeCisco: string;
  running: string;
  runSnapshot: string;
  cancel: string;
  compareHistory: string;
  exportJson: string;
  noProbeCisco: string;
  notCiscoTitle: string;
  openSwitchMapper: string;
  capabilityProbe: string;
  importMib: string;
  resolveDependency: string;
  signedPacks: string;
  signedPacksHint: string;
  filterSections: string;
  noSections: string;
  runForSections: string;
  history: string;
  latestDiff: string;
  notCiscoHint: string;
  nonCisco: string;
  standardsOnly: string;
  missingMibModules: string;
  noTextMetadata: string;
  operation: string;
  sources: string;
  truncated: string;
  rawOid: string;
  sourceOid: string;
  diffSummary: string;
  switchTitle: string;
  switchNoAgent: string;
  switchHint: string;
  probe: string;
  runAndSave: string;
  compareLatest: string;
  exportCsv: string;
  noProbe: string;
  filterEndpoints: string;
  noEndpointMatch: string;
  runToSee: string;
  switchOperation: string;
  endpointLine: string;
  unknown: string;
  bridgePort: string;
  evidence: string;
  neighbor: string;
  identified: string;
  snapshots: string;
  structuralDiff_zero: string;
  structuralDiff_one: string;
  structuralDiff_two: string;
  structuralDiff_few: string;
  structuralDiff_many: string;
  structuralDiff_other: string;
  monitoringKeywords: string;
}

export const toolExportsUiEn: ToolExportsUiMessages = {
  chartNotReady: 'The chart is not ready',
  chartRenderFailed: 'The chart image could not be rendered',
  chartEncodeFailed: 'The chart image could not be encoded',
  recentWatchValues: 'Recent watch values',
  state_supported: 'supported',
  state_partial: 'partial',
  state_unsupported: 'unsupported',
  state_failed: 'failed',
  'state_missing-mib': 'missing MIB',
  state_cancelled: 'cancelled',
  state_queued: 'queued',
  state_running: 'running',
  state_completed: 'completed',
  state_uncertain: 'uncertain',
  state_added: 'added',
  state_removed: 'removed',
  state_changed: 'changed',
  'state_support-state-changed': 'support state changed',
  state_appeared: 'appeared',
  state_disappeared: 'disappeared',
  'state_moved-port': 'moved port',
  'state_ip-changed': 'IP changed',
  'state_neighbor-changed': 'neighbor changed',
  'state_confidence-changed': 'confidence changed',
  'state_evidence-changed': 'evidence changed',
  state_high: 'high',
  state_medium: 'medium',
  state_low: 'low',
  ciscoTitle: 'Cisco snapshot',
  ciscoNoTarget: 'No SNMP target is configured. Add one here to probe Cisco capabilities.',
  addSnmpTarget: 'Add an SNMP target',
  ciscoProbeFirst: 'Probe first. Non-Cisco targets remain available in Switch mapper.',
  addTarget: 'Add target',
  probeCisco: 'Probe Cisco',
  running: 'Running…',
  runSnapshot: 'Run snapshot',
  cancel: 'Cancel',
  compareHistory: 'Compare history',
  exportJson: 'Export JSON',
  noProbeCisco: 'No capability probe yet. Run Probe Cisco before collecting.',
  notCiscoTitle: 'Not a Cisco Enterprise target',
  openSwitchMapper: 'Open Switch mapper',
  capabilityProbe: 'Capability probe',
  importMib: 'Import MIB',
  resolveDependency: 'Resolve dependency',
  signedPacks: 'Find signed MIB pack (unavailable)',
  signedPacksHint:
    'Signed MIB packs are unavailable because the resolver pack service is not connected. Import a MIB or resolve its dependency instead.',
  filterSections: 'Filter section, label or raw OID',
  noSections: 'No sections matched the filter.',
  runForSections: 'Run a successful Cisco snapshot to see section cards.',
  history: 'History',
  latestDiff: 'Latest diff',
  notCiscoHint: 'This target is {{kind}}; use Switch mapper for generic bridge/FDB correlation.',
  nonCisco: 'non-Cisco',
  standardsOnly: 'standards-only',
  missingMibModules:
    'Missing MIB action — modules: {{modules}}. Numeric OID evidence remains available.',
  noTextMetadata: 'text metadata unavailable',
  operation: 'Operation {{state}}',
  sources: 'Sources: {{sources}}',
  truncated: 'truncated',
  rawOid: 'raw OID {{oid}}',
  sourceOid: 'source {{oid}}',
  diffSummary: 'Structural: {{structural}} · volatile: {{volatile}} · capability: {{capability}}',
  switchTitle: 'Switch port mapper',
  switchNoAgent:
    'No SNMP agent is configured yet. Add one here to map ports, VLANs, MACs and neighbors.',
  switchHint: 'Probe capabilities first; unsupported tables remain partial and never invent VLANs.',
  probe: 'Probe',
  runAndSave: 'Run and save',
  compareLatest: 'Compare latest',
  exportCsv: 'Export CSV',
  noProbe: 'No probe run yet.',
  filterEndpoints: 'Filter MAC, IP, interface or neighbor',
  noEndpointMatch: 'No endpoint rows matched the filter or the switch returned partial tables.',
  runToSee: 'Run a collection to see correlated endpoints.',
  switchOperation: 'Operation {{state}} · {{rows}} raw rows',
  endpointLine: 'VLAN {{vlan}} · {{port}} · IP {{ips}}',
  unknown: 'unknown',
  bridgePort: 'bridge {{port}}',
  evidence: 'Evidence: {{evidence}}',
  neighbor: 'Neighbor: {{name}}',
  identified: 'identified',
  snapshots: 'Snapshots: {{list}}',
  structuralDiff_zero: 'Latest structural diff · {{count}}',
  structuralDiff_one: 'Latest structural diff · {{count}}',
  structuralDiff_two: 'Latest structural diff · {{count}}',
  structuralDiff_few: 'Latest structural diff · {{count}}',
  structuralDiff_many: 'Latest structural diff · {{count}}',
  structuralDiff_other: 'Latest structural diff · {{count}}',
  monitoringKeywords: 'monitoring export prometheus zabbix',
};

export const toolExportsUiEs: ToolExportsUiMessages = {
  chartNotReady: 'El gráfico no está listo',
  chartRenderFailed: 'No se pudo dibujar la imagen del gráfico',
  chartEncodeFailed: 'No se pudo codificar la imagen del gráfico',
  recentWatchValues: 'Valores recientes de la alerta',
  state_supported: 'admitido',
  state_partial: 'parcial',
  state_unsupported: 'no admitido',
  state_failed: 'con error',
  'state_missing-mib': 'falta la MIB',
  state_cancelled: 'cancelado',
  state_queued: 'en cola',
  state_running: 'en curso',
  state_completed: 'completado',
  state_uncertain: 'incierto',
  state_added: 'agregado',
  state_removed: 'quitado',
  state_changed: 'cambiado',
  'state_support-state-changed': 'cambió la compatibilidad',
  state_appeared: 'apareció',
  state_disappeared: 'desapareció',
  'state_moved-port': 'cambió de puerto',
  'state_ip-changed': 'cambió la IP',
  'state_neighbor-changed': 'cambió el vecino',
  'state_confidence-changed': 'cambió la confianza',
  'state_evidence-changed': 'cambió la evidencia',
  state_high: 'alta',
  state_medium: 'media',
  state_low: 'baja',
  ciscoTitle: 'Instantánea Cisco',
  ciscoNoTarget:
    'No hay ningún destino SNMP configurado. Agregá uno acá para sondear las capacidades Cisco.',
  addSnmpTarget: 'Agregar un destino SNMP',
  ciscoProbeFirst:
    'Primero sondeá. Los destinos que no son Cisco siguen disponibles en el mapeador de switch.',
  addTarget: 'Agregar destino',
  probeCisco: 'Sondear Cisco',
  running: 'Ejecutando…',
  runSnapshot: 'Ejecutar instantánea',
  cancel: 'Cancelar',
  compareHistory: 'Comparar historial',
  exportJson: 'Exportar JSON',
  noProbeCisco: 'Todavía no se sondearon las capacidades. Usá Sondear Cisco antes de recolectar.',
  notCiscoTitle: 'No es un destino Cisco Enterprise',
  openSwitchMapper: 'Abrir el mapeador de switch',
  capabilityProbe: 'Sondeo de capacidades',
  importMib: 'Importar MIB',
  resolveDependency: 'Resolver dependencia',
  signedPacks: 'Buscar paquete MIB firmado (no disponible)',
  signedPacksHint:
    'Los paquetes MIB firmados no están disponibles porque el servicio de paquetes del resolvedor no está conectado. Importá una MIB o resolvé su dependencia.',
  filterSections: 'Filtrar por sección, etiqueta u OID sin procesar',
  noSections: 'Ninguna sección coincide con el filtro.',
  runForSections: 'Ejecutá una instantánea Cisco para ver las tarjetas de secciones.',
  history: 'Historial',
  latestDiff: 'Última diferencia',
  notCiscoHint:
    'Este destino es {{kind}}; usá el mapeador de switch para la correlación genérica de bridge/FDB.',
  nonCisco: 'de otro fabricante',
  standardsOnly: 'solo estándar',
  missingMibModules:
    'Falta una MIB; módulos: {{modules}}. La evidencia con OID numéricos sigue disponible.',
  noTextMetadata: 'sin metadatos de texto',
  operation: 'Operación: {{state}}',
  sources: 'Fuentes: {{sources}}',
  truncated: 'truncado',
  rawOid: 'OID sin procesar {{oid}}',
  sourceOid: 'origen {{oid}}',
  diffSummary:
    'Estructurales: {{structural}} · volátiles: {{volatile}} · de capacidades: {{capability}}',
  switchTitle: 'Mapeador de puertos de switch',
  switchNoAgent:
    'Todavía no hay ningún agente SNMP configurado. Agregá uno acá para mapear puertos, VLAN, MAC y vecinos.',
  switchHint:
    'Primero sondeá las capacidades; las tablas no admitidas quedan parciales y nunca se inventan VLAN.',
  probe: 'Sondear',
  runAndSave: 'Ejecutar y guardar',
  compareLatest: 'Comparar las últimas',
  exportCsv: 'Exportar CSV',
  noProbe: 'Todavía no se hizo ningún sondeo.',
  filterEndpoints: 'Filtrar por MAC, IP, interfaz o vecino',
  noEndpointMatch: 'Ningún equipo coincide con el filtro o el switch devolvió tablas parciales.',
  runToSee: 'Ejecutá una recolección para ver los equipos correlacionados.',
  switchOperation: 'Operación: {{state}} · {{rows}} filas sin procesar',
  endpointLine: 'VLAN {{vlan}} – {{port}} – IP {{ips}}',
  unknown: 'desconocido',
  bridgePort: 'bridge {{port}}, puerto',
  evidence: 'Evidencia: {{evidence}}',
  neighbor: 'Vecino: {{name}}',
  identified: 'identificado',
  snapshots: 'Instantáneas: {{list}}',
  structuralDiff_zero: 'Última diferencia estructural · {{count}}',
  structuralDiff_one: 'Última diferencia estructural · {{count}}',
  structuralDiff_two: 'Última diferencia estructural · {{count}}',
  structuralDiff_few: 'Última diferencia estructural · {{count}}',
  structuralDiff_many: 'Última diferencia estructural · {{count}}',
  structuralDiff_other: 'Última diferencia estructural · {{count}}',
  monitoringKeywords: 'monitoreo exportar prometheus zabbix',
};

export const toolExportsUiPt: ToolExportsUiMessages = {
  chartNotReady: 'O gráfico não está pronto',
  chartRenderFailed: 'Não foi possível renderizar a imagem do gráfico',
  chartEncodeFailed: 'Não foi possível codificar a imagem do gráfico',
  recentWatchValues: 'Valores recentes do alerta',
  state_supported: 'compatível',
  state_partial: 'parcial',
  state_unsupported: 'incompatível',
  state_failed: 'com falha',
  'state_missing-mib': 'MIB ausente',
  state_cancelled: 'cancelado',
  state_queued: 'na fila',
  state_running: 'em execução',
  state_completed: 'concluído',
  state_uncertain: 'incerto',
  state_added: 'adicionado',
  state_removed: 'removido',
  state_changed: 'alterado',
  'state_support-state-changed': 'suporte alterado',
  state_appeared: 'apareceu',
  state_disappeared: 'desapareceu',
  'state_moved-port': 'mudou de porta',
  'state_ip-changed': 'IP alterado',
  'state_neighbor-changed': 'vizinho alterado',
  'state_confidence-changed': 'confiança alterada',
  'state_evidence-changed': 'evidência alterada',
  state_high: 'alta',
  state_medium: 'média',
  state_low: 'baixa',
  ciscoTitle: 'Snapshot Cisco',
  ciscoNoTarget:
    'Nenhum destino SNMP configurado. Adicione um aqui para verificar os recursos Cisco.',
  addSnmpTarget: 'Adicionar um destino SNMP',
  ciscoProbeFirst:
    'Verifique primeiro. Destinos não Cisco continuam disponíveis no mapeador de switch.',
  addTarget: 'Adicionar destino',
  probeCisco: 'Verificar Cisco',
  running: 'Executando…',
  runSnapshot: 'Executar snapshot',
  cancel: 'Cancelar',
  compareHistory: 'Comparar histórico',
  exportJson: 'Exportar JSON',
  noProbeCisco: 'Nenhuma verificação de recursos ainda. Execute Verificar Cisco antes de coletar.',
  notCiscoTitle: 'Não é um destino Cisco Enterprise',
  openSwitchMapper: 'Abrir o mapeador de switch',
  capabilityProbe: 'Verificação de recursos',
  importMib: 'Importar MIB',
  resolveDependency: 'Resolver dependência',
  signedPacks: 'Buscar pacote MIB assinado (indisponível)',
  signedPacksHint:
    'Pacotes MIB assinados estão indisponíveis porque o serviço de pacotes do resolvedor não está conectado. Importe uma MIB ou resolva a dependência.',
  filterSections: 'Filtrar por seção, rótulo ou OID bruto',
  noSections: 'Nenhuma seção corresponde ao filtro.',
  runForSections: 'Execute um snapshot Cisco para ver os cartões de seções.',
  history: 'Histórico',
  latestDiff: 'Última diferença',
  notCiscoHint:
    'Este destino é {{kind}}; use o mapeador de switch para a correlação genérica de bridge/FDB.',
  nonCisco: 'de outro fabricante',
  standardsOnly: 'somente padrões',
  missingMibModules:
    'MIB ausente; módulos: {{modules}}. A evidência com OIDs numéricos continua disponível.',
  noTextMetadata: 'metadados de texto indisponíveis',
  operation: 'Operação: {{state}}',
  sources: 'Fontes: {{sources}}',
  truncated: 'truncado',
  rawOid: 'OID bruto {{oid}}',
  sourceOid: 'origem {{oid}}',
  diffSummary: 'Estruturais: {{structural}} · voláteis: {{volatile}} · de recursos: {{capability}}',
  switchTitle: 'Mapeador de portas de switch',
  switchNoAgent:
    'Ainda não há agente SNMP configurado. Adicione um aqui para mapear portas, VLANs, MACs e vizinhos.',
  switchHint:
    'Verifique os recursos primeiro; tabelas não suportadas ficam parciais e nunca inventam VLANs.',
  probe: 'Verificar',
  runAndSave: 'Executar e salvar',
  compareLatest: 'Comparar os mais recentes',
  exportCsv: 'Exportar CSV',
  noProbe: 'Nenhuma verificação ainda.',
  filterEndpoints: 'Filtrar por MAC, IP, interface ou vizinho',
  noEndpointMatch:
    'Nenhum dispositivo corresponde ao filtro ou o switch retornou tabelas parciais.',
  runToSee: 'Execute uma coleta para ver os dispositivos correlacionados.',
  switchOperation: 'Operação: {{state}} · {{rows}} linhas brutas',
  endpointLine: 'VLAN {{vlan}} – {{port}} – IP {{ips}}',
  unknown: 'desconhecido',
  bridgePort: 'bridge {{port}}, porta',
  evidence: 'Evidência: {{evidence}}',
  neighbor: 'Vizinho: {{name}}',
  identified: 'identificado',
  snapshots: 'Capturas: {{list}}',
  structuralDiff_zero: 'Última diferença estrutural · {{count}}',
  structuralDiff_one: 'Última diferença estrutural · {{count}}',
  structuralDiff_two: 'Última diferença estrutural · {{count}}',
  structuralDiff_few: 'Última diferença estrutural · {{count}}',
  structuralDiff_many: 'Última diferença estrutural · {{count}}',
  structuralDiff_other: 'Última diferença estrutural · {{count}}',
  monitoringKeywords: 'monitoramento exportar prometheus zabbix',
};

export const toolExportsUiFr: ToolExportsUiMessages = {
  chartNotReady: 'Le graphique n’est pas prêt',
  chartRenderFailed: 'Impossible de générer l’image du graphique',
  chartEncodeFailed: 'Impossible d’encoder l’image du graphique',
  recentWatchValues: 'Valeurs récentes de la surveillance',
  state_supported: 'pris en charge',
  state_partial: 'partiel',
  state_unsupported: 'non pris en charge',
  state_failed: 'en échec',
  'state_missing-mib': 'MIB manquante',
  state_cancelled: 'annulé',
  state_queued: 'en attente',
  state_running: 'en cours',
  state_completed: 'terminé',
  state_uncertain: 'incertain',
  state_added: 'ajouté',
  state_removed: 'supprimé',
  state_changed: 'modifié',
  'state_support-state-changed': 'prise en charge modifiée',
  state_appeared: 'apparu',
  state_disappeared: 'disparu',
  'state_moved-port': 'changé de port',
  'state_ip-changed': 'IP modifiée',
  'state_neighbor-changed': 'voisin modifié',
  'state_confidence-changed': 'confiance modifiée',
  'state_evidence-changed': 'preuves modifiées',
  state_high: 'élevée',
  state_medium: 'moyenne',
  state_low: 'faible',
  ciscoTitle: 'Instantané Cisco',
  ciscoNoTarget:
    'Aucune cible SNMP configurée. Ajoutez-en une ici pour sonder les capacités Cisco.',
  addSnmpTarget: 'Ajouter une cible SNMP',
  ciscoProbeFirst:
    'Sondez d’abord. Les cibles non Cisco restent disponibles dans le mappeur de commutateur.',
  addTarget: 'Ajouter une cible',
  probeCisco: 'Sonder Cisco',
  running: 'En cours…',
  runSnapshot: 'Exécuter l’instantané',
  cancel: 'Annuler',
  compareHistory: 'Comparer l’historique',
  exportJson: 'Exporter en JSON',
  noProbeCisco: 'Aucune sonde de capacités pour l’instant. Lancez Sonder Cisco avant de collecter.',
  notCiscoTitle: 'Pas une cible Cisco Enterprise',
  openSwitchMapper: 'Ouvrir le mappeur de commutateur',
  capabilityProbe: 'Sonde de capacités',
  importMib: 'Importer une MIB',
  resolveDependency: 'Résoudre la dépendance',
  signedPacks: 'Chercher un pack MIB signé (indisponible)',
  signedPacksHint:
    'Les packs MIB signés sont indisponibles car le service de packs du résolveur n’est pas connecté. Importez une MIB ou résolvez sa dépendance.',
  filterSections: 'Filtrer par section, libellé ou OID brut',
  noSections: 'Aucune section ne correspond au filtre.',
  runForSections: 'Exécutez un instantané Cisco pour afficher les fiches de section.',
  history: 'Historique',
  latestDiff: 'Dernière différence',
  notCiscoHint:
    'Cette cible est {{kind}} ; utilisez le mappeur de commutateur pour la corrélation bridge/FDB générique.',
  nonCisco: 'non Cisco',
  standardsOnly: 'standards uniquement',
  missingMibModules:
    'MIB manquante — modules : {{modules}}. Les preuves en OID numériques restent disponibles.',
  noTextMetadata: 'métadonnées textuelles indisponibles',
  operation: 'Opération : {{state}}',
  sources: 'Sources : {{sources}}',
  truncated: 'tronqué',
  rawOid: 'OID brut {{oid}}',
  sourceOid: 'origine {{oid}}',
  diffSummary:
    'Structurelles : {{structural}} · volatiles : {{volatile}} · capacités : {{capability}}',
  switchTitle: 'Mappeur de ports de commutateur',
  switchNoAgent:
    'Aucun agent SNMP n’est encore configuré. Ajoutez-en un ici pour cartographier ports, VLAN, MAC et voisins.',
  switchHint:
    'Sondez d’abord les capacités ; les tables non prises en charge restent partielles et n’inventent jamais de VLAN.',
  probe: 'Sonder',
  runAndSave: 'Exécuter et enregistrer',
  compareLatest: 'Comparer les derniers',
  exportCsv: 'Exporter en CSV',
  noProbe: 'Aucune sonde pour l’instant.',
  filterEndpoints: 'Filtrer par MAC, IP, interface ou voisin',
  noEndpointMatch:
    'Aucun hôte ne correspond au filtre, ou le commutateur a renvoyé des tables partielles.',
  runToSee: 'Lancez une collecte pour voir les hôtes corrélés.',
  switchOperation: 'Opération : {{state}} · {{rows}} lignes brutes',
  endpointLine: 'VLAN {{vlan}} – {{port}} – IP {{ips}}',
  unknown: 'inconnu',
  bridgePort: 'port de pont {{port}}',
  evidence: 'Preuves : {{evidence}}',
  neighbor: 'Voisin : {{name}}',
  identified: 'identifié',
  snapshots: 'Instantanés : {{list}}',
  structuralDiff_zero: 'Dernière différence structurelle · {{count}}',
  structuralDiff_one: 'Dernière différence structurelle · {{count}}',
  structuralDiff_two: 'Dernière différence structurelle · {{count}}',
  structuralDiff_few: 'Dernière différence structurelle · {{count}}',
  structuralDiff_many: 'Dernière différence structurelle · {{count}}',
  structuralDiff_other: 'Dernière différence structurelle · {{count}}',
  monitoringKeywords: 'supervision exporter prometheus zabbix',
};

export const toolExportsUiAr: ToolExportsUiMessages = {
  chartNotReady: 'المخطط غير جاهز',
  chartRenderFailed: 'تعذّر رسم صورة المخطط',
  chartEncodeFailed: 'تعذّر ترميز صورة المخطط',
  recentWatchValues: 'قيم المراقبة الأخيرة',
  state_supported: 'مدعوم',
  state_partial: 'جزئي',
  state_unsupported: 'غير مدعوم',
  state_failed: 'فشل',
  'state_missing-mib': 'MIB مفقودة',
  state_cancelled: 'أُلغي',
  state_queued: 'في الانتظار',
  state_running: 'قيد التشغيل',
  state_completed: 'اكتمل',
  state_uncertain: 'غير مؤكد',
  state_added: 'أُضيف',
  state_removed: 'أُزيل',
  state_changed: 'تغيّر',
  'state_support-state-changed': 'تغيّرت حالة الدعم',
  state_appeared: 'ظهر',
  state_disappeared: 'اختفى',
  'state_moved-port': 'انتقل إلى منفذ آخر',
  'state_ip-changed': 'تغيّر عنوان IP',
  'state_neighbor-changed': 'تغيّر الجار',
  'state_confidence-changed': 'تغيّرت درجة الثقة',
  'state_evidence-changed': 'تغيّرت الأدلة',
  state_high: 'عالية',
  state_medium: 'متوسطة',
  state_low: 'منخفضة',
  ciscoTitle: 'لقطة Cisco',
  ciscoNoTarget: 'لم يتم إعداد أي هدف SNMP. أضف واحدًا هنا لفحص إمكانات Cisco.',
  addSnmpTarget: 'إضافة هدف SNMP',
  ciscoProbeFirst: 'افحص أولًا. تظل الأهداف غير التابعة لـ Cisco متاحة في مخطِّط المبدّل.',
  addTarget: 'إضافة هدف',
  probeCisco: 'فحص Cisco',
  running: 'جارٍ التشغيل…',
  runSnapshot: 'تشغيل اللقطة',
  cancel: 'إلغاء',
  compareHistory: 'مقارنة السجل',
  exportJson: 'تصدير JSON',
  noProbeCisco: 'لم يُجرَ فحص إمكانات بعد. شغّل «فحص Cisco» قبل الجمع.',
  notCiscoTitle: 'ليس هدف Cisco Enterprise',
  openSwitchMapper: 'فتح مخطِّط المبدّل',
  capabilityProbe: 'فحص الإمكانات',
  importMib: 'استيراد MIB',
  resolveDependency: 'حل التبعية',
  signedPacks: 'البحث عن حزمة MIB موقعة (غير متاح)',
  signedPacksHint:
    'حزم MIB الموقعة غير متاحة لأن خدمة الحزم في المحلّل غير متصلة. استورد MIB أو حُل تبعيتها.',
  filterSections: 'التصفية حسب القسم أو التسمية أو OID الخام',
  noSections: 'لا توجد أقسام مطابقة للمرشح.',
  runForSections: 'شغّل لقطة Cisco لعرض بطاقات الأقسام.',
  history: 'السجل',
  latestDiff: 'أحدث فرق',
  notCiscoHint: 'هذا الهدف {{kind}}؛ استخدم مخطِّط المبدّل للربط العام بين الجسر وFDB.',
  nonCisco: 'غير تابع لـ Cisco',
  standardsOnly: 'يدعم المعايير فقط',
  missingMibModules: 'MIB مفقودة — الوحدات: {{modules}}. تبقى أدلة OID الرقمية متاحة.',
  noTextMetadata: 'البيانات الوصفية النصية غير متاحة',
  operation: 'العملية: {{state}}',
  sources: 'المصادر: {{sources}}',
  truncated: 'مقتطع',
  rawOid: 'OID الخام {{oid}}',
  sourceOid: 'المصدر {{oid}}',
  diffSummary: 'البنيوية: {{structural}} · المتغيرة: {{volatile}} · الإمكانات: {{capability}}',
  switchTitle: 'مخطِّط منافذ المبدّل',
  switchNoAgent:
    'لم يتم إعداد أي عميل SNMP بعد. أضف واحدًا هنا لتخطيط المنافذ وشبكات VLAN وعناوين MAC والأجهزة المجاورة.',
  switchHint: 'افحص الإمكانات أولًا؛ تبقى الجداول غير المدعومة جزئية ولا تُختلق شبكات VLAN أبدًا.',
  probe: 'فحص',
  runAndSave: 'تشغيل وحفظ',
  compareLatest: 'مقارنة الأحدث',
  exportCsv: 'تصدير CSV',
  noProbe: 'لم يُجرَ أي فحص بعد.',
  filterEndpoints: 'التصفية حسب MAC أو IP أو الواجهة أو الجار',
  noEndpointMatch: 'لا توجد أجهزة مطابقة للمرشح أو أن المبدّل أعاد جداول جزئية.',
  runToSee: 'شغّل عملية جمع لعرض الأجهزة المرتبطة.',
  switchOperation: 'العملية: {{state}} · صفوف خام: {{rows}}',
  endpointLine: 'VLAN {{vlan}} — {{port}} — IP {{ips}}',
  unknown: 'غير معروف',
  bridgePort: 'منفذ الجسر {{port}}',
  evidence: 'الأدلة: {{evidence}}',
  neighbor: 'الجار: {{name}}',
  identified: 'مُعرَّف',
  snapshots: 'اللقطات: {{list}}',
  structuralDiff_zero: 'أحدث فرق بنيوي · {{count}}',
  structuralDiff_one: 'أحدث فرق بنيوي · {{count}}',
  structuralDiff_two: 'أحدث فرق بنيوي · {{count}}',
  structuralDiff_few: 'أحدث فرق بنيوي · {{count}}',
  structuralDiff_many: 'أحدث فرق بنيوي · {{count}}',
  structuralDiff_other: 'أحدث فرق بنيوي · {{count}}',
  monitoringKeywords: 'مراقبة تصدير prometheus zabbix',
};
