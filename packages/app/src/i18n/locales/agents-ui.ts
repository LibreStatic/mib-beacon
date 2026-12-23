export interface AgentsUiMessages {
  refreshAgents: string;
  agents: string;
  createProfile: string;
  storageNotReady: string;
  showProfiles: string;
  showGroups: string;
  reconcileState: string;
  noReconcile: string;
  retryChange: string;
  noRetry: string;
  acknowledgeError: string;
  noAcknowledge: string;
  profileSaved: string;
  profileCreated: string;
  savedNotRefreshed: string;
  createUnconfirmed: string;
  restoredProfile: string;
  profileGone: string;
  saveUnconfirmed: string;
  testNotRefreshed: string;
  deleteUnconfirmed: string;
  profileDeleted: string;
  deletedNotRefreshed: string;
  subtitle: string;
  reconcile: string;
  retry: string;
  acknowledgeUncertainty: string;
  acknowledge: string;
  section: string;
  profilesCount: string;
  groupsCount: string;
  savedAgents: string;
  newProfile: string;
  noProfiles: string;
  addProfile: string;
  lastUsed: string;
  neverUsed: string;
  columnAddress: string;
  columnVersion: string;
  columnLastUsed: string;
  columnStatus: string;
  statusConnected: string;
  statusFailed: string;
  statusNotTested: string;
  actionsFor: string;
  keyringHint: string;
  keyringUnreadable: string;
  edit: string;
  test: string;
  testing: string;
  delete: string;
  deleting: string;
  connected: string;
  groupsTitle: string;
  groupName: string;
  needProfile: string;
  selectOne: string;
  createGroup: string;
  memberCount_zero: string;
  memberCount_one: string;
  memberCount_two: string;
  memberCount_few: string;
  memberCount_many: string;
  memberCount_other: string;
  deleteTitle: string;
  cancel: string;
  deleteBody: string;
  editProfile: string;
  saveChanges: string;
  createProfileShort: string;
  saving: string;
  creating: string;
  name: string;
  host: string;
  port: string;
  timeoutMs: string;
  retries: string;
  nonRepeaters: string;
  maxRepetitions: string;
  communityKeep: string;
  community: string;
  user: string;
  authProtocol: string;
  authPassKeep: string;
  authPass: string;
  privProtocol: string;
  privPassKeep: string;
  privPass: string;
  contextName: string;
  contextEngineId: string;
  securityLevel: string;
  snmpVersion: string;
  transport: string;
  writeOnly: string;
  reconcileAgents: string;
  acknowledgeReenter: string;
  acknowledgeConflict: string;
  rejected: string;
  rejectedReenter: string;
  loadingConfirmed: string;
  changesQueued: string;
  queuedSuffix: string;
  updating: string;
  agentsLower: string;
  configSaved: string;
  changeRejected: string;
  changeUncertain: string;
  remoteConflict: string;
  reenterBeforeRetry: string;
  savedCount_zero: string;
  savedCount_one: string;
  savedCount_two: string;
  savedCount_few: string;
  savedCount_many: string;
  savedCount_other: string;
  remoteMissing: string;
  resultConflict: string;
  resolvePrevious: string;
  previousFailed: string;
}

export const agentsUiEn: AgentsUiMessages = {
  refreshAgents: 'Refresh agents and groups',
  agents: 'Agents',
  createProfile: 'Create agent profile',
  storageNotReady: 'Agent profile storage is not ready for changes.',
  showProfiles: 'Show agent profiles',
  showGroups: 'Show agent groups',
  reconcileState: 'Reconcile agent state',
  noReconcile: 'Agent state does not require reconciliation.',
  retryChange: 'Retry failed agent change',
  noRetry: 'There is no retryable agent change.',
  acknowledgeError: 'Acknowledge agent state error',
  noAcknowledge: 'There is no acknowledgeable agent state error.',
  profileSaved: 'Profile saved',
  profileCreated: 'Profile created',
  savedNotRefreshed:
    'Profile saved, but the list could not be refreshed. Confirmed values are shown.',
  createUnconfirmed:
    '{{message}} — The create outcome could not be confirmed. Check the list before retrying.',
  restoredProfile: '{{message}} — Restored the last confirmed profile values.',
  profileGone: '{{message}} — The profile no longer exists.',
  saveUnconfirmed:
    '{{message}} — The save outcome could not be confirmed. Retry or reopen the profile.',
  testNotRefreshed: 'Connection succeeded, but profile metadata could not be refreshed.',
  deleteUnconfirmed: '{{message}} — The delete outcome could not be confirmed.',
  profileDeleted: 'Profile deleted',
  deletedNotRefreshed: 'Profile deleted, but related lists could not be refreshed.',
  subtitle: 'ENCRYPTED CREDENTIALS · CONNECTION TESTS · REUSABLE GROUPS',
  reconcile: 'Reconcile',
  retry: 'Retry',
  acknowledgeUncertainty: 'Acknowledge uncertainty',
  acknowledge: 'Acknowledge',
  section: 'Agent management section',
  profilesCount: 'Profiles ({{total}})',
  groupsCount: 'Groups ({{total}})',
  savedAgents: 'Saved agents',
  newProfile: 'New profile',
  noProfiles: 'No saved profiles yet.',
  addProfile: 'Add profile',
  lastUsed: 'Last used {{when}}',
  neverUsed: 'Never used',
  columnAddress: 'Address',
  columnVersion: 'Version',
  columnLastUsed: 'Last used',
  columnStatus: 'Status',
  statusConnected: 'Connected',
  statusFailed: 'Failed',
  statusNotTested: 'Not tested',
  actionsFor: 'Actions for {{name}}',
  keyringHint:
    'Credentials are stored in the system keyring. Check that one is installed and unlocked, then try again.',
  keyringUnreadable:
    'The stored credentials cannot be read because the system keyring is unavailable. Unlock or install it, then test again.',
  edit: 'Edit',
  test: 'Test',
  testing: 'Testing…',
  delete: 'Delete',
  deleting: 'Deleting…',
  connected: 'Connection succeeded · {{ms}} ms',
  groupsTitle: 'Agent groups',
  groupName: 'Group name',
  needProfile: 'Create a saved profile here before assembling a group.',
  selectOne: 'Select at least one saved profile before creating a group.',
  createGroup: 'Create group',
  memberCount_zero: '{{count}} agents',
  memberCount_one: '{{count}} agent',
  memberCount_two: '{{count}} agents',
  memberCount_few: '{{count}} agents',
  memberCount_many: '{{count}} agents',
  memberCount_other: '{{count}} agents',
  deleteTitle: 'Delete agent profile?',
  cancel: 'Cancel',
  deleteBody:
    'This removes the saved target and its encrypted credentials. Agent groups will be refreshed automatically.',
  editProfile: 'Edit profile',
  saveChanges: 'Save changes',
  createProfileShort: 'Create profile',
  saving: 'Saving…',
  creating: 'Creating…',
  name: 'Name',
  host: 'Host',
  port: 'Port',
  timeoutMs: 'Timeout ms',
  retries: 'Retries',
  nonRepeaters: 'GetBulk non-repeaters',
  maxRepetitions: 'GetBulk max repetitions',
  communityKeep: 'Community (blank keeps saved value)',
  community: 'Community',
  user: 'User',
  authProtocol: 'Authentication protocol',
  authPassKeep: 'Auth password (blank keeps saved value)',
  authPass: 'Auth password',
  privProtocol: 'Privacy protocol',
  privPassKeep: 'Privacy password (blank keeps saved value)',
  privPass: 'Privacy password',
  contextName: 'Context name',
  contextEngineId: 'Context engine id',
  securityLevel: 'Security level',
  snmpVersion: 'SNMP version',
  transport: 'Transport',
  writeOnly: 'Passwords are write-only and stored through the platform encrypted secret store.',
  reconcileAgents: 'Reconcile agents',
  acknowledgeReenter: 'Acknowledge and re-enter',
  acknowledgeConflict: 'Acknowledge conflict',
  rejected: 'The engine rejected the credential-bearing agent change.',
  rejectedReenter:
    'The engine rejected the credential-bearing agent change. Re-enter credentials to retry.',
  loadingConfirmed: 'Loading confirmed agents…',
  changesQueued: '{{queued}} agent change(s) queued',
  queuedSuffix: '{{queued}} queued',
  updating: 'Updating {{active}}…',
  agentsLower: 'agents',
  configSaved: 'Agent configuration saved and confirmed',
  changeRejected: 'Change rejected; last-confirmed agents restored',
  changeUncertain: 'Agent change outcome uncertain; reconcile with the engine',
  remoteConflict: 'Remote agent configuration conflict; reconcile or acknowledge',
  reenterBeforeRetry: 'Re-enter credentials before retrying.',
  savedCount_zero: '{{count}} saved agents',
  savedCount_one: '{{count}} saved agent',
  savedCount_two: '{{count}} saved agents',
  savedCount_few: '{{count}} saved agents',
  savedCount_many: '{{count}} saved agents',
  savedCount_other: '{{count}} saved agents',
  remoteMissing: 'Remote authority does not contain {{change}}',
  resultConflict: 'Authoritative result conflicts with {{change}}',
  resolvePrevious: 'Resolve the previous agent change before submitting another.',
  previousFailed: 'Agent change cancelled because the previous change failed.',
};

export const agentsUiEs: AgentsUiMessages = {
  refreshAgents: 'Actualizar agentes y grupos',
  agents: 'Agentes',
  createProfile: 'Crear perfil de agente',
  storageNotReady: 'El almacenamiento de perfiles de agente todavía no admite cambios.',
  showProfiles: 'Mostrar perfiles de agente',
  showGroups: 'Mostrar grupos de agentes',
  reconcileState: 'Reconciliar el estado de los agentes',
  noReconcile: 'El estado de los agentes no necesita reconciliación.',
  retryChange: 'Reintentar el cambio de agente fallido',
  noRetry: 'No hay ningún cambio de agente para reintentar.',
  acknowledgeError: 'Aceptar el error de estado de los agentes',
  noAcknowledge: 'No hay ningún error de estado de agentes para aceptar.',
  profileSaved: 'Perfil guardado',
  profileCreated: 'Perfil creado',
  savedNotRefreshed:
    'El perfil se guardó, pero no se pudo actualizar la lista. Se muestran los valores confirmados.',
  createUnconfirmed:
    '{{message}} — No se pudo confirmar el resultado de la creación. Revisá la lista antes de reintentar.',
  restoredProfile: '{{message}} — Se restauraron los últimos valores confirmados del perfil.',
  profileGone: '{{message}} — El perfil ya no existe.',
  saveUnconfirmed:
    '{{message}} — No se pudo confirmar el resultado del guardado. Reintentá o volvé a abrir el perfil.',
  testNotRefreshed:
    'La conexión funcionó, pero no se pudieron actualizar los metadatos del perfil.',
  deleteUnconfirmed: '{{message}} — No se pudo confirmar el resultado de la eliminación.',
  profileDeleted: 'Perfil eliminado',
  deletedNotRefreshed:
    'El perfil se eliminó, pero no se pudieron actualizar las listas relacionadas.',
  subtitle: 'CREDENCIALES CIFRADAS · PRUEBAS DE CONEXIÓN · GRUPOS REUTILIZABLES',
  reconcile: 'Reconciliar',
  retry: 'Reintentar',
  acknowledgeUncertainty: 'Aceptar la incertidumbre',
  acknowledge: 'Entendido',
  section: 'Sección de administración de agentes',
  profilesCount: 'Perfiles ({{total}})',
  groupsCount: 'Grupos ({{total}})',
  savedAgents: 'Agentes guardados',
  newProfile: 'Perfil nuevo',
  noProfiles: 'Todavía no hay perfiles guardados.',
  addProfile: 'Agregar perfil',
  lastUsed: 'Último uso: {{when}}',
  neverUsed: 'Sin usar',
  columnAddress: 'Dirección',
  columnVersion: 'Versión',
  columnLastUsed: 'Último uso',
  columnStatus: 'Estado',
  statusConnected: 'Conectado',
  statusFailed: 'Falló',
  statusNotTested: 'Sin probar',
  actionsFor: 'Acciones de {{name}}',
  keyringHint:
    'Las credenciales se guardan en el llavero del sistema. Comprobá que haya uno instalado y desbloqueado y volvé a intentar.',
  keyringUnreadable:
    'No se pueden leer las credenciales guardadas porque el llavero del sistema no está disponible. Desbloquealo o instalalo y probá de nuevo.',
  edit: 'Editar',
  test: 'Probar',
  testing: 'Probando…',
  delete: 'Eliminar',
  deleting: 'Eliminando…',
  connected: 'Conexión correcta · {{ms}} ms',
  groupsTitle: 'Grupos de agentes',
  groupName: 'Nombre del grupo',
  needProfile: 'Creá un perfil guardado acá antes de armar un grupo.',
  selectOne: 'Seleccioná al menos un perfil guardado antes de crear un grupo.',
  createGroup: 'Crear grupo',
  memberCount_zero: '{{count}} agentes',
  memberCount_one: '{{count}} agente',
  memberCount_two: '{{count}} agentes',
  memberCount_few: '{{count}} agentes',
  memberCount_many: '{{count}} agentes',
  memberCount_other: '{{count}} agentes',
  deleteTitle: '¿Eliminar el perfil de agente?',
  cancel: 'Cancelar',
  deleteBody:
    'Esto elimina el destino guardado y sus credenciales cifradas. Los grupos de agentes se actualizan automáticamente.',
  editProfile: 'Editar perfil',
  saveChanges: 'Guardar cambios',
  createProfileShort: 'Crear perfil',
  saving: 'Guardando…',
  creating: 'Creando…',
  name: 'Nombre',
  host: 'Host',
  port: 'Puerto',
  timeoutMs: 'Tiempo de espera (ms)',
  retries: 'Reintentos',
  nonRepeaters: 'GetBulk non-repeaters (sin repetición)',
  maxRepetitions: 'GetBulk máximo de repeticiones',
  communityKeep: 'Comunidad (vacío conserva el valor guardado)',
  community: 'Comunidad',
  user: 'Usuario',
  authProtocol: 'Protocolo de autenticación',
  authPassKeep: 'Contraseña de autenticación (vacío conserva la guardada)',
  authPass: 'Contraseña de autenticación',
  privProtocol: 'Protocolo de privacidad',
  privPassKeep: 'Contraseña de privacidad (vacío conserva la guardada)',
  privPass: 'Contraseña de privacidad',
  contextName: 'Nombre de contexto',
  contextEngineId: 'ID de motor de contexto',
  securityLevel: 'Nivel de seguridad',
  snmpVersion: 'Versión SNMP',
  transport: 'Transporte',
  writeOnly:
    'Las contraseñas son de solo escritura y se guardan en el almacén cifrado de secretos de la plataforma.',
  reconcileAgents: 'Reconciliar agentes',
  acknowledgeReenter: 'Aceptar y volver a ingresar',
  acknowledgeConflict: 'Aceptar el conflicto',
  rejected: 'El motor rechazó el cambio de agente con credenciales.',
  rejectedReenter:
    'El motor rechazó el cambio de agente con credenciales. Volvé a ingresarlas para reintentar.',
  loadingConfirmed: 'Cargando los agentes confirmados…',
  changesQueued: 'Cambios de agentes en cola: {{queued}}',
  queuedSuffix: 'en cola: {{queued}}',
  updating: 'Actualizando {{active}}…',
  agentsLower: 'los agentes',
  configSaved: 'Configuración de agentes guardada y confirmada',
  changeRejected: 'Cambio rechazado; se restauraron los últimos agentes confirmados',
  changeUncertain: 'Resultado incierto del cambio de agente; reconciliá con el motor',
  remoteConflict: 'Conflicto en la configuración remota de agentes; reconciliá o aceptá',
  reenterBeforeRetry: 'Volvé a ingresar las credenciales antes de reintentar.',
  savedCount_zero: '{{count}} agentes guardados',
  savedCount_one: '{{count}} agente guardado',
  savedCount_two: '{{count}} agentes guardados',
  savedCount_few: '{{count}} agentes guardados',
  savedCount_many: '{{count}} agentes guardados',
  savedCount_other: '{{count}} agentes guardados',
  remoteMissing: 'El estado remoto no contiene {{change}}',
  resultConflict: 'El resultado confirmado entra en conflicto con {{change}}',
  resolvePrevious: 'Resolvé el cambio de agente anterior antes de enviar otro.',
  previousFailed: 'Se canceló el cambio de agente porque falló el anterior.',
};

export const agentsUiPt: AgentsUiMessages = {
  refreshAgents: 'Atualizar agentes e grupos',
  agents: 'Agentes',
  createProfile: 'Criar perfil de agente',
  storageNotReady: 'O armazenamento de perfis de agente não está pronto para alterações.',
  showProfiles: 'Mostrar perfis de agente',
  showGroups: 'Mostrar grupos de agentes',
  reconcileState: 'Reconciliar o estado dos agentes',
  noReconcile: 'O estado dos agentes não precisa de reconciliação.',
  retryChange: 'Repetir a alteração de agente que falhou',
  noRetry: 'Não há alteração de agente para repetir.',
  acknowledgeError: 'Reconhecer o erro de estado dos agentes',
  noAcknowledge: 'Não há erro de estado de agentes para reconhecer.',
  profileSaved: 'Perfil salvo',
  profileCreated: 'Perfil criado',
  savedNotRefreshed:
    'O perfil foi salvo, mas a lista não pôde ser atualizada. Os valores confirmados são exibidos.',
  createUnconfirmed:
    '{{message}} — Não foi possível confirmar o resultado da criação. Confira a lista antes de tentar novamente.',
  restoredProfile: '{{message}} — Os últimos valores confirmados do perfil foram restaurados.',
  profileGone: '{{message}} — O perfil não existe mais.',
  saveUnconfirmed:
    '{{message}} — Não foi possível confirmar o resultado do salvamento. Tente novamente ou reabra o perfil.',
  testNotRefreshed: 'A conexão funcionou, mas os metadados do perfil não puderam ser atualizados.',
  deleteUnconfirmed: '{{message}} — Não foi possível confirmar o resultado da exclusão.',
  profileDeleted: 'Perfil excluído',
  deletedNotRefreshed:
    'O perfil foi excluído, mas as listas relacionadas não puderam ser atualizadas.',
  subtitle: 'CREDENCIAIS CRIPTOGRAFADAS · TESTES DE CONEXÃO · GRUPOS REUTILIZÁVEIS',
  reconcile: 'Reconciliar',
  retry: 'Tentar novamente',
  acknowledgeUncertainty: 'Reconhecer a incerteza',
  acknowledge: 'Reconhecer',
  section: 'Seção de gerenciamento de agentes',
  profilesCount: 'Perfis ({{total}})',
  groupsCount: 'Grupos ({{total}})',
  savedAgents: 'Agentes salvos',
  newProfile: 'Novo perfil',
  noProfiles: 'Ainda não há perfis salvos.',
  addProfile: 'Adicionar perfil',
  lastUsed: 'Último uso: {{when}}',
  neverUsed: 'Nunca usado',
  columnAddress: 'Endereço',
  columnVersion: 'Versão',
  columnLastUsed: 'Último uso',
  columnStatus: 'Situação',
  statusConnected: 'Conectado',
  statusFailed: 'Falhou',
  statusNotTested: 'Não testado',
  actionsFor: 'Ações de {{name}}',
  keyringHint:
    'As credenciais são guardadas no chaveiro do sistema. Verifique se há um instalado e desbloqueado e tente de novo.',
  keyringUnreadable:
    'Não é possível ler as credenciais guardadas porque o chaveiro do sistema não está disponível. Desbloqueie-o ou instale-o e teste de novo.',
  edit: 'Editar',
  test: 'Testar',
  testing: 'Testando…',
  delete: 'Excluir',
  deleting: 'Excluindo…',
  connected: 'Conexão bem-sucedida · {{ms}} ms',
  groupsTitle: 'Grupos de agentes',
  groupName: 'Nome do grupo',
  needProfile: 'Crie um perfil salvo aqui antes de montar um grupo.',
  selectOne: 'Selecione pelo menos um perfil salvo antes de criar um grupo.',
  createGroup: 'Criar grupo',
  memberCount_zero: '{{count}} agentes',
  memberCount_one: '{{count}} agente',
  memberCount_two: '{{count}} agentes',
  memberCount_few: '{{count}} agentes',
  memberCount_many: '{{count}} agentes',
  memberCount_other: '{{count}} agentes',
  deleteTitle: 'Excluir o perfil de agente?',
  cancel: 'Cancelar',
  deleteBody:
    'Isso remove o destino salvo e suas credenciais criptografadas. Os grupos de agentes serão atualizados automaticamente.',
  editProfile: 'Editar perfil',
  saveChanges: 'Salvar alterações',
  createProfileShort: 'Criar perfil',
  saving: 'Salvando…',
  creating: 'Criando…',
  name: 'Nome',
  host: 'Host',
  port: 'Porta',
  timeoutMs: 'Tempo limite (ms)',
  retries: 'Tentativas',
  nonRepeaters: 'GetBulk non-repeaters (sem repetição)',
  maxRepetitions: 'GetBulk máximo de repetições',
  communityKeep: 'Comunidade (em branco mantém o valor salvo)',
  community: 'Comunidade',
  user: 'Usuário',
  authProtocol: 'Protocolo de autenticação',
  authPassKeep: 'Senha de autenticação (em branco mantém a salva)',
  authPass: 'Senha de autenticação',
  privProtocol: 'Protocolo de privacidade',
  privPassKeep: 'Senha de privacidade (em branco mantém a salva)',
  privPass: 'Senha de privacidade',
  contextName: 'Nome do contexto',
  contextEngineId: 'ID do mecanismo de contexto',
  securityLevel: 'Nível de segurança',
  snmpVersion: 'Versão SNMP',
  transport: 'Transporte',
  writeOnly: 'As senhas são somente de gravação e ficam no cofre criptografado da plataforma.',
  reconcileAgents: 'Reconciliar agentes',
  acknowledgeReenter: 'Reconhecer e digitar novamente',
  acknowledgeConflict: 'Reconhecer o conflito',
  rejected: 'O mecanismo rejeitou a alteração de agente com credenciais.',
  rejectedReenter:
    'O mecanismo rejeitou a alteração de agente com credenciais. Digite-as novamente para tentar de novo.',
  loadingConfirmed: 'Carregando os agentes confirmados…',
  changesQueued: 'Alterações de agentes na fila: {{queued}}',
  queuedSuffix: 'na fila: {{queued}}',
  updating: 'Atualizando {{active}}…',
  agentsLower: 'os agentes',
  configSaved: 'Configuração de agentes salva e confirmada',
  changeRejected: 'Alteração rejeitada; os últimos agentes confirmados foram restaurados',
  changeUncertain: 'Resultado incerto da alteração de agente; reconcilie com o mecanismo',
  remoteConflict: 'Conflito na configuração remota de agentes; reconcilie ou reconheça',
  reenterBeforeRetry: 'Digite as credenciais novamente antes de tentar.',
  savedCount_zero: '{{count}} agentes salvos',
  savedCount_one: '{{count}} agente salvo',
  savedCount_two: '{{count}} agentes salvos',
  savedCount_few: '{{count}} agentes salvos',
  savedCount_many: '{{count}} agentes salvos',
  savedCount_other: '{{count}} agentes salvos',
  remoteMissing: 'O estado remoto não contém {{change}}',
  resultConflict: 'O resultado confirmado conflita com {{change}}',
  resolvePrevious: 'Resolva a alteração de agente anterior antes de enviar outra.',
  previousFailed: 'A alteração de agente foi cancelada porque a anterior falhou.',
};

export const agentsUiFr: AgentsUiMessages = {
  refreshAgents: 'Actualiser les agents et les groupes',
  agents: 'Agents',
  createProfile: 'Créer un profil d’agent',
  storageNotReady: 'Le stockage des profils d’agent n’est pas prêt pour les modifications.',
  showProfiles: 'Afficher les profils d’agent',
  showGroups: 'Afficher les groupes d’agents',
  reconcileState: 'Réconcilier l’état des agents',
  noReconcile: 'L’état des agents ne nécessite pas de réconciliation.',
  retryChange: 'Réessayer la modification d’agent échouée',
  noRetry: 'Aucune modification d’agent à réessayer.',
  acknowledgeError: 'Acquitter l’erreur d’état des agents',
  noAcknowledge: 'Aucune erreur d’état des agents à acquitter.',
  profileSaved: 'Profil enregistré',
  profileCreated: 'Profil créé',
  savedNotRefreshed:
    'Profil enregistré, mais la liste n’a pas pu être actualisée. Les valeurs confirmées sont affichées.',
  createUnconfirmed:
    '{{message}} — Le résultat de la création n’a pas pu être confirmé. Vérifiez la liste avant de réessayer.',
  restoredProfile: '{{message}} — Les dernières valeurs confirmées du profil ont été rétablies.',
  profileGone: '{{message}} — Le profil n’existe plus.',
  saveUnconfirmed:
    '{{message}} — Le résultat de l’enregistrement n’a pas pu être confirmé. Réessayez ou rouvrez le profil.',
  testNotRefreshed:
    'Connexion réussie, mais les métadonnées du profil n’ont pas pu être actualisées.',
  deleteUnconfirmed: '{{message}} — Le résultat de la suppression n’a pas pu être confirmé.',
  profileDeleted: 'Profil supprimé',
  deletedNotRefreshed: 'Profil supprimé, mais les listes associées n’ont pas pu être actualisées.',
  subtitle: 'IDENTIFIANTS CHIFFRÉS · TESTS DE CONNEXION · GROUPES RÉUTILISABLES',
  reconcile: 'Réconcilier',
  retry: 'Réessayer',
  acknowledgeUncertainty: 'Accepter l’incertitude',
  acknowledge: 'Acquitter',
  section: 'Section de gestion des agents',
  profilesCount: 'Profils ({{total}})',
  groupsCount: 'Groupes ({{total}})',
  savedAgents: 'Agents enregistrés',
  newProfile: 'Nouveau profil',
  noProfiles: 'Aucun profil enregistré.',
  addProfile: 'Ajouter un profil',
  lastUsed: 'Dernière utilisation : {{when}}',
  neverUsed: 'Jamais utilisé',
  columnAddress: 'Adresse',
  columnVersion: 'Version',
  columnLastUsed: 'Dernière utilisation',
  columnStatus: 'État',
  statusConnected: 'Connecté',
  statusFailed: 'Échec',
  statusNotTested: 'Non testé',
  actionsFor: 'Actions pour {{name}}',
  keyringHint:
    'Les identifiants sont enregistrés dans le trousseau du système. Vérifiez qu’un trousseau est installé et déverrouillé, puis réessayez.',
  keyringUnreadable:
    'Les identifiants enregistrés sont illisibles car le trousseau du système est indisponible. Déverrouillez-le ou installez-le, puis relancez le test.',
  edit: 'Modifier',
  test: 'Tester',
  testing: 'Test en cours…',
  delete: 'Supprimer',
  deleting: 'Suppression…',
  connected: 'Connexion réussie · {{ms}} ms',
  groupsTitle: 'Groupes d’agents',
  groupName: 'Nom du groupe',
  needProfile: 'Créez un profil enregistré ici avant de composer un groupe.',
  selectOne: 'Sélectionnez au moins un profil enregistré avant de créer un groupe.',
  createGroup: 'Créer le groupe',
  memberCount_zero: '{{count}} agents',
  memberCount_one: '{{count}} agent ',
  memberCount_two: '{{count}} agents',
  memberCount_few: '{{count}} agents',
  memberCount_many: '{{count}} agents',
  memberCount_other: '{{count}} agents',
  deleteTitle: 'Supprimer le profil d’agent ?',
  cancel: 'Annuler',
  deleteBody:
    'La cible enregistrée et ses identifiants chiffrés seront supprimés. Les groupes d’agents seront actualisés automatiquement.',
  editProfile: 'Modifier le profil',
  saveChanges: 'Enregistrer les modifications',
  createProfileShort: 'Créer le profil',
  saving: 'Enregistrement…',
  creating: 'Création…',
  name: 'Nom',
  host: 'Hôte',
  port: 'Port',
  timeoutMs: 'Délai (ms)',
  retries: 'Nouvelles tentatives',
  nonRepeaters: 'GetBulk non-repeaters (non répétés)',
  maxRepetitions: 'GetBulk nombre maximal de répétitions',
  communityKeep: 'Communauté (vide : valeur enregistrée conservée)',
  community: 'Communauté',
  user: 'Utilisateur',
  authProtocol: 'Protocole d’authentification',
  authPassKeep: 'Mot de passe d’authentification (vide : conservé)',
  authPass: 'Mot de passe d’authentification',
  privProtocol: 'Protocole de confidentialité',
  privPassKeep: 'Mot de passe de confidentialité (vide : conservé)',
  privPass: 'Mot de passe de confidentialité',
  contextName: 'Nom de contexte',
  contextEngineId: 'Identifiant du moteur de contexte',
  securityLevel: 'Niveau de sécurité',
  snmpVersion: 'Version SNMP',
  transport: 'Transport',
  writeOnly:
    'Les mots de passe sont en écriture seule et stockés dans le coffre chiffré de la plateforme.',
  reconcileAgents: 'Réconcilier les agents',
  acknowledgeReenter: 'Acquitter et ressaisir',
  acknowledgeConflict: 'Acquitter le conflit',
  rejected: 'Le moteur a rejeté la modification d’agent contenant des identifiants.',
  rejectedReenter:
    'Le moteur a rejeté la modification d’agent. Ressaisissez les identifiants pour réessayer.',
  loadingConfirmed: 'Chargement des agents confirmés…',
  changesQueued: 'Modifications d’agents en attente : {{queued}}',
  queuedSuffix: 'en attente : {{queued}}',
  updating: 'Mise à jour de {{active}}…',
  agentsLower: 'les agents',
  configSaved: 'Configuration des agents enregistrée et confirmée',
  changeRejected: 'Modification rejetée ; derniers agents confirmés rétablis',
  changeUncertain: 'Résultat incertain ; réconciliez avec le moteur',
  remoteConflict: 'Conflit de configuration distante des agents ; réconciliez ou acquittez',
  reenterBeforeRetry: 'Ressaisissez les identifiants avant de réessayer.',
  savedCount_zero: '{{count}} agents enregistrés',
  savedCount_one: '{{count}} agent enregistré',
  savedCount_two: '{{count}} agents enregistrés',
  savedCount_few: '{{count}} agents enregistrés',
  savedCount_many: '{{count}} agents enregistrés',
  savedCount_other: '{{count}} agents enregistrés',
  remoteMissing: 'L’état distant ne contient pas {{change}}',
  resultConflict: 'Le résultat confirmé est en conflit avec {{change}}',
  resolvePrevious: 'Réglez la modification précédente avant d’en envoyer une autre.',
  previousFailed: 'Modification annulée car la précédente a échoué.',
};

export const agentsUiAr: AgentsUiMessages = {
  refreshAgents: 'تحديث الوكلاء والمجموعات',
  agents: 'الوكلاء',
  createProfile: 'إنشاء ملف تعريف وكيل',
  storageNotReady: 'تخزين ملفات تعريف الوكلاء غير جاهز للتغييرات.',
  showProfiles: 'عرض ملفات تعريف الوكلاء',
  showGroups: 'عرض مجموعات الوكلاء',
  reconcileState: 'مطابقة حالة الوكلاء',
  noReconcile: 'حالة الوكلاء لا تتطلب مطابقة.',
  retryChange: 'إعادة محاولة تغيير الوكيل الفاشل',
  noRetry: 'لا يوجد تغيير وكيل قابل لإعادة المحاولة.',
  acknowledgeError: 'الإقرار بخطأ حالة الوكلاء',
  noAcknowledge: 'لا يوجد خطأ في حالة الوكلاء يمكن الإقرار به.',
  profileSaved: 'تم حفظ ملف التعريف',
  profileCreated: 'تم إنشاء ملف التعريف',
  savedNotRefreshed: 'تم حفظ ملف التعريف، لكن تعذّر تحديث القائمة. تُعرض القيم المؤكدة.',
  createUnconfirmed: '{{message}} — تعذّر تأكيد نتيجة الإنشاء. راجع القائمة قبل إعادة المحاولة.',
  restoredProfile: '{{message}} — استُعيدت آخر قيم مؤكدة لملف التعريف.',
  profileGone: '{{message}} — لم يعد ملف التعريف موجوداً.',
  saveUnconfirmed: '{{message}} — تعذّر تأكيد نتيجة الحفظ. أعد المحاولة أو أعد فتح ملف التعريف.',
  testNotRefreshed: 'نجح الاتصال، لكن تعذّر تحديث بيانات ملف التعريف.',
  deleteUnconfirmed: '{{message}} — تعذّر تأكيد نتيجة الحذف.',
  profileDeleted: 'تم حذف ملف التعريف',
  deletedNotRefreshed: 'تم حذف ملف التعريف، لكن تعذّر تحديث القوائم المرتبطة.',
  subtitle: 'بيانات اعتماد مشفّرة · اختبارات الاتصال · مجموعات قابلة لإعادة الاستخدام',
  reconcile: 'مطابقة',
  retry: 'إعادة المحاولة',
  acknowledgeUncertainty: 'الإقرار بعدم التأكد',
  acknowledge: 'إقرار',
  section: 'قسم إدارة الوكلاء',
  profilesCount: 'ملفات التعريف ({{total}})',
  groupsCount: 'المجموعات ({{total}})',
  savedAgents: 'الوكلاء المحفوظون',
  newProfile: 'ملف تعريف جديد',
  noProfiles: 'لا توجد ملفات تعريف محفوظة بعد.',
  addProfile: 'إضافة ملف تعريف',
  lastUsed: 'آخر استخدام: {{when}}',
  neverUsed: 'لم يُستخدم قط',
  columnAddress: 'العنوان',
  columnVersion: 'الإصدار',
  columnLastUsed: 'آخر استخدام',
  columnStatus: 'الحالة',
  statusConnected: 'متصل',
  statusFailed: 'فشل',
  statusNotTested: 'لم يُختبر',
  actionsFor: 'إجراءات {{name}}',
  keyringHint:
    'تُحفظ بيانات الاعتماد في سلسلة مفاتيح النظام. تأكد من تثبيتها وفتح قفلها ثم أعد المحاولة.',
  keyringUnreadable:
    'تتعذر قراءة بيانات الاعتماد المحفوظة لأن سلسلة مفاتيح النظام غير متاحة. افتح قفلها أو ثبّتها ثم أعد الاختبار.',
  edit: 'تعديل',
  test: 'اختبار',
  testing: 'جارٍ الاختبار…',
  delete: 'حذف',
  deleting: 'جارٍ الحذف…',
  connected: 'نجح الاتصال · {{ms}} ms',
  groupsTitle: 'مجموعات الوكلاء',
  groupName: 'اسم المجموعة',
  needProfile: 'أنشئ ملف تعريف محفوظاً هنا قبل تكوين مجموعة.',
  selectOne: 'حدد ملف تعريف محفوظاً واحداً على الأقل قبل إنشاء مجموعة.',
  createGroup: 'إنشاء مجموعة',
  memberCount_zero: 'لا وكلاء ({{count}})',
  memberCount_one: 'وكيل واحد ({{count}})',
  memberCount_two: 'وكيلان ({{count}})',
  memberCount_few: '{{count}} وكلاء',
  memberCount_many: '{{count}} وكيلاً',
  memberCount_other: '{{count}} وكيل',
  deleteTitle: 'هل تريد حذف ملف تعريف الوكيل؟',
  cancel: 'إلغاء',
  deleteBody:
    'يؤدي هذا إلى إزالة الهدف المحفوظ وبيانات اعتماده المشفّرة. ستُحدَّث مجموعات الوكلاء تلقائياً.',
  editProfile: 'تعديل ملف التعريف',
  saveChanges: 'حفظ التغييرات',
  createProfileShort: 'إنشاء ملف التعريف',
  saving: 'جارٍ الحفظ…',
  creating: 'جارٍ الإنشاء…',
  name: 'الاسم',
  host: 'المضيف',
  port: 'المنفذ',
  timeoutMs: 'المهلة (ms)',
  retries: 'محاولات الإعادة',
  nonRepeaters: '‏GetBulk non-repeaters (غير المتكررة)',
  maxRepetitions: '‏GetBulk الحد الأقصى للتكرارات',
  communityKeep: 'المجتمع (اتركه فارغاً للإبقاء على القيمة المحفوظة)',
  community: 'المجتمع (community)',
  user: 'المستخدم',
  authProtocol: 'بروتوكول المصادقة',
  authPassKeep: 'كلمة مرور المصادقة (اتركها فارغة للإبقاء على المحفوظة)',
  authPass: 'كلمة مرور المصادقة',
  privProtocol: 'بروتوكول الخصوصية',
  privPassKeep: 'كلمة مرور الخصوصية (اتركها فارغة للإبقاء على المحفوظة)',
  privPass: 'كلمة مرور الخصوصية',
  contextName: 'اسم السياق',
  contextEngineId: 'معرّف محرك السياق',
  securityLevel: 'مستوى الأمان',
  snmpVersion: 'إصدار SNMP',
  transport: 'النقل',
  writeOnly: 'كلمات المرور للكتابة فقط وتُحفظ في مخزن الأسرار المشفّر للمنصة.',
  reconcileAgents: 'مطابقة الوكلاء',
  acknowledgeReenter: 'إقرار وإعادة الإدخال',
  acknowledgeConflict: 'الإقرار بالتعارض',
  rejected: 'رفض المحرك تغيير الوكيل المتضمن لبيانات اعتماد.',
  rejectedReenter: 'رفض المحرك تغيير الوكيل. أعد إدخال بيانات الاعتماد لإعادة المحاولة.',
  loadingConfirmed: 'جارٍ تحميل الوكلاء المؤكدين…',
  changesQueued: 'تغييرات الوكلاء في الانتظار: {{queued}}',
  queuedSuffix: 'في الانتظار: {{queued}}',
  updating: 'جارٍ تحديث {{active}}…',
  agentsLower: 'الوكلاء',
  configSaved: 'تم حفظ إعداد الوكلاء وتأكيده',
  changeRejected: 'رُفض التغيير؛ استُعيد آخر وكلاء مؤكدين',
  changeUncertain: 'نتيجة تغيير الوكيل غير مؤكدة؛ طابِق مع المحرك',
  remoteConflict: 'تعارض في إعداد الوكلاء البعيد؛ طابِق أو أقرّ',
  reenterBeforeRetry: 'أعد إدخال بيانات الاعتماد قبل إعادة المحاولة.',
  savedCount_zero: 'لا ملفات محفوظة ({{count}})',
  savedCount_one: 'ملف محفوظ واحد ({{count}})',
  savedCount_two: 'ملفان محفوظان ({{count}})',
  savedCount_few: '{{count}} ملفات محفوظة',
  savedCount_many: '{{count}} ملفاً محفوظاً',
  savedCount_other: '{{count}} ملف محفوظ',
  remoteMissing: 'الحالة البعيدة لا تحتوي على {{change}}',
  resultConflict: 'النتيجة المؤكدة تتعارض مع {{change}}',
  resolvePrevious: 'عالج تغيير الوكيل السابق قبل إرسال تغيير آخر.',
  previousFailed: 'أُلغي تغيير الوكيل لأن التغيير السابق فشل.',
};
