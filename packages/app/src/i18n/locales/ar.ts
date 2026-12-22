import type { MessageCatalog } from '../types';

const catalog: MessageCatalog = {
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
};

export default catalog;
