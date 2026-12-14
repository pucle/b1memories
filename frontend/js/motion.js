'use strict';
(()=>{
const D=document,R=D.documentElement,B=D.body,
RM=matchMedia('(prefers-reduced-motion:reduce)').matches,
qs=new URLSearchParams(location.search),
QOFF=qs.get('motion')==='off',QLITE=qs.get('motion')==='lite',QNODEG=qs.get('degrade')==='off';
const rP=()=>{try{return localStorage.getItem('b1-motion')}catch(e){return null}},
sP=v=>{try{localStorage.setItem('b1-motion',v)}catch(e){}};

let on=!QOFF&&!RM&&(rP()?rP()!=='off':true);
let liteMode=QLITE||RM;
if(liteMode)R.setAttribute('data-motion','lite');
let idleDeg=false,pau=D.hidden,fps=60,lowT=0,scrollP=0,curFrame='01/17',lastY=scrollY,lastT=performance.now();
const FX_IDS=['I1','I2','I3','I4','I5','I6','I7','I8','I9','I10','S1','S2','S3','S4','S5','S6','S7','S8','S9','S10','R1','R2','R3','R4','R5'];
const fxState=Object.fromEntries(FX_IDS.map(k=>[k,true]));

function sync(){
  R.classList.toggle('motion-off',!on||QOFF||RM);
  R.classList.toggle('motion-no-idle',idleDeg||!on||QOFF||RM);
  R.classList.toggle('motion-paused',pau);
  FX_IDS.forEach(k=>R.classList.toggle('no-'+k.toLowerCase(),!fxState[k]));
  D.querySelectorAll('[data-motion-toggle]').forEach(b=>{
    b.setAttribute('aria-pressed',String(on));
    b.textContent='CHUYỂN ĐỘNG: '+(on?'BẬT':'TẮT');
  });
}

// S1: Thanh tiến độ cuộn nét bút chì + số khung 01/17 -> 17/17 (vị trí mép dưới giữa, không đè nội dung)
let progBar,progFrame;
function mountProg(){
  if(D.querySelector('.m-prog')||B.dataset.page==='404')return;
  const w=D.createElement('div');w.className='m-prog';w.setAttribute('aria-hidden','true');
  progBar=D.createElement('span');progBar.className='m-prog-bar';
  progFrame=D.createElement('span');progFrame.className='m-prog-frame';progFrame.textContent='01/17';
  w.append(progBar,progFrame);B.append(w);
}

// Passive scroll + rAF cập nhật --p (toàn trang) và --ep (entry 0..1 đạt 1.0 khi vào 60% khung nhìn cho S4/S10)
let trackCache=[];
function buildTrackCache(){
  const sy=scrollY;
  trackCache=[...D.querySelectorAll('[data-scroll-track]')].map(el=>{
    const r=el.getBoundingClientRect();
    const isStory=el.classList.contains('m-story');
    return{
      el,
      top:r.top+sy,
      height:r.height,
      isStory,
      needsEp:el.classList.contains('pf-cell'),
      lastP:'',
      lastEp:'',
      slides:isStory?[...el.querySelectorAll('.story-slide')]:null,
      steps:isStory?[...el.querySelectorAll('.story-step')]:null,
      num:isStory?el.querySelector('.story-num'):null,
      lastIdx:-1
    };
  });
}
let maxScrollCache=0;
function updateMaxScroll(){maxScrollCache=Math.max(1,D.documentElement.scrollHeight-(innerHeight||900))}
addEventListener('resize',()=>{updateMaxScroll();buildTrackCache()},{passive:true});

let rafPending=false,lastRunT=0,scrollIdleTm=0;
function updateScroll(){
  rafPending=false;
  if(!on||RM||QOFF)return;
  const now=performance.now();
  if(now-lastRunT<32)return;
  lastRunT=now;
  const sy=scrollY,vh=innerHeight||900;
  if(!maxScrollCache)updateMaxScroll();
  if(!trackCache.length)buildTrackCache();

  scrollP=Math.max(0,Math.min(1,sy/maxScrollCache));
  const fr=Math.min(17,Math.max(1,Math.floor(scrollP*17)+1));
  const nextFrame=String(fr).padStart(2,'0')+'/17';
  if(nextFrame!==curFrame){curFrame=nextFrame;if(progFrame)progFrame.textContent=curFrame}
  if(progBar)progBar.style.transform='scaleX('+scrollP.toFixed(4)+')';

  const dt=Math.max(16,now-lastT);
  lastY=sy;lastT=now;

  for(let i=0;i<trackCache.length;i++){
    const c=trackCache[i],el=c.el;
    const rcTop=c.top-sy,rcBot=rcTop+c.height;
    if(rcBot<-120||rcTop>vh+120)continue;
    const total=vh+c.height;
    const p=Math.max(0,Math.min(1,(vh-rcTop)/Math.max(1,total)));
    const pStr=p.toFixed(3);
    if(c.lastP!==pStr){c.lastP=pStr;el.style.setProperty('--p',pStr)}
    if(c.needsEp){
      const visiblePx=Math.max(0,Math.min(vh,rcBot)-Math.max(0,rcTop));
      const visRatio=visiblePx/Math.max(1,Math.min(vh,c.height));
      const ep=Math.max(0,Math.min(1,(vh-rcTop)/Math.max(1,vh*0.62)));
      const epVal=Math.max(ep,visRatio>=0.6?1:visRatio).toFixed(3);
      if(c.lastEp!==epVal){c.lastEp=epVal;el.style.setProperty('--ep',epVal)}
    }

    if(c.isStory&&c.slides&&c.slides.length){
      const span=Math.max(1,c.height-vh);
      const sp=Math.max(0,Math.min(1,-rcTop/span));
      el.style.setProperty('--sp',sp.toFixed(3));
      const idx=Math.min(c.slides.length-1,Math.floor(sp*c.slides.length));
      if(idx!==c.lastIdx){
        c.lastIdx=idx;
        c.slides.forEach((s,j)=>s.classList.toggle('is-on',j===idx));
        c.steps.forEach((st,j)=>st.classList.toggle('is-on',j===idx));
        if(c.num){const no=c.slides[idx].dataset.no||String(idx+1).padStart(2,'0');c.num.textContent='Khung '+no}
      }
    }
  }
}
function onScroll(){
  if(!rafPending){rafPending=true;requestAnimationFrame(updateScroll)}
}

function bindIdleIO(){
  const els=[...D.querySelectorAll('.m-idle')];
  if(!els.length||!('IntersectionObserver'in window))return;
  const io=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('is-off',!e.isIntersecting)),{threshold:.02});
  els.forEach(el=>io.observe(el));
}

function bindToneIO(){
  const secs=[...D.querySelectorAll('[data-tone]')];
  if(!secs.length||!('IntersectionObserver'in window))return;
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)B.dataset.scrollTone=e.target.dataset.tone}),{rootMargin:'-30% 0px -30% 0px'});
  secs.forEach(s=>io.observe(s));
}

function bindRevealIO(){
  const els=[...D.querySelectorAll('.m-rise,.m-mask,.m-hand-wipe,.m-foot-stagger,[data-count-to]')];
  if(!els.length)return;
  if(RM||QOFF||!('IntersectionObserver'in window)){els.forEach(el=>{el.classList.add('is-in');runCount(el)});return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting){e.target.classList.add('is-in');runCount(e.target);io.unobserve(e.target)}
  }),{threshold:.06,rootMargin:'0px 0px -20px 0px'});
  els.forEach(el=>io.observe(el));
}
function runCount(el){
  const tgt=Number(el.dataset.countTo);if(!tgt||el.dataset.counted)return;
  el.dataset.counted='1';
  const suf=el.dataset.countSuffix||'',t0=performance.now();
  const step=nw=>{
    const k=Math.min(1,(nw-t0)/600);
    el.textContent=Math.max(1,Math.round(tgt*(1-Math.pow(1-k,3))))+suf;
    if(k<1)requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Mục 2: Chuyển khung phim ở Hero (07 -> 01 -> 11) kèm lóe sáng ấm 160ms; lần đầu sau 2.4s, sau đó mỗi 6s; dừng khi hover/focus/tab ẩn/reduced-motion
function bindHeroReel(){
  const box=D.querySelector('[data-hero-reel]');
  if(!box||RM||QOFF)return;
  const slides=[...box.querySelectorAll('.hero-slide')];
  if(slides.length<2)return;
  const tag=box.querySelector('.frame-tag'),flash=box.querySelector('.hero-flash'),btn=box.querySelector('.photo-btn');
  let idx=0,paused=false;
  box.addEventListener('pointerenter',()=>{paused=true});
  box.addEventListener('pointerleave',()=>{paused=false});
  box.addEventListener('focusin',()=>{paused=true});
  box.addEventListener('focusout',()=>{paused=false});
  const advance=()=>{
    if(!on||idleDeg||pau||paused||!fxState.I1||box.classList.contains('is-off'))return;
    idx=(idx+1)%slides.length;
    if(flash){flash.classList.remove('on');void flash.offsetWidth;flash.classList.add('on')}
    slides.forEach((s,i)=>s.classList.toggle('is-on',i===idx));
    const no=slides[idx].dataset.no||'07';
    if(tag)tag.textContent=no;
    if(btn)btn.dataset.photoNo=no;
  };
  setTimeout(()=>{advance();setInterval(advance,6000)},2300);
}

let secTick=0;
function bindTimers(){
  if(RM||QOFF)return;
  setInterval(()=>{
    if(!on||idleDeg||pau||!fxState.I5)return;
    const wm=D.querySelector('.b1-wm-text');if(!wm)return;
    wm.classList.add('is-jit');setTimeout(()=>wm.classList.remove('is-jit'),140);
  },7500);
  setInterval(()=>{
    if(!on||idleDeg||pau||!fxState.I9)return;
    secTick++;
    const hh=String(Math.floor(secTick/3600)).padStart(2,'0'),
          mm=String(Math.floor((secTick%3600)/60)).padStart(2,'0'),
          ss=String(secTick%60).padStart(2,'0');
    D.querySelectorAll('.m-tc-live').forEach(el=>el.textContent=hh+':'+mm+':'+ss);
  },1000);
}

function startMon(){
  if(B.dataset.page!=='atmosphere')return;
  let fr=0,t0=performance.now();
  const tk=nw=>{
    fr++;
    if(nw-t0>=1000){
      fps=Math.round(fr*1000/(nw-t0));fr=0;t0=nw;
      if(!pau&&on&&!idleDeg&&!QNODEG){
        if(fps<45){
          if(++lowT>=2){idleDeg=true;sync();console.info('[B1Motion] Tự giảm tải lớp idle (FPS < 45 trong 2s liên tục: '+fps+' fps).')}
        }else lowT=0;
      }
    }
    if(!pau)requestAnimationFrame(tk);
  };
  requestAnimationFrame(tk);
}

function countActiveAnims(){
  if(!D.getAnimations)return 0;
  try{return D.getAnimations().filter(a=>a.playState==='running').length}catch(e){return 0}
}

D.addEventListener('visibilitychange',()=>{pau=D.hidden;sync();if(!pau)startMon()});
addEventListener('scroll',onScroll,{passive:true});

window.B1Motion={
  isEnabled:()=>on,
  setEnabled(v){on=!!v&&!QOFF&&!RM;if(on&&!RM)idleDeg=false;sP(on?'on':'off');sync();if(on)updateScroll()},
  toggle(){this.setEnabled(!on)},
  toggleEffect(id,v){if(!(id in fxState))return false;fxState[id]=v===undefined?!fxState[id]:!!v;sync();return fxState[id]},
  getEffects:()=>({...fxState}),
  refresh(){updateMaxScroll();buildTrackCache();bindIdleIO();bindRevealIO();bindToneIO();updateScroll()},
  getStats:()=>({enabled:on,idleDegraded:idleDeg,degradeOff:QNODEG,reducedMotion:RM,queryOff:QOFF,fps,activeAnims:countActiveAnims(),scrollP:Number(scrollP.toFixed(3)),frame:curFrame})
};

function startAutoLite(){
  if(liteMode||QOFF||QNODEG)return;
  const dts=[];let prev=performance.now();
  function sample(now){
    const dt=now-prev;prev=now;
    if(dt>0&&dt<500)dts.push(dt);
    if(dts.length<60){if(!pau)requestAnimationFrame(sample);return}
    dts.sort((a,b)=>a-b);
    const p95=dts[Math.min(dts.length-1,Math.floor(dts.length*0.95))];
    if(p95>24){
      liteMode=true;
      R.setAttribute('data-motion','lite');
      sync();
    }
  }
  requestAnimationFrame(sample);
}
mountProg();sync();bindIdleIO();bindToneIO();bindRevealIO();bindHeroReel();bindTimers();startMon();startAutoLite();updateScroll();
})();
