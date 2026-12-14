'use strict';
(()=>{
const D=document,R=D.documentElement,B=D.body,
  RM=matchMedia('(prefers-reduced-motion:reduce)').matches,
  F=matchMedia('(hover:hover) and (pointer:fine)').matches,
  qs=new URLSearchParams(location.search),
  QOFF=qs.get('fx')==='off',
  QON=qs.get('fx')==='on',
  QNODEG=qs.get('degrade')==='off',
  QNNO=qs.get('nostalgia')==='off',
  LOW=(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4)||(navigator.deviceMemory&&navigator.deviceMemory<=4);

const rP=()=>{try{return localStorage.getItem('b1-fx')}catch(e){return null}},
      sP=v=>{try{localStorage.setItem('b1-fx',v)}catch(e){}};
const isLite=()=>R.dataset.motion==='lite';

// Lớp khí quyển ĐỘNG mặc định TẮT trên trang thật; chỉ BẬT bằng công tắc hoặc ?fx=on (hoặc lab data-atmos-default="on")
const defOn=B.dataset.atmosDefault==='on';
let on=QON?(!RM):(!QOFF&&!RM&&(rP()?rP()==='on':(defOn&&(!LOW||QNODEG))));
let deg=RM?true:(QNODEG?false:LOW),
    at=B.dataset.atmos||'golden',
    min=at==='minimal',
    darkPage=at==='darkroom'||at==='night',
    sunlitPage=!min&&!darkPage&&at!=='burn'&&B.dataset.page!=='admin';

let L={},lo={grain:1,vig:1,leak:!min,dust:!min,lamp:darkPage},
    pau=D.hidden,idle=false,fps=60,lowT=0,ts=[],idleT=0;
const dustLog=[];

const mk=(tag,c)=>{const e=D.createElement(tag);if(c)e.className=c;e.setAttribute('aria-hidden','true');return e};

// =========================================================================
// 1. FILM GRAIN PROCEDURAL (1 canvas duy nhất, random độc lập từng frame)
// =========================================================================
let gCtx=null,gImg=null,gBuf=null,gW=0,gH=0,gSeed=0x9e3779b9,gLast=0;

function initGrainCanvas(){
  if(!L.grain)return;
  const w=Math.max(160,Math.min(Math.round(innerWidth/2.6),520));
  const h=Math.max(120,Math.min(Math.round(innerHeight/2.6),340));
  if(w===gW&&h===gH&&gCtx)return;
  gW=w;gH=h;
  L.grain.width=w;L.grain.height=h;
  gCtx=L.grain.getContext('2d',{alpha:true});
  if(!gCtx)return;
  gImg=gCtx.createImageData(w,h);
  gBuf=new Uint32Array(gImg.data.buffer);
}

function drawGrainFrame(){
  if(!gCtx||!gBuf)return;
  let s=(gSeed^((performance.now()*13)|0))>>>0;
  if(!s)s=0x6d2b79f5;
  const dark=darkPage;
  const n=gBuf.length;
  // Từng pixel random độc lập toàn màn hình — không lặp tile, không dịch chuyển khối
  for(let i=0;i<n;i++){
    s^=s<<13;s^=s>>>17;s^=s<<5;
    const v=s&255;
    // Chỉ giữ hạt mịn ngẫu nhiên, nền trong suốt để không làm đục trang
    if(v>172){
      const a=((v-172)*1.65)|0;
      gBuf[i]=dark?((a<<24)|0x00d8e4f4):((a<<24)|0x001a162e);
    }else if(v<46){
      const a=((46-v)*1.4)|0;
      gBuf[i]=dark?((a<<24)|0x000a0812):((a<<24)|0x00f6eef8);
    }else{
      gBuf[i]=0;
    }
  }
  gSeed=s;
  gCtx.putImageData(gImg,0,0);
}

// =========================================================================
// 2. BỤI & XƯỚC PHIM HỮU CƠ (Canvas thưa, mờ nhẹ, không lặp pattern)
// =========================================================================
let dCtx=null;
function sizeDustCanvas(){
  if(!L.dust)return;
  const w=Math.min(innerWidth,1440),h=Math.min(innerHeight,900);
  if(L.dust.width!==w||L.dust.height!==h){
    L.dust.width=w;L.dust.height=h;
    dCtx=L.dust.getContext('2d');
  }
}
function clearDust(){if(dCtx&&L.dust)dCtx.clearRect(0,0,L.dust.width,L.dust.height)}

function flashDust(forceKind){
  if(!L.dust||!dCtx)return null;
  clearDust();
  const w=L.dust.width,h=L.dust.height;
  const dur=Math.round(140+Math.random()*100);
  const kind=forceKind||(Math.random()<0.34?'scratch':'dust');
  const tint=darkPage?'246,232,216':'58,28,22';

  if(kind==='scratch'){
    // 1 vệt xước dọc siêu mảnh, mờ tự nhiên, không chạy hết màn hình
    const x=w*(0.08+Math.random()*0.84);
    const y0=h*(0.04+Math.random()*0.38);
    const len=h*(0.24+Math.random()*0.38);
    const grad=dCtx.createLinearGradient(x,y0,x,y0+len);
    const op=(darkPage?0.16:0.11)+Math.random()*0.05;
    grad.addColorStop(0,`rgba(${tint},0)`);
    grad.addColorStop(0.2,`rgba(${tint},${op.toFixed(3)})`);
    grad.addColorStop(0.8,`rgba(${tint},${(op*0.85).toFixed(3)})`);
    grad.addColorStop(1,`rgba(${tint},0)`);
    dCtx.strokeStyle=grad;
    dCtx.lineWidth=0.6+Math.random()*0.45;
    dCtx.beginPath();
    dCtx.moveTo(x,y0);
    dCtx.quadraticCurveTo(x+(Math.random()-0.5)*2.2,y0+len*0.5,x+(Math.random()-0.5)*1.6,y0+len);
    dCtx.stroke();
  }else{
    // 3–6 hạt bụi mịn ngẫu nhiên không đều
    const count=3+Math.floor(Math.random()*4);
    for(let i=0;i<count;i++){
      const x=Math.random()*w,y=Math.random()*h;
      const r=0.55+Math.random()*1.25;
      const op=(darkPage?0.18:0.12)+Math.random()*0.08;
      dCtx.fillStyle=`rgba(${tint},${op.toFixed(3)})`;
      dCtx.beginPath();
      dCtx.ellipse(x,y,r,r*(0.65+Math.random()*0.55),Math.random()*Math.PI,0,Math.PI*2);
      dCtx.fill();
    }
  }
  L.dust.classList.toggle('is-scratch',kind==='scratch');
  L.dust.classList.add('is-flash');
  const rec={t:Math.round(performance.now()),dur,kind};
  dustLog.push(rec);
  ts.push(setTimeout(()=>{
    if(L.dust)L.dust.classList.remove('is-flash');
    clearDust();
  },dur));
  return rec;
}

// =========================================================================
// 3. PHƯỢNG ĐỎ RƠI THƯA & ÁNH NẮNG CHIỀU (chỉ trên trang sáng, nhẹ DOM)
// =========================================================================
const PETAL_NS='http://www.w3.org/2000/svg';
const PETAL_SPECS=[
  {left:'7%', dur:'22s',delay:'-3s', sz:15,op:0.42,c:'#D93A3A'},
  {left:'21%',dur:'26s',delay:'-11s',sz:12,op:0.34,c:'#EF5A55'},
  {left:'74%',dur:'20s',delay:'-6s', sz:16,op:0.40,c:'#C92D34'},
  {left:'86%',dur:'24s',delay:'-15s',sz:13,op:0.36,c:'#E24844'},
  {left:'93%',dur:'28s',delay:'-19s',sz:11,op:0.30,c:'#D93A3A'},
  {left:'44%',dur:'27s',delay:'-8s', sz:12,op:0.26,c:'#EF5A55'}
];

function mountSunlightAndPetals(){
  if(!sunlitPage||QNNO||QOFF)return;
  if(!D.querySelector('.fx-sunlight')){
    const sun=mk('div','fx-sunlight');
    B.append(sun);
  }
  if(!RM&&!D.querySelector('.fx-petals')){
    const wrap=mk('div','fx-petals');
    PETAL_SPECS.forEach((p,idx)=>{
      const span=mk('span','fx-petal p-'+(idx+1));
      span.style.left=p.left;
      span.style.setProperty('--p-dur',p.dur);
      span.style.setProperty('--p-delay',p.delay);
      span.style.setProperty('--p-op',String(p.op));
      const svg=D.createElementNS(PETAL_NS,'svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('width',String(p.sz));
      svg.setAttribute('height',String(p.sz));
      svg.setAttribute('aria-hidden','true');
      const path=D.createElementNS(PETAL_NS,'path');
      // Dáng cánh hoa phượng thuôn cong tự nhiên (cuống mảnh, đầu tròn hơi lượn)
      path.setAttribute('d','M12 22 C11.6 18 9 14.5 6.5 11.2 C4.2 8.2 5.4 3.4 9.6 2.6 C12.4 2.1 15.2 3.8 16.4 6.5 C17.8 9.6 15.6 13.8 13.4 17.6 C12.8 18.8 12.3 20.4 12 22 Z');
      path.setAttribute('fill',p.c);
      svg.append(path);
      span.append(svg);
      wrap.append(span);
    });
    B.append(wrap);
  }
}

// =========================================================================
// 4. MOUNT, SYNC & VÒNG LẶP HIỆU NĂNG THẤP
// =========================================================================
function mountStaticNostalgia(){
  if(QNNO||D.querySelector('.nostalgia-vig'))return;
  B.append(mk('div','nostalgia-vig'));
}

function sync(){
  R.classList.toggle('fx-off',!on||QOFF);
  R.classList.toggle('fx-query-off',QOFF);
  R.classList.toggle('fx-degraded',deg||RM||min);
  R.classList.toggle('fx-paused',pau);
  R.classList.toggle('fx-idle',idle&&!QNODEG&&!defOn);
  R.classList.toggle('nostalgia-off',QNNO);
  if(L.grain){
    // Grain tĩnh hiện mặc định (trừ khi ?fx=off hoặc ?nostalgia=off), grain động chạy khi on
    const showGrain=!QOFF&&lo.grain&&(on||!QNNO);
    L.grain.classList.toggle('fx-hide',!showGrain);
    L.grain.classList.toggle('is-static',!on||RM||isLite());
  }
  ['vig','leak','dust','lamp'].forEach(k=>{
    const e=L[k];if(!e)return;
    const sh=on&&!QOFF&&lo[k]&&(k==='vig'||(!deg&&!RM));
    e.classList.toggle('fx-hide',!sh);
  });
  D.querySelectorAll('[data-fx-toggle]').forEach(b=>{
    b.setAttribute('aria-pressed',String(on));
    b.textContent='HIỆU ỨNG PHIM: '+(on?'BẬT':'TẮT');
  });
}

function mount(){
  mountStaticNostalgia();
  mountSunlightAndPetals();
  if(D.querySelector('.fx-grain'))return;
  L.grain=mk('canvas','fx-grain'+(darkPage?' is-coarse':''));
  L.vig=mk('div','fx-vig');
  L.leak=mk('div','fx-leak');
  L.dust=mk('canvas','fx-dust');
  B.append(L.grain,L.vig,L.leak,L.dust);
  if(lo.lamp&&F){L.lamp=mk('div','fx-lamp'+(at==='night'?' is-night':''));B.append(L.lamp)}
  initGrainCanvas();
  sizeDustCanvas();
  drawGrainFrame();
  sync();
}

function bumpIdle(){
  if(idle){idle=false;sync()}
  clearTimeout(idleT);
  if(!QNODEG&&!defOn)idleT=setTimeout(()=>{idle=true;sync()},5000);
}

function loops(){
  ts.forEach(clearTimeout);ts=[];if(RM||QOFF||min)return;
  const sl=()=>{ts.push(setTimeout(()=>{
    if(!pau&&on&&!deg&&lo.leak&&L.leak&&!isLite()){
      L.leak.classList.add('is-flare');
      ts.push(setTimeout(()=>L.leak&&L.leak.classList.remove('is-flare'),1800));
    }
    sl();
  },18e3+Math.random()*14e3))};
  const sd=()=>{ts.push(setTimeout(()=>{
    if(!pau&&on&&!deg&&lo.dust&&L.dust&&!isLite())flashDust();
    sd();
  },(darkPage?9500:14000)+Math.random()*11000))};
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
  addEventListener('pointermove',e=>{
    x=e.clientX;y=e.clientY;
    if(!pd&&on&&!deg&&lo.lamp){
      pd=1;
      requestAnimationFrame(()=>{pd=0;R.style.setProperty('--mx',x+'px');R.style.setProperty('--my',y+'px')});
    }
  },{passive:true});
}

let rTimer=0;
addEventListener('resize',()=>{
  clearTimeout(rTimer);
  rTimer=setTimeout(()=>{initGrainCanvas();sizeDustCanvas();drawGrainFrame()},180);
},{passive:true});

function mon(){
  let fr=0,t0=performance.now();
  const tk=nw=>{
    fr++;
    // Vẽ frame grain mới độc lập ở ~9.5fps CHỈ khi hiệu ứng động đang bật và không nghỉ
    if(on&&!QOFF&&!RM&&!pau&&(!idle||QNODEG||defOn)&&!isLite()&&lo.grain&&nw-gLast>=105){
      gLast=nw;
      drawGrainFrame();
    }
    if(nw-t0>=1000){
      fps=Math.round(fr*1000/(nw-t0));fr=0;t0=nw;
      if(!pau&&on&&!deg&&!QNODEG){
        if(fps<40){if(++lowT>=2){deg=true;sync()}}else lowT=0;
      }
    }
    if(!pau)requestAnimationFrame(tk);
  };
  requestAnimationFrame(tk);
}

D.addEventListener('visibilitychange',()=>{pau=D.hidden;sync();if(!pau)mon()});
['scroll','pointerdown','keydown'].forEach(ev=>addEventListener(ev,bumpIdle,{passive:true}));

window.B1Atmos={
  isEnabled:()=>on,
  setEnabled(v){on=!!v&&!QOFF&&!RM;if(on&&!RM)deg=false;sP(on?'on':'off');sync();if(on)drawGrainFrame()},
  toggle(){this.setEnabled(!on)},
  toggleLayer(n,v){
    if(!(n in lo))return;
    lo[n]=v===undefined?!lo[n]:!!v;
    if(n==='lamp'&&lo.lamp&&!L.lamp&&F){L.lamp=mk('div','fx-lamp');B.append(L.lamp);lamp()}
    sync();return lo[n];
  },
  setLeakFlare(v){if(L.leak)L.leak.classList.toggle('is-flare',!!v)},
  triggerDust:flashDust,triggerDevelop:dev,triggerCut:cut,
  getDustLog:()=>dustLog.slice(),
  getStats:()=>({
    fps,enabled:on,nostalgiaStatic:!QNNO,degraded:deg,degradeOff:QNODEG,
    reducedMotion:RM,queryOff:QOFF,
    activeLayers:Object.entries(L).filter(([,e])=>e&&!e.classList.contains('fx-hide')).length,
    layers:{...lo}
  })
};

mount();loops();lamp();mon();bumpIdle();
if(on&&B.dataset.page!=='atmosphere')dev(false);
})();
