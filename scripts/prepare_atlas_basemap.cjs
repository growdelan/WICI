// Reproject the packaged ESA mosaic from geographical degrees to Web Mercator
// for Leaflet. Rebuild offline with NODE_PATH pointing to Playwright.
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const geo = path.resolve(__dirname, '../src/wici/static/geo');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1800;
      const mercator = lat => Math.asinh(Math.tan(lat * Math.PI / 180));
      canvas.height = Math.round(canvas.width * (mercator(56) - mercator(48)) / (12 * Math.PI / 180));
      window.mapRaster = canvas;
      window.row = lat => (mercator(56) - mercator(lat)) / (mercator(56) - mercator(48)) * canvas.height;
    });
    for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) {
      const tile = await fs.readFile(path.join(geo, 'flight-satellite', x+'-'+y+'.webp'));
      await page.evaluate(async ({x,y,data}) => {
        const image = new Image();
        image.src = 'data:image/webp;base64,' + data;
        await image.decode();
        const ctx = mapRaster.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        // Project narrow latitude strips to avoid visible offsets in the north.
        for (let strip = 0; strip < 32; strip++) {
          const lat = 56 - 2 * y - strip / 16;
          const top = Math.round(row(lat)), bottom = Math.round(row(lat - 1/16));
          ctx.drawImage(image, 0, strip * 32, 1024, 32, x * 300, top, 300, bottom - top);
        }
      }, {x,y,data:tile.toString('base64')});
    }
    const result = await page.evaluate(() => mapRaster.toDataURL('image/webp', .82).split(',')[1]);
    await fs.writeFile(path.join(geo,'atlas-mercator.webp'),Buffer.from(result,'base64'));
  } finally {await browser.close();}
})();
