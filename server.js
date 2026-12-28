// Claude Moon: shows real Claude Code sessions in a page. On this Mac only.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {WebSocketServer} from 'ws';import pty from 'node-pty';
const here=import.meta.dirname,data=process.env.MOON_DATA||path.join(here,'data'),received=path.join(data,'received'),PORT=Number(process.env.MOON_PORT||3160);
fs.mkdirSync(received,{recursive:true,mode:0o700});
// A page that controls a terminal must be locked: it takes the key, the right address and the right page.
// The app creates a new key at every start; without the app (development and tests) it lives in a file only you can read.
const keyFile=path.join(data,'key');
if(!process.env.MOON_KEY&&!fs.existsSync(keyFile))fs.writeFileSync(keyFile,crypto.randomBytes(32).toString('hex'),{mode:0o600});
const key=process.env.MOON_KEY||fs.readFileSync(keyFile,'utf8').trim();delete process.env.MOON_KEY;if(!/^[0-9a-f]{64}$/.test(key))throw Error('MOON_KEY');
const HOST=`127.0.0.1:${PORT}`,ORIGIN=`http://${HOST}`;
const sameKey=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&crypto.timingSafeEqual(Buffer.from(x),Buffer.from(key));
// If the app dies, the server does not stay behind.
if(process.env.MOON_APP){const parent=process.ppid,check=()=>{if(process.ppid===1||process.ppid!==parent)process.exit(0)};check();setInterval(check,2000).unref()}
const isAuthorized=r=>r.headers.host===HOST&&sameKey((r.headers.cookie||'').match(/(?:^|; )moon=([0-9a-f]{64})/)?.[1]);
// Clean environment, like a new terminal window.
const env={TERM:'xterm-256color',COLORTERM:'truecolor',TERM_PROGRAM:'claude-moon',LANG:process.env.LANG||'en_US.UTF-8'};
for(const k of['HOME','USER','LOGNAME','SHELL','TMPDIR','SSH_AUTH_SOCK'])if(process.env[k])env[k]=process.env[k];env.PATH='/usr/bin:/bin:/usr/sbin:/sbin';
// Tests work in a folder of their own, which the real list ignores.
const home=os.homedir(),folder=process.env.MOON_FOLDER||home,execP=promisify(execFile);
// Close stdin right away: otherwise Claude waits 3 seconds for input that never comes.
const run=(...a)=>{const p=execP(...a);p.child.stdin?.end();return p};
// Once only: the user's real PATH, then Claude is called directly.
env.PATH=(await run('/bin/zsh',['-lic','printf "\\n@@%s" "$PATH"'],{env,cwd:folder,timeout:10000}).catch(()=>({stdout:''}))).stdout.split('@@').pop().trim()||process.env.PATH||env.PATH;
const claude=[...env.PATH.split(':'),path.join(home,'.local/bin'),'/opt/homebrew/bin','/usr/local/bin'].filter(d=>path.isAbsolute(d)).map(d=>path.join(d,'claude')).find(f=>{try{fs.accessSync(f,fs.constants.X_OK);return fs.statSync(f).isFile()}catch{return false}});
if(!claude){console.error('Claude Code not found. Install it and sign in, then reopen Claude Moon: https://code.claude.com');process.exit(1)}
const isId=x=>typeof x==='string'&&/^[0-9a-f]{8}$/.test(x);
const isConversation=x=>typeof x==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
// The conversations of the chosen folder, the same ones /resume shows.
const TRANSCRIPTS=path.join(home,'.claude/projects',folder.replace(/[^a-zA-Z0-9]/g,'-')),memo=new Map();
const textOf=c=>typeof c==='string'?c:Array.isArray(c)?c.find(x=>x.type==='text')?.text||'':'';
async function titleOf(f,st){const m=memo.get(f);if(m&&m.t===st.mtimeMs&&m.n===st.size)return m.v;
 const fh=await fs.promises.open(f);let v=null;
 try{const read=async(from,n)=>{const b=Buffer.alloc(n);const{bytesRead}=await fh.read(b,0,n,from);return b.toString('utf8',0,bytesRead).split('\n')};
  const N=524288,tail=await read(Math.max(0,st.size-N),Math.min(N,st.size)),head=st.size>N?await read(0,N):tail;let custom,ai,first,last;
  for(const l of head===tail?tail:[...head,...tail]){if(!/"type":"(custom-title|ai-title|last-prompt|user)"/.test(l))continue;let d;try{d=JSON.parse(l)}catch{continue}
   if(d.type==='custom-title')custom=d.customTitle;else if(d.type==='ai-title')ai=d.aiTitle;else if(d.type==='last-prompt')last=d.lastPrompt;
   else if(d.type==='user'&&!first&&!d.isMeta&&!d.isSidechain){const t=textOf(d.message?.content).trim();if(t&&!t.startsWith('<'))first=t}}
  v=(custom||ai||first||last||'').replace(/\s+/g,' ').trim().slice(0,120)||null}finally{await fh.close()}
 memo.set(f,{t:st.mtimeMs,n:st.size,v});return v}
async function conversations(){const out=[];let names=[];try{names=await fs.promises.readdir(TRANSCRIPTS)}catch{}
 for(const n of names){const id=n.slice(0,-6);if(!n.endsWith('.jsonl')||!isConversation(id))continue;const f=path.join(TRANSCRIPTS,n);
  try{const st=await fs.promises.stat(f),v=await titleOf(f,st);if(v)out.push({id,name:v,started:Math.round(st.mtimeMs),state:'resume'})}catch{}}
 return out}
// Estimates how many lines a conversation takes, for the scrollbar. The page then corrects itself.
async function lines(id,c){const s=(await active()).find(s=>s.id===id);if(!s)return{lines:0};const f=path.join(home,'.claude/projects',(s.cwd||folder).replace(/[^a-zA-Z0-9]/g,'-'),s.sessionId+'.jsonl');
 let b;try{const st=await fs.promises.stat(f),n=Math.min(st.size,3e7),h=await fs.promises.open(f);try{b=Buffer.alloc(n);await h.read(b,0,n,st.size-n)}finally{await h.close()}}catch{return{lines:0}}
 let total=8;const height=t=>t.split('\n').reduce((a,l)=>a+Math.max(1,Math.ceil(l.length/Math.max(20,c-4))),1);
 for(const l of b.toString('utf8').split('\n')){if(!l.startsWith('{')||!/"type":"(user|assistant|system)"/.test(l))continue;let d;try{d=JSON.parse(l)}catch{continue}
  if(d.subtype==='compact_boundary'){total=8;continue}if(d.isMeta||d.isSidechain)continue;const m=d.message?.content;
  if(typeof m==='string')total+=height(m);else if(Array.isArray(m))for(const x of m)total+=x.type==='text'?height(x.text||''):x.type==='tool_use'?2:0}
 return{lines:total}}
const isTest=d=>/\/\.cache\/claude-moon(-app)?\/tests$/.test(d||'');
let pending;// several open pages share the same read
const active=()=>run(claude,['agents','--json','--all'],{env,cwd:folder,maxBuffer:1e8,timeout:20000}).then(({stdout})=>JSON.parse(stdout).filter(s=>isTest(s.cwd)===isTest(folder)));
const sessions=()=>pending??=Promise.all([active(),conversations()]).then(([a,c])=>{const used=new Set(a.map(s=>s.sessionId));
 const per=new Map(c.map(x=>[x.id,x]));
 // With no saved conversation and no process it cannot be reopened, so there is no point in showing it.
 return[...a.filter(s=>s.kind==='background'?isId(s.id)&&(s.pid||per.has(s.sessionId)):isConversation(s.sessionId)).map(s=>{const x=per.get(s.sessionId),name=s.name&&s.name!==s.id?s.name:x?.name||'',started=x?.started||s.startedAt,created=s.startedAt;
  return s.kind==='background'?{id:s.id,name,started,created,state:stateOf(s,x)}:{id:s.sessionId,name:name||'Untitled',started,created,state:'terminal'}}),...c.filter(x=>!used.has(x.id))]}).finally(()=>{pending=null});
const stateOf=(s,x)=>s.status==='busy'||s.state==='working'?'working':s.status==='waiting'?'waiting':s.state==='blocked'?(x?'waiting':'empty'):'done';
async function resume(id){if(!isConversation(id)||!fs.existsSync(path.join(TRANSCRIPTS,id+'.jsonl')))throw Error('Conversation not found');
 if((await active()).some(s=>s.sessionId===id))throw Error('This conversation is already open');return create(['--resume',id])}
// Resume and delete one at a time: together they would get in each other's way.
let queue=Promise.resolve();const enqueue=g=>{const p=queue.then(g);queue=p.catch(()=>{});return p};
// Delete = stop the session and move the conversation to the Trash, where it can be recovered.
async function remove(id){const a=await active();let conversation=id,transcripts=TRANSCRIPTS;
 if(isId(id)){const s=a.find(s=>s.kind==='background'&&s.id===id);if(!s)throw Error('Session not found');conversation=s.sessionId;if(s.cwd)transcripts=path.join(home,'.claude/projects',s.cwd.replace(/[^a-zA-Z0-9]/g,'-'));
  await run(claude,['rm',id],{env,cwd:folder,timeout:30000});
  const later=await active();if(later.some(s=>s.id===id))throw Error('Claude did not remove the session');
  if(later.some(s=>s.sessionId===conversation))throw Error('Removed, but the conversation is open elsewhere, so it was not moved to the Trash')}
 else if(!isConversation(id)||a.some(s=>s.sessionId===id))throw Error('Conversation is open or not valid');
 if(isConversation(conversation))for(const f of[path.join(transcripts,conversation+'.jsonl'),path.join(transcripts,conversation)])if(fs.existsSync(f)){if(fs.existsSync('/usr/bin/trash'))await run('/usr/bin/trash',[f]);else await fs.promises.rename(f,path.join(home,'.Trash',Date.now()+'-'+path.basename(f)))}
 return{done:true}}
const quote=p=>p.replace(/[^\p{L}\p{N}_./-]/gu,'\\$&');
async function create(extra=[]){const r=await run(claude,['--bg',...extra],{env,cwd:folder,timeout:60000}).catch(e=>{if(/not trusted/i.test(e.stderr||''))throw Error(`Claude Code does not trust this folder yet. In your terminal run  cd ${quote(folder)} && claude  and accept, then try again.`);throw e}),n=(r.stdout+r.stderr).match(/backgrounded\D+?([0-9a-f]{8})/)?.[1];
 if(!n)throw Error('Claude did not create the session: '+r.stdout+r.stderr);return n}
// Usage limits written by each session's status line. An idle session may write an old value again:
// within the same window usage can only go up, so the highest value wins; a new window starts over.
const rawFile=path.join(data,'usage-raw.json'),usageFile=path.join(data,'usage.json');let saved={},seen=0;const lows={};try{saved=JSON.parse(fs.readFileSync(usageFile,'utf8'))}catch{}
function usage(){try{const mt=fs.statSync(rawFile).mtimeMs;if(mt!==seen){seen=mt;const j=JSON.parse(fs.readFileSync(rawFile,'utf8')),l=j.rate_limits||j;let changed=false;
  for(const k of['five_hour','seven_day']){const n=l[k],v=saved[k];if(typeof n?.used_percentage!=='number')continue;const a=Number(n.resets_at)||0,b=v?.resets_at||0;
   if(!v||a>b+60||(Math.abs(a-b)<=60&&n.used_percentage>v.used_percentage)){saved[k]={used_percentage:n.used_percentage,resets_at:a};changed=true;lows[k]=0}
   // Limit reset early or account changed: three much lower readings in a row are trusted.
   else if(v.used_percentage-n.used_percentage>=15){if((lows[k]=(lows[k]||0)+1)>=3){saved[k]={used_percentage:n.used_percentage,resets_at:a};changed=true;lows[k]=0}}
   else lows[k]=0}
  if(changed)fs.writeFileSync(usageFile,JSON.stringify(saved))}}catch{}
 const now=Date.now()/1000,q=v=>!v?null:v.resets_at&&v.resets_at<now?{used:0,resets:null}:{used:Math.round(v.used_percentage),resets:v.resets_at||null};
 return{hours:q(saved.five_hour),week:q(saved.seven_day)}}
setInterval(usage,1000).unref();
// Updates: look at the latest GitHub release and install it only when the user clicks the button.
const REPO='gmatt8/claude-moon',VERSION=JSON.parse(fs.readFileSync(path.join(here,'package.json'),'utf8')).version,parts=v=>/^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(v||'')?.slice(1).map(Number);
const isNewer=(a,b)=>{const x=parts(a),y=parts(b);if(!x||!y)return false;for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false};let latest=null,checkedAt=0,updating=null;
let checking=null;const version=()=>checking??=checkVersion().finally(()=>{checking=null}); // requests made together wait for the same answer
async function checkVersion(){if(process.env.MOON_APP&&Date.now()-checkedAt>6*3600e3){checkedAt=Date.now();try{const r=await fetch(`https://api.github.com/repos/${REPO}/releases/latest`,{headers:{'user-agent':'claude-moon',accept:'application/vnd.github+json'},signal:AbortSignal.timeout(8000)}),t=r.ok?(await r.json()).tag_name:null;latest=isNewer(t,VERSION)?t:null}catch{checkedAt=Date.now()-5.5*3600e3}}return{current:VERSION,latest}}
const update=()=>updating??=(async()=>{if(!latest)throw Error('No update available');const d=fs.mkdtempSync(path.join(os.tmpdir(),'claude-moon-')),e={...env,MOON_NO_OPEN:'1'};
 try{await run('/usr/bin/git',['clone','--quiet','--depth','1','--branch',latest,`https://github.com/${REPO}.git`,path.join(d,'c')],{env:e,timeout:120000});await run('/bin/zsh',['install.sh','--no-open'],{env:e,cwd:path.join(d,'c'),timeout:600000,maxBuffer:1e8});return{done:true}}
 catch(x){console.error(x);throw Error('Update failed, you still have the previous version. '+String(x.stderr||x.message).trim().slice(-200))}
 finally{fs.rmSync(d,{recursive:true,force:true})}})().finally(()=>{updating=null});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};
const modules={'/x/xterm.js':'xterm/lib/xterm.js','/x/xterm.css':'xterm/css/xterm.css','/x/fit.js':'addon-fit/lib/addon-fit.js','/x/link.js':'addon-web-links/lib/addon-web-links.js'};
const server=http.createServer((q,r)=>{try{handle(q,r)}catch(e){console.error(e.message);if(!r.headersSent)r.writeHead(400);r.end()}});
function handle(q,r){
 const u=new URL(q.url,ORIGIN),no=(c,t)=>{r.writeHead(c,{'content-type':'text/plain; charset=utf-8'});r.end(t)};
 if(q.headers.host!==HOST)return no(403,'Invalid address');
 // The app checks that its own server is really here before it sends the key.
 if(u.pathname==='/hello'&&/^[0-9A-Fa-f-]{36}$/.test(u.searchParams.get('n')||'')){r.writeHead(200,{'content-type':'text/plain'});return r.end(crypto.createHmac('sha256',key).update(u.searchParams.get('n')).digest('hex'))}
 if(u.pathname==='/enter'&&sameKey(u.searchParams.get('key'))){r.writeHead(302,{location:'/','set-cookie':`moon=${key}; HttpOnly; SameSite=Strict; Path=/`,'referrer-policy':'no-referrer'});return r.end()}
 if(!isAuthorized(q))return no(403,'Open the Claude Moon app.');
 if(q.method==='POST'&&u.pathname==='/file'){
  if(q.headers.origin!==ORIGIN)return no(403,'Invalid page');
  const name=path.basename(u.searchParams.get('name')||'file').normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu,'_').replace(/^\.+/,'_').slice(-120)||'file';
  const dir=fs.mkdtempSync(path.join(received,new Date().toISOString().slice(0,10)+'-')),target=path.join(dir,name),out=fs.createWriteStream(target,{mode:0o600,flags:'wx'});
  let n=0;q.on('data',d=>{n+=d.length;if(n>500e6)q.destroy(Error('too large'))});
  q.on('error',()=>{out.destroy();fs.rmSync(dir,{recursive:true,force:true})});out.on('error',()=>no(500,'File not saved'));
  out.on('finish',()=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({path:target}))});q.pipe(out);return}
 const json=f=>f.then(x=>{r.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});r.end(JSON.stringify(x))},e=>{console.error(e);no(500,String(e.message).slice(0,400))});
 const actions={'/update':update,'/create':()=>create().then(id=>({id})),'/resume':()=>enqueue(()=>resume(u.searchParams.get('id'))).then(id=>({id})),'/remove':()=>enqueue(()=>remove(u.searchParams.get('id')))};
 if(q.method==='POST'&&Object.hasOwn(actions,u.pathname)){if(q.headers.origin!==ORIGIN)return no(403,'Invalid page');return json(actions[u.pathname]())}
 if(q.method!=='GET')return no(405,'No');
 if(u.pathname==='/usage')return json(Promise.resolve(usage()));
 if(u.pathname==='/lines'&&isId(u.searchParams.get('id')))return json(lines(u.searchParams.get('id'),clamp(u.searchParams.get('c'),20,500)));
 if(u.pathname==='/version')return json(version());
 if(u.pathname==='/sessions')return json(sessions());
 const f=modules[u.pathname]?path.join(here,'node_modules/@xterm',modules[u.pathname]):path.join(here,'public',path.normalize(u.pathname==='/'?'/index.html':u.pathname));
 fs.readFile(f,(e,b)=>{if(e)return no(404,'404');r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','x-frame-options':'DENY','x-content-type-options':'nosniff','referrer-policy':'no-referrer','cache-control':'no-store',
  'content-security-policy':`default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://${HOST}; frame-ancestors 'none'`});r.end(b)})}
const wss=new WebSocketServer({noServer:true,maxPayload:20e6});
server.on('upgrade',(q,s,h)=>{s.on('error',()=>{});if(!isAuthorized(q)||q.headers.origin!==ORIGIN||q.url!=='/terminal'){s.end('HTTP/1.1 403 Forbidden\r\n\r\n');return}wss.handleUpgrade(q,s,h,w=>connect(w))});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v|0));
// There is no way out to a shell: if Claude detaches or opens the "claude agents" list, go straight back to the same session.
const AGENTS_VIEW=/\x1b\][02];(?:\d+ [^\x07\x1b]* · )?claude agents(?:\x07|\x1b\\)/;
function connect(w){let t,id,c,r,closed=false,retries=[];
 const send=o=>{if(w.readyState===1)w.send(JSON.stringify(o))};
 function attach(){const term=pty.spawn(claude,['attach',id],{name:'xterm-256color',cols:c,rows:r,cwd:folder,env}),created=Date.now();t=term;let tail='';
  const reattach=()=>{if(t!==term||closed)return;t=null;const now=Date.now();retries=retries.filter(x=>now-x<10000);
   if(retries.length>=6)return w.close(4000,'detached');retries.push(now);try{term.kill()}catch{}send({t:'reset'});setTimeout(()=>{if(!closed)attach()},150)};
  term.onData(x=>{if(t!==term)return;const v=tail+x;if(AGENTS_VIEW.test(v))return reattach();tail=v.slice(-200);send({t:'d',d:x})});
  term.onExit(({exitCode})=>{if(t!==term)return;if(exitCode!==0&&Date.now()-created<8000){t=null;return w.close(4000,'detached')}reattach()})}
 w.on('message',m=>{let d;try{d=JSON.parse(m)}catch{return}if(!d)return;
  if(d.t==='start'&&!id&&isId(d.id)){id=d.id;c=clamp(d.c,20,500);r=clamp(d.r,5,300);attach()}
  else if(d.t==='m'){c=clamp(d.c,20,500);r=clamp(d.r,5,300);t?.resize(c,r)}
  else if(d.t==='i'&&typeof d.d==='string')t?.write(d.d)});
 w.on('error',()=>{});
 // Closing the page only detaches: the session goes on in the background.
 w.on('close',()=>{closed=true;t?.kill()})}
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${PORT} is already used by another program.`:e);process.exit(1)});
server.listen(PORT,'127.0.0.1',()=>console.log(`Claude Moon: ${ORIGIN}`));
