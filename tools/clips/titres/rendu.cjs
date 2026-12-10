// node titres/rendu.cjs vitrine → titres/vitrine.png (1080×760, transparent)
const { chromium } = require('playwright');
(async () => {
  const n = process.argv[2], b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 760 } });
  await p.goto('file://' + __dirname + '/' + n + '.html'); await p.waitForTimeout(400);
  await p.screenshot({ path: __dirname + '/' + n + '.png', omitBackground: true }); await b.close();
})();
