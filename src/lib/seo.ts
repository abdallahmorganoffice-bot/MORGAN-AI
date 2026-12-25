import { SUPPORTED_LOCALES } from '../shared/constants';
import type { Language } from '../shared/types';

export function resolveLocaleMeta(code?: string): { code: string; name: string; dir: 'ltr' | 'rtl' } {
  const match = SUPPORTED_LOCALES.find((l) => l.code === code);
  if (match) {
    return { code: match.code, name: match.name, dir: match.dir === 'rtl' ? 'rtl' : 'ltr' };
  }
  return { code: 'en', name: 'English', dir: 'ltr' };
}

export function updateDocumentSeo(params: {
  title: string;
  description: string;
  lang: Language;
  worldLocale?: string;
}): void {
  const meta = resolveLocaleMeta(params.worldLocale || params.lang);
  document.title = params.title;
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;

  const setMeta = (selector: string, content: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', params.description);
  setMeta('meta[property="og:title"]', params.title);
  setMeta('meta[property="og:description"]', params.description);
  setMeta('meta[property="og:locale"]', meta.code.replace('-', '_'));
  setMeta('meta[name="twitter:title"]', params.title);
  setMeta('meta[name="twitter:description"]', params.description);

  if (typeof window !== 'undefined') {
    const base = window.location.origin + window.location.pathname;
    const upsertLink = (rel: string, href: string, hreflang?: string) => {
      const selector = hreflang
        ? `link[rel="${rel}"][hreflang="${hreflang}"]`
        : `link[rel="${rel}"]`;
      let link = document.querySelector(selector) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        if (hreflang) link.hreflang = hreflang;
        document.head.appendChild(link);
      }
      link.href = href;
    };
    upsertLink('canonical', base);
    upsertLink('alternate', `${base}?lang=en`, 'en');
    upsertLink('alternate', `${base}?lang=ar`, 'ar');
    if (meta.code !== 'en' && meta.code !== 'ar') {
      upsertLink('alternate', `${base}?lang=${encodeURIComponent(meta.code)}`, meta.code);
    }
    upsertLink('alternate', base, 'x-default');
  }
}
