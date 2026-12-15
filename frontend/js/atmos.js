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

// Hiệu ứng phim & ánh sáng LUÔN BẬT mặc định trên toàn website (vẫn tôn trọng prefers-reduced-motion)
const defOn=B.dataset.atmosDefault!=='off';
let on=QON?(!RM):(!QOFF&&!RM&&defOn);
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
    // Chỉ giữ hạt mịn ngẫu nhiên: trên trang sáng dùng tông ấm sáng trong trẻo (không xám đen)
    if(v>178){
      const a=((v-178)*1.55)|0;
      gBuf[i]=dark?((a<<24)|0x00d8e4f4):((a<<24)|0x005a8ab4);
    }else if(v<42){
      const a=((42-v)*1.35)|0;
      gBuf[i]=dark?((a<<24)|0x000a0812):((a<<24)|0x00f0faff);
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

  if(!darkPage){
    // Trên trang sáng: bụi sáng vàng li ti trong vùng ánh nắng (không vẽ xước tối)
    const count=4+Math.floor(Math.random()*5);
    for(let i=0;i<count;i++){
      const x=w*(0.18+Math.random()*0.78),y=h*(0.04+Math.random()*0.68);
      const r=1.1+Math.random()*2.0;
      const op=0.22+Math.random()*0.18;
      const g=dCtx.createRadialGradient(x,y,0,x,y,r*2.4);
      g.addColorStop(0,`rgba(255,244,200,${op.toFixed(3)})`);
      g.addColorStop(1,'rgba(255,230,150,0)');
      dCtx.fillStyle=g;
      dCtx.beginPath();dCtx.arc(x,y,r*2.4,0,Math.PI*2);dCtx.fill();
    }
  }else if(kind==='scratch'){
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
// 3. PHƯỢNG ĐỎ RƠI ĐA LỚP (cánh lớn dễ nhận diện, nhiều biến thể + chiều sâu) & ÁNH NẮNG CHIỀU
// =========================================================================
const PETAL_NS='http://www.w3.org/2000/svg';
const PETAL_PATHS=[
  // Cánh phượng rộng uốn lượn tự nhiên
  'M14 27 C13.2 21.5 9.2 17.6 5.2 13.4 C1.8 9.8 3.6 3.2 9.8 2.2 C13.8 1.5 17.8 4.0 19.6 7.8 C21.4 11.8 18.2 17.2 15.6 22.0 C14.9 23.6 14.3 25.4 14 27 Z',
  // Cánh phượng thuôn nghiêng theo gió
  'M12 26 C11 20 6.5 16 4.4 10.6 C2.8 6.4 6.2 2.4 11.4 3.0 C16.4 3.6 19.2 8.2 17.6 13.4 C16.2 17.8 13.6 21.4 12 26 Z',
  // Cánh cờ phượng đầu tròn mềm
  'M13 27 C11.8 22 7.4 17.2 5.6 11.6 C4.0 6.4 7.8 2.0 13.2 2.2 C18.6 2.4 21.8 7.0 19.8 12.6 C18.0 17.6 14.4 22.0 13 27 Z'
];
const PETAL_SPECS=[
  // Lớp tiền cảnh (lớn, sắc nét, chiều sâu gần mắt)
  {left:'6%', dur:'21s',delay:'-2s', sz:25,op:0.62,c:'#D62828',p:0,fg:1},
  {left:'88%',dur:'23s',delay:'-9s', sz:24,op:0.58,c:'#E6392E',p:2,fg:1},
  {left:'76%',dur:'19s',delay:'-14s',sz:22,op:0.54,c:'#F25C3B',p:1,fg:1},
  // Lớp trung cảnh
  {left:'19%',dur:'25s',delay:'-6s', sz:19,op:0.46,c:'#C91D26',p:1,fg:0},
  {left:'46%',dur:'27s',delay:'-17s',sz:18,op:0.38,c:'#E8432E',p:0,fg:0},
  {left:'64%',dur:'24s',delay:'-4s', sz:20,op:0.44,c:'#D62828',p:2,fg:0},
  // Lớp hậu cảnh (nhỏ, xa, chậm hơn)
  {left:'31%',dur:'30s',delay:'-12s',sz:15,op:0.32,c:'#F77F00',p:1,fg:0},
  {left:'94%',dur:'29s',delay:'-21s',sz:16,op:0.36,c:'#B51722',p:0,fg:0},
  {left:'12%',dur:'32s',delay:'-18s',sz:14,op:0.30,c:'#F25C3B',p:2,fg:0}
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
      const span=mk('span','fx-petal p-'+(idx+1)+(p.fg?' is-fg':''));
      span.style.left=p.left;
      span.style.setProperty('--p-dur',p.dur);
      span.style.setProperty('--p-delay',p.delay);
      span.style.setProperty('--p-op',String(p.op));
      const svg=D.createElementNS(PETAL_NS,'svg');
      svg.setAttribute('viewBox','0 0 26 28');
      svg.setAttribute('width',String(p.sz));
      svg.setAttribute('height',String(Math.round(p.sz*1.08)));
      svg.setAttribute('aria-hidden','true');
      const path=D.createElementNS(PETAL_NS,'path');
      path.setAttribute('d',PETAL_PATHS[p.p%PETAL_PATHS.length]);
      path.setAttribute('fill',p.c);
      svg.append(path);
      // Gân cánh phượng vàng nắng tinh tế trên cánh tiền cảnh
      if(p.fg){
        const vein=D.createElementNS(PETAL_NS,'path');
        vein.setAttribute('d','M13 24 Q12.5 15 11.5 7');
        vein.setAttribute('stroke','#FFE29A');
        vein.setAttribute('stroke-width','0.9');
        vein.setAttribute('stroke-opacity','0.55');
        vein.setAttribute('fill','none');
        svg.append(vein);
      }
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
  syncTone(newAtmos){
    at=newAtmos||B.dataset.atmos||'golden';
    min=at==='minimal';
    darkPage=at==='darkroom'||at==='night';
    sunlitPage=!min&&!darkPage&&at!=='burn'&&B.dataset.page!=='admin';
    lo.leak=!min;lo.dust=!min;lo.lamp=darkPage;
    if(sunlitPage)mountSunlightAndPetals();
    sync();
    if(on)drawGrainFrame();
  },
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
