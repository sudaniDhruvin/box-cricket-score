// node render.mjs <video|sheet|still> [name filter]: draws every frame in headless Chrome and pipes it to ffmpeg.
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const here=import.meta.dirname, [mode='video',only='']=process.argv.slice(2), FPS=30, out=process.env.OUT||path.join(here,'..');
const STILL={'1-score-this-over':0,'2-you-counted-this':99,'3-whats-the-score':99,'4-which-batter':99}; // seconds
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'pins-'));
const ch=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--hide-scrollbars','--allow-file-access-from-files','--no-first-run','--user-data-dir='+prof,'about:blank'],{stdio:['ignore','ignore','pipe']});
const ws=await new Promise(r=>{let b='';ch.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\/\/\S+/);if(m)r(new WebSocket(m[0]))})}); await new Promise(r=>ws.onopen=r);
let id=0,sid;const wait=new Map(),ev=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){const[a,b]=wait.get(d.id);wait.delete(d.id);d.error?b(new Error(d.error.message)):a(d.result)}else ev.get(d.method)?.(d.params)};
const send=(method,params={})=>new Promise((a,b)=>{wait.set(++id,[a,b]);ws.send(JSON.stringify({id,method,params,sessionId:sid}))});
const {targetId}=await send('Target.createTarget',{url:'about:blank'});sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;await send('Page.enable');
const run=async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);return r.result.value};
try{for(const f of fs.readdirSync(here).filter(f=>/^\d-.*\.html$/.test(f)&&f.includes(only))){const n=f.slice(0,-5),still=mode==='still';
 await send('Emulation.setDeviceMetricsOverride',{width:1000,height:1500,deviceScaleFactor:still?2:1,mobile:false});
 const loaded=new Promise(r=>ev.set('Page.loadEventFired',r));await send('Page.navigate',{url:'file://'+path.join(here,f)+'?frame'+(still?'&still':'')});await loaded;
 await run('document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode()))).then(()=>1)');
 const shot=async(t,o)=>{await run(`draw(${t});new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))`);return Buffer.from((await send('Page.captureScreenshot',o)).data,'base64')};
 const dur=await run('DUR');for(let t=0;t<dur;t+=.5)await shot(t,{format:'jpeg',quality:40}); // decode every photo first
 if(still){fs.writeFileSync(path.join(out,n+'.png'),await shot(Math.min(STILL[n],dur-.001),{format:'png'}));console.log(n,'still');continue}
 const sheet=mode==='sheet',step=sheet?.6:1/FPS,args=sheet?['-vf','scale=250:-1,tile=8x3:padding=6','-frames:v','1',path.join(out,n+'-sheet.png')]:['-vf','scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,n+'.mp4')];
 const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',String(sheet?1:FPS),'-c:v','mjpeg','-i','-',...args],{stdio:['pipe','inherit','inherit']});const end=new Promise(r=>ff.on('close',r));let k=0;
 for(let i=0;i*step<dur-1e-6;i++,k++)if(!ff.stdin.write(await shot(i*step,{format:'jpeg',quality:96})))await new Promise(r=>ff.stdin.once('drain',r));
 ff.stdin.end();console.log(n,mode,k,'frames',dur+'s','ffmpeg',await end)}}finally{ws.close();ch.kill();await new Promise(r=>ch.on('close',r));fs.rmSync(prof,{recursive:true,force:true})}
