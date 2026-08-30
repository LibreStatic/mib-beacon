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
      'اختر لغة التطبيق. يتبع وضع النظام لغة المضيف؛ كما يغيّر العربية اتجاه المستند على مضيفي الويب.',
    languageReady: 'تفضيل اللغة جاهز.',
    languageLoading: 'جارٍ تحميل تفضيل اللغة المحفوظ…',
  },
};

export default catalog;
