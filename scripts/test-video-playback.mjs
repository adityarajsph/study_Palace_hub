import assert from 'node:assert/strict';
import { createPlaybackCoordinator } from '../lib/video-playback.ts';
const coordinator = createPlaybackCoordinator();
const make = () => ({ state: 2, position: 12, pauses: 0, pauseVideo() { this.state=2; this.pauses++; }, getPlayerState() { return this.state; }, destroy() {}, addEventListener() {}, removeEventListener() {} });
const a=make(), b=make(), c=make();
const removeA=coordinator.register(a); coordinator.register(b); coordinator.register(c);
const play=p=>{p.state=1;coordinator.playing(p);};
play(a); assert.equal(a.state,1);
play(b); assert.equal(a.state,2); assert.equal(b.state,1); assert.equal(a.position,12);
play(c); assert.equal(b.state,2); assert.equal(c.state,1);
play(a); assert.equal(c.state,2); assert.equal(a.position,12);
a.pauseVideo(); assert.equal(b.state,2); assert.equal(c.state,2);
for(let i=0;i<100;i++) { play([a,b,c][i%3]); assert.equal([a,b,c].filter(p=>p.state===1).length,1); }
removeA(); const count=b.pauses; coordinator.playing(a); assert.equal(b.pauses,count);
b.state=3; play(c); assert.equal(b.state,2);
console.log('PASS: switching, resume position, manual pause, duplicate instance identity, rapid switching, unregistration, buffering pause');

const { loadYouTubeAPI } = await import('../lib/video-playback.ts');
let inserted=0;
const existingCallback=()=>{};
globalThis.window={setInterval,setTimeout,onYouTubeIframeAPIReady:existingCallback};
globalThis.document={querySelector:()=>null,createElement:()=>({addEventListener(){},removeEventListener(){},remove(){}}),head:{append(){inserted++;setTimeout(()=>{window.YT={Player:class {}};},10);}}};
const first=loadYouTubeAPI(), second=loadYouTubeAPI();
assert.equal(first,second); await Promise.all([first,second]);
assert.equal(inserted,1);assert.equal(window.onYouTubeIframeAPIReady,existingCallback);
delete globalThis.window;delete globalThis.document;
console.log('PASS: one concurrent API loader, readiness callback preserved');
