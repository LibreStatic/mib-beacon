/** Live MIBs screen. */
export interface LiveMibsUiMessages {
  profileCreated: string;
  objectGone: string;
  loadingSettings: string;
  chooseTarget: string;
  chooseScope: string;
  createAgent: string;
  title: string;
  profilesNotReady: string;
  focusSearch: string;
  refreshScope: string;
  scanRunning: string;
  resumeFirst: string;
  chooseAgentScope: string;
  stopScan: string;
  noScan: string;
  resumeRefresh: string;
  notPaused: string;
  stepTarget: string;
  stepScope: string;
  stepValues: string;
  stepNumber: string;
  chooseTargetFirst: string;
  valuesAppear: string;
  scopeTitle: string;
  searchCatalog: string;
  searchPlaceholder: string;
  waitingTyping: string;
  searching: string;
  openingScope: string;
  searchFailed: string;
  useAsScope: string;
  noMatches: string;
  noNodes: string;
  importToPopulate: string;
  liveValues: string;
  chooseFromTree: string;
  resume: string;
  stop: string;
  refresh: string;
  adHocUpper: string;
  noTarget: string;
  adHoc: string;
  noTargetHint: string;
  newProfile: string;
  createAgentHint: string;
  createSelect: string;
  noValues: string;
  chooseMibScope: string;
  refreshOrEnable: string;
  subtreeBecomes: string;
  editInstance: string;
  ciscoNeedsVarbind: string;
  workflowFailed: string;
  numericValue: string;
  ipAddress: string;
  oidValue: string;
  value: string;
  apply: string;
  save: string;
  useDevice: string;
  reapplyDraft: string;
  fileWorkflow: string;
  setImmediately: string;
  cancel: string;
  applySet: string;
  confirmedValue: string;
  newValue: string;
  stagedPrivately: string;
  chooseFileStart: string;
  adapter: string;
  blockOid: string;
  chunkBytes: string;
  vendorMapping: string;
  tftpBind: string;
  tftpPort: string;
  controlVarbinds: string;
  ciscoRowHint: string;
  catalogMatches_zero: string;
  catalogMatches_one: string;
  catalogMatches_two: string;
  catalogMatches_few: string;
  catalogMatches_many: string;
  catalogMatches_other: string;
  visibleNodes_zero: string;
  visibleNodes_one: string;
  visibleNodes_two: string;
  visibleNodes_few: string;
  visibleNodes_many: string;
  visibleNodes_other: string;
  scanWorkers_zero: string;
  scanWorkers_one: string;
  scanWorkers_two: string;
  scanWorkers_few: string;
  scanWorkers_many: string;
  scanWorkers_other: string;
  valueCount_zero: string;
  valueCount_one: string;
  valueCount_two: string;
  valueCount_few: string;
  valueCount_many: string;
  valueCount_other: string;
  scanFailed_zero: string;
  scanFailed_one: string;
  scanFailed_two: string;
  scanFailed_few: string;
  scanFailed_many: string;
  scanFailed_other: string;
  missedValues_zero: string;
  missedValues_one: string;
  missedValues_two: string;
  missedValues_few: string;
  missedValues_many: string;
  missedValues_other: string;
  scanning: string;
  scope: string;
  expandBranch: string;
  collapseBranch: string;
  expand: string;
  collapse: string;
  sizeRange: string;
  or: string;
  sizeError: string;
  updatedAt: string;
  fileWorkflowTitle: string;
  applyTitle: string;
  phase_unqueried: string;
  phase_queued: string;
  phase_loading: string;
  phase_fresh: string;
  phase_stale: string;
  phase_dirty: string;
  phase_conflict: string;
  'phase_awaiting-confirmation': string;
  phase_updating: string;
  phase_success: string;
  'phase_error-reverted': string;
  phase_mismatch: string;
  phase_uncertain: string;
  headerSubtitle: string;
  noValue: string;
  scan_paused: string;
  scan_incomplete: string;
  scan_idle: string;
  scan_started: string;
  scan_running: string;
  scan_done: string;
  scan_partial: string;
  scan_error: string;
  scan_cancelled: string;
  accessUnknown: string;
}

export const liveMibsUiEn: LiveMibsUiMessages = {
  profileCreated: 'Profile created and selected',
  objectGone: 'MIB object is no longer available: {{oid}}',
  loadingSettings: 'Loading settings for the selected agent.',
  chooseTarget: 'Choose a saved agent or enter an ad-hoc target in Query first.',
  chooseScope: 'Choose a MIB subtree, scalar, table, entry, or column first.',
  createAgent: 'Create Live MIB agent',
  title: 'Live MIBs',
  profilesNotReady: 'Agent profile storage is not ready for changes.',
  focusSearch: 'Focus Live MIB catalog search',
  refreshScope: 'Refresh Live MIB scope',
  scanRunning: 'A Live MIB scan is already running.',
  resumeFirst: 'Resume automatic refresh before starting a new scan.',
  chooseAgentScope: 'Choose a saved agent and MIB scope first.',
  stopScan: 'Stop Live MIB scan',
  noScan: 'No Live MIB scan is running.',
  resumeRefresh: 'Resume Live MIB automatic refresh',
  notPaused: 'Automatic refresh is not paused.',
  stepTarget: 'Choose a target',
  stepScope: 'Choose the MIB scope',
  stepValues: 'See the live values',
  stepNumber: 'Step {{number}}',
  chooseTargetFirst: 'Choose a target and a scope',
  valuesAppear: 'The values appear here.',
  scopeTitle: 'MIB scope',
  searchCatalog: 'Search MIB catalog',
  searchPlaceholder: 'Name, OID, or description…',
  waitingTyping: 'Waiting for you to finish typing…',
  searching: 'Searching loaded MIB names, OIDs, and descriptions…',
  openingScope: 'Opening selected MIB scope…',
  searchFailed: 'Search failed.',
  useAsScope: 'Use {{name}} at {{oid}} as the Live MIB scope',
  noMatches: 'No catalog matches',
  noNodes: 'No MIB nodes',
  importToPopulate: 'Import MIBs here to populate Live MIB nodes.',
  liveValues: 'Live values',
  chooseFromTree: 'Choose a scope from the tree',
  resume: 'Resume',
  stop: 'Stop',
  refresh: 'Refresh',
  adHocUpper: 'AD HOC',
  noTarget: 'No target',
  adHoc: 'Ad hoc',
  noTargetHint: 'No target configured. Create a saved agent here to start scanning.',
  newProfile: 'New profile',
  createAgentHint: 'Save the target once, then switch agents from the Live MIB bar.',
  createSelect: 'Create and select',
  noValues: 'No values loaded',
  chooseMibScope: 'Choose a MIB scope',
  refreshOrEnable: 'Refresh the scope or enable read-only objects in Settings.',
  subtreeBecomes: 'The selected subtree becomes a live, editable document tree.',
  editInstance: 'Edit {{name}} instance {{propertyKey}}',
  ciscoNeedsVarbind: 'Cisco transfer control requires at least one control varbind.',
  workflowFailed: 'File workflow failed',
  numericValue: 'Numeric value',
  ipAddress: 'IP address',
  oidValue: 'Object identifier',
  value: 'Value',
  apply: 'Apply',
  save: 'Save',
  useDevice: 'Use device',
  reapplyDraft: 'Reapply draft',
  fileWorkflow: 'File workflow',
  setImmediately: 'The device will receive an SNMP Set immediately after confirmation.',
  cancel: 'Cancel',
  applySet: 'Apply Set',
  confirmedValue: 'Confirmed value',
  newValue: 'New value',
  stagedPrivately:
    'The file is staged privately, size-checked, and disposed after success or failure.',
  chooseFileStart: 'Choose file & start',
  adapter: 'Adapter',
  blockOid: 'Block OID',
  chunkBytes: 'Chunk bytes',
  vendorMapping: 'Vendor credential/start/finish sequences require an explicit adapter mapping.',
  tftpBind: 'TFTP bind address',
  tftpPort: 'TFTP port',
  controlVarbinds: 'Control varbinds JSON',
  ciscoRowHint:
    'Use the loaded Cisco MIB row index and include protocol, server address, file name, and RowStatus control objects. Managed transfers must be enabled in Settings.',
  catalogMatches_zero: '{{count}} catalog matches',
  catalogMatches_one: '{{count}} catalog match',
  catalogMatches_two: '{{count}} catalog matches',
  catalogMatches_few: '{{count}} catalog matches',
  catalogMatches_many: '{{count}} catalog matches',
  catalogMatches_other: '{{count}} catalog matches',
  visibleNodes_zero: '{{count}} visible nodes',
  visibleNodes_one: '{{count}} visible node',
  visibleNodes_two: '{{count}} visible nodes',
  visibleNodes_few: '{{count}} visible nodes',
  visibleNodes_many: '{{count}} visible nodes',
  visibleNodes_other: '{{count}} visible nodes',
  scanWorkers_zero: '{{count}} scan workers',
  scanWorkers_one: '{{count}} scan worker',
  scanWorkers_two: '{{count}} scan workers',
  scanWorkers_few: '{{count}} scan workers',
  scanWorkers_many: '{{count}} scan workers',
  scanWorkers_other: '{{count}} scan workers',
  valueCount_zero: '{{count}} values',
  valueCount_one: '{{count}} value',
  valueCount_two: '{{count}} values',
  valueCount_few: '{{count}} values',
  valueCount_many: '{{count}} values',
  valueCount_other: '{{count}} values',
  scanFailed_zero: '{{count}} scan tasks failed. Successful values remain available.',
  scanFailed_one: '{{count}} scan task failed. Successful values remain available.',
  scanFailed_two: '{{count}} scan tasks failed. Successful values remain available.',
  scanFailed_few: '{{count}} scan tasks failed. Successful values remain available.',
  scanFailed_many: '{{count}} scan tasks failed. Successful values remain available.',
  scanFailed_other: '{{count}} scan tasks failed. Successful values remain available.',
  missedValues_zero:
    'The connection missed {{count}} streamed values. Refresh this scope to reconcile it.',
  missedValues_one:
    'The connection missed {{count}} streamed value. Refresh this scope to reconcile it.',
  missedValues_two:
    'The connection missed {{count}} streamed values. Refresh this scope to reconcile it.',
  missedValues_few:
    'The connection missed {{count}} streamed values. Refresh this scope to reconcile it.',
  missedValues_many:
    'The connection missed {{count}} streamed values. Refresh this scope to reconcile it.',
  missedValues_other:
    'The connection missed {{count}} streamed values. Refresh this scope to reconcile it.',
  scanning: 'Scanning {{name}}…',
  scope: 'scope',
  expandBranch: 'Expand {{label}}, {{values}}',
  collapseBranch: 'Collapse {{label}}, {{values}}',
  expand: 'Expand',
  collapse: 'Collapse',
  sizeRange: '{{min}}..{{max}} bytes',
  or: ' or ',
  sizeError: 'File must satisfy the MIB size {{ranges}}.',
  updatedAt: '{{type}} · updated {{time}}',
  fileWorkflowTitle: 'File workflow · {{name}}',
  applyTitle: 'Apply {{name}}?',
  phase_unqueried: 'Unqueried',
  phase_queued: 'Queued',
  phase_loading: 'Loading',
  phase_fresh: 'Fresh',
  phase_stale: 'Stale',
  phase_dirty: 'Dirty',
  phase_conflict: 'Conflict',
  'phase_awaiting-confirmation': 'AWAITING CONFIRMATION',
  phase_updating: 'Updating',
  phase_success: 'Success',
  'phase_error-reverted': 'ERROR REVERTED',
  phase_mismatch: 'Mismatch',
  phase_uncertain: 'Uncertain',
  headerSubtitle: 'TREE-SCOPED · STREAMING · TYPE-AWARE · TRANSACTIONAL',
  noValue: 'no value',
  scan_paused: 'Paused',
  scan_incomplete: 'Incomplete',
  scan_idle: 'Idle',
  scan_started: 'Started',
  scan_running: 'Running',
  scan_done: 'Done',
  scan_partial: 'Partial',
  scan_error: 'Error',
  scan_cancelled: 'Cancelled',
  accessUnknown: 'Unknown',
};

export const liveMibsUiEs: LiveMibsUiMessages = {
  profileCreated: 'Perfil creado y seleccionado',
  objectGone: 'El objeto MIB ya no está disponible: {{oid}}',
  loadingSettings: 'Cargando la configuración del agente seleccionado.',
  chooseTarget: 'Primero elegí un agente guardado o ingresá un destino temporal en Consulta.',
  chooseScope: 'Primero elegí un subárbol, escalar, tabla, entrada o columna MIB.',
  createAgent: 'Crear agente para MIB en vivo',
  title: 'MIB en vivo',
  profilesNotReady: 'El almacenamiento de perfiles de agente no está listo para cambios.',
  focusSearch: 'Enfocar la búsqueda del catálogo MIB en vivo',
  refreshScope: 'Actualizar el alcance MIB en vivo',
  scanRunning: 'Ya hay un escaneo MIB en vivo en curso.',
  resumeFirst: 'Reanudá la actualización automática antes de iniciar un nuevo escaneo.',
  chooseAgentScope: 'Primero elegí un agente guardado y un alcance MIB.',
  stopScan: 'Detener escaneo MIB en vivo',
  noScan: 'No hay ningún escaneo MIB en vivo en curso.',
  resumeRefresh: 'Reanudar la actualización automática de MIB en vivo',
  notPaused: 'La actualización automática no está en pausa.',
  stepTarget: 'Elegí un destino',
  stepScope: 'Elegí el alcance MIB',
  stepValues: 'Consultá los valores en vivo',
  stepNumber: 'Paso {{number}}',
  chooseTargetFirst: 'Elegí un destino y un alcance',
  valuesAppear: 'Los valores aparecen acá.',
  scopeTitle: 'Alcance MIB',
  searchCatalog: 'Buscar en el catálogo MIB',
  searchPlaceholder: 'Nombre, OID o descripción…',
  waitingTyping: 'Esperando a que termines de escribir…',
  searching: 'Buscando en nombres, OID y descripciones de las MIB cargadas…',
  openingScope: 'Abriendo el alcance MIB seleccionado…',
  searchFailed: 'La búsqueda falló.',
  useAsScope: 'Usar {{name}} en {{oid}} como alcance MIB en vivo',
  noMatches: 'Sin coincidencias en el catálogo',
  noNodes: 'No hay nodos MIB',
  importToPopulate: 'Importá MIB acá para completar los nodos de MIB en vivo.',
  liveValues: 'Valores en vivo',
  chooseFromTree: 'Elegí un alcance en el árbol',
  resume: 'Reanudar',
  stop: 'Detener',
  refresh: 'Actualizar',
  adHocUpper: 'TEMPORAL',
  noTarget: 'Sin destino',
  adHoc: 'Temporal',
  noTargetHint:
    'No hay ningún destino configurado. Creá acá un agente guardado para empezar a escanear.',
  newProfile: 'Nuevo perfil',
  createAgentHint:
    'Guardá el destino una vez y después cambiá de agente desde la barra de MIB en vivo.',
  createSelect: 'Crear y seleccionar',
  noValues: 'No hay valores cargados',
  chooseMibScope: 'Elegí un alcance MIB',
  refreshOrEnable: 'Actualizá el alcance o habilitá los objetos de solo lectura en Configuración.',
  subtreeBecomes: 'El subárbol seleccionado se convierte en un árbol de documento vivo y editable.',
  editInstance: 'Editar la instancia {{propertyKey}} de {{name}}',
  ciscoNeedsVarbind: 'El control de transferencia Cisco requiere al menos un varbind de control.',
  workflowFailed: 'El flujo de archivo falló',
  numericValue: 'Valor numérico',
  ipAddress: 'Dirección IP',
  oidValue: 'Identificador de objeto',
  value: 'Valor',
  apply: 'Aplicar',
  save: 'Guardar',
  useDevice: 'Usar el del dispositivo',
  reapplyDraft: 'Volver a aplicar borrador',
  fileWorkflow: 'Flujo de archivo',
  setImmediately: 'El dispositivo recibirá un SNMP Set inmediatamente después de confirmar.',
  cancel: 'Cancelar',
  applySet: 'Aplicar Set',
  confirmedValue: 'Valor confirmado',
  newValue: 'Valor nuevo',
  stagedPrivately:
    'El archivo se prepara de forma privada, se comprueba su tamaño y se descarta al terminar, con éxito o con error.',
  chooseFileStart: 'Elegir archivo e iniciar',
  adapter: 'Adaptador',
  blockOid: 'OID de bloque',
  chunkBytes: 'Bytes por fragmento',
  vendorMapping:
    'Las secuencias de credencial, inicio y fin propias del fabricante requieren un mapeo de adaptador explícito.',
  tftpBind: 'Dirección de escucha TFTP',
  tftpPort: 'Puerto TFTP',
  controlVarbinds: 'Varbinds de control (JSON)',
  ciscoRowHint:
    'Usá el índice de fila de la MIB Cisco cargada e incluí los objetos de control de protocolo, dirección del servidor, nombre de archivo y RowStatus. Las transferencias administradas deben habilitarse en Configuración.',
  catalogMatches_zero: '{{count}} coincidencias en el catálogo',
  catalogMatches_one: '{{count}} coincidencia en el catálogo',
  catalogMatches_two: '{{count}} coincidencias en el catálogo',
  catalogMatches_few: '{{count}} coincidencias en el catálogo',
  catalogMatches_many: '{{count}} coincidencias en el catálogo',
  catalogMatches_other: '{{count}} coincidencias en el catálogo',
  visibleNodes_zero: '{{count}} nodos visibles',
  visibleNodes_one: '{{count}} nodo visible',
  visibleNodes_two: '{{count}} nodos visibles',
  visibleNodes_few: '{{count}} nodos visibles',
  visibleNodes_many: '{{count}} nodos visibles',
  visibleNodes_other: '{{count}} nodos visibles',
  scanWorkers_zero: '{{count}} procesos de escaneo',
  scanWorkers_one: '{{count}} proceso de escaneo',
  scanWorkers_two: '{{count}} procesos de escaneo',
  scanWorkers_few: '{{count}} procesos de escaneo',
  scanWorkers_many: '{{count}} procesos de escaneo',
  scanWorkers_other: '{{count}} procesos de escaneo',
  valueCount_zero: '{{count}} valores',
  valueCount_one: '{{count}} valor',
  valueCount_two: '{{count}} valores',
  valueCount_few: '{{count}} valores',
  valueCount_many: '{{count}} valores',
  valueCount_other: '{{count}} valores',
  scanFailed_zero:
    'Fallaron {{count}} tareas de escaneo. Los valores obtenidos siguen disponibles.',
  scanFailed_one: 'Falló {{count}} tarea de escaneo. Los valores obtenidos siguen disponibles.',
  scanFailed_two: 'Fallaron {{count}} tareas de escaneo. Los valores obtenidos siguen disponibles.',
  scanFailed_few: 'Fallaron {{count}} tareas de escaneo. Los valores obtenidos siguen disponibles.',
  scanFailed_many:
    'Fallaron {{count}} tareas de escaneo. Los valores obtenidos siguen disponibles.',
  scanFailed_other:
    'Fallaron {{count}} tareas de escaneo. Los valores obtenidos siguen disponibles.',
  missedValues_zero:
    'La conexión perdió {{count}} valores transmitidos. Actualizá este alcance para conciliarlos.',
  missedValues_one:
    'La conexión perdió {{count}} valor transmitido. Actualizá este alcance para conciliarlo.',
  missedValues_two:
    'La conexión perdió {{count}} valores transmitidos. Actualizá este alcance para conciliarlos.',
  missedValues_few:
    'La conexión perdió {{count}} valores transmitidos. Actualizá este alcance para conciliarlos.',
  missedValues_many:
    'La conexión perdió {{count}} valores transmitidos. Actualizá este alcance para conciliarlos.',
  missedValues_other:
    'La conexión perdió {{count}} valores transmitidos. Actualizá este alcance para conciliarlos.',
  scanning: 'Escaneando {{name}}…',
  scope: 'alcance',
  expandBranch: 'Expandir {{label}}, {{values}}',
  collapseBranch: 'Contraer {{label}}, {{values}}',
  expand: 'Expandir',
  collapse: 'Contraer',
  sizeRange: 'de {{min}} a {{max}} bytes',
  or: ' o ',
  sizeError: 'El archivo debe cumplir el tamaño que define la MIB: {{ranges}}.',
  updatedAt: '{{type}} · actualizado {{time}}',
  fileWorkflowTitle: 'Flujo de archivo · {{name}}',
  applyTitle: '¿Aplicar {{name}}?',
  phase_unqueried: 'Sin consultar',
  phase_queued: 'En cola',
  phase_loading: 'Cargando',
  phase_fresh: 'Al día',
  phase_stale: 'Desactualizado',
  phase_dirty: 'Sin aplicar',
  phase_conflict: 'Conflicto',
  'phase_awaiting-confirmation': 'ESPERANDO CONFIRMACIÓN',
  phase_updating: 'Actualizando',
  phase_success: 'Correcto',
  'phase_error-reverted': 'ERROR, VALOR RESTAURADO',
  phase_mismatch: 'No coincide',
  phase_uncertain: 'Incierto',
  headerSubtitle: 'POR ÁRBOL · EN FLUJO · SEGÚN TIPO · TRANSACCIONAL',
  noValue: 'sin valor',
  scan_paused: 'En pausa',
  scan_incomplete: 'Incompleto',
  scan_idle: 'Inactivo',
  scan_started: 'Iniciado',
  scan_running: 'En curso',
  scan_done: 'Terminado',
  scan_partial: 'Parcial',
  scan_error: 'Con error',
  scan_cancelled: 'Cancelado',
  accessUnknown: 'Desconocido',
};

export const liveMibsUiPt: LiveMibsUiMessages = {
  profileCreated: 'Perfil criado e selecionado',
  objectGone: 'O objeto MIB não está mais disponível: {{oid}}',
  loadingSettings: 'Carregando as configurações do agente selecionado.',
  chooseTarget: 'Primeiro escolha um agente salvo ou informe um destino temporário em Consulta.',
  chooseScope: 'Primeiro escolha uma subárvore, escalar, tabela, entrada ou coluna MIB.',
  createAgent: 'Criar agente para MIB ao vivo',
  title: 'MIB ao vivo',
  profilesNotReady: 'O armazenamento de perfis de agente não está pronto para alterações.',
  focusSearch: 'Focar a busca no catálogo MIB ao vivo',
  refreshScope: 'Atualizar o escopo MIB ao vivo',
  scanRunning: 'Já há uma varredura MIB ao vivo em execução.',
  resumeFirst: 'Retome a atualização automática antes de iniciar uma nova varredura.',
  chooseAgentScope: 'Primeiro escolha um agente salvo e um escopo MIB.',
  stopScan: 'Parar varredura MIB ao vivo',
  noScan: 'Não há varredura MIB ao vivo em execução.',
  resumeRefresh: 'Retomar a atualização automática do MIB ao vivo',
  notPaused: 'A atualização automática não está pausada.',
  stepTarget: 'Escolha um destino',
  stepScope: 'Escolha o escopo MIB',
  stepValues: 'Veja os valores ao vivo',
  stepNumber: 'Etapa {{number}}',
  chooseTargetFirst: 'Escolha um destino e um escopo',
  valuesAppear: 'Os valores aparecem aqui.',
  scopeTitle: 'Escopo MIB',
  searchCatalog: 'Buscar no catálogo MIB',
  searchPlaceholder: 'Nome, OID ou descrição…',
  waitingTyping: 'Aguardando você terminar de digitar…',
  searching: 'Buscando em nomes, OIDs e descrições das MIBs carregadas…',
  openingScope: 'Abrindo o escopo MIB selecionado…',
  searchFailed: 'A busca falhou.',
  useAsScope: 'Usar {{name}} em {{oid}} como escopo MIB ao vivo',
  noMatches: 'Nenhuma correspondência no catálogo',
  noNodes: 'Nenhum nó MIB',
  importToPopulate: 'Importe MIBs aqui para preencher os nós de MIB ao vivo.',
  liveValues: 'Valores ao vivo',
  chooseFromTree: 'Escolha um escopo na árvore',
  resume: 'Retomar',
  stop: 'Parar',
  refresh: 'Atualizar',
  adHocUpper: 'TEMPORÁRIO',
  noTarget: 'Sem destino',
  adHoc: 'Temporário',
  noTargetHint: 'Nenhum destino configurado. Crie aqui um agente salvo para começar a varrer.',
  newProfile: 'Novo perfil',
  createAgentHint: 'Salve o destino uma vez e depois alterne agentes pela barra do MIB ao vivo.',
  createSelect: 'Criar e selecionar',
  noValues: 'Nenhum valor carregado',
  chooseMibScope: 'Escolha um escopo MIB',
  refreshOrEnable: 'Atualize o escopo ou habilite objetos somente leitura em Configurações.',
  subtreeBecomes: 'A subárvore selecionada vira uma árvore de documento viva e editável.',
  editInstance: 'Editar a instância {{propertyKey}} de {{name}}',
  ciscoNeedsVarbind: 'O controle de transferência Cisco exige ao menos um varbind de controle.',
  workflowFailed: 'O fluxo de arquivo falhou',
  numericValue: 'Valor numérico',
  ipAddress: 'Endereço IP',
  oidValue: 'Identificador de objeto',
  value: 'Valor',
  apply: 'Aplicar',
  save: 'Salvar',
  useDevice: 'Usar o do dispositivo',
  reapplyDraft: 'Reaplicar rascunho',
  fileWorkflow: 'Fluxo de arquivo',
  setImmediately: 'O dispositivo receberá um SNMP Set imediatamente após a confirmação.',
  cancel: 'Cancelar',
  applySet: 'Aplicar Set',
  confirmedValue: 'Valor confirmado',
  newValue: 'Novo valor',
  stagedPrivately:
    'O arquivo é preparado em área privada, tem o tamanho verificado e é descartado após sucesso ou falha.',
  chooseFileStart: 'Escolher arquivo e iniciar',
  adapter: 'Adaptador',
  blockOid: 'OID de bloco',
  chunkBytes: 'Bytes por bloco',
  vendorMapping:
    'Sequências de credencial, início e fim específicas do fabricante exigem um mapeamento explícito do adaptador.',
  tftpBind: 'Endereço de escuta TFTP',
  tftpPort: 'Porta TFTP',
  controlVarbinds: 'Varbinds de controle (JSON)',
  ciscoRowHint:
    'Use o índice de linha da MIB Cisco carregada e inclua os objetos de controle de protocolo, endereço do servidor, nome do arquivo e RowStatus. Transferências gerenciadas precisam ser habilitadas em Configurações.',
  catalogMatches_zero: '{{count}} correspondências no catálogo',
  catalogMatches_one: '{{count}} correspondência no catálogo',
  catalogMatches_two: '{{count}} correspondências no catálogo',
  catalogMatches_few: '{{count}} correspondências no catálogo',
  catalogMatches_many: '{{count}} correspondências no catálogo',
  catalogMatches_other: '{{count}} correspondências no catálogo',
  visibleNodes_zero: '{{count}} nós visíveis',
  visibleNodes_one: '{{count}} nó visível',
  visibleNodes_two: '{{count}} nós visíveis',
  visibleNodes_few: '{{count}} nós visíveis',
  visibleNodes_many: '{{count}} nós visíveis',
  visibleNodes_other: '{{count}} nós visíveis',
  scanWorkers_zero: '{{count}} processos de varredura',
  scanWorkers_one: '{{count}} processo de varredura',
  scanWorkers_two: '{{count}} processos de varredura',
  scanWorkers_few: '{{count}} processos de varredura',
  scanWorkers_many: '{{count}} processos de varredura',
  scanWorkers_other: '{{count}} processos de varredura',
  valueCount_zero: '{{count}} valores',
  valueCount_one: '{{count}} valor',
  valueCount_two: '{{count}} valores',
  valueCount_few: '{{count}} valores',
  valueCount_many: '{{count}} valores',
  valueCount_other: '{{count}} valores',
  scanFailed_zero:
    '{{count}} tarefas de varredura falharam. Os valores obtidos continuam disponíveis.',
  scanFailed_one: '{{count}} tarefa de varredura falhou. Os valores obtidos continuam disponíveis.',
  scanFailed_two:
    '{{count}} tarefas de varredura falharam. Os valores obtidos continuam disponíveis.',
  scanFailed_few:
    '{{count}} tarefas de varredura falharam. Os valores obtidos continuam disponíveis.',
  scanFailed_many:
    '{{count}} tarefas de varredura falharam. Os valores obtidos continuam disponíveis.',
  scanFailed_other:
    '{{count}} tarefas de varredura falharam. Os valores obtidos continuam disponíveis.',
  missedValues_zero:
    'A conexão perdeu {{count}} valores transmitidos. Atualize este escopo para reconciliá-los.',
  missedValues_one:
    'A conexão perdeu {{count}} valor transmitido. Atualize este escopo para reconciliá-lo.',
  missedValues_two:
    'A conexão perdeu {{count}} valores transmitidos. Atualize este escopo para reconciliá-los.',
  missedValues_few:
    'A conexão perdeu {{count}} valores transmitidos. Atualize este escopo para reconciliá-los.',
  missedValues_many:
    'A conexão perdeu {{count}} valores transmitidos. Atualize este escopo para reconciliá-los.',
  missedValues_other:
    'A conexão perdeu {{count}} valores transmitidos. Atualize este escopo para reconciliá-los.',
  scanning: 'Varrendo {{name}}…',
  scope: 'escopo',
  expandBranch: 'Expandir {{label}}, {{values}}',
  collapseBranch: 'Recolher {{label}}, {{values}}',
  expand: 'Expandir',
  collapse: 'Recolher',
  sizeRange: 'de {{min}} a {{max}} bytes',
  or: ' ou ',
  sizeError: 'O arquivo deve atender ao tamanho definido na MIB: {{ranges}}.',
  updatedAt: '{{type}} · atualizado {{time}}',
  fileWorkflowTitle: 'Fluxo de arquivo · {{name}}',
  applyTitle: 'Aplicar {{name}}?',
  phase_unqueried: 'Não consultado',
  phase_queued: 'Na fila',
  phase_loading: 'Carregando',
  phase_fresh: 'Atualizado',
  phase_stale: 'Desatualizado',
  phase_dirty: 'Não aplicado',
  phase_conflict: 'Conflito',
  'phase_awaiting-confirmation': 'AGUARDANDO CONFIRMAÇÃO',
  phase_updating: 'Atualizando',
  phase_success: 'Sucesso',
  'phase_error-reverted': 'ERRO, VALOR RESTAURADO',
  phase_mismatch: 'Divergente',
  phase_uncertain: 'Incerto',
  headerSubtitle: 'POR ÁRVORE · EM FLUXO · POR TIPO · TRANSACIONAL',
  noValue: 'sem valor',
  scan_paused: 'Pausado',
  scan_incomplete: 'Incompleto',
  scan_idle: 'Ocioso',
  scan_started: 'Iniciado',
  scan_running: 'Em execução',
  scan_done: 'Concluído',
  scan_partial: 'Parcial',
  scan_error: 'Erro',
  scan_cancelled: 'Cancelado',
  accessUnknown: 'Desconhecido',
};

export const liveMibsUiFr: LiveMibsUiMessages = {
  profileCreated: 'Profil créé et sélectionné',
  objectGone: 'L’objet MIB n’est plus disponible : {{oid}}',
  loadingSettings: 'Chargement des paramètres de l’agent sélectionné.',
  chooseTarget:
    'Choisissez d’abord un agent enregistré ou saisissez une cible ponctuelle dans Requête.',
  chooseScope:
    'Choisissez d’abord un sous-arbre, un scalaire, une table, une entrée ou une colonne MIB.',
  createAgent: 'Créer un agent MIB en direct',
  title: 'MIB en direct',
  profilesNotReady: 'Le stockage des profils d’agent n’est pas prêt pour les modifications.',
  focusSearch: 'Activer la recherche du catalogue MIB en direct',
  refreshScope: 'Actualiser la portée MIB en direct',
  scanRunning: 'Une analyse MIB en direct est déjà en cours.',
  resumeFirst: 'Reprenez l’actualisation automatique avant de lancer une nouvelle analyse.',
  chooseAgentScope: 'Choisissez d’abord un agent enregistré et une portée MIB.',
  stopScan: 'Arrêter l’analyse MIB en direct',
  noScan: 'Aucune analyse MIB en direct en cours.',
  resumeRefresh: 'Reprendre l’actualisation automatique MIB en direct',
  notPaused: 'L’actualisation automatique n’est pas suspendue.',
  stepTarget: 'Choisissez une cible',
  stepScope: 'Choisissez la portée MIB',
  stepValues: 'Consultez les valeurs en direct',
  stepNumber: 'Étape {{number}}',
  chooseTargetFirst: 'Choisissez une cible et une portée',
  valuesAppear: 'Les valeurs apparaissent ici.',
  scopeTitle: 'Portée MIB',
  searchCatalog: 'Rechercher dans le catalogue MIB',
  searchPlaceholder: 'Nom, OID ou description…',
  waitingTyping: 'En attente de la fin de la saisie…',
  searching: 'Recherche dans les noms, OID et descriptions des MIB chargées…',
  openingScope: 'Ouverture de la portée MIB sélectionnée…',
  searchFailed: 'La recherche a échoué.',
  useAsScope: 'Utiliser {{name}} en {{oid}} comme portée MIB en direct',
  noMatches: 'Aucune correspondance dans le catalogue',
  noNodes: 'Aucun nœud MIB',
  importToPopulate: 'Importez des MIB ici pour alimenter les nœuds MIB en direct.',
  liveValues: 'Valeurs en direct',
  chooseFromTree: 'Choisissez une portée dans l’arbre',
  resume: 'Reprendre',
  stop: 'Arrêter',
  refresh: 'Actualiser',
  adHocUpper: 'PONCTUEL',
  noTarget: 'Sans cible',
  adHoc: 'Ponctuel',
  noTargetHint: 'Aucune cible configurée. Créez ici un agent enregistré pour lancer l’analyse.',
  newProfile: 'Nouveau profil',
  createAgentHint:
    'Enregistrez la cible une fois, puis changez d’agent depuis la barre MIB en direct.',
  createSelect: 'Créer et sélectionner',
  noValues: 'Aucune valeur chargée',
  chooseMibScope: 'Choisissez une portée MIB',
  refreshOrEnable:
    'Actualisez la portée ou activez les objets en lecture seule dans les Paramètres.',
  subtreeBecomes: 'Le sous-arbre sélectionné devient un arbre de document actif et modifiable.',
  editInstance: 'Modifier l’instance {{propertyKey}} de {{name}}',
  ciscoNeedsVarbind: 'Le contrôle de transfert Cisco exige au moins un varbind de contrôle.',
  workflowFailed: 'Le flux de fichier a échoué',
  numericValue: 'Valeur numérique',
  ipAddress: 'Adresse IP',
  oidValue: 'Identifiant d’objet',
  value: 'Valeur',
  apply: 'Appliquer',
  save: 'Enregistrer',
  useDevice: 'Utiliser celle de l’appareil',
  reapplyDraft: 'Réappliquer le brouillon',
  fileWorkflow: 'Flux de fichier',
  setImmediately: 'L’appareil recevra un SNMP Set immédiatement après confirmation.',
  cancel: 'Annuler',
  applySet: 'Appliquer le Set',
  confirmedValue: 'Valeur confirmée',
  newValue: 'Nouvelle valeur',
  stagedPrivately:
    'Le fichier est préparé en privé, sa taille est vérifiée, puis il est supprimé après succès ou échec.',
  chooseFileStart: 'Choisir un fichier et démarrer',
  adapter: 'Adaptateur',
  blockOid: 'OID de bloc',
  chunkBytes: 'Octets par fragment',
  vendorMapping:
    'Les séquences propriétaires d’identification, de début et de fin exigent une correspondance d’adaptateur explicite.',
  tftpBind: 'Adresse d’écoute TFTP',
  tftpPort: 'Port TFTP',
  controlVarbinds: 'Varbinds de contrôle (JSON)',
  ciscoRowHint:
    'Utilisez l’index de ligne de la MIB Cisco chargée et incluez les objets de contrôle du protocole, de l’adresse du serveur, du nom de fichier et de RowStatus. Les transferts gérés doivent être activés dans les Paramètres.',
  catalogMatches_zero: '{{count}} correspondances dans le catalogue',
  catalogMatches_one: '{{count}} correspondance dans le catalogue',
  catalogMatches_two: '{{count}} correspondances dans le catalogue',
  catalogMatches_few: '{{count}} correspondances dans le catalogue',
  catalogMatches_many: '{{count}} correspondances dans le catalogue',
  catalogMatches_other: '{{count}} correspondances dans le catalogue',
  visibleNodes_zero: '{{count}} nœuds visibles',
  visibleNodes_one: '{{count}} nœud visible',
  visibleNodes_two: '{{count}} nœuds visibles',
  visibleNodes_few: '{{count}} nœuds visibles',
  visibleNodes_many: '{{count}} nœuds visibles',
  visibleNodes_other: '{{count}} nœuds visibles',
  scanWorkers_zero: '{{count}} tâches d’analyse',
  scanWorkers_one: '{{count}} tâche d’analyse',
  scanWorkers_two: '{{count}} tâches d’analyse',
  scanWorkers_few: '{{count}} tâches d’analyse',
  scanWorkers_many: '{{count}} tâches d’analyse',
  scanWorkers_other: '{{count}} tâches d’analyse',
  valueCount_zero: '{{count}} valeurs',
  valueCount_one: '{{count}} valeur',
  valueCount_two: '{{count}} valeurs',
  valueCount_few: '{{count}} valeurs',
  valueCount_many: '{{count}} valeurs',
  valueCount_other: '{{count}} valeurs',
  scanFailed_zero:
    '{{count}} tâches d’analyse ont échoué. Les valeurs obtenues restent disponibles.',
  scanFailed_one: '{{count}} tâche d’analyse a échoué. Les valeurs obtenues restent disponibles.',
  scanFailed_two:
    '{{count}} tâches d’analyse ont échoué. Les valeurs obtenues restent disponibles.',
  scanFailed_few:
    '{{count}} tâches d’analyse ont échoué. Les valeurs obtenues restent disponibles.',
  scanFailed_many:
    '{{count}} tâches d’analyse ont échoué. Les valeurs obtenues restent disponibles.',
  scanFailed_other:
    '{{count}} tâches d’analyse ont échoué. Les valeurs obtenues restent disponibles.',
  missedValues_zero:
    'La connexion a manqué {{count}} valeurs diffusées. Actualisez cette portée pour les réconcilier.',
  missedValues_one:
    'La connexion a manqué {{count}} valeur diffusée. Actualisez cette portée pour la réconcilier.',
  missedValues_two:
    'La connexion a manqué {{count}} valeurs diffusées. Actualisez cette portée pour les réconcilier.',
  missedValues_few:
    'La connexion a manqué {{count}} valeurs diffusées. Actualisez cette portée pour les réconcilier.',
  missedValues_many:
    'La connexion a manqué {{count}} valeurs diffusées. Actualisez cette portée pour les réconcilier.',
  missedValues_other:
    'La connexion a manqué {{count}} valeurs diffusées. Actualisez cette portée pour les réconcilier.',
  scanning: 'Analyse de {{name}}…',
  scope: 'portée',
  expandBranch: 'Développer {{label}}, {{values}}',
  collapseBranch: 'Réduire {{label}}, {{values}}',
  expand: 'Développer',
  collapse: 'Réduire',
  sizeRange: 'de {{min}} à {{max}} octets',
  or: ' ou ',
  sizeError: 'Le fichier doit respecter la taille définie par la MIB : {{ranges}}.',
  updatedAt: '{{type}} · mis à jour {{time}}',
  fileWorkflowTitle: 'Flux de fichier · {{name}}',
  applyTitle: 'Appliquer {{name}} ?',
  phase_unqueried: 'Non interrogé',
  phase_queued: 'En file',
  phase_loading: 'Chargement',
  phase_fresh: 'À jour',
  phase_stale: 'Périmé',
  phase_dirty: 'Modifié',
  phase_conflict: 'Conflit',
  'phase_awaiting-confirmation': 'CONFIRMATION ATTENDUE',
  phase_updating: 'Mise à jour',
  phase_success: 'Réussi',
  'phase_error-reverted': 'ERREUR, VALEUR RÉTABLIE',
  phase_mismatch: 'Divergence',
  phase_uncertain: 'Incertain',
  headerSubtitle: 'PAR ARBRE · EN FLUX · TYPÉ · TRANSACTIONNEL',
  noValue: 'aucune valeur',
  scan_paused: 'Suspendu',
  scan_incomplete: 'Incomplet',
  scan_idle: 'Inactif',
  scan_started: 'Démarré',
  scan_running: 'En cours',
  scan_done: 'Terminé',
  scan_partial: 'Partiel',
  scan_error: 'Erreur',
  scan_cancelled: 'Annulé',
  accessUnknown: 'Inconnu',
};

export const liveMibsUiAr: LiveMibsUiMessages = {
  profileCreated: 'تم إنشاء الملف الشخصي وتحديده',
  objectGone: 'كائن MIB لم يعد متاحًا: {{oid}}',
  loadingSettings: 'جارٍ تحميل إعدادات العميل المحدد.',
  chooseTarget: 'اختر أولًا عميلًا محفوظًا أو أدخل هدفًا مؤقتًا في الاستعلام.',
  chooseScope: 'اختر أولًا شجرة فرعية أو قيمة مفردة أو جدولًا أو إدخالًا أو عمودًا من MIB.',
  createAgent: 'إنشاء عميل MIB مباشر',
  title: 'MIB المباشرة',
  profilesNotReady: 'مخزن ملفات العملاء غير جاهز للتغييرات.',
  focusSearch: 'التركيز على بحث فهرس MIB المباشرة',
  refreshScope: 'تحديث نطاق MIB المباشرة',
  scanRunning: 'يوجد فحص MIB مباشر قيد التشغيل بالفعل.',
  resumeFirst: 'استأنف التحديث التلقائي قبل بدء فحص جديد.',
  chooseAgentScope: 'اختر أولًا عميلًا محفوظًا ونطاق MIB.',
  stopScan: 'إيقاف فحص MIB المباشر',
  noScan: 'لا يوجد فحص MIB مباشر قيد التشغيل.',
  resumeRefresh: 'استئناف التحديث التلقائي لـ MIB المباشرة',
  notPaused: 'التحديث التلقائي غير متوقف مؤقتًا.',
  stepTarget: 'اختر هدفًا',
  stepScope: 'اختر نطاق MIB',
  stepValues: 'اعرض القيم المباشرة',
  stepNumber: 'الخطوة {{number}}',
  chooseTargetFirst: 'اختر هدفًا ونطاقًا',
  valuesAppear: 'تظهر القيم هنا.',
  scopeTitle: 'نطاق MIB',
  searchCatalog: 'البحث في فهرس MIB',
  searchPlaceholder: 'الاسم أو OID أو الوصف…',
  waitingTyping: 'بانتظار انتهائك من الكتابة…',
  searching: 'جارٍ البحث في أسماء MIB المحمَّلة ومعرّفاتها وأوصافها…',
  openingScope: 'جارٍ فتح نطاق MIB المحدد…',
  searchFailed: 'فشل البحث.',
  useAsScope: 'استخدام {{name}} عند {{oid}} كنطاق MIB مباشر',
  noMatches: 'لا توجد نتائج مطابقة في الفهرس',
  noNodes: 'لا توجد عقد MIB',
  importToPopulate: 'استورد ملفات MIB هنا لملء عقد MIB المباشرة.',
  liveValues: 'القيم المباشرة',
  chooseFromTree: 'اختر نطاقًا من الشجرة',
  resume: 'استئناف',
  stop: 'إيقاف',
  refresh: 'تحديث',
  adHocUpper: 'مؤقت',
  noTarget: 'لا هدف',
  adHoc: 'مؤقت',
  noTargetHint: 'لم يتم إعداد أي هدف. أنشئ هنا عميلًا محفوظًا لبدء الفحص.',
  newProfile: 'ملف شخصي جديد',
  createAgentHint: 'احفظ الهدف مرة واحدة ثم بدّل العملاء من شريط MIB المباشرة.',
  createSelect: 'إنشاء وتحديد',
  noValues: 'لا توجد قيم محمَّلة',
  chooseMibScope: 'اختر نطاق MIB',
  refreshOrEnable: 'حدّث النطاق أو فعّل كائنات القراءة فقط من الإعدادات.',
  subtreeBecomes: 'تتحول الشجرة الفرعية المحددة إلى مستند شجري حي وقابل للتحرير.',
  editInstance: 'تحرير المثيل {{propertyKey}} من {{name}}',
  ciscoNeedsVarbind: 'يتطلب التحكم بنقل Cisco متغير ربط (varbind) واحدًا على الأقل.',
  workflowFailed: 'فشل سير عمل الملف',
  numericValue: 'قيمة رقمية',
  ipAddress: 'عنوان IP',
  oidValue: 'معرّف الكائن',
  value: 'القيمة',
  apply: 'تطبيق',
  save: 'حفظ',
  useDevice: 'استخدام قيمة الجهاز',
  reapplyDraft: 'إعادة تطبيق المسودة',
  fileWorkflow: 'سير عمل الملف',
  setImmediately: 'سيستلم الجهاز أمر SNMP Set فور التأكيد.',
  cancel: 'إلغاء',
  applySet: 'تطبيق Set',
  confirmedValue: 'القيمة المؤكدة',
  newValue: 'القيمة الجديدة',
  stagedPrivately: 'يُجهَّز الملف بشكل خاص ويُفحص حجمه ثم يُتخلَّص منه بعد النجاح أو الفشل.',
  chooseFileStart: 'اختيار ملف والبدء',
  adapter: 'المهايئ',
  blockOid: 'OID الكتلة',
  chunkBytes: 'بايتات كل جزء',
  vendorMapping: 'تتطلب تسلسلات الاعتماد والبدء والإنهاء الخاصة بالمورّد ربطًا صريحًا للمهايئ.',
  tftpBind: 'عنوان ربط TFTP',
  tftpPort: 'منفذ TFTP',
  controlVarbinds: 'متغيرات ربط التحكم (JSON)',
  ciscoRowHint:
    'استخدم فهرس الصف من MIB الخاصة بـ Cisco المحمَّلة وضمّن كائنات التحكم للبروتوكول وعنوان الخادم واسم الملف وRowStatus. يجب تفعيل عمليات النقل المُدارة من الإعدادات.',
  catalogMatches_zero: 'لا نتائج في الفهرس',
  catalogMatches_one: 'نتيجة واحدة في الفهرس',
  catalogMatches_two: 'نتيجتان في الفهرس',
  catalogMatches_few: '{{count}} نتائج في الفهرس',
  catalogMatches_many: '{{count}} نتيجة في الفهرس',
  catalogMatches_other: '{{count}} نتيجة في الفهرس',
  visibleNodes_zero: 'لا عقد ظاهرة',
  visibleNodes_one: 'عقدة ظاهرة واحدة',
  visibleNodes_two: 'عقدتان ظاهرتان',
  visibleNodes_few: '{{count}} عقد ظاهرة',
  visibleNodes_many: '{{count}} عقدة ظاهرة',
  visibleNodes_other: '{{count}} عقدة ظاهرة',
  scanWorkers_zero: 'لا عمال فحص',
  scanWorkers_one: 'عامل فحص واحد',
  scanWorkers_two: 'عاملا فحص',
  scanWorkers_few: '{{count}} عمال فحص',
  scanWorkers_many: '{{count}} عامل فحص',
  scanWorkers_other: '{{count}} عامل فحص',
  valueCount_zero: 'لا قيم',
  valueCount_one: 'قيمة واحدة',
  valueCount_two: 'قيمتان',
  valueCount_few: '{{count}} قيم',
  valueCount_many: '{{count}} قيمة',
  valueCount_other: '{{count}} قيمة',
  scanFailed_zero: 'لم تفشل أي مهمة فحص. تبقى القيم الناجحة متاحة.',
  scanFailed_one: 'فشلت مهمة فحص واحدة. تبقى القيم الناجحة متاحة.',
  scanFailed_two: 'فشلت مهمتا فحص. تبقى القيم الناجحة متاحة.',
  scanFailed_few: 'فشلت {{count}} مهام فحص. تبقى القيم الناجحة متاحة.',
  scanFailed_many: 'فشلت {{count}} مهمة فحص. تبقى القيم الناجحة متاحة.',
  scanFailed_other: 'فشلت {{count}} مهمة فحص. تبقى القيم الناجحة متاحة.',
  missedValues_zero: 'لم تفقد الاتصال أي قيمة. حدّث النطاق للمطابقة.',
  missedValues_one: 'فقد الاتصال قيمة واحدة من البث. حدّث هذا النطاق للمطابقة.',
  missedValues_two: 'فقد الاتصال قيمتين من البث. حدّث هذا النطاق للمطابقة.',
  missedValues_few: 'فقد الاتصال {{count}} قيم من البث. حدّث هذا النطاق للمطابقة.',
  missedValues_many: 'فقد الاتصال {{count}} قيمة من البث. حدّث هذا النطاق للمطابقة.',
  missedValues_other: 'فقد الاتصال {{count}} قيمة من البث. حدّث هذا النطاق للمطابقة.',
  scanning: 'جارٍ فحص {{name}}…',
  scope: 'النطاق',
  expandBranch: 'توسيع {{label}}، {{values}}',
  collapseBranch: 'طي {{label}}، {{values}}',
  expand: 'توسيع',
  collapse: 'طي',
  sizeRange: '{{min}}..{{max}} بايت',
  or: ' أو ',
  sizeError: 'يجب أن يطابق الملف الحجم المحدد في MIB: {{ranges}}.',
  updatedAt: '{{type}} · تم التحديث {{time}}',
  fileWorkflowTitle: 'سير عمل الملف · {{name}}',
  applyTitle: 'تطبيق {{name}}؟',
  phase_unqueried: 'لم يُستعلم',
  phase_queued: 'في الانتظار',
  phase_loading: 'جارٍ التحميل',
  phase_fresh: 'محدَّث',
  phase_stale: 'قديم',
  phase_dirty: 'غير مطبَّق',
  phase_conflict: 'تعارض',
  'phase_awaiting-confirmation': 'بانتظار التأكيد',
  phase_updating: 'جارٍ التحديث',
  phase_success: 'نجاح',
  'phase_error-reverted': 'خطأ، استُعيدت القيمة',
  phase_mismatch: 'عدم تطابق',
  phase_uncertain: 'غير مؤكد',
  headerSubtitle: 'حسب الشجرة · بث متدفق · حسب النوع · معاملاتي',
  noValue: 'لا قيمة',
  scan_paused: 'متوقف مؤقتًا',
  scan_incomplete: 'غير مكتمل',
  scan_idle: 'خامل',
  scan_started: 'بدأ',
  scan_running: 'قيد التشغيل',
  scan_done: 'اكتمل',
  scan_partial: 'جزئي',
  scan_error: 'خطأ',
  scan_cancelled: 'أُلغي',
  accessUnknown: 'غير معروف',
};
