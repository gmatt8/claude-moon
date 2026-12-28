const $=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e},setStatus=x=>{$('state').textContent=x};
const openLink=u=>{if(/^https?:/i.test(u))window.open(u,'_blank','noopener')},quote=p=>p.replace(/[^\p{L}\p{N}_./-]/gu,'\\$&');
const LOCALE=navigator.language.startsWith('en')?navigator.language:'en-GB';
$('search').placeholder='Search';$('search').setAttribute('aria-label','Search conversations');$('new').title='New terminal';$('new').setAttribute('aria-label',$('new').title);
$('empty').lastElementChild.textContent='Click a conversation or press +';$('dropHint').textContent='Drop files here to give them to Claude';
const DATE=new Intl.DateTimeFormat(LOCALE,{dateStyle:'medium',timeStyle:'short'}),TIME=new Intl.DateTimeFormat(LOCALE,{hour:'2-digit',minute:'2-digit'});
let list=[],panes=[],active=null;
const LIMIT=6;
const save=()=>{localStorage.setItem('savedPanes',JSON.stringify(panes.map(r=>r.id)))},savedPanes=()=>{try{return JSON.parse(localStorage.getItem('savedPanes'))}catch{return null}};
// Terminal colours. The text gets smaller as more conversations are open, or lines would be too short.
const THEME={background:'#262624',foreground:'#FAF9F5',cursor:'#D97757',cursorAccent:'#262624',selectionBackground:'#4A4843',black:'#3A3936',red:'#F0807A',green:'#8CC47C',yellow:'#E5BE6E',blue:'#7FB2EA',magenta:'#C9A0E0',cyan:'#7CC7C3',white:'#E8E6DC',
 brightBlack:'#A3A097',brightRed:'#FF9C95',brightGreen:'#A8DB99',brightYellow:'#F5D48C',brightBlue:'#A3CBF5',brightMagenta:'#DDBBF0',brightCyan:'#9DDEDA',brightWhite:'#FFFFFF'};
const textSize=()=>panes.length<2?22:panes.length===2?16:panes.length<5?14:12;
// Scrollbar. Claude scrolls by itself in full screen and does not say where it is: always start from the
// bottom or the top and count half pages, which are exact steps. The same point on the bar always leads to the same place.
const PAGE_UP='\x1b[5~',PAGE_DOWN='\x1b[6~',TOP='\x1b[1;5H',BOTTOM='\x1b[1;5F';
class Scrollbar{
 constructor(r){this.r=r;this.total=0;this.off=0;this.vis=0;this.shot=[];this.box=el('div','bar');this.thumb=el('div');this.box.append(this.thumb);this.box.hidden=true;
  this.box.onpointerdown=e=>{if(e.button)return;e.preventDefault();this.box.setPointerCapture(e.pointerId);this.dragging=true;this.box.classList.add('grip');const p=this.thumb.getBoundingClientRect();this.grip=e.clientY>=p.top&&e.clientY<=p.bottom?e.clientY-p.top:p.height/2;this.follow(e)};
  this.box.onpointermove=e=>{if(this.dragging)this.follow(e)};this.box.onpointerup=this.box.onpointercancel=()=>{this.dragging=false;this.box.classList.remove('grip');clearTimeout(this.later);this.later=setTimeout(()=>this.read(),260);r.term.focus()};
  this.box.onwheel=e=>{e.preventDefault();this.r.send({t:'i',d:`\x1b[<${e.deltaY<0?64:65};5;3M`})}}
 max(){return Math.max(0,this.total-this.vis)}
 follow(e){const b=this.box.getBoundingClientRect(),h=this.thumb.offsetHeight,f=1-Math.min(1,Math.max(0,(e.clientY-b.top-this.grip)/Math.max(1,b.height-h)));this.ratio=f;this.thumb.style.top=(1-f)*(b.height-h)+'px';
  if(!this.fr)this.fr=setTimeout(()=>{this.fr=0;const f=this.ratio;f>.995?this.jump(TOP,this.max()):f<.005?this.jump(BOTTOM,0):this.goTo(f*this.max())},40)}
 jump(k,o){if(this.lastSent===k)return;this.lastSent=k;this.off=o;this.send(k)}
 send(d){this.movedAt=performance.now();this.r.send({t:'i',d})}
 goTo(o){const m=Math.max(1,this.vis>>1),M=this.max(),down=o<=M/2,n=Math.min(1500,Math.round((down?o:M-o)/m)),k=(down?BOTTOM:TOP)+(down?PAGE_UP:PAGE_DOWN).repeat(n);if(k===this.lastSent)return;this.lastSent=k;this.off=down?n*m:M-n*m;this.send(k)}
 // Keys pressed by the user: the wheel is read from the screen, pages are counted.
 note(d){if(d===PAGE_UP||d===PAGE_DOWN){this.off=Math.min(this.max(),Math.max(0,this.off+(d===PAGE_UP?1:-1)*(this.vis>>1)));this.movedAt=performance.now()}}
 estimate(){if(this.askedAt&&performance.now()-this.askedAt<20000)return;this.askedAt=performance.now();const id=this.r.id;if(!/^[0-9a-f]{8}$/.test(id))return;
  fetch('/lines?id='+id+'&c='+this.r.term.cols).then(x=>x.json()).then(({lines})=>{if(lines&&!this.exact&&!this.dragging){this.total=Math.max(lines,this.off+this.vis);this.render()}}).catch(()=>{})}
 read(){const t=this.r.term,b=t.buffer.active,R=Array.from({length:t.rows},(_,i)=>b.getLine(b.viewportY+i)?.translateToString(true)||'');let f=-1;for(let i=t.rows-1;i>2;i--)if(/^─{12}/.test(R[i])){f=i;if(/^[❯>!]/.test(R[i+1]||''))break}
  if(f<4){this.box.hidden=true;return}this.vis=f-2;this.estimate();
  const shot=R.slice(1,f-2),up=R.slice(0,f).some(x=>/Jump to bottom|\d+ new messages?/.test(x)),atTop=R.slice(0,5).some(x=>/Claude Code v\d/.test(x));
  // While we are moving, the screen lags behind: realign once it stops.
  const recent=performance.now()-(this.movedAt||0);if(this.dragging||recent<180){this.shot=shot;clearTimeout(this.later);if(!this.dragging)this.later=setTimeout(()=>this.read(),200-recent);return}
  if(this.shot.length===shot.length){let best=0,q=0;for(let d=1-shot.length;d<shot.length;d++){let n=0;for(let i=0;i<shot.length;i++){const a=this.shot[i];if(a&&a.length>3&&a===shot[i+d])n++}if(n>q||n===q&&Math.abs(d)<Math.abs(best)){q=n;best=d}}if(q>1&&up)this.off+=best}
  if(!up){if(this.wasTop&&this.off>2&&this.lastSent!==BOTTOM){this.total=Math.max(this.vis,this.total-this.off);this.exact=true}this.off=0;this.wasTop=false}
  else{this.off=Math.max(1,this.off);if(atTop){if(this.lastSent!==TOP&&!this.wasTop){this.total=this.off+this.vis;this.exact=true}this.off=this.max();this.wasTop=true}else if(this.off>=this.max())this.total=this.off+this.vis*2}
  this.lastSent=null;
  this.shot=shot;if(!this.dragging)this.render()}
 render(){const m=this.max();this.box.hidden=m<2&&this.off===0;if(this.box.hidden)return;const H=this.box.clientHeight,h=Math.max(40,H*this.vis/Math.max(this.total,1));this.thumb.style.height=h+'px';this.thumb.style.top=(H-h)*(1-Math.min(1,this.off/Math.max(1,m)))+'px'}}
// Move conversations by their title bar. Slots are fixed and only the CSS order changes: terminals never leave
// the page and are resized once, when you let go.
let held=null;
function grab(r,e){if(e.button||e.target.closest('button')||panes.length<2)return;const x0=e.clientX,y0=e.clientY,handle=e.currentTarget;let slots,before,base,x=x0,y=y0,fr=0;
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches,rect=b=>({left:b.offsetLeft,top:b.offsetTop,width:b.offsetWidth,height:b.offsetHeight}),origin=()=>$('grid').getBoundingClientRect(),offset=()=>({x:origin().left-$('grid').offsetLeft,y:origin().top-$('grid').offsetTop});
 const place=()=>{const b=r.box;b.style.transform=`translate(${base.left+x-x0-b.offsetLeft}px,${base.top+y-y0-b.offsetTop}px)`};
 const step=()=>{fr=0;if(!held)return;const o=offset(),i=slots.findIndex(p=>x-o.x>=p.left&&x-o.x<=p.left+p.width&&y-o.y>=p.top&&y-o.y<=p.top+p.height),from=panes.indexOf(r);
  if(i>=0&&i!==from)reorder(()=>{const a=panes[i];panes[i]=r;panes[from]=a});place()};
 const reorder=f=>{const v=new Map(panes.map(q=>[q,q.box.getBoundingClientRect()]));f();layout();for(const q of panes){if(q===r&&held)continue;const a=v.get(q),b=q.box.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(!still&&(dx||dy))q.box.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'})}};
 const move=e=>{x=e.clientX;y=e.clientY;if(!held){if(Math.hypot(x-x0,y-y0)<6)return;held=r;before=[...panes];slots=panes.map(q=>rect(q.box));base=rect(r.box);handle.setPointerCapture(e.pointerId);r.box.classList.add('moving')}if(!fr)fr=requestAnimationFrame(step)};
 const finish=cancel=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',no);removeEventListener('keydown',esc,true);if(!held)return;cancelAnimationFrame(fr);if(!cancel)step();
  const a=r.box.getBoundingClientRect();if(cancel)reorder(()=>{panes=before.filter(q=>panes.includes(q))});held=null;r.box.style.transform='';r.box.classList.remove('moving');const b=r.box.getBoundingClientRect();
  if(!still)r.box.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`,zIndex:5},{transform:'none',zIndex:5}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});save();for(const q of panes)q.measure();activate(r);r.term.focus()};
 const up=()=>finish(false),no=()=>finish(true),esc=e=>{if(e.key==='Escape'&&held){e.preventDefault();e.stopPropagation();finish(true)}};
 addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',no);addEventListener('keydown',esc,true)}
class Pane{
 constructor(id){this.id=id;this.box=el('section','pane');this.title=el('b');this.note=el('span');this.btn=el('button','','Reopen');this.btn.hidden=true;this.btn.onclick=()=>this.connect();
  const h=el('header');const x=el('button','close','×');x.title='Close without deleting';x.setAttribute('aria-label',x.title);x.onclick=()=>toggle(this.id);h.append(this.title,this.note,this.btn,x);h.addEventListener('pointerdown',e=>grab(this,e));this.target=el('div','term');this.cover=el('div','cover');this.cover.append(el('span','moon'),this.cover.text=el('span'));this.cover.hidden=true;this.queue=[];this.bar=new Scrollbar(this);this.box.append(h,this.target,this.bar.box,this.cover);$('grid').append(this.box);
  this.box.addEventListener('focusin',()=>activate(this));h.addEventListener('mousedown',e=>{if(e.target.tagName!=='BUTTON'){e.preventDefault();this.term.focus()}});
  const t=this.term=new Terminal({fontFamily:'ui-monospace,"SF Mono",Menlo,monospace',fontSize:textSize(),fontWeight:600,fontWeightBold:800,lineHeight:1.15,cursorBlink:false,drawBoldTextInBrightColors:false,scrollback:0,macOptionClickForcesSelection:true,linkHandler:{activate:(e,u)=>openLink(u)},theme:THEME});
  this.fit=new FitAddon.FitAddon();t.loadAddon(this.fit);t.loadAddon(new WebLinksAddon.WebLinksAddon((e,u)=>openLink(u)));t.open(this.target);
  t.onData(d=>{this.bar.note(d);this.input(d)});t.onRender(()=>{clearTimeout(this.lt);this.lt=setTimeout(()=>this.bar.read(),30)});t.onResize(({cols,rows})=>this.send({t:'m',c:cols,r:rows}));this.observer=new ResizeObserver(()=>this.measure());this.observer.observe(this.target);
  // Keys that Safari would keep for itself, sent as a terminal would.
  t.attachCustomKeyEventHandler(e=>{const use=d=>{if(e.type==='keydown')this.input(d);e.preventDefault();return false};
   if(e.key==='Enter'&&e.shiftKey)return use('\x1b\r');
   if(e.metaKey&&!e.shiftKey&&!e.altKey&&!e.ctrlKey){if(e.key==='ArrowLeft')return use('\x01');if(e.key==='ArrowRight')return use('\x05');if(e.key==='Backspace')return use('\x15')}return true})}
 isDead(){const b=this.term.buffer.active;for(let i=0;i<b.length;i++)if(b.getLine(i)?.translateToString().includes("Couldn't wake"))return true;return false}
 measure(){if(!held&&this.target.clientWidth>40&&this.target.clientHeight>20)this.fit.fit()}
 // Covers the pane while Claude is loading. What you type meanwhile is not lost.
 wait(x){this.ready=false;clearTimeout(this.tv);this.cover.text.textContent=x;this.cover.hidden=false;this.cover.classList.remove('leaving')}
 arrived(){if(this.ready)return;this.ready=true;this.cover.classList.add('leaving');this.tv=setTimeout(()=>{this.cover.hidden=true;for(const d of this.queue.splice(0))this.send({t:'i',d})},180)}
 send(o){if(this.ws?.readyState===1)this.ws.send(JSON.stringify(o))}
 input(d){if(d!=='\x1a'&&!(d==='\x1b[D'&&this.atStart())){if(this.ready&&!this.queue.length)this.send({t:'i',d});else if(!d.startsWith('\x1b['))this.queue.push(d)}}
 // Cursor at the start of the input line: there, the left arrow would only leave the session.
 atStart(){const b=this.term.buffer.active,y=b.baseY+b.cursorY,x=k=>b.getLine(k)?.translateToString(true)||'';return b.cursorX<=2&&/^[❯>!]/.test(x(y))&&/^─/.test(x(y-1))}
 connect(){this.btn.hidden=true;this.box.classList.add('muted');this.note.textContent='';if(!this.used)this.wait('Opening conversation');this.ws?.close();this.measure();let clear=true;const w=this.ws=new WebSocket(`ws://${location.host}/terminal`);
  w.onopen=()=>this.send({t:'start',id:this.id,c:this.term.cols,r:this.term.rows});
  // The old screen stays until the new one arrives: no black flashes.
  w.onmessage=m=>{if(w!==this.ws)return;const d=JSON.parse(m.data);if(d.t==='reset'){clear=true;return}if(clear){clear=false;this.term.reset()}this.used=true;this.note.textContent='';this.term.write(d.d,()=>this.arrived())};
  w.onclose=e=>{if(w!==this.ws)return;if(e.code===4000)this.arrived();if(e.code!==4000)setTimeout(()=>{if(w===this.ws)this.connect()},2000);this.note.textContent=e.code===4000?(this.isDead()?'Cannot reopen, no saved conversation':'Detached, still running in the background'):'Reconnecting';this.btn.hidden=false;render()}}
 close(){const w=this.ws;this.ws=null;w?.close();this.observer.disconnect();this.term.dispose();this.box.remove()}}
function activate(r){active=r;markRead();localStorage.setItem('current',r?.id||'');render()}
function layout(){$('grid').className='n'+panes.length;$('empty').hidden=panes.length>0;panes.forEach((r,i)=>{r.box.style.order=i;r.box.classList.toggle('first',i===0)});for(const r of panes)if(r.term.options.fontSize!==textSize()){r.term.options.fontSize=textSize();r.measure()}}
// The last terminals taken out of view stay connected: going back to them is instant.
const PARK_LIMIT=6,parked=new Map();
function park(r){r.box.remove();parked.delete(r.id);parked.set(r.id,r);for(const [k,x] of parked){if(parked.size<=PARK_LIMIT)break;if(x.arriving)continue;parked.delete(k);x.close()}}
const isFull=()=>panes.length>=LIMIT&&(notify(`You can see up to ${LIMIT}. Close one first.`),true);
function show(id,focus=true,waitText){let r=panes.find(x=>x.id===id);
 if(!r){const p=parked.get(id);parked.delete(id);r=p||new Pane(id);
  if(panes.length>=LIMIT){const v=panes.includes(active)?active:panes[0];v.box.replaceWith(r.box);panes[panes.indexOf(v)]=r;park(v)}else{panes.push(r);$('grid').append(r.box)}
  layout();if(p)r.measure();else if(waitText){r.arriving=true;r.wait(waitText)}else r.connect();if(focus)save()}
 if(focus){activate(r);r.term.focus()}else render();return r}
// Opens the pane at once and connects it when Claude has given the session number.
async function openNow(tempId,waitText,target,name){const existing=panes.find(r=>r.id===tempId)||parked.get(tempId);if(existing)return show(tempId);if(isFull())return;
 const r=show(tempId,true,waitText);r.name=name;render();
 try{const{id}=await post(target,tempId),wasParked=parked.delete(r.id),s=list.find(s=>s.id===tempId);r.id=id;r.arriving=false;
  if(s){s.id=id;s.state='done'}else list.unshift({id,name:'',started:Date.now(),created:Date.now(),state:'empty'});
  if(wasParked)parked.set(id,r);if(r===active)localStorage.setItem('current',id);save();r.connect();render();refresh()}
 catch(e){r.arriving=false;parked.delete(r.id);if(panes.includes(r)){panes=panes.filter(x=>x!==r);if(r===active)active=panes[0]||null;layout()}r.close();notify((target==='/create'?'Terminal not opened: ':'Not resumed: ')+e.message,20000)}}
// Adds to or removes from view. Removing does not stop the session.
function toggle(id){note='';const r=panes.find(x=>x.id===id);
 if(!r){if(isFull())return;return openById(id)}
 panes=panes.filter(x=>x!==r);park(r);layout();save();if(r===active){activate(panes[0]||null);active?.term.focus()}else render()}
let note='',timer;function notify(x,ms=4000){note=x;clearTimeout(timer);timer=setTimeout(()=>{note='';render()},ms);render()}
const GROUPS=[['waiting','Your turn'],['working','Claude is working'],['others','Conversations']],groupOf=s=>unread.has(s.id)?'waiting':s.state==='waiting'||s.state==='working'?s.state:'others',sorted=()=>GROUPS.flatMap(([k])=>list.filter(s=>groupOf(s)===k).sort((x,y)=>k==='others'?(y.started||0)-(x.started||0):(y.created||0)-(x.created||0)));
// A finished conversation stays in "Your turn" until you look at it.
let unread=new Set(JSON.parse(localStorage.getItem('unread')||'[]')),before=null;
const saveUnread=()=>localStorage.setItem('unread',JSON.stringify([...unread])),markRead=()=>{if(active&&document.hasFocus()&&unread.delete(active.id))saveUnread()};
const mac=window.webkit?.messageHandlers?.mac;
function detectNews(){const now=new Map(list.map(s=>[s.id,s.state]));
 if(before)for(const s of list){if(before.get(s.id)!=='working'||s.state==='working')continue;const seen=s.id===active?.id&&document.hasFocus();
  if(s.state==='done'&&!seen)unread.add(s.id);if(!seen&&(s.state==='done'||s.state==='waiting'))mac?.postMessage({type:'notification',id:s.id,title:nameOf(s),text:s.state==='done'?'Finished':'Needs you'})}
 for(const id of unread)if(now.get(id)!=='done')unread.delete(id);saveUnread();before=now}
const nameOf=s=>s?.name||'New terminal'+(s?.created?', '+TIME.format(s.created):'');
window.openById=id=>{const s=list.find(s=>s.id===id);if(s)openItem(s)};
window.nextWaiting=()=>{const a=list.filter(s=>groupOf(s)==='waiting').sort((x,y)=>(x.started||0)-(y.started||0)),i=a.findIndex(s=>s.id===active?.id),s=a.length&&a[(i+1)%a.length];if(!s||s.id===active?.id)return notify(s?'No other conversation is waiting':'No conversation is waiting');show(s.id)};
window.search=()=>{$('search').focus();$('search').select()};
let confirming=null,signature='';
async function post(target,id){const r=await fetch(target+'?id='+encodeURIComponent(id),{method:'POST'});if(!r.ok)throw Error(await r.text());return r.json()}
async function openItem(s){confirming=null;if(s.state==='terminal')return notify('Open in your terminal. Press ← there on an empty line to bring it here.',8000);
 if(s.state!=='resume')return panes.some(r=>r.id===s.id)||!isFull()?show(s.id):null;return openNow(s.id,'Resuming conversation','/resume',s.name)}
// Disappears from the list at once; if Claude cannot delete it, it comes back.
const removed=new Set();
async function remove(s){confirming=null;removed.add(s.id);const r=panes.find(r=>r.id===s.id);if(r)toggle(s.id);const t=parked.get(s.id);if(t){parked.delete(s.id);t.close()}list=list.filter(x=>x.id!==s.id);render();
 try{await post('/remove',s.id);notify('Moved to the Trash')}catch(e){removed.delete(s.id);notify('Not deleted: '+e.message,8000)}refresh()}
function item(s){const v=el('div','item '+groupOf(s)+([...panes,...parked.values()].some(r=>r.id===s.id&&r.arriving)?' arriving':'')+(unread.has(s.id)?' unread':'')+(panes.some(r=>r.id===s.id)?' open':''));
 if(confirming===s.id){v.className='item confirm';const yes=el('button','yes','Delete'),no=el('button','cancel','Cancel');yes.dataset.k='s'+s.id;no.dataset.k='a'+s.id;yes.onclick=()=>remove(s);no.onclick=()=>{confirming=null;render()};
  v.append(el('span','',(s.state==='working'?'Claude is working. Stop it and delete “':'Delete “')+nameOf(s)+'”?'),yes,no);return v}
 const b=el('button','name',nameOf(s));b.title=nameOf(s)+(unread.has(s.id)?'\n'+'Finished, unread':'')+(s.started?'\n'+DATE.format(s.started):'');b.dataset.k='n'+s.id;b.setAttribute('aria-pressed',panes.some(r=>r.id===s.id));b.onclick=()=>panes.some(r=>r.id===s.id)?toggle(s.id):openItem(s);v.append(b);
 if(s.state!=='terminal'){const x=el('button','delete','×');x.dataset.k='x'+s.id;x.title='Delete';x.setAttribute('aria-label',x.title+' '+nameOf(s));x.onclick=()=>{confirming=s.id;render();document.querySelector('.cancel')?.focus()};v.append(x)}
 return v}
function render(){const L=$('list'),q=$('search').value.trim().toLowerCase(),nextSignature=JSON.stringify([sorted().map(s=>[s.id,s.name,s.state]),q,active?.id,panes.map(r=>r.id),confirming,[...unread],panes.map(r=>!!r.arriving)]);
 if(nextSignature!==signature){signature=nextSignature;const up=L.scrollTop,f=L.contains(document.activeElement)&&document.activeElement.dataset.k;L.replaceChildren();
  for(const [k,t] of GROUPS){const a=sorted().filter(s=>groupOf(s)===k&&nameOf(s).toLowerCase().includes(q));if(a.length)L.append(el('h2','',t),...a.map(item))}
  if(q&&!L.children.length)L.append(el('h2','','No conversations found'));
  if(f)for(const x of L.querySelectorAll('button'))if(x.dataset.k===f)x.focus();L.scrollTop=up}
for(const r of panes){const s=list.find(x=>x.id===r.id);r.title.textContent=s?nameOf(s):r.name||'New terminal';r.box.className='pane '+(s?.state||'')+(r===active&&panes.length>1?' active':'')+(r===panes[0]?' first':'')+(r===held?' moving':'')+(r.btn.hidden?' muted':'')}
 const n=list.filter(s=>groupOf(s)==='waiting').length;document.title=(n?`(${n}) `:'')+'Claude Moon';setStatus(note||(!list.length?'Press + to open a terminal':''))}
async function refresh(){try{const r=await fetch('/sessions');if(!r.ok)throw 0;list=(await r.json()).filter(s=>!removed.has(s.id));detectNews();render()}catch{setStatus('Claude Moon is not responding. Quit and reopen the app.')}}
async function usage(){try{const c=await(await fetch('/usage')).json(),B=$('usage');B.replaceChildren();
 for(const [k,t] of [['hours','5 hours'],['week','Week']]){const v=c[k],d=el('div','gauge'+(v?.used>=85?' high':v?.used>=60?' mid':''));d.append(el('span','',t));
  if(v){const b=el('i');b.style.setProperty('--p',Math.min(100,v.used)+'%');d.append(b,el('b','',v.used+'%'));if(v.resets)d.append(el('small','','resets '+new Date(v.resets*1000).toLocaleString(LOCALE,k==='hours'?{hour:'2-digit',minute:'2-digit'}:{weekday:'short',hour:'2-digit',minute:'2-digit'})))}
  else d.append(el('small','','after the first reply'));B.append(d)}}catch{}}
setInterval(()=>{if(!document.hidden)usage()},2000);usage();
// Shown only when GitHub has a newer version.
async function version(){try{const v=await(await fetch('/version')).json(),b=$('update');if(b.disabled)return;b.hidden=!v.latest;b.textContent='Update';b.title=v.latest?`${v.current} → ${v.latest.replace(/^v/,'')}`:''}catch{}}
$('update').onclick=async()=>{const b=$('update');b.disabled=true;b.textContent='Updating, about a minute';try{await post('/update','');b.textContent='Reopening';mac?.postMessage('relaunch')}catch(e){b.disabled=false;b.textContent='Try again';notify(e.message,12000)}};
version();setInterval(version,1800e3);
async function poll(){await refresh();setTimeout(poll,4000)}
addEventListener('focus',()=>{markRead();render()});
$('search').oninput=()=>render();
document.querySelector('aside').addEventListener('keydown',e=>{const items=[...document.querySelectorAll('.name')],c=e.target===$('search');
 if(e.key==='Escape'){e.preventDefault();if(confirming)confirming=null;else $('search').value='';render();active?.term.focus()}
 else if(e.key==='Enter'&&c){if(items[0])openById(items[0].dataset.k.slice(1))}
 else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&(c||e.target.classList.contains('name'))){e.preventDefault();const i=c?-1:items.indexOf(e.target),n=i+(e.key==='ArrowDown'?1:-1);(n<0?$('search'):items[n])?.focus()}});

let counter=0;$('new').onclick=()=>openNow('create'+(++counter),'Getting the terminal ready','/create','New terminal');
async function deliver(files,r){if(!r)return notify('Open a terminal first');const p=[];let failed='';
 for(const f of files){notify('Copying '+(f.name||'image'));try{const x=await fetch('/file?name='+encodeURIComponent(f.name||'image.png'),{method:'POST',body:f});if(!x.ok)throw 0;p.push(quote((await x.json()).path))}catch{failed=f.name||'image'}}
 if(p.length)r.term.paste(' '+p.join(' ')+' ');r.term.focus();if(failed)notify('File not copied: '+failed+'. If it is a folder, type its path.',8000)}
const paneAt=e=>panes.find(r=>r.box.contains(e.target))||active;
addEventListener('paste',e=>{const f=[...e.clipboardData.files],x=e.clipboardData.getData('text/plain').trim();if(f.length&&(!x||f.some(y=>x.includes(y.name)))){e.preventDefault();e.stopImmediatePropagation();deliver(f,paneAt(e))}},true);
// Called by the app: real paths, without copying the files.
window.paths=(p,x,y)=>{const r=panes.find(r=>r.box.contains(document.elementFromPoint(x,y)))||active||panes[0];if(!r)return notify('Open a terminal first');r.term.paste(' '+p.map(quote).join(' ')+' ');r.term.focus()};
window.dropHint=v=>{$('dropHint').hidden=!v};
for(const x of [document.querySelector('h1'),$('topbar')])x.onmousedown=e=>{if(e.button===0)mac?.postMessage(e.detail===2?'zoom':'move')};
let n=0;const hasFiles=e=>e.dataTransfer?.types.includes('Files');
addEventListener('dragenter',e=>{if(hasFiles(e)){n++;$('dropHint').hidden=false}});addEventListener('dragleave',e=>{if(hasFiles(e)&&--n<=0){n=0;$('dropHint').hidden=true}});addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();n=0;$('dropHint').hidden=true;if(e.dataTransfer.files.length)deliver([...e.dataTransfer.files],paneAt(e))},true);
(async()=>{await refresh();const id=localStorage.getItem('current'),c=(savedPanes()||[id]).filter(x=>list.some(s=>s.id===x&&s.id.length===8)).slice(0,LIMIT);
 for(const x of c)show(x,false);layout();const f=panes.find(r=>r.id===id)||panes[0];if(f){activate(f);f.term.focus()}else render();setTimeout(poll,4000)})();
