/** Strings of the multi-user server screens: sign-in, setup, and tenant selection. */
import { applianceAdmin, type ApplianceAdminMessages } from './appliance-admin';

export interface ApplianceMessages {
  title: string;
  signInHint: string;
  username: string;
  password: string;
  signIn: string;
  signingIn: string;
  code: string;
  codeHint: string;
  verify: string;
  invalidCredentials: string;
  invalidCode: string;
  rateLimited: string;
  unreachable: string;
  setupTitle: string;
  setupHint: string;
  setupToken: string;
  displayName: string;
  createAdministrator: string;
  setupRejected: string;
  tenant: string;
  noTenantTitle: string;
  noTenantAdmin: string;
  noTenantUser: string;
  tenantName: string;
  createTenant: string;
  newTenant: string;
  createTenantFailed: string;
  switchTenant: string;
  signOut: string;
  signOutFailed: string;
  connecting: string;
  reconnecting: string;
  engineUnavailable: string;
  retry: string;
  cancel: string;
  loading: string;
  menu: string;
  signInExpired: string;
  createBackupCommand: string;
  verifyBackupCommand: string;
  refreshBackupsCommand: string;
  admin: ApplianceAdminMessages;
}

export const appliance: Record<'en' | 'es' | 'pt' | 'fr' | 'ar', ApplianceMessages> = {
  en: {
    title: 'MIB Beacon server',
    signInHint: 'Sign in with your server account.',
    username: 'Username',
    password: 'Password',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    code: 'Verification code',
    codeHint: 'Enter the 6-digit code from your authenticator app, or a recovery code.',
    verify: 'Verify',
    invalidCredentials: 'The username or password is not correct.',
    invalidCode: 'The sign-in was rejected. Check the password and use a new code.',
    rateLimited: 'Too many attempts. Wait a moment and try again.',
    unreachable: 'The server cannot be reached. Try again.',
    setupTitle: 'Create the first administrator',
    setupHint:
      'Paste the one-time token from the bootstrap.token file in the server data directory.',
    setupToken: 'Setup token',
    displayName: 'Display name',
    createAdministrator: 'Create administrator',
    setupRejected: 'Setup was rejected. Check the token and use a longer password.',
    tenant: 'Tenant',
    noTenantTitle: 'No tenant yet',
    noTenantAdmin: 'A tenant holds agents, MIBs, and traps. Create one to start.',
    noTenantUser: 'Your account is not a member of a tenant. Ask an administrator to add you.',
    tenantName: 'Tenant name',
    createTenant: 'Create tenant',
    newTenant: 'New tenant',
    createTenantFailed: 'The tenant could not be created. Choose a different name.',
    switchTenant: 'Switch tenant',
    signOut: 'Sign out',
    signOutFailed: 'Sign-out failed. Your session may still be active.',
    connecting: 'Connecting to the tenant engine…',
    reconnecting: 'Connection lost. Reconnecting…',
    engineUnavailable: 'The tenant engine is not available.',
    retry: 'Retry',
    cancel: 'Cancel',
    loading: 'Loading…',
    menu: "Server menu",
    signInExpired: "The sign-in expired. Start it again.",
    createBackupCommand: "Create a backup",
    verifyBackupCommand: "Verify the newest backup",
    refreshBackupsCommand: "Refresh the backup list",
    admin: applianceAdmin.en,
  },
  es: {
    title: 'Servidor MIB Beacon',
    signInHint: 'Inicia sesión con tu cuenta del servidor.',
    username: 'Usuario',
    password: 'Contraseña',
    signIn: 'Iniciar sesión',
    signingIn: 'Iniciando sesión…',
    code: 'Código de verificación',
    codeHint:
      'Ingresa el código de 6 dígitos de tu aplicación de autenticación o un código de recuperación.',
    verify: 'Verificar',
    invalidCredentials: 'El usuario o la contraseña no son correctos.',
    invalidCode: 'Se rechazó el inicio de sesión. Revisa la contraseña y usa un código nuevo.',
    rateLimited: 'Demasiados intentos. Espera un momento y vuelve a intentar.',
    unreachable: 'No se puede contactar al servidor. Vuelve a intentar.',
    setupTitle: 'Crear el primer administrador',
    setupHint:
      'Pega el token de un solo uso del archivo bootstrap.token del directorio de datos del servidor.',
    setupToken: 'Token de configuración',
    displayName: 'Nombre visible',
    createAdministrator: 'Crear administrador',
    setupRejected: 'Se rechazó la configuración. Revisa el token y usa una contraseña más larga.',
    tenant: 'Inquilino',
    noTenantTitle: 'Todavía no hay inquilinos',
    noTenantAdmin: 'Un inquilino contiene agentes, MIB y traps. Crea uno para empezar.',
    noTenantUser:
      'Tu cuenta no pertenece a ningún inquilino. Pide a un administrador que te agregue.',
    tenantName: 'Nombre del inquilino',
    createTenant: 'Crear inquilino',
    newTenant: 'Nuevo inquilino',
    createTenantFailed: 'No se pudo crear el inquilino. Elige otro nombre.',
    switchTenant: 'Cambiar de inquilino',
    signOut: 'Cerrar sesión',
    signOutFailed: 'No se pudo cerrar la sesión. Puede que siga activa.',
    connecting: 'Conectando con el motor del inquilino…',
    reconnecting: 'Se perdió la conexión. Reconectando…',
    engineUnavailable: 'El motor del inquilino no está disponible.',
    retry: 'Reintentar',
    cancel: 'Cancelar',
    loading: 'Cargando…',
    menu: "Menú del servidor",
    signInExpired: "El inicio de sesión venció. Empezalo de nuevo.",
    createBackupCommand: "Crear una copia de seguridad",
    verifyBackupCommand: "Verificar la copia más reciente",
    refreshBackupsCommand: "Actualizar la lista de copias",
    admin: applianceAdmin.es,
  },
  pt: {
    title: 'Servidor MIB Beacon',
    signInHint: 'Entre com a sua conta do servidor.',
    username: 'Usuário',
    password: 'Senha',
    signIn: 'Entrar',
    signingIn: 'Entrando…',
    code: 'Código de verificação',
    codeHint:
      'Digite o código de 6 dígitos do aplicativo autenticador ou um código de recuperação.',
    verify: 'Verificar',
    invalidCredentials: 'O usuário ou a senha não estão corretos.',
    invalidCode: 'A entrada foi recusada. Confira a senha e use um código novo.',
    rateLimited: 'Tentativas demais. Aguarde um momento e tente de novo.',
    unreachable: 'Não foi possível acessar o servidor. Tente de novo.',
    setupTitle: 'Criar o primeiro administrador',
    setupHint:
      'Cole o token de uso único do arquivo bootstrap.token no diretório de dados do servidor.',
    setupToken: 'Token de configuração',
    displayName: 'Nome de exibição',
    createAdministrator: 'Criar administrador',
    setupRejected: 'A configuração foi recusada. Confira o token e use uma senha mais longa.',
    tenant: 'Locatário',
    noTenantTitle: 'Ainda não há locatários',
    noTenantAdmin: 'Um locatário guarda agentes, MIBs e traps. Crie um para começar.',
    noTenantUser:
      'A sua conta não pertence a nenhum locatário. Peça a um administrador para adicioná-la.',
    tenantName: 'Nome do locatário',
    createTenant: 'Criar locatário',
    newTenant: 'Novo locatário',
    createTenantFailed: 'Não foi possível criar o locatário. Escolha outro nome.',
    switchTenant: 'Trocar de locatário',
    signOut: 'Sair',
    signOutFailed: 'Não foi possível sair. A sessão pode continuar ativa.',
    connecting: 'Conectando ao motor do locatário…',
    reconnecting: 'Conexão perdida. Reconectando…',
    engineUnavailable: 'O motor do locatário não está disponível.',
    retry: 'Tentar de novo',
    cancel: 'Cancelar',
    loading: 'Carregando…',
    menu: "Menu do servidor",
    signInExpired: "O login expirou. Comece novamente.",
    createBackupCommand: "Criar um backup",
    verifyBackupCommand: "Verificar o backup mais recente",
    refreshBackupsCommand: "Atualizar a lista de backups",
    admin: applianceAdmin.pt,
  },
  fr: {
    title: 'Serveur MIB Beacon',
    signInHint: 'Connectez-vous avec votre compte du serveur.',
    username: 'Nom d’utilisateur',
    password: 'Mot de passe',
    signIn: 'Se connecter',
    signingIn: 'Connexion…',
    code: 'Code de vérification',
    codeHint:
      'Saisissez le code à 6 chiffres de votre application d’authentification ou un code de secours.',
    verify: 'Vérifier',
    invalidCredentials: 'Le nom d’utilisateur ou le mot de passe est incorrect.',
    invalidCode:
      'La connexion a été refusée. Vérifiez le mot de passe et utilisez un nouveau code.',
    rateLimited: 'Trop de tentatives. Patientez un instant puis réessayez.',
    unreachable: 'Le serveur est injoignable. Réessayez.',
    setupTitle: 'Créer le premier administrateur',
    setupHint:
      'Collez le jeton à usage unique du fichier bootstrap.token du répertoire de données du serveur.',
    setupToken: 'Jeton de configuration',
    displayName: 'Nom affiché',
    createAdministrator: 'Créer l’administrateur',
    setupRejected:
      'La configuration a été refusée. Vérifiez le jeton et utilisez un mot de passe plus long.',
    tenant: 'Locataire',
    noTenantTitle: 'Aucun locataire',
    noTenantAdmin:
      'Un locataire contient des agents, des MIB et des traps. Créez-en un pour commencer.',
    noTenantUser:
      'Votre compte n’appartient à aucun locataire. Demandez à un administrateur de vous ajouter.',
    tenantName: 'Nom du locataire',
    createTenant: 'Créer le locataire',
    newTenant: 'Nouveau locataire',
    createTenantFailed: 'Impossible de créer le locataire. Choisissez un autre nom.',
    switchTenant: 'Changer de locataire',
    signOut: 'Se déconnecter',
    signOutFailed: 'La déconnexion a échoué. La session est peut-être toujours active.',
    connecting: 'Connexion au moteur du locataire…',
    reconnecting: 'Connexion perdue. Reconnexion…',
    engineUnavailable: 'Le moteur du locataire n’est pas disponible.',
    retry: 'Réessayer',
    cancel: 'Annuler',
    loading: 'Chargement…',
    menu: "Menu du serveur",
    signInExpired: "La connexion a expiré. Recommencez.",
    createBackupCommand: "Créer une sauvegarde",
    verifyBackupCommand: "Vérifier la sauvegarde la plus récente",
    refreshBackupsCommand: "Actualiser la liste des sauvegardes",
    admin: applianceAdmin.fr,
  },
  ar: {
    title: 'خادم MIB Beacon',
    signInHint: 'سجّل الدخول بحسابك على الخادم.',
    username: 'اسم المستخدم',
    password: 'كلمة المرور',
    signIn: 'تسجيل الدخول',
    signingIn: 'جارٍ تسجيل الدخول…',
    code: 'رمز التحقق',
    codeHint: 'أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة أو رمز استرداد.',
    verify: 'تحقق',
    invalidCredentials: 'اسم المستخدم أو كلمة المرور غير صحيحة.',
    invalidCode: 'رُفض تسجيل الدخول. تحقق من كلمة المرور واستخدم رمزًا جديدًا.',
    rateLimited: 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',
    unreachable: 'تعذر الوصول إلى الخادم. أعد المحاولة.',
    setupTitle: 'إنشاء أول مسؤول',
    setupHint: 'الصق الرمز المميز أحادي الاستخدام من ملف bootstrap.token في دليل بيانات الخادم.',
    setupToken: 'رمز الإعداد',
    displayName: 'الاسم المعروض',
    createAdministrator: 'إنشاء المسؤول',
    setupRejected: 'رُفض الإعداد. تحقق من الرمز واستخدم كلمة مرور أطول.',
    tenant: 'المستأجر',
    noTenantTitle: 'لا يوجد مستأجر بعد',
    noTenantAdmin: 'يحتوي المستأجر على الوكلاء وملفات MIB والمصائد. أنشئ واحدًا للبدء.',
    noTenantUser: 'حسابك ليس عضوًا في أي مستأجر. اطلب من مسؤول إضافتك.',
    tenantName: 'اسم المستأجر',
    createTenant: 'إنشاء مستأجر',
    newTenant: 'مستأجر جديد',
    createTenantFailed: 'تعذر إنشاء المستأجر. اختر اسمًا آخر.',
    switchTenant: 'تبديل المستأجر',
    signOut: 'تسجيل الخروج',
    signOutFailed: 'فشل تسجيل الخروج. قد تظل جلستك نشطة.',
    connecting: 'جارٍ الاتصال بمحرك المستأجر…',
    reconnecting: 'انقطع الاتصال. جارٍ إعادة الاتصال…',
    engineUnavailable: 'محرك المستأجر غير متاح.',
    retry: 'إعادة المحاولة',
    cancel: 'إلغاء',
    loading: 'جارٍ التحميل…',
    menu: "قائمة الخادم",
    signInExpired: "انتهت صلاحية تسجيل الدخول. ابدأ من جديد.",
    createBackupCommand: "إنشاء نسخة احتياطية",
    verifyBackupCommand: "التحقق من أحدث نسخة احتياطية",
    refreshBackupsCommand: "تحديث قائمة النسخ الاحتياطية",
    admin: applianceAdmin.ar,
  },
};
