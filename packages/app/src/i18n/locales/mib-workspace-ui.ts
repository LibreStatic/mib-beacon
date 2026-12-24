/** MIB source workspace: editor, activation and semantic diff. */
export interface MibWorkspaceUiMessages {
  draftSource: string;
  tabHint: string;
  tabHintIndent: string;
  goToLine: string;
  compared: string;
  activeChanged: string;
  replaces: string;
  diffSummary: string;
  noChanges: string;
  diffTruncated: string;
  kindAdded: string;
  kindRemoved: string;
  kindChanged: string;
  descriptionChanged: string;
  reconcileActivation: string;
  reconcilingActivation: string;
  activationStillPending: string;
  activationUncertain: string;
  activationRejected: string;
  searchFind: string;
  searchReplaceField: string;
  searchNext: string;
  searchPrevious: string;
  searchAll: string;
  searchMatchCase: string;
  searchRegexp: string;
  searchByWord: string;
  searchReplace: string;
  searchReplaceAll: string;
  searchClose: string;
  settingWrap: string;
  settingTab: string;
}

export const mibWorkspaceUiEn: MibWorkspaceUiMessages = {
  draftSource: 'MIB draft source',
  tabHint: 'Tab moves to the next control.',
  tabHintIndent: 'Tab indents. Press Escape, then Tab, to leave the editor.',
  goToLine: 'Go to line {{line}}',
  compared: 'Compared with the active catalog.',
  activeChanged:
    'The active module changed since this draft was started. Review the differences: activating overwrites the newer source.',
  replaces: 'Activating replaces: {{modules}}',
  diffSummary: '{{changed}} changed, {{unchanged}} unchanged (hidden)',
  noChanges: 'No structural changes compared with the active catalog.',
  diffTruncated: 'Showing {{shown}} of {{total}} changes.',
  kindAdded: 'Added',
  kindRemoved: 'Removed',
  kindChanged: 'Changed',
  descriptionChanged: 'description changed',
  reconcileActivation: 'Reconcile activation',
  reconcilingActivation: 'Checking the activation…',
  activationStillPending:
    'The server has not confirmed this activation. Validate again before retrying.',
  activationUncertain: 'The activation outcome is unknown: {{reason}}. Reconcile before retrying.',
  activationRejected: 'Activation failed and the catalog was not changed: {{reason}}',
  searchFind: 'Find',
  searchReplaceField: 'Replace',
  searchNext: 'next',
  searchPrevious: 'previous',
  searchAll: 'all',
  searchMatchCase: 'match case',
  searchRegexp: 'regexp',
  searchByWord: 'by word',
  searchReplace: 'replace',
  searchReplaceAll: 'replace all',
  searchClose: 'close',
  settingWrap: 'Wrap long lines in the MIB editor',
  settingTab: 'Tab key indents in the MIB editor',
};

export const mibWorkspaceUiEs: MibWorkspaceUiMessages = {
  draftSource: 'Fuente del borrador MIB',
  tabHint: 'Tab pasa al control siguiente.',
  tabHintIndent: 'Tab aplica sangría. Pulse Escape y después Tab para salir del editor.',
  goToLine: 'Ir a la línea {{line}}',
  compared: 'Comparado con el catálogo activo.',
  activeChanged:
    'El módulo activo cambió desde que se inició este borrador. Revise las diferencias: al activar se sobrescribe la fuente más reciente.',
  replaces: 'La activación reemplaza: {{modules}}',
  diffSummary: '{{changed}} con cambios, {{unchanged}} sin cambios (ocultos)',
  noChanges: 'Sin cambios estructurales respecto del catálogo activo.',
  diffTruncated: 'Se muestran {{shown}} de {{total}} cambios.',
  kindAdded: 'Agregado',
  kindRemoved: 'Eliminado',
  kindChanged: 'Modificado',
  descriptionChanged: 'descripción modificada',
  reconcileActivation: 'Conciliar activación',
  reconcilingActivation: 'Comprobando la activación…',
  activationStillPending:
    'El servidor no confirmó esta activación. Vuelva a validar antes de reintentar.',
  activationUncertain:
    'Se desconoce el resultado de la activación: {{reason}}. Concilie antes de reintentar.',
  activationRejected: 'La activación falló y el catálogo no cambió: {{reason}}',
  searchFind: 'Buscar',
  searchReplaceField: 'Reemplazar',
  searchNext: 'siguiente',
  searchPrevious: 'anterior',
  searchAll: 'todos',
  searchMatchCase: 'distinguir mayúsculas',
  searchRegexp: 'expresión regular',
  searchByWord: 'palabra completa',
  searchReplace: 'reemplazar',
  searchReplaceAll: 'reemplazar todos',
  searchClose: 'cerrar',
  settingWrap: 'Ajustar líneas largas en el editor MIB',
  settingTab: 'La tecla Tab aplica sangría en el editor MIB',
};

export const mibWorkspaceUiPt: MibWorkspaceUiMessages = {
  draftSource: 'Fonte do rascunho MIB',
  tabHint: 'Tab passa para o próximo controle.',
  tabHintIndent: 'Tab recua o texto. Pressione Escape e depois Tab para sair do editor.',
  goToLine: 'Ir para a linha {{line}}',
  compared: 'Comparado com o catálogo ativo.',
  activeChanged:
    'O módulo ativo mudou desde que este rascunho foi iniciado. Revise as diferenças: ativar sobrescreve a fonte mais recente.',
  replaces: 'A ativação substitui: {{modules}}',
  diffSummary: '{{changed}} alterados, {{unchanged}} sem alteração (ocultos)',
  noChanges: 'Nenhuma alteração estrutural em relação ao catálogo ativo.',
  diffTruncated: 'Exibindo {{shown}} de {{total}} alterações.',
  kindAdded: 'Adicionado',
  kindRemoved: 'Removido',
  kindChanged: 'Alterado',
  descriptionChanged: 'descrição alterada',
  reconcileActivation: 'Reconciliar ativação',
  reconcilingActivation: 'Verificando a ativação…',
  activationStillPending:
    'O servidor não confirmou esta ativação. Valide novamente antes de tentar de novo.',
  activationUncertain:
    'O resultado da ativação é desconhecido: {{reason}}. Reconcilie antes de tentar de novo.',
  activationRejected: 'A ativação falhou e o catálogo não foi alterado: {{reason}}',
  searchFind: 'Localizar',
  searchReplaceField: 'Substituir',
  searchNext: 'próximo',
  searchPrevious: 'anterior',
  searchAll: 'todos',
  searchMatchCase: 'diferenciar maiúsculas',
  searchRegexp: 'expressão regular',
  searchByWord: 'palavra inteira',
  searchReplace: 'substituir',
  searchReplaceAll: 'substituir tudo',
  searchClose: 'fechar',
  settingWrap: 'Quebrar linhas longas no editor MIB',
  settingTab: 'A tecla Tab recua no editor MIB',
};

export const mibWorkspaceUiFr: MibWorkspaceUiMessages = {
  draftSource: 'Source du brouillon MIB',
  tabHint: 'Tab passe au contrôle suivant.',
  tabHintIndent: 'Tab indente. Appuyez sur Échap puis sur Tab pour quitter l’éditeur.',
  goToLine: 'Aller à la ligne {{line}}',
  compared: 'Comparé au catalogue actif.',
  activeChanged:
    'Le module actif a changé depuis la création de ce brouillon. Vérifiez les différences : l’activation écrase la source la plus récente.',
  replaces: 'L’activation remplace : {{modules}}',
  diffSummary: '{{changed}} modifiés, {{unchanged}} inchangés (masqués)',
  noChanges: 'Aucune modification structurelle par rapport au catalogue actif.',
  diffTruncated: '{{shown}} modifications affichées sur {{total}}.',
  kindAdded: 'Ajouté',
  kindRemoved: 'Supprimé',
  kindChanged: 'Modifié',
  descriptionChanged: 'description modifiée',
  reconcileActivation: 'Rapprocher l’activation',
  reconcilingActivation: 'Vérification de l’activation…',
  activationStillPending:
    'Le serveur n’a pas confirmé cette activation. Validez à nouveau avant de réessayer.',
  activationUncertain:
    'Le résultat de l’activation est inconnu : {{reason}}. Rapprochez avant de réessayer.',
  activationRejected: 'L’activation a échoué et le catalogue n’a pas changé : {{reason}}',
  searchFind: 'Rechercher',
  searchReplaceField: 'Remplacer',
  searchNext: 'suivant',
  searchPrevious: 'précédent',
  searchAll: 'tous',
  searchMatchCase: 'respecter la casse',
  searchRegexp: 'expression régulière',
  searchByWord: 'mot entier',
  searchReplace: 'remplacer',
  searchReplaceAll: 'tout remplacer',
  searchClose: 'fermer',
  settingWrap: 'Renvoyer les longues lignes dans l’éditeur MIB',
  settingTab: 'La touche Tab indente dans l’éditeur MIB',
};

export const mibWorkspaceUiAr: MibWorkspaceUiMessages = {
  draftSource: 'مصدر مسودة MIB',
  tabHint: 'ينقل مفتاح Tab إلى عنصر التحكم التالي.',
  tabHintIndent: 'يضيف مفتاح Tab مسافة بادئة. اضغط Escape ثم Tab للخروج من المحرر.',
  goToLine: 'الانتقال إلى السطر {{line}}',
  compared: 'تمت المقارنة مع الفهرس النشط.',
  activeChanged:
    'تغيرت الوحدة النشطة منذ بدء هذه المسودة. راجع الاختلافات: سيؤدي التفعيل إلى الكتابة فوق المصدر الأحدث.',
  replaces: 'سيستبدل التفعيل: {{modules}}',
  diffSummary: 'المتغيرة: {{changed}}، غير المتغيرة (مخفية): {{unchanged}}',
  noChanges: 'لا توجد تغييرات بنيوية مقارنة بالفهرس النشط.',
  diffTruncated: 'يتم عرض {{shown}} من {{total}} من التغييرات.',
  kindAdded: 'مضاف',
  kindRemoved: 'محذوف',
  kindChanged: 'متغير',
  descriptionChanged: 'تغير الوصف',
  reconcileActivation: 'تسوية التفعيل',
  reconcilingActivation: 'جارٍ التحقق من التفعيل…',
  activationStillPending: 'لم يؤكد الخادم هذا التفعيل. أعد التحقق قبل إعادة المحاولة.',
  activationUncertain: 'نتيجة التفعيل غير معروفة: {{reason}}. قم بالتسوية قبل إعادة المحاولة.',
  activationRejected: 'فشل التفعيل ولم يتغير الفهرس: {{reason}}',
  searchFind: 'بحث',
  searchReplaceField: 'استبدال',
  searchNext: 'التالي',
  searchPrevious: 'السابق',
  searchAll: 'الكل',
  searchMatchCase: 'مطابقة حالة الأحرف',
  searchRegexp: 'تعبير نمطي',
  searchByWord: 'كلمة كاملة',
  searchReplace: 'استبدال',
  searchReplaceAll: 'استبدال الكل',
  searchClose: 'إغلاق',
  settingWrap: 'التفاف الأسطر الطويلة في محرر MIB',
  settingTab: 'مفتاح Tab يضيف مسافة بادئة في محرر MIB',
};
