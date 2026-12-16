const $=id=>document.getElementById(id), {features,Detector}=MichiDSP, detector=new Detector();
const states={DORMIDA:['Silencio','Dormilona','Zzz','dormido','Maybis descansa.'],ATENTA:['Voz','Atenta','✧','atento','Maybis te está escuchando.'],BAILARINA:['Música','Bailarina','♫','bailarin','Maybis se mueve con la música.'],EMOCIONADA:['Palmada','Emocionada','✦','emocionado','Maybis reacciona a la palmada.'],FELIZ:['Maybis, Maybis','Feliz','♡','feliz','Maybis reconoce la llamada.']};
let state='',running=false,context,stream,node,ring,write=0,filled=0,fs=48000,timer,noise=[],calEnd=0,train=null,trial=null,logs=[],results=[],preview=false,recognition=null,speechOn=false,callUntil=0,callPendingUntil=0,lastF=null,assets={},bg={},generation=0;
try{const saved=JSON.parse(localStorage.getItem('maybis-training-v2')||'null');if(saved&&Array.isArray(saved.ATENTA)&&Array.isArray(saved.BAILARINA))detector.training=saved}catch{}
const stateContainer=$('states');for(const [k,v] of Object.entries(states)){const el=document.createElement('button');el.className='state-card';el.dataset.state=k;el.innerHTML='<span class="symbol">'+v[2]+'</span><b>'+v[1]+'</b><small>'+v[0]+'</small>';el.onclick=()=>{if(preview)show(k,'Vista previa manual');else $('message').textContent='Activa la vista previa para probar animaciones sin sonido.'};stateContainer.append(el)}
const keys={dormida:'DORMIDA',dormido:'DORMIDA',atenta:'ATENTA',atento:'ATENTA',bailarina:'BAILARINA',bailarin:'BAILARINA',emocionada:'EMOCIONADA',emocionado:'EMOCIONADA',feliz:'FELIZ'};
// Precarga sin ocultar el fotograma anterior. Solo cambia cuando la imagen nueva está lista.
const animationCache=new Map();
function loadAnimation(src){
 if(animationCache.has(src))return animationCache.get(src);
 const pending=new Promise((resolve,reject)=>{
  const img=new Image();
  img.alt='Maybis';
  img.onload=()=>{img.onload=null;img.onerror=null;resolve(img);};
  img.onerror=()=>{img.onload=null;img.onerror=null;reject(new Error(src));};
  img.src=src;
 });
 animationCache.set(src,pending);
 return pending;
}
function animationFor(k){
 const src=assets[k]||'animaciones/'+states[k][3]+'.gif';
 return loadAnimation(src).catch(err=>{
  const alias={DORMIDA:'dormida',ATENTA:'atenta',BAILARINA:'bailarina',EMOCIONADA:'emocionada'}[k];
  if(assets[k]||!alias)throw err;
  return loadAnimation('animaciones/'+alias+'.gif');
 });
}
function preloadAnimations(){
 for(const k of Object.keys(states))animationFor(k).catch(()=>{});
}
function setAsset(k){
 const token=++generation;
 // No mostrar el panel de importación durante una transición entre GIF válidos.
 if($('cat').hidden)$('assetHint').hidden=true;
 animationFor(k).then(img=>{
  if(token!==generation)return;
  const prior=$('cat');
  img.id='cat';img.hidden=false;
  if(prior!==img)prior.replaceWith(img);
  $('assetHint').hidden=true;
 }).catch(()=>{
  if(token!==generation)return;
  // Solo solicitar importación si no hay ninguna animación disponible.
  if($('cat').hidden)msg('Animación no disponible. Puedes cargar los GIF en Validación.');
  else msg('No se pudo cargar la animación de '+states[k][1]+'. Se conserva la imagen anterior.');
 });
}

function show(k,reason){if(k!==state){state=k;$('stage').dataset.state=k;setAsset(k);$('fx').innerHTML=['FELIZ','BAILARINA','EMOCIONADA'].includes(k)?'<span>'+states[k][2]+'</span>':'';document.querySelectorAll('.state-card').forEach(b=>b.classList.toggle('on',b.dataset.state===k));$('stage').style.backgroundImage=bg[k==='DORMIDA'?'noche':'normal']?'url("'+bg[k==='DORMIDA'?'noche':'normal']+'")':''}$('state').textContent=states[k][1];$('source').textContent=reason;$('reaction').textContent=states[k][1];$('detail').textContent=states[k][4]}
$('pickAssets').onclick=()=>$('files').click();$('files').onchange=e=>{let n=0;for(const f of e.target.files){let base=f.name.toLowerCase().split('.')[0];if(keys[base]){assets[keys[base]]=URL.createObjectURL(f);n++}else if(['normal','noche'].includes(base)){bg[base]=URL.createObjectURL(f)}}$('message').textContent=n+' animaciones importadas. No se subieron a internet.';preloadAnimations();let old=state;state='';show(old||'DORMIDA','Animaciones cargadas')};
for(const name of ['normal','noche']){const i=new Image();i.onload=()=>{if(!bg[name])bg[name]='fondos/'+name+'.png';if(state){let old=state;state='';show(old,$('source').textContent)}};i.src='fondos/'+name+'.png'}
$('preview').onclick=()=>{preview=!preview;$('preview').textContent=preview?'Salir de vista previa':'Vista previa de animaciones';if(!preview)show(detector.state,running?'Micrófono en vivo':'Sin señal');else show('DORMIDA','Vista previa manual')};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.view').forEach(x=>x.hidden=x.id!==b.dataset.tab);if(lastF)draw(lastF)});
function msg(s){$('message').textContent=s}
function trainStatus(){$('trainInfo').textContent='Ventanas guardadas: voz '+detector.training.ATENTA.length+' · música '+detector.training.BAILARINA.length}
trainStatus();
async function start(){try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Abre desde localhost o HTTPS.');stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});context=new AudioContext();await context.resume();fs=context.sampleRate;ring=new Float32Array(fs);node=context.createScriptProcessor(2048,1,1);let input=context.createMediaStreamSource(stream);let mute=context.createGain();mute.gain.value=0;input.connect(node);node.connect(mute);mute.connect(context.destination);node.onaudioprocess=e=>{const a=e.inputBuffer.getChannelData(0);for(const x of a){ring[write]=x;write=(write+1)%fs;filled=Math.min(fs,filled+1)}localCall.input(a)};running=true;detector.state='DORMIDA';detector.hold=0;detector.lastClap=-1e9;detector.votes=0;detector.candidate='';filled=0;write=0;$('mic').textContent='Detener micrófono';$('status').textContent='● Micrófono activo';msg('Guarda silencio y calibra el micrófono antes de probar.');timer=setInterval(tick,200)}catch(e){msg('No se pudo abrir el micrófono: '+e.message)}}
async function stop(){running=false;localCall.resetInput();clearInterval(timer);if(node)node.disconnect();if(stream)stream.getTracks().forEach(t=>t.stop());if(context)await context.close();if(recognition&&speechOn){speechOn=false;recognition.stop();$('speech').textContent='Activar «Maybis, Maybis»'}calEnd=0;train=null;trial=null;callUntil=0;callPendingUntil=0;$('status').textContent='● Micrófono apagado';$('mic').textContent='Activar micrófono';$('source').textContent='Sin señal';$('meter').style.width='0%'}
$('mic').onclick=()=>running?stop():start();
function tick(){if(filled<fs)return;let x=new Float32Array(fs);x.set(ring.subarray(write));x.set(ring.subarray(0,write),fs-write);let now=performance.now(),f=features(x,fs,detector.u);lastF=f;if(calEnd){noise.push(f.rms);if(now>=calEnd){detector.u=Math.max(.0006,2.5*noise.sort((a,b)=>a-b)[Math.floor(noise.length/2)]);calEnd=0;msg('Silencio calibrado. Umbral: '+detector.u.toFixed(5))}}let k=detector.classify(f,now);if(now<callUntil&&k!=='EMOCIONADA')k='FELIZ';else if(now<callPendingUntil&&k==='BAILARINA')k='ATENTA';if(!preview)show(k,'Micrófono en vivo');$('rms').textContent=f.rms.toFixed(5);$('energy').textContent=f.energy.toFixed(3);$('threshold').textContent=detector.u.toFixed(5);$('meter').style.width=Math.min(100,Math.max(0,(20*Math.log10(f.rms+1e-9)+70)/70*100))+'%';draw(f);logs.push([new Date().toISOString(),k,f.rms,f.energy,f.centroid,f.activity]);if(logs.length>18000)logs.shift();
if(train&&now>=train.start){if(f.activity>.2&&k!=='EMOCIONADA')train.samples.push(f.vector);if(now>=train.end){detector.training[train.key].push(...train.samples);detector.training[train.key]=detector.training[train.key].slice(-150);try{localStorage.setItem('maybis-training-v2',JSON.stringify(detector.training))}catch{}msg('Grabación concluida: '+train.samples.length+' ventanas útiles.');train=null;trainStatus()}else $('trainInfo').textContent='Grabando… '+Math.ceil((train.end-now)/1000)+' s'}
if(trial&&now>=trial.start){trial.votes.push(k);$('testInfo').textContent='Ensayo en curso… '+Math.max(0,Math.ceil((trial.end-now)/1000))+' s';if(now>=trial.end){let counts={};for(let s of trial.votes)counts[s]=(counts[s]||0)+1;let detected=trial.expected==='EMOCIONADA'&&counts.EMOCIONADA>=2?'EMOCIONADA':Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0]||'SIN SEÑAL';results.push([trial.expected,detected,trial.expected===detected]);trial=null;renderTests();$('testInfo').textContent='Ensayo registrado. Puedes realizar otro.'}}}
$('noise').onclick=()=>{if(!running)return msg('Activa el micrófono primero.');if(train||trial)return msg('Espera al ensayo actual.');noise=[];calEnd=performance.now()+3000;msg('Guarda silencio durante 3 segundos…')};
document.querySelectorAll('[data-train]').forEach(b=>b.onclick=()=>{if(!running||train||trial||calEnd){$('trainInfo').textContent='Activa el micrófono o espera el proceso actual.';return}let start=performance.now()+1500;train={key:b.dataset.train,start,end:start+5000,samples:[]};$('trainInfo').textContent='Prepárate. Comienza en 1.5 segundos.'});
$('resetTrain').onclick=()=>{if(train)return;detector.training={ATENTA:[],BAILARINA:[]};localStorage.removeItem('maybis-training-v2');trainStatus()};
$('testButton').onclick=()=>{if(!running||trial||train||calEnd){$('testInfo').textContent='Activa el micrófono o espera el proceso actual.';return}let start=performance.now()+2000;trial={expected:$('expected').value,start,end:start+5000,votes:[]};$('testInfo').textContent='Prepárate. Comienza en 2 segundos.'};
function renderTests(){$('results').innerHTML=results.map(r=>'<tr><td>'+states[r[0]][0]+'</td><td>'+ (states[r[1]]?.[0]||r[1])+'</td><td class="'+(r[2]?'ok':'bad')+'">'+(r[2]?'Acierto':'Error')+'</td></tr>').join('');$('accuracy').textContent=results.length?Math.round(100*results.filter(r=>r[2]).length/results.length)+'% ('+results.filter(r=>r[2]).length+'/'+results.length+')':'—'}
$('clear').onclick=()=>{results=[];renderTests()};
// Detector de llamada: variantes de transcripción y ventana temporal.
function countMaybis(text){
 const t=String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return (t.match(/\b(?:maybis|mayvis|maybes|mayves|maibis|maivis|maibes|meibis|meivis|meibes|meibis|mavis|mabis|maves|mabes|maybe(?:['’]s|s)?|may\s+bis|may\s+vis|mai\s+bis|mei\s+bis)\b/g)||[]).length;
}
class MaybisCall {
 constructor(){this.parts=new Map();this.session=0;this.used=new Set();}
 newSession(){this.session++;}
 feed(event,now){
  // Una hipótesis provisional se sustituye por su versión definitiva, no se cuenta dos veces.
  for(const [key,p] of this.parts)if(now-p.at>6500){this.parts.delete(key);for(let j=1;j<=p.count;j++)this.used.delete(key+':'+j)}
  for(let i=event.resultIndex;i<event.results.length;i++){
   const result=event.results[i],key=this.session+':'+i;
   let best=result[0]?.transcript||'',count=countMaybis(best);
   // Las alternativas solo se usan cuando la principal no contiene ningún nombre.
   // Esto recupera transcripciones con errores sin sumar alternativas como nombres independientes.
   if(count===0)for(let a=1;a<Math.min(result.length,3);a++){
    const alt=result[a]?.transcript||'',n=countMaybis(alt);
    if(n>count){count=n;best=alt;}
   }
   const old=this.parts.get(key);
   if(!old||old.text!==best||old.count!==count)this.parts.set(key,{text:best,count,at:now});
  }
  // Quita hipótesis provisionales que el navegador haya retirado.
  for(const key of this.parts.keys())if(key.startsWith(this.session+':')&&Number(key.split(':')[1])>=event.results.length)this.parts.delete(key);
  let tokens=[];
  for(const [key,p] of this.parts)for(let n=1;n<=p.count;n++){let id=key+':'+n;if(!this.used.has(id))tokens.push(id);}
  if(tokens.length>=2){for(const id of tokens)this.used.add(id);return 'confirmed';}
  return tokens.length===1?'pending':'none';
 }
}
$('speech').onclick=()=>{
 if(!running)return msg('Activa el micrófono primero.');
 if(speechOn){speechOn=false;callUntil=0;callPendingUntil=0;recognition.stop();$('speech').textContent='Activar «Maybis, Maybis»';return;}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR)return msg('Este navegador no admite reconocimiento de voz. Prueba Chrome o Edge.');
 if(!confirm('El reconocimiento de palabras puede enviar audio al proveedor del navegador. ¿Activarlo?'))return;
 const rec=new SR(),call=new MaybisCall();recognition=rec;
 rec.lang='es-PE';rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=3;
 rec.onstart=()=>{call.newSession();if(speechOn&&recognition===rec)msg('Escuchando la llamada. Di “Maybis, Maybis”.');};
 rec.onresult=e=>{
  if(!speechOn||recognition!==rec||!running)return;
  const now=performance.now(),outcome=call.feed(e,now);
  if(outcome==='confirmed'){
   callUntil=now+5000;callPendingUntil=0;
   if(!preview&&detector.state!=='EMOCIONADA')show('FELIZ','Llamada reconocida');
   msg('¡Maybis reconoció su nombre! ♡');
  }else if(outcome==='pending'&&now>=callUntil){
   callPendingUntil=now+1800;
   msg('Nombre detectado una vez. Repite “Maybis”.');
  }
 };
 rec.onerror=e=>{
  if(recognition!==rec||!speechOn)return;
  if(e.error==='no-speech'||e.error==='aborted')return;
  speechOn=false;callUntil=0;callPendingUntil=0;
  $('speech').textContent='Activar «Maybis, Maybis»';msg('Reconocimiento de palabras: '+e.error);
 };
 rec.onend=()=>{if(speechOn&&recognition===rec&&running)setTimeout(()=>{
  if(speechOn&&recognition===rec&&running)try{rec.start();}catch(e){speechOn=false;$('speech').textContent='Activar «Maybis, Maybis»';msg('Vuelve a activar la llamada.');}
 },350);};
 try{speechOn=true;rec.start();$('speech').textContent='Desactivar llamada';msg('Di “Maybis, Maybis” de forma clara.');}
 catch(e){speechOn=false;$('speech').textContent='Activar «Maybis, Maybis»';msg(e.message);}
};


// Detector acústico local independiente: MFCC + DTW + ejemplos negativos.
// No cambia Detector.classify ni sus umbrales.
function localMFCC(raw,sr,noiseLevel){
 if(!raw||raw.length<sr*.65)return null;
 const rate=16000,ratio=sr/rate,n=Math.floor(raw.length/ratio),x=new Float32Array(n);
 for(let i=0;i<n;i++){let a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio)),v=0;for(let j=a;j<b&&j<raw.length;j++)v+=raw[j];x[i]=v/(b-a);}
 const N=400,H=240,frames=[],rs=[];
 for(let i=0;i+N<=n;i+=H){let sum=0;for(let j=0;j<N;j++)sum+=x[i+j]**2;rs.push(Math.sqrt(sum/N));}
 let peak=Math.max(...rs),gate=Math.max(noiseLevel*.8,peak*.09,.0004);
 const active=rs.map((v,i)=>v>gate?i:-1).filter(i=>i>=0);
 if(active.length<25)return null;
 const first=Math.max(0,active[0]-3),last=Math.min(rs.length-1,active.at(-1)+3);
 if((last-first)*H/rate<.65||(last-first)*H/rate>3.65)return null;
 const mel=f=>2595*Math.log10(1+f/700),hz=m=>700*(10**(m/2595)-1),lo=mel(100),hi=mel(7400),edges=Array.from({length:26},(_,i)=>hz(lo+(hi-lo)*i/25));
 for(let i=first;i<=last;i++){
  const a=new Float32Array(N);for(let j=0;j<N;j++){let k=i*H+j;a[j]=x[k]-.96*(x[k-1]||0);}
  const p=MichiDSP.fft(a,512),m=[];
  for(let j=0;j<24;j++){let sum=0;for(let k=0;k<p.length;k++){let f=k*rate/512,w=Math.max(0,Math.min((f-edges[j])/(edges[j+1]-edges[j]),(edges[j+2]-f)/(edges[j+2]-edges[j+1])));sum+=p[k]*w;}m.push(Math.log(sum+1e-10))}
  const row=[];for(let c=1;c<=12;c++)row.push(m.reduce((s,v,k)=>s+v*Math.cos(Math.PI*c*(k+.5)/24),0)*Math.sqrt(2/24)/6);frames.push(row);
 }
 // Partial cepstral mean normalisation retains spectral shape but reduces microphone variation.
 const avg=Array.from({length:12},(_,j)=>frames.reduce((s,r)=>s+r[j],0)/frames.length);
 const out=frames.map((r,i)=>r.map((v,j)=>v-.55*avg[j]).concat(r.map((v,j)=>(frames[Math.min(frames.length-1,i+2)][j]-frames[Math.max(0,i-2)][j])*.5)));
 // Fixed-length temporal representation; DTW additionally allows local timing variation.
 return Array.from({length:48},(_,i)=>{let t=i*(out.length-1)/47,a=Math.floor(t),b=Math.min(a+1,out.length-1);return out[a].map((v,j)=>v+(out[b][j]-v)*(t-a));});
}
function localDTW(a,b){
 const n=a.length,m=b.length;let prev=new Float64Array(m+1).fill(Infinity);prev[0]=0;
 for(let i=1;i<=n;i++){let row=new Float64Array(m+1).fill(Infinity);for(let j=Math.max(1,i-9);j<=Math.min(m,i+9);j++){let cost=0;for(let k=0;k<a[i-1].length;k++)cost+=(a[i-1][k]-b[j-1][k])**2;row[j]=Math.sqrt(cost/a[i-1].length)+Math.min(prev[j],row[j-1],prev[j-1]);}prev=row;}return prev[m]/n;
}
function localLimits(p,n){
 if(p.length<3||n.length<3)return null;
 const within=p.map((a,i)=>Math.min(...p.filter((_,j)=>j!==i).map(b=>localDTW(a,b))));
 const between=p.map(a=>Math.min(...n.map(b=>localDTW(a,b))));
 const maxIn=Math.max(...within),minOut=Math.min(...between);
 if(!(maxIn<minOut*.98))return {usable:false,maxIn,minOut};
 return {usable:true,maxIn,minOut,threshold:Math.min(maxIn*1.30,(maxIn+minOut)/2)};
}
function localMatches(z,p,n,limit){
 if(!z||!limit?.usable)return false;
 const a=Math.min(...p.map(t=>localDTW(z,t))),b=Math.min(...n.map(t=>localDTW(z,t)));
 return a<=limit.threshold&&a<b*.88;
}
const localCall={
 p:[],n:[],enabled:false,limit:null,record:null,pre:[],preSize:0,parts:[],samples:0,quiet:0,lastHit:0,
 resetInput(){this.record=null;this.parts=[];this.samples=0;this.quiet=0;this.pre=[];this.preSize=0;this.lastHit=0;this.update();},
 load(){try{let m=JSON.parse(localStorage.getItem('maybis-local-mfcc-v1')||'null');if(m&&Array.isArray(m.p)&&Array.isArray(m.n)){this.p=m.p;this.n=m.n;this.enabled=!!m.enabled;}}catch{}this.limit=localLimits(this.p,this.n);},
 save(){this.limit=localLimits(this.p,this.n);try{localStorage.setItem('maybis-local-mfcc-v1',JSON.stringify({p:this.p,n:this.n,enabled:this.enabled}));}catch{}this.update();},
 update(extra=''){const e=$('localStatus');if(!e)return;let info=this.limit?.usable?'Modelo entrenado. '+(this.enabled?'Detector local activado.':'Detector local apagado.'):this.limit?'Los ejemplos se parecen demasiado; graba ejemplos más variados.':'Necesitas al menos 3 de cada tipo.';e.textContent=extra||('Nombre: '+this.p.length+'/3 · Otros sonidos: '+this.n.length+'/3. '+info);$('localToggle').textContent=this.enabled?'Desactivar detector local':'Activar detector local';},
 begin(kind){
  if(!running)return this.update('Activa el micrófono primero.');
  if(this.record||train||trial||calEnd)return this.update('Espera a que termine el proceso actual.');
  if(this.p.length>=10&&kind==='p'||this.n.length>=10&&kind==='n')return this.update('Máximo de 10 ejemplos de cada tipo. Puedes reiniciar.');
  this.parts=[];this.samples=0;this.pre=[];this.preSize=0;this.quiet=0;
  this.record={kind,start:performance.now()+1800,parts:[],size:0};
  this.update('Prepárate (2 s). '+(kind==='p'?'Di “Maybis, Maybis” una vez.':'Habla normal o reproduce música; no digas su nombre.'));
 },
 join(parts,size){const a=new Float32Array(size);let p=0;for(const b of parts){let c=b.subarray(0,size-p);a.set(c,p);p+=c.length;if(p>=size)break;}return a;},
 input(raw){
  const now=performance.now(),a=Float32Array.from(raw),len=a.length;
  if(this.record){
   const r=this.record;if(now<r.start)return;
   if(r.size===0)this.update('GRABANDO AHORA (3.5 s). '+(r.kind==='p'?'Di Maybis, Maybis.':'Haz el sonido de contraste.'));
   r.parts.push(a);r.size+=len;
   if(r.size>=fs*3.5){this.record=null;const z=localMFCC(this.join(r.parts,r.size),fs,detector.u);if(!z){this.update('No se captó una frase útil. Repite con voz clara y sin hablar antes del aviso.');return;}this[r.kind].push(z);this.save();this.update();}
   return;
  }
  if(!this.enabled||!this.limit?.usable||now<this.lastHit+4500)return;
  let rms=Math.sqrt(a.reduce((s,v)=>s+v*v,0)/len);
  const active=rms>Math.max(detector.u*1.05,.0007);
  const keepPre=()=>{this.pre.push(a);this.preSize+=len;while(this.preSize>fs*.16&&this.pre.length>1)this.preSize-=this.pre.shift().length;};
  if(!this.samples){if(!active){keepPre();return;}this.parts=[...this.pre,a];this.samples=this.preSize+len;this.pre=[];this.preSize=0;this.quiet=0;return;}
  this.parts.push(a);this.samples+=len;this.quiet=active?0:this.quiet+len;
  if(this.quiet>=fs*.48||this.samples>=fs*3.8){
   const clip=this.join(this.parts,this.samples);this.parts=[];this.samples=0;this.quiet=0;this.pre=[];this.preSize=0;
   if(clip.length<fs*.65)return;const sampleRate=fs;
   setTimeout(()=>{if(!running||!this.enabled||this.record)return;const z=localMFCC(clip,sampleRate,detector.u);
   if(localMatches(z,this.p,this.n,this.limit)){this.lastHit=performance.now();callUntil=this.lastHit+5000;callPendingUntil=0;if(!preview&&detector.state!=='EMOCIONADA')show('FELIZ','Llamada acústica local');this.update('¡Nombre reconocido por tu modelo local! ♡');}},0);
  }
 }
};
localCall.load();
const localUI=document.createElement('div');
localUI.style.cssText='border-top:1px solid #dfd7e8;margin-top:18px;padding-top:15px';
localUI.innerHTML='<h3 style="font-size:15px;margin:0 0 6px">Entrenar nombre (local)</h3><p style="font-size:12px">Tres ejemplos diciendo Maybis, Maybis y tres de sonidos distintos. Los rasgos quedan en tu navegador.</p><button id="localPositive" class="secondary">Grabar Maybis, Maybis</button><button id="localNegative" class="secondary">Grabar otro sonido</button><button id="localToggle" class="secondary">Activar detector local</button><p id="localStatus" class="tiny"></p><button id="localReset" class="textbtn">Reiniciar modelo del nombre</button>';
$('message').after(localUI);
$('localPositive').onclick=()=>localCall.begin('p');
$('localNegative').onclick=()=>localCall.begin('n');
$('localToggle').onclick=()=>{if(localCall.record)return;if(!localCall.limit?.usable)return localCall.update('Completa 3 ejemplos de cada tipo y comprueba que el modelo sea válido.');localCall.enabled=!localCall.enabled;localCall.resetInput();localCall.save();};
$('localReset').onclick=()=>{if(!confirm('¿Reiniciar únicamente el entrenamiento del nombre?'))return;localCall.p=[];localCall.n=[];localCall.enabled=false;localCall.resetInput();localCall.save();};
localCall.update();
function download(name,rows){const b=new Blob([rows.map(r=>r.join(',')).join('\n')],{type:'text/csv;charset=utf-8'});let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('export').onclick=()=>download('mediciones_maybis.csv',[['fecha','estado','rms','energia','centroide_hz','actividad'],...logs]);$('exportTests').onclick=()=>download('ensayos_maybis.csv',[['esperado','detectado','acierto'],...results]);
function plot(id,values,min,max,left,right,threshold=null){let c=$(id);if(!c.offsetWidth)return;let d=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;c.width=w*d;c.height=h*d;let p=c.getContext('2d');p.scale(d,d);p.strokeStyle='#e5dfee';p.fillStyle='#82718e';p.font='10px system-ui';for(let j=0;j<=4;j++){let y=8+j*(h-28)/4;p.beginPath();p.moveTo(38,y);p.lineTo(w-8,y);p.stroke();p.fillText((max-(max-min)*j/4).toPrecision(2),0,y+3)}const xy=(i,v)=>[38+i/Math.max(1,values.length-1)*(w-46),8+(max-Math.max(min,Math.min(max,v)))/(max-min)*(h-28)];p.strokeStyle='#7952a2';p.lineWidth=1.3;p.beginPath();let stride=Math.max(1,Math.floor(values.length/(w*2)));for(let i=0;i<values.length;i+=stride){let [x,y]=xy(i,values[i]);i?p.lineTo(x,y):p.moveTo(x,y)}p.stroke();if(threshold!==null){p.strokeStyle='#ca7a8f';p.setLineDash([5,4]);let y=xy(0,threshold)[1];p.beginPath();p.moveTo(38,y);p.lineTo(w-8,y);p.stroke();p.setLineDash([])}p.fillText(left,38,h-3);p.textAlign='right';p.fillText(right,w-8,h-3)}
function draw(f){if($('lab').hidden)return;$('sampling').textContent='Frecuencia de muestreo: '+fs+' Hz · N = '+f.N+' · H = '+f.H+' · solapamiento ≈ 60%';$('metrics').innerHTML=[['RMS',f.rms.toFixed(5)],['Energía (1 s)',f.energy.toFixed(3)],['Centroide',f.centroid.toFixed(0)+' Hz'],['Actividad',(f.activity*100).toFixed(0)+'%']].map(([a,b])=>'<article><small>'+a+'</small><strong>'+b+'</strong></article>').join('');let max=Math.max(.02,f.peak*1.1);plot('wave',f.x,-max,max,'0 s','1 s');let s=f.spectrum.slice(0,Math.min(f.spectrum.length,Math.floor(8000*2048/fs)+1)),m=Math.max(...s,1e-12);plot('spectrum',s.map(v=>10*Math.log10(Math.max(v/m,1e-8))),-80,0,'0 Hz',Math.round((s.length-1)*fs/2048)+' Hz');plot('frames',f.R,0,Math.max(detector.u*2,...f.R)*1.1,'0 s','1 s',detector.u);plot('energies',f.E,0,Math.max(.00001,...f.E)*1.1,'0 s','1 s')}
preloadAnimations();
show('DORMIDA','Sin señal');
