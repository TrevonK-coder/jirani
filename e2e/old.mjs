// MODE=chrome: an old Chrome opens the new build. MODE=app: the real app on an old Android.
import fs from 'fs'; import { execSync } from 'child_process'
const OUT='e2e/shots/'; fs.mkdirSync(OUT,{recursive:true}); const T=process.env.TAG
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); const notes=[]; const say=t=>{notes.push(t);console.log(t);fs.writeFileSync(OUT+T+'.txt',notes.join('\n')+'\n')}
setTimeout(()=>{say('STOPPED: too long');process.exit(0)},200000)
const PKG='tech.gladtobuild.jirani', app=process.env.MODE==='app'
const adb=c=>execSync('adb '+c,{timeout:60000,encoding:'utf8'}).trim()
let ws,id=0,wait=new Map(),n=0
const send=(method,params={})=>new Promise((ok,no)=>{const i=++id;wait.set(i,{ok,no});ws.send(JSON.stringify({id:i,method,params}));setTimeout(()=>wait.delete(i)&&no(new Error('no answer to '+method)),20000)})
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??'error');return r.result.value}
const shot=async w=>{const f=`${OUT}${T}-${++n}-${w}.png`;try{app?execSync(`adb exec-out screencap -p > "${f}"`,{timeout:30000}):fs.writeFileSync(f,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'))}catch(e){say('no picture '+w+': '+e.message.slice(0,80))}}
const tap=(sel,txt)=>ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>!${JSON.stringify(txt??'')}||x.textContent.includes(${JSON.stringify(txt??'')}));if(!e)return 'MISSING';e.click();return 'ok'})()`).then(r=>{if(r!=='ok')say('could not tap '+sel+' '+(txt??''))})
const text=()=>ev(`document.body.innerText.replace(/\\n+/g,' | ').slice(0,170)`)
async function main(){
  let base='http://127.0.0.1:9222'
  if(app){
    adb('install -r downloads/Jirani-test.apk'); say(adb('shell dumpsys package com.android.webview | grep versionName | head -1')); adb('logcat -c')
    adb(`shell am start -W -n ${PKG}/.MainActivity`); await sleep(15000); await shot('start')
    say(adb('logcat -d').split('\n').filter(l=>/chromium|Capacitor.Console/i.test(l)).slice(-12).map(l=>l.slice(0,240)).join('\n'))
    const pid=adb('shell pidof '+PKG); adb(`forward tcp:9222 localabstract:webview_devtools_remote_${pid}`)
  }
  let list; for(let i=0;i<20&&!list?.length;i++){list=await fetch(base+'/json').then(r=>r.json()).catch(()=>null);await sleep(1000)}
  const page=list.find(p=>p.type==='page'); ws=new WebSocket(page.webSocketDebuggerUrl); await new Promise((r,j)=>{ws.onopen=r;ws.onerror=()=>j(new Error('devtools refused'))})
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){const w=wait.get(d.id);if(!w)return;wait.delete(d.id);d.error?w.no(new Error(d.error.message)):w.ok(d.result)}else if(d.method==='Runtime.exceptionThrown')say('PAGE ERROR: '+(d.params.exceptionDetails.exception?.description??d.params.exceptionDetails.text).slice(0,900)+' @'+(d.params.exceptionDetails.url??'')+':'+d.params.exceptionDetails.columnNumber)
    else if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error')say('console: '+d.params.args.map(a=>a.value??a.description).join(' ').slice(0,200))}
  await send('Runtime.enable'); await send('Page.enable')
  if(!app){await send('Emulation.setDeviceMetricsOverride',{width:360,height:640,deviceScaleFactor:2,mobile:true});await send('Page.navigate',{url:'http://127.0.0.1:4173/'});await sleep(6000)}
  say('engine: '+await ev('navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]')); say('welcome: '+await text()); await shot('welcome')
  await tap('.role-shop'); await sleep(1500); await shot('shop'); await tap('.gate-actions .btn-primary'); await sleep(1500); await shot('sign-up'); say('sign-up: '+await text())
  await ev(`localStorage.removeItem('jirani-role');setTimeout(()=>location.reload(),50);1`); await sleep(app?12000:4000)
  await tap('button','Demo'); await sleep(1200); await shot('demo'); await tap('.role-customer'); await sleep(3000); await shot('home'); say('demo home: '+await text())
  await tap('.shop-card'); await sleep(2000); await shot('shop-page')
  await ev(`(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/^Add/.test(x.getAttribute('aria-label')||x.textContent.trim()));b.slice(0,3).forEach(x=>x.click());return b.length})()`).then(x=>say('add buttons: '+x)); await sleep(1200); await shot('added')
  await tap('button','asket'); await sleep(1500); await shot('basket'); await tap('button','heckout'); await sleep(9000); await shot('checkout'); say('checkout: '+await text())
  await ev(`window.scrollTo(0,9999);document.querySelectorAll('*').forEach(e=>{if(e.scrollHeight>e.clientHeight+50)e.scrollTop=9999});1`); await sleep(1000); await shot('checkout-end')
  say('map drawn: '+await ev(`!!document.querySelector('canvas.maplibregl-canvas')`)+' map failed note: '+await ev(`!!document.querySelector('.map-failed')`))
}
main().catch(e=>say('STOPPED: '+e.message.split('\n')[0])).finally(()=>process.exit(0))
