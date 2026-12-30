import { setImageResolver } from "./model/rich-text.ts";

/** Version desktop : lit les images locales (C:\… ou assets/…) pour les afficher dans le Studio. */
export function initLocalImages(folder: () => string, refresh: () => void): () => void {
  const cache = new Map<string, string>();
  let timer = 0;
  setImageResolver((src) => {
    const read = (window as any).berkiosDesktop?.readImage;
    if (!read || /^(data|https?):/i.test(src)) return src;
    const base = folder();
    if (/^assets\//i.test(src) && !base) return src;
    const key = `${base}|${src}`;
    const known = cache.get(key);
    if (known !== undefined) return known || src;
    cache.set(key, "");
    Promise.resolve(read(src, base)).then((r: { ok?: boolean; data?: string }) => {
      if (!r?.ok || !r.data) return;
      cache.set(key, r.data);
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 50);
    }).catch(() => undefined);
    return src;
  });
  return () => cache.clear();
}
