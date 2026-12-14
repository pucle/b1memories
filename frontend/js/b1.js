'use strict';
document.documentElement.classList.add('js');

const API=(location.hostname==='127.0.0.1'||location.hostname==='localhost')?'':(window.API_BASE||'').replace(/\/$/,''),UPL=API+'/uploads/',CRED=API?'include':'same-origin';
const memTok=()=>{try{return localStorage.getItem('mem-token')||''}catch(e){return ''}};
const memHdr=()=>memTok()?{'X-Member-Token':memTok()}:{};
const up=(f,p)=>{if(!f)return '';const s=String(f);if(s.startsWith('/')||/^https?:\/\//.test(s))return s;return UPL+s+((p&&p.secret&&memTok())?'?t='+encodeURIComponent(memTok()):'')};
const fmtVidDur=sec=>{const s=Math.max(0,Math.round(Number(sec)||0));return s?(Math.floor(s/60)+':'+(s%60<10?'0':'')+(s%60)):'VIDEO'};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p)){if(a in e)e[a]=v;else e.setAttribute(a,v)}e.append(...k);return e};
const safeUrl=u=>{const s=String(u||'').trim();if(!s)return '';if(s.startsWith('/')&&!s.startsWith('//'))return s;try{const p=new URL(s,location.origin);return(p.protocol==='http:'||p.protocol==='https:')?p.href:''}catch(e){return ''}};
const DATA={},getData=k=>DATA[k]||(DATA[k]=safe('/'+k,[])),tagList=p=>(p.tags||'').split(',').filter(Boolean).map(Number);
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const safe=(p,d)=>fetch(API+'/api'+p,{credentials:CRED,headers:memHdr()}).then(r=>r.ok?r.json():d).catch(()=>d);
const norm=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const yy=p=>p&&p.year?'’'+String(p.year).slice(-2):'';
const stampOf=p=>p&&p.taken?'’'+p.taken.slice(2,4)+' '+p.taken.slice(5,7)+' '+p.taken.slice(8,10):yy(p);
const leftTxt=d=>{const n=Math.max(1,Math.ceil((new Date(d)-Date.now())/864e5));if(n<60)return n+' ngày';if(n<730)return Math.round(n/30)+' tháng';return Math.floor(n/365)+' năm '+Math.round((n%365)/30)+' tháng'};

// Danh sách 17 ảnh lớp thật (tự động cập nhật khi có ảnh mới qua /assets/photos/manifest.json)
let CLASS_PHOTOS=[
  {local:1,no:'07',file:'/assets/photos/b1k40-07-1024.webp',thumb:'/assets/photos/b1k40-07-640.webp',w:1024,h:931,category:'Ảnh lớp',caption:'',alt:'Ảnh tập thể lớp B1K40 mặc áo đỏ trên hành lang',focal:'50% 92%',circle:{left:'5%',top:'46%',width:'90%',height:'48%'}},
  {local:1,no:'01',file:'/assets/photos/b1k40-01-1024.webp',thumb:'/assets/photos/b1k40-01-640.webp',w:1024,h:768,category:'Ảnh lớp',caption:'',alt:'Ảnh lớp B1K40 trong phòng học',focal:'50% 58%',circle:{left:'4%',top:'32%',width:'92%',height:'62%'}},
  {local:1,no:'02',file:'/assets/photos/b1k40-02-1024.webp',thumb:'/assets/photos/b1k40-02-640.webp',w:1024,h:768,category:'Ảnh lớp',caption:'',alt:'Ảnh bạn học B1K40 trong lớp',focal:'48% 36%'},
  {local:1,no:'06',file:'/assets/photos/b1k40-06-1024.webp',thumb:'/assets/photos/b1k40-06-640.webp',w:1024,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh thành viên B1K40',focal:'52% 28%'},
  {local:1,no:'04',file:'/assets/photos/b1k40-04-1024.webp',thumb:'/assets/photos/b1k40-04-640.webp',w:1024,h:625,category:'Ảnh lớp',caption:'',alt:'Ảnh tập thể B1K40',focal:'50% 54%'},
  {local:1,no:'05',file:'/assets/photos/b1k40-05-1024.webp',thumb:'/assets/photos/b1k40-05-640.webp',w:1024,h:667,category:'Ảnh lớp',caption:'',alt:'Ảnh tập thể B1K40',focal:'50% 48%'},
  {local:1,no:'03',file:'/assets/photos/b1k40-03-1024.webp',thumb:'/assets/photos/b1k40-03-640.webp',w:1024,h:768,category:'Ảnh lớp',caption:'',alt:'Ảnh tập thể B1K40',focal:'50% 46%'},
  {local:1,no:'08',file:'/assets/photos/b1k40-08-1024.webp',thumb:'/assets/photos/b1k40-08-640.webp',w:1024,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh lớp B1K40',focal:'50% 42%'},
  {local:1,no:'11',file:'/assets/photos/b1k40-11-1024.webp',thumb:'/assets/photos/b1k40-11-640.webp',w:1020,h:1020,category:'Ảnh lớp',caption:'',alt:'Ảnh bên cửa sổ lớp B1K40',focal:'28% 58%'},
  {local:1,no:'13',file:'/assets/photos/b1k40-13-1024.webp',thumb:'/assets/photos/b1k40-13-640.webp',w:768,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh giờ học lớp B1K40',focal:'52% 42%'},
  {local:1,no:'14',file:'/assets/photos/b1k40-14-1024.webp',thumb:'/assets/photos/b1k40-14-640.webp',w:507,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh thành viên B1K40 cầm huy chương',focal:'52% 28%'},
  {local:1,no:'16',file:'/assets/photos/b1k40-16-1024.webp',thumb:'/assets/photos/b1k40-16-640.webp',w:576,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh khoảnh khắc sân trường B1K40',focal:'48% 46%'},
  {local:1,no:'17',file:'/assets/photos/b1k40-17-1024.webp',thumb:'/assets/photos/b1k40-17-640.webp',w:576,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh sân trường B1K40',focal:'48% 44%'},
  {local:1,no:'12',file:'/assets/photos/b1k40-12-1024.webp',thumb:'/assets/photos/b1k40-12-640.webp',w:768,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh khoảnh khắc lớp B1K40',focal:'52% 26%'},
  {local:1,no:'15',file:'/assets/photos/b1k40-15-1024.webp',thumb:'/assets/photos/b1k40-15-640.webp',w:576,h:1024,category:'Ảnh lớp',caption:'',alt:'Ảnh cận cảnh trong lớp B1K40',focal:'48% 42%'},
  {local:1,no:'09',file:'/assets/photos/b1k40-09-1024.webp',thumb:'/assets/photos/b1k40-09-640.webp',w:1024,h:576,category:'Ảnh lớp',caption:'',alt:'Ảnh cận cảnh thành viên B1K40',focal:'50% 42%'},
  {local:1,no:'10',file:'/assets/photos/b1k40-10-1024.webp',thumb:'/assets/photos/b1k40-10-640.webp',w:1024,h:576,category:'Ảnh lớp',caption:'',alt:'Ảnh cận cảnh thành viên B1K40',focal:'56% 40%'}
];
let SLOTS_CFG={pages:[],slots:[]};
async function loadPhotos(){
  try{const r=await fetch('/assets/photos/manifest.json',{cache:'no-cache'});if(r.ok){const d=await r.json();if(Array.isArray(d)&&d.length)CLASS_PHOTOS=d}}catch(e){}
  return CLASS_PHOTOS;
}
async function loadSlots(){
  try{const r=await fetch('/assets/slots.json',{cache:'no-cache'});if(r.ok){const d=await r.json();if(d&&Array.isArray(d.slots))SLOTS_CFG=d}}catch(e){}
  return SLOTS_CFG;
}
function resolveSlot(slotId,apiMem=[]){
  const slot=(SLOTS_CFG.slots||[]).find(s=>s.id===slotId)||null;
  const placed=[];
  for(const m of (apiMem||[])){
    const p=(m.placements||[]).find(x=>x.slot_id===slotId);
    if(p)placed.push({m,p});
  }
  placed.sort((a,b)=>(Number(a.p.ord)||0)-(Number(b.p.ord)||0)||(Number(b.m.id)-Number(a.m.id)));
  if(placed.length){
    return{
      slot,
      items:placed.map(({m,p})=>({
        fromDb:true,
        photo:m,
        src:up(m.file,m),
        thumb:up(m.thumb||m.file,m),
        focal:(Number(p.focal_x)??50)+'% '+(Number(p.focal_y)??50)+'%',
        zoom:Math.max(1,Math.min(3,Number(p.zoom)||1)),
        w:m.w||1024,
        h:m.h||768,
        alt:m.title||m.caption||'Ảnh lớp B1K40',
        no:String(m.id)
      }))
    };
  }
  const defs=(slot&&slot.defaults)||[];
  const byNo=new Map(CLASS_PHOTOS.map(cp=>[String(cp.no),cp]));
  return{
    slot,
    items:defs.map(d=>{
      const cp=byNo.get(String(d.no));
      if(!cp)return null;
      return{
        fromDb:false,
        photo:cp,
        src:cp.file,
        thumb:cp.thumb||cp.file,
        focal:(d.focal_x??50)+'% '+(d.focal_y??50)+'%',
        zoom:Math.max(1,Math.min(3,Number(d.zoom)||1)),
        w:cp.w||1024,
        h:cp.h||768,
        alt:cp.alt||('Ảnh lớp B1K40 — khung '+cp.no),
        no:cp.no
      };
    }).filter(Boolean)
  };
}
function applyImgPlacement(img,item,eager){
  if(!img||!item)return;
  if(img.getAttribute('src')!==item.src)img.src=item.src;
  if(item.w)img.width=item.w;
  if(item.h)img.height=item.h;
  if(item.alt)img.alt=item.alt;
  img.loading=eager?'eager':'lazy';
  img.decoding='async';
  img.classList.add('slot-img');
  img.style.setProperty('--focal',item.focal||'50% 48%');
  img.style.setProperty('--slot-zoom',String(item.zoom||1));
}
function renderSlot(slotId,el,opts={}){
  if(!el)return;
  const apiMem=opts.apiMem||[];
  const all=opts.all||[...CLASS_PHOTOS,...apiMem];
  const {slot,items}=resolveSlot(slotId,apiMem);
  if(!items.length){
    if(opts.emptySection)opts.emptySection.hidden=true;
    else if(el.dataset.slotHideEmpty==='1')el.hidden=true;
    return;
  }
  const mode=opts.mode||el.dataset.slotMode||'multi';
  if(mode==='hero-slides'||mode==='story-slides'){
    const slideSel=mode==='hero-slides'?'.hero-slide':'.story-slide';
    const slides=$$(slideSel,el);
    slides.forEach((sl,idx)=>{
      const it=items[idx%items.length];
      if(!it)return;
      sl.dataset.no=it.no;
      const img=$('img',sl);
      if(img)applyImgPlacement(img,it,mode==='hero-slides'&&idx===0);
    });
    const tag=$('.frame-tag',el);
    if(tag&&items[0])tag.textContent=items[0].no;
    const btn=$('.photo-btn',el);
    if(btn&&items[0])btn.dataset.photoNo=items[0].no;
    return;
  }
  if(mode==='single'){
    const it=items[0];
    const img=$('img',el);
    if(img)applyImgPlacement(img,it,false);
    const btn=$('.photo-btn',el);
    if(btn){
      btn.dataset.photoNo=it.no;
      btn.onclick=()=>{const i=all.findIndex(p=>String(p.no||p.id)===String(it.no));openLb(all,i>=0?i:0)};
    }
    const tag=$('.frame-tag',el);
    if(tag)tag.textContent=it.no;
    return;
  }
  const figs=$$('figure.photo-box',el);
  if(figs.length&&mode==='multi'){
    figs.forEach((fig,idx)=>{
      const it=items[idx];
      if(!it)return;
      const img=$('img',fig);
      if(img)applyImgPlacement(img,it,false);
      const btn=$('.photo-btn',fig);
      if(btn){
        btn.dataset.photoNo=it.no;
        btn.onclick=()=>{const i=all.findIndex(p=>String(p.no||p.id)===String(it.no));openLb(all,i>=0?i:0)};
      }
      const tag=$('.frame-tag',fig);
      if(tag)tag.textContent=it.no;
    });
    return;
  }
  // stack / gallery mode: rebuild figure list cleanly from items
  const mob=matchMedia('(max-width:760px)').matches;
  const ratio=slot?(mob?slot.ratio_390:slot.ratio_1440):'4 / 3';
  el.replaceChildren(...items.map((it,idx)=>{
    const img=h('img',{src:it.src,width:it.w,height:it.h,alt:it.alt,loading:idx===0?'eager':'lazy',decoding:'async',className:'slot-img'});
    img.style.setProperty('--focal',it.focal);
    img.style.setProperty('--slot-zoom',String(it.zoom));
    const btn=h('button',{className:'photo-btn',type:'button','data-photo-no':it.no,'data-cursor':'XEM','aria-label':'Xem khung '+it.no,onclick:()=>{
      const i=all.findIndex(p=>String(p.no||p.id)===String(it.no));
      openLb(all,i>=0?i:0);
    }},img);
    const fig=h('figure',{className:'photo-box slot-card m-rise'},btn,h('span',{className:'frame-tag'},it.no));
    if(ratio)btn.style.aspectRatio=ratio;
    return fig;
  }));
}
function renderAllSlots(apiMem,all){
  $$('[data-slot]').forEach(el=>renderSlot(el.dataset.slot,el,{apiMem,all}));
}

const FALLBACK={class_name:'B1K40 · B1asting Elements',grad_date:'',tagline:'Khu vườn nhỏ nơi thanh xuân vẫn đang nở hoa.',fb1:'https://www.facebook.com/k40b1astingelements',fb2:''};
const resolveSettings=s=>{
  const out={...FALLBACK,...(s||{})};
  if(!out.class_name||out.class_name==='Lớp của chúng mình')out.class_name=FALLBACK.class_name;
  if(!out.tagline||out.tagline.startsWith('Ảnh, bạn bè, thầy cô'))out.tagline=FALLBACK.tagline;
  if(!out.fb1)out.fb1=FALLBACK.fb1;
  return out;
};

// Âm thanh (tắt mặc định, lưu localStorage)
const sfx={on:(()=>{try{return localStorage.getItem('sfx')==='1'}catch(e){return false}})(),ctx:null,
  init(){if(!this.ctx){try{this.ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}return this.ctx},
  burst(dur,f0,f1,gain){const c=this.ctx;if(!c)return;const n=c.createBufferSource(),len=Math.floor(c.sampleRate*dur),b=c.createBuffer(1,len,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);n.buffer=b;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(f0,c.currentTime);bp.frequency.exponentialRampToValueAtTime(f1,c.currentTime+dur);const g=c.createGain();g.gain.value=gain;n.connect(bp);bp.connect(g);g.connect(c.destination);n.start()},
  shutter(){if(!this.on||!this.init())return;this.burst(.05,2400,900,.45);setTimeout(()=>this.burst(.07,1200,500,.35),70)},
  page(){if(!this.on||!this.init())return;this.burst(.28,1800,300,.2)},
  toggle(){this.on=!this.on;try{localStorage.setItem('sfx',this.on?'1':'0')}catch(e){}if(this.on&&this.init()){if(this.ctx.resume)this.ctx.resume();this.shutter()}}};

const NS='http://www.w3.org/2000/svg';
function svgEl(cls,vb,paths,useGrease){
  const s=document.createElementNS(NS,'svg');
  s.setAttribute('class',cls);s.setAttribute('viewBox',vb);s.setAttribute('preserveAspectRatio','none');s.setAttribute('aria-hidden','true');
  paths.forEach(([d,pc])=>{const p=document.createElementNS(NS,'path');p.setAttribute('d',d);if(pc)p.setAttribute('class',pc);if(useGrease)p.setAttribute('filter','url(#grease)');s.append(p)});
  return s;
}
function ensureSvgDefs(){
  if($('#b1-svg-defs'))return;
  const w=document.createElement('div');
  w.innerHTML='<svg id="b1-svg-defs" class="b1-defs" width="0" height="0" aria-hidden="true" focusable="false" xmlns="'+NS+'">'
    +'<filter id="toner" color-interpolation-filters="sRGB">'
    +'<feColorMatrix type="matrix" values=".2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  0 0 0 1 0"/>'
    +'<feComponentTransfer><feFuncR type="linear" slope="1.45" intercept="-.16"/><feFuncG type="linear" slope="1.45" intercept="-.16"/><feFuncB type="linear" slope="1.45" intercept="-.16"/></feComponentTransfer>'
    +'<feComponentTransfer><feFuncR type="table" tableValues=".561 .984"/><feFuncG type="table" tableValues=".039 .867"/><feFuncB type="table" tableValues=".106 .878"/></feComponentTransfer>'
    +'</filter>'
    +'<filter id="grease" x="-15%" y="-15%" width="130%" height="130%">'
    +'<feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="7" result="warp"/>'
    +'<feDisplacementMap in="SourceGraphic" in2="warp" scale="6" xChannelSelector="R" yChannelSelector="G" result="moved"/>'
    +'<feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed="3" result="wax"/>'
    +'<feColorMatrix in="wax" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.3" result="waxA"/>'
    +'<feComposite in="moved" in2="waxA" operator="in"/>'
    +'</filter></svg>';
  document.body.prepend(w.firstElementChild);
}

// Tạo các nút chuẩn V6 (Mục 8)
function mkMusicBtn(){
  const slash=svgEl('btn-music-slash','0 0 24 20',[['M2 18 L22 2','']],false);
  const bars=h('span',{className:'btn-music-bars','aria-hidden':'true'},h('i'),h('i'),h('i'),h('i'),slash);
  return h('button',{className:'btn-music',type:'button','aria-pressed':String(sfx.on),'aria-label':'Bật hoặc tắt âm thanh'},h('span',{},'NHẠC'),bars);
}
function mkSearchBtn(onclick){
  return h('button',{className:'btn-search',type:'button','aria-label':'Tìm kiếm',onclick},h('span',{},'Tìm'),h('kbd',{},'/'));
}
function mkHandNav(type,label,onclick){
  const paths={
    prev:'M18 11 C13 11,8 11,4 11 M10 5 C7 8,5 10,3 11 C6 13,8 15,10 17',
    next:'M4 11 C9 11,14 11,18 11 M12 5 C15 8,17 10,19 11 C16 13,14 15,12 17',
    close:'M4 4 C9 9,14 14,18 18 M18 4 C13 9,9 14,4 18',
    zoom:'M9 3 C14 3,16 6,16 10 C16 14,13 16,9 16 C5 16,3 13,3 9 C3 5,6 3,9 3 M14 14 L20 20'
  };
  const s=svgEl('','0 0 22 22',[[paths[type]||paths.close,'']],false);
  return h('button',{className:'btn-hand-nav',type:'button','aria-label':label,onclick},s);
}
// A.7 Nét bút chì mỡ đã bake sẵn (đường cong gợn hữu cơ, KHÔNG dùng SVG filter khi animate -> 0 long task)
const BAKED_RING='M14 34 L12 24 L18 14 L38 8 L68 6 L108 5 L146 7 L180 11 L204 19 L212 31 L208 44 L192 54 L158 58 L112 60 L64 58 L28 52 L11 42 L13 28 L26 17 L56 10';
const BAKED_UL='M2 8 L24 6 L48 9 L76 5 L106 8 L138 5 L168 9 L196 5 L218 7';
const BAKED_TAB='M10 22 L11 12 L24 6 L52 4 L84 5 L106 9 L114 19 L111 32 L98 39 L68 41 L34 39 L14 33 L9 22';
const BAKED_PHOTO_RING='M8 50 L10 28 L22 13 L46 6 L72 8 L90 19 L95 44 L92 70 L78 88 L52 94 L24 89 L10 73 L7 50 L11 32 L24 16';

function enhanceButtons(root=document){
  $$('.btn-cta',root).forEach(b=>{
    if(b.querySelector('.btn-cta-svg'))return;
    const s=document.createElementNS(NS,'svg');
    s.setAttribute('class','btn-cta-svg');s.setAttribute('viewBox','0 0 220 64');s.setAttribute('preserveAspectRatio','none');s.setAttribute('aria-hidden','true');
    const mk=document.createElementNS(NS,'path');mk.setAttribute('class','btn-cta-mark');mk.setAttribute('d','M10 54 L54 51 L108 55 L162 50 L208 52');
    const g=document.createElementNS(NS,'g');g.setAttribute('class','ring-wrap');
    const rg=document.createElementNS(NS,'path');rg.setAttribute('class','btn-cta-ring');rg.setAttribute('d',BAKED_RING);
    g.append(rg);s.append(mk,g);b.append(s);
    if(!b.querySelector('.btn-cta-arrow'))b.append(svgEl('btn-cta-arrow','0 0 24 18',[['M2 9 C8 9,14 9,20 9 M14 3 C17 6,19 8,21 9 C18 11,16 13,14 15','']],false));
  });
  $$('.link-pen,.btn-sub',root).forEach(a=>{
    if(a.querySelector('.link-pen-svg'))return;
    a.append(svgEl('link-pen-svg','0 0 200 10',[['M2 7 L64 5 L134 8 L198 5','link-pen-base'],['M2 6 L68 4 L138 8 L198 5','link-pen-bold']],false));
  });
  $$('.btn-danger',root).forEach(b=>{
    if(b.querySelector('.btn-danger-strike'))return;
    b.append(svgEl('btn-danger-strike','0 0 200 10',[['M2 6 L58 4 L142 7 L198 4','']],false));
  });
  $$('.tab-pen',root).forEach(t=>{
    if(t.querySelector('.tab-pen-svg'))return;
    t.append(svgEl('tab-pen-svg','0 0 120 44',[[BAKED_TAB,'']],false));
  });
  $$('.btn-ink',root).forEach(b=>{
    if(b.querySelector('.ink-dots'))return;
    b.append(h('span',{className:'ink-dots','aria-hidden':'true'},h('i'),h('i'),h('i')));
    b.append(svgEl('ink-tick','0 0 20 18',[['M3 10 L8 15 L17 4','']],false));
    b.addEventListener('pointerdown',e=>{
      if(RM||b.disabled)return;
      const r=b.getBoundingClientRect(),sp=h('span',{className:'ink-ripple','aria-hidden':'true'});
      sp.style.setProperty('--rx',Math.round(e.clientX-r.left)+'px');
      sp.style.setProperty('--ry',Math.round(e.clientY-r.top)+'px');
      b.append(sp);setTimeout(()=>sp.remove(),420);
    });
  });
}

// ---- Mục lục zine V6 (Mục 9 + E7) ----
const NAV_ITEMS=[
  {u:'/',t:'Trang chủ',sz:'zn-lg',img:'/assets/photos/b1k40-07-640.webp',cap:'07'},
  {u:'/film-roll/',t:'Cuộn phim',sz:'zn-lg',img:'/assets/photos/b1k40-01-640.webp',cap:'01'},
  {u:'/chapters/',t:'Các chương',sz:'zn-md',img:'/assets/photos/b1k40-05-640.webp',cap:'05'},
  {u:'/the-cast/',t:'Thành viên',sz:'zn-lg',img:'/assets/photos/b1k40-04-640.webp',cap:'04'},
  {u:'/stories/',t:'Chuyện lớp',sz:'zn-md',img:'/assets/photos/b1k40-08-640.webp',cap:'08'},
  {u:'/yearbook/',t:'Kỷ yếu',sz:'zn-lg',img:'/assets/photos/b1k40-03-640.webp',cap:'03'},
  {u:'/letters/',t:'Hộp thư',sz:'zn-md',img:'/assets/photos/b1k40-02-640.webp',cap:'02'},
  {u:'/playlists/',t:'Nhạc của lớp',sz:'zn-sm',img:'',cap:''},
  {u:'/guestbook/',t:'Lưu bút',sz:'zn-lg',img:'/assets/photos/b1k40-06-640.webp',cap:'06'},
  {u:'/about/',t:'Về B1K40',sz:'zn-sm',img:'/assets/b1k40-cover-480.webp',cap:'B1asting Elements'}
];

let openSearchFn=null,openNavFn=null;

function searchUI(){
  const inp=h('input',{className:'sin',type:'search',placeholder:'Gõ tên mục, bạn bè hoặc câu chuyện…',autocomplete:'off'});inp.setAttribute('aria-label','Tìm kiếm');
  const res=h('div',{className:'sres'}),closeB=mkHandNav('close','Đóng tìm kiếm',()=>close());
  const box=h('div',{className:'b1-search-dlg',role:'dialog','aria-label':'Tìm kiếm'},h('div',{className:'sin-wrap'},inp,closeB),res);
  document.body.append(box);
  const open=()=>{document.body.classList.add('search-open');box.classList.add('on');inp.value='';render('');setTimeout(()=>inp.focus(),40)};
  const close=()=>{document.body.classList.remove('search-open');box.classList.remove('on')};
  openSearchFn=open;
  let t;inp.oninput=()=>{clearTimeout(t);t=setTimeout(()=>render(inp.value),100)};
  addEventListener('keydown',e=>{
    if(e.key==='Escape')close();
    const typing=/input|textarea|select/i.test(e.target.tagName);
    if((e.key==='/'&&!typing)||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();open()}
  });
  const render=async q=>{
    const s=norm(q.trim());
    if(!s){res.replaceChildren(h('p',{className:'sh'},'Gõ tên mục (Cuộn phim, Lưu bút, Kỷ yếu…), tên bạn bè hoặc câu chuyện.'));return}
    const pages=NAV_ITEMS.filter(x=>norm(x.t).includes(s));
    const [mem,mb2,st,ch]=await Promise.all(['memories','members','stories','chapters'].map(getData));
    const people=mb2.filter(x=>norm([x.name,x.nick,x.quote].join(' ')).includes(s));
    const chs=ch.filter(c=>norm([c.title,c.subtitle,c.period].join(' ')).includes(s));
    const sts=st.filter(x=>norm([x.text,x.author].join(' ')).includes(s));
    const G=[],grp=(tt,...k)=>G.push(h('section',{className:'sg'},h('h4',{},tt),...k));
    if(pages.length)grp('Mục lục',...pages.map((x,i)=>h('a',{className:'spl',href:x.u,onclick:()=>close()},h('span',{},x.t),h('span',{className:'sh'},String(i+1).padStart(2,'0')))));
    if(people.length)grp('Thành viên',h('div',{className:'sppl'},...people.slice(0,8).map(m=>h('button',{type:'button',className:'spp',onclick:()=>{close();profile(m)}},h('b',{},m.name),h('i',{},m.nick||'')))));
    if(chs.length)grp('Các chương',...chs.slice(0,6).map(c=>h('a',{className:'spl',href:'/chapter/?s='+encodeURIComponent(c.slug)},c.title)));
    if(sts.length)grp('Chuyện lớp',...sts.slice(0,6).map(x=>h('a',{className:'spl',href:'/stories/'},x.text.slice(0,80)+(x.text.length>80?'…':''))));
    res.replaceChildren(...(G.length?G:[h('p',{className:'sh'},'Không tìm thấy kết quả.')]));
  };
}

function chrome(set){
  if(document.body.dataset.page==='classic')return;
  ensureSvgDefs();
  const mainEl=$('main');if(mainEl&&!mainEl.id)mainEl.id='main';
  const curPath=location.pathname;
  const sfxBtns=[];
  const syncSfx=()=>sfxBtns.forEach(b=>b.setAttribute('aria-pressed',String(sfx.on)));

  // 7. Wordmark B1K40 góc trái trên
  const wm=h('a',{className:'b1-wm',href:'/','aria-label':'Về trang chủ B1K40'},
    h('img',{className:'b1-wm-logo',src:'/assets/b1k40-logo-128.webp',width:36,height:36,alt:'Logo B1K40'}),
    h('span',{className:'b1-wm-stack'},
      h('span',{className:'b1-wm-text','data-text':'B1K40'},'B1K40'),
      h('span',{className:'b1-wm-sub'},'Blasting Elements')
    )
  );
  const m1=mkMusicBtn();m1.onclick=()=>{sfx.toggle();syncSfx()};sfxBtns.push(m1);
  const s1=mkSearchBtn(()=>{if(openSearchFn)openSearchFn()});
  const head=h('header',{className:'b1-head'},wm,h('div',{className:'b1-head-tools'},s1,m1));

  // 8.5 Tab chỉ mục "Mục lục" mép phải xoay dọc
  const tabX=svgEl('tab-x','0 0 18 18',[['M3 3 L15 15 M15 3 L3 15','']],false);
  const tabTxt=h('span',{},'Mục lục');
  const edgeTab=h('button',{className:'nav-edge-tab',type:'button','aria-expanded':'false','aria-controls':'zine-nav','aria-label':'Mở mục lục B1K40'},tabX,tabTxt);

  // 9. Mục lục zine toàn màn hình — MẶC ĐỊNH ẨN; nửa phải tự đổi ảnh (I7) khi mở mà chưa hover
  const DEF_IMG='/assets/photos/b1k40-07-640.webp',DEF_CAP='07 · B1K40';
  const prevImg=h('img',{src:DEF_IMG,alt:'Ảnh xem trước B1K40'}),prevCap=h('figcaption',{},DEF_CAP),prevFig=h('figure',{className:'zn-prev show'},prevImg,prevCap);
  const stage=h('aside',{className:'zn-stage','aria-hidden':'true'},prevFig);
  let prevHover=false,prevIdx=0,prevTimer=0;
  const swapPrev=(img,cap)=>{
    prevFig.classList.remove('show');
    setTimeout(()=>{prevImg.src=img||DEF_IMG;prevCap.textContent=img?(cap||''):DEF_CAP;prevFig.classList.add('show')},160);
  };
  const showPrev=(img,cap)=>{prevHover=true;prevImg.src=img||DEF_IMG;prevCap.textContent=img?(cap||''):DEF_CAP;prevFig.classList.add('show')};
  const resetPrev=()=>{prevHover=false;prevImg.src=DEF_IMG;prevCap.textContent=DEF_CAP;prevFig.classList.add('show')};
  const startPrevCycle=()=>{
    clearInterval(prevTimer);
    prevTimer=setInterval(()=>{
      if(prevHover||!nav.classList.contains('open'))return;
      if(window.B1Motion&&(!window.B1Motion.isEnabled()||!window.B1Motion.getEffects().I7))return;
      if(document.documentElement.classList.contains('motion-no-idle'))return;
      prevIdx=(prevIdx+1)%CLASS_PHOTOS.length;
      const p=CLASS_PHOTOS[prevIdx];
      swapPrev(p.thumb||p.file,p.no+' · B1K40');
    },3500);
  };
  const stopPrevCycle=()=>{clearInterval(prevTimer);prevTimer=0};

  const ul=h('ol',{className:'zn-list'},...NAV_ITEMS.map((it,idx)=>{
    const isCur=it.u===curPath||(it.u==='/chapters/'&&curPath==='/chapter/');
    const label=h('span',{className:'zn-label'},it.t,svgEl('zn-ul','0 0 220 14',[[BAKED_UL,'']],false));
    const a=h('a',{className:'zn-link',href:it.u},label,h('span',{className:'zn-num'},String(idx+1).padStart(2,'0')));
    if(isCur)a.setAttribute('aria-current','page');
    a.addEventListener('pointerenter',()=>showPrev(it.img,it.cap));
    a.addEventListener('focus',()=>{if(nav.dataset.openedByKey==='1')showPrev(it.img,it.cap)});
    a.addEventListener('pointerleave',()=>{prevHover=false});
    const li=h('li',{className:'zn-item '+it.sz},a);
    li.style.transitionDelay=(idx*40)+'ms';
    return li;
  }));

  const extraLinks=[['/upload/','Gửi ảnh tự do'],['/secret/','Phòng kín'],['/contribute/','Đóng góp kỷ niệm']].map(([u,t])=>{
    const a=h('a',{href:u},t);if(u===curPath)a.setAttribute('aria-current','page');
    a.addEventListener('pointerenter',resetPrev);return a;
  });
  const znExtraBox=h('div',{className:'zn-extra'},...extraLinks);

  // Hai công tắc riêng ở chân menu: CHUYỂN ĐỘNG (bật mặc định) & HIỆU ỨNG PHIM (tắt mặc định) + Tìm/Nhạc mobile
  const motBtn=h('button',{className:'link-pen',type:'button','data-motion-toggle':'1','aria-pressed':'true',onclick:()=>{if(window.B1Motion)window.B1Motion.toggle()}},'CHUYỂN ĐỘNG: BẬT');
  const fxBtn=h('button',{className:'link-pen',type:'button','data-fx-toggle':'1','aria-pressed':'false',onclick:()=>{if(window.B1Atmos)window.B1Atmos.toggle()}},'HIỆU ỨNG PHIM: TẮT');
  const m3=mkMusicBtn();m3.onclick=()=>{sfx.toggle();syncSfx()};sfxBtns.push(m3);
  const s3=mkSearchBtn(()=>{toggleNav(false);if(openSearchFn)openSearchFn()});
  const mobTools=h('div',{className:'zn-mob-tools'},s3,m3);
  const fxRow=h('div',{className:'zn-fx-row'},motBtn,fxBtn,mobTools);

  // Header bên trong menu dùng chính Wordmark B1K40, KHÔNG có ô vuông × trùng lặp
  const menuWm=wm.cloneNode(true);
  const m2=mkMusicBtn();m2.onclick=()=>{sfx.toggle();syncSfx()};sfxBtns.push(m2);
  const s2=mkSearchBtn(()=>{toggleNav(false);if(openSearchFn)openSearchFn()});
  const zineTop=h('div',{className:'zn-top'},menuWm,h('div',{className:'zn-acts'},s2,m2));
  const nav=h('nav',{className:'zine-nav',id:'zine-nav','aria-label':'Mục lục B1K40','aria-hidden':'true',hidden:true},zineTop,h('div',{},ul,znExtraBox,fxRow),stage);

  let closeTm=0;
  const toggleNav=open=>{
    clearTimeout(closeTm);
    edgeTab.setAttribute('aria-expanded',String(open));
    tabTxt.textContent=open?'Đóng':'Mục lục';
    document.body.classList.toggle('menu-open',open);
    if(open){
      nav.hidden=false;nav.setAttribute('aria-hidden','false');prevHover=false;prevIdx=0;resetPrev();
      requestAnimationFrame(()=>nav.classList.add('open'));
      startPrevCycle();
      const firstLink=$('.zn-link',nav);if(firstLink)setTimeout(()=>firstLink.focus(),60);
    }else{
      stopPrevCycle();
      nav.classList.remove('open');nav.setAttribute('aria-hidden','true');
      closeTm=setTimeout(()=>{nav.hidden=true},320);
      edgeTab.focus();
    }
  };
  openNavFn=()=>toggleNav(true);
  edgeTab.onclick=()=>toggleNav(!nav.classList.contains('open'));
  nav.onclick=e=>{if(e.target.closest('a'))toggleNav(false)};
  addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open'))toggleNav(false)});

  const skip=h('a',{className:'skip',href:'#main'},'Bỏ qua tới nội dung chính');
  document.body.prepend(skip,head,edgeTab,nav);

  // Hành vi Wordmark: ẩn khi cuộn xuống, hiện khi cuộn lên + tự chọn data-wm-tone (photo vs photo-clear vs dark)
  let lastY=scrollY;
  addEventListener('scroll',()=>{
    const y=scrollY;
    if(y>90&&y>lastY+6)head.classList.add('is-hidden');
    else if(y<lastY-4||y<=40)head.classList.remove('is-hidden');
    if(y<=40&&toneEls.length){applyHeadTone(toneEls[0].dataset.wmTone||toneEls[0].dataset.tone||(initDark?'dark':'paper'))}
    lastY=y;
  },{passive:true});
  const applyHeadTone=rawT=>{
    if(scrollY<=40&&toneEls.length){rawT=toneEls[0].dataset.wmTone||toneEls[0].dataset.tone||rawT}
    const resolved=(rawT==='darkroom'||rawT==='wine'||rawT==='dusk'||rawT==='night'||rawT==='dark')?'dark':(rawT||'paper');
    wm.setAttribute('data-wm-tone',resolved);
    head.setAttribute('data-head-tone',resolved);
  };
  const initDark=document.body.classList.contains('tone-dark')||['darkroom','night'].includes(document.body.dataset.atmos||'');
  const toneEls=$$('[data-wm-tone],[data-tone]');
  if(toneEls.length){
    const firstT=toneEls[0].dataset.wmTone||toneEls[0].dataset.tone;
    applyHeadTone(firstT||(initDark?'dark':'paper'));
  }else if(initDark){
    applyHeadTone('dark');
  }
  const tio=('IntersectionObserver'in window&&toneEls.length)?new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){const t=e.target.dataset.wmTone||e.target.dataset.tone;applyHeadTone(t)}})},{rootMargin:'0px 0px -85% 0px'}):null;
  if(tio)toneEls.forEach(el=>tio.observe(el));

  // 9. Footer chung: KHÔNG lặp khẩu hiệu; S9 dải tên lớp + R5 3 cụm link trồi lên + dòng tên lớp
  const fb=[[safeUrl(set.fb1),'Facebook B1K40'],[safeUrl(set.fb2),'Facebook 2']].filter(a=>a[0]).map(a=>h('li',{},h('a',{href:a[0],target:'_blank',rel:'noopener noreferrer'},a[1])));
  const col=(title,items)=>h('div',{className:'b1-foot-col'},h('h2',{},title),h('ul',{className:'m-foot-stagger'},...items));
  const tickStr='B1K40 · B1ASTING ELEMENTS · THPT CHUYÊN LÊ QUÝ ĐÔN';
  if(!$('#b1-footer')){
    const ftTone=initDark?'dark':'paper';
    const ft=h('footer',{id:'b1-footer',className:'b1-foot','data-wm-tone':ftTone,'data-tone':initDark?'darkroom':'noon'},
      h('div',{className:'b1-foot-ticker m-idle','aria-hidden':'true'},
        h('div',{className:'b1-foot-track'},h('span',{},tickStr),h('span',{},tickStr),h('span',{},tickStr),h('span',{},tickStr))
      ),
      h('div',{className:'b1-foot-groups'},
        col('Khám phá',[['/','Trang chủ'],['/film-roll/','Cuộn phim'],['/chapters/','Các chương'],['/yearbook/','Kỷ yếu']].map(([u,t])=>h('li',{},h('a',{href:u},t)))),
        col('Kỷ niệm',[['/the-cast/','Thành viên'],['/stories/','Chuyện lớp'],['/letters/','Hộp thư'],['/playlists/','Nhạc của lớp'],['/guestbook/','Lưu bút']].map(([u,t])=>h('li',{},h('a',{href:u},t)))),
        col('Khác',[['/about/','Về B1K40'],['/upload/','Gửi ảnh tự do'],['/secret/','Phòng kín'],['/contribute/','Đóng góp kỷ niệm']].map(([u,t])=>h('li',{},h('a',{href:u},t))).concat(fb))
      ),
      h('p',{className:'b1-foot-sign'},'B1K40 · B1asting Elements · THPT Chuyên Lê Quý Đôn')
    );
    document.body.append(ft);
    if(tio)tio.observe(ft);
  }
  searchUI();
  safe('/me',{admin:false}).then(me=>{
    if(!me||!me.admin)return;
    const admNav=h('a',{href:'/admin/'},'Quản trị');
    if(curPath==='/admin/')admNav.setAttribute('aria-current','page');
    znExtraBox.append(admNav);
    const ftCols=$$('#b1-footer .b1-foot-col');
    const lastUl=ftCols[2]&&$('ul',ftCols[2]);
    if(lastUl)lastUl.append(h('li',{},h('a',{href:'/admin/'},'Quản trị')));
  });
  if(window.B1Motion)window.B1Motion.refresh();
}

// ---- Motion observers (E1, E2, E3, E5, E6, E11) ----
function initMotion(){
  const items=$$('.e-develop,.e-mask,.e-draw,.e-place');
  if(RM||!('IntersectionObserver'in window)){items.forEach(el=>el.classList.add('is-in'));return}
  const io=new IntersectionObserver(es=>{
    let st=0;
    es.forEach(e=>{
      if(!e.isIntersecting)return;
      const el=e.target;
      if(el.classList.contains('e-place')||el.classList.contains('e-mask')){
        el.style.transitionDelay=(Math.min(st++,5)*60)+'ms';
      }
      el.classList.add('is-in');
      io.unobserve(el);
    });
  },{threshold:.12});
  items.forEach(el=>io.observe(el));

  // E11 Con trỏ chữ "XEM" trên ảnh lớn (chỉ thiết bị có chuột fine)
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    const cur=h('div',{className:'b1-cursor','aria-hidden':'true'},'XEM');
    document.body.append(cur);
    addEventListener('pointermove',e=>{cur.style.transform='translate3d('+(e.clientX+14)+'px,'+(e.clientY+14)+'px,0)'},{passive:true});
    document.addEventListener('pointerover',e=>{const t=e.target.closest('[data-cursor]');cur.classList.toggle('on',!!t);if(t)cur.textContent=t.dataset.cursor||'XEM'},{passive:true});
    document.addEventListener('mouseleave',()=>cur.classList.remove('on'));
  }
}

// ---- Lightbox + Projector ----
let LB,LBl=[],LBi=0;
function mkLb(){
  const st=h('div',{className:'stage'}),m=h('p'),n=h('span',{className:'n'});
  const go=d=>{LBi=(LBi+d+LBl.length)%LBl.length;drawLb()},sx={x:0};
  LB=h('dialog',{className:'lb','aria-label':'Xem ảnh'},st,h('div',{className:'bar'},m,h('div',{className:'ctl'},mkHandNav('prev','Ảnh trước',()=>go(-1)),n,mkHandNav('next','Ảnh sau',()=>go(1)),mkHandNav('close','Đóng',()=>LB.close()))));
  LB.go=go;LB.st=st;LB.m=m;LB.n=n;LB.pp=h('div',{className:'lbpp'});LB.append(LB.pp);
  st.onpointerdown=e=>sx.x=e.clientX;st.onpointerup=e=>{const d=e.clientX-sx.x;if(Math.abs(d)>50)go(d<0?1:-1)};
  document.addEventListener('keydown',e=>{if(!LB.open)return;if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1)});
  LB.onclick=e=>{if(e.target===LB)LB.close()};LB.addEventListener('close',()=>{const v=LB.querySelector('video');if(v)v.pause()});document.body.append(LB);
}
function drawLb(){
  const p=LBl[LBi];
  if(p.video){
    const vid=h('video',{className:'lb-video',src:up(p.video,p),poster:up(p.thumb||p.file,p),controls:true,playsInline:true,preload:'metadata'});
    LB.st.replaceChildren(vid);
  }else{
    LB.st.replaceChildren(h('img',{src:up(p.file,p),alt:p.alt||p.title||''}));
  }
  const parts=[p.no?('Khung '+p.no):'',p.video?('Video'+(p.duration?' · '+fmtVidDur(p.duration):'')):'',p.caption||p.title||'',stampOf(p),p.place||''].filter(Boolean);
  LB.m.textContent=parts.join(' · ');
  LB.n.textContent=(LBi+1)+' / '+LBl.length;
}
function openLb(list,i){if(!list||!list.length)return;sfx.shutter();if(!LB)mkLb();LBl=list;LBi=i;drawLb();LB.showModal()}

async function projector(list,set){
  if(!list||!list.length)return;
  const items=[{t:'leader'},...list.map(p=>({t:'photo',p})),{t:'end'}],name=(set&&set.class_name)||'B1K40';
  const layers=h('div',{className:'pj-layers'}),sub=h('p',{className:'pj-sub'}),meta=h('p',{className:'pj-meta'}),tc=h('span',{className:'pj-tc'},'00:00:00'),bar=h('b');
  const pause=h('button',{className:'pj-b',type:'button'},'TẠM DỪNG'),xb=h('button',{className:'pj-b',type:'button'},'ESC');
  const corners=h('div',{className:'pj-corners','aria-hidden':'true'},h('i'),h('i'),h('i'),h('i'));
  const root=h('div',{className:'proj',role:'dialog','aria-label':'Chiếu phim'},
    layers,h('div',{className:'pj-lb-top','aria-hidden':'true'}),h('div',{className:'pj-lb-bot','aria-hidden':'true'}),corners,
    h('div',{className:'pj-top'},tc,h('span',{className:'pj-ctl'},pause,xb)),
    h('div',{className:'pj-cap'},meta,sub),h('div',{className:'pj-bar'},bar)
  );
  document.body.append(root);document.body.classList.add('proj-open');
  requestAnimationFrame(()=>root.classList.add('cine-on'));
  let i=-1,tm=0,paused=false,closed=false,sec=0;
  const fmtTc=s=>[Math.floor(s/3600),Math.floor((s%3600)/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
  const tcIv=setInterval(()=>{if(!paused&&!closed){sec++;tc.textContent=fmtTc(sec)}},1000);
  const dur=it=>it.t==='leader'?1200:it.t==='photo'?5800:3200;
  const next=()=>{if(i===items.length-1)close();else show(i+1)};
  const show=n=>{if(closed)return;clearTimeout(tm);i=(n+items.length)%items.length;const it=items[i],s=h('div',{className:'pj-slide'});
    if(it.t==='leader'){
      const num=h('span',{className:'pj-leader-num'},'3');
      s.append(h('div',{className:'pj-leader'},num,h('p',{className:'pj-meta'},name)));
      setTimeout(()=>{if(!closed)num.textContent='2'},400);
      setTimeout(()=>{if(!closed)num.textContent='1'},800);
    }else if(it.t==='photo'){
      const im=h('img',{className:'pj-img',src:up(it.p.file,it.p),alt:it.p.alt||''});
      im.style.setProperty('--focal',it.p.focal||'50% 48%');
      s.append(im);
    }
    else s.append(h('div',{className:'pj-card'},h('h2',{},'Hết cuộn.'),h('p',{},'Khu vườn nhỏ nơi thanh xuân vẫn đang nở hoa.')));
    layers.append(s);sfx.shutter();requestAnimationFrame(()=>s.classList.add('on'));
    const kids=[...layers.children];kids.slice(0,-2).forEach(x=>x.remove());if(kids.length>1)kids[kids.length-2].classList.remove('on');
    meta.textContent=it.t==='photo'?[it.p.no?('Khung '+it.p.no):'',stampOf(it.p)].filter(Boolean).join(' · '):'';
    sub.textContent=it.t==='photo'?(it.p.caption||it.p.title||''):'';
    bar.style.animation='none';void bar.offsetWidth;bar.style.animation='pjbar '+dur(it)+'ms linear forwards';if(!paused)tm=setTimeout(next,dur(it))};
  const setPause=b=>{paused=b;pause.textContent=b?'TIẾP TỤC':'TẠM DỪNG';root.classList.toggle('paused',b);if(b)clearTimeout(tm);else tm=setTimeout(next,3000)};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='ArrowRight'){clearTimeout(tm);show(i+1)}else if(e.key==='ArrowLeft'){clearTimeout(tm);show(i-1)}else if(e.key===' '){e.preventDefault();setPause(!paused)}};
  function close(){if(closed)return;closed=true;clearTimeout(tm);clearInterval(tcIv);removeEventListener('keydown',key);document.body.classList.remove('proj-open');root.classList.add('out');setTimeout(()=>root.remove(),400)}
  pause.onclick=()=>setPause(!paused);xb.onclick=close;addEventListener('keydown',key);show(0);
}

function profile(m){
  let d=$('#prof');if(!d){d=h('dialog',{id:'prof'});document.body.append(d);d.onclick=e=>{if(e.target===d)d.close()}}
  d.replaceChildren(h('div',{},h('h3',{},m.name),...(m.photo?[h('p',{},h('img',{src:up(m.photo,m),alt:m.name,width:240}))]:[]),...(m.nick?[h('p',{},m.nick)]:[]),...(m.quote?[h('p',{},'“'+m.quote+'”')]:[]),mkHandNav('close','Đóng',()=>d.close())));
  d.showModal();
}

// Trang mẫu /design/components.html interactive demo
function initComponentsDemo(){
  $$('.tabs-pen').forEach(g=>{
    g.addEventListener('click',e=>{
      const b=e.target.closest('.tab-pen');if(!b)return;
      $$('.tab-pen',g).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    });
  });
  const demoBtn=$('#demo-form-btn'),demoMsg=$('#demo-form-msg');
  if(demoBtn&&demoMsg){
    let step=0;
    demoBtn.onclick=()=>{
      step=(step+1)%4;
      demoBtn.classList.remove('is-loading','is-success','is-error');
      const txt=demoBtn.firstChild;
      if(step===1){demoBtn.classList.add('is-loading');txt.textContent='đang gửi ';demoMsg.textContent='Trạng thái đang gửi…'}
      else if(step===2){demoBtn.classList.add('is-success');txt.textContent='đã gửi ';demoMsg.textContent='Đã ghi nhận thành công.'}
      else if(step===3){demoBtn.classList.add('is-error');txt.textContent='Gửi lại ';demoMsg.textContent='Thiếu nội dung, hãy kiểm tra lại.'}
      else{txt.textContent='Gửi lưu bút ';demoMsg.textContent=''}
    };
  }
  const delBtn=$('#demo-del-btn'),delConfirm=$('#demo-del-confirm');
  if(delBtn&&delConfirm){
    delBtn.onclick=()=>{delBtn.hidden=true;delConfirm.hidden=false};
    $('#demo-del-no').onclick=()=>{delConfirm.hidden=true;delBtn.hidden=false};
    $('#demo-del-yes').onclick=()=>{delConfirm.hidden=true;delBtn.hidden=false;$('#demo-del-msg').textContent='Đã xóa (mô phỏng xác nhận ngay trong trang).'};
  }
  const replay=$('#demo-replay-motion');
  if(replay)replay.onclick=()=>{
    $$('.e-develop,.e-mask,.e-draw,.e-place').forEach(el=>el.classList.remove('is-in'));
    setTimeout(()=>$$('.e-develop,.e-mask,.e-draw,.e-place').forEach(el=>el.classList.add('is-in')),80);
  };
}

function initAtmosphereDemo(){
  const hudFps=$('#hud-fps'),hudCnt=$('#hud-layers'),hudMode=$('#hud-mode'),hudAnims=$('#hud-anims');
  const syncHud=()=>{
    const st=window.B1Atmos?window.B1Atmos.getStats():null;
    const ms=window.B1Motion?window.B1Motion.getStats():null;
    if(hudFps)hudFps.textContent=(ms?ms.fps:(st?st.fps:0))+' fps (rAF)';
    if(hudCnt&&st)hudCnt.textContent=String(st.activeLayers);
    if(hudAnims&&ms)hudAnims.textContent=String(ms.activeAnims);
    if(hudMode){
      const mTxt=ms?(ms.reducedMotion?'reduced-motion':ms.idleDegraded?'tự giảm tải idle':ms.enabled?'BẬT':'TẮT'):'—';
      const aTxt=st?(st.queryOff?'?fx=off':st.degraded?'giảm tải':st.enabled?'BẬT':'TẮT'):'—';
      hudMode.textContent='Motion: '+mTxt+' · Phim: '+aTxt;
    }
  };
  setInterval(syncHud,500);syncHud();
  $$('[data-layer-btn]').forEach(b=>{
    b.onclick=()=>{
      if(!window.B1Atmos)return;
      const on=window.B1Atmos.toggleLayer(b.dataset.layerBtn);
      b.setAttribute('aria-pressed',String(on));syncHud();
    };
  });
  $$('[data-fx-id]').forEach(b=>{
    b.onclick=()=>{
      if(!window.B1Motion)return;
      const on=window.B1Motion.toggleEffect(b.dataset.fxId);
      b.setAttribute('aria-pressed',String(on));syncHud();
    };
  });
  const b2=$('#demo-b2');if(b2)b2.onclick=()=>window.B1Atmos&&window.B1Atmos.triggerDevelop(true);
  const b4=$('#demo-b4');if(b4)b4.onclick=()=>window.B1Atmos&&window.B1Atmos.triggerCut();
  const b7=$('#demo-b7');if(b7)b7.onclick=()=>projector(CLASS_PHOTOS,FALLBACK);
  $$('[data-tone-btn]').forEach(b=>{
    b.onclick=()=>{
      document.body.dataset.scrollTone=b.dataset.toneBtn;
      $$('[data-tone-btn]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    };
  });
}

const bindPhotoClicks=all=>{
  $$('[data-photo-no]').forEach(el=>{
    if(el.dataset.lbBound)return;el.dataset.lbBound='1';
    el.addEventListener('click',()=>{
      const idx=all.findIndex(p=>p.no===el.dataset.photoNo);
      if(idx>=0)openLb(all,idx);
    });
  });
};

const PAGES={
  async home(set){
    const apiMem=await getData('memories'),all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const pj=$('#proj');if(pj)pj.onclick=()=>projector(all,set);
    const cnt=$('[data-real-photo-count]');
    if(cnt){cnt.dataset.countTo=String(all.length);cnt.textContent=all.length+' khung'}
    const ex=$('#home-extra'),eg=$('#home-extra-grid');
    if(ex&&eg&&apiMem.length){
      ex.hidden=false;
      eg.replaceChildren(...apiMem.slice(0,8).map((p,i)=>h('figure',{className:'photo-box'},
        h('button',{className:'photo-btn',type:'button','aria-label':p.title||(p.video?'Phát video':'Xem ảnh'),onclick:()=>openLb(all,CLASS_PHOTOS.length+i)},
          h('img',{src:up(p.thumb||p.file,p),loading:'lazy',decoding:'async',alt:p.title||''}),
          ...(p.video?[h('span',{className:'vid-play-badge','aria-hidden':'true'},'▶'),h('span',{className:'vid-dur-badge'},fmtVidDur(p.duration))]:[])
        )
      )));
    }
  },
  async roll(set){
    const apiMem=await getData('memories'),ph=[...CLASS_PHOTOS,...apiMem];
    const pj=$('#proj');if(pj){if(ph.length)pj.onclick=()=>projector(ph,set);else pj.disabled=true}
    // Dựng băng phim 35mm tự động từ toàn bộ ảnh thật hiện có (tự nhận ảnh mới)
    const tk=$('#film-ticker-track');
    if(tk&&ph.length){
      const thumbs=[...ph,...ph].map(p=>h('span',{className:'film-thumb'},h('img',{src:up(p.thumb||p.file,p),width:118,height:74,alt:'',decoding:'async'})));
      tk.replaceChildren(...thumbs);
    }
    const hasVid=ph.some(p=>!!p.video);
    const cats=['Tất cả',...(hasVid?['Video']:[]),...new Set(ph.map(p=>p.category||'Ảnh lớp'))];
    let cur='Tất cả';
    // 1d: Giữ đúng tỉ lệ gốc từng ảnh (không stretch cắt người ở rìa)
    const SPANS=['pf-span-7','pf-span-5','pf-span-6','pf-span-6','pf-span-5','pf-span-7','pf-span-6','pf-span-6'];
    const draw=()=>{
      const chips=$('#chips');
      if(chips){
        chips.className='tabs-pen';
        chips.replaceChildren(...cats.map(c=>h('button',{className:'tab-pen',type:'button','aria-pressed':String(c===cur),onclick:()=>{cur=c;draw()}},c)));
        enhanceButtons(chips);
      }
      const list=ph.filter(p=>cur==='Tất cả'||(cur==='Video'?!!p.video:(p.category||'Ảnh lớp')===cur));
      const cnt=$('#count');
      if(cnt){if(list.length){cnt.hidden=false;cnt.textContent=list.length+' khung'}else{cnt.hidden=true;cnt.textContent=''}}
      const rolls=$('#rolls');if(!rolls)return;
      let rc=0;
      const ol=h('ol',{className:'proof-flow'},...list.map((p,idx)=>{
        const num=p.no||String(idx+1).padStart(2,'0');
        const sub=p.caption||p.title||stampOf(p)||'';
        const li=h('li',{className:'pf-cell m-rise '+SPANS[idx%SPANS.length]});
        li.setAttribute('data-scroll-track','1');
        const img=h('img',{src:up(idx<2?(p.thumb||p.file):(p.thumb||p.file),p),alt:p.alt||((p.video?'Video':'Ảnh')+' lớp B1K40 — khung '+num),loading:idx<2?'eager':'lazy',decoding:'async'});
        img.style.setProperty('--focal',p.focal||'50% 48%');
        const wrap=h('span',{className:'pf-frame-wrap'},img,h('span',{className:'pf-dev-veil','aria-hidden':'true'}));
        if(p.video){
          wrap.append(h('span',{className:'vid-play-badge','aria-hidden':'true'},'▶'),h('span',{className:'vid-dur-badge'},fmtVidDur(p.duration)));
        }
        if(p.w&&p.h)wrap.style.aspectRatio=p.w+' / '+p.h;
        // 1c (S4): Nét khoanh bút chì mỡ khép kín khi vào ~60% khung nhìn (--ep), bao đủ nhóm người trên 07 và 01
        if(p.circle&&rc<2){
          rc++;
          const cSvg=svgEl('pf-circle s4-scroll','0 0 100 100',[[BAKED_PHOTO_RING,'']],false);
          cSvg.setAttribute('preserveAspectRatio','none');
          cSvg.style.left=p.circle.left;cSvg.style.top=p.circle.top;
          cSvg.style.width=p.circle.width;cSvg.style.height=p.circle.height;
          wrap.append(cSvg);
        }
        const btn=h('button',{className:'pf-btn',type:'button','data-cursor':p.video?'PHÁT':'XEM','aria-label':(p.video?'Phát video khung ':'Xem khung ')+num,onclick:()=>openLb(list,idx)},
          wrap,
          h('span',{className:'pf-meta'},h('span',{},num),...(sub?[h('span',{},sub)]:[]))
        );
        li.append(btn);
        return li;
      }));
      rolls.replaceChildren(h('section',{className:'proof-sheet'},ol));
      initMotion();
      if(window.B1Motion)window.B1Motion.refresh();
    };
    draw();
  },
  async about(){
    const [apiMem,apiCh,apiPpl]=await Promise.all([getData('memories'),getData('chapters'),getData('members')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const meta=$('#about-inline-meta');
    if(meta){
      const parts=[all.length+' khung ảnh'];
      if(apiPpl.length)parts.push(apiPpl.length+' thành viên');
      if(apiCh.length)parts.push(apiCh.length+' chương');
      meta.textContent=parts.join(' · ');
    }
  },
  async chapters(){
    const [apiCh,apiMem]=await Promise.all([getData('chapters'),getData('memories')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const list=$('#chapters-list'),wrap=$('#chapters-list-wrap'),note=$('#chapters-meta');
    if(list&&apiCh.length){
      if(wrap)wrap.hidden=false;
      if(note)note.textContent=apiCh.length+' chương';
      list.replaceChildren(...apiCh.map((c,i)=>h('li',{className:'zine-row m-rise'},
        h('span',{className:'zine-row-no'},String(i+1).padStart(2,'0')),
        h('a',{href:'/chapter/?id='+encodeURIComponent(c.id)},h('span',{className:'zine-row-title'},c.title||('Chương '+(i+1)))),
        h('span',{className:'zine-row-no'},c.period||'')
      )));
      if(window.B1Motion)window.B1Motion.refresh();
    }
  },
  async cast(){
    const [apiPpl,apiMem,me]=await Promise.all([getData('members'),getData('memories'),safe('/me',{admin:false})]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const list=$('#cast-list'),wrap=$('#cast-roster-wrap'),note=$('#cast-meta'),adm=$('#cast-admin-link');
    if(adm&&me&&me.admin)adm.hidden=false;
    if(list&&apiPpl.length){
      if(wrap)wrap.hidden=false;
      if(note)note.textContent=apiPpl.length+' thành viên';
      list.replaceChildren(...apiPpl.map((m,i)=>h('li',{className:'zine-row m-rise'},
        h('span',{className:'zine-row-no'},String(i+1).padStart(2,'0')),
        h('button',{type:'button',onclick:()=>profile(m)},h('span',{className:'zine-row-title'},m.name)),
        h('span',{className:'zine-row-no'},m.nick||'')
      )));
      if(window.B1Motion)window.B1Motion.refresh();
    }else if(wrap){
      wrap.hidden=true;
    }
  },
  async stories(){
    const [items,apiMem]=await Promise.all([getData('stories'),getData('memories')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const box=$('#clips'),wrap=$('#stories-feed-wrap'),meta=$('#stories-meta'),empty=$('#stories-empty');
    if(meta){
      if(items.length){meta.hidden=false;meta.textContent=items.length+' mục'}
      else{meta.hidden=true;meta.textContent=''}
    }
    if(box&&items.length){
      if(wrap)wrap.hidden=false;
      if(empty)empty.hidden=true;
      box.replaceChildren(...items.map(s=>h('article',{className:'story-item m-rise'},
        s.kind==='quote'?h('blockquote',{},'“'+s.text+'”'):h('p',{},s.text),
        ...(s.author?[h('footer',{},'— '+s.author)]:[])
      )));
      if(window.B1Motion)window.B1Motion.refresh();
    }else{
      if(wrap)wrap.hidden=true;
      if(empty)empty.hidden=false;
    }
  },
  async guestbook(){
    const [items,apiMem]=await Promise.all([getData('guestbook'),getData('memories')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const list=$('#gnotes'),wall=$('#gb-wall-sec'),meta=$('#gb-meta');
    const render=arr=>{
      if(meta){
        if(arr.length){meta.textContent='THPT Chuyên Lê Quý Đôn · '+arr.length+' lời nhắn'}
        else{meta.textContent='THPT Chuyên Lê Quý Đôn'}
      }
      if(list&&arr.length){
        if(wall)wall.hidden=false;
        list.replaceChildren(...arr.map(g=>h('article',{className:'gb-note m-rise'},
          h('p',{},g.text),h('footer',{},'— '+g.name)
        )));
        if(window.B1Motion)window.B1Motion.refresh();
      }else if(wall){
        wall.hidden=true;
      }
    };
    render(items);
    const fm=$('#gform');
    if(fm){
      fm.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',fm),msg=$('.msg',fm);
        const fd=new FormData(fm),body={name:String(fd.get('name')||'').trim(),text:String(fd.get('text')||'').trim()};
        if(!body.name||!body.text)return;
        btn.classList.remove('is-success','is-error');btn.classList.add('is-loading');btn.disabled=true;
        try{
          const r=await fetch(API+'/api/guestbook',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch',...memHdr()},body:JSON.stringify(body)});
          btn.classList.remove('is-loading');btn.disabled=false;
          if(r.ok){btn.classList.add('is-success');fm.reset();if(msg)msg.textContent='Đã gửi lưu bút, chờ duyệt hiển thị.'}
          else{btn.classList.add('is-error');if(msg)msg.textContent='Không gửi được, thử lại sau.'}
        }catch(err){btn.classList.remove('is-loading');btn.disabled=false;btn.classList.add('is-error');if(msg)msg.textContent='Lỗi kết nối.'}
      };
    }
  },
  async letters(){
    const [items,apiMem]=await Promise.all([safe('/capsules',[]),getData('memories')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const box=$('#envs'),wrap=$('#lt-vault-wrap'),meta=$('#letters-meta');
    const draw=arr=>{
      if(meta){
        if(arr.length)meta.textContent='THPT Chuyên Lê Quý Đôn · '+arr.length+' phong thư';
        else meta.textContent='THPT Chuyên Lê Quý Đôn';
      }
      if(box&&arr.length){
        if(wrap)wrap.hidden=false;
        box.replaceChildren(...arr.map(c=>h('article',{className:'lt-card m-rise'+(c.locked?'':' is-open')},
          h('span',{className:'lt-meta'},c.locked?('Mở sau '+leftTxt(c.open_at)+' · '+c.open_at):('Đã mở · '+c.open_at)),
          h('h3',{className:'lt-name'},c.name),
          ...(c.locked?[]:[h('p',{className:'lt-body'},c.text)])
        )));
        if(window.B1Motion)window.B1Motion.refresh();
      }else if(wrap){
        wrap.hidden=true;
      }
    };
    draw(items);
    const fm=$('#lform');
    if(fm){
      const dIn=$('input[name="open_at"]',fm);
      if(dIn){const d=new Date(Date.now()+864e5);dIn.min=d.toISOString().slice(0,10)}
      fm.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',fm),msg=$('.msg',fm);
        const fd=new FormData(fm),body={name:String(fd.get('name')||'').trim(),text:String(fd.get('text')||'').trim(),open_at:String(fd.get('open_at')||'')};
        if(!body.name||!body.text||!body.open_at)return;
        btn.classList.remove('is-success','is-error');btn.classList.add('is-loading');btn.disabled=true;
        try{
          const r=await fetch(API+'/api/capsules',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch',...memHdr()},body:JSON.stringify(body)});
          btn.classList.remove('is-loading');btn.disabled=false;
          if(r.ok){btn.classList.add('is-success');fm.reset();if(msg)msg.textContent='Đã niêm phong thư.';draw(await safe('/capsules',[]))}
          else{const d=await r.json().catch(()=>({}));btn.classList.add('is-error');if(msg)msg.textContent=d.detail||'Ngày mở phải ở tương lai.'}
        }catch(err){btn.classList.remove('is-loading');btn.disabled=false;btn.classList.add('is-error');if(msg)msg.textContent='Lỗi kết nối.'}
      };
    }
  },
  async yearbook(){
    const apiMem=await getData('memories'),all=[...CLASS_PHOTOS,...apiMem];
    const spread=$('#yb-grid');
    const prevBtn=$('#yb-prev'),nextBtn=$('#yb-next'),resetBtn=$('#yb-reset'),ind=$('#yb-page-ind'),cnt=$('#yb-count');
    const {items:slotItems}=resolveSlot('yearbook.spread',apiMem);
    const baseItems=slotItems.length?slotItems:CLASS_PHOTOS.slice(0,4).map(cp=>({fromDb:false,photo:cp,src:cp.file,focal:cp.focal||'50% 48%',zoom:1,w:cp.w||1024,h:cp.h||768,alt:cp.alt||'',no:cp.no}));
    const savedOrder=()=>{try{return JSON.parse(localStorage.getItem('b1-yb-order')||'null')}catch(e){return null}};
    const saveOrder=arr=>{try{localStorage.setItem('b1-yb-order',JSON.stringify(arr.map(x=>x.no)))}catch(e){}};
    const applySaved=(list)=>{
      const ord=savedOrder();
      if(!Array.isArray(ord)||!ord.length)return [...list];
      const byNo=new Map(list.map(x=>[String(x.no),x]));
      const out=[];
      for(const no of ord)if(byNo.has(String(no))){out.push(byNo.get(String(no)));byNo.delete(String(no))}
      for(const rest of byNo.values())out.push(rest);
      return out;
    };
    let ordered=applySaved(baseItems);
    const perPage=4;
    let pageIdx=0;
    const drawSpread=()=>{
      const totalPages=Math.max(1,Math.ceil(ordered.length/perPage));
      pageIdx=Math.max(0,Math.min(totalPages-1,pageIdx));
      if(ind)ind.textContent=`Trang ${pageIdx+1} / ${totalPages}`;
      if(prevBtn)prevBtn.disabled=(pageIdx===0);
      if(nextBtn)nextBtn.disabled=(pageIdx>=totalPages-1);
      if(cnt)cnt.textContent=ordered.length?(ordered.length+' khung ảnh'):'';
      if(!spread)return;
      const slice=ordered.slice(pageIdx*perPage,(pageIdx+1)*perPage);
      let dragNo=null;
      spread.replaceChildren(...slice.map((it,idx)=>{
        const img=h('img',{src:it.src,width:it.w,height:it.h,alt:it.alt,loading:idx===0?'eager':'lazy',decoding:'async',className:'slot-img'});
        img.style.setProperty('--focal',it.focal||'50% 48%');
        img.style.setProperty('--slot-zoom',String(it.zoom||1));
        const fig=h('figure',{className:'photo-box m-rise is-in',draggable:true,'data-yb-no':it.no},
          h('button',{className:'photo-btn',type:'button','data-photo-no':it.no,'data-cursor':'XEM','aria-label':'Xem khung '+it.no,onclick:()=>{
            const i=all.findIndex(p=>String(p.no||p.id)===String(it.no));openLb(all,i>=0?i:0);
          }},img),
          h('span',{className:'frame-tag'},it.no)
        );
        fig.addEventListener('dragstart',e=>{dragNo=it.no;fig.classList.add('is-dragging');if(e.dataTransfer)e.dataTransfer.setData('text/plain',String(it.no))});
        fig.addEventListener('dragend',()=>{dragNo=null;fig.classList.remove('is-dragging')});
        fig.addEventListener('dragover',e=>e.preventDefault());
        fig.addEventListener('drop',e=>{
          e.preventDefault();
          const fromNo=dragNo||(e.dataTransfer&&e.dataTransfer.getData('text/plain'));
          if(!fromNo||fromNo===String(it.no))return;
          const a=ordered.findIndex(x=>String(x.no)===String(fromNo));
          const b=ordered.findIndex(x=>String(x.no)===String(it.no));
          if(a>=0&&b>=0){const [mv]=ordered.splice(a,1);ordered.splice(b,0,mv);saveOrder(ordered);drawSpread()}
        });
        return fig;
      }));
      bindPhotoClicks(all);
    };
    if(prevBtn)prevBtn.onclick=()=>{if(pageIdx>0){pageIdx--;drawSpread()}};
    if(nextBtn)nextBtn.onclick=()=>{pageIdx++;drawSpread()};
    if(resetBtn)resetBtn.onclick=()=>{try{localStorage.removeItem('b1-yb-order')}catch(e){}ordered=[...baseItems];pageIdx=0;drawSpread()};
    document.addEventListener('keydown',e=>{
      if(document.body.dataset.page!=='yearbook')return;
      if(e.key==='ArrowLeft'&&pageIdx>0){pageIdx--;drawSpread()}
      else if(e.key==='ArrowRight'){pageIdx++;drawSpread()}
    });
    drawSpread();
  },
  async playlists(){
    const tracks=await getData('tracks');
    const list=$('#pl-list'),meta=$('#pl-meta'),empty=$('#pl-empty'),player=$('#pl-player'),nowTitle=$('#pl-now-title'),nowArtist=$('#pl-now-artist'),audioEl=$('#pl-audio'),prevBtn=$('#pl-prev'),nextBtn=$('#pl-next');
    if(meta)meta.textContent=tracks.length?('THPT Chuyên Lê Quý Đôn · '+tracks.length+' bài hát'):'THPT Chuyên Lê Quý Đôn';
    if(!list)return;
    if(!tracks.length){
      list.hidden=true;
      if(player)player.hidden=true;
      if(empty)empty.hidden=false;
      return;
    }
    if(empty)empty.hidden=true;
    list.hidden=false;
    let ytBox=$('#pl-yt-box');
    if(!ytBox&&player){ytBox=h('div',{id:'pl-yt-box',className:'pl-yt-box',hidden:true});player.append(ytBox)}
    let activeIdx=-1;
    const ytIdOf=tr=>{
      if(tr.source_type==='youtube'&&tr.external_id)return tr.external_id;
      const m=String(tr.link||'').match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/|music\.youtube\.com\/watch\?.*?v=)([A-Za-z0-9_-]{11})/);
      return m?m[1]:'';
    };
    const playTrack=(idx)=>{
      const n=tracks.length;if(!n)return;
      idx=((idx%n)+n)%n;
      const tr=tracks[idx];if(!tr)return;
      activeIdx=idx;
      $$('.pl-row',list).forEach((r,i)=>r.classList.toggle('is-playing',i===idx));
      if(nowTitle)nowTitle.textContent=tr.title||('Bài '+(idx+1));
      if(nowArtist)nowArtist.textContent=(tr.artist||'B1K40')+(tr.playlist_name?' · '+tr.playlist_name:'');
      if(player)player.hidden=false;
      const ytid=ytIdOf(tr);
      if(ytid&&ytBox){
        if(audioEl){audioEl.pause();audioEl.hidden=true}
        ytBox.hidden=false;
        ytBox.replaceChildren(
          h('iframe',{className:'pl-yt-frame',src:'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(ytid)+'?autoplay=1&rel=0',title:tr.title||'YouTube Player',allow:'autoplay; encrypted-media; picture-in-picture',allowFullscreen:true}),
          h('a',{className:'link-pen pl-ext',href:'https://www.youtube.com/watch?v='+encodeURIComponent(ytid),target:'_blank',rel:'noopener noreferrer'},'Mở trên YouTube ↗')
        );
      }else if(tr.audio&&audioEl){
        if(ytBox){ytBox.replaceChildren();ytBox.hidden=true}
        audioEl.hidden=false;
        audioEl.src=up(tr.audio);
        audioEl.play().catch(()=>{});
      }else if(tr.link&&safeUrl(tr.link)){
        window.open(safeUrl(tr.link),'_blank','noopener,noreferrer');
      }
      if(window.B1Music&&window.B1Music.syncExternal)window.B1Music.syncExternal(idx,tr);
    };
    if(prevBtn)prevBtn.onclick=()=>playTrack(activeIdx<=0?tracks.length-1:activeIdx-1);
    if(nextBtn)nextBtn.onclick=()=>playTrack(activeIdx+1);
    if(audioEl)audioEl.onended=()=>playTrack(activeIdx+1);
    list.replaceChildren(...tracks.map((tr,idx)=>{
      const ytid=ytIdOf(tr);
      const thumb=tr.cover?up(tr.cover):(tr.thumb_url||(ytid?'https://i.ytimg.com/vi/'+ytid+'/hqdefault.jpg':''));
      const srcLbl=ytid?'YouTube':(tr.source_type==='drive'?'Drive':(tr.audio?'Audio':'Link'));
      return h('li',{className:'pl-row m-rise'},
        h('span',{className:'pl-no'},String(idx+1).padStart(2,'0')),
        thumb?h('img',{className:'pl-thumb',src:thumb,alt:'',loading:'lazy'}):h('span',{className:'pl-thumb pl-thumb-ph','aria-hidden':'true'},'♪'),
        h('button',{type:'button',className:'pl-play-btn',onclick:()=>playTrack(idx)},
          h('span',{className:'pl-title'},tr.title||('Bài '+(idx+1))),
          h('span',{className:'pl-artist'},(tr.artist||'B1K40')+(tr.playlist_name?' · '+tr.playlist_name:''))
        ),
        tr.link&&safeUrl(tr.link)?h('a',{className:'link-pen pl-ext',href:safeUrl(tr.link),target:'_blank',rel:'noopener noreferrer'},srcLbl+' ↗'):h('span',{className:'pl-dur'},srcLbl)
      );
    }));
    if(window.B1Motion)window.B1Motion.refresh();
  },
  async chapter(){
    const qs=new URLSearchParams(location.search);
    const idOrSlug=qs.get('id')||qs.get('slug')||'';
    const [apiCh,apiMem]=await Promise.all([getData('chapters'),getData('memories')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    const ch=idOrSlug?(apiCh.find(c=>String(c.id)===idOrSlug||c.slug===idOrSlug)||null):(apiCh[0]||null);
    const titleEl=$('#chp-title'),periodEl=$('#chp-period'),introEl=$('#chp-intro'),gal=$('#chp-gallery'),galWrap=$('#chp-gallery-wrap'),empty=$('#chp-empty');
    if(ch){
      if(titleEl)titleEl.textContent=ch.title||'Chương';
      if(periodEl)periodEl.textContent=ch.period||'THPT Chuyên Lê Quý Đôn';
      if(introEl){introEl.textContent=ch.intro||ch.subtitle||'';introEl.hidden=!introEl.textContent}
      const chPhotos=apiMem.filter(m=>Number(m.chapter_id)===Number(ch.id));
      if(gal&&chPhotos.length){
        if(galWrap)galWrap.hidden=false;
        if(empty)empty.hidden=true;
        gal.replaceChildren(...chPhotos.map((m,idx)=>{
          const p=(m.placements||[]).find(x=>x.slot_id==='chapter.gallery');
          const img=h('img',{src:up(m.file,m),width:m.w||1024,height:m.h||768,alt:m.title||m.caption||'',loading:idx===0?'eager':'lazy',decoding:'async',className:'slot-img'});
          if(p){img.style.setProperty('--focal',p.focal_x+'% '+p.focal_y+'%');img.style.setProperty('--slot-zoom',String(p.zoom||1))}
          return h('figure',{className:'photo-box slot-card m-rise'},
            h('button',{className:'photo-btn',type:'button','data-cursor':'XEM',onclick:()=>openLb(chPhotos,idx)},img),
            h('span',{className:'frame-tag'},String(idx+1).padStart(2,'0'))
          );
        }));
      }else{
        renderSlot('chapter.gallery',gal,{apiMem,all,emptySection:galWrap});
        if(empty)empty.hidden=!(galWrap&&galWrap.hidden);
      }
    }else{
      if(periodEl)periodEl.textContent='THPT Chuyên Lê Quý Đôn';
      renderSlot('chapter.gallery',gal,{apiMem,all,emptySection:galWrap});
      if(empty)empty.hidden=!(galWrap&&galWrap.hidden);
    }
    bindPhotoClicks(all);
  },
  async secret(set){
    const fm=$('#sform'),box=$('#sbox'),grid=$('#sec-grid'),stBox=$('#sec-stories'),empty=$('#sec-empty'),meta=$('#sec-meta'),lockBtn=$('#sec-lock');
    if(set&&set.secret_note&&meta){meta.hidden=false;meta.textContent=set.secret_note}
    if(lockBtn){
      lockBtn.onclick=async()=>{
        try{localStorage.removeItem('mem-token')}catch(e){}
        if(box)box.hidden=true;
        if(fm){fm.hidden=false;fm.reset();const m=$('.msg',fm);if(m)m.textContent='Đã khóa Phòng kín.'}
        try{await fetch(API+'/api/lock',{method:'POST',credentials:CRED,headers:{'X-Requested-With':'fetch',...memHdr()}})}catch(e){}
      };
    }
    const loadSecret=async()=>{
      const r=await fetch(API+'/api/secret',{credentials:CRED,headers:memHdr()});
      if(!r.ok)return false;
      const d=await r.json();
      if(fm)fm.hidden=true;
      if(box)box.hidden=false;
      const mems=d.memories||[],stories=d.stories||[];
      renderSlot('secret.board',grid,{apiMem:mems,all:mems});
      if(grid&&!$$('.photo-box',grid).length&&mems.length){
        grid.replaceChildren(...mems.map((m,idx)=>{
          const img=h('img',{src:up(m.thumb||m.file,m),width:m.w||1024,height:m.h||768,alt:m.title||'',loading:idx===0?'eager':'lazy',decoding:'async',className:'slot-img'});
          return h('figure',{className:'photo-box m-rise is-in'},
            h('button',{className:'photo-btn',type:'button','data-cursor':'XEM',onclick:()=>openLb(mems,idx)},img),
            h('span',{className:'frame-tag'},String(idx+1).padStart(2,'0'))
          );
        }));
      }
      if(stBox)stBox.replaceChildren(...stories.map(s=>h('article',{className:'sec-story'},h('p',{},s.text),...(s.author?[h('footer',{},'— '+s.author)]:[]))));
      if(empty)empty.hidden=!!((grid&&$$('.photo-box',grid).length)||stories.length);
      return true;
    };
    const me=await safe('/me',{member:false});
    if(me&&me.member&&await loadSecret())return;
    if(fm){
      fm.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',fm),msg=$('.msg',fm);
        const code=String(new FormData(fm).get('code')||'').trim();
        if(!code)return;
        btn.classList.remove('is-error','is-success');btn.classList.add('is-loading');btn.disabled=true;
        try{
          const r=await fetch(API+'/api/unlock',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify({code})});
          const d=await r.json().catch(()=>({}));
          btn.classList.remove('is-loading');btn.disabled=false;
          if(r.ok){
            if(d.token){try{localStorage.setItem('mem-token',d.token)}catch(ex){}}
            btn.classList.add('is-success');
            await loadSecret();
          }else{
            btn.classList.add('is-error');
            if(msg)msg.textContent='Mã lớp chưa đúng.';
          }
        }catch(err){btn.classList.remove('is-loading');btn.disabled=false;btn.classList.add('is-error');if(msg)msg.textContent='Lỗi kết nối.'}
      };
    }
  },
  async contribute(){
    const gate=$('#cgate'),forms=$('#cforms');
    const me=await safe('/me',{member:false});
    if(me&&me.member){if(gate)gate.hidden=true;if(forms)forms.hidden=false}
    if(gate){
      gate.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',gate),msg=$('.msg',gate);
        const code=String(new FormData(gate).get('code')||'').trim();
        if(!code)return;
        btn.classList.remove('is-error','is-success');btn.classList.add('is-loading');btn.disabled=true;
        try{
          const r=await fetch(API+'/api/unlock',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify({code})});
          const d=await r.json().catch(()=>({}));
          btn.classList.remove('is-loading');btn.disabled=false;
          if(r.ok){
            if(d.token){try{localStorage.setItem('mem-token',d.token)}catch(ex){}}
            gate.hidden=true;if(forms)forms.hidden=false;
          }else{btn.classList.add('is-error');if(msg)msg.textContent='Mã lớp chưa đúng.'}
        }catch(err){btn.classList.remove('is-loading');btn.disabled=false;btn.classList.add('is-error');if(msg)msg.textContent='Lỗi kết nối.'}
      };
    }
    const pf=$('#cphoto'),fileIn=$('#cp-file'),drop=$('#cp-drop'),dropT=$('#cp-drop-title'),dropS=$('#cp-drop-sub'),pickBtn=$('#cp-pick-slot'),sumEl=$('#cp-slot-summary'),prog=$('#cp-prog'),progBar=$('#cp-prog-bar');
    let proposed=[];
    const syncFileUI=()=>{
      const f=fileIn&&fileIn.files&&fileIn.files[0];
      proposed=[];if(sumEl)sumEl.textContent='';
      if(pickBtn)pickBtn.disabled=!f;
      if(dropT)dropT.textContent=f?f.name:'Bấm để chọn ảnh hoặc kéo thả vào đây';
      if(dropS)dropS.textContent=f?(Math.max(1,Math.round(f.size/1024))+' KB · sẵn sàng chọn vị trí'):'Hỗ trợ JPG, PNG, WebP · tối đa 6 MB';
    };
    if(drop&&fileIn){
      drop.onclick=()=>fileIn.click();
      drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fileIn.click()}};
      drop.ondragover=e=>{e.preventDefault();drop.classList.add('is-over')};
      drop.ondragleave=()=>drop.classList.remove('is-over');
      drop.ondrop=e=>{
        e.preventDefault();drop.classList.remove('is-over');
        if(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files.length){
          fileIn.files=e.dataTransfer.files;syncFileUI();
        }
      };
    }
    if(fileIn&&pickBtn){
      fileIn.onchange=syncFileUI;
      pickBtn.onclick=()=>{
        const f=fileIn.files&&fileIn.files[0];if(!f||!window.B1SlotPicker)return;
        window.B1SlotPicker.openLocal(f,proposed,res=>{
          proposed=res||[];
          if(sumEl)sumEl.textContent=proposed.length?('Đã chọn '+proposed.length+' vị trí đề xuất'):'';
        });
      };
    }
    if(pf){
      pf.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',pf),msg=$('.msg',pf);
        const f=fileIn&&fileIn.files&&fileIn.files[0];
        if(!f){if(msg)msg.textContent='Hãy chọn một ảnh.';return}
        if(!['image/jpeg','image/png','image/webp'].includes(f.type)){btn.classList.add('is-error');if(msg)msg.textContent='Chỉ nhận ảnh JPG, PNG hoặc WebP.';return}
        if(f.size>6*1024*1024){btn.classList.add('is-error');if(msg)msg.textContent='Ảnh tối đa 6 MB.';return}
        const fd=new FormData(pf);fd.set('kind','photo');
        if(proposed.length)fd.set('proposed_placements',JSON.stringify(proposed));
        btn.classList.remove('is-error','is-success');btn.classList.add('is-loading');btn.disabled=true;
        if(prog)prog.hidden=false;if(progBar)progBar.style.width='0%';
        const xhr=new XMLHttpRequest();
        xhr.open('POST',API+'/api/submit');
        xhr.withCredentials=!!API;
        xhr.setRequestHeader('X-Requested-With','fetch');
        const tk=memTok();if(tk)xhr.setRequestHeader('X-Member-Token',tk);
        xhr.upload.onprogress=ev=>{if(ev.lengthComputable&&progBar)progBar.style.width=Math.round((ev.loaded/ev.total)*100)+'%'};
        xhr.onload=()=>{
          btn.classList.remove('is-loading');btn.disabled=false;
          let d={};try{d=JSON.parse(xhr.responseText||'{}')}catch(ex){}
          if(xhr.status>=200&&xhr.status<300){
            btn.classList.add('is-success');pf.reset();proposed=[];if(sumEl)sumEl.textContent='';if(pickBtn)pickBtn.disabled=true;
            if(msg)msg.textContent='Đã gửi, đang chờ duyệt.';
          }else{btn.classList.add('is-error');if(msg)msg.textContent=d.detail||'Không gửi được ảnh.'}
        };
        xhr.onerror=()=>{btn.classList.remove('is-loading');btn.disabled=false;btn.classList.add('is-error');if(msg)msg.textContent='Lỗi kết nối.'};
        xhr.send(fd);
      };
    }
    const sf=$('#cstory');
    if(sf){
      sf.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',sf),msg=$('.msg',sf);
        const fd=new FormData(sf);fd.set('kind','story');
        btn.classList.remove('is-error','is-success');btn.classList.add('is-loading');btn.disabled=true;
        try{
          const r=await fetch(API+'/api/submit',{method:'POST',credentials:CRED,headers:{'X-Requested-With':'fetch',...memHdr()},body:fd});
          const d=await r.json().catch(()=>({}));
          btn.classList.remove('is-loading');btn.disabled=false;
          if(r.ok){btn.classList.add('is-success');sf.reset();if(msg)msg.textContent='Đã gửi, đang chờ duyệt.'}
          else{btn.classList.add('is-error');if(msg)msg.textContent=d.detail||'Không gửi được.'}
        }catch(err){btn.classList.remove('is-loading');btn.disabled=false;btn.classList.add('is-error');if(msg)msg.textContent='Lỗi kết nối.'}
      };
    }
  }
};

// =========================================================================
// SITE-WIDE MINI MUSIC PLAYER (Audio + YouTube IFrame chính thức, lưu trạng thái)
// =========================================================================
async function mountMiniPlayer(pg){
  if(pg==='playlists'||pg==='admin'||pg==='components'||pg==='atmosphere')return;
  const tracks=await getData('tracks');
  if(!tracks||!tracks.length)return;
  const KEY='b1-mp-state';
  const loadSt=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'{}')}catch(e){return {}}};
  const saveSt=st=>{try{sessionStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
  const ytIdOf=tr=>{
    if(tr.source_type==='youtube'&&tr.external_id)return tr.external_id;
    const m=String(tr.link||'').match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/|music\.youtube\.com\/watch\?.*?v=)([A-Za-z0-9_-]{11})/);
    return m?m[1]:'';
  };
  let st=loadSt();
  let idx=Math.max(0,Math.min(tracks.length-1,Number(st.idx)||0));
  let open=!!st.open, playing=false, shuf=!!st.shuf, listOpen=false;
  const audio=new Audio();
  audio.preload='none';
  audio.volume=typeof st.vol==='number'?st.vol:0.7;

  const fab=h('button',{type:'button',className:'b1-mp-fab','aria-label':'Mở trình phát nhạc của lớp'},'♪ Nhạc lớp');
  const titleEl=h('strong',{className:'b1-mp-title'},'—');
  const artEl=h('span',{className:'b1-mp-art'},'B1K40');
  const coverEl=h('img',{className:'b1-mp-cov',alt:'',hidden:true});
  const ytWrap=h('div',{className:'b1-mp-yt',hidden:true});
  const playBtn=h('button',{type:'button',className:'b1-mp-btn is-pri','aria-label':'Phát hoặc tạm dừng'},'▶');
  const prevBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Bài trước'},'⏮');
  const nextBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Bài tiếp'},'⏭');
  const shufBtn=h('button',{type:'button',className:'b1-mp-btn'+(shuf?' is-on':''),'aria-label':'Phát ngẫu nhiên'},'⇄');
  const listBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Danh sách phát'},'☰');
  const minBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Thu gọn'},'×');
  const volInp=h('input',{type:'range',min:'0',max:'1',step:'0.05',value:String(audio.volume),className:'b1-mp-vol','aria-label':'Âm lượng'});
  const plList=h('ol',{className:'b1-mp-list',hidden:true});

  const panel=h('aside',{className:'b1-mp-panel',hidden:!open,'aria-label':'Trình phát nhạc B1K40'},
    h('div',{className:'b1-mp-head'},coverEl,h('div',{className:'b1-mp-meta'},titleEl,artEl),minBtn),
    ytWrap,
    h('div',{className:'b1-mp-ctrls'},prevBtn,playBtn,nextBtn,shufBtn,volInp,listBtn),
    plList,
    h('div',{className:'b1-mp-foot'},h('a',{href:'/playlists/'},'Trang Nhạc của lớp'),h('a',{href:'/upload/'},'Đề xuất nhạc'))
  );
  const root=h('div',{className:'b1-mp'},fab,panel);
  document.body.append(root);

  function syncUi(){
    const tr=tracks[idx]||tracks[0];
    const ytid=ytIdOf(tr);
    titleEl.textContent=tr.title||('Bài '+(idx+1));
    artEl.textContent=tr.artist||'B1K40';
    const cov=tr.cover?up(tr.cover):(tr.thumb_url||(ytid?'https://i.ytimg.com/vi/'+ytid+'/hqdefault.jpg':''));
    if(cov){coverEl.src=cov;coverEl.hidden=false}else coverEl.hidden=true;
    playBtn.textContent=playing?'⏸':'▶';
    fab.hidden=open;panel.hidden=!open;
    fab.textContent=playing?('♪ '+(tr.title||'Đang phát')):'♪ Nhạc lớp';
    plList.hidden=!listOpen;
    plList.replaceChildren(...tracks.map((t,i)=>h('li',{className:i===idx?'is-on':''},
      h('button',{type:'button',onclick:()=>{idx=i;playCurrent(true)}},String(i+1).padStart(2,'0')+'. '+(t.title||'Bài '+(i+1)))
    )));
    saveSt({idx,open,playing,vol:audio.volume,shuf,time:audio.currentTime||0});
  }

  function playCurrent(userTriggered){
    const tr=tracks[idx];if(!tr)return;
    const ytid=ytIdOf(tr);
    if(ytid){
      audio.pause();
      ytWrap.hidden=false;
      ytWrap.replaceChildren(
        h('iframe',{className:'b1-mp-ytframe',src:'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(ytid)+(userTriggered?'?autoplay=1&rel=0':'?rel=0'),title:tr.title||'YouTube',allow:'autoplay; encrypted-media; picture-in-picture',allowFullscreen:true})
      );
      playing=!!userTriggered;
    }else if(tr.audio){
      ytWrap.replaceChildren();ytWrap.hidden=true;
      const src=up(tr.audio);
      if(audio.src!==new URL(src,location.href).href)audio.src=src;
      if(userTriggered){
        audio.play().then(()=>{playing=true;syncUi()}).catch(()=>{playing=false;syncUi()});
      }
    }
    syncUi();
  }

  const nextIdx=()=>shuf&&tracks.length>1?Math.floor(Math.random()*tracks.length):((idx+1)%tracks.length);
  fab.onclick=()=>{open=true;syncUi()};
  minBtn.onclick=()=>{open=false;syncUi()};
  listBtn.onclick=()=>{listOpen=!listOpen;syncUi()};
  shufBtn.onclick=()=>{shuf=!shuf;shufBtn.classList.toggle('is-on',shuf);syncUi()};
  volInp.oninput=()=>{audio.volume=Number(volInp.value);saveSt({...loadSt(),vol:audio.volume})};
  prevBtn.onclick=()=>{idx=(idx-1+tracks.length)%tracks.length;playCurrent(true)};
  nextBtn.onclick=()=>{idx=nextIdx();playCurrent(true)};
  playBtn.onclick=()=>{
    const tr=tracks[idx],ytid=ytIdOf(tr);
    if(ytid){playCurrent(!playing);return}
    if(playing){audio.pause();playing=false;syncUi()}
    else playCurrent(true);
  };
  audio.onended=()=>{idx=nextIdx();playCurrent(true)};
  audio.ontimeupdate=()=>{if(Math.floor(audio.currentTime)%3===0)saveSt({idx,open,playing,vol:audio.volume,shuf,time:audio.currentTime||0})};

  // Khôi phục vị trí nghe (tôn trọng autoplay policy: chỉ resume audio nếu trình duyệt cho phép)
  syncUi();
  if(st.playing&&tracks[idx]&&tracks[idx].audio){
    audio.src=up(tracks[idx].audio);
    if(st.time>1)audio.currentTime=st.time;
    audio.play().then(()=>{playing=true;syncUi()}).catch(()=>{playing=false;syncUi()});
  }
  window.B1Music={pause:()=>{audio.pause();playing=false;syncUi()}};
}

window.B1={getPhotos:()=>CLASS_PHOTOS,resolveSlot,renderSlot,openLb,projector,enhanceButtons,sfx,safe,getData,up,stampOf,h,$,$$,openNav:()=>openNavFn&&openNavFn()};

(async()=>{
  await Promise.all([loadPhotos(),loadSlots()]);
  const raw=await safe('/settings',FALLBACK),set=resolveSettings(raw),pg=document.body.dataset.page;
  chrome(set);
  enhanceButtons();
  if(pg&&PAGES[pg])await PAGES[pg](set);
  initMotion();
  if(pg==='components')initComponentsDemo();
  if(pg==='atmosphere')initAtmosphereDemo();
  mountMiniPlayer(pg);
})();
