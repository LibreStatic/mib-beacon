/** The Settings screen shell and the Appearance category. */
export interface SettingsUiMessages {
  saveFailed: string;
  infoUpdating: string;
  infoFailed: string;
  recoveryMessage: string;
  recoveryRetry: string;
  title: string;
  search: string;
  noResults: string;
  back: string;
  categories: string;
  close: string;
  groupGeneral: string;
  groupSnmp: string;
  groupData: string;
  groupApp: string;
  appearanceTitle: string;
  appearanceKeywords: string;
  languageTitle: string;
  languageKeywords: string;
  notificationsTitle: string;
  notificationsKeywords: string;
  layoutTitle: string;
  layoutKeywords: string;
  runtimeTitle: string;
  runtimeKeywords: string;
  liveMibsTitle: string;
  liveMibsKeywords: string;
  toolsTitle: string;
  toolsKeywords: string;
  sourcesTitle: string;
  sourcesKeywords: string;
  cacheTitle: string;
  cacheKeywords: string;
  privacyTitle: string;
  privacyKeywords: string;
  transferTitle: string;
  transferKeywords: string;
  activityTitle: string;
  activityKeywords: string;
  updatesTitle: string;
  updatesKeywords: string;
  aboutTitle: string;
  aboutKeywords: string;
  on: string;
  off: string;
  sourceCount: string;
  system: string;
  light: string;
  dark: string;
  appearanceIntro: string;
  colorMode: string;
  darkTheme: string;
  lightTheme: string;
  bundledNote: string;
  importTheme: string;
  importing: string;
  installedThemes: string;
  localFile: string;
  noLicense: string;
  remove: string;
  catalog: string;
  catalogHint: string;
  browsePalette: string;
  browseHint: string;
  density: string;
  auto: string;
  compact: string;
  comfortable: string;
  motion: string;
  reduce: string;
  full: string;
  motionSystemReduced: string;
  motionReduced: string;
  motionFull: string;
  motionSystemFull: string;
  patternColor: string;
  hexColor: string;
  hexInvalid: string;
  patternColorPreview: string;
  reset: string;
  patternNote: string;
  contrastNote: string;
  preview: string;
  previewText: string;
  previewAction: string;
}

export const settingsUiEn: SettingsUiMessages = {
  saveFailed: 'The preference applies now but could not be saved: {{reason}}',
  infoUpdating: 'Refreshing host information…',
  infoFailed: 'Host information could not be refreshed: {{reason}}',
  recoveryMessage: 'MIB Beacon could not draw this screen.',
  recoveryRetry: 'Try again',
  title: 'Settings',
  search: 'Search settings',
  noResults: 'No setting matches this search.',
  back: 'All settings',
  categories: 'Settings categories',
  close: 'Close',
  groupGeneral: 'General',
  groupSnmp: 'SNMP',
  groupData: 'Privacy and data',
  groupApp: 'App',
  appearanceTitle: 'Appearance',
  appearanceKeywords:
    'color mode, theme, dark, light, density, motion, animation, contrast, pattern marker color, theme catalog, import theme',
  languageTitle: 'Language',
  languageKeywords: 'locale, region, translation, right to left',
  notificationsTitle: 'Notifications',
  notificationsKeywords: 'alerts, permission, trap rules, watch alerts',
  layoutTitle: 'Layout',
  layoutKeywords: 'split panes, packet dock, packet console position, reset sizes',
  runtimeTitle: 'Runtime and capabilities',
  runtimeKeywords: 'platform, capabilities, background, shell, sockets',
  liveMibsTitle: 'Live MIBs',
  liveMibsKeywords:
    'polling, refresh, scan, write, set, adaptive, file transfer, walk limit, result limit',
  toolsTitle: 'Tools and exports',
  toolsKeywords:
    'export, prometheus, zabbix, switch map, cisco snapshot, editor, autosave, diff, graphs, graph time range',
  sourcesTitle: 'MIB sources',
  sourcesKeywords:
    'resolver, priority, web, ftp, sftp, webdav, packs, publishers, health, credentials',
  cacheTitle: 'Dependency cache',
  cacheKeywords: 'clear cache, offline, stored modules',
  privacyTitle: 'Privacy and automation',
  privacyKeywords:
    'consent, external access, resolver, automation, webhooks, SMTP, email, diagnostics',
  transferTitle: 'Import and export',
  transferKeywords: 'configuration, backup, json',
  activityTitle: 'Activity and packet capture',
  activityKeywords: 'history, retention, packets, diagnostics, log',
  updatesTitle: 'Updates',
  updatesKeywords: 'automatic checks, version, download',
  aboutTitle: 'About',
  aboutKeywords: 'license, version, source code, copyright',
  on: 'On',
  off: 'Off',
  sourceCount: '{{count}} sources',
  system: 'System',
  light: 'Light',
  dark: 'Dark',
  appearanceIntro:
    'System is the default. Auto density uses compact rows at desktop widths and 44-point touch controls on tablet and phone.',
  colorMode: 'Color mode',
  darkTheme: 'Dark theme',
  lightTheme: 'Light theme',
  bundledNote:
    'Code-OSS defaults are bundled from the MIT-licensed source. System mode uses the selected light and dark pair. Choosing a theme also switches to its mode.',
  importTheme: 'Import VS Code theme',
  importing: 'Importing…',
  installedThemes: 'Installed themes',
  localFile: 'Local file',
  noLicense: 'license not declared',
  remove: 'Remove',
  catalog: 'Open VSX theme catalog',
  catalogHint:
    'Manual searches use the Eclipse-hosted registry. MIB Beacon never contacts Microsoft’s Visual Studio Marketplace.',
  browsePalette: 'Browse color themes in Command Palette',
  browseHint: 'Hover, arrow, or tap once to preview; click, Enter, or tap again to apply.',
  density: 'Density',
  auto: 'Auto',
  compact: 'Compact',
  comfortable: 'Comfortable',
  motion: 'Motion',
  reduce: 'Reduce',
  full: 'Full',
  motionSystemReduced:
    'System follows the device setting. The device asks for reduced motion, so motion is reduced.',
  motionReduced: 'Effective motion: reduced.',
  motionFull: 'Effective motion: full.',
  motionSystemFull: 'System follows the device setting. The device allows motion.',
  patternColor: 'Pattern tracer marker color',
  hexColor: 'Hex color',
  hexInvalid: 'Enter a color as #RRGGBB. The previous color was kept.',
  patternColorPreview: 'Pattern tracer color {{color}}',
  reset: 'Reset',
  patternNote:
    'Used for saved Pattern Tracer markers and response-time overlays. Enter a six-digit hex value such as #ef4444.',
  contrastNote:
    'Status, diff, severity, focus and text colors are checked for WCAG AA contrast in every theme.',
  preview: 'Live theme preview',
  previewText: 'Sample text and controls',
  previewAction: 'Run',
};

export const settingsUiEs: SettingsUiMessages = {
  saveFailed: 'La preferencia se aplica ahora pero no se pudo guardar: {{reason}}',
  infoUpdating: 'Actualizando la información del host…',
  infoFailed: 'No se pudo actualizar la información del host: {{reason}}',
  recoveryMessage: 'MIB Beacon no pudo dibujar esta pantalla.',
  recoveryRetry: 'Reintentar',
  title: 'Ajustes',
  search: 'Buscar ajustes',
  noResults: 'Ningún ajuste coincide con la búsqueda.',
  back: 'Todos los ajustes',
  categories: 'Categorías de ajustes',
  close: 'Cerrar',
  groupGeneral: 'General',
  groupSnmp: 'SNMP',
  groupData: 'Privacidad y datos',
  groupApp: 'Aplicación',
  appearanceTitle: 'Apariencia',
  appearanceKeywords:
    'modo de color, tema, oscuro, claro, densidad, movimiento, animación, contraste, color del marcador de patrón, catálogo de temas, importar tema',
  languageTitle: 'Idioma',
  languageKeywords: 'idioma, región, traducción, derecha a izquierda',
  notificationsTitle: 'Notificaciones',
  notificationsKeywords: 'alertas, permiso, reglas de traps, alertas de vigilancia',
  layoutTitle: 'Distribución',
  layoutKeywords:
    'paneles divididos, panel de paquetes, posición de la consola de paquetes, restablecer tamaños',
  runtimeTitle: 'Ejecución y capacidades',
  runtimeKeywords: 'plataforma, capacidades, segundo plano, shell, sockets',
  liveMibsTitle: 'MIB en vivo',
  liveMibsKeywords:
    'sondeo, actualización, escaneo, escritura, set, adaptativo, transferencia de archivos, límite de recorrido, límite de resultados',
  toolsTitle: 'Herramientas y exportaciones',
  toolsKeywords:
    'exportación, prometheus, zabbix, mapa de switch, instantánea cisco, editor, autoguardado, diferencias, gráficos, rango de tiempo',
  sourcesTitle: 'Fuentes de MIB',
  sourcesKeywords:
    'resolutor, prioridad, web, ftp, sftp, webdav, paquetes, editores, estado, credenciales',
  cacheTitle: 'Caché de dependencias',
  cacheKeywords: 'vaciar caché, sin conexión, módulos guardados',
  privacyTitle: 'Privacidad y automatización',
  privacyKeywords:
    'consentimiento, acceso externo, resolutor, automatización, webhooks, SMTP, correo, diagnóstico',
  transferTitle: 'Importar y exportar',
  transferKeywords: 'configuración, copia de seguridad, json',
  activityTitle: 'Actividad y captura de paquetes',
  activityKeywords: 'historial, retención, paquetes, diagnóstico, registro',
  updatesTitle: 'Actualizaciones',
  updatesKeywords: 'comprobación automática, versión, descarga',
  aboutTitle: 'Acerca de',
  aboutKeywords: 'licencia, versión, código fuente, derechos de autor',
  on: 'Activado',
  off: 'Desactivado',
  sourceCount: '{{count}} fuentes',
  system: 'Sistema',
  light: 'Claro',
  dark: 'Oscuro',
  appearanceIntro:
    'El valor predeterminado es Sistema. La densidad automática usa filas compactas en escritorio y controles táctiles de 44 puntos en tableta y teléfono.',
  colorMode: 'Modo de color',
  darkTheme: 'Tema oscuro',
  lightTheme: 'Tema claro',
  bundledNote:
    'Los temas de Code-OSS incluidos provienen del código con licencia MIT. El modo Sistema usa el par claro y oscuro elegido. Al elegir un tema también se cambia a su modo.',
  importTheme: 'Importar tema de VS Code',
  importing: 'Importando…',
  installedThemes: 'Temas instalados',
  localFile: 'Archivo local',
  noLicense: 'licencia no declarada',
  remove: 'Quitar',
  catalog: 'Catálogo de temas Open VSX',
  catalogHint:
    'Las búsquedas manuales usan el registro alojado por Eclipse. MIB Beacon nunca contacta el Visual Studio Marketplace de Microsoft.',
  browsePalette: 'Explorar temas de color en la paleta de comandos',
  browseHint:
    'Pase el cursor, use las flechas o toque una vez para previsualizar; haga clic, pulse Intro o toque otra vez para aplicar.',
  density: 'Densidad',
  auto: 'Automática',
  compact: 'Compacta',
  comfortable: 'Cómoda',
  motion: 'Movimiento',
  reduce: 'Reducir',
  full: 'Completo',
  motionSystemReduced:
    'Sistema sigue el ajuste del dispositivo. El dispositivo pide reducir el movimiento, así que se reduce.',
  motionReduced: 'Movimiento efectivo: reducido.',
  motionFull: 'Movimiento efectivo: completo.',
  motionSystemFull:
    'Sistema sigue el ajuste del dispositivo. El dispositivo permite el movimiento.',
  patternColor: 'Color del marcador del trazador de patrones',
  hexColor: 'Color hexadecimal',
  hexInvalid: 'Ingresá un color como #RRGGBB. Se conservó el color anterior.',
  patternColorPreview: 'Color del trazador {{color}}',
  reset: 'Restablecer',
  patternNote:
    'Se usa en los marcadores guardados y en las superposiciones de tiempo de respuesta. Introduzca un valor hexadecimal de seis dígitos, como #ef4444.',
  contrastNote:
    'Los colores de estado, diferencias, severidad, foco y texto se comprueban con el contraste WCAG AA en todos los temas.',
  preview: 'Vista previa del tema',
  previewText: 'Texto y controles de ejemplo',
  previewAction: 'Ejecutar',
};

export const settingsUiPt: SettingsUiMessages = {
  saveFailed: 'A preferência vale agora, mas não pôde ser salva: {{reason}}',
  infoUpdating: 'Atualizando as informações do host…',
  infoFailed: 'Não foi possível atualizar as informações do host: {{reason}}',
  recoveryMessage: 'O MIB Beacon não conseguiu desenhar esta tela.',
  recoveryRetry: 'Tentar novamente',
  title: 'Configurações',
  search: 'Pesquisar configurações',
  noResults: 'Nenhuma configuração corresponde à pesquisa.',
  back: 'Todas as configurações',
  categories: 'Categorias de configurações',
  close: 'Fechar',
  groupGeneral: 'Geral',
  groupSnmp: 'SNMP',
  groupData: 'Privacidade e dados',
  groupApp: 'Aplicativo',
  appearanceTitle: 'Aparência',
  appearanceKeywords:
    'modo de cor, tema, escuro, claro, densidade, movimento, animação, contraste, cor do marcador de padrão, catálogo de temas, importar tema',
  languageTitle: 'Idioma',
  languageKeywords: 'idioma, região, tradução, direita para a esquerda',
  notificationsTitle: 'Notificações',
  notificationsKeywords: 'alertas, permissão, regras de traps, alertas de monitoramento',
  layoutTitle: 'Layout',
  layoutKeywords:
    'painéis divididos, painel de pacotes, posição do console de pacotes, redefinir tamanhos',
  runtimeTitle: 'Execução e recursos',
  runtimeKeywords: 'plataforma, recursos, segundo plano, shell, sockets',
  liveMibsTitle: 'MIBs ao vivo',
  liveMibsKeywords:
    'consulta, atualização, varredura, escrita, set, adaptativo, transferência de arquivos, limite de walk, limite de resultados',
  toolsTitle: 'Ferramentas e exportações',
  toolsKeywords:
    'exportação, prometheus, zabbix, mapa de switch, snapshot cisco, editor, salvamento automático, diferenças, gráficos, intervalo de tempo',
  sourcesTitle: 'Fontes de MIB',
  sourcesKeywords:
    'resolvedor, prioridade, web, ftp, sftp, webdav, pacotes, publicadores, integridade, credenciais',
  cacheTitle: 'Cache de dependências',
  cacheKeywords: 'limpar cache, offline, módulos armazenados',
  privacyTitle: 'Privacidade e automação',
  privacyKeywords:
    'consentimento, acesso externo, resolvedor, automação, webhooks, SMTP, e-mail, diagnóstico',
  transferTitle: 'Importar e exportar',
  transferKeywords: 'configuração, backup, json',
  activityTitle: 'Atividade e captura de pacotes',
  activityKeywords: 'histórico, retenção, pacotes, diagnóstico, registro',
  updatesTitle: 'Atualizações',
  updatesKeywords: 'verificação automática, versão, download',
  aboutTitle: 'Sobre',
  aboutKeywords: 'licença, versão, código-fonte, direitos autorais',
  on: 'Ativado',
  off: 'Desativado',
  sourceCount: '{{count}} fontes',
  system: 'Sistema',
  light: 'Claro',
  dark: 'Escuro',
  appearanceIntro:
    'O padrão é Sistema. A densidade automática usa linhas compactas no computador e controles de toque de 44 pontos em tablet e telefone.',
  colorMode: 'Modo de cor',
  darkTheme: 'Tema escuro',
  lightTheme: 'Tema claro',
  bundledNote:
    'Os temas do Code-OSS incluídos vêm do código sob licença MIT. O modo Sistema usa o par claro e escuro escolhido. Escolher um tema também muda para o modo dele.',
  importTheme: 'Importar tema do VS Code',
  importing: 'Importando…',
  installedThemes: 'Temas instalados',
  localFile: 'Arquivo local',
  noLicense: 'licença não declarada',
  remove: 'Remover',
  catalog: 'Catálogo de temas Open VSX',
  catalogHint:
    'As buscas manuais usam o registro hospedado pela Eclipse. O MIB Beacon nunca contata o Visual Studio Marketplace da Microsoft.',
  browsePalette: 'Explorar temas de cores na paleta de comandos',
  browseHint:
    'Passe o cursor, use as setas ou toque uma vez para pré-visualizar; clique, pressione Enter ou toque novamente para aplicar.',
  density: 'Densidade',
  auto: 'Automática',
  compact: 'Compacta',
  comfortable: 'Confortável',
  motion: 'Movimento',
  reduce: 'Reduzir',
  full: 'Completo',
  motionSystemReduced:
    'Sistema segue o ajuste do dispositivo. O dispositivo pede menos movimento, então ele é reduzido.',
  motionReduced: 'Movimento efetivo: reduzido.',
  motionFull: 'Movimento efetivo: completo.',
  motionSystemFull: 'Sistema segue o ajuste do dispositivo. O dispositivo permite movimento.',
  patternColor: 'Cor do marcador do rastreador de padrões',
  hexColor: 'Cor hexadecimal',
  hexInvalid: 'Informe uma cor como #RRGGBB. A cor anterior foi mantida.',
  patternColorPreview: 'Cor do rastreador {{color}}',
  reset: 'Redefinir',
  patternNote:
    'Usado nos marcadores salvos e nas sobreposições de tempo de resposta. Informe um valor hexadecimal de seis dígitos, como #ef4444.',
  contrastNote:
    'As cores de status, diferença, severidade, foco e texto são verificadas quanto ao contraste WCAG AA em todos os temas.',
  preview: 'Prévia do tema',
  previewText: 'Texto e controles de exemplo',
  previewAction: 'Executar',
};

export const settingsUiFr: SettingsUiMessages = {
  saveFailed: 'La préférence s’applique maintenant mais n’a pas pu être enregistrée : {{reason}}',
  infoUpdating: 'Actualisation des informations de l’hôte…',
  infoFailed: 'Impossible d’actualiser les informations de l’hôte : {{reason}}',
  recoveryMessage: 'MIB Beacon n’a pas pu afficher cet écran.',
  recoveryRetry: 'Réessayer',
  title: 'Paramètres',
  search: 'Rechercher un paramètre',
  noResults: 'Aucun paramètre ne correspond à la recherche.',
  back: 'Tous les paramètres',
  categories: 'Catégories de paramètres',
  close: 'Fermer',
  groupGeneral: 'Général',
  groupSnmp: 'SNMP',
  groupData: 'Confidentialité et données',
  groupApp: 'Application',
  appearanceTitle: 'Apparence',
  appearanceKeywords:
    'mode de couleur, thème, sombre, clair, densité, mouvement, animation, contraste, couleur du marqueur, catalogue de thèmes, importer un thème',
  languageTitle: 'Langue',
  languageKeywords: 'langue, région, traduction, droite à gauche',
  notificationsTitle: 'Notifications',
  notificationsKeywords: 'alertes, autorisation, règles de traps, alertes de surveillance',
  layoutTitle: 'Disposition',
  layoutKeywords:
    'panneaux divisés, volet des paquets, position de la console de paquets, réinitialiser les tailles',
  runtimeTitle: 'Exécution et capacités',
  runtimeKeywords: 'plateforme, capacités, arrière-plan, shell, sockets',
  liveMibsTitle: 'MIB en direct',
  liveMibsKeywords:
    'interrogation, actualisation, balayage, écriture, set, adaptatif, transfert de fichiers, limite de parcours, limite de résultats',
  toolsTitle: 'Outils et exportations',
  toolsKeywords:
    'exportation, prometheus, zabbix, carte de commutateur, instantané cisco, éditeur, enregistrement automatique, différences, graphiques, plage de temps',
  sourcesTitle: 'Sources de MIB',
  sourcesKeywords:
    'résolveur, priorité, web, ftp, sftp, webdav, paquets, éditeurs, état, identifiants',
  cacheTitle: 'Cache des dépendances',
  cacheKeywords: 'vider le cache, hors ligne, modules enregistrés',
  privacyTitle: 'Confidentialité et automatisation',
  privacyKeywords:
    'consentement, accès externe, résolveur, automatisation, webhooks, SMTP, e-mail, diagnostic',
  transferTitle: 'Importation et exportation',
  transferKeywords: 'configuration, sauvegarde, json',
  activityTitle: 'Activité et capture de paquets',
  activityKeywords: 'historique, conservation, paquets, diagnostic, journal',
  updatesTitle: 'Mises à jour',
  updatesKeywords: 'vérification automatique, version, téléchargement',
  aboutTitle: 'À propos',
  aboutKeywords: 'licence, version, code source, droits d’auteur',
  on: 'Activé',
  off: 'Désactivé',
  sourceCount: '{{count}} sources',
  system: 'Système',
  light: 'Clair',
  dark: 'Sombre',
  appearanceIntro:
    'Système est la valeur par défaut. La densité automatique utilise des lignes compactes sur ordinateur et des commandes tactiles de 44 points sur tablette et téléphone.',
  colorMode: 'Mode de couleur',
  darkTheme: 'Thème sombre',
  lightTheme: 'Thème clair',
  bundledNote:
    'Les thèmes Code-OSS inclus proviennent du code sous licence MIT. Le mode Système utilise la paire claire et sombre choisie. Choisir un thème bascule aussi vers son mode.',
  importTheme: 'Importer un thème VS Code',
  importing: 'Importation…',
  installedThemes: 'Thèmes installés',
  localFile: 'Fichier local',
  noLicense: 'licence non déclarée',
  remove: 'Retirer',
  catalog: 'Catalogue de thèmes Open VSX',
  catalogHint:
    'Les recherches manuelles utilisent le registre hébergé par Eclipse. MIB Beacon ne contacte jamais le Visual Studio Marketplace de Microsoft.',
  browsePalette: 'Parcourir les thèmes dans la palette de commandes',
  browseHint:
    'Survolez, utilisez les flèches ou touchez une fois pour prévisualiser ; cliquez, appuyez sur Entrée ou touchez à nouveau pour appliquer.',
  density: 'Densité',
  auto: 'Auto',
  compact: 'Compacte',
  comfortable: 'Confortable',
  motion: 'Animations',
  reduce: 'Réduire',
  full: 'Complet',
  motionSystemReduced:
    'Système suit le réglage de l’appareil. L’appareil demande moins d’animations, elles sont donc réduites.',
  motionReduced: 'Animations effectives : réduites.',
  motionFull: 'Animations effectives : complètes.',
  motionSystemFull: 'Système suit le réglage de l’appareil. L’appareil autorise les animations.',
  patternColor: 'Couleur du marqueur du traceur de motifs',
  hexColor: 'Couleur hexadécimale',
  hexInvalid: 'Saisissez une couleur au format #RRGGBB. La couleur précédente est conservée.',
  patternColorPreview: 'Couleur du traceur {{color}}',
  reset: 'Réinitialiser',
  patternNote:
    'Utilisée pour les marqueurs enregistrés et les superpositions de temps de réponse. Saisissez une valeur hexadécimale à six chiffres, comme #ef4444.',
  contrastNote:
    'Les couleurs d’état, de différence, de gravité, de focus et de texte respectent le contraste WCAG AA dans tous les thèmes.',
  preview: 'Aperçu du thème',
  previewText: 'Texte et commandes d’exemple',
  previewAction: 'Exécuter',
};

export const settingsUiAr: SettingsUiMessages = {
  saveFailed: 'يسري التفضيل الآن لكن تعذّر حفظه: {{reason}}',
  infoUpdating: 'جارٍ تحديث معلومات المضيف…',
  infoFailed: 'تعذّر تحديث معلومات المضيف: {{reason}}',
  recoveryMessage: 'تعذّر على MIB Beacon عرض هذه الشاشة.',
  recoveryRetry: 'إعادة المحاولة',
  title: 'الإعدادات',
  search: 'البحث في الإعدادات',
  noResults: 'لا يوجد إعداد يطابق هذا البحث.',
  back: 'كل الإعدادات',
  categories: 'فئات الإعدادات',
  close: 'إغلاق',
  groupGeneral: 'عام',
  groupSnmp: 'SNMP',
  groupData: 'الخصوصية والبيانات',
  groupApp: 'التطبيق',
  appearanceTitle: 'المظهر',
  appearanceKeywords:
    'وضع الألوان، السمة، داكن، فاتح، الكثافة، الحركة، الرسوم المتحركة، التباين، لون العلامة، كتالوج السمات، استيراد سمة',
  languageTitle: 'اللغة',
  languageKeywords: 'اللغة، المنطقة، الترجمة، من اليمين إلى اليسار',
  notificationsTitle: 'الإشعارات',
  notificationsKeywords: 'التنبيهات، الإذن، قواعد الفخاخ، تنبيهات المراقبة',
  layoutTitle: 'التخطيط',
  layoutKeywords: 'الألواح المقسمة، لوحة الحزم، موضع وحدة الحزم، إعادة ضبط الأحجام',
  runtimeTitle: 'بيئة التشغيل والإمكانات',
  runtimeKeywords: 'المنصة، الإمكانات، الخلفية، الصدفة، المقابس',
  liveMibsTitle: 'MIB المباشرة',
  liveMibsKeywords:
    'الاستطلاع، التحديث، المسح، الكتابة، الضبط، التكيفي، نقل الملفات، حد المسح، حد النتائج',
  toolsTitle: 'الأدوات والتصدير',
  toolsKeywords:
    'التصدير، prometheus، zabbix، خريطة المبدل، لقطة cisco، المحرر، الحفظ التلقائي، الفروق, الرسوم البيانية، النطاق الزمني',
  sourcesTitle: 'مصادر MIB',
  sourcesKeywords:
    'المحلل، الأولوية، الويب، ftp، sftp، webdav، الحزم، الناشرون، السلامة، بيانات الاعتماد',
  cacheTitle: 'ذاكرة التبعيات المؤقتة',
  cacheKeywords: 'مسح الذاكرة المؤقتة، دون اتصال، الوحدات المحفوظة',
  privacyTitle: 'الخصوصية والأتمتة',
  privacyKeywords: 'الموافقة، الوصول الخارجي، المحلل، الأتمتة، خطافات الويب، SMTP، البريد، التشخيص',
  transferTitle: 'الاستيراد والتصدير',
  transferKeywords: 'الإعدادات، النسخ الاحتياطي، json',
  activityTitle: 'النشاط والتقاط الحزم',
  activityKeywords: 'السجل، مدة الاحتفاظ، الحزم، التشخيص',
  updatesTitle: 'التحديثات',
  updatesKeywords: 'الفحص التلقائي، الإصدار، التنزيل',
  aboutTitle: 'حول',
  aboutKeywords: 'الترخيص، الإصدار، الشيفرة المصدرية، حقوق النشر',
  on: 'مفعّل',
  off: 'متوقف',
  sourceCount: '{{count}} مصادر',
  system: 'النظام',
  light: 'فاتح',
  dark: 'داكن',
  appearanceIntro:
    'الوضع الافتراضي هو النظام. تستخدم الكثافة التلقائية صفوفًا مدمجة على سطح المكتب وعناصر لمس بمقاس 44 نقطة على الجهاز اللوحي والهاتف.',
  colorMode: 'وضع الألوان',
  darkTheme: 'السمة الداكنة',
  lightTheme: 'السمة الفاتحة',
  bundledNote:
    'سمات Code-OSS المضمّنة مأخوذة من مصدر مرخّص برخصة MIT. يستخدم وضع النظام الزوج الفاتح والداكن المحدد. اختيار سمة يبدّل أيضًا إلى وضعها.',
  importTheme: 'استيراد سمة VS Code',
  importing: 'جارٍ الاستيراد…',
  installedThemes: 'السمات المثبتة',
  localFile: 'ملف محلي',
  noLicense: 'الترخيص غير مصرّح به',
  remove: 'إزالة',
  catalog: 'كتالوج سمات Open VSX',
  catalogHint:
    'تستخدم عمليات البحث اليدوية السجل المستضاف لدى Eclipse. لا يتصل MIB Beacon أبدًا بمتجر Visual Studio التابع لشركة Microsoft.',
  browsePalette: 'استعراض سمات الألوان في لوحة الأوامر',
  browseHint:
    'مرّر المؤشر أو استخدم الأسهم أو المس مرة للمعاينة، ثم انقر أو اضغط Enter أو المس مجددًا للتطبيق.',
  density: 'الكثافة',
  auto: 'تلقائي',
  compact: 'مدمجة',
  comfortable: 'مريحة',
  motion: 'الحركة',
  reduce: 'تقليل',
  full: 'كامل',
  motionSystemReduced:
    'يتبع وضع النظام إعداد الجهاز. يطلب الجهاز تقليل الحركة، لذا تُقلَّل الحركة.',
  motionReduced: 'الحركة الفعلية: مقللة.',
  motionFull: 'الحركة الفعلية: كاملة.',
  motionSystemFull: 'يتبع وضع النظام إعداد الجهاز. يسمح الجهاز بالحركة.',
  patternColor: 'لون علامة متتبع الأنماط',
  hexColor: 'لون سداسي عشري',
  hexInvalid: 'أدخل اللون بالصيغة ‎#RRGGBB. تم الاحتفاظ باللون السابق.',
  patternColorPreview: 'لون المتتبع {{color}}',
  reset: 'إعادة الضبط',
  patternNote:
    'يُستخدم لعلامات التتبع المحفوظة وطبقات زمن الاستجابة. أدخل قيمة سداسية عشرية من ستة أرقام مثل ‎#ef4444.',
  contrastNote:
    'تُفحص ألوان الحالة والفروق والخطورة والتركيز والنص وفق تباين WCAG AA في كل السمات.',
  preview: 'معاينة السمة',
  previewText: 'نص وعناصر تحكم للمعاينة',
  previewAction: 'تشغيل',
};
