// Claude Moon: mostra in una pagina sessioni vere di Claude Code. Solo su questo Mac.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {WebSocketServer} from 'ws';import pty from 'node-pty';
const qui=import.meta.dirname,dati=process.env.MOON_DATI||path.join(qui,'dati'),ricevuti=path.join(dati,'ricevuti'),PORTA=Number(process.env.PORTA||3160);
fs.mkdirSync(ricevuti,{recursive:true,mode:0o700});
// Una pagina che comanda un terminale va chiusa a chiave: serve la chiave, l'indirizzo giusto e la pagina giusta.
// L'app ne crea una nuova a ogni avvio; senza app (sviluppo e prove) sta in un file leggibile solo da te.
const IT=(process.env.MOON_LINGUA||process.env.LANG||'').startsWith('it'),T=(it,en)=>IT?it:en,fk=path.join(dati,'chiave');
if(!process.env.MOON_CHIAVE&&!fs.existsSync(fk))fs.writeFileSync(fk,crypto.randomBytes(32).toString('hex'),{mode:0o600});
const chiave=process.env.MOON_CHIAVE||fs.readFileSync(fk,'utf8').trim();delete process.env.MOON_CHIAVE;if(!/^[0-9a-f]{64}$/.test(chiave))throw Error('MOON_CHIAVE');
const HOST=`127.0.0.1:${PORTA}`,ORIG=`http://${HOST}`;
const uguale=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&crypto.timingSafeEqual(Buffer.from(x),Buffer.from(chiave));
// Se l'app si chiude male, il server non resta orfano.
if(process.env.MOON_APP){const padre=process.ppid,via=()=>{if(process.ppid===1||process.ppid!==padre)process.exit(0)};via();setInterval(via,2000).unref()}
const entra=r=>r.headers.host===HOST&&uguale((r.headers.cookie||'').match(/(?:^|; )moon=([0-9a-f]{64})/)?.[1]);
// Ambiente pulito, come una finestra nuova del Terminale.
const env={TERM:'xterm-256color',COLORTERM:'truecolor',TERM_PROGRAM:'claude-moon',LANG:process.env.LANG||'en_US.UTF-8'};
for(const k of['HOME','USER','LOGNAME','SHELL','TMPDIR','SSH_AUTH_SOCK'])if(process.env[k])env[k]=process.env[k];env.PATH='/usr/bin:/bin:/usr/sbin:/sbin';
// Le prove lavorano in una cartella loro (MOON_CASA), che l'elenco vero ignora.
const vera=os.homedir(),casa=process.env.MOON_CASA||vera,eseguiP=promisify(execFile);
// Ingresso chiuso subito: altrimenti Claude aspetta 3 secondi un testo che non arriva.
const esegui=(...a)=>{const p=eseguiP(...a);p.child.stdin?.end();return p};
// Una volta sola: il PATH vero dell'utente, poi Claude si chiama direttamente.
env.PATH=(await esegui('/bin/zsh',['-lic','printf "\\n@@%s" "$PATH"'],{env,cwd:casa,timeout:10000}).catch(()=>({stdout:''}))).stdout.split('@@').pop().trim()||process.env.PATH||env.PATH;
const claude=[...env.PATH.split(':'),path.join(vera,'.local/bin'),'/opt/homebrew/bin','/usr/local/bin'].filter(d=>path.isAbsolute(d)).map(d=>path.join(d,'claude')).find(f=>{try{fs.accessSync(f,fs.constants.X_OK);return fs.statSync(f).isFile()}catch{return false}});
if(!claude){console.error(T('Non trovo Claude Code. Installalo e accedi, poi riapri Claude Moon: https://code.claude.com','Claude Code not found. Install it and sign in, then reopen Claude Moon: https://code.claude.com'));process.exit(1)}
const eId=x=>typeof x==='string'&&/^[0-9a-f]{8}$/.test(x);
const eConv=x=>typeof x==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
// Le conversazioni della cartella di casa, le stesse che mostra /resume.
const ARCH=path.join(vera,'.claude/projects',casa.replace(/[^a-zA-Z0-9]/g,'-')),memo=new Map();
const testo=c=>typeof c==='string'?c:Array.isArray(c)?c.find(x=>x.type==='text')?.text||'':'';
async function titolo(f,st){const m=memo.get(f);if(m&&m.t===st.mtimeMs&&m.n===st.size)return m.v;
 const fh=await fs.promises.open(f);let v=null;
 try{const leggi=async(da,n)=>{const b=Buffer.alloc(n);const{bytesRead}=await fh.read(b,0,n,da);return b.toString('utf8',0,bytesRead).split('\n')};
  const N=524288,coda=await leggi(Math.max(0,st.size-N),Math.min(N,st.size)),testa=st.size>N?await leggi(0,N):coda;let mio,ai,primo,ultimo;
  for(const l of testa===coda?coda:[...testa,...coda]){if(!/"type":"(custom-title|ai-title|last-prompt|user)"/.test(l))continue;let d;try{d=JSON.parse(l)}catch{continue}
   if(d.type==='custom-title')mio=d.customTitle;else if(d.type==='ai-title')ai=d.aiTitle;else if(d.type==='last-prompt')ultimo=d.lastPrompt;
   else if(d.type==='user'&&!primo&&!d.isMeta&&!d.isSidechain){const t=testo(d.message?.content).trim();if(t&&!t.startsWith('<'))primo=t}}
  v=(mio||ai||primo||ultimo||'').replace(/\s+/g,' ').trim().slice(0,120)||null}finally{await fh.close()}
 memo.set(f,{t:st.mtimeMs,n:st.size,v});return v}
async function conversazioni(){const out=[];let nomi=[];try{nomi=await fs.promises.readdir(ARCH)}catch{}
 for(const n of nomi){const id=n.slice(0,-6);if(!n.endsWith('.jsonl')||!eConv(id))continue;const f=path.join(ARCH,n);
  try{const st=await fs.promises.stat(f),v=await titolo(f,st);if(v)out.push({id,nome:v,inizio:Math.round(st.mtimeMs),stato:'riprendi'})}catch{}}
 return out}
// Stima di quante righe occupa una conversazione, per la barra di scorrimento. Poi la pagina si corregge da sola.
async function righe(id,c){const s=(await attive()).find(s=>s.id===id);if(!s)return{righe:0};const f=path.join(vera,'.claude/projects',(s.cwd||casa).replace(/[^a-zA-Z0-9]/g,'-'),s.sessionId+'.jsonl');
 let b;try{const st=await fs.promises.stat(f),n=Math.min(st.size,3e7),h=await fs.promises.open(f);try{b=Buffer.alloc(n);await h.read(b,0,n,st.size-n)}finally{await h.close()}}catch{return{righe:0}}
 let tot=8;const alt=t=>t.split('\n').reduce((a,l)=>a+Math.max(1,Math.ceil(l.length/Math.max(20,c-4))),1);
 for(const l of b.toString('utf8').split('\n')){if(!l.startsWith('{')||!/"type":"(user|assistant|system)"/.test(l))continue;let d;try{d=JSON.parse(l)}catch{continue}
  if(d.subtype==='compact_boundary'){tot=8;continue}if(d.isMeta||d.isSidechain)continue;const m=d.message?.content;
  if(typeof m==='string')tot+=alt(m);else if(Array.isArray(m))for(const x of m)tot+=x.type==='text'?alt(x.text||''):x.type==='tool_use'?2:0}
 return{righe:tot}}
const diProva=d=>/\/prove\/casa$/.test(d||'');
let inCorso;// piu' pagine aperte condividono la stessa lettura
const attive=()=>esegui(claude,['agents','--json','--all'],{env,cwd:casa,maxBuffer:1e8,timeout:20000}).then(({stdout})=>JSON.parse(stdout).filter(s=>diProva(s.cwd)===diProva(casa)));
const lavori=()=>inCorso??=Promise.all([attive(),conversazioni()]).then(([a,c])=>{const usate=new Set(a.map(s=>s.sessionId));
 const per=new Map(c.map(x=>[x.id,x]));
 // Senza conversazione salvata e senza processo non si puo' riaprire: non serve mostrarla.
 return[...a.filter(s=>s.kind==='background'?eId(s.id)&&(s.pid||per.has(s.sessionId)):eConv(s.sessionId)).map(s=>{const x=per.get(s.sessionId),nome=s.name&&s.name!==s.id?s.name:x?.nome||'',inizio=x?.inizio||s.startedAt,nato=s.startedAt;
  return s.kind==='background'?{id:s.id,nome,inizio,nato,stato:statoDi(s,x)}:{id:s.sessionId,nome:nome||T('Senza nome','Untitled'),inizio,nato,stato:'terminale'}}),...c.filter(x=>!usate.has(x.id))]}).finally(()=>{inCorso=null});
const statoDi=(s,x)=>s.status==='busy'||s.state==='working'?'lavora':s.status==='waiting'?'aspetta':s.state==='blocked'?(x?'aspetta':'vuoto'):'finito';
async function riprendi(id){if(!eConv(id)||!fs.existsSync(path.join(ARCH,id+'.jsonl')))throw Error(T('Conversazione non trovata','Conversation not found'));
 if((await attive()).some(s=>s.sessionId===id))throw Error(T('Questa conversazione è già aperta','This conversation is already open'));return nuovo(['--resume',id])}
// Riprese e cancellazioni una alla volta: insieme si pesterebbero i piedi.
let fila=Promise.resolve();const inFila=g=>{const p=fila.then(g);fila=p.catch(()=>{});return p};
// Cancella = ferma la sessione e sposta la conversazione nel Cestino, da dove si recupera.
async function cancella(id){const a=await attive();let conv=id,arch=ARCH;
 if(eId(id)){const s=a.find(s=>s.kind==='background'&&s.id===id);if(!s)throw Error(T('Sessione non trovata','Session not found'));conv=s.sessionId;if(s.cwd)arch=path.join(vera,'.claude/projects',s.cwd.replace(/[^a-zA-Z0-9]/g,'-'));
  await esegui(claude,['rm',id],{env,cwd:casa,timeout:30000});
  const poi=await attive();if(poi.some(s=>s.id===id))throw Error(T('Claude non ha tolto la sessione','Claude did not remove the session'));
  if(poi.some(s=>s.sessionId===conv))throw Error(T('Tolta, ma la conversazione è aperta altrove: non l\'ho cestinata','Removed, but the conversation is open elsewhere, so it was not moved to the Trash'))}
 else if(!eConv(id)||a.some(s=>s.sessionId===id))throw Error(T('Conversazione aperta o non valida','Conversation is open or not valid'));
 if(eConv(conv))for(const f of[path.join(arch,conv+'.jsonl'),path.join(arch,conv)])if(fs.existsSync(f)){if(fs.existsSync('/usr/bin/trash'))await esegui('/usr/bin/trash',[f]);else await fs.promises.rename(f,path.join(vera,'.Trash',Date.now()+'-'+path.basename(f)))}
 return{fatto:true}}
const cita=p=>p.replace(/[^\p{L}\p{N}_./-]/gu,'\\$&');
async function nuovo(extra=[]){const r=await esegui(claude,['--bg',...extra],{env,cwd:casa,timeout:60000}).catch(e=>{if(/not trusted/i.test(e.stderr||''))throw Error(T(`Claude Code non conosce ancora questa cartella. Nel Terminale scrivi  cd ${cita(casa)} && claude  e accetta, poi riprova.`,`Claude Code does not trust this folder yet. In your terminal run  cd ${cita(casa)} && claude  and accept, then try again.`));throw e}),n=(r.stdout+r.stderr).match(/backgrounded\D+?([0-9a-f]{8})/)?.[1];
 if(!n)throw Error(T('Claude non ha creato la sessione: ','Claude did not create the session: ')+r.stdout+r.stderr);return n}
// Limiti d'uso scritti dalla riga di stato di ogni sessione. Una sessione ferma puo' riscrivere un valore vecchio:
// nella stessa finestra il consumo puo' solo salire, quindi vale il piu' alto; una finestra nuova riparte.
const fLim=path.join(dati,'limiti.json'),fCons=path.join(dati,'consumi.json');let cons={},visto=0;const bassi={};try{cons=JSON.parse(fs.readFileSync(fCons,'utf8'))}catch{}
function consumi(){try{const mt=fs.statSync(fLim).mtimeMs;if(mt!==visto){visto=mt;const j=JSON.parse(fs.readFileSync(fLim,'utf8')),l=j.rate_limits||j;let nuovo=false;
  for(const k of['five_hour','seven_day']){const n=l[k],v=cons[k];if(typeof n?.used_percentage!=='number')continue;const a=Number(n.resets_at)||0,b=v?.resets_at||0;
   if(!v||a>b+60||(Math.abs(a-b)<=60&&n.used_percentage>v.used_percentage)){cons[k]={used_percentage:n.used_percentage,resets_at:a};nuovo=true;bassi[k]=0}
   // Limite azzerato in anticipo o account cambiato: tre letture di fila molto piu' basse fanno fede.
   else if(v.used_percentage-n.used_percentage>=15){if((bassi[k]=(bassi[k]||0)+1)>=3){cons[k]={used_percentage:n.used_percentage,resets_at:a};nuovo=true;bassi[k]=0}}
   else bassi[k]=0}
  if(nuovo)fs.writeFileSync(fCons,JSON.stringify(cons))}}catch{}
 const ora=Date.now()/1000,q=v=>!v?null:v.resets_at&&v.resets_at<ora?{usato:0,riparte:null}:{usato:Math.round(v.used_percentage),riparte:v.resets_at||null};
 return{ore:q(cons.five_hour),settimana:q(cons.seven_day)}}
setInterval(consumi,1000).unref();
// Aggiornamenti: si guarda l'ultima versione pubblicata su GitHub e si installa solo se lo chiede l'utente col bottone.
const REPO='gmatt8/claude-moon',VERS=JSON.parse(fs.readFileSync(path.join(qui,'package.json'),'utf8')).version,numeri=v=>/^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(v||'')?.slice(1).map(Number);
const dopo=(a,b)=>{const x=numeri(a),y=numeri(b);if(!x||!y)return false;for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false};let nuova=null,guardata=0,aggiornando=null;
let cerco=null;const versione=()=>cerco??=leggiVersione().finally(()=>{cerco=null}); // richieste insieme aspettano la stessa risposta
async function leggiVersione(){if(process.env.MOON_APP&&Date.now()-guardata>6*3600e3){guardata=Date.now();try{const r=await fetch(`https://api.github.com/repos/${REPO}/releases/latest`,{headers:{'user-agent':'claude-moon',accept:'application/vnd.github+json'},signal:AbortSignal.timeout(8000)}),t=r.ok?(await r.json()).tag_name:null;nuova=dopo(t,VERS)?t:null}catch{guardata=Date.now()-5.5*3600e3}}return{attuale:VERS,nuova}}
const aggiorna=()=>aggiornando??=(async()=>{if(!nuova)throw Error(T('Nessun aggiornamento','No update available'));const d=fs.mkdtempSync(path.join(os.tmpdir(),'claude-moon-')),e={...env,MOON_NO_OPEN:'1'};
 try{await esegui('/usr/bin/git',['clone','--quiet','--depth','1','--branch',nuova,`https://github.com/${REPO}.git`,path.join(d,'c')],{env:e,timeout:120000});await esegui('/bin/zsh',['install.sh','--no-open'],{env:e,cwd:path.join(d,'c'),timeout:600000,maxBuffer:1e8});return{fatto:true}}
 catch(x){console.error(x);throw Error(T('Aggiornamento non riuscito, resta la versione di prima. ','Update failed, you still have the previous version. ')+String(x.stderr||x.message).trim().slice(-200))}
 finally{fs.rmSync(d,{recursive:true,force:true})}})().finally(()=>{aggiornando=null});
const tipi={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};
const moduli={'/x/xterm.js':'xterm/lib/xterm.js','/x/xterm.css':'xterm/css/xterm.css','/x/fit.js':'addon-fit/lib/addon-fit.js','/x/link.js':'addon-web-links/lib/addon-web-links.js'};
const srv=http.createServer((q,r)=>{try{gestisci(q,r)}catch(e){console.error(e.message);if(!r.headersSent)r.writeHead(400);r.end()}});
function gestisci(q,r){
 const u=new URL(q.url,ORIG),no=(c,t)=>{r.writeHead(c,{'content-type':'text/plain; charset=utf-8'});r.end(t)};
 if(q.headers.host!==HOST)return no(403,'Indirizzo non valido');
 // L'app controlla che qui ci sia davvero il suo server prima di mandare la chiave.
 if(u.pathname==='/ciao'&&/^[0-9A-Fa-f-]{36}$/.test(u.searchParams.get('n')||'')){r.writeHead(200,{'content-type':'text/plain'});return r.end(crypto.createHmac('sha256',chiave).update(u.searchParams.get('n')).digest('hex'))}
 if(u.pathname==='/entra'&&uguale(u.searchParams.get('chiave'))){r.writeHead(302,{location:'/','set-cookie':`moon=${chiave}; HttpOnly; SameSite=Strict; Path=/`,'referrer-policy':'no-referrer'});return r.end()}
 if(!entra(q))return no(403,T('Apri l\'app Claude Moon.','Open the Claude Moon app.'));
 if(q.method==='POST'&&u.pathname==='/file'){
  if(q.headers.origin!==ORIG)return no(403,'Pagina non valida');
  const nome=path.basename(u.searchParams.get('nome')||'file').normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu,'_').replace(/^\.+/,'_').slice(-120)||'file';
  const dir=fs.mkdtempSync(path.join(ricevuti,new Date().toISOString().slice(0,10)+'-')),dove=path.join(dir,nome),out=fs.createWriteStream(dove,{mode:0o600,flags:'wx'});
  let n=0;q.on('data',d=>{n+=d.length;if(n>500e6)q.destroy(Error('troppo grande'))});
  q.on('error',()=>{out.destroy();fs.rmSync(dir,{recursive:true,force:true})});out.on('error',()=>no(500,'File non salvato'));
  out.on('finish',()=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({percorso:dove}))});q.pipe(out);return}
 const json=f=>f.then(x=>{r.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});r.end(JSON.stringify(x))},e=>{console.error(e);no(500,String(e.message).slice(0,400))});
 const azioni={'/aggiorna':aggiorna,'/nuovo':()=>nuovo().then(id=>({id})),'/riprendi':()=>inFila(()=>riprendi(u.searchParams.get('id'))).then(id=>({id})),'/cancella':()=>inFila(()=>cancella(u.searchParams.get('id')))};
 if(q.method==='POST'&&Object.hasOwn(azioni,u.pathname)){if(q.headers.origin!==ORIG)return no(403,'Pagina non valida');return json(azioni[u.pathname]())}
 if(q.method!=='GET')return no(405,'No');
 if(u.pathname==='/consumi')return json(Promise.resolve(consumi()));
 if(u.pathname==='/righe'&&eId(u.searchParams.get('id')))return json(righe(u.searchParams.get('id'),dim(u.searchParams.get('c'),20,500)));
 if(u.pathname==='/versione')return json(versione());
 if(u.pathname==='/lavori')return json(lavori());
 const f=moduli[u.pathname]?path.join(qui,'node_modules/@xterm',moduli[u.pathname]):path.join(qui,'public',path.normalize(u.pathname==='/'?'/index.html':u.pathname));
 fs.readFile(f,(e,b)=>{if(e)return no(404,'404');if(f.endsWith('index.html'))b=b.toString().replace('lang="en"',`lang="${IT?'it':'en'}"`);r.writeHead(200,{'content-type':tipi[path.extname(f)]||'application/octet-stream','x-frame-options':'DENY','x-content-type-options':'nosniff','referrer-policy':'no-referrer','cache-control':'no-store',
  'content-security-policy':`default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://${HOST}; frame-ancestors 'none'`});r.end(b)})}
const wss=new WebSocketServer({noServer:true,maxPayload:20e6});
srv.on('upgrade',(q,s,h)=>{s.on('error',()=>{});if(!entra(q)||q.headers.origin!==ORIG||q.url!=='/terminale'){s.end('HTTP/1.1 403 Forbidden\r\n\r\n');return}wss.handleUpgrade(q,s,h,w=>collega(w))});
const dim=(v,a,b)=>Math.min(b,Math.max(a,v|0));
// Da qui non si esce: se Claude si stacca o passa all'elenco "claude agents", si rientra subito nella stessa sessione.
const ELENCO=/\x1b\][02];(?:\d+ [^\x07\x1b]* · )?claude agents(?:\x07|\x1b\\)/;
function collega(w){let t,id,c,r,chiuso=false,rientri=[];
 const manda=o=>{if(w.readyState===1)w.send(JSON.stringify(o))};
 function entra(){const mio=pty.spawn(claude,['attach',id],{name:'xterm-256color',cols:c,rows:r,cwd:casa,env}),nato=Date.now();t=mio;let coda='';
  const rientra=()=>{if(t!==mio||chiuso)return;t=null;const ora=Date.now();rientri=rientri.filter(x=>ora-x<10000);
   if(rientri.length>=6)return w.close(4000,'staccata');rientri.push(ora);try{mio.kill()}catch{}manda({t:'azzera'});setTimeout(()=>{if(!chiuso)entra()},150)};
  mio.onData(x=>{if(t!==mio)return;const v=coda+x;if(ELENCO.test(v))return rientra();coda=v.slice(-200);manda({t:'d',d:x})});
  mio.onExit(({exitCode})=>{if(t!==mio)return;if(exitCode!==0&&Date.now()-nato<8000){t=null;return w.close(4000,'staccata')}rientra()})}
 w.on('message',m=>{let d;try{d=JSON.parse(m)}catch{return}if(!d)return;
  if(d.t==='avvia'&&!id&&eId(d.id)){id=d.id;c=dim(d.c,20,500);r=dim(d.r,5,300);entra()}
  else if(d.t==='m'){c=dim(d.c,20,500);r=dim(d.r,5,300);t?.resize(c,r)}
  else if(d.t==='i'&&typeof d.d==='string')t?.write(d.d)});
 w.on('error',()=>{});
 // Chiudere la pagina stacca soltanto: la sessione continua in secondo piano.
 w.on('close',()=>{chiuso=true;t?.kill()})}
srv.on('error',e=>{console.error(e.code==='EADDRINUSE'?T(`La porta ${PORTA} è già occupata da un altro programma.`,`Port ${PORTA} is already used by another program.`):e);process.exit(1)});
srv.listen(PORTA,'127.0.0.1',()=>console.log(`Claude Moon: ${ORIG}`));
