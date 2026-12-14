'use strict';
(()=>{
const D=document,R=D.documentElement,B=D.body,RM=matchMedia('(prefers-reduced-motion:reduce)').matches,
F=matchMedia('(hover:hover) and (pointer:fine)').matches,qs=new URLSearchParams(location.search),
QOFF=qs.get('fx')==='off',QON=qs.get('fx')==='on',QNODEG=qs.get('degrade')==='off',QNNO=qs.get('nostalgia')==='off',
LOW=(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4)||(navigator.deviceMemory&&navigator.deviceMemory<=4);
const rP=()=>{try{return localStorage.getItem('b1-fx')}catch(e){return null}},sP=v=>{try{localStorage.setItem('b1-fx',v)}catch(e){}};
// Lớp khí quyển ĐỘNG mặc định TẮT trên trang thật; chỉ BẬT bằng công tắc hoặc ?fx=on (hoặc lab data-atmos-default="on")
const defOn=B.dataset.atmosDefault==='on';
let on=QON?(!RM):(!QOFF&&!RM&&(rP()?rP()==='on':(defOn&&(!LOW||QNODEG))));
let deg=RM?true:(QNODEG?false:LOW),at=B.dataset.atmos||'golden',min=at==='minimal',
L={},lo={grain:1,vig:1,leak:!min,dust:!min,lamp:at==='darkroom'||at==='night'},pau=D.hidden,idle=false,fps=60,lowT=0,ts=[],idleT=0;
const dustLog=[];
const mk=c=>{const d=D.createElement('div');d.className=c;d.setAttribute('aria-hidden','true');return d};

// Mục 3: Lớp "Hoài niệm" TĨNH bật mặc định (0 animation, hạt tĩnh .05 + vignette nâu cam .20)
function mountStaticNostalgia(){
  if(QNNO||D.querySelector('.nostalgia-grain'))return;
  B.append(mk('nostalgia-vig'),mk('nostalgia-grain'));
}

function sync(){
  R.classList.toggle('fx-off',!on||QOFF);
  R.classList.toggle('fx-degraded',deg||RM||min);
  R.classList.toggle('fx-paused',pau);
  R.classList.toggle('fx-idle',idle&&!QNODEG&&!defOn);
  R.classList.toggle('nostalgia-off',QNNO);
  Object.entries(L).forEach(([k,e])=>{if(!e)return;const sh=on&&!QOFF&&lo[k]&&(k==='grain'||k==='vig'||(!deg&&!RM));e.classList.toggle('fx-hide',!sh)});
  D.querySelectorAll('[data-fx-toggle]').forEach(b=>{b.setAttribute('aria-pressed',String(on));b.textContent='HIỆU ỨNG PHIM: '+(on?'BẬT':'TẮT')});
}
function mount(){
  mountStaticNostalgia();
  if(D.querySelector('.fx-grain'))return;
  L.grain=mk('fx-grain'+(at==='darkroom'?' is-coarse':''));
  L.vig=mk('fx-vig');
  L.leak=mk('fx-leak');
  L.dust=mk('fx-dust');
  B.append(L.grain,L.vig,L.leak,L.dust);
  if(lo.lamp&&F){L.lamp=mk('fx-lamp'+(at==='night'?' is-night':''));B.append(L.lamp)}
  sync();
}
function bumpIdle(){
  if(idle){idle=false;sync()}
  clearTimeout(idleT);
  if(!QNODEG&&!defOn)idleT=setTimeout(()=>{idle=true;sync()},5000);
}
function flashDust(forceKind){
  if(!L.dust)return null;
  const dur=Math.round(240+Math.random()*110),kind=forceKind||(Math.random()<.45?'scratch':'dust');
  L.dust.classList.toggle('is-scratch',kind==='scratch');
  L.dust.style.backgroundPosition=Math.round(Math.random()*90)+'% '+Math.round(Math.random()*90)+'%';
  L.dust.classList.add('is-flash');
  const rec={t:Math.round(performance.now()),dur,kind};
  dustLog.push(rec);
  ts.push(setTimeout(()=>L.dust&&L.dust.classList.remove('is-flash'),dur));
  return rec;
}
function loops(){
  ts.forEach(clearTimeout);ts=[];if(RM||QOFF||min)return;
  const sl=()=>{ts.push(setTimeout(()=>{
    if(!pau&&on&&!deg&&lo.leak&&L.leak){
      L.leak.classList.add('is-flare');
      ts.push(setTimeout(()=>L.leak&&L.leak.classList.remove('is-flare'),1600));
    }
    sl();
  },16e3+Math.random()*10e3))};
  const sd=()=>{ts.push(setTimeout(()=>{
    if(!pau&&on&&!deg&&lo.dust&&L.dust)flashDust();
    sd();
  },(at==='darkroom'?3800:5000)+Math.random()*4500))};
  sl();sd();
}
function dev(f){
  if(RM||QOFF||min||(!f&&!on))return;const k='b1-dev:'+location.pathname;
  try{if(!f&&sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1')}catch(e){}
  R.classList.add('fx-developing');const end=()=>R.classList.remove('fx-developing'),t=setTimeout(end,700);
  ['pointerdown','keydown','wheel'].forEach(ev=>addEventListener(ev,()=>{clearTimeout(t);end()},{once:true,passive:true}));
}
function cut(){if(RM||!on||deg)return;R.classList.add('fx-cut');setTimeout(()=>R.classList.remove('fx-cut'),130)}
function lamp(){
  if(!F||!L.lamp)return;let x=innerWidth/2,y=innerHeight/2,pd=0;
  addEventListener('pointermove',e=>{x=e.clientX;y=e.clientY;if(!pd&&on&&!deg&&lo.lamp){pd=1;requestAnimationFrame(()=>{pd=0;R.style.setProperty('--mx',x+'px');R.style.setProperty('--my',y+'px')})}},{passive:true});
}
function mon(){
  let fr=0,t0=performance.now();
  const tk=nw=>{fr++;if(nw-t0>=1000){fps=Math.round(fr*1000/(nw-t0));fr=0;t0=nw;if(!pau&&on&&!deg&&!QNODEG){if(fps<40){if(++lowT>=2){deg=true;sync()}}else lowT=0}}if(!pau)requestAnimationFrame(tk)};
  requestAnimationFrame(tk);
}
D.addEventListener('visibilitychange',()=>{pau=D.hidden;sync();if(!pau)mon()});
['scroll','pointerdown','keydown'].forEach(ev=>addEventListener(ev,bumpIdle,{passive:true}));
window.B1Atmos={
  isEnabled:()=>on,setEnabled(v){on=!!v&&!QOFF&&!RM;if(on&&!RM)deg=false;sP(on?'on':'off');sync()},toggle(){this.setEnabled(!on)},
  toggleLayer(n,v){if(!(n in lo))return;lo[n]=v===undefined?!lo[n]:!!v;if(n==='lamp'&&lo.lamp&&!L.lamp&&F){L.lamp=mk('fx-lamp');B.append(L.lamp);lamp()}sync();return lo[n]},
  setLeakFlare(v){if(L.leak)L.leak.classList.toggle('is-flare',!!v)},
  triggerDust:flashDust,triggerDevelop:dev,triggerCut:cut,getDustLog:()=>dustLog.slice(),
  getStats:()=>({fps,enabled:on,nostalgiaStatic:!QNNO,degraded:deg,degradeOff:QNODEG,reducedMotion:RM,queryOff:QOFF,activeLayers:Object.entries(L).filter(([,e])=>e&&!e.classList.contains('fx-hide')).length,layers:{...lo}})
};
mount();loops();lamp();mon();bumpIdle();
if(on&&B.dataset.page!=='atmosphere')dev(false);
})();
