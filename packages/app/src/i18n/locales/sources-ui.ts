/** Remote source browser and resolver health dashboard. */
export interface SourcesUiMessages {
  consentFirst: string;
  healthTitle: string;
  healthNoSource: string;
  createSource: string;
  healthNote: string;
  loadingCaps: string;
  sourceTotal_zero: string;
  sourceTotal_one: string;
  sourceTotal_two: string;
  sourceTotal_few: string;
  sourceTotal_many: string;
  sourceTotal_other: string;
  checkEnabled: string;
  refreshHealth: string;
  scheduledChecks: string;
  scheduledNote: string;
  enabledOn: string;
  disabledOff: string;
  interval: string;
  concurrency: string;
  lastChecked: string;
  scheduleLine: string;
  nextStep: string;
  cancel: string;
  check: string;
  history: string;
  scheduled: string;
  schedule: string;
  healthHistory: string;
  close: string;
  recordLine: string;
  noHealth: string;
  unsafePath: string;
  pathEscapes: string;
  unsafeTarget: string;
  outsideRoot: string;
  targetEscapes: string;
  noRemoteSource: string;
  browseIntro: string;
  refresh: string;
  loading: string;
  sourceSelector: string;
  browseUnavailable: string;
  browseUnavailableNote: string;
  path: string;
  up: string;
  loadingDir: string;
  cannotBrowse: string;
  tryAgain: string;
  backendAction: string;
  backendNote: string;
  emptyDir: string;
  emptyDirHint: string;
  entries: string;
  openDir: string;
  remoteTitle: string;
  configureSources: string;
  latency: string;
  scheduleWorkers: string;
  sourcesLoading: string;
  sourcesLoadFailed: string;
  sourcesConfirmed: string;
  changesQueued_zero: string;
  changesQueued_one: string;
  changesQueued_two: string;
  changesQueued_few: string;
  changesQueued_many: string;
  changesQueued_other: string;
  updatingQueued: string;
  updatingSources: string;
  changesSaved: string;
  changeRejected: string;
  changeUncertain: string;
  changeConflict: string;
}

export const sourcesUiEn: SourcesUiMessages = {
  consentFirst: 'Remember external resolver consent in Privacy & automation before enabling health traffic.',
  healthTitle: 'Resolver source health',
  healthNoSource: 'No resolver source is configured yet. Create one before running a health check.',
  createSource: 'Create resolver source',
  healthNote: 'Checks are manual by default. Scheduled checks never start until global and per-source opt-in are enabled.',
  loadingCaps: 'LOADING',
  sourceTotal_zero: '{{count}} SOURCES',
  sourceTotal_one: '{{count}} SOURCE',
  sourceTotal_two: '{{count}} SOURCES',
  sourceTotal_few: '{{count}} SOURCES',
  sourceTotal_many: '{{count}} SOURCES',
  sourceTotal_other: '{{count}} SOURCES',
  checkEnabled: 'Check enabled sources',
  refreshHealth: 'Refresh health',
  scheduledChecks: 'Scheduled checks',
  scheduledNote: 'Global switch is off by default; each source also requires an explicit opt-in.',
  enabledOn: 'Enabled',
  disabledOff: 'Disabled',
  interval: 'Interval',
  concurrency: 'Concurrency',
  lastChecked: '{{value}}last checked {{checkedAt}}{{value2}}',
  scheduleLine: 'Schedule: {{value}}',
  nextStep: 'Next: {{remediation}}',
  cancel: 'Cancel',
  check: 'Check',
  history: 'History',
  scheduled: 'Scheduled',
  schedule: 'Schedule',
  healthHistory: 'Health history',
  close: 'Close',
  recordLine: '{{stage}} · {{checkedAt}} · rev {{revision}}',
  noHealth: 'No persisted health results for this source yet.',
  unsafePath: 'Remote path is not safe.',
  pathEscapes: 'Remote path escapes its configured root.',
  unsafeTarget: 'Remote navigation target is not safe.',
  outsideRoot: 'The source returned a path outside its configured root.',
  targetEscapes: 'Remote navigation target escapes its configured root.',
  noRemoteSource: 'No enabled WebDAV, SSH, SFTP, SCP, or FTP source is configured yet.',
  browseIntro: 'Browse configured sources without leaving this workspace.',
  refresh: 'Refresh',
  loading: 'Loading…',
  sourceSelector: 'Remote source selector',
  browseUnavailable: 'Browsing is not available yet',
  browseUnavailableNote: 'The configured source list is available, but this host has no resolver browse API.',
  path: 'Path',
  up: 'Up',
  loadingDir: 'Loading directory…',
  cannotBrowse: 'Unable to browse this source.',
  tryAgain: 'Try again',
  backendAction: 'Backend action required',
  backendNote: 'Browsing needs a resolver API implementation for the selected source type.',
  emptyDir: 'This directory is empty',
  emptyDirHint: 'Try another configured source or path.',
  entries: 'Remote source entries',
  openDir: 'Open directory {{name}}',
  remoteTitle: 'Remote MIB sources',
  configureSources: 'Configure sources',
  latency: ' · {{latencyMs}} ms',
  scheduleWorkers: '{{intervalMs}} · {{concurrency}} workers',
  sourcesLoading: 'Loading authoritative resolver sources…',
  sourcesLoadFailed: 'Source load failed. {{error}}',
  sourcesConfirmed: 'Sources confirmed.',
  changesQueued_zero: '{{count}} source changes queued.',
  changesQueued_one: '{{count}} source change queued.',
  changesQueued_two: '{{count}} source changes queued.',
  changesQueued_few: '{{count}} source changes queued.',
  changesQueued_many: '{{count}} source changes queued.',
  changesQueued_other: '{{count}} source changes queued.',
  updatingQueued: 'Updating sources · {{queued}} queued…',
  updatingSources: 'Updating sources…',
  changesSaved: 'Source changes saved and confirmed.',
  changeRejected: 'Source change rejected; restored confirmed sources. {{error}}',
  changeUncertain: 'Source change outcome uncertain; reconcile with the engine. {{error}}',
  changeConflict: 'Remote sources differ from the requested change. {{error}}',
};

export const sourcesUiEs: SourcesUiMessages = {
  consentFirst: 'Recordá el consentimiento del resolvedor externo en Privacidad y automatización antes de habilitar el tráfico de estado.',
  healthTitle: 'Estado de las fuentes del resolvedor',
  healthNoSource: 'Todavía no hay ninguna fuente del resolvedor configurada. Creá una antes de ejecutar una comprobación de estado.',
  createSource: 'Crear fuente del resolvedor',
  healthNote: 'Las comprobaciones son manuales por defecto. Las programadas nunca arrancan hasta habilitar la opción global y la de cada fuente.',
  loadingCaps: 'CARGANDO',
  sourceTotal_zero: '{{count}} FUENTES',
  sourceTotal_one: '{{count}} FUENTE',
  sourceTotal_two: '{{count}} FUENTES',
  sourceTotal_few: '{{count}} FUENTES',
  sourceTotal_many: '{{count}} FUENTES',
  sourceTotal_other: '{{count}} FUENTES',
  checkEnabled: 'Comprobar fuentes habilitadas',
  refreshHealth: 'Actualizar estado',
  scheduledChecks: 'Comprobaciones programadas',
  scheduledNote: 'El interruptor global está desactivado por defecto; cada fuente también requiere habilitación explícita.',
  enabledOn: 'Habilitadas',
  disabledOff: 'Desactivadas',
  interval: 'Intervalo',
  concurrency: 'Concurrencia',
  lastChecked: '{{value}}última comprobación {{checkedAt}}{{value2}}',
  scheduleLine: 'Programación: {{value}}',
  nextStep: 'Siguiente paso: {{remediation}}',
  cancel: 'Cancelar',
  check: 'Comprobar',
  history: 'Historial',
  scheduled: 'Programada',
  schedule: 'Programar',
  healthHistory: 'Historial de estado',
  close: 'Cerrar',
  recordLine: '{{stage}} · {{checkedAt}} · rev {{revision}}',
  noHealth: 'Todavía no hay resultados de estado guardados para esta fuente.',
  unsafePath: 'La ruta remota no es segura.',
  pathEscapes: 'La ruta remota sale de la raíz configurada.',
  unsafeTarget: 'El destino de navegación remota no es seguro.',
  outsideRoot: 'La fuente devolvió una ruta fuera de la raíz configurada.',
  targetEscapes: 'El destino de navegación remota sale de la raíz configurada.',
  noRemoteSource: 'Todavía no hay ninguna fuente WebDAV, SSH, SFTP, SCP o FTP habilitada y configurada.',
  browseIntro: 'Explorá las fuentes configuradas sin salir de este espacio de trabajo.',
  refresh: 'Actualizar',
  loading: 'Cargando…',
  sourceSelector: 'Selector de fuente remota',
  browseUnavailable: 'La exploración todavía no está disponible',
  browseUnavailableNote: 'La lista de fuentes configuradas está disponible, pero este host no tiene API de exploración del resolvedor.',
  path: 'Ruta',
  up: 'Subir',
  loadingDir: 'Cargando el directorio…',
  cannotBrowse: 'No se puede explorar esta fuente.',
  tryAgain: 'Reintentar',
  backendAction: 'Se requiere una acción en el backend',
  backendNote: 'La exploración necesita una implementación de la API del resolvedor para el tipo de fuente seleccionado.',
  emptyDir: 'Este directorio está vacío',
  emptyDirHint: 'Probá otra fuente o ruta configurada.',
  entries: 'Entradas de la fuente remota',
  openDir: 'Abrir el directorio {{name}}',
  remoteTitle: 'Fuentes MIB remotas',
  configureSources: 'Configurar fuentes',
  latency: ' · {{latencyMs}} ms',
  scheduleWorkers: '{{intervalMs}} · {{concurrency}} trabajadores',
  sourcesLoading: 'Cargando las fuentes confirmadas del resolvedor…',
  sourcesLoadFailed: 'No se pudieron cargar las fuentes. {{error}}',
  sourcesConfirmed: 'Fuentes confirmadas.',
  changesQueued_zero: '{{count}} cambios de fuentes en cola.',
  changesQueued_one: '{{count}} cambio de fuente en cola.',
  changesQueued_two: '{{count}} cambios de fuentes en cola.',
  changesQueued_few: '{{count}} cambios de fuentes en cola.',
  changesQueued_many: '{{count}} cambios de fuentes en cola.',
  changesQueued_other: '{{count}} cambios de fuentes en cola.',
  updatingQueued: 'Actualizando fuentes · {{queued}} en cola…',
  updatingSources: 'Actualizando fuentes…',
  changesSaved: 'Cambios de fuentes guardados y confirmados.',
  changeRejected: 'Se rechazó el cambio; se restauraron las fuentes confirmadas. {{error}}',
  changeUncertain: 'El resultado del cambio es incierto; conciliá con el motor. {{error}}',
  changeConflict: 'Las fuentes remotas difieren del cambio solicitado. {{error}}',
};

export const sourcesUiPt: SourcesUiMessages = {
  consentFirst: 'Lembre o consentimento do resolvedor externo em Privacidade e automação antes de ativar o tráfego de integridade.',
  healthTitle: 'Integridade das fontes do resolvedor',
  healthNoSource: 'Nenhuma fonte do resolvedor configurada. Crie uma antes de executar uma verificação de integridade.',
  createSource: 'Criar fonte do resolvedor',
  healthNote: 'As verificações são manuais por padrão. Verificações agendadas não começam até que a opção global e por fonte sejam ativadas.',
  loadingCaps: 'CARREGANDO',
  sourceTotal_zero: '{{count}} FONTES',
  sourceTotal_one: '{{count}} FONTE',
  sourceTotal_two: '{{count}} FONTES',
  sourceTotal_few: '{{count}} FONTES',
  sourceTotal_many: '{{count}} FONTES',
  sourceTotal_other: '{{count}} FONTES',
  checkEnabled: 'Verificar fontes ativadas',
  refreshHealth: 'Atualizar integridade',
  scheduledChecks: 'Verificações agendadas',
  scheduledNote: 'A chave global vem desativada; cada fonte também exige ativação explícita.',
  enabledOn: 'Ativadas',
  disabledOff: 'Desativadas',
  interval: 'Intervalo',
  concurrency: 'Concorrência',
  lastChecked: '{{value}}última verificação {{checkedAt}}{{value2}}',
  scheduleLine: 'Agendamento: {{value}}',
  nextStep: 'Próximo passo: {{remediation}}',
  cancel: 'Cancelar',
  check: 'Verificar',
  history: 'Histórico',
  scheduled: 'Agendada',
  schedule: 'Agendar',
  healthHistory: 'Histórico de integridade',
  close: 'Fechar',
  recordLine: '{{stage}} · {{checkedAt}} · rev {{revision}}',
  noHealth: 'Ainda não há resultados de integridade salvos para esta fonte.',
  unsafePath: 'O caminho remoto não é seguro.',
  pathEscapes: 'O caminho remoto sai da raiz configurada.',
  unsafeTarget: 'O destino de navegação remota não é seguro.',
  outsideRoot: 'A fonte retornou um caminho fora da raiz configurada.',
  targetEscapes: 'O destino de navegação remota sai da raiz configurada.',
  noRemoteSource: 'Ainda não há fonte WebDAV, SSH, SFTP, SCP ou FTP ativada e configurada.',
  browseIntro: 'Navegue pelas fontes configuradas sem sair deste espaço de trabalho.',
  refresh: 'Atualizar',
  loading: 'Carregando…',
  sourceSelector: 'Seletor de fonte remota',
  browseUnavailable: 'A navegação ainda não está disponível',
  browseUnavailableNote: 'A lista de fontes configuradas está disponível, mas este host não tem API de navegação do resolvedor.',
  path: 'Caminho',
  up: 'Subir',
  loadingDir: 'Carregando o diretório…',
  cannotBrowse: 'Não foi possível navegar nesta fonte.',
  tryAgain: 'Tentar novamente',
  backendAction: 'Ação necessária no backend',
  backendNote: 'A navegação precisa de uma implementação da API do resolvedor para o tipo de fonte selecionado.',
  emptyDir: 'Este diretório está vazio',
  emptyDirHint: 'Tente outra fonte ou caminho configurado.',
  entries: 'Entradas da fonte remota',
  openDir: 'Abrir o diretório {{name}}',
  remoteTitle: 'Fontes MIB remotas',
  configureSources: 'Configurar fontes',
  latency: ' · {{latencyMs}} ms',
  scheduleWorkers: '{{intervalMs}} · {{concurrency}} trabalhadores',
  sourcesLoading: 'Carregando as fontes confirmadas do resolvedor…',
  sourcesLoadFailed: 'Falha ao carregar as fontes. {{error}}',
  sourcesConfirmed: 'Fontes confirmadas.',
  changesQueued_zero: '{{count}} alterações de fontes na fila.',
  changesQueued_one: '{{count}} alteração de fonte na fila.',
  changesQueued_two: '{{count}} alterações de fontes na fila.',
  changesQueued_few: '{{count}} alterações de fontes na fila.',
  changesQueued_many: '{{count}} alterações de fontes na fila.',
  changesQueued_other: '{{count}} alterações de fontes na fila.',
  updatingQueued: 'Atualizando fontes · {{queued}} na fila…',
  updatingSources: 'Atualizando fontes…',
  changesSaved: 'Alterações de fontes salvas e confirmadas.',
  changeRejected: 'Alteração rejeitada; as fontes confirmadas foram restauradas. {{error}}',
  changeUncertain: 'Resultado da alteração incerto; reconcilie com o mecanismo. {{error}}',
  changeConflict: 'As fontes remotas diferem da alteração solicitada. {{error}}',
};

export const sourcesUiFr: SourcesUiMessages = {
  consentFirst: 'Mémorisez le consentement du résolveur externe dans Confidentialité et automatisation avant d’activer le trafic de santé.',
  healthTitle: 'Santé des sources du résolveur',
  healthNoSource: 'Aucune source de résolveur n’est configurée. Créez-en une avant de lancer un contrôle de santé.',
  createSource: 'Créer une source de résolveur',
  healthNote: 'Les contrôles sont manuels par défaut. Les contrôles planifiés ne démarrent qu’après activation globale et par source.',
  loadingCaps: 'CHARGEMENT',
  sourceTotal_zero: '{{count}} SOURCES CONFIGURÉES',
  sourceTotal_one: '{{count}} SOURCE CONFIGURÉE',
  sourceTotal_two: '{{count}} SOURCES CONFIGURÉES',
  sourceTotal_few: '{{count}} SOURCES CONFIGURÉES',
  sourceTotal_many: '{{count}} SOURCES CONFIGURÉES',
  sourceTotal_other: '{{count}} SOURCES CONFIGURÉES',
  checkEnabled: 'Contrôler les sources activées',
  refreshHealth: 'Actualiser la santé',
  scheduledChecks: 'Contrôles planifiés',
  scheduledNote: 'L’interrupteur global est désactivé par défaut ; chaque source exige aussi une activation explicite.',
  enabledOn: 'Activés',
  disabledOff: 'Désactivés',
  interval: 'Intervalle',
  concurrency: 'Parallélisme',
  lastChecked: '{{value}}dernier contrôle {{checkedAt}}{{value2}}',
  scheduleLine: 'Planification : {{value}}',
  nextStep: 'Étape suivante : {{remediation}}',
  cancel: 'Annuler',
  check: 'Contrôler',
  history: 'Historique',
  scheduled: 'Planifiée',
  schedule: 'Planifier',
  healthHistory: 'Historique de santé',
  close: 'Fermer',
  recordLine: '{{stage}} · {{checkedAt}} · rév {{revision}}',
  noHealth: 'Aucun résultat de santé enregistré pour cette source.',
  unsafePath: 'Le chemin distant n’est pas sûr.',
  pathEscapes: 'Le chemin distant sort de sa racine configurée.',
  unsafeTarget: 'La cible de navigation distante n’est pas sûre.',
  outsideRoot: 'La source a renvoyé un chemin hors de sa racine configurée.',
  targetEscapes: 'La cible de navigation distante sort de sa racine configurée.',
  noRemoteSource: 'Aucune source WebDAV, SSH, SFTP, SCP ou FTP activée n’est configurée.',
  browseIntro: 'Parcourez les sources configurées sans quitter cet espace de travail.',
  refresh: 'Actualiser',
  loading: 'Chargement…',
  sourceSelector: 'Sélecteur de source distante',
  browseUnavailable: 'La navigation n’est pas encore disponible',
  browseUnavailableNote: 'La liste des sources configurées est disponible, mais cet hôte n’a pas d’API de navigation du résolveur.',
  path: 'Chemin',
  up: 'Remonter',
  loadingDir: 'Chargement du répertoire…',
  cannotBrowse: 'Impossible de parcourir cette source.',
  tryAgain: 'Réessayer',
  backendAction: 'Action requise côté serveur',
  backendNote: 'La navigation nécessite une implémentation de l’API du résolveur pour le type de source choisi.',
  emptyDir: 'Ce répertoire est vide',
  emptyDirHint: 'Essayez une autre source ou un autre chemin configuré.',
  entries: 'Entrées de la source distante',
  openDir: 'Ouvrir le répertoire {{name}}',
  remoteTitle: 'Sources MIB distantes',
  configureSources: 'Configurer les sources',
  latency: ' · {{latencyMs}} ms',
  scheduleWorkers: '{{intervalMs}} · {{concurrency}} processus',
  sourcesLoading: 'Chargement des sources confirmées du résolveur…',
  sourcesLoadFailed: 'Échec du chargement des sources. {{error}}',
  sourcesConfirmed: 'Sources confirmées.',
  changesQueued_zero: '{{count}} modifications de sources en attente.',
  changesQueued_one: '{{count}} modification de source en attente.',
  changesQueued_two: '{{count}} modifications de sources en attente.',
  changesQueued_few: '{{count}} modifications de sources en attente.',
  changesQueued_many: '{{count}} modifications de sources en attente.',
  changesQueued_other: '{{count}} modifications de sources en attente.',
  updatingQueued: 'Mise à jour des sources · {{queued}} en attente…',
  updatingSources: 'Mise à jour des sources…',
  changesSaved: 'Modifications des sources enregistrées et confirmées.',
  changeRejected: 'Modification refusée ; les sources confirmées ont été rétablies. {{error}}',
  changeUncertain: 'Résultat de la modification incertain ; rapprochez avec le moteur. {{error}}',
  changeConflict: 'Les sources distantes diffèrent de la modification demandée. {{error}}',
};

export const sourcesUiAr: SourcesUiMessages = {
  consentFirst: 'تذكّر الموافقة على المحلِّل الخارجي في الخصوصية والأتمتة قبل تفعيل حركة فحص السلامة.',
  healthTitle: 'سلامة مصادر المحلِّل',
  healthNoSource: 'لا يوجد مصدر محلِّل مهيأ بعد. أنشئ واحدًا قبل تشغيل فحص السلامة.',
  createSource: 'إنشاء مصدر محلِّل',
  healthNote: 'عمليات الفحص يدوية افتراضيًا. ولا تبدأ الفحوص المجدولة إلا بعد تفعيل الخيار العام وخيار كل مصدر.',
  loadingCaps: 'جارٍ التحميل',
  sourceTotal_zero: 'لا مصادر',
  sourceTotal_one: 'مصدر واحد',
  sourceTotal_two: 'مصدران',
  sourceTotal_few: '{{count}} مصادر',
  sourceTotal_many: '{{count}} مصدرًا',
  sourceTotal_other: '{{count}} مصدر',
  checkEnabled: 'فحص المصادر المفعّلة',
  refreshHealth: 'تحديث السلامة',
  scheduledChecks: 'الفحوص المجدولة',
  scheduledNote: 'المفتاح العام متوقف افتراضيًا؛ ويتطلب كل مصدر تفعيلًا صريحًا أيضًا.',
  enabledOn: 'مفعّلة',
  disabledOff: 'معطّلة',
  interval: 'الفاصل',
  concurrency: 'التزامن',
  lastChecked: '{{value}}آخر فحص {{checkedAt}}{{value2}}',
  scheduleLine: 'الجدولة: {{value}}',
  nextStep: 'الخطوة التالية: {{remediation}}',
  cancel: 'إلغاء',
  check: 'فحص',
  history: 'السجل',
  scheduled: 'مجدول',
  schedule: 'جدولة',
  healthHistory: 'سجل السلامة',
  close: 'إغلاق',
  recordLine: '{{stage}} · {{checkedAt}} · مراجعة {{revision}}',
  noHealth: 'لا توجد نتائج سلامة محفوظة لهذا المصدر بعد.',
  unsafePath: 'المسار البعيد غير آمن.',
  pathEscapes: 'المسار البعيد يخرج عن الجذر المهيأ.',
  unsafeTarget: 'وجهة التصفح البعيد غير آمنة.',
  outsideRoot: 'أعاد المصدر مسارًا خارج الجذر المهيأ.',
  targetEscapes: 'وجهة التصفح البعيد تخرج عن الجذر المهيأ.',
  noRemoteSource: 'لا يوجد بعد مصدر WebDAV أو SSH أو SFTP أو SCP أو FTP مفعّل ومهيأ.',
  browseIntro: 'تصفّح المصادر المهيأة دون مغادرة مساحة العمل هذه.',
  refresh: 'تحديث',
  loading: 'جارٍ التحميل…',
  sourceSelector: 'محدد المصدر البعيد',
  browseUnavailable: 'التصفح غير متاح بعد',
  browseUnavailableNote: 'قائمة المصادر المهيأة متاحة، لكن هذا المضيف لا يملك واجهة تصفح للمحلِّل.',
  path: 'المسار',
  up: 'للأعلى',
  loadingDir: 'جارٍ تحميل الدليل…',
  cannotBrowse: 'تعذّر تصفح هذا المصدر.',
  tryAgain: 'إعادة المحاولة',
  backendAction: 'يلزم إجراء في الخلفية',
  backendNote: 'يحتاج التصفح إلى تنفيذ لواجهة المحلِّل لنوع المصدر المحدد.',
  emptyDir: 'هذا الدليل فارغ',
  emptyDirHint: 'جرّب مصدرًا أو مسارًا مهيأً آخر.',
  entries: 'عناصر المصدر البعيد',
  openDir: 'فتح الدليل {{name}}',
  remoteTitle: 'مصادر MIB البعيدة',
  configureSources: 'تهيئة المصادر',
  latency: ' · {{latencyMs}} مللي ثانية',
  scheduleWorkers: '{{intervalMs}} · {{concurrency}} عمال',
  sourcesLoading: 'جارٍ تحميل مصادر المحلِّل المعتمدة…',
  sourcesLoadFailed: 'فشل تحميل المصادر. {{error}}',
  sourcesConfirmed: 'تم تأكيد المصادر.',
  changesQueued_zero: 'لا تغييرات في الانتظار.',
  changesQueued_one: 'تغيير واحد في الانتظار.',
  changesQueued_two: 'تغييران في الانتظار.',
  changesQueued_few: '{{count}} تغييرات في الانتظار.',
  changesQueued_many: '{{count}} تغييرًا في الانتظار.',
  changesQueued_other: '{{count}} تغيير في الانتظار.',
  updatingQueued: 'جارٍ تحديث المصادر · {{queued}} في الانتظار…',
  updatingSources: 'جارٍ تحديث المصادر…',
  changesSaved: 'حُفظت تغييرات المصادر وتأكدت.',
  changeRejected: 'رُفض التغيير واستُعيدت المصادر المؤكدة. {{error}}',
  changeUncertain: 'نتيجة التغيير غير مؤكدة؛ طابق مع المحرك. {{error}}',
  changeConflict: 'تختلف المصادر البعيدة عن التغيير المطلوب. {{error}}',
};
