import { settingsPagesAr } from './settings-pages-ui';
import { automationUiAr } from './automation-ui';
import { sourcesUiAr } from './sources-ui';
import type { MessageCatalog } from '../types';
import { appliance } from './appliance';
import { startup } from './startup';
import { snmp } from './snmp';
import { resolverUiAr } from './resolver-ui';
import { settingsUiAr } from './settings-ui';
import { trapsUiAr } from './traps-ui';
import { queryUiAr } from './query-ui';
import { agentsUiAr } from './agents-ui';
import { toolsUiAr } from './tools-ui';
import { mibWorkspaceUiAr } from './mib-workspace-ui';
import { shellUiAr } from './shell-ui';
import { mibs } from './mibs';

import { toolScreensUiAr } from './tool-screens-ui';
import { liveMibsUiAr } from './live-mibs-ui';
import { mibEditorUiAr } from './mib-editor-ui';
import { toolExportsUiAr } from './tool-exports-ui';
const catalog: MessageCatalog = {
  toolExports: toolExportsUiAr,
  mibEditor: mibEditorUiAr,
  liveMibs: liveMibsUiAr,
  toolScreens: toolScreensUiAr,
  appliance: appliance.ar,
  startup: startup.ar,
  snmp: snmp.ar,
  resolverUi: resolverUiAr,
  settingsUi: settingsUiAr,
  settingsPages: settingsPagesAr,
  automationUi: automationUiAr,
  sourcesUi: sourcesUiAr,
  trapsUi: trapsUiAr,
  queryUi: queryUiAr,
  agentsUi: agentsUiAr,
  toolsUi: toolsUiAr,
  mibWorkspaceUi: mibWorkspaceUiAr,
  shellUi: shellUiAr,
  common: {
    greeting: 'مرحبًا، {{name}}!',
    item_one: '{{count}} عنصر',
    item_other: '{{count}} عناصر',
    item_zero: 'لا عناصر',
    item_two: '{{count}} عنصران',
    item_few: '{{count}} عناصر',
    item_many: '{{count}} عنصرًا',
    escapedValue: 'القيمة: {{value}}',
  },
  settings: {
    language: 'اللغة والمنطقة',
    system: 'إعدادات النظام',
    languageDescription:
      'اختر لغة التطبيق. يتبع وضع النظام لغة المضيف. تتطلب تغييرات اتجاه التطبيق الأصلي إلى اليمين-إلى-اليسار إعادة تشغيل مؤكدة.',
    languageReady: 'حُفظ تفضيل اللغة وطُبّق اتجاه التخطيط.',
    languageLoading: 'جارٍ تحميل تفضيل اللغة المحفوظ…',
    layoutDirectionRestartRequired:
      'حُفظت اللغة، لكن يجب إعادة تشغيل التطبيق لتطبيق اتجاه التخطيط الخاص بها.',
    layoutDirectionRestartAction: 'إعادة التشغيل وتطبيق الاتجاه',
    layoutDirectionRestartTitle: 'هل تريد إعادة تشغيل MIB Beacon؟',
    layoutDirectionRestartDescription:
      'سيُعاد تشغيل التطبيق الآن لتطبيق اتجاه اللغة المحددة. قد تُفقد المسودات غير المحفوظة.',
    layoutDirectionRestartError: 'تعذرت إعادة تشغيل MIB Beacon تلقائيًا.',
  },
  mibs: mibs.ar,
  diagnostics: {
    title: 'التشخيص المحلي',
    noUpload: 'لا رفع تلقائي',
    description: 'راجع الملفات المنقّحة قبل إنشاء ملف ZIP محلي. لا يرسل MIB Beacon هذه الحزمة تلقائيًا أبدًا.',
    preview: 'معاينة الحزمة',
    create: 'إنشاء ملف ZIP محلي',
    download: 'تنزيل / مشاركة',
    discard: 'حذف ملف ZIP',
    copyTemplate: 'نسخ قالب البلاغ',
    shareTemplate: 'مشاركة قالب البلاغ',
    openGuide: 'فتح دليل الإبلاغ',
    publicWarning: 'بلاغات GitHub ومرفقاتها علنية. راجع كل ملف قبل إرفاقه.',
    include: 'الملفات المضمّنة',
    inspect: 'فحص المحتوى المنقّح',
    identifiers: 'الإبقاء الاختياري على المعرّفات (تُحجب الأسرار دائمًا)',
    preserve: 'إبقاء',
    redact: 'حجب',
    network: 'الشبكة',
    filesystem: 'نظام الملفات',
    identity: 'الهوية',
    secret: 'الأسرار',
    command: 'الأوامر',
    redactions: 'عمليات الحجب',
    note: 'ملاحظة اختيارية (تُنقَّح قبل التصدير)',
    noPreview: 'لا توجد معاينة بعد. عاين الحزمة لفحص كل ملف.',
    previousPage: 'الصفحة السابقة',
    nextPage: 'الصفحة التالية',
    queued: 'في قائمة الانتظار',
    updating: 'جارٍ العمل…',
    previewReady: 'المعاينة جاهزة. أنشئ ملف ZIP لتصدير هذا المحتوى بالضبط.',
    zipReady: 'ملف ZIP جاهز محليًا',
    retention: 'يحتفظ المحرك بنسخته حتى تحذفها أو تغلق هذه اللوحة، ولمدة لا تتجاوز 24 ساعة.',
    uncertain: 'لم يُعَد إنشاء الحزمة. أعد محاولة التنزيل أو المشاركة بالملف الحالي.',
    copied: 'تم نسخ القالب.',
    shareUnavailable: 'مشاركة الملفات غير متاحة على هذا الجهاز.',
    sectionSystem: 'النظام',
    sectionCapabilities: 'الإمكانات',
    sectionSettings: 'الإعدادات (منقّحة)',
    sectionDatabase: 'ملخص قاعدة البيانات',
    sectionRuntime: 'سجل التشغيل',
    sectionLogs: 'السجلات (منقّحة)',
  },
  monitoring: {
    title: 'تصدير المراقبة',
    description: 'أنشئ مدخلات مولّد Prometheus أو ملف YAML لـ Zabbix من بيانات MIB المحمّلة. لا تُدرج بيانات الاعتماد أو عناوين الأهداف في التصدير أبدًا.',
    includeDescriptions: 'تضمين الأوصاف',
    exportName: 'اسم التصدير',
    interval: 'ثواني الاستطلاع (5–86400)',
    labels: 'وسوم ثابتة (مفتاح=قيمة، مفصولة بفواصل)',
    invalidLabels: 'وسوم غير صالحة',
    oid: 'OID أو اسم كائن محمّل',
    add: 'إضافة كائن',
    import: 'استيراد / تحليل MIB',
    notFound: 'لا يوجد كائن MIB محمّل مطابق. استورد ملف MIB أو حلّله أولًا.',
    unsupported: 'يمكن تصدير القيم المفردة والأعمدة والجداول والصفوف فقط.',
    selected: 'الكائنات المحددة',
    empty: 'لم يُحدَّد شيء بعد. أضف كائنًا برقم OID أو بالاسم.',
    remove: 'إزالة',
    clear: 'مسح التحديد',
    override: 'تعديل',
    typeAuto: 'النوع من MIB',
    scale: 'معامل القياس',
    help: 'نص المساعدة',
    lookups: 'تسمية صفوف الجدول باستخدام',
    preview: 'معاينة الملفات',
    validate: 'تحقق',
    save: 'حفظ المسودة',
    render: 'إنشاء الملفات',
    download: 'تنزيل / مشاركة',
    delete: 'حذف المسودة',
    unsaved: 'تغييرات غير محفوظة: الإنشاء معطّل حتى تُحفظ المسودة.',
    acknowledge: 'أقرّ بتحذيرات التصدير',
    ready: 'جاهز',
    working: 'جارٍ العمل…',
    revision: 'المراجعة',
    saved: 'المسودات المحفوظة',
    shareUnavailable: 'مشاركة الملفات غير متاحة على هذا الجهاز.',
  },
};

export default catalog;
