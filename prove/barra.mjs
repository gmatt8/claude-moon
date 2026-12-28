import p from 'puppeteer-core';import fs from 'node:fs';const ok=(n,v,x='')=>console.log(v?'OK':'NO',n,x),L=process.argv[3],O=process.argv[2],B=process.env.B,K=fs.readFileSync('dati/chiave','utf8').trim(),att=m=>new Promise(r=>setTimeout(r,m)),R=Array.from({length:8},(_,i)=>({id:String(i).repeat(8),nome:'Lavoro '+(i+1),inizio:9e11-i,nato:9e11-i,stato:i%2?'aspetta':'lavora'}));
const b=await p.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}),g=await b.newPage();await g.setViewport({width:1452,height:901});g.on('pageerror',e=>console.log('ERRORE',e.message));

await g.goto(B+'/entra?chiave='+K);await att(600);await g.evaluate(L=>mostra(L),L);
const num=()=>g.evaluate(()=>{const b=attivo.term.buffer.active;return Array.from({length:attivo.term.rows},(_,i)=>b.getLine(b.viewportY+i)?.translateToString(true).match(/riga (\d+)/)?.[1]).filter(Boolean).map(Number)}),b_=()=>g.evaluate(()=>{const b=attivo.barra,p=b.pollice.getBoundingClientRect(),r=b.box.getBoundingClientRect();return{tot:b.tot,off:b.off,vis:b.vis,x:p.x+p.width/2,y:p.y+p.height/2,a:r.top,z:r.bottom,h:p.height,nas:b.box.hidden}});
for(let i=0;i<150&&!(await num()).includes(400);i++)await att(200);ok('conversazione lunga pronta',(await num()).includes(400));await att(1500);let s=await b_();ok('barra visibile',!s.nas,JSON.stringify(s));await g.screenshot({path:O+'/b1.png'});
const trascina=async f=>{const s=await b_();await g.mouse.move(s.x,s.y);await g.mouse.down();const y=s.a+s.h/2+(s.z-s.a-s.h)*f;for(let i=1;i<=12;i++){await g.mouse.move(s.x,s.y+(y-s.y)*i/12);await att(12)}const t=Date.now();await att(120);await g.mouse.up();await att(200)};
await trascina(.5);let n=await num();ok('a meta\' con la barra',n[0]>150&&n[0]<240,n[0]+'..'+n.at(-1));await g.screenshot({path:O+'/b2.png'});
await trascina(0);n=await num();ok('in cima',n[0]===1);await trascina(1);n=await num();ok('in fondo',n.at(-1)===400&&(await b_()).off===0);
await trascina(.25);n=await num();ok('a un quarto',n[0]>60&&n[0]<140,n[0]);
await g.mouse.move(700,400);let o=(await b_()).off;await g.mouse.wheel({deltaY:-300});await att(400);let m=await num(),k=(await b_()).off;ok('la rotella muove la barra',m[0]<n[0]&&Math.abs((k-o)-(n[0]-m[0]))<=2,`righe ${n[0]-m[0]} barra ${k-o}`);
await b.close();
