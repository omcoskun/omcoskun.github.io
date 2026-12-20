// Küre üzerindeki kara noktalarını üretir: src/dots.js
// Kullanım: npm run dots   (birkaç dakika sürer)
//
// Küre üzerine eşit aralıklı N nokta (Fibonacci örgüsü) dizilir; karada kalanlar
// bir bit maskesinde, Türkiye'dekiler ayrı bir listede tutulur. Tarayıcı aynı
// örgüyü yeniden kurar, bu yüzden yalnızca maske (~8 KB) taşınır.
import fs from 'node:fs';
import { feature } from 'topojson-client';
import { geoContains } from 'd3-geo';

const N = Number(process.argv[2] || 50000);
const atlas = new URL('../node_modules/world-atlas/', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, atlas)));

const landTopo = read('land-50m.json');
const land = feature(landTopo, landTopo.objects.land);
const ctyTopo = read('countries-50m.json');
const turkey = feature(ctyTopo, ctyTopo.objects.countries).features.find(f => f.properties.name === 'Turkey');

const GA = Math.PI * (3 - Math.sqrt(5));
const bits = new Uint8Array(Math.ceil(N / 8));
const tr = [];
let count = 0;
for (let i = 0; i < N; i++) {
  const lat = Math.asin(1 - (i + 0.5) * 2 / N) * 180 / Math.PI;
  let lon = ((i * GA) % (2 * Math.PI)) * 180 / Math.PI;
  if (lon > 180) lon -= 360;
  if (!geoContains(land, [lon, lat])) continue;
  bits[i >> 3] |= 1 << (i & 7);
  count++;
  if (geoContains(turkey, [lon, lat])) tr.push(i);
}

const js = '// Üretildi: tools/gen-dots.mjs (Natural Earth 1:50m, world-atlas). Elle düzenlemeyin.\n' +
  `export const N = ${N};\n` +
  `export const LAND = "${Buffer.from(bits).toString('base64')}";\n` +
  `export const TR = [${tr.join(',')}];\n`;
fs.writeFileSync(new URL('../src/dots.js', import.meta.url), js);
console.log(`N=${N} kara=${count} Türkiye=${tr.length}`);
