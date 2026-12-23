/**
 * Shown by a host when the engine cannot start, before any interface exists. Kept free of
 * React so that the desktop main process can use it.
 */
export interface StartupMessages {
  databaseTitle: string;
  databaseHint: string;
  details: string;
  retry: string;
  showFile: string;
  quit: string;
}

const en: StartupMessages = {
  databaseTitle: 'MIB Beacon cannot open its database',
  databaseHint:
    'Your data was not changed or deleted. Check that the disk has free space and that the file is readable, then try again. If this started after installing an older version, install the newer version again. Copy the file before repairing it.',
  details: 'Details',
  retry: 'Try again',
  showFile: 'Show file',
  quit: 'Quit',
};

const es: StartupMessages = {
  databaseTitle: 'MIB Beacon no puede abrir su base de datos',
  databaseHint:
    'Tus datos no se modificaron ni se borraron. Comprueba que el disco tenga espacio libre y que el archivo se pueda leer, y vuelve a intentarlo. Si esto empezó después de instalar una versión anterior, instala de nuevo la versión más reciente. Copia el archivo antes de repararlo.',
  details: 'Detalles',
  retry: 'Reintentar',
  showFile: 'Mostrar archivo',
  quit: 'Salir',
};

const pt: StartupMessages = {
  databaseTitle: 'O MIB Beacon não consegue abrir o banco de dados',
  databaseHint:
    'Seus dados não foram alterados nem excluídos. Verifique se o disco tem espaço livre e se o arquivo pode ser lido e tente novamente. Se isso começou depois de instalar uma versão anterior, instale novamente a versão mais recente. Copie o arquivo antes de repará-lo.',
  details: 'Detalhes',
  retry: 'Tentar novamente',
  showFile: 'Mostrar arquivo',
  quit: 'Sair',
};

const fr: StartupMessages = {
  databaseTitle: 'MIB Beacon ne peut pas ouvrir sa base de données',
  databaseHint:
    'Vos données n’ont été ni modifiées ni supprimées. Vérifiez que le disque dispose d’espace libre et que le fichier est lisible, puis réessayez. Si le problème est apparu après l’installation d’une version antérieure, réinstallez la version la plus récente. Copiez le fichier avant de le réparer.',
  details: 'Détails',
  retry: 'Réessayer',
  showFile: 'Afficher le fichier',
  quit: 'Quitter',
};

const ar: StartupMessages = {
  databaseTitle: 'تعذّر على MIB Beacon فتح قاعدة بياناته',
  databaseHint:
    'لم تُعدَّل بياناتك ولم تُحذف. تأكد من وجود مساحة خالية على القرص ومن إمكانية قراءة الملف، ثم أعد المحاولة. إذا بدأت المشكلة بعد تثبيت إصدار أقدم، فثبّت الإصدار الأحدث مجددًا. انسخ الملف قبل إصلاحه.',
  details: 'التفاصيل',
  retry: 'إعادة المحاولة',
  showFile: 'إظهار الملف',
  quit: 'إنهاء',
};

export const startup = { en, es, pt, fr, ar };

/** The messages for a system locale such as `es-AR`; English when there is no translation. */
export function startupMessages(locale: string): StartupMessages {
  const base = locale.toLowerCase().split('-')[0] as keyof typeof startup;
  return startup[base] ?? en;
}
