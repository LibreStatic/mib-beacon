/** Tools screen: graphs, watches and the shared tool states. */
export interface ToolsUiMessages {
  more: string;
  addSeries: string;
  closeAddSeries: string;
  pause: string;
  resume: string;
  sampleNow: string;
  sampled: string;
  sampleFailed: string;
  samplePaused: string;
  export: string;
  exportPng: string;
  exportCsv: string;
  exportFailed: string;
  timeRange: string;
  range5m: string;
  range30m: string;
  range24h: string;
  rangeAll: string;
  chartTitle: string;
  unitValue: string;
  unitBytes: string;
  unitErrors: string;
  perSecond: string;
  perSample: string;
  mixedUnits: string;
  time: string;
  noSeries: string;
  noData: string;
  noValue: string;
  gapNote: string;
  chartLabel: string;
  chartSummary: string;
  showSeries: string;
  hideSeries: string;
  showTrace: string;
  hideTrace: string;
  traceName: string;
  seriesHeading: string;
  name: string;
  current: string;
  min: string;
  max: string;
  average: string;
  plotSeries: string;
  seriesActions: string;
  active: string;
  paused: string;
  degraded: string;
  delete: string;
  savedCharts: string;
  chartName: string;
  saveChart: string;
  saveChartAs: string;
  deleteChart: string;
  confirmDelete: string;
  recentSamples: string;
  patternTracer: string;
  toolFailed: string;
  toolPorts: string;
  toolCompare: string;
  toolDiscovery: string;
  toolReach: string;
  needSeries: string;
  createSeries: string;
  selectSeries: string;
  watchNameRequired: string;
  invalidThreshold: string;
  newWatch: string;
  editingWatch: string;
  needCredential: string;
  needSnapshots: string;
  saveAndQuery: string;
  openQuery: string;
  keyColumn: string;
  keyColumnHint: string;
  unrecognized: string;
  latestValue: string;
}

export const toolsUiEn: ToolsUiMessages = {
  more: 'More',
  addSeries: 'Add series',
  closeAddSeries: 'Close add series',
  pause: 'Pause',
  resume: 'Resume',
  sampleNow: 'Sample now',
  sampled: 'Sampled {{count}} series',
  sampleFailed: 'Series that could not be read: {{count}} of {{total}}',
  samplePaused: 'Paused series are not sampled. Resume them first.',
  export: 'Export',
  exportPng: 'Chart image (PNG)',
  exportCsv: 'CSV: {{name}}',
  exportFailed: 'Export failed: {{message}}',
  timeRange: 'Time range',
  range5m: '5 min',
  range30m: '30 min',
  range24h: '24 h',
  rangeAll: 'All',
  chartTitle: 'Performance history',
  unitValue: 'value',
  unitBytes: 'bytes',
  unitErrors: 'errors',
  perSecond: '{{unit}}/s',
  perSample: '{{unit}} per sample',
  mixedUnits: 'mixed units',
  time: 'Time',
  noSeries: 'No series on this chart. Add a series, or plot one from the list, to start a graph.',
  noData: 'No samples in this time range yet.',
  noValue: 'no data',
  gapNote: 'Shaded areas have no samples.',
  chartLabel: '{{title}}. Use the arrow keys to read the values at each sample.',
  chartSummary: '{{name}}: latest {{latest}}, minimum {{min}}, maximum {{max}}',
  showSeries: 'Show chart series {{name}}',
  hideSeries: 'Hide chart series {{name}}',
  showTrace: 'Show pattern trace {{name}}',
  hideTrace: 'Hide pattern trace {{name}}',
  traceName: 'Pattern: {{name}}',
  seriesHeading: 'Series ({{count}})',
  name: 'Name',
  current: 'Current',
  min: 'Min',
  max: 'Max',
  average: 'Average',
  plotSeries: 'Plot {{name}}',
  seriesActions: 'Actions for {{name}}',
  active: 'Active',
  paused: 'Paused',
  degraded: 'Degraded',
  delete: 'Delete',
  savedCharts: 'Saved charts',
  chartName: 'Chart name',
  saveChart: 'Update chart',
  saveChartAs: 'Save as new chart',
  deleteChart: 'Delete chart',
  confirmDelete: 'Confirm delete',
  recentSamples: 'Recent samples',
  patternTracer: 'Pattern tracer',
  toolFailed: '{{tool}} failed: {{message}}',
  toolPorts: 'Interface load',
  toolCompare: 'Live comparison',
  toolDiscovery: 'Discovery',
  toolReach: 'Reachability test',
  needSeries: 'Watches check the values of a poll series, and there is none yet.',
  createSeries: 'Create poll series',
  selectSeries: 'Select a poll series to save this watch.',
  watchNameRequired: 'Enter a watch name.',
  invalidThreshold: 'Enter a number, with a dot as the decimal separator.',
  newWatch: 'New watch',
  editingWatch: 'Editing watch {{name}}',
  needCredential: 'Choose a saved credential or enter a community to start.',
  needSnapshots:
    'Select two saved snapshots to compare them. Save walks from Query to create snapshots.',
  saveAndQuery: 'Save agent and open Query',
  openQuery: 'Open Query',
  keyColumn: 'Key column OID (optional)',
  keyColumnHint:
    'Aligns table rows by the values of this column, for example ifDescr 1.3.6.1.2.1.2.2.1.2.',
  unrecognized: 'Lines not recognized: {{a}} in walk A, {{b}} in walk B.',
  latestValue: 'latest {{value}}',
};

export const toolsUiEs: ToolsUiMessages = {
  more: 'Más',
  addSeries: 'Añadir serie',
  closeAddSeries: 'Cerrar el panel de series',
  pause: 'Pausar',
  resume: 'Reanudar',
  sampleNow: 'Muestrear ahora',
  sampled: 'Series muestreadas: {{count}}',
  sampleFailed: 'Series que no se pudieron leer: {{count}} de {{total}}',
  samplePaused: 'Las series en pausa no se muestrean. Reanúdalas primero.',
  export: 'Exportar',
  exportPng: 'Imagen del gráfico (PNG)',
  exportCsv: 'CSV: {{name}}',
  exportFailed: 'Error al exportar: {{message}}',
  timeRange: 'Intervalo de tiempo',
  range5m: '5 min',
  range30m: '30 min',
  range24h: '24 h',
  rangeAll: 'Todo',
  chartTitle: 'Historial de rendimiento',
  unitValue: 'valor',
  unitBytes: 'bytes',
  unitErrors: 'errores',
  perSecond: '{{unit}}/s',
  perSample: '{{unit}} por muestra',
  mixedUnits: 'unidades mixtas',
  time: 'Hora',
  noSeries: 'No hay series en este gráfico. Añade una serie o marca una de la lista.',
  noData: 'Aún no hay muestras en este intervalo.',
  noValue: 'sin datos',
  gapNote: 'Las zonas sombreadas no tienen muestras.',
  chartLabel: '{{title}}. Usa las flechas para leer los valores de cada muestra.',
  chartSummary: '{{name}}: último {{latest}}, mínimo {{min}}, máximo {{max}}',
  showSeries: 'Mostrar la serie {{name}}',
  hideSeries: 'Ocultar la serie {{name}}',
  showTrace: 'Mostrar la traza {{name}}',
  hideTrace: 'Ocultar la traza {{name}}',
  traceName: 'Patrón: {{name}}',
  seriesHeading: 'Series ({{count}})',
  name: 'Nombre',
  current: 'Actual',
  min: 'Mín.',
  max: 'Máx.',
  average: 'Promedio',
  plotSeries: 'Graficar {{name}}',
  seriesActions: 'Acciones de {{name}}',
  active: 'Activa',
  paused: 'En pausa',
  degraded: 'Degradada',
  delete: 'Eliminar',
  savedCharts: 'Gráficos guardados',
  chartName: 'Nombre del gráfico',
  saveChart: 'Actualizar gráfico',
  saveChartAs: 'Guardar como nuevo',
  deleteChart: 'Eliminar gráfico',
  confirmDelete: 'Confirmar eliminación',
  recentSamples: 'Muestras recientes',
  patternTracer: 'Trazador de patrones',
  toolFailed: '{{tool}} falló: {{message}}',
  toolPorts: 'Carga de interfaces',
  toolCompare: 'Comparación en vivo',
  toolDiscovery: 'Descubrimiento',
  toolReach: 'Prueba de alcance',
  needSeries: 'Las alertas revisan los valores de una serie de sondeo y todavía no hay ninguna.',
  createSeries: 'Crear serie de sondeo',
  selectSeries: 'Selecciona una serie para guardar la alerta.',
  watchNameRequired: 'Escribe un nombre para la alerta.',
  invalidThreshold: 'Escribe un número, con punto como separador decimal.',
  newWatch: 'Nueva alerta',
  editingWatch: 'Editando la alerta {{name}}',
  needCredential: 'Elige una credencial guardada o escribe una comunidad.',
  needSnapshots:
    'Selecciona dos capturas guardadas. Guarda recorridos desde Consulta para crearlas.',
  saveAndQuery: 'Guardar agente y abrir Consulta',
  openQuery: 'Abrir Consulta',
  keyColumn: 'OID de la columna clave (opcional)',
  keyColumnHint:
    'Alinea las filas por los valores de esta columna, por ejemplo ifDescr 1.3.6.1.2.1.2.2.1.2.',
  unrecognized: 'Líneas no reconocidas: {{a}} en A, {{b}} en B.',
  latestValue: 'último {{value}}',
};

export const toolsUiPt: ToolsUiMessages = {
  more: 'Mais',
  addSeries: 'Adicionar série',
  closeAddSeries: 'Fechar o painel de séries',
  pause: 'Pausar',
  resume: 'Retomar',
  sampleNow: 'Coletar agora',
  sampled: 'Séries coletadas: {{count}}',
  sampleFailed: 'Séries que não puderam ser lidas: {{count}} de {{total}}',
  samplePaused: 'Séries pausadas não são coletadas. Retome-as primeiro.',
  export: 'Exportar',
  exportPng: 'Imagem do gráfico (PNG)',
  exportCsv: 'CSV: {{name}}',
  exportFailed: 'Falha ao exportar: {{message}}',
  timeRange: 'Intervalo de tempo',
  range5m: '5 min',
  range30m: '30 min',
  range24h: '24 h',
  rangeAll: 'Tudo',
  chartTitle: 'Histórico de desempenho',
  unitValue: 'valor',
  unitBytes: 'bytes',
  unitErrors: 'erros',
  perSecond: '{{unit}}/s',
  perSample: '{{unit}} por amostra',
  mixedUnits: 'unidades mistas',
  time: 'Hora',
  noSeries: 'Não há séries neste gráfico. Adicione uma série ou marque uma da lista.',
  noData: 'Ainda não há amostras neste intervalo.',
  noValue: 'sem dados',
  gapNote: 'As áreas sombreadas não têm amostras.',
  chartLabel: '{{title}}. Use as setas para ler os valores de cada amostra.',
  chartSummary: '{{name}}: último {{latest}}, mínimo {{min}}, máximo {{max}}',
  showSeries: 'Mostrar a série {{name}}',
  hideSeries: 'Ocultar a série {{name}}',
  showTrace: 'Mostrar o traçado {{name}}',
  hideTrace: 'Ocultar o traçado {{name}}',
  traceName: 'Padrão: {{name}}',
  seriesHeading: 'Séries ({{count}})',
  name: 'Nome',
  current: 'Atual',
  min: 'Mín.',
  max: 'Máx.',
  average: 'Média',
  plotSeries: 'Plotar {{name}}',
  seriesActions: 'Ações de {{name}}',
  active: 'Ativa',
  paused: 'Pausada',
  degraded: 'Degradada',
  delete: 'Excluir',
  savedCharts: 'Gráficos salvos',
  chartName: 'Nome do gráfico',
  saveChart: 'Atualizar gráfico',
  saveChartAs: 'Salvar como novo',
  deleteChart: 'Excluir gráfico',
  confirmDelete: 'Confirmar exclusão',
  recentSamples: 'Amostras recentes',
  patternTracer: 'Rastreador de padrões',
  toolFailed: '{{tool}} falhou: {{message}}',
  toolPorts: 'Carregamento de interfaces',
  toolCompare: 'Comparação ao vivo',
  toolDiscovery: 'Descoberta',
  toolReach: 'Teste de alcance',
  needSeries: 'Os alertas verificam os valores de uma série de coleta e ainda não há nenhuma.',
  createSeries: 'Criar série de coleta',
  selectSeries: 'Selecione uma série para salvar o alerta.',
  watchNameRequired: 'Digite um nome para o alerta.',
  invalidThreshold: 'Digite um número, usando ponto como separador decimal.',
  newWatch: 'Novo alerta',
  editingWatch: 'Editando o alerta {{name}}',
  needCredential: 'Escolha uma credencial salva ou digite uma comunidade.',
  needSnapshots: 'Selecione duas capturas salvas. Salve varreduras em Consulta para criá-las.',
  saveAndQuery: 'Salvar agente e abrir Consulta',
  openQuery: 'Abrir Consulta',
  keyColumn: 'OID da coluna-chave (opcional)',
  keyColumnHint:
    'Alinha as linhas pelos valores desta coluna, por exemplo ifDescr 1.3.6.1.2.1.2.2.1.2.',
  unrecognized: 'Linhas não reconhecidas: {{a}} em A, {{b}} em B.',
  latestValue: 'último {{value}}',
};

export const toolsUiFr: ToolsUiMessages = {
  more: 'Plus',
  addSeries: 'Ajouter une série',
  closeAddSeries: 'Fermer le panneau d’ajout',
  pause: 'Suspendre',
  resume: 'Reprendre',
  sampleNow: 'Échantillonner',
  sampled: 'Séries échantillonnées : {{count}}',
  sampleFailed: 'Séries illisibles : {{count}} sur {{total}}',
  samplePaused: 'Les séries suspendues ne sont pas échantillonnées. Reprenez-les d’abord.',
  export: 'Exporter',
  exportPng: 'Image du graphique (PNG)',
  exportCsv: 'CSV : {{name}}',
  exportFailed: 'Échec de l’exportation : {{message}}',
  timeRange: 'Période affichée',
  range5m: '5 min',
  range30m: '30 min',
  range24h: '24 h',
  rangeAll: 'Tout',
  chartTitle: 'Historique des performances',
  unitValue: 'valeur',
  unitBytes: 'octets',
  unitErrors: 'erreurs',
  perSecond: '{{unit}}/s',
  perSample: '{{unit}} par échantillon',
  mixedUnits: 'unités mixtes',
  time: 'Heure',
  noSeries: 'Aucune série sur ce graphique. Ajoutez une série ou affichez-en une depuis la liste.',
  noData: 'Aucun échantillon dans cette période.',
  noValue: 'aucune donnée',
  gapNote: 'Les zones grisées n’ont aucun échantillon.',
  chartLabel: '{{title}}. Utilisez les flèches pour lire les valeurs de chaque échantillon.',
  chartSummary: '{{name}} : dernier {{latest}}, minimum {{min}}, maximum {{max}}',
  showSeries: 'Afficher la série {{name}}',
  hideSeries: 'Masquer la série {{name}}',
  showTrace: 'Afficher la trace {{name}}',
  hideTrace: 'Masquer la trace {{name}}',
  traceName: 'Motif : {{name}}',
  seriesHeading: 'Séries ({{count}})',
  name: 'Nom',
  current: 'Actuel',
  min: 'Min.',
  max: 'Max.',
  average: 'Moyenne',
  plotSeries: 'Tracer {{name}}',
  seriesActions: 'Actions pour {{name}}',
  active: 'Active',
  paused: 'Suspendue',
  degraded: 'Dégradée',
  delete: 'Supprimer',
  savedCharts: 'Graphiques enregistrés',
  chartName: 'Nom du graphique',
  saveChart: 'Mettre à jour',
  saveChartAs: 'Enregistrer comme nouveau',
  deleteChart: 'Supprimer le graphique',
  confirmDelete: 'Confirmer la suppression',
  recentSamples: 'Échantillons récents',
  patternTracer: 'Traceur de motifs',
  toolFailed: 'Échec ({{tool}}) : {{message}}',
  toolPorts: 'Chargement des interfaces',
  toolCompare: 'Comparaison en direct',
  toolDiscovery: 'Découverte',
  toolReach: 'Test d’accessibilité',
  needSeries: 'Les surveillances vérifient les valeurs d’une série, et il n’y en a pas encore.',
  createSeries: 'Créer une série',
  selectSeries: 'Choisissez une série pour enregistrer la surveillance.',
  watchNameRequired: 'Saisissez un nom de surveillance.',
  invalidThreshold: 'Saisissez un nombre, avec un point comme séparateur décimal.',
  newWatch: 'Nouvelle surveillance',
  editingWatch: 'Modification de la surveillance {{name}}',
  needCredential: 'Choisissez un identifiant enregistré ou saisissez une communauté.',
  needSnapshots:
    'Choisissez deux instantanés. Enregistrez des parcours depuis Requête pour en créer.',
  saveAndQuery: 'Enregistrer l’agent et ouvrir Requête',
  openQuery: 'Ouvrir Requête',
  keyColumn: 'OID de la colonne clé (facultatif)',
  keyColumnHint:
    'Aligne les lignes selon les valeurs de cette colonne, par exemple ifDescr 1.3.6.1.2.1.2.2.1.2.',
  unrecognized: 'Lignes non reconnues : {{a}} dans A, {{b}} dans B.',
  latestValue: 'dernier {{value}}',
};

export const toolsUiAr: ToolsUiMessages = {
  more: 'المزيد',
  addSeries: 'إضافة سلسلة',
  closeAddSeries: 'إغلاق لوحة الإضافة',
  pause: 'إيقاف مؤقت',
  resume: 'استئناف',
  sampleNow: 'أخذ عينة الآن',
  sampled: 'عدد السلاسل المأخوذة منها عينة: {{count}}',
  sampleFailed: 'سلاسل تعذرت قراءتها: {{count}} من {{total}}',
  samplePaused: 'لا تؤخذ عينات من السلاسل المتوقفة مؤقتًا. استأنفها أولًا.',
  export: 'تصدير',
  exportPng: 'صورة المخطط (PNG)',
  exportCsv: 'CSV: {{name}}',
  exportFailed: 'فشل التصدير: {{message}}',
  timeRange: 'النطاق الزمني',
  range5m: '5 د',
  range30m: '30 د',
  range24h: '24 س',
  rangeAll: 'الكل',
  chartTitle: 'سجل الأداء',
  unitValue: 'قيمة',
  unitBytes: 'بايت',
  unitErrors: 'أخطاء',
  perSecond: '{{unit}}/ث',
  perSample: '{{unit}} لكل عينة',
  mixedUnits: 'وحدات مختلطة',
  time: 'الوقت',
  noSeries: 'لا توجد سلاسل في هذا المخطط. أضف سلسلة أو ارسم واحدة من القائمة.',
  noData: 'لا توجد عينات في هذا النطاق بعد.',
  noValue: 'لا بيانات',
  gapNote: 'المناطق المظللة لا تحتوي على عينات.',
  chartLabel: '{{title}}. استخدم مفاتيح الأسهم لقراءة قيم كل عينة.',
  chartSummary: '{{name}}: الأحدث {{latest}}، الأدنى {{min}}، الأعلى {{max}}',
  showSeries: 'إظهار السلسلة {{name}}',
  hideSeries: 'إخفاء السلسلة {{name}}',
  showTrace: 'إظهار التتبع {{name}}',
  hideTrace: 'إخفاء التتبع {{name}}',
  traceName: 'النمط: {{name}}',
  seriesHeading: 'السلاسل ({{count}})',
  name: 'الاسم',
  current: 'الحالي',
  min: 'الأدنى',
  max: 'الأعلى',
  average: 'المتوسط',
  plotSeries: 'رسم {{name}}',
  seriesActions: 'إجراءات {{name}}',
  active: 'نشطة',
  paused: 'متوقفة',
  degraded: 'متدهورة',
  delete: 'حذف',
  savedCharts: 'المخططات المحفوظة',
  chartName: 'اسم المخطط',
  saveChart: 'تحديث المخطط',
  saveChartAs: 'حفظ كمخطط جديد',
  deleteChart: 'حذف المخطط',
  confirmDelete: 'تأكيد الحذف',
  recentSamples: 'أحدث العينات',
  patternTracer: 'متتبع الأنماط',
  toolFailed: 'فشل {{tool}}: {{message}}',
  toolPorts: 'تحميل الواجهات',
  toolCompare: 'المقارنة المباشرة',
  toolDiscovery: 'الاكتشاف',
  toolReach: 'اختبار الوصول',
  needSeries: 'تفحص المراقبات قيم سلسلة استقصاء، ولا توجد أي سلسلة بعد.',
  createSeries: 'إنشاء سلسلة استقصاء',
  selectSeries: 'اختر سلسلة لحفظ المراقبة.',
  watchNameRequired: 'أدخل اسمًا للمراقبة.',
  invalidThreshold: 'أدخل رقمًا مع استخدام النقطة فاصلًا عشريًا.',
  newWatch: 'مراقبة جديدة',
  editingWatch: 'تعديل المراقبة {{name}}',
  needCredential: 'اختر بيانات اعتماد محفوظة أو أدخل اسم مجتمع للبدء.',
  needSnapshots: 'اختر لقطتين محفوظتين للمقارنة. احفظ عمليات المسح من الاستعلام لإنشاء لقطات.',
  saveAndQuery: 'حفظ العميل وفتح الاستعلام',
  openQuery: 'فتح الاستعلام',
  keyColumn: 'معرّف OID لعمود المفتاح (اختياري)',
  keyColumnHint: 'يحاذي صفوف الجدول حسب قيم هذا العمود، مثل ifDescr 1.3.6.1.2.1.2.2.1.2.',
  unrecognized: 'أسطر غير معروفة: {{a}} في A و{{b}} في B.',
  latestValue: 'الأحدث {{value}}',
};
