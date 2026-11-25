import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const results=[];
const states=()=>page.evaluate(()=>[...document.querySelectorAll('iframe')].map(f=>{const p=window.sphVideoPlayback?.players.get(f);return {state:p?.getPlayerState(),position:p?.getCurrentTime(),width:f.getBoundingClientRect().width};}));
try {
 await page.goto('http://localhost:3000/gallery/videos');
 for(let i=0;i<3;i++) {
  await page.getByRole('button',{name:'Play video',exact:true}).first().click();
  await page.waitForFunction(index=>{const f=[...document.querySelectorAll('iframe')][index];return f&&window.sphVideoPlayback?.players.get(f)?.getPlayerState()===1;},i,{timeout:30000});
  await page.waitForTimeout(2500);
  const s=await states();results.push({step:`play ${i+1}`,states:s});
  assert.equal(s.filter(p=>p.state===1).length,1);
  if(i) assert.equal(s[i-1].state,2);
 }
 const position=(await states())[0].position;
 await page.evaluate(()=>window.sphVideoPlayback.players.get(document.querySelector('iframe')).playVideo());
 await page.waitForTimeout(2000);
 const resumed=await states();results.push({step:'resume main',states:resumed});assert.equal(resumed[0].state,1);assert.equal(resumed[2].state,2);assert.ok(resumed[0].position>=position);
 await page.evaluate(()=>window.sphVideoPlayback.players.get(document.querySelector('iframe')).pauseVideo());
 await page.waitForTimeout(500);assert.equal((await states()).filter(p=>p.state===1).length,0);
 for(const width of [320,360,390,768,1024,1440,1920]) {await page.setViewportSize({width,height:900}); await page.evaluate(()=>window.sphVideoPlayback.players.get(document.querySelectorAll("iframe")[0]).playVideo()); await page.waitForTimeout(700); await page.evaluate(()=>window.sphVideoPlayback.players.get(document.querySelectorAll("iframe")[1]).playVideo()); await page.waitForTimeout(1000); const s=await states(); assert.equal(s[0].state,2); assert.equal(s[1].state,1); results.push({width,states:s});}
 await page.goto('http://localhost:3000/gallery');assert.equal(await page.locator('iframe').count(),0);
 console.log('PASS real playback sequence and resume',JSON.stringify(results));
} catch(error) {console.error('FAIL/BLOCKED real playback',error.message);process.exitCode=1;}
finally {await writeFile('work/video-playback-browser-results.json',JSON.stringify(results,null,2));await browser.close();}
