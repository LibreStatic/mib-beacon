// Module catalog, parser and diagnostics copy.

export interface MibsMessages {
  parserMode: string;
  mode: {
    idle: string;
    worker: string;
    direct: string;
    resumable: string;
    fallback: string;
  };
  details: string;
  close: string;
  revision: string;
  organization: string;
  status: {
    ok: string;
    recovered: string;
    warnings: string;
  };
  diagnostics: string;
  noDiagnostics: string;
  severity: {
    error: string;
    warning: string;
    recovered: string;
    info: string;
  };
  line: string;
  copy: string;
  copied: string;
  copyFailed: string;
  dependentsTitle: string;
  unloadAll: string;
  keepLoaded: string;
}

export const mibs: Record<'en' | 'es' | 'pt' | 'fr' | 'ar', MibsMessages> = {
  en: {
    parserMode: 'MIB parser',
    mode: {
      idle: 'not used yet',
      worker: 'background worker',
      direct: 'direct',
      resumable: 'cooperative, in steps',
      fallback: 'fallback, worker unavailable',
    },
    details: 'Details',
    close: 'Close',
    revision: 'Revision',
    organization: 'Organization',
    status: {
      ok: 'Parsed cleanly',
      recovered: 'Recovered',
      warnings: 'Warnings',
    },
    diagnostics: 'Parse diagnostics',
    noDiagnostics: 'No diagnostics for this module.',
    severity: {
      error: 'Errors',
      warning: 'Warnings',
      recovered: 'Recovered',
      info: 'Information',
    },
    line: 'line',
    copy: 'Copy diagnostics',
    copied: 'Diagnostics copied',
    copyFailed: 'The diagnostics could not be copied.',
    dependentsTitle: 'Other modules depend on this one:',
    unloadAll: 'Unload together',
    keepLoaded: 'Keep loaded',
  },
  es: {
    parserMode: 'Analizador de MIB',
    mode: {
      idle: 'sin usar todavía',
      worker: 'proceso en segundo plano',
      direct: 'directo',
      resumable: 'cooperativo, por pasos',
      fallback: 'alternativo, proceso no disponible',
    },
    details: 'Detalles',
    close: 'Cerrar',
    revision: 'Revisión',
    organization: 'Organización',
    status: {
      ok: 'Sin incidencias',
      recovered: 'Recuperado',
      warnings: 'Advertencias',
    },
    diagnostics: 'Diagnósticos de análisis',
    noDiagnostics: 'No hay diagnósticos para este módulo.',
    severity: {
      error: 'Errores',
      warning: 'Advertencias',
      recovered: 'Recuperaciones',
      info: 'Información',
    },
    line: 'línea',
    copy: 'Copiar diagnósticos',
    copied: 'Diagnósticos copiados',
    copyFailed: 'No se pudieron copiar los diagnósticos.',
    dependentsTitle: 'Otros módulos dependen de este:',
    unloadAll: 'Descargar todos',
    keepLoaded: 'Mantener cargados',
  },
  pt: {
    parserMode: 'Analisador de MIB',
    mode: {
      idle: 'ainda não usado',
      worker: 'processo em segundo plano',
      direct: 'direto',
      resumable: 'cooperativo, em etapas',
      fallback: 'alternativo, processo indisponível',
    },
    details: 'Detalhes',
    close: 'Fechar',
    revision: 'Revisão',
    organization: 'Organização',
    status: {
      ok: 'Sem problemas',
      recovered: 'Recuperado',
      warnings: 'Avisos',
    },
    diagnostics: 'Diagnósticos de análise',
    noDiagnostics: 'Não há diagnósticos para este módulo.',
    severity: {
      error: 'Erros',
      warning: 'Avisos',
      recovered: 'Recuperações',
      info: 'Informação',
    },
    line: 'linha',
    copy: 'Copiar diagnósticos',
    copied: 'Diagnósticos copiados',
    copyFailed: 'Não foi possível copiar os diagnósticos.',
    dependentsTitle: 'Outros módulos dependem deste:',
    unloadAll: 'Descarregar juntos',
    keepLoaded: 'Manter carregados',
  },
  fr: {
    parserMode: 'Analyseur de MIB',
    mode: {
      idle: 'pas encore utilisé',
      worker: 'processus en arrière-plan',
      direct: 'direct',
      resumable: 'coopératif, par étapes',
      fallback: 'repli, processus indisponible',
    },
    details: 'Détails',
    close: 'Fermer',
    revision: 'Révision',
    organization: 'Organisation',
    status: {
      ok: 'Analysé sans problème',
      recovered: 'Récupéré',
      warnings: 'Avertissements',
    },
    diagnostics: 'Diagnostics d’analyse',
    noDiagnostics: 'Aucun diagnostic pour ce module.',
    severity: {
      error: 'Erreurs',
      warning: 'Avertissements',
      recovered: 'Récupérations',
      info: 'Informations',
    },
    line: 'ligne',
    copy: 'Copier les diagnostics',
    copied: 'Diagnostics copiés',
    copyFailed: 'Impossible de copier les diagnostics.',
    dependentsTitle: 'D’autres modules dépendent de celui-ci :',
    unloadAll: 'Décharger ensemble',
    keepLoaded: 'Conserver chargés',
  },
  ar: {
    parserMode: 'محلل MIB',
    mode: {
      idle: 'لم يُستخدم بعد',
      worker: 'عامل في الخلفية',
      direct: 'مباشر',
      resumable: 'تعاوني على مراحل',
      fallback: 'بديل، العامل غير متاح',
    },
    details: 'التفاصيل',
    close: 'إغلاق',
    revision: 'المراجعة',
    organization: 'المؤسسة',
    status: {
      ok: 'تم التحليل دون ملاحظات',
      recovered: 'تم الاسترداد',
      warnings: 'تحذيرات',
    },
    diagnostics: 'تشخيصات التحليل',
    noDiagnostics: 'لا توجد تشخيصات لهذه الوحدة.',
    severity: {
      error: 'أخطاء',
      warning: 'تحذيرات',
      recovered: 'استردادات',
      info: 'معلومات',
    },
    line: 'السطر',
    copy: 'نسخ التشخيصات',
    copied: 'تم نسخ التشخيصات',
    copyFailed: 'تعذر نسخ التشخيصات.',
    dependentsTitle: 'تعتمد وحدات أخرى على هذه الوحدة:',
    unloadAll: 'إلغاء تحميلها معًا',
    keepLoaded: 'إبقاؤها محمّلة',
  },
};
