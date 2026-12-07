import cmAr from './i18n/content-manager/ar.json' with { type: 'json' };
import cmEn from './i18n/content-manager/en.json' with { type: 'json' };
import cmEs from './i18n/content-manager/es.json' with { type: 'json' };
import cmTr from './i18n/content-manager/tr.json' with { type: 'json' };
import ar from './i18n/locales/ar.json' with { type: 'json' };
import en from './i18n/locales/en.json' with { type: 'json' };
import es from './i18n/locales/es.json' with { type: 'json' };
import tr from './i18n/locales/tr.json' with { type: 'json' };
import tpAr from './i18n/third-party/ar.json' with { type: 'json' };
import tpEn from './i18n/third-party/en.json' with { type: 'json' };
import tpEs from './i18n/third-party/es.json' with { type: 'json' };
import tpTr from './i18n/third-party/tr.json' with { type: 'json' };

export type SupportedAdminLocale = 'en' | 'es' | 'ar' | 'tr';

export const ALL_ADMIN_TRANSLATIONS: Record<
  SupportedAdminLocale,
  Record<string, string>
> = {
  en: { ...en, ...cmEn, ...tpEn },
  es: { ...es, ...cmEs, ...tpEs },
  ar: { ...ar, ...cmAr, ...tpAr },
  tr: { ...tr, ...cmTr, ...tpTr },
};
