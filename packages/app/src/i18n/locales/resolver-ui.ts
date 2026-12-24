/** Resolver sources, remote browsing, and vendor MIB packs. */
export interface ResolverUiMessages {
  truncated: string;
  confirm: string;
  revokeTitle: string;
  revokeBody: string;
  removePublisherTitle: string;
  removePublisherBody: string;
  openFirst: string;
  commandBrowsePacks: string;
  commandInstallPack: string;
  commandUpdatePack: string;
  commandRemovePack: string;
  commandCancelPack: string;
  allow: string;
  deny: string;
  cancel: string;
  contactHosts: string;
  partialLookup: string;
  retryLookup: string;
  readHostKey: string;
  readingHostKey: string;
  hostKeyObserved: string;
  useFingerprint: string;
  hostKeyHelp: string;
  additionalHosts: string;
  additionalHostsHelp: string;
  allowPrivate: string;
  unapprovedHosts: string;
  allowHost: string;
  browseHelp: string;
  importSelected: string;
  copyPath: string;
  pathCopied: string;
  copyUnavailable: string;
  retrieving: string;
  importStarted: string;
  selectedFile: string;
  packsTitle: string;
  packsIntro: string;
  publishers: string;
  noPublishers: string;
  addPublisher: string;
  publisherId: string;
  keyId: string;
  manifestUrl: string;
  publicKey: string;
  extraOrigins: string;
  reviewKey: string;
  trustTitle: string;
  trustBody: string;
  trust: string;
  copyFingerprint: string;
  revoke: string;
  removePublisher: string;
  revoked: string;
  checkPublishers: string;
  noPacks: string;
  install: string;
  update: string;
  removePack: string;
  installedVersion: string;
  updateAvailable: string;
  expired: string;
  packMeta: string;
  consentTitle: string;
  licenseLine: string;
  openLicense: string;
  licenseHash: string;
  redistributable: string;
  notRedistributable: string;
  hostsLine: string;
  fingerprintLine: string;
  downgrade: string;
  acceptLicense: string;
  confirmInstall: string;
  removeTitle: string;
  removeBody: string;
  working: string;
  operationDone: string;
  operationCancelled: string;
  operationFailed: string;
  operationUncertain: string;
  updateCheck: string;
  quota: string;
  save: string;
  loading: string;
  packsUnavailable: string;
  retry: string;
}

export const resolverUiEn: ResolverUiMessages = {
  truncated: 'Only the first {{count}} entries are shown.',
  confirm: 'Confirm',
  revokeTitle: 'Revoke this key?',
  revokeBody: 'Manifests signed with this key will no longer be accepted.',
  removePublisherTitle: 'Remove this publisher?',
  removePublisherBody:
    'Its packs disappear from the list. Installed packs stay until you remove them.',
  openFirst: 'Open Settings, Resolver sources first',
  commandBrowsePacks: 'Browse vendor MIB packs',
  commandInstallPack: 'Install vendor pack',
  commandUpdatePack: 'Update vendor pack',
  commandRemovePack: 'Remove vendor pack',
  commandCancelPack: 'Cancel vendor pack operation',
  allow: 'Allow',
  deny: 'Deny',
  cancel: 'Cancel',
  contactHosts: 'Allow contacting {{hosts}}?',
  partialLookup:
    'Some sources could not be reached: {{sources}}. This answer is partial and was not saved.',
  retryLookup: 'Retry lookup',
  readHostKey: 'Read host key',
  readingHostKey: 'Reading host key…',
  hostKeyObserved:
    'The server presented this SHA-256 fingerprint. Compare it with the value from the server before you accept it.',
  useFingerprint: 'Use this fingerprint',
  hostKeyHelp:
    'A host key is never trusted on first use. Read the key (no credential is sent), compare it, then accept it. SSH file sources need a Node, Electron, daemon, or appliance engine host.',
  additionalHosts: 'Additional download hosts',
  additionalHostsHelp:
    'Files are downloaded only from the catalog host and the hosts listed here (comma separated, host or host:port).',
  allowPrivate: 'Allow those hosts to resolve to private addresses (server hosts)',
  unapprovedHosts: 'The catalog lists downloads on hosts that are not allowed:',
  allowHost: 'Allow {{host}}',
  browseHelp: 'Select a file to import it or copy its path.',
  importSelected: 'Import selected MIB',
  copyPath: 'Copy path',
  pathCopied: 'Path copied.',
  copyUnavailable: 'Copying is unavailable here. Path: {{path}}',
  retrieving: 'Retrieving file…',
  importStarted: 'File retrieved and sent to import.',
  selectedFile: 'Selected: {{name}}',
  packsTitle: 'Vendor MIB packs',
  packsIntro:
    'Signed packs from publishers you trust. Nothing is downloaded until you accept the license and size.',
  publishers: 'Trusted publishers',
  noPublishers: 'No trusted publisher is configured yet.',
  addPublisher: 'Add publisher',
  publisherId: 'Publisher ID',
  keyId: 'Key ID',
  manifestUrl: 'Manifest URL (HTTPS)',
  publicKey: 'Ed25519 public key (base64 or hex)',
  extraOrigins: 'Additional HTTPS origins for files (comma separated)',
  reviewKey: 'Review fingerprint',
  trustTitle: 'Trust this publisher?',
  trustBody: 'Confirm that this fingerprint matches the one the publisher announced.',
  trust: 'Trust publisher',
  copyFingerprint: 'Copy fingerprint',
  revoke: 'Revoke key',
  removePublisher: 'Remove publisher',
  revoked: 'Revoked',
  checkPublishers: 'Check publishers',
  noPacks: 'No packs yet. Check the publishers to list them.',
  install: 'Install',
  update: 'Update',
  removePack: 'Remove pack',
  installedVersion: 'Installed {{version}}',
  updateAvailable: 'Update available',
  expired: 'The manifest expired. Check the publishers again.',
  packMeta: '{{version}} · {{files}} files · {{download}} download · {{installed}} installed',
  consentTitle: 'Accept the license and download?',
  licenseLine: 'License: {{license}}',
  openLicense: 'Open license',
  licenseHash: 'License record hash: {{hash}}',
  redistributable: 'Redistribution allowed',
  notRedistributable: 'Redistribution not allowed',
  hostsLine: 'Downloads from: {{hosts}}',
  fingerprintLine: 'Publisher key: {{fingerprint}}',
  downgrade: 'This replaces a newer installed version with an older one.',
  acceptLicense: 'I accept this license for version {{version}}',
  confirmInstall: 'Download and install',
  removeTitle: 'Remove this pack?',
  removeBody: 'Modules added by the pack are unloaded unless other modules need them.',
  working: 'Working… {{completed}}/{{total}}',
  operationDone: 'Done.',
  operationCancelled: 'Cancelled.',
  operationFailed: 'Failed: {{reason}}',
  operationUncertain: 'The outcome is unknown. The list below was read again from the engine.',
  updateCheck: 'Check for pack updates daily',
  quota: 'Pack storage quota (MB)',
  save: 'Save',
  loading: 'Loading…',
  packsUnavailable: 'Vendor packs are unavailable: {{reason}}',
  retry: 'Retry',
};

export const resolverUiEs: ResolverUiMessages = {
  truncated: 'Solo se muestran las primeras {{count}} entradas.',
  confirm: 'Confirmar',
  revokeTitle: '¿Revocar esta clave?',
  revokeBody: 'Ya no se aceptarán manifiestos firmados con esta clave.',
  removePublisherTitle: '¿Quitar este publicador?',
  removePublisherBody:
    'Sus paquetes desaparecen de la lista. Los instalados permanecen hasta que los quite.',
  openFirst: 'Abre primero Ajustes, Fuentes del resolvedor',
  commandBrowsePacks: 'Explorar paquetes MIB de fabricantes',
  commandInstallPack: 'Instalar paquete de fabricante',
  commandUpdatePack: 'Actualizar paquete de fabricante',
  commandRemovePack: 'Quitar paquete de fabricante',
  commandCancelPack: 'Cancelar operación de paquete',
  allow: 'Permitir',
  deny: 'Denegar',
  cancel: 'Cancelar',
  contactHosts: '¿Permitir conectarse a {{hosts}}?',
  partialLookup:
    'No se pudo acceder a algunas fuentes: {{sources}}. La respuesta es parcial y no se guardó.',
  retryLookup: 'Reintentar búsqueda',
  readHostKey: 'Leer la clave del host',
  readingHostKey: 'Leyendo la clave del host…',
  hostKeyObserved:
    'El servidor presentó esta huella SHA-256. Compárela con el valor del servidor antes de aceptarla.',
  useFingerprint: 'Usar esta huella',
  hostKeyHelp:
    'Nunca se confía en una clave de host al primer uso. Lea la clave (no se envía ninguna credencial), compárela y acéptela. Las fuentes SSH requieren un motor en Node, Electron, daemon o appliance.',
  additionalHosts: 'Hosts de descarga adicionales',
  additionalHostsHelp:
    'Los archivos solo se descargan del host del catálogo y de los hosts indicados aquí (separados por comas, host o host:puerto).',
  allowPrivate: 'Permitir que esos hosts resuelvan a direcciones privadas (servidores)',
  unapprovedHosts: 'El catálogo incluye descargas en hosts no permitidos:',
  allowHost: 'Permitir {{host}}',
  browseHelp: 'Seleccione un archivo para importarlo o copiar su ruta.',
  importSelected: 'Importar la MIB seleccionada',
  copyPath: 'Copiar ruta',
  pathCopied: 'Ruta copiada.',
  copyUnavailable: 'Aquí no se puede copiar. Ruta: {{path}}',
  retrieving: 'Descargando el archivo…',
  importStarted: 'Archivo descargado y enviado a importación.',
  selectedFile: 'Seleccionado: {{name}}',
  packsTitle: 'Paquetes MIB de fabricantes',
  packsIntro:
    'Paquetes firmados de editores de confianza. No se descarga nada hasta que acepte la licencia y el tamaño.',
  publishers: 'Editores de confianza',
  noPublishers: 'Todavía no hay editores de confianza configurados.',
  addPublisher: 'Agregar editor',
  publisherId: 'ID del editor',
  keyId: 'ID de la clave',
  manifestUrl: 'URL del manifiesto (HTTPS)',
  publicKey: 'Clave pública Ed25519 (base64 o hex)',
  extraOrigins: 'Orígenes HTTPS adicionales para archivos (separados por comas)',
  reviewKey: 'Revisar la huella',
  trustTitle: '¿Confiar en este editor?',
  trustBody: 'Confirme que esta huella coincide con la anunciada por el editor.',
  trust: 'Confiar en el editor',
  copyFingerprint: 'Copiar huella',
  revoke: 'Revocar clave',
  removePublisher: 'Quitar editor',
  revoked: 'Revocada',
  checkPublishers: 'Consultar editores',
  noPacks: 'Todavía no hay paquetes. Consulte los editores para verlos.',
  install: 'Instalar',
  update: 'Actualizar',
  removePack: 'Quitar paquete',
  installedVersion: 'Instalado {{version}}',
  updateAvailable: 'Actualización disponible',
  expired: 'El manifiesto venció. Consulte los editores de nuevo.',
  packMeta: '{{version}} · {{files}} archivos · {{download}} de descarga · {{installed}} instalado',
  consentTitle: '¿Aceptar la licencia y descargar?',
  licenseLine: 'Licencia: {{license}}',
  openLicense: 'Abrir licencia',
  licenseHash: 'Hash del registro de licencia: {{hash}}',
  redistributable: 'Se permite redistribuir',
  notRedistributable: 'No se permite redistribuir',
  hostsLine: 'Descargas desde: {{hosts}}',
  fingerprintLine: 'Clave del editor: {{fingerprint}}',
  downgrade: 'Esto reemplaza una versión instalada más nueva por una anterior.',
  acceptLicense: 'Acepto esta licencia para la versión {{version}}',
  confirmInstall: 'Descargar e instalar',
  removeTitle: '¿Quitar este paquete?',
  removeBody:
    'Los módulos agregados por el paquete se descargan salvo que otros módulos los necesiten.',
  working: 'En curso… {{completed}}/{{total}}',
  operationDone: 'Listo.',
  operationCancelled: 'Cancelado.',
  operationFailed: 'Error: {{reason}}',
  operationUncertain: 'No se conoce el resultado. La lista se volvió a leer del motor.',
  updateCheck: 'Buscar actualizaciones de paquetes a diario',
  quota: 'Cuota de almacenamiento de paquetes (MB)',
  save: 'Guardar',
  loading: 'Cargando…',
  packsUnavailable: 'Los paquetes no están disponibles: {{reason}}',
  retry: 'Reintentar',
};

export const resolverUiPt: ResolverUiMessages = {
  truncated: 'Apenas as primeiras {{count}} entradas são exibidas.',
  confirm: 'Confirmar',
  revokeTitle: 'Revogar esta chave?',
  revokeBody: 'Manifestos assinados com esta chave não serão mais aceitos.',
  removePublisherTitle: 'Remover este publicador?',
  removePublisherBody:
    'Os pacotes dele saem da lista. Os instalados permanecem até você removê-los.',
  openFirst: 'Abra primeiro Configurações, Fontes do resolvedor',
  commandBrowsePacks: 'Explorar pacotes MIB de fabricantes',
  commandInstallPack: 'Instalar pacote de fabricante',
  commandUpdatePack: 'Atualizar pacote de fabricante',
  commandRemovePack: 'Remover pacote de fabricante',
  commandCancelPack: 'Cancelar operação de pacote',
  allow: 'Permitir',
  deny: 'Negar',
  cancel: 'Cancelar',
  contactHosts: 'Permitir a conexão com {{hosts}}?',
  partialLookup:
    'Não foi possível acessar algumas fontes: {{sources}}. A resposta é parcial e não foi salva.',
  retryLookup: 'Repetir busca',
  readHostKey: 'Ler a chave do host',
  readingHostKey: 'Lendo a chave do host…',
  hostKeyObserved:
    'O servidor apresentou esta impressão digital SHA-256. Compare-a com o valor do servidor antes de aceitar.',
  useFingerprint: 'Usar esta impressão digital',
  hostKeyHelp:
    'Uma chave de host nunca é aceita no primeiro uso. Leia a chave (nenhuma credencial é enviada), compare-a e aceite-a. Fontes SSH exigem um motor em Node, Electron, daemon ou appliance.',
  additionalHosts: 'Hosts de download adicionais',
  additionalHostsHelp:
    'Os arquivos são baixados apenas do host do catálogo e dos hosts listados aqui (separados por vírgula, host ou host:porta).',
  allowPrivate: 'Permitir que esses hosts resolvam para endereços privados (servidores)',
  unapprovedHosts: 'O catálogo lista downloads em hosts não permitidos:',
  allowHost: 'Permitir {{host}}',
  browseHelp: 'Selecione um arquivo para importá-lo ou copiar o caminho.',
  importSelected: 'Importar a MIB selecionada',
  copyPath: 'Copiar caminho',
  pathCopied: 'Caminho copiado.',
  copyUnavailable: 'Não é possível copiar aqui. Caminho: {{path}}',
  retrieving: 'Obtendo o arquivo…',
  importStarted: 'Arquivo obtido e enviado para importação.',
  selectedFile: 'Selecionado: {{name}}',
  packsTitle: 'Pacotes MIB de fabricantes',
  packsIntro:
    'Pacotes assinados de editores confiáveis. Nada é baixado até você aceitar a licença e o tamanho.',
  publishers: 'Editores confiáveis',
  noPublishers: 'Nenhum editor confiável configurado ainda.',
  addPublisher: 'Adicionar editor',
  publisherId: 'ID do editor',
  keyId: 'ID da chave',
  manifestUrl: 'URL do manifesto (HTTPS)',
  publicKey: 'Chave pública Ed25519 (base64 ou hex)',
  extraOrigins: 'Origens HTTPS adicionais para arquivos (separadas por vírgula)',
  reviewKey: 'Revisar a impressão digital',
  trustTitle: 'Confiar neste editor?',
  trustBody: 'Confirme que esta impressão digital corresponde à anunciada pelo editor.',
  trust: 'Confiar no editor',
  copyFingerprint: 'Copiar impressão digital',
  revoke: 'Revogar chave',
  removePublisher: 'Remover editor',
  revoked: 'Revogada',
  checkPublishers: 'Consultar editores',
  noPacks: 'Nenhum pacote ainda. Consulte os editores para listá-los.',
  install: 'Instalar',
  update: 'Atualizar',
  removePack: 'Remover pacote',
  installedVersion: 'Instalado {{version}}',
  updateAvailable: 'Atualização disponível',
  expired: 'O manifesto expirou. Consulte os editores novamente.',
  packMeta: '{{version}} · {{files}} arquivos · {{download}} de download · {{installed}} instalado',
  consentTitle: 'Aceitar a licença e baixar?',
  licenseLine: 'Licença: {{license}}',
  openLicense: 'Abrir licença',
  licenseHash: 'Hash do registro de licença: {{hash}}',
  redistributable: 'Redistribuição permitida',
  notRedistributable: 'Redistribuição não permitida',
  hostsLine: 'Downloads de: {{hosts}}',
  fingerprintLine: 'Chave do editor: {{fingerprint}}',
  downgrade: 'Isto substitui uma versão instalada mais nova por uma anterior.',
  acceptLicense: 'Aceito esta licença para a versão {{version}}',
  confirmInstall: 'Baixar e instalar',
  removeTitle: 'Remover este pacote?',
  removeBody:
    'Os módulos adicionados pelo pacote são descarregados, a menos que outros precisem deles.',
  working: 'Em andamento… {{completed}}/{{total}}',
  operationDone: 'Concluído.',
  operationCancelled: 'Cancelado.',
  operationFailed: 'Falhou: {{reason}}',
  operationUncertain: 'O resultado é desconhecido. A lista foi lida novamente do motor.',
  updateCheck: 'Verificar atualizações de pacotes diariamente',
  quota: 'Cota de armazenamento de pacotes (MB)',
  save: 'Salvar',
  loading: 'Carregando…',
  packsUnavailable: 'Os pacotes não estão disponíveis: {{reason}}',
  retry: 'Tentar novamente',
};

export const resolverUiFr: ResolverUiMessages = {
  truncated: 'Seules les {{count}} premières entrées sont affichées.',
  confirm: 'Confirmer',
  revokeTitle: 'Révoquer cette clé ?',
  revokeBody: 'Les manifestes signés avec cette clé ne seront plus acceptés.',
  removePublisherTitle: 'Supprimer cet éditeur ?',
  removePublisherBody:
    "Ses packs disparaissent de la liste. Les packs installés restent jusqu'à leur suppression.",
  openFirst: "Ouvrez d'abord Paramètres, Sources du résolveur",
  commandBrowsePacks: 'Parcourir les packs MIB de fabricants',
  commandInstallPack: 'Installer le pack de fabricant',
  commandUpdatePack: 'Mettre à jour le pack de fabricant',
  commandRemovePack: 'Supprimer le pack de fabricant',
  commandCancelPack: "Annuler l'opération sur le pack",
  allow: 'Autoriser',
  deny: 'Refuser',
  cancel: 'Annuler',
  contactHosts: 'Autoriser la connexion à {{hosts}} ?',
  partialLookup:
    'Certaines sources sont injoignables : {{sources}}. Cette réponse est partielle et n’a pas été enregistrée.',
  retryLookup: 'Relancer la recherche',
  readHostKey: 'Lire la clé de l’hôte',
  readingHostKey: 'Lecture de la clé de l’hôte…',
  hostKeyObserved:
    'Le serveur a présenté cette empreinte SHA-256. Comparez-la avec la valeur du serveur avant de l’accepter.',
  useFingerprint: 'Utiliser cette empreinte',
  hostKeyHelp:
    'Une clé d’hôte n’est jamais approuvée à la première utilisation. Lisez la clé (aucun identifiant n’est envoyé), comparez-la puis acceptez-la. Les sources SSH exigent un moteur Node, Electron, daemon ou appliance.',
  additionalHosts: 'Hôtes de téléchargement supplémentaires',
  additionalHostsHelp:
    'Les fichiers sont téléchargés uniquement depuis l’hôte du catalogue et les hôtes indiqués ici (séparés par des virgules, hôte ou hôte:port).',
  allowPrivate: 'Autoriser ces hôtes à pointer vers des adresses privées (serveurs)',
  unapprovedHosts: 'Le catalogue référence des téléchargements sur des hôtes non autorisés :',
  allowHost: 'Autoriser {{host}}',
  browseHelp: 'Sélectionnez un fichier pour l’importer ou copier son chemin.',
  importSelected: 'Importer la MIB sélectionnée',
  copyPath: 'Copier le chemin',
  pathCopied: 'Chemin copié.',
  copyUnavailable: 'Copie impossible ici. Chemin : {{path}}',
  retrieving: 'Récupération du fichier…',
  importStarted: 'Fichier récupéré et envoyé à l’importation.',
  selectedFile: 'Sélectionné : {{name}}',
  packsTitle: 'Packs MIB de constructeurs',
  packsIntro:
    'Packs signés par des éditeurs de confiance. Rien n’est téléchargé avant que vous acceptiez la licence et la taille.',
  publishers: 'Éditeurs de confiance',
  noPublishers: 'Aucun éditeur de confiance n’est encore configuré.',
  addPublisher: 'Ajouter un éditeur',
  publisherId: 'Identifiant de l’éditeur',
  keyId: 'Identifiant de la clé',
  manifestUrl: 'URL du manifeste (HTTPS)',
  publicKey: 'Clé publique Ed25519 (base64 ou hex)',
  extraOrigins: 'Origines HTTPS supplémentaires pour les fichiers (séparées par des virgules)',
  reviewKey: 'Vérifier l’empreinte',
  trustTitle: 'Faire confiance à cet éditeur ?',
  trustBody: 'Vérifiez que cette empreinte correspond à celle annoncée par l’éditeur.',
  trust: 'Faire confiance',
  copyFingerprint: 'Copier l’empreinte',
  revoke: 'Révoquer la clé',
  removePublisher: 'Supprimer l’éditeur',
  revoked: 'Révoquée',
  checkPublishers: 'Interroger les éditeurs',
  noPacks: 'Aucun pack pour l’instant. Interrogez les éditeurs pour les lister.',
  install: 'Installer',
  update: 'Mettre à jour',
  removePack: 'Supprimer le pack',
  installedVersion: 'Installé {{version}}',
  updateAvailable: 'Mise à jour disponible',
  expired: 'Le manifeste a expiré. Interrogez de nouveau les éditeurs.',
  packMeta:
    '{{version}} · {{files}} fichiers · {{download}} à télécharger · {{installed}} installés',
  consentTitle: 'Accepter la licence et télécharger ?',
  licenseLine: 'Licence : {{license}}',
  openLicense: 'Ouvrir la licence',
  licenseHash: 'Empreinte de la licence : {{hash}}',
  redistributable: 'Redistribution autorisée',
  notRedistributable: 'Redistribution non autorisée',
  hostsLine: 'Téléchargements depuis : {{hosts}}',
  fingerprintLine: 'Clé de l’éditeur : {{fingerprint}}',
  downgrade: 'Cela remplace une version installée plus récente par une plus ancienne.',
  acceptLicense: 'J’accepte cette licence pour la version {{version}}',
  confirmInstall: 'Télécharger et installer',
  removeTitle: 'Supprimer ce pack ?',
  removeBody:
    'Les modules ajoutés par le pack sont déchargés sauf si d’autres modules en ont besoin.',
  working: 'En cours… {{completed}}/{{total}}',
  operationDone: 'Terminé.',
  operationCancelled: 'Annulé.',
  operationFailed: 'Échec : {{reason}}',
  operationUncertain: 'Le résultat est inconnu. La liste a été relue depuis le moteur.',
  updateCheck: 'Vérifier chaque jour les mises à jour des packs',
  quota: 'Quota de stockage des packs (Mo)',
  save: 'Enregistrer',
  loading: 'Chargement…',
  packsUnavailable: 'Les packs sont indisponibles : {{reason}}',
  retry: 'Réessayer',
};

export const resolverUiAr: ResolverUiMessages = {
  truncated: 'تُعرض أول {{count}} من العناصر فقط.',
  confirm: 'تأكيد',
  revokeTitle: 'إبطال هذا المفتاح؟',
  revokeBody: 'لن تُقبل بعد الآن البيانات الموقعة بهذا المفتاح.',
  removePublisherTitle: 'إزالة هذا الناشر؟',
  removePublisherBody: 'ستختفي حزمه من القائمة. تبقى الحزم المثبتة إلى أن تزيلها.',
  openFirst: 'افتح أولاً الإعدادات، مصادر المحلل',
  commandBrowsePacks: 'استعراض حزم MIB الخاصة بالمصنعين',
  commandInstallPack: 'تثبيت حزمة المصنع',
  commandUpdatePack: 'تحديث حزمة المصنع',
  commandRemovePack: 'إزالة حزمة المصنع',
  commandCancelPack: 'إلغاء عملية الحزمة',
  allow: 'سماح',
  deny: 'رفض',
  cancel: 'إلغاء',
  contactHosts: 'هل تسمح بالاتصال بـ {{hosts}}؟',
  partialLookup: 'تعذّر الوصول إلى بعض المصادر: {{sources}}. هذه الإجابة جزئية ولم تُحفظ.',
  retryLookup: 'إعادة البحث',
  readHostKey: 'قراءة مفتاح المضيف',
  readingHostKey: 'جارٍ قراءة مفتاح المضيف…',
  hostKeyObserved: 'قدّم الخادم بصمة SHA-256 هذه. قارنها بالقيمة المأخوذة من الخادم قبل قبولها.',
  useFingerprint: 'استخدام هذه البصمة',
  hostKeyHelp:
    'لا يُوثق بمفتاح المضيف عند أول استخدام. اقرأ المفتاح (لا تُرسل أي بيانات اعتماد) وقارنه ثم اقبله. تتطلب مصادر SSH محركًا يعمل على Node أو Electron أو خدمة خلفية أو جهاز مخصص.',
  additionalHosts: 'مضيفو تنزيل إضافيون',
  additionalHostsHelp:
    'تُنزّل الملفات من مضيف الفهرس والمضيفين المدرجين هنا فقط (مفصولين بفواصل، مضيف أو مضيف:منفذ).',
  allowPrivate: 'السماح لهؤلاء المضيفين بالإشارة إلى عناوين خاصة (على الخوادم)',
  unapprovedHosts: 'يدرج الفهرس تنزيلات على مضيفين غير مسموح بهم:',
  allowHost: 'السماح لـ {{host}}',
  browseHelp: 'حدّد ملفًا لاستيراده أو نسخ مساره.',
  importSelected: 'استيراد ملف MIB المحدد',
  copyPath: 'نسخ المسار',
  pathCopied: 'تم نسخ المسار.',
  copyUnavailable: 'النسخ غير متاح هنا. المسار: {{path}}',
  retrieving: 'جارٍ جلب الملف…',
  importStarted: 'تم جلب الملف وإرساله للاستيراد.',
  selectedFile: 'المحدد: {{name}}',
  packsTitle: 'حزم MIB للمورّدين',
  packsIntro: 'حزم موقّعة من ناشرين تثق بهم. لا يُنزّل أي شيء قبل قبولك الترخيص والحجم.',
  publishers: 'الناشرون الموثوقون',
  noPublishers: 'لم يُضبط أي ناشر موثوق بعد.',
  addPublisher: 'إضافة ناشر',
  publisherId: 'معرّف الناشر',
  keyId: 'معرّف المفتاح',
  manifestUrl: 'رابط البيان (HTTPS)',
  publicKey: 'المفتاح العام Ed25519 (base64 أو hex)',
  extraOrigins: 'أصول HTTPS إضافية للملفات (مفصولة بفواصل)',
  reviewKey: 'مراجعة البصمة',
  trustTitle: 'هل تثق بهذا الناشر؟',
  trustBody: 'تأكد من أن هذه البصمة تطابق التي أعلنها الناشر.',
  trust: 'الوثوق بالناشر',
  copyFingerprint: 'نسخ البصمة',
  revoke: 'إبطال المفتاح',
  removePublisher: 'إزالة الناشر',
  revoked: 'مُبطل',
  checkPublishers: 'فحص الناشرين',
  noPacks: 'لا توجد حزم بعد. افحص الناشرين لعرضها.',
  install: 'تثبيت',
  update: 'تحديث',
  removePack: 'إزالة الحزمة',
  installedVersion: 'المثبّت {{version}}',
  updateAvailable: 'يتوفر تحديث',
  expired: 'انتهت صلاحية البيان. افحص الناشرين مجددًا.',
  packMeta: '{{version}} · {{files}} ملفات · {{download}} تنزيل · {{installed}} بعد التثبيت',
  consentTitle: 'هل تقبل الترخيص وتنزّل؟',
  licenseLine: 'الترخيص: {{license}}',
  openLicense: 'فتح الترخيص',
  licenseHash: 'تجزئة سجل الترخيص: {{hash}}',
  redistributable: 'إعادة التوزيع مسموحة',
  notRedistributable: 'إعادة التوزيع غير مسموحة',
  hostsLine: 'التنزيل من: {{hosts}}',
  fingerprintLine: 'مفتاح الناشر: {{fingerprint}}',
  downgrade: 'سيستبدل هذا إصدارًا أحدث مثبتًا بإصدار أقدم.',
  acceptLicense: 'أقبل هذا الترخيص للإصدار {{version}}',
  confirmInstall: 'تنزيل وتثبيت',
  removeTitle: 'هل تريد إزالة هذه الحزمة؟',
  removeBody: 'تُلغى تحميل الوحدات التي أضافتها الحزمة ما لم تحتج إليها وحدات أخرى.',
  working: 'قيد التنفيذ… {{completed}}/{{total}}',
  operationDone: 'تم.',
  operationCancelled: 'أُلغي.',
  operationFailed: 'فشل: {{reason}}',
  operationUncertain: 'النتيجة غير معروفة. أُعيدت قراءة القائمة من المحرك.',
  updateCheck: 'التحقق يوميًا من تحديثات الحزم',
  quota: 'حصة تخزين الحزم (ميغابايت)',
  save: 'حفظ',
  loading: 'جارٍ التحميل…',
  packsUnavailable: 'الحزم غير متاحة: {{reason}}',
  retry: 'إعادة المحاولة',
};
