import p from 'puppeteer-core';import fs from 'node:fs';const ok=(n,v,x='')=>console.log(v?'OK':'NO',n,x),L=process.argv[3],O=process.argv[2],B=process.env.B,K=fs.readFileSync('data/key','utf8').trim(),wait=m=>new Promise(r=>setTimeout(r,m)),R=Array.from({length:8},(_,i)=>({id:String(i).repeat(8),name:'Job '+(i+1),started:9e11-i,created:9e11-i,state:i%2?'waiting':'working'}));
const b=await p.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}),g=await b.newPage();await g.setViewport({width:1452,height:901});g.on('pageerror',e=>console.log('ERROR',e.message));

await g.goto(B+'/enter?key='+K);await wait(600);await g.evaluate(L=>show(L),L);
const num=()=>g.evaluate(()=>{const b=active.term.buffer.active;return Array.from({length:active.term.rows},(_,i)=>b.getLine(b.viewportY+i)?.translateToString(true).match(/line (\d+)/)?.[1]).filter(Boolean).map(Number)}),b_=()=>g.evaluate(()=>{const b=active.bar,p=b.thumb.getBoundingClientRect(),r=b.box.getBoundingClientRect();return{total:b.total,off:b.off,vis:b.vis,x:p.x+p.width/2,y:p.y+p.height/2,a:r.top,z:r.bottom,h:p.height,hidden:b.box.hidden}});
for(let i=0;i<150&&!(await num()).includes(400);i++)await wait(200);ok('long conversation ready',(await num()).includes(400));await wait(1500);let s=await b_();ok('bar visible',!s.hidden,JSON.stringify(s));await g.screenshot({path:O+'/b1.png'});
const drag=async f=>{const s=await b_();await g.mouse.move(s.x,s.y);await g.mouse.down();const y=s.a+s.h/2+(s.z-s.a-s.h)*f;for(let i=1;i<=12;i++){await g.mouse.move(s.x,s.y+(y-s.y)*i/12);await wait(12)}const t=Date.now();await wait(120);await g.mouse.up();await wait(200)};
await drag(.5);let n=await num();ok('halfway with the bar',n[0]>150&&n[0]<240,n[0]+'..'+n.at(-1));await g.screenshot({path:O+'/b2.png'});
await drag(0);n=await num();ok('at the top',n[0]===1);await drag(1);n=await num();ok('at the bottom',n.at(-1)===400&&(await b_()).off===0);
await drag(.25);n=await num();ok('at a quarter',n[0]>60&&n[0]<140,n[0]);
await g.mouse.move(700,400);let o=(await b_()).off;await g.mouse.wheel({deltaY:-300});await wait(400);let m=await num(),k=(await b_()).off;ok('the wheel moves the bar',m[0]<n[0]&&Math.abs((k-o)-(n[0]-m[0]))<=2,`lines ${n[0]-m[0]} bar ${k-o}`);
await b.close();
