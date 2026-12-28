const $=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e},stato=x=>{$('stato').textContent=x};
const apri=u=>{if(/^https?:/i.test(u))window.open(u,'_blank','noopener')},cita=p=>p.replace(/[^\p{L}\p{N}_./-]/gu,'\\$&');
const IT=document.documentElement.lang==='it',T=(it,en)=>IT?it:en,LOC=IT?'it-CH':navigator.language.startsWith('en')?navigator.language:'en-GB';
$('cerca').placeholder=T('Cerca','Search');$('cerca').setAttribute('aria-label',T('Cerca tra le conversazioni','Search conversations'));$('piu').title=T('Nuovo terminale','New terminal');$('piu').setAttribute('aria-label',$('piu').title);
$('vuoto').lastElementChild.textContent=T('Clicca una conversazione o premi +','Click a conversation or press +');$('posa').textContent=T('Lascia qui i file per darli a Claude','Drop files here to give them to Claude');
const QUANDO=new Intl.DateTimeFormat(LOC,{dateStyle:'medium',timeStyle:'short'}),ORA=new Intl.DateTimeFormat(LOC,{hour:'2-digit',minute:'2-digit'});
let elenco=[],riquadri=[],attivo=null;
const LIMITE=6;
const salva=()=>{localStorage.setItem('scelti',JSON.stringify(riquadri.map(r=>r.id)))},scelti=()=>{try{return JSON.parse(localStorage.getItem('scelti'))}catch{return null}};
// Colori del terminale. Con piu' chat aperte il carattere si riduce, altrimenti le righe sarebbero troppo corte.
const TEMA={background:'#262624',foreground:'#FAF9F5',cursor:'#D97757',cursorAccent:'#262624',selectionBackground:'#4A4843',black:'#3A3936',red:'#F0807A',green:'#8CC47C',yellow:'#E5BE6E',blue:'#7FB2EA',magenta:'#C9A0E0',cyan:'#7CC7C3',white:'#E8E6DC',
 brightBlack:'#A3A097',brightRed:'#FF9C95',brightGreen:'#A8DB99',brightYellow:'#F5D48C',brightBlue:'#A3CBF5',brightMagenta:'#DDBBF0',brightCyan:'#9DDEDA',brightWhite:'#FFFFFF'};
const corpo=()=>riquadri.length<2?22:riquadri.length===2?16:riquadri.length<5?14:12;
// Barra di scorrimento. A schermo pieno e' Claude a scorrere e non dice a che punto e': si parte sempre dal
// fondo o dalla cima e si contano le mezze pagine, che sono passi esatti. Cosi' lo stesso punto della barra porta sempre li'.
const SU='\x1b[5~',GIU='\x1b[6~',CIMA='\x1b[1;5H',FONDO='\x1b[1;5F';
class Barra{
 constructor(r){this.r=r;this.tot=0;this.off=0;this.vis=0;this.foto=[];this.box=el('div','barra');this.pollice=el('div');this.box.append(this.pollice);this.box.hidden=true;
  this.box.onpointerdown=e=>{if(e.button)return;e.preventDefault();this.box.setPointerCapture(e.pointerId);this.trascina=true;this.box.classList.add('presa');const p=this.pollice.getBoundingClientRect();this.presa=e.clientY>=p.top&&e.clientY<=p.bottom?e.clientY-p.top:p.height/2;this.segui(e)};
  this.box.onpointermove=e=>{if(this.trascina)this.segui(e)};this.box.onpointerup=this.box.onpointercancel=()=>{this.trascina=false;this.box.classList.remove('presa');clearTimeout(this.poi);this.poi=setTimeout(()=>this.leggi(),260);r.term.focus()};
  this.box.onwheel=e=>{e.preventDefault();this.r.manda({t:'i',d:`\x1b[<${e.deltaY<0?64:65};5;3M`})}}
 max(){return Math.max(0,this.tot-this.vis)}
 segui(e){const b=this.box.getBoundingClientRect(),h=this.pollice.offsetHeight,f=1-Math.min(1,Math.max(0,(e.clientY-b.top-this.presa)/Math.max(1,b.height-h)));this.meta=f;this.pollice.style.top=(1-f)*(b.height-h)+'px';
  if(!this.fr)this.fr=setTimeout(()=>{this.fr=0;const f=this.meta;f>.995?this.estremo(CIMA,this.max()):f<.005?this.estremo(FONDO,0):this.vai(f*this.max())},40)}
 estremo(k,o){if(this.ultimo===k)return;this.ultimo=k;this.off=o;this.manda(k)}
 manda(d){this.nostro=performance.now();this.r.manda({t:'i',d})}
 vai(o){const m=Math.max(1,this.vis>>1),M=this.max(),giu=o<=M/2,n=Math.min(1500,Math.round((giu?o:M-o)/m)),k=(giu?FONDO:CIMA)+(giu?SU:GIU).repeat(n);if(k===this.ultimo)return;this.ultimo=k;this.off=giu?n*m:M-n*m;this.manda(k)}
 // Tasti premuti dall'utente: la rotella si legge dallo schermo, le pagine si contano.
 nota(d){if(d===SU||d===GIU){this.off=Math.min(this.max(),Math.max(0,this.off+(d===SU?1:-1)*(this.vis>>1)));this.nostro=performance.now()}}
 stima(){if(this.chiesta&&performance.now()-this.chiesta<20000)return;this.chiesta=performance.now();const id=this.r.id;if(!/^[0-9a-f]{8}$/.test(id))return;
  fetch('/righe?id='+id+'&c='+this.r.term.cols).then(x=>x.json()).then(({righe})=>{if(righe&&!this.certo&&!this.trascina){this.tot=Math.max(righe,this.off+this.vis);this.disegna()}}).catch(()=>{})}
 leggi(){const t=this.r.term,b=t.buffer.active,R=Array.from({length:t.rows},(_,i)=>b.getLine(b.viewportY+i)?.translateToString(true)||'');let f=-1;for(let i=t.rows-1;i>2;i--)if(/^─{12}/.test(R[i])){f=i;if(/^[❯>!]/.test(R[i+1]||''))break}
  if(f<4){this.box.hidden=true;return}this.vis=f-2;this.stima();
  const foto=R.slice(1,f-2),su=R.slice(0,f).some(x=>/Jump to bottom|\d+ new messages?/.test(x)),cima=R.slice(0,5).some(x=>/Claude Code v\d/.test(x));
  // Finche' ci muoviamo noi lo schermo e' in ritardo: ci si riallinea quando si ferma.
  const fresco=performance.now()-(this.nostro||0);if(this.trascina||fresco<180){this.foto=foto;clearTimeout(this.poi);if(!this.trascina)this.poi=setTimeout(()=>this.leggi(),200-fresco);return}
  if(this.foto.length===foto.length){let best=0,q=0;for(let d=1-foto.length;d<foto.length;d++){let n=0;for(let i=0;i<foto.length;i++){const a=this.foto[i];if(a&&a.length>3&&a===foto[i+d])n++}if(n>q||n===q&&Math.abs(d)<Math.abs(best)){q=n;best=d}}if(q>1&&su)this.off+=best}
  if(!su){if(this.daCima&&this.off>2&&this.ultimo!==FONDO){this.tot=Math.max(this.vis,this.tot-this.off);this.certo=true}this.off=0;this.daCima=false}
  else{this.off=Math.max(1,this.off);if(cima){if(this.ultimo!==CIMA&&!this.daCima){this.tot=this.off+this.vis;this.certo=true}this.off=this.max();this.daCima=true}else if(this.off>=this.max())this.tot=this.off+this.vis*2}
  this.ultimo=null;
  this.foto=foto;if(!this.trascina)this.disegna()}
 disegna(){const m=this.max();this.box.hidden=m<2&&this.off===0;if(this.box.hidden)return;const H=this.box.clientHeight,h=Math.max(40,H*this.vis/Math.max(this.tot,1));this.pollice.style.height=h+'px';this.pollice.style.top=(H-h)*(1-Math.min(1,this.off/Math.max(1,m)))+'px'}}
// Sposta le chat prendendole dalla barra col nome. I posti sono fissi e si usa l'ordine CSS: i terminali non si staccano mai
// dalla pagina e si ridimensionano una volta sola, quando lasci.
let inMano=null;
function prendi(r,e){if(e.button||e.target.closest('button')||riquadri.length<2)return;const x0=e.clientX,y0=e.clientY,testa=e.currentTarget;let posti,prima,base,x=x0,y=y0,fr=0;
 const fermo=matchMedia('(prefers-reduced-motion: reduce)').matches,qui=b=>({left:b.offsetLeft,top:b.offsetTop,width:b.offsetWidth,height:b.offsetHeight}),origine=()=>$('campo').getBoundingClientRect(),campo=()=>({x:origine().left-$('campo').offsetLeft,y:origine().top-$('campo').offsetTop});
 const metti=()=>{const b=r.box;b.style.transform=`translate(${base.left+x-x0-b.offsetLeft}px,${base.top+y-y0-b.offsetTop}px)`};
 const passo=()=>{fr=0;if(!inMano)return;const o=campo(),i=posti.findIndex(p=>x-o.x>=p.left&&x-o.x<=p.left+p.width&&y-o.y>=p.top&&y-o.y<=p.top+p.height),da=riquadri.indexOf(r);
  if(i>=0&&i!==da)ordina(()=>{const a=riquadri[i];riquadri[i]=r;riquadri[da]=a});metti()};
 const ordina=f=>{const v=new Map(riquadri.map(q=>[q,q.box.getBoundingClientRect()]));f();griglia();for(const q of riquadri){if(q===r&&inMano)continue;const a=v.get(q),b=q.box.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(!fermo&&(dx||dy))q.box.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'})}};
 const muovi=e=>{x=e.clientX;y=e.clientY;if(!inMano){if(Math.hypot(x-x0,y-y0)<6)return;inMano=r;prima=[...riquadri];posti=riquadri.map(q=>qui(q.box));base=qui(r.box);testa.setPointerCapture(e.pointerId);r.box.classList.add('mossa')}if(!fr)fr=requestAnimationFrame(passo)};
 const fine=annulla=>{removeEventListener('pointermove',muovi);removeEventListener('pointerup',su);removeEventListener('pointercancel',no);removeEventListener('keydown',esc,true);if(!inMano)return;cancelAnimationFrame(fr);if(!annulla)passo();
  const a=r.box.getBoundingClientRect();if(annulla)ordina(()=>{riquadri=prima.filter(q=>riquadri.includes(q))});inMano=null;r.box.style.transform='';r.box.classList.remove('mossa');const b=r.box.getBoundingClientRect();
  if(!fermo)r.box.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`,zIndex:5},{transform:'none',zIndex:5}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});salva();for(const q of riquadri)q.misura();attiva(r);r.term.focus()};
 const su=()=>fine(false),no=()=>fine(true),esc=e=>{if(e.key==='Escape'&&inMano){e.preventDefault();e.stopPropagation();fine(true)}};
 addEventListener('pointermove',muovi);addEventListener('pointerup',su);addEventListener('pointercancel',no);addEventListener('keydown',esc,true)}
class Riquadro{
 constructor(id){this.id=id;this.box=el('section','riq');this.titolo=el('b');this.nota=el('span');this.btn=el('button','',T('Riapri','Reopen'));this.btn.hidden=true;this.btn.onclick=()=>this.collega();
  const h=el('header');const x=el('button','chiudi','×');x.title=T('Chiudi senza cancellare','Close without deleting');x.setAttribute('aria-label',x.title);x.onclick=()=>accendi(this.id);h.append(this.titolo,this.nota,this.btn,x);h.addEventListener('pointerdown',e=>prendi(this,e));this.dove=el('div','term');this.velo=el('div','velo');this.velo.append(el('span','luna'),this.velo.testo=el('span'));this.velo.hidden=true;this.coda=[];this.barra=new Barra(this);this.box.append(h,this.dove,this.barra.box,this.velo);$('campo').append(this.box);
  this.box.addEventListener('focusin',()=>attiva(this));h.addEventListener('mousedown',e=>{if(e.target.tagName!=='BUTTON'){e.preventDefault();this.term.focus()}});
  const t=this.term=new Terminal({fontFamily:'ui-monospace,"SF Mono",Menlo,monospace',fontSize:corpo(),fontWeight:600,fontWeightBold:800,lineHeight:1.15,cursorBlink:false,drawBoldTextInBrightColors:false,scrollback:0,macOptionClickForcesSelection:true,linkHandler:{activate:(e,u)=>apri(u)},theme:TEMA});
  this.fit=new FitAddon.FitAddon();t.loadAddon(this.fit);t.loadAddon(new WebLinksAddon.WebLinksAddon((e,u)=>apri(u)));t.open(this.dove);
  t.onData(d=>{this.barra.nota(d);this.scrivi(d)});t.onRender(()=>{clearTimeout(this.lt);this.lt=setTimeout(()=>this.barra.leggi(),30)});t.onResize(({cols,rows})=>this.manda({t:'m',c:cols,r:rows}));this.oss=new ResizeObserver(()=>this.misura());this.oss.observe(this.dove);
  // Tasti che Safari userebbe per sé, resi come nel Terminale.
  t.attachCustomKeyEventHandler(e=>{const usa=d=>{if(e.type==='keydown')this.scrivi(d);e.preventDefault();return false};
   if(e.key==='Enter'&&e.shiftKey)return usa('\x1b\r');
   if(e.metaKey&&!e.shiftKey&&!e.altKey&&!e.ctrlKey){if(e.key==='ArrowLeft')return usa('\x01');if(e.key==='ArrowRight')return usa('\x05');if(e.key==='Backspace')return usa('\x15')}return true})}
 morta(){const b=this.term.buffer.active;for(let i=0;i<b.length;i++)if(b.getLine(i)?.translateToString().includes("Couldn't wake"))return true;return false}
 misura(){if(!inMano&&this.dove.clientWidth>40&&this.dove.clientHeight>20)this.fit.fit()}
 // Copre il riquadro mentre Claude arriva. Quello che scrivi intanto non si perde.
 attendi(x){this.pronto=false;clearTimeout(this.tv);this.velo.testo.textContent=x;this.velo.hidden=false;this.velo.classList.remove('via-v')}
 arrivato(){if(this.pronto)return;this.pronto=true;this.velo.classList.add('via-v');this.tv=setTimeout(()=>{this.velo.hidden=true;for(const d of this.coda.splice(0))this.manda({t:'i',d})},180)}
 manda(o){if(this.ws?.readyState===1)this.ws.send(JSON.stringify(o))}
 scrivi(d){if(d!=='\x1a'&&!(d==='\x1b[D'&&this.inizio())){if(this.pronto&&!this.coda.length)this.manda({t:'i',d});else if(!d.startsWith('\x1b['))this.coda.push(d)}}
 // Cursore all'inizio della riga di scrittura: li' la freccia sinistra farebbe solo uscire dalla sessione.
 inizio(){const b=this.term.buffer.active,y=b.baseY+b.cursorY,x=k=>b.getLine(k)?.translateToString(true)||'';return b.cursorX<=2&&/^[❯>!]/.test(x(y))&&/^─/.test(x(y-1))}
 collega(){this.btn.hidden=true;this.box.classList.add('muto');this.nota.textContent='';if(!this.usato)this.attendi(T('Apro la conversazione','Opening conversation'));this.ws?.close();this.misura();let pulisci=true;const w=this.ws=new WebSocket(`ws://${location.host}/terminale`);
  w.onopen=()=>this.manda({t:'avvia',id:this.id,c:this.term.cols,r:this.term.rows});
  // La schermata vecchia resta finche' non arriva quella nuova: niente lampi neri.
  w.onmessage=m=>{if(w!==this.ws)return;const d=JSON.parse(m.data);if(d.t==='azzera'){pulisci=true;return}if(pulisci){pulisci=false;this.term.reset()}this.usato=true;this.nota.textContent='';this.term.write(d.d,()=>this.arrivato())};
  w.onclose=e=>{if(w!==this.ws)return;if(e.code===4000)this.arrivato();if(e.code!==4000)setTimeout(()=>{if(w===this.ws)this.collega()},2000);this.nota.textContent=e.code===4000?(this.morta()?T('Non si riapre, nessuna conversazione salvata','Cannot reopen, no saved conversation'):T('Staccato, continua in secondo piano','Detached, still running in the background')):T('Mi ricollego','Reconnecting');this.btn.hidden=false;disegna()}}
 chiudi(){const w=this.ws;this.ws=null;w?.close();this.oss.disconnect();this.term.dispose();this.box.remove()}}
function attiva(r){attivo=r;letto();localStorage.setItem('attuale',r?.id||'');disegna()}
function griglia(){$('campo').className='n'+riquadri.length;$('vuoto').hidden=riquadri.length>0;riquadri.forEach((r,i)=>{r.box.style.order=i;r.box.classList.toggle('primo',i===0)});for(const r of riquadri)if(r.term.options.fontSize!==corpo()){r.term.options.fontSize=corpo();r.misura()}}
// Gli ultimi terminali tolti dalla vista restano collegati: tornarci e' immediato.
const PRONTI=6,tenuti=new Map();
function parcheggia(r){r.box.remove();tenuti.delete(r.id);tenuti.set(r.id,r);for(const [k,x] of tenuti){if(tenuti.size<=PRONTI)break;if(x.inArrivo)continue;tenuti.delete(k);x.chiudi()}}
const pieno=()=>riquadri.length>=LIMITE&&(avviso(T(`Ne vedi al massimo ${LIMITE}. Togline prima una.`,`You can see up to ${LIMITE}. Close one first.`)),true);
function mostra(id,fuoco=true,attesa){let r=riquadri.find(x=>x.id===id);
 if(!r){const p=tenuti.get(id);tenuti.delete(id);r=p||new Riquadro(id);
  if(riquadri.length>=LIMITE){const v=riquadri.includes(attivo)?attivo:riquadri[0];v.box.replaceWith(r.box);riquadri[riquadri.indexOf(v)]=r;parcheggia(v)}else{riquadri.push(r);$('campo').append(r.box)}
  griglia();if(p)r.misura();else if(attesa){r.inArrivo=true;r.attendi(attesa)}else r.collega();if(fuoco)salva()}
 if(fuoco){attiva(r);r.term.focus()}else disegna();return r}
// Apre subito il riquadro e lo collega quando Claude ha dato il numero della sessione.
async function apriSubito(provvisorio,attesa,dove,nome){const gia=riquadri.find(r=>r.id===provvisorio)||tenuti.get(provvisorio);if(gia)return mostra(provvisorio);if(pieno())return;
 const r=mostra(provvisorio,true,attesa);r.nome=nome;disegna();
 try{const{id}=await chiama(dove,provvisorio),era=tenuti.delete(r.id),s=elenco.find(s=>s.id===provvisorio);r.id=id;r.inArrivo=false;
  if(s){s.id=id;s.stato='finito'}else elenco.unshift({id,nome:'',inizio:Date.now(),nato:Date.now(),stato:'vuoto'});
  if(era)tenuti.set(id,r);if(r===attivo)localStorage.setItem('attuale',id);salva();r.collega();disegna();aggiorna()}
 catch(e){r.inArrivo=false;tenuti.delete(r.id);if(riquadri.includes(r)){riquadri=riquadri.filter(x=>x!==r);if(r===attivo)attivo=riquadri[0]||null;griglia()}r.chiudi();avviso((dove==='/nuovo'?T('Terminale non aperto: ','Terminal not opened: '):T('Non ripresa: ','Not resumed: '))+e.message,20000)}}
// Aggiunge o toglie dalla vista. Toglierla non ferma la sessione.
function accendi(id){nota='';const r=riquadri.find(x=>x.id===id);
 if(!r){if(pieno())return;return apriId(id)}
 riquadri=riquadri.filter(x=>x!==r);parcheggia(r);griglia();salva();if(r===attivo){attiva(riquadri[0]||null);attivo?.term.focus()}else disegna()}
let nota='',timer;function avviso(x,ms=4000){nota=x;clearTimeout(timer);timer=setTimeout(()=>{nota='';disegna()},ms);disegna()}
const GR=[['aspetta',T('Tocca a te','Your turn')],['lavora',T('Claude sta lavorando','Claude is working')],['altre',T('Conversazioni','Conversations')]],gruppo=s=>leggere.has(s.id)?'aspetta':s.stato==='aspetta'||s.stato==='lavora'?s.stato:'altre',ordinati=()=>GR.flatMap(([k])=>elenco.filter(s=>gruppo(s)===k).sort((x,y)=>k==='altre'?(y.inizio||0)-(x.inizio||0):(y.nato||0)-(x.nato||0)));
// Una conversazione finita resta in "Tocca a te" finche' non la guardi.
let leggere=new Set(JSON.parse(localStorage.getItem('leggere')||'[]')),prima=null;
const segna=()=>localStorage.setItem('leggere',JSON.stringify([...leggere])),letto=()=>{if(attivo&&document.hasFocus()&&leggere.delete(attivo.id))segna()};
const mac=window.webkit?.messageHandlers?.mac;
function novita(){const ora=new Map(elenco.map(s=>[s.id,s.stato]));
 if(prima)for(const s of elenco){if(prima.get(s.id)!=='lavora'||s.stato==='lavora')continue;const visto=s.id===attivo?.id&&document.hasFocus();
  if(s.stato==='finito'&&!visto)leggere.add(s.id);if(!visto&&(s.stato==='finito'||s.stato==='aspetta'))mac?.postMessage({tipo:'notifica',id:s.id,titolo:nomeDi(s),testo:s.stato==='finito'?T('Ha finito','Finished'):T('Ha bisogno di te','Needs you')})}
 for(const id of leggere)if(ora.get(id)!=='finito')leggere.delete(id);segna();prima=ora}
const nomeDi=s=>s?.nome||T('Nuovo terminale','New terminal')+(s?.nato?', '+ORA.format(s.nato):'');
window.apriId=id=>{const s=elenco.find(s=>s.id===id);if(s)apriVoce(s)};
window.prossima=()=>{const a=elenco.filter(s=>gruppo(s)==='aspetta').sort((x,y)=>(x.inizio||0)-(y.inizio||0)),i=a.findIndex(s=>s.id===attivo?.id),s=a.length&&a[(i+1)%a.length];if(!s||s.id===attivo?.id)return avviso(s?T('Nessun\'altra conversazione ti aspetta','No other conversation is waiting'):T('Nessuna conversazione ti aspetta','No conversation is waiting'));mostra(s.id)};
window.cerca=()=>{$('cerca').focus();$('cerca').select()};
let daCancellare=null,firma='';
async function chiama(dove,id){const r=await fetch(dove+'?id='+encodeURIComponent(id),{method:'POST'});if(!r.ok)throw Error(await r.text());return r.json()}
async function apriVoce(s){daCancellare=null;if(s.stato==='terminale')return avviso(T('È aperta nel Terminale. Premi ← lì, con la riga vuota, per portarla qui.','Open in your terminal. Press ← there on an empty line to bring it here.'),8000);
 if(s.stato!=='riprendi')return riquadri.some(r=>r.id===s.id)||!pieno()?mostra(s.id):null;return apriSubito(s.id,T('Riprendo la conversazione','Resuming conversation'),'/riprendi',s.nome)}
// Sparisce subito dall'elenco; se Claude non riesce a cancellarla, ritorna.
const tolte=new Set();
async function cancella(s){daCancellare=null;tolte.add(s.id);const r=riquadri.find(r=>r.id===s.id);if(r)accendi(s.id);const t=tenuti.get(s.id);if(t){tenuti.delete(s.id);t.chiudi()}elenco=elenco.filter(x=>x.id!==s.id);disegna();
 try{await chiama('/cancella',s.id);avviso(T('Spostata nel Cestino','Moved to the Trash'))}catch(e){tolte.delete(s.id);avviso(T('Non cancellata: ','Not deleted: ')+e.message,8000)}aggiorna()}
function voce(s){const v=el('div','voce '+gruppo(s)+([...riquadri,...tenuti.values()].some(r=>r.id===s.id&&r.inArrivo)?' arriva':'')+(leggere.has(s.id)?' nuova':'')+(riquadri.some(r=>r.id===s.id)?' scelta':''));
 if(daCancellare===s.id){v.className='voce sicuro';const si=el('button','si',T('Cancella','Delete')),no=el('button','annulla',T('Annulla','Cancel'));si.dataset.k='s'+s.id;no.dataset.k='a'+s.id;si.onclick=()=>cancella(s);no.onclick=()=>{daCancellare=null;disegna()};
  v.append(el('span','',(s.stato==='lavora'?T('Claude sta lavorando. Fermarla e cancellare “','Claude is working. Stop it and delete “'):T('Cancellare “','Delete “'))+nomeDi(s)+'”?'),si,no);return v}
 const b=el('button','nome',nomeDi(s));b.title=nomeDi(s)+(leggere.has(s.id)?'\n'+T('Ha finito, da leggere','Finished, unread'):'')+(s.inizio?'\n'+QUANDO.format(s.inizio):'');b.dataset.k='n'+s.id;b.setAttribute('aria-pressed',riquadri.some(r=>r.id===s.id));b.onclick=()=>riquadri.some(r=>r.id===s.id)?accendi(s.id):apriVoce(s);v.append(b);
 if(s.stato!=='terminale'){const x=el('button','via','×');x.dataset.k='x'+s.id;x.title=T('Cancella','Delete');x.setAttribute('aria-label',x.title+' '+nomeDi(s));x.onclick=()=>{daCancellare=s.id;disegna();document.querySelector('.annulla')?.focus()};v.append(x)}
 return v}
function disegna(){const L=$('lista'),q=$('cerca').value.trim().toLowerCase(),nuova=JSON.stringify([ordinati().map(s=>[s.id,s.nome,s.stato]),q,attivo?.id,riquadri.map(r=>r.id),daCancellare,[...leggere],riquadri.map(r=>!!r.inArrivo)]);
 if(nuova!==firma){firma=nuova;const su=L.scrollTop,f=L.contains(document.activeElement)&&document.activeElement.dataset.k;L.replaceChildren();
  for(const [k,t] of GR){const a=ordinati().filter(s=>gruppo(s)===k&&nomeDi(s).toLowerCase().includes(q));if(a.length)L.append(el('h2','',t),...a.map(voce))}
  if(q&&!L.children.length)L.append(el('h2','',T('Nessuna conversazione trovata','No conversations found')));
  if(f)for(const x of L.querySelectorAll('button'))if(x.dataset.k===f)x.focus();L.scrollTop=su}
for(const r of riquadri){const s=elenco.find(x=>x.id===r.id);r.titolo.textContent=s?nomeDi(s):r.nome||T('Nuovo terminale','New terminal');r.box.className='riq '+(s?.stato||'')+(r===attivo&&riquadri.length>1?' attivo':'')+(r===riquadri[0]?' primo':'')+(r===inMano?' mossa':'')+(r.btn.hidden?' muto':'')}
 const n=elenco.filter(s=>gruppo(s)==='aspetta').length;document.title=(n?`(${n}) `:'')+'Claude Moon';stato(nota||(!elenco.length?T('Premi + per aprire un terminale','Press + to open a terminal'):''))}
async function aggiorna(){try{const r=await fetch('/lavori');if(!r.ok)throw 0;elenco=(await r.json()).filter(s=>!tolte.has(s.id));novita();disegna()}catch{stato(T('Claude Moon non risponde. Chiudi e riapri l\'app.','Claude Moon is not responding. Quit and reopen the app.'))}}
async function consumi(){try{const c=await(await fetch('/consumi')).json(),B=$('consumi');B.replaceChildren();
 for(const [k,t] of [['ore',T('5 ore','5 hours')],['settimana',T('Settimana','Week')]]){const v=c[k],d=el('div','cons'+(v?.usato>=85?' alto':v?.usato>=60?' medio':''));d.append(el('span','',t));
  if(v){const b=el('i');b.style.setProperty('--p',Math.min(100,v.usato)+'%');d.append(b,el('b','',v.usato+'%'));if(v.riparte)d.append(el('small','',T('riparte ','resets ')+new Date(v.riparte*1000).toLocaleString(LOC,k==='ore'?{hour:'2-digit',minute:'2-digit'}:{weekday:'short',hour:'2-digit',minute:'2-digit'})))}
  else d.append(el('small','',T('dopo la prima risposta','after the first reply')));B.append(d)}}catch{}}
setInterval(()=>{if(!document.hidden)consumi()},2000);consumi();
// Compare solo quando su GitHub c'e' una versione piu' nuova.
async function versione(){try{const v=await(await fetch('/versione')).json(),b=$('agg');if(b.disabled)return;b.hidden=!v.nuova;b.textContent=T('Aggiorna','Update');b.title=v.nuova?`${v.attuale} → ${v.nuova.replace(/^v/,'')}`:''}catch{}}
$('agg').onclick=async()=>{const b=$('agg');b.disabled=true;b.textContent=T('Aggiorno, circa un minuto','Updating, about a minute');try{await chiama('/aggiorna','');b.textContent=T('Riapro','Reopening');mac?.postMessage('riavvia')}catch(e){b.disabled=false;b.textContent=T('Riprova','Try again');avviso(e.message,12000)}};
versione();setInterval(versione,1800e3);
async function giro(){await aggiorna();setTimeout(giro,4000)}
addEventListener('focus',()=>{letto();disegna()});
$('cerca').oninput=()=>disegna();
document.querySelector('aside').addEventListener('keydown',e=>{const voci=[...document.querySelectorAll('.nome')],c=e.target===$('cerca');
 if(e.key==='Escape'){e.preventDefault();if(daCancellare)daCancellare=null;else $('cerca').value='';disegna();attivo?.term.focus()}
 else if(e.key==='Enter'&&c){if(voci[0])apriId(voci[0].dataset.k.slice(1))}
 else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&(c||e.target.classList.contains('nome'))){e.preventDefault();const i=c?-1:voci.indexOf(e.target),n=i+(e.key==='ArrowDown'?1:-1);(n<0?$('cerca'):voci[n])?.focus()}});

let quanti=0;$('piu').onclick=()=>apriSubito('nuovo'+(++quanti),T('Preparo il terminale','Getting the terminal ready'),'/nuovo',T('Nuovo terminale','New terminal'));
async function consegna(files,r){if(!r)return avviso(T('Apri prima un terminale','Open a terminal first'));const p=[];let male='';
 for(const f of files){avviso(T('Copio ','Copying ')+(f.name||T('immagine','image')));try{const x=await fetch('/file?nome='+encodeURIComponent(f.name||'immagine.png'),{method:'POST',body:f});if(!x.ok)throw 0;p.push(cita((await x.json()).percorso))}catch{male=f.name||T('immagine','image')}}
 if(p.length)r.term.paste(' '+p.join(' ')+' ');r.term.focus();if(male)avviso(T('File non copiato: ','File not copied: ')+male+T('. Se è una cartella, scrivi il suo percorso.','. If it is a folder, type its path.'),8000)}
const sotto=e=>riquadri.find(r=>r.box.contains(e.target))||attivo;
addEventListener('paste',e=>{const f=[...e.clipboardData.files],x=e.clipboardData.getData('text/plain').trim();if(f.length&&(!x||f.some(y=>x.includes(y.name)))){e.preventDefault();e.stopImmediatePropagation();consegna(f,sotto(e))}},true);
// Chiamate dall'app: percorsi veri, senza copiare i file.
window.percorsi=(p,x,y)=>{const r=riquadri.find(r=>r.box.contains(document.elementFromPoint(x,y)))||attivo||riquadri[0];if(!r)return avviso(T('Apri prima un terminale','Open a terminal first'));r.term.paste(' '+p.map(cita).join(' ')+' ');r.term.focus()};
window.posa=v=>{$('posa').hidden=!v};
for(const x of [document.querySelector('h1'),$('cima')])x.onmousedown=e=>{if(e.button===0)mac?.postMessage(e.detail===2?'zoom':'sposta')};
let n=0;const conFile=e=>e.dataTransfer?.types.includes('Files');
addEventListener('dragenter',e=>{if(conFile(e)){n++;$('posa').hidden=false}});addEventListener('dragleave',e=>{if(conFile(e)&&--n<=0){n=0;$('posa').hidden=true}});addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();n=0;$('posa').hidden=true;if(e.dataTransfer.files.length)consegna([...e.dataTransfer.files],sotto(e))},true);
(async()=>{await aggiorna();const id=localStorage.getItem('attuale'),c=(scelti()||[id]).filter(x=>elenco.some(s=>s.id===x&&s.id.length===8)).slice(0,LIMITE);
 for(const x of c)mostra(x,false);griglia();const f=riquadri.find(r=>r.id===id)||riquadri[0];if(f){attiva(f);f.term.focus()}else disegna();setTimeout(giro,4000)})();
