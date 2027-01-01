// Scrolls through the four tabs with photo graphics on: node tour.js -> out/tour.png
const http=require('http'),fs=require('fs'),path=require('path');const {execFileSync}=require('child_process');
let s=fs.readFileSync(path.join(__dirname,'smoke.js'),'utf8');const a="await page.locator(`button:has-text(\"${tab}\")`).first().click({ timeout: 5000 }); await page.waitForTimeout(500)";
if(!s.includes(a))throw new Error('smoke.js changed');s=s.replace(a,a.replace('500)','2500)')+"; for (let q = 0; q < 3; q++) { await page.screenshot({ path: path.join(OUT, 'tour-' + name + '-' + tab + '-' + q + '.png') }); await page.evaluate(() => window.scrollBy(0, 640)); await page.waitForTimeout(1200) }");
const t=path.join(__dirname,'.tour.tmp.js');fs.writeFileSync(t,s);try{execFileSync('node',[t,process.argv[2]||'photo'],{stdio:'inherit'})}finally{fs.unlinkSync(t)}
