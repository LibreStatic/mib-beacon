/** Strings of the server administration screens. */
export interface ApplianceAdminMessages {
  open: string;
  close: string;
  account: string;
  status: string;
  tenants: string;
  users: string;
  members: string;
  serviceAccounts: string;
  providers: string;
  sessions: string;
  audit: string;
  security: string;
  limited: string;
  loading: string;
  loadFailed: string;
  retry: string;
  empty: string;
  loadMore: string;
  queued: string;
  updating: string;
  saved: string;
  errorGeneric: string;
  errorConflict: string;
  errorUncertain: string;
  errorForbidden: string;
  errorRateLimited: string;
  errorDuplicate: string;
  errorNotFound: string;
  errorWeakPassword: string;
  errorPassword: string;
  errorCode: string;
  errorLastAdmin: string;
  errorBreakGlass: string;
  errorNotTested: string;
  errorDiscovery: string;
  errorInvalid: string;
  confirm: string;
  cancel: string;
  save: string;
  create: string;
  edit: string;
  remove: string;
  restore: string;
  enable: string;
  disable: string;
  revoke: string;
  enabled: string;
  disabled: string;
  name: string;
  username: string;
  displayName: string;
  password: string;
  currentPassword: string;
  newPassword: string;
  changePassword: string;
  externalPassword: string;
  twoFactor: string;
  totpOff: string;
  totpSetup: string;
  totpSecret: string;
  totpUri: string;
  totpCode: string;
  totpVerify: string;
  totpOn: string;
  totpDisable: string;
  newCodes: string;
  recoveryOnce: string;
  done: string;
  linked: string;
  link: string;
  unlink: string;
  mySessions: string;
  thisSession: string;
  signOutOthers: string;
  lastSeen: string;
  schema: string;
  readiness: string;
  disk: string;
  workers: string;
  noWorkers: string;
  activeSessions: string;
  identifier: string;
  newTenant: string;
  disableTenantHint: string;
  newAccount: string;
  applianceAdmin: string;
  makeAdmin: string;
  removeAdmin: string;
  emergency: string;
  resetPassword: string;
  resetTotp: string;
  transfer: string;
  transferHint: string;
  confirmName: string;
  needTenant: string;
  addMember: string;
  createAndAdd: string;
  role: string;
  roleAdmin: string;
  roleOperator: string;
  roleViewer: string;
  mapped: string;
  scopes: string;
  scopeRead: string;
  scopeAgents: string;
  scopeRules: string;
  scopeSettings: string;
  scopeActions: string;
  expiresDays: string;
  expires: string;
  revoked: string;
  rotate: string;
  tokenOnce: string;
  newProvider: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  extraScopes: string;
  groupsClaim: string;
  mappings: string;
  mappingHint: string;
  group: string;
  tenant: string;
  addMapping: string;
  saveDraft: string;
  test: string;
  activate: string;
  confirmed: string;
  draft: string;
  tested: string;
  appliance: string;
  securityText: string;
  ssoWith: string;
  ssoFailed: string;
}

export const applianceAdmin: Record<'en' | 'es' | 'pt' | 'fr' | 'ar', ApplianceAdminMessages> = {
  en: {
    open: 'Administration',
    close: 'Back to workbench',
    account: 'My account',
    status: 'Appliance status',
    tenants: 'Tenants',
    users: 'Accounts',
    members: 'Members and roles',
    serviceAccounts: 'Service accounts',
    providers: 'Single sign-on',
    sessions: 'Sessions',
    audit: 'Audit log',
    security: 'Action security',
    limited:
      'Some sections are hidden because your role does not allow them. Ask an administrator for more access.',
    loading: 'Loading…',
    loadFailed: 'This information could not be loaded.',
    retry: 'Retry',
    empty: 'Nothing here yet.',
    loadMore: 'Load more',
    queued: 'Queued…',
    updating: 'Saving…',
    saved: 'Saved.',
    errorGeneric: 'The change was rejected. The last confirmed values are shown.',
    errorConflict: 'Someone else changed this first. Review the current values and try again.',
    errorUncertain:
      'The result is unknown. The values were reloaded from the server; check them before retrying.',
    errorForbidden: 'Your role does not allow this.',
    errorRateLimited: 'Too many attempts. Wait a moment and try again.',
    errorDuplicate: 'This already exists.',
    errorNotFound: 'It no longer exists or the name is unknown.',
    errorWeakPassword: 'Use a password of at least 12 characters.',
    errorPassword: 'The current password is not correct.',
    errorCode: 'The verification code does not match.',
    errorLastAdmin: 'The last administrator cannot be removed or disabled.',
    errorBreakGlass: 'This is the emergency administrator. Transfer that role first.',
    errorNotTested: 'Test the provider successfully before activating it.',
    errorDiscovery: 'The identity provider could not be reached or is incomplete.',
    errorInvalid: 'Check the values you entered.',
    confirm: 'Confirm',
    cancel: 'Cancel',
    save: 'Save',
    create: 'Create',
    edit: 'Manage',
    remove: 'Remove',
    restore: 'Restore',
    enable: 'Enable',
    disable: 'Disable',
    revoke: 'Revoke',
    enabled: 'Enabled',
    disabled: 'Disabled',
    name: 'Name',
    username: 'Username',
    displayName: 'Display name',
    password: 'Password',
    currentPassword: 'Current password',
    newPassword: 'New password (12 characters or more)',
    changePassword: 'Change password',
    externalPassword: 'This account signs in through an identity provider.',
    twoFactor: 'Two-factor authentication',
    totpOff: 'Add an authenticator app to protect your sign-in.',
    totpSetup: 'Set up authenticator',
    totpSecret: 'Enter this key in your authenticator app, then type the 6-digit code it shows.',
    totpUri: 'Setup link',
    totpCode: '6-digit code',
    totpVerify: 'Turn on',
    totpOn: 'Two-factor authentication is on. Unused recovery codes:',
    totpDisable: 'Turn off two-factor',
    newCodes: 'New recovery codes',
    recoveryOnce: 'Save these recovery codes now. They are shown only once.',
    done: 'Done',
    linked: 'Linked sign-in accounts',
    link: 'Link',
    unlink: 'Unlink',
    mySessions: 'My sessions',
    thisSession: 'This session',
    signOutOthers: 'Sign out other sessions',
    lastSeen: 'Last used',
    schema: 'Database version',
    readiness: 'Readiness',
    disk: 'Disk',
    workers: 'Tenant workers',
    noWorkers: 'No tenant worker has started yet.',
    activeSessions: 'Active sessions',
    identifier: 'Short identifier',
    newTenant: 'New tenant',
    disableTenantHint:
      'Disabling a tenant stops its engine and blocks all access. Its data is kept.',
    newAccount: 'New account',
    applianceAdmin: 'Appliance administrator',
    makeAdmin: 'Grant server administration',
    removeAdmin: 'Remove server administration',
    emergency: 'Emergency administrator',
    resetPassword: 'Set password',
    resetTotp: 'Reset two-factor',
    transfer: 'Transfer emergency role',
    transferHint:
      'Choose another enabled administrator and type that username. This account will be disabled.',
    confirmName: 'Replacement username',
    needTenant: 'Create a tenant first.',
    addMember: 'Add member',
    createAndAdd: 'Create a new account and add it',
    role: 'Role',
    roleAdmin: 'Tenant administrator',
    roleOperator: 'Operator',
    roleViewer: 'Viewer',
    mapped: 'Managed by single sign-on',
    scopes: 'Permissions of the token',
    scopeRead: 'Read data',
    scopeAgents: 'Manage agents',
    scopeRules: 'Manage rules',
    scopeSettings: 'Manage settings',
    scopeActions: 'Run SNMP actions',
    expiresDays: 'Expires after (days, empty for never)',
    expires: 'Expires',
    revoked: 'Revoked',
    rotate: 'Rotate token',
    tokenOnce: 'Copy this token now. It is shown only once.',
    newProvider: 'New provider',
    issuer: 'Issuer URL',
    clientId: 'Client ID',
    clientSecret: 'Client secret (leave empty to keep)',
    redirectUri: 'Redirect URI',
    extraScopes: 'Extra scopes (space separated)',
    groupsClaim: 'Groups claim',
    mappings: 'Group mappings (exact match)',
    mappingHint: 'People outside these groups can sign in but get no tenant.',
    group: 'Group',
    tenant: 'Tenant',
    addMapping: 'Add mapping',
    saveDraft: 'Save draft',
    test: 'Test',
    activate: 'Activate',
    confirmed: 'In use',
    draft: 'Draft not yet active',
    tested: 'Draft tested',
    appliance: 'Appliance',
    securityText:
      'Command templates and shell scripts run code on this server. Only appliance administrators can create or change rules, watches, and profiles that use them. Service accounts never can.',
    ssoWith: 'Sign in with',
    ssoFailed: 'Single sign-on was not completed. Try again or use your password.',
  },
  es: {
    open: 'Administración',
    close: 'Volver al área de trabajo',
    account: 'Mi cuenta',
    status: 'Estado del servidor',
    tenants: 'Organizaciones',
    users: 'Cuentas',
    members: 'Miembros y roles',
    serviceAccounts: 'Cuentas de servicio',
    providers: 'Inicio de sesión único',
    sessions: 'Sesiones',
    audit: 'Registro de auditoría',
    security: 'Seguridad de acciones',
    limited:
      'Algunas secciones están ocultas porque tu rol no las permite. Pide más acceso a un administrador.',
    loading: 'Cargando…',
    loadFailed: 'No se pudo cargar esta información.',
    retry: 'Reintentar',
    empty: 'Todavía no hay nada.',
    loadMore: 'Cargar más',
    queued: 'En cola…',
    updating: 'Guardando…',
    saved: 'Guardado.',
    errorGeneric: 'El cambio fue rechazado. Se muestran los últimos valores confirmados.',
    errorConflict:
      'Otra persona lo cambió antes. Revisa los valores actuales e inténtalo de nuevo.',
    errorUncertain:
      'El resultado es incierto. Los valores se recargaron del servidor; revísalos antes de reintentar.',
    errorForbidden: 'Tu rol no lo permite.',
    errorRateLimited: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
    errorDuplicate: 'Ya existe.',
    errorNotFound: 'Ya no existe o el nombre es desconocido.',
    errorWeakPassword: 'Usa una contraseña de al menos 12 caracteres.',
    errorPassword: 'La contraseña actual no es correcta.',
    errorCode: 'El código de verificación no coincide.',
    errorLastAdmin: 'No se puede quitar ni deshabilitar al último administrador.',
    errorBreakGlass: 'Es el administrador de emergencia. Transfiere antes esa función.',
    errorNotTested: 'Prueba el proveedor con éxito antes de activarlo.',
    errorDiscovery: 'No se pudo contactar con el proveedor de identidad o está incompleto.',
    errorInvalid: 'Revisa los valores introducidos.',
    confirm: 'Confirmar',
    cancel: 'Cancelar',
    save: 'Guardar',
    create: 'Crear',
    edit: 'Gestionar',
    remove: 'Quitar',
    restore: 'Restaurar',
    enable: 'Habilitar',
    disable: 'Deshabilitar',
    revoke: 'Revocar',
    enabled: 'Habilitado',
    disabled: 'Deshabilitado',
    name: 'Nombre',
    username: 'Usuario',
    displayName: 'Nombre para mostrar',
    password: 'Contraseña',
    currentPassword: 'Contraseña actual',
    newPassword: 'Contraseña nueva (12 caracteres o más)',
    changePassword: 'Cambiar contraseña',
    externalPassword: 'Esta cuenta inicia sesión mediante un proveedor de identidad.',
    twoFactor: 'Autenticación en dos pasos',
    totpOff: 'Añade una aplicación de autenticación para proteger tu acceso.',
    totpSetup: 'Configurar autenticador',
    totpSecret:
      'Introduce esta clave en tu aplicación de autenticación y escribe el código de 6 dígitos que muestre.',
    totpUri: 'Enlace de configuración',
    totpCode: 'Código de 6 dígitos',
    totpVerify: 'Activar',
    totpOn: 'La autenticación en dos pasos está activa. Códigos de recuperación sin usar:',
    totpDisable: 'Desactivar dos pasos',
    newCodes: 'Nuevos códigos de recuperación',
    recoveryOnce: 'Guarda ahora estos códigos de recuperación. Solo se muestran una vez.',
    done: 'Listo',
    linked: 'Cuentas de acceso vinculadas',
    link: 'Vincular',
    unlink: 'Desvincular',
    mySessions: 'Mis sesiones',
    thisSession: 'Esta sesión',
    signOutOthers: 'Cerrar las demás sesiones',
    lastSeen: 'Último uso',
    schema: 'Versión de la base de datos',
    readiness: 'Disponibilidad',
    disk: 'Disco',
    workers: 'Procesos por organización',
    noWorkers: 'Aún no se inició ningún proceso de organización.',
    activeSessions: 'Sesiones activas',
    identifier: 'Identificador corto',
    newTenant: 'Nueva organización',
    disableTenantHint:
      'Deshabilitar una organización detiene su motor y bloquea todo acceso. Sus datos se conservan.',
    newAccount: 'Cuenta nueva',
    applianceAdmin: 'Administrador del servidor',
    makeAdmin: 'Conceder administración del servidor',
    removeAdmin: 'Quitar administración del servidor',
    emergency: 'Administrador de emergencia',
    resetPassword: 'Establecer contraseña',
    resetTotp: 'Restablecer dos pasos',
    transfer: 'Transferir función de emergencia',
    transferHint:
      'Elige otro administrador habilitado y escribe su usuario. Esta cuenta se deshabilitará.',
    confirmName: 'Usuario sustituto',
    needTenant: 'Primero crea una organización.',
    addMember: 'Añadir miembro',
    createAndAdd: 'Crear una cuenta nueva y añadirla',
    role: 'Rol',
    roleAdmin: 'Administrador de la organización',
    roleOperator: 'Operador',
    roleViewer: 'Lector',
    mapped: 'Gestionado por el inicio de sesión único',
    scopes: 'Permisos del token',
    scopeRead: 'Leer datos',
    scopeAgents: 'Gestionar agentes',
    scopeRules: 'Gestionar reglas',
    scopeSettings: 'Gestionar ajustes',
    scopeActions: 'Ejecutar acciones SNMP',
    expiresDays: 'Caduca en (días, vacío para nunca)',
    expires: 'Caduca',
    revoked: 'Revocada',
    rotate: 'Renovar token',
    tokenOnce: 'Copia ahora este token. Solo se muestra una vez.',
    newProvider: 'Proveedor nuevo',
    issuer: 'URL del emisor',
    clientId: 'ID de cliente',
    clientSecret: 'Secreto de cliente (vacío para conservarlo)',
    redirectUri: 'URI de redirección',
    extraScopes: 'Ámbitos adicionales (separados por espacios)',
    groupsClaim: 'Claim de grupos',
    mappings: 'Asignaciones de grupos (coincidencia exacta)',
    mappingHint: 'Quien no esté en estos grupos puede entrar, pero sin organización.',
    group: 'Grupo',
    tenant: 'Organización',
    addMapping: 'Añadir asignación',
    saveDraft: 'Guardar borrador',
    test: 'Probar',
    activate: 'Activar',
    confirmed: 'En uso',
    draft: 'Borrador sin activar',
    tested: 'Borrador probado',
    appliance: 'Servidor',
    securityText:
      'Las plantillas de comandos y los scripts de shell ejecutan código en este servidor. Solo los administradores del servidor pueden crear o cambiar reglas, vigilancias y perfiles que los usen. Las cuentas de servicio nunca.',
    ssoWith: 'Iniciar sesión con',
    ssoFailed: 'No se completó el inicio de sesión único. Inténtalo de nuevo o usa tu contraseña.',
  },
  pt: {
    open: 'Administração',
    close: 'Voltar à área de trabalho',
    account: 'Minha conta',
    status: 'Estado do servidor',
    tenants: 'Organizações',
    users: 'Contas',
    members: 'Membros e funções',
    serviceAccounts: 'Contas de serviço',
    providers: 'Início de sessão único',
    sessions: 'Sessões',
    audit: 'Registo de auditoria',
    security: 'Segurança de ações',
    limited:
      'Algumas secções estão ocultas porque a sua função não as permite. Peça mais acesso a um administrador.',
    loading: 'A carregar…',
    loadFailed: 'Não foi possível carregar esta informação.',
    retry: 'Tentar novamente',
    empty: 'Ainda não há nada.',
    loadMore: 'Carregar mais',
    queued: 'Em fila…',
    updating: 'A guardar…',
    saved: 'Guardado.',
    errorGeneric: 'A alteração foi recusada. São apresentados os últimos valores confirmados.',
    errorConflict:
      'Outra pessoa alterou isto primeiro. Reveja os valores atuais e tente novamente.',
    errorUncertain:
      'O resultado é desconhecido. Os valores foram recarregados do servidor; verifique-os antes de repetir.',
    errorForbidden: 'A sua função não permite isto.',
    errorRateLimited: 'Demasiadas tentativas. Aguarde um momento e tente novamente.',
    errorDuplicate: 'Já existe.',
    errorNotFound: 'Já não existe ou o nome é desconhecido.',
    errorWeakPassword: 'Utilize uma palavra-passe com pelo menos 12 caracteres.',
    errorPassword: 'A palavra-passe atual não está correta.',
    errorCode: 'O código de verificação não corresponde.',
    errorLastAdmin: 'O último administrador não pode ser removido nem desativado.',
    errorBreakGlass: 'Este é o administrador de emergência. Transfira primeiro essa função.',
    errorNotTested: 'Teste o fornecedor com êxito antes de o ativar.',
    errorDiscovery: 'Não foi possível contactar o fornecedor de identidade ou está incompleto.',
    errorInvalid: 'Verifique os valores introduzidos.',
    confirm: 'Confirmar',
    cancel: 'Cancelar',
    save: 'Guardar',
    create: 'Criar',
    edit: 'Gerir',
    remove: 'Remover',
    restore: 'Restaurar',
    enable: 'Ativar',
    disable: 'Desativar',
    revoke: 'Revogar',
    enabled: 'Ativado',
    disabled: 'Desativado',
    name: 'Nome',
    username: 'Utilizador',
    displayName: 'Nome a apresentar',
    password: 'Palavra-passe',
    currentPassword: 'Palavra-passe atual',
    newPassword: 'Nova palavra-passe (12 caracteres ou mais)',
    changePassword: 'Alterar palavra-passe',
    externalPassword: 'Esta conta inicia sessão através de um fornecedor de identidade.',
    twoFactor: 'Autenticação de dois fatores',
    totpOff: 'Adicione uma aplicação de autenticação para proteger o acesso.',
    totpSetup: 'Configurar autenticador',
    totpSecret:
      'Introduza esta chave na aplicação de autenticação e escreva o código de 6 dígitos apresentado.',
    totpUri: 'Ligação de configuração',
    totpCode: 'Código de 6 dígitos',
    totpVerify: 'Ativar',
    totpOn: 'A autenticação de dois fatores está ativa. Códigos de recuperação por usar:',
    totpDisable: 'Desativar dois fatores',
    newCodes: 'Novos códigos de recuperação',
    recoveryOnce: 'Guarde agora estes códigos de recuperação. São apresentados apenas uma vez.',
    done: 'Concluído',
    linked: 'Contas de acesso associadas',
    link: 'Associar',
    unlink: 'Desassociar',
    mySessions: 'As minhas sessões',
    thisSession: 'Esta sessão',
    signOutOthers: 'Terminar as outras sessões',
    lastSeen: 'Última utilização',
    schema: 'Versão da base de dados',
    readiness: 'Disponibilidade',
    disk: 'Disco',
    workers: 'Processos por organização',
    noWorkers: 'Ainda não foi iniciado nenhum processo de organização.',
    activeSessions: 'Sessões ativas',
    identifier: 'Identificador curto',
    newTenant: 'Nova organização',
    disableTenantHint:
      'Desativar uma organização para o motor e bloqueia o acesso. Os dados são mantidos.',
    newAccount: 'Nova conta',
    applianceAdmin: 'Administrador do servidor',
    makeAdmin: 'Conceder administração do servidor',
    removeAdmin: 'Remover administração do servidor',
    emergency: 'Administrador de emergência',
    resetPassword: 'Definir palavra-passe',
    resetTotp: 'Repor dois fatores',
    transfer: 'Transferir função de emergência',
    transferHint:
      'Escolha outro administrador ativo e escreva o nome de utilizador. Esta conta será desativada.',
    confirmName: 'Utilizador substituto',
    needTenant: 'Crie primeiro uma organização.',
    addMember: 'Adicionar membro',
    createAndAdd: 'Criar uma conta nova e adicioná-la',
    role: 'Função',
    roleAdmin: 'Administrador da organização',
    roleOperator: 'Operador',
    roleViewer: 'Leitor',
    mapped: 'Gerido pelo início de sessão único',
    scopes: 'Permissões do token',
    scopeRead: 'Ler dados',
    scopeAgents: 'Gerir agentes',
    scopeRules: 'Gerir regras',
    scopeSettings: 'Gerir definições',
    scopeActions: 'Executar ações SNMP',
    expiresDays: 'Expira em (dias, vazio para nunca)',
    expires: 'Expira',
    revoked: 'Revogada',
    rotate: 'Renovar token',
    tokenOnce: 'Copie agora este token. É apresentado apenas uma vez.',
    newProvider: 'Novo fornecedor',
    issuer: 'URL do emissor',
    clientId: 'ID de cliente',
    clientSecret: 'Segredo do cliente (vazio para manter)',
    redirectUri: 'URI de redirecionamento',
    extraScopes: 'Âmbitos adicionais (separados por espaços)',
    groupsClaim: 'Claim de grupos',
    mappings: 'Mapeamentos de grupos (correspondência exata)',
    mappingHint: 'Quem não estiver nestes grupos pode entrar, mas sem organização.',
    group: 'Grupo',
    tenant: 'Organização',
    addMapping: 'Adicionar mapeamento',
    saveDraft: 'Guardar rascunho',
    test: 'Testar',
    activate: 'Ativar',
    confirmed: 'Em utilização',
    draft: 'Rascunho ainda não ativo',
    tested: 'Rascunho testado',
    appliance: 'Servidor',
    securityText:
      'Os modelos de comando e os scripts de shell executam código neste servidor. Apenas os administradores do servidor podem criar ou alterar regras, vigilâncias e perfis que os utilizem. As contas de serviço nunca.',
    ssoWith: 'Iniciar sessão com',
    ssoFailed:
      'O início de sessão único não foi concluído. Tente novamente ou use a palavra-passe.',
  },
  fr: {
    open: 'Administration',
    close: 'Retour à l’espace de travail',
    account: 'Mon compte',
    status: 'État du serveur',
    tenants: 'Organisations',
    users: 'Comptes',
    members: 'Membres et rôles',
    serviceAccounts: 'Comptes de service',
    providers: 'Authentification unique',
    sessions: 'Sessions',
    audit: 'Journal d’audit',
    security: 'Sécurité des actions',
    limited:
      'Certaines sections sont masquées car votre rôle ne les autorise pas. Demandez plus d’accès à un administrateur.',
    loading: 'Chargement…',
    loadFailed: 'Impossible de charger ces informations.',
    retry: 'Réessayer',
    empty: 'Rien pour le moment.',
    loadMore: 'Charger plus',
    queued: 'En file d’attente…',
    updating: 'Enregistrement…',
    saved: 'Enregistré.',
    errorGeneric: 'La modification a été refusée. Les dernières valeurs confirmées sont affichées.',
    errorConflict:
      'Quelqu’un d’autre l’a modifié avant. Vérifiez les valeurs actuelles et réessayez.',
    errorUncertain:
      'Le résultat est inconnu. Les valeurs ont été rechargées depuis le serveur ; vérifiez-les avant de réessayer.',
    errorForbidden: 'Votre rôle ne le permet pas.',
    errorRateLimited: 'Trop de tentatives. Patientez puis réessayez.',
    errorDuplicate: 'Cet élément existe déjà.',
    errorNotFound: 'L’élément n’existe plus ou le nom est inconnu.',
    errorWeakPassword: 'Utilisez un mot de passe d’au moins 12 caractères.',
    errorPassword: 'Le mot de passe actuel est incorrect.',
    errorCode: 'Le code de vérification ne correspond pas.',
    errorLastAdmin: 'Impossible de retirer ou désactiver le dernier administrateur.',
    errorBreakGlass: 'Il s’agit de l’administrateur de secours. Transférez d’abord ce rôle.',
    errorNotTested: 'Testez le fournisseur avec succès avant de l’activer.',
    errorDiscovery: 'Le fournisseur d’identité est injoignable ou incomplet.',
    errorInvalid: 'Vérifiez les valeurs saisies.',
    confirm: 'Confirmer',
    cancel: 'Annuler',
    save: 'Enregistrer',
    create: 'Créer',
    edit: 'Gérer',
    remove: 'Retirer',
    restore: 'Rétablir',
    enable: 'Activer',
    disable: 'Désactiver',
    revoke: 'Révoquer',
    enabled: 'Activé',
    disabled: 'Désactivé',
    name: 'Nom',
    username: 'Nom d’utilisateur',
    displayName: 'Nom affiché',
    password: 'Mot de passe',
    currentPassword: 'Mot de passe actuel',
    newPassword: 'Nouveau mot de passe (12 caractères ou plus)',
    changePassword: 'Changer le mot de passe',
    externalPassword: 'Ce compte se connecte via un fournisseur d’identité.',
    twoFactor: 'Authentification à deux facteurs',
    totpOff: 'Ajoutez une application d’authentification pour protéger votre connexion.',
    totpSetup: 'Configurer l’authentificateur',
    totpSecret:
      'Saisissez cette clé dans votre application puis entrez le code à 6 chiffres affiché.',
    totpUri: 'Lien de configuration',
    totpCode: 'Code à 6 chiffres',
    totpVerify: 'Activer',
    totpOn: 'L’authentification à deux facteurs est active. Codes de secours inutilisés :',
    totpDisable: 'Désactiver la double authentification',
    newCodes: 'Nouveaux codes de secours',
    recoveryOnce: 'Conservez ces codes de secours maintenant. Ils ne sont affichés qu’une fois.',
    done: 'Terminé',
    linked: 'Comptes de connexion liés',
    link: 'Lier',
    unlink: 'Dissocier',
    mySessions: 'Mes sessions',
    thisSession: 'Cette session',
    signOutOthers: 'Fermer les autres sessions',
    lastSeen: 'Dernière utilisation',
    schema: 'Version de la base de données',
    readiness: 'Disponibilité',
    disk: 'Disque',
    workers: 'Processus par organisation',
    noWorkers: 'Aucun processus d’organisation n’a encore démarré.',
    activeSessions: 'Sessions actives',
    identifier: 'Identifiant court',
    newTenant: 'Nouvelle organisation',
    disableTenantHint:
      'La désactivation arrête le moteur et bloque tout accès. Les données sont conservées.',
    newAccount: 'Nouveau compte',
    applianceAdmin: 'Administrateur du serveur',
    makeAdmin: 'Accorder l’administration du serveur',
    removeAdmin: 'Retirer l’administration du serveur',
    emergency: 'Administrateur de secours',
    resetPassword: 'Définir le mot de passe',
    resetTotp: 'Réinitialiser la double authentification',
    transfer: 'Transférer le rôle de secours',
    transferHint:
      'Choisissez un autre administrateur actif et saisissez son nom. Ce compte sera désactivé.',
    confirmName: 'Nom du remplaçant',
    needTenant: 'Créez d’abord une organisation.',
    addMember: 'Ajouter un membre',
    createAndAdd: 'Créer un compte et l’ajouter',
    role: 'Rôle',
    roleAdmin: 'Administrateur de l’organisation',
    roleOperator: 'Opérateur',
    roleViewer: 'Lecteur',
    mapped: 'Géré par l’authentification unique',
    scopes: 'Autorisations du jeton',
    scopeRead: 'Lire les données',
    scopeAgents: 'Gérer les agents',
    scopeRules: 'Gérer les règles',
    scopeSettings: 'Gérer les réglages',
    scopeActions: 'Exécuter des actions SNMP',
    expiresDays: 'Expire après (jours, vide pour jamais)',
    expires: 'Expire',
    revoked: 'Révoqué',
    rotate: 'Renouveler le jeton',
    tokenOnce: 'Copiez ce jeton maintenant. Il n’est affiché qu’une fois.',
    newProvider: 'Nouveau fournisseur',
    issuer: 'URL de l’émetteur',
    clientId: 'ID client',
    clientSecret: 'Secret client (vide pour le conserver)',
    redirectUri: 'URI de redirection',
    extraScopes: 'Portées supplémentaires (séparées par des espaces)',
    groupsClaim: 'Revendication des groupes',
    mappings: 'Correspondances de groupes (exactes)',
    mappingHint:
      'Les personnes hors de ces groupes peuvent se connecter sans obtenir d’organisation.',
    group: 'Groupe',
    tenant: 'Organisation',
    addMapping: 'Ajouter une correspondance',
    saveDraft: 'Enregistrer le brouillon',
    test: 'Tester',
    activate: 'Mettre en service',
    confirmed: 'En service',
    draft: 'Brouillon non actif',
    tested: 'Brouillon testé',
    appliance: 'Serveur',
    securityText:
      'Les modèles de commande et les scripts shell exécutent du code sur ce serveur. Seuls les administrateurs du serveur peuvent créer ou modifier les règles, surveillances et profils qui les utilisent. Les comptes de service, jamais.',
    ssoWith: 'Se connecter avec',
    ssoFailed:
      'L’authentification unique n’a pas abouti. Réessayez ou utilisez votre mot de passe.',
  },
  ar: {
    open: 'الإدارة',
    close: 'العودة إلى مساحة العمل',
    account: 'حسابي',
    status: 'حالة الخادم',
    tenants: 'المؤسسات',
    users: 'الحسابات',
    members: 'الأعضاء والأدوار',
    serviceAccounts: 'حسابات الخدمة',
    providers: 'تسجيل الدخول الموحد',
    sessions: 'الجلسات',
    audit: 'سجل التدقيق',
    security: 'أمان الإجراءات',
    limited: 'بعض الأقسام مخفية لأن دورك لا يسمح بها. اطلب من المسؤول صلاحيات أوسع.',
    loading: 'جارٍ التحميل…',
    loadFailed: 'تعذر تحميل هذه المعلومات.',
    retry: 'إعادة المحاولة',
    empty: 'لا يوجد شيء بعد.',
    loadMore: 'تحميل المزيد',
    queued: 'في قائمة الانتظار…',
    updating: 'جارٍ الحفظ…',
    saved: 'تم الحفظ.',
    errorGeneric: 'رُفض التغيير. تظهر آخر القيم المؤكدة.',
    errorConflict: 'غيّر شخص آخر هذا أولاً. راجع القيم الحالية وحاول مرة أخرى.',
    errorUncertain:
      'النتيجة غير معروفة. أُعيد تحميل القيم من الخادم؛ تحقق منها قبل إعادة المحاولة.',
    errorForbidden: 'دورك لا يسمح بذلك.',
    errorRateLimited: 'محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.',
    errorDuplicate: 'هذا موجود بالفعل.',
    errorNotFound: 'لم يعد موجودًا أو الاسم غير معروف.',
    errorWeakPassword: 'استخدم كلمة مرور من 12 حرفًا على الأقل.',
    errorPassword: 'كلمة المرور الحالية غير صحيحة.',
    errorCode: 'رمز التحقق غير مطابق.',
    errorLastAdmin: 'لا يمكن إزالة آخر مسؤول أو تعطيله.',
    errorBreakGlass: 'هذا مسؤول الطوارئ. انقل هذا الدور أولاً.',
    errorNotTested: 'اختبر المزوّد بنجاح قبل تفعيله.',
    errorDiscovery: 'تعذر الوصول إلى مزوّد الهوية أو أن إعداده ناقص.',
    errorInvalid: 'تحقق من القيم التي أدخلتها.',
    confirm: 'تأكيد',
    cancel: 'إلغاء',
    save: 'حفظ',
    create: 'إنشاء',
    edit: 'إدارة',
    remove: 'إزالة',
    restore: 'استعادة',
    enable: 'تمكين',
    disable: 'تعطيل',
    revoke: 'إبطال',
    enabled: 'ممكّن',
    disabled: 'معطّل',
    name: 'الاسم',
    username: 'اسم المستخدم',
    displayName: 'الاسم المعروض',
    password: 'كلمة المرور',
    currentPassword: 'كلمة المرور الحالية',
    newPassword: 'كلمة مرور جديدة (12 حرفًا أو أكثر)',
    changePassword: 'تغيير كلمة المرور',
    externalPassword: 'يسجّل هذا الحساب الدخول عبر مزوّد هوية.',
    twoFactor: 'المصادقة الثنائية',
    totpOff: 'أضف تطبيق مصادقة لحماية تسجيل دخولك.',
    totpSetup: 'إعداد تطبيق المصادقة',
    totpSecret: 'أدخل هذا المفتاح في تطبيق المصادقة ثم اكتب الرمز المكوّن من 6 أرقام.',
    totpUri: 'رابط الإعداد',
    totpCode: 'رمز من 6 أرقام',
    totpVerify: 'تشغيل',
    totpOn: 'المصادقة الثنائية مفعّلة. رموز الاسترداد غير المستخدمة:',
    totpDisable: 'إيقاف المصادقة الثنائية',
    newCodes: 'رموز استرداد جديدة',
    recoveryOnce: 'احفظ رموز الاسترداد الآن. تظهر مرة واحدة فقط.',
    done: 'تم',
    linked: 'حسابات الدخول المرتبطة',
    link: 'ربط',
    unlink: 'إلغاء الربط',
    mySessions: 'جلساتي',
    thisSession: 'هذه الجلسة',
    signOutOthers: 'إنهاء الجلسات الأخرى',
    lastSeen: 'آخر استخدام',
    schema: 'إصدار قاعدة البيانات',
    readiness: 'الجاهزية',
    disk: 'القرص',
    workers: 'عمليات المؤسسات',
    noWorkers: 'لم تبدأ أي عملية مؤسسة بعد.',
    activeSessions: 'الجلسات النشطة',
    identifier: 'المعرّف المختصر',
    newTenant: 'مؤسسة جديدة',
    disableTenantHint: 'تعطيل المؤسسة يوقف محركها ويمنع الوصول. تبقى بياناتها محفوظة.',
    newAccount: 'حساب جديد',
    applianceAdmin: 'مسؤول الخادم',
    makeAdmin: 'منح إدارة الخادم',
    removeAdmin: 'سحب إدارة الخادم',
    emergency: 'مسؤول الطوارئ',
    resetPassword: 'تعيين كلمة المرور',
    resetTotp: 'إعادة ضبط المصادقة الثنائية',
    transfer: 'نقل دور الطوارئ',
    transferHint: 'اختر مسؤولاً ممكّنًا آخر واكتب اسم المستخدم. سيتم تعطيل هذا الحساب.',
    confirmName: 'اسم المستخدم البديل',
    needTenant: 'أنشئ مؤسسة أولاً.',
    addMember: 'إضافة عضو',
    createAndAdd: 'إنشاء حساب جديد وإضافته',
    role: 'الدور',
    roleAdmin: 'مسؤول المؤسسة',
    roleOperator: 'مشغّل',
    roleViewer: 'مُطّلع',
    mapped: 'يديره تسجيل الدخول الموحد',
    scopes: 'صلاحيات الرمز',
    scopeRead: 'قراءة البيانات',
    scopeAgents: 'إدارة الوكلاء',
    scopeRules: 'إدارة القواعد',
    scopeSettings: 'إدارة الإعدادات',
    scopeActions: 'تنفيذ إجراءات SNMP',
    expiresDays: 'تنتهي بعد (أيام، فارغ لعدم الانتهاء)',
    expires: 'تنتهي',
    revoked: 'مُبطل',
    rotate: 'تدوير الرمز',
    tokenOnce: 'انسخ هذا الرمز الآن. يظهر مرة واحدة فقط.',
    newProvider: 'مزوّد جديد',
    issuer: 'عنوان جهة الإصدار',
    clientId: 'معرّف العميل',
    clientSecret: 'سر العميل (اتركه فارغًا للإبقاء عليه)',
    redirectUri: 'عنوان إعادة التوجيه',
    extraScopes: 'نطاقات إضافية (مفصولة بمسافات)',
    groupsClaim: 'مطالبة المجموعات',
    mappings: 'ربط المجموعات (تطابق تام)',
    mappingHint: 'يمكن لمن هم خارج هذه المجموعات الدخول دون أي مؤسسة.',
    group: 'المجموعة',
    tenant: 'المؤسسة',
    addMapping: 'إضافة ربط',
    saveDraft: 'حفظ المسودة',
    test: 'اختبار',
    activate: 'تفعيل',
    confirmed: 'قيد الاستخدام',
    draft: 'مسودة غير مفعّلة',
    tested: 'تم اختبار المسودة',
    appliance: 'الخادم',
    securityText:
      'تنفّذ قوالب الأوامر ونصوص الصدفة شيفرة على هذا الخادم. يمكن لمسؤولي الخادم فقط إنشاء أو تغيير القواعد والمراقبات والملفات التي تستخدمها. ولا يمكن ذلك لحسابات الخدمة.',
    ssoWith: 'تسجيل الدخول عبر',
    ssoFailed: 'لم يكتمل تسجيل الدخول الموحد. حاول مرة أخرى أو استخدم كلمة المرور.',
  },
};
