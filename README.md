# omcoskun.github.io

https://omcoskun.github.io/ adresindeki ana sayfa. Diğer GitHub Pages projelerime bağlantı verir.

Sayfa düz HTML'dir (`index.html`). Yalnızca girişteki küre için JavaScript derlenir:

- `src/globe.js`: three.js ile nokta küre (Ankara işaretli), kartların hafif eğilmesi
- `src/dots.js`: kara noktaları, `tools/gen-dots.mjs` üretir (Natural Earth 1:50m)
- `js/globe.js`: derlenmiş dosya, sayfa bunu yükler

```sh
npm install
npm run build   # src → js/globe.js
npm run dots    # kara noktalarını yeniden üret (birkaç dakika)
```

WebGL yoksa küre gizlenir, sayfa küresiz düzende açılır.
