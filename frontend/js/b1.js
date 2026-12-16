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
const DATA={},MEM_CACHE_KEY='b1-public-memories-v1',MEM_CACHE_TTL=5*60*1000;
function savePublicMemories(rows){try{localStorage.setItem(MEM_CACHE_KEY,JSON.stringify({ts:Date.now(),data:rows.filter(p=>!p.secret)}))}catch(e){}}
function getData(k){
  if(DATA[k])return DATA[k];
  if(k!=='memories'||memTok())return(DATA[k]=safe('/'+k,[]));
  let cached=null;try{cached=JSON.parse(localStorage.getItem(MEM_CACHE_KEY)||'null')}catch(e){}
  if(cached&&Array.isArray(cached.data)){
    DATA[k]=Promise.resolve(cached.data);
    if(Date.now()-(Number(cached.ts)||0)>MEM_CACHE_TTL){
      fetch(API+'/api/memories',{credentials:CRED}).then(r=>r.ok?r.json():null).then(rows=>{
        if(Array.isArray(rows)){savePublicMemories(rows);DATA[k]=Promise.resolve(rows)}
      }).catch(()=>{});
    }
    return DATA[k];
  }
  DATA[k]=safe('/memories',[]).then(rows=>{if(Array.isArray(rows))savePublicMemories(rows);return rows});
  return DATA[k];
}
const tagList=p=>(p.tags||'').split(',').filter(Boolean).map(Number);
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const safe=(p,d)=>fetch(API+'/api'+p,{credentials:CRED,headers:memHdr()}).then(r=>r.ok?r.json():d).catch(()=>d);
const norm=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const yy=p=>p&&p.year?String(p.year):'';
function fmtDateVN(val){
  if(val===null||val===undefined||val==='')return '';
  if(typeof val==='string'){
    const s=val.trim();
    const m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if(m)return `${m[3]}/${m[2]}/${m[1]}`;
    const d=new Date(s);
    if(!isNaN(d.getTime()))return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
    return s;
  }
  const n=Number(val);
  if(!isFinite(n)||n<=0)return '';
  const d=new Date(n<1e12?n*1000:n);
  if(isNaN(d.getTime()))return '';
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}
function extractDriveLinks(raw,extraText){
  const re=/https:\/\/(?:drive|docs)\.google\.com\/[^\s<>"'\]\)]+/gi;
  const out=[],seen=new Set();
  [raw||'',extraText||''].forEach(src=>{
    const txt=Array.isArray(src)?src.join('\n'):String(src);
    let m;while((m=re.exec(txt))!==null){
      const u=m[0].replace(/[.,;)]+$/,'');
      if(!seen.has(u)){seen.add(u);out.push(u)}
    }
  });
  return out;
}
function renderDriveLinksEl(raw,extraText){
  const links=extractDriveLinks(raw,extraText);
  if(!links.length)return null;
  const wrap=h('div',{className:'b1-drive-links'});
  links.forEach((u,i)=>{
    const stEl=h('span',{className:'b1-drive-st',hidden:true});
    const chk=h('button',{type:'button',className:'b1-drive-chk',onclick:async()=>{
      stEl.hidden=false;stEl.textContent='Đang kiểm tra…';
      try{
        const r=await fetch(API+'/api/drive/check',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify({url:u})});
        const d=await r.json().catch(()=>({}));
        stEl.textContent=d.message||(d.accessible?'Truy cập được':'Không truy cập được');
        stEl.classList.toggle('is-bad',!d.accessible);
      }catch(e){stEl.textContent='Không kiểm tra được kết nối.';stEl.classList.add('is-bad')}
    }},'Kiểm tra quyền');
    wrap.append(h('div',{className:'b1-drive-row'},
      h('a',{className:'b1-drive-a',href:u,target:'_blank',rel:'noopener noreferrer'},'Google Drive'+(links.length>1?' #'+(i+1):'')+' ↗'),
      h('span',{className:'b1-drive-url'},u.length>56?u.slice(0,54)+'…':u),
      chk,stEl
    ));
  });
  return wrap;
}
const stampOf=p=>p&&p.taken?fmtDateVN(p.taken):yy(p);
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

// ---- Mục lục zine V6 (Đúng 10 mục 01 -> 10, không lặp Đóng góp kỷ niệm) ----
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
  const musicBtns=[];
  const syncMusicBtns=isPlaying=>musicBtns.forEach(b=>b.setAttribute('aria-pressed',String(!!isPlaying)));
  window.__syncMusicBtns=syncMusicBtns;
  const onMusicClick=()=>{if(window.B1Music)window.B1Music.toggleFromHeader();else{sfx.toggle();syncMusicBtns(sfx.on)}};

  // 7. Wordmark B1K40 góc trái trên
  const wm=h('a',{className:'b1-wm',href:'/','aria-label':'Về trang chủ B1K40'},
    h('img',{className:'b1-wm-logo',src:'/assets/b1k40-logo-128.webp',width:36,height:36,alt:'Logo B1K40'}),
    h('span',{className:'b1-wm-stack'},
      h('span',{className:'b1-wm-text','data-text':'B1K40'},'B1K40'),
      h('span',{className:'b1-wm-sub'},'Blasting Elements')
    )
  );
  // Dùng trực tiếp hệ thống nút từ kho button (components.html): .btn-ink & .btn-sub
  const mkQuickActs=()=>h('div',{className:'b1-quick-acts'},
    h('a',{className:'btn-ink b1-hd-ink',href:'/contribute/','aria-label':'Đóng góp kỷ niệm'},'+ Đóng góp kỷ niệm'),
    h('a',{className:'btn-sub b1-hd-sub',href:'/upload/','aria-label':'Gửi ảnh tự do'},'Gửi ảnh tự do')
  );
  const headLeft=h('div',{className:'b1-head-left'},wm,mkQuickActs());
  const m1=mkMusicBtn();m1.onclick=onMusicClick;musicBtns.push(m1);
  const s1=mkSearchBtn(()=>{if(openSearchFn)openSearchFn()});
  const head=h('header',{className:'b1-head'},headLeft,h('div',{className:'b1-head-tools'},s1,m1));
  enhanceButtons(head);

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

  const extraLinks=[['/secret/','Phòng kín']].map(([u,t])=>{
    const a=h('a',{href:u},t);if(u===curPath)a.setAttribute('aria-current','page');
    a.addEventListener('pointerenter',resetPrev);return a;
  });
  const znExtraBox=h('div',{className:'zn-extra'},...extraLinks);

  // Thanh công cụ mobile ở chân menu (đã loại bỏ 2 nút bật/tắt Chuyển động và Hiệu ứng phim — cả hai luôn tự động hoạt động)
  const m3=mkMusicBtn();m3.onclick=onMusicClick;musicBtns.push(m3);
  const s3=mkSearchBtn(()=>{toggleNav(false);if(openSearchFn)openSearchFn()});
  const mobTools=h('div',{className:'zn-mob-tools'},s3,m3);
  const fxRow=h('div',{className:'zn-fx-row'},mobTools);

  // Header bên trong menu: Logo + 2 nút hành động góc trái dùng kho button (components.html)
  const menuWm=wm.cloneNode(true);
  const menuLeft=h('div',{className:'b1-head-left'},menuWm,mkQuickActs());
  const m2=mkMusicBtn();m2.onclick=onMusicClick;musicBtns.push(m2);
  const s2=mkSearchBtn(()=>{toggleNav(false);if(openSearchFn)openSearchFn()});
  const zineTop=h('div',{className:'zn-top'},menuLeft,h('div',{className:'zn-acts'},s2,m2));
  enhanceButtons(zineTop);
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

  // E11 Con trỏ chữ "XEM" trên ảnh lớn (chỉ thiết bị có chuột fine, chỉ gắn 1 lần)
  if(matchMedia('(hover:hover) and (pointer:fine)').matches&&!$('.b1-cursor')){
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
  let d=$('#prof');if(!d){d=h('dialog',{id:'prof',className:'prof-dlg'});document.body.append(d);d.onclick=e=>{if(e.target===d)d.close()}}
  const roleLbl=m.role==='teacher'?'Thầy / Cô':'Học sinh B1K40';
  const body=h('div',{className:'prof-card'},
    h('div',{className:'prof-head'},
      h('span',{className:'prof-kicker'},'B1K40 · HỒ SƠ THÀNH VIÊN'),
      mkHandNav('close','Đóng',()=>d.close())
    ),
    h('div',{className:'prof-grid'},
      ...(m.photo?[h('figure',{className:'prof-photo'},h('img',{src:up(m.photo,m),alt:m.name}))]:[]),
      h('div',{className:'prof-info'},
        h('h3',{className:'prof-name'},m.name),
        ...(m.nick?[h('p',{className:'prof-nick'},'Biệt danh: ',h('strong',{},m.nick))]:[]),
        h('p',{className:'prof-role'},'Vai trò: '+roleLbl+(m.intro?' · '+m.intro:'')),
        ...(m.quote?[h('blockquote',{className:'prof-quote'},'“'+m.quote+'”')]:[]),
        ...(m.fun?[h('p',{className:'prof-fun'},m.fun)]:[])
      )
    )
  );
  const dl=renderDriveLinksEl(m.drive_links,'');
  if(dl)body.append(dl);
  d.replaceChildren(body);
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
    const [apiMem,chs,sts,gb]=await Promise.all([getData('memories'),getData('chapters'),safe('/stories',[]),safe('/guestbook',[])]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    const chList=$('#hj-chap-list');
    if(chList&&chs.length){
      chList.replaceChildren(...chs.slice(0,4).map(c=>h('a',{className:'hj-chip',href:'/chapter/?id='+encodeURIComponent(c.id)},'Chương '+c.number+': '+c.title)));
    }
    const stList=$('#hj-story-list');
    if(stList&&sts.length){
      stList.replaceChildren(...sts.slice(0,2).map(s=>h('a',{className:'hj-st-item',href:'/stories/'},
        h('strong',{},s.title||(s.text||'').slice(0,56)),
        h('span',{},(s.author||'B1K40')+(s.created?' · '+fmtDateVN(s.created):''))
      )));
    }
    const gbDesc=$('#hj-gb-desc');
    if(gbDesc&&gb.length){
      gbDesc.textContent=`Đã có ${gb.length} dòng lưu bút được chia sẻ. Hãy niêm phong lá thư tương lai hoặc viết lời nhắn của bạn.`;
    }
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

    // 3. Tùy chỉnh & đồng bộ Cuộn phim Trang chủ công khai (GET/PUT /api/home-filmstrip)
    const libItems=[
      ...CLASS_PHOTOS.map(p=>({id:'local:'+p.no,no:String(p.no),title:p.title||('Khung '+p.no),caption:p.caption||p.alt||'',src:p.file,thumb:p.thumb||p.file,w:p.w||1024,h:p.h||768})),
      ...apiMem.filter(m=>!m.secret&&!m.video&&(m.thumb||m.file)).map(m=>({id:'mem:'+m.id,no:'#'+m.id,title:m.title||('Ảnh #'+m.id),caption:m.caption||'',src:up(m.file,m),thumb:up(m.thumb||m.file,m),w:m.w||1024,h:m.h||768}))
    ];
    const libMap=new Map(libItems.map(x=>[x.id,x]));
    const DEF_FIDS=['local:04','local:14','local:16','local:12'];
    let savedCfg={frameIds:[...DEF_FIDS],version:0,updatedAt:0,isDefault:true};

    const applyFilmstripToHome=fids=>{
      const items=(fids||[]).map(id=>libMap.get(id)).filter(Boolean);
      if(!items.length)return;
      const stage=$('.story-stage'),stepsEl=$('.story-steps'),numEl=$('.story-num');
      if(stage){
        stage.replaceChildren(...items.map((it,idx)=>h('figure',{className:'story-slide'+(idx===0?' is-on':''),'data-no':it.no},
          h('img',{src:it.src,width:it.w,height:it.h,decoding:'async',alt:it.caption||it.title})
        )));
      }
      if(stepsEl){
        const nodes=[];
        items.forEach((it,idx)=>{
          if(idx>0)nodes.push(h('span',{},'·'));
          nodes.push(h('span',{className:'story-step'+(idx===0?' is-on':'')},'Khung '+it.no));
        });
        stepsEl.replaceChildren(...nodes);
      }
      if(numEl)numEl.textContent='Khung '+items[0].no;
      if(window.B1Motion)window.B1Motion.refresh();
    };

    const loadFilmstripCfg=async()=>{
      try{
        const r=await fetch(API+'/api/home-filmstrip?ts='+Date.now(),{credentials:CRED,cache:'no-store'});
        if(!r.ok)return;
        const d=await r.json();
        if(Array.isArray(d.frameIds)&&d.frameIds.length){
          savedCfg={frameIds:d.frameIds,version:Number(d.version||0),updatedAt:Number(d.updatedAt||0),isDefault:!!d.isDefault};
          applyFilmstripToHome(savedCfg.frameIds);
        }
      }catch(e){}
    };
    await loadFilmstripCfg();

    const modal=$('#fs-modal'),openBtn=$('#fs-open-btn'),closeBtn=$('#fs-close-btn'),cancelBtn=$('#fs-cancel-btn');
    const selList=$('#fs-sel-list'),selCnt=$('#fs-sel-cnt'),selEmpty=$('#fs-sel-empty');
    const libGrid=$('#fs-lib-grid'),libQ=$('#fs-lib-q'),libSt=$('#fs-lib-status');
    const pvBtn=$('#fs-preview-btn'),pvBox=$('#fs-preview-box'),pvImg=$('#fs-pv-img'),pvNum=$('#fs-pv-num'),pvCap=$('#fs-pv-cap'),pvInd=$('#fs-pv-ind');
    const saveBtn=$('#fs-save-btn'),resetBtn=$('#fs-reset-btn'),reloadBtn=$('#fs-reload-btn'),msgEl=$('#fs-msg');

    if(modal&&openBtn){
      enhanceButtons(modal);
      let draftIds=[],dirty=false,saving=false,pvIdx=0,dragId=null;
      const isSame=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
      const markDirty=()=>{dirty=!isSame(draftIds,savedCfg.frameIds)};
      const drawPreview=()=>{
        if(!pvBox||pvBox.hidden)return;
        const items=draftIds.map(id=>libMap.get(id)).filter(Boolean);
        if(!items.length){pvBox.hidden=true;return}
        pvIdx=((pvIdx%items.length)+items.length)%items.length;
        const it=items[pvIdx];
        if(pvImg)pvImg.src=it.src;
        if(pvNum)pvNum.textContent='Khung #'+it.no;
        if(pvCap)pvCap.textContent=(it.caption&&it.caption!==('Khung '+it.no))?it.caption:'';
        if(pvInd)pvInd.textContent=`${pvIdx+1} / ${items.length}`;
      };
      const drawModal=()=>{
        markDirty();
        if(selCnt)selCnt.textContent=String(draftIds.length);
        if(selEmpty)selEmpty.hidden=draftIds.length>0;
        if(selList){
          selList.replaceChildren(...draftIds.map((id,idx)=>{
            const it=libMap.get(id);if(!it)return null;
            const li=h('li',{className:'fs-sel-item',draggable:true,'data-fid':id},
              h('span',{className:'fs-sel-idx',title:'Kéo để đổi thứ tự'},'#'+(idx+1)),
              h('img',{src:it.thumb,alt:''}),
              h('div',{className:'fs-sel-info'},h('strong',{},'KHUNG '+it.no)),
              h('div',{className:'fs-sel-ctrls'},
                h('button',{type:'button',className:'fs-mini-btn',disabled:idx===0,'aria-label':'Lên',onclick:()=>{[draftIds[idx-1],draftIds[idx]]=[draftIds[idx],draftIds[idx-1]];drawModal()}},'↑'),
                h('button',{type:'button',className:'fs-mini-btn',disabled:idx===draftIds.length-1,'aria-label':'Xuống',onclick:()=>{[draftIds[idx+1],draftIds[idx]]=[draftIds[idx],draftIds[idx+1]];drawModal()}},'↓'),
                h('button',{type:'button',className:'fs-mini-btn is-rm','aria-label':'Bỏ khung',onclick:()=>{draftIds.splice(idx,1);drawModal()}},'×')
              )
            );
            li.ondragstart=e=>{dragId=id;li.classList.add('is-dragging');if(e.dataTransfer)e.dataTransfer.setData('text/plain',id)};
            li.ondragend=()=>{dragId=null;li.classList.remove('is-dragging')};
            li.ondragover=e=>e.preventDefault();
            li.ondrop=e=>{
              e.preventDefault();
              const fid=dragId||(e.dataTransfer&&e.dataTransfer.getData('text/plain'));
              if(!fid||fid===id)return;
              const a=draftIds.indexOf(fid),b=draftIds.indexOf(id);
              if(a>=0&&b>=0){const [mv]=draftIds.splice(a,1);draftIds.splice(b,0,mv);drawModal()}
            };
            return li;
          }).filter(Boolean));
        }
        const qTxt=norm((libQ&&libQ.value||'').trim());
        const fl=libItems.filter(it=>!qTxt||norm(it.no+' '+it.title+' '+it.caption).includes(qTxt));
        if(libSt)libSt.textContent=libItems.length?(fl.length?`Hiển thị ${fl.length} ảnh — bấm để thêm/bỏ khỏi Cuộn phim`:'Không tìm thấy ảnh phù hợp.'):'Thư viện ảnh đang trống.';
        if(libGrid){
          const setIds=new Set(draftIds);
          libGrid.replaceChildren(...fl.map(it=>{
            const picked=setIds.has(it.id);
            return h('button',{type:'button',className:'fs-lib-card'+(picked?' is-picked':''),'aria-pressed':String(picked),onclick:()=>{
              if(picked){draftIds=draftIds.filter(x=>x!==it.id)}
              else{
                if(draftIds.length>=12){if(msgEl)msgEl.textContent='Tối đa 12 khung hình trong Cuộn phim.';return}
                draftIds.push(it.id);
              }
              if(msgEl)msgEl.textContent='';
              drawModal();
            }},
              h('img',{src:it.thumb,alt:it.title,loading:'lazy'}),
              h('span',{className:'fs-lib-tag'},'Khung #'+it.no),
              ...(picked?[h('span',{className:'fs-lib-chk','aria-hidden':'true'},'✓')]:[])
            );
          }));
        }
        drawPreview();
      };
      const tryClose=()=>{
        if(saving)return;
        if(dirty&&!confirm('Bạn có thay đổi chưa lưu. Hủy chỉnh sửa và đóng?'))return;
        modal.hidden=true;if(pvBox)pvBox.hidden=true;
      };
      openBtn.onclick=async()=>{
        if(msgEl)msgEl.textContent='';
        if(reloadBtn)reloadBtn.hidden=true;
        if(pvBox)pvBox.hidden=true;
        await loadFilmstripCfg();
        draftIds=savedCfg.frameIds.filter(id=>libMap.has(id));
        if(!draftIds.length)draftIds=[...DEF_FIDS];
        modal.hidden=false;
        drawModal();
      };
      if(closeBtn)closeBtn.onclick=tryClose;
      if(cancelBtn)cancelBtn.onclick=tryClose;
      modal.onclick=e=>{if(e.target===modal)tryClose()};
      if(libQ)libQ.oninput=drawModal;
      if(resetBtn)resetBtn.onclick=()=>{draftIds=[...savedCfg.frameIds];if(msgEl)msgEl.textContent='Đã khôi phục cấu hình đang lưu trên hệ thống.';drawModal()};
      if(pvBtn)pvBtn.onclick=()=>{
        if(!draftIds.length){if(msgEl)msgEl.textContent='Hãy chọn ít nhất 1 khung hình để xem trước.';return}
        pvIdx=0;if(pvBox)pvBox.hidden=false;drawPreview();
      };
      $('#fs-pv-prev')?.addEventListener('click',()=>{pvIdx--;drawPreview()});
      $('#fs-pv-next')?.addEventListener('click',()=>{pvIdx++;drawPreview()});
      $('#fs-pv-close')?.addEventListener('click',()=>{if(pvBox)pvBox.hidden=true});
      if(reloadBtn)reloadBtn.onclick=async()=>{
        await loadFilmstripCfg();
        draftIds=[...savedCfg.frameIds];
        reloadBtn.hidden=true;
        if(msgEl)msgEl.textContent='Đã tải cấu hình mới nhất từ hệ thống (phiên bản v'+savedCfg.version+').';
        drawModal();
      };
      if(saveBtn)saveBtn.onclick=async()=>{
        if(saving)return;
        if(!draftIds.length){if(msgEl)msgEl.textContent='Vui lòng chọn ít nhất 1 khung hình trước khi lưu.';return}
        saving=true;saveBtn.disabled=true;saveBtn.classList.remove('is-success','is-error');saveBtn.classList.add('is-loading');
        if(msgEl)msgEl.textContent='Đang lưu cấu hình Cuộn phim chung cho toàn website…';
        try{
          const r=await fetch(API+'/api/home-filmstrip',{
            method:'PUT',credentials:CRED,
            headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},
            body:JSON.stringify({frameIds:draftIds,expectedVersion:savedCfg.version})
          });
          const d=await r.json().catch(()=>({}));
          if(r.status===409&&d.conflict){
            saveBtn.classList.remove('is-loading');saveBtn.classList.add('is-error');
            if(msgEl)msgEl.textContent=d.detail||'Cấu hình đã được người khác cập nhật. Bấm "Tải cấu hình mới" trước khi lưu.';
            if(reloadBtn)reloadBtn.hidden=false;
            return;
          }
          if(!r.ok)throw new Error(d.detail||('Lỗi lưu cấu hình ('+r.status+')'));
          savedCfg={frameIds:d.frameIds||draftIds,version:Number(d.version||savedCfg.version+1),updatedAt:Number(d.updatedAt||Date.now()/1000),isDefault:false};
          applyFilmstripToHome(savedCfg.frameIds);
          dirty=false;
          saveBtn.classList.remove('is-loading');saveBtn.classList.add('is-success');
          if(msgEl)msgEl.textContent='Đã lưu cấu hình Cuộn phim cho toàn website!';
          setTimeout(()=>{saveBtn.classList.remove('is-success');modal.hidden=true;if(pvBox)pvBox.hidden=true},650);
        }catch(err){
          saveBtn.classList.remove('is-loading');saveBtn.classList.add('is-error');
          if(msgEl)msgEl.textContent='Lỗi: '+(err.message||'Không lưu được cấu hình.');
        }finally{
          saving=false;saveBtn.disabled=false;
        }
      };
    }
  },
  async roll(set){
    const apiMem=await getData('memories'),ph=[...CLASS_PHOTOS,...apiMem];
    const pj=$('#proj');if(pj){if(ph.length)pj.onclick=()=>projector(ph,set);else pj.disabled=true}
    // Dựng băng phim 35mm tự động từ toàn bộ ảnh thật hiện có (tự nhận ảnh mới)
    const tk=$('#film-ticker-track');
    if(tk&&ph.length){
      const tickerPhotos=ph.filter(p=>!p.video&&(p.thumb||p.file)).slice(0,16);
      const thumbs=[...tickerPhotos,...tickerPhotos].map(p=>h('span',{className:'film-thumb'},h('img',{src:up(p.thumb||p.file,p),width:118,height:74,alt:'',loading:'lazy',decoding:'async'})));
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
      const ol=h('ol',{className:'proof-flow is-size-'+curSize},...list.map((p,idx)=>{
        const num=p.no||String(idx+1).padStart(2,'0');
        const dt=stampOf(p);
        const sub=[p.caption||p.title||'',dt].filter(Boolean).join(' · ');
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
        const dl=renderDriveLinksEl(p.drive_links,(p.caption||'')+' '+(p.file||''));
        if(dl)li.append(dl);
        return li;
      }));
      rolls.replaceChildren(h('section',{className:'proof-sheet'},ol));
      initMotion();
      if(window.B1Motion)window.B1Motion.refresh();
    };

    // VIII. Tùy chỉnh 3 mức kích thước Cuộn phim (Rất nhỏ xs / Vừa md / Lớn lg) không mất vị trí cuộn
    let curSize=(()=>{try{const v=localStorage.getItem('b1-roll-size');return v==='sm'?'md':(v||'md')}catch(e){return 'md'}})();
    if(!['xs','md','lg'].includes(curSize))curSize='md';
    const syncSizeBtns=()=>{
      $$('[data-rsize]').forEach(b=>{
        const on=b.dataset.rsize===curSize;
        b.classList.toggle('is-on',on);
        b.setAttribute('aria-pressed',String(on));
      });
      const ol=$('.proof-flow');
      if(ol){ol.classList.remove('is-size-xs','is-size-sm','is-size-md','is-size-lg');ol.classList.add('is-size-'+curSize)}
    };
    $$('[data-rsize]').forEach(b=>{
      b.onclick=()=>{
        const y=window.scrollY;
        curSize=b.dataset.rsize;
        try{localStorage.setItem('b1-roll-size',curSize)}catch(e){}
        syncSizeBtns();
        requestAnimationFrame(()=>window.scrollTo({top:y,behavior:'instant'}));
      };
    });

    // VI. Gửi ảnh tự do trực tiếp vào Cuộn phim (nhiều ảnh, không bắt buộc chương)
    const upModal=$('#roll-upload-modal'),openUpBtn=$('#roll-open-upload'),closeUpBtn=$('#roll-up-close');
    const upForm=$('#roll-up-form'),upFiles=$('#roll-up-files'),upPrev=$('#roll-up-prev'),upChap=$('#roll-up-chap'),upMsg=$('#roll-up-msg'),upSub=$('#roll-up-submit');
    if(openUpBtn&&upModal){
      openUpBtn.onclick=async()=>{
        upModal.hidden=false;
        if(upChap&&upChap.options.length<=1){
          const chs=await getData('chapters');
          chs.forEach(c=>upChap.append(h('option',{value:String(c.id)},'Chương '+c.number+': '+c.title)));
        }
      };
    }
    if(closeUpBtn&&upModal)closeUpBtn.onclick=()=>{upModal.hidden=true};
    if(upModal)upModal.onclick=e=>{if(e.target===upModal)upModal.hidden=true};
    if(upFiles&&upPrev){
      upFiles.onchange=()=>{
        const fs=[...(upFiles.files||[])];
        if(!fs.length){upPrev.hidden=true;upPrev.replaceChildren();return}
        upPrev.hidden=false;
        upPrev.replaceChildren(...fs.map(f=>h('div',{className:'roll-up-th'},
          h('img',{src:URL.createObjectURL(f),alt:f.name}),
          h('span',{},f.name.slice(0,22))
        )));
      };
    }
    if(upForm){
      upForm.onsubmit=async e=>{
        e.preventDefault();
        const fs=[...(upFiles&&upFiles.files||[])];
        if(!fs.length){if(upMsg)upMsg.textContent='Vui lòng chọn ít nhất 1 ảnh.';return}
        if(upSub)upSub.disabled=true;
        let okCount=0,errMsg='';
        const nm=$('#roll-up-name')?.value.trim()||'';
        const yr=$('#roll-up-year')?.value.trim()||'0';
        const ch=$('#roll-up-chap')?.value||'0';
        const cat=$('#roll-up-cat')?.value.trim()||'Ảnh lớp';
        const cap=$('#roll-up-cap')?.value.trim()||'';
        const drv=$('#roll-up-drive')?.value.trim()||'';
        let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(ex){}
        for(let i=0;i<fs.length;i++){
          if(upMsg)upMsg.textContent=`Đang gửi ảnh ${i+1}/${fs.length}…`;
          const fd=new FormData();
          fd.set('file',fs[i]);fd.set('name',nm);fd.set('year',yr||'0');fd.set('chapter_id',ch||'0');
          fd.set('category',cat);fd.set('caption',cap);fd.set('drive_links',drv);
          try{
            const r=await fetch(API+'/api/roll/submit',{method:'POST',credentials:CRED,headers:{'X-Requested-With':'fetch',...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})},body:fd});
            const d=await r.json().catch(()=>({}));
            if(!r.ok)throw new Error(d.detail||'Lỗi tải ảnh');
            okCount++;
          }catch(err){errMsg=err.message||'Lỗi tải ảnh'}
        }
        if(upSub)upSub.disabled=false;
        if(okCount){
          upForm.reset();if(upPrev){upPrev.hidden=true;upPrev.replaceChildren()}
          if(upMsg)upMsg.textContent=`Đã gửi ${okCount}/${fs.length} ảnh vào hàng chờ duyệt. Ảnh sẽ tự động xuất hiện trong Cuộn phim sau khi quản trị viên duyệt.`+(errMsg?' ('+errMsg+')':'');
        }else if(upMsg){
          upMsg.textContent='Không gửi được: '+(errMsg||'Thử lại sau.');
        }
      };
    }

    draw();
    syncSizeBtns();
  },
  async about(set){
    const [apiMem,apiCh,apiPpl,b1Posts]=await Promise.all([getData('memories'),getData('chapters'),getData('members'),safe('/stories?topic=B1K40',[])]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const meta=$('#about-inline-meta');
    if(meta){
      const parts=[all.length+' khung ảnh'];
      if(apiPpl.length)parts.push(apiPpl.length+' thành viên');
      if(apiCh.length)parts.push(apiCh.length+' chương');
      if(b1Posts.length)parts.push(b1Posts.length+' bài viết B1K40');
      meta.textContent=parts.join(' · ');
    }
    const tgEl=$('#about-tagline');
    if(tgEl&&set&&set.tagline)tgEl.textContent='THPT Chuyên Lê Quý Đôn · '+set.tagline;
    const bodyEl=$('#about-body');
    if(bodyEl&&set&&set.about&&set.about.trim()){
      bodyEl.hidden=false;
      const paras=set.about.trim().split(/\n+/).filter(Boolean).map(p=>h('p',{},p));
      const dl=renderDriveLinksEl('',set.about);
      bodyEl.replaceChildren(...paras,...(dl?[dl]:[]));
    }
    const postsEl=$('#b1k40-posts'),emptyEl=$('#b1k40-empty'),mineEl=$('#b1k40-mine');
    const drawPosts=arr=>{
      if(!postsEl)return;
      if(arr&&arr.length){
        if(emptyEl)emptyEl.hidden=true;
        postsEl.replaceChildren(...arr.map(p=>{
          const card=h('article',{className:'b1k40-card m-rise is-in'},
            h('div',{className:'b1k40-card-meta'},h('span',{},p.author||'B1K40'),...(p.created?[h('span',{},'· '+fmtDateVN(p.created))]:[])),
            ...(p.title?[h('h3',{className:'b1k40-card-h'},p.title)]:[]),
            h('p',{className:'b1k40-card-p'},p.text)
          );
          const dl=renderDriveLinksEl(p.drive_links,p.text);
          if(dl)card.append(dl);
          return card;
        }));
      }else{
        postsEl.replaceChildren();
        if(emptyEl)emptyEl.hidden=false;
      }
    };
    drawPosts(b1Posts);
    const fm=$('#b1k40-form'),msg=$('#b1k40-msg');
    if(fm){
      fm.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',fm);
        const fd=new FormData();
        fd.set('title',($('#b1k40-title')?.value||'').trim());
        fd.set('author',($('#b1k40-author')?.value||'').trim());
        fd.set('text',($('#b1k40-text')?.value||'').trim());
        fd.set('drive_links',($('#b1k40-drive')?.value||'').trim());
        fd.set('topic','B1K40');
        fd.set('kind','b1k40');
        if(!fd.get('text'))return;
        btn.disabled=true;if(msg)msg.textContent='Đang gửi bài B1K40…';
        let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(ex){}
        try{
          const r=await fetch(API+'/api/stories/submit',{method:'POST',credentials:CRED,headers:{'X-Requested-With':'fetch',...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})},body:fd});
          const d=await r.json().catch(()=>({}));
          btn.disabled=false;
          if(!r.ok)throw new Error(d.detail||'Không gửi được bài viết.');
          const sentTitle=fd.get('title'),sentText=fd.get('text');
          fm.reset();
          if(msg)msg.textContent='Đã gửi bài viết B1K40! Trạng thái: Đang chờ quản trị viên duyệt trước khi hiển thị công khai.';
          if(mineEl){
            mineEl.hidden=false;
            mineEl.prepend(h('div',{className:'b1k40-pending-note'},
              h('span',{className:'mh-badge'},'CHỜ DUYỆT'),
              h('strong',{},sentTitle||'Bài viết B1K40 vừa gửi'),
              h('p',{},String(sentText).slice(0,180)),
              h('small',{},'Gửi ngày '+fmtDateVN(d.created||Date.now()))
            ));
          }
        }catch(err){btn.disabled=false;if(msg)msg.textContent='Lỗi: '+(err.message||'Thử lại sau.')}
      };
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
    const list=$('#cast-list'),emptyEl=$('#cast-empty'),note=$('#cast-meta'),adm=$('#cast-admin-link');
    const searchIn=$('#cast-search'),toolbar=$('#cast-toolbar');
    if(toolbar)enhanceButtons(toolbar);
    if(adm&&me&&me.admin)adm.hidden=false;

    // Custom handcrafted SVG builders (DNA: lqddn-gate.svg + phuong-branch.svg + BAKED_UL)
    const mkSvgNode=(htmlStr)=>{const d=document.createElement('div');d.innerHTML=htmlStr.trim();return d.firstElementChild};
    const mkWashiTape=()=>mkSvgNode(`<svg class="cast-tape-svg" viewBox="0 0 116 26" aria-hidden="true">
      <path d="M4 3 L12 1 L110 2 L114 7 L111 13 L115 20 L108 24 L8 25 L2 19 L5 12 Z" fill="#e9dac0" fill-opacity=".86" stroke="#c8b496" stroke-width="1"/>
      <path d="M16 9 L96 8 M22 16 L88 15" stroke="#c4ad8c" stroke-width=".7" stroke-opacity=".45" stroke-dasharray="6 4"/>
    </svg>`);
    const mkFlaskPlaceholder=()=>mkSvgNode(`<svg class="cast-flask-svg" viewBox="0 0 180 170" fill="none" aria-hidden="true">
      <path d="M18 28 H162 M18 148 H162" stroke="#d4c5b0" stroke-width="1" stroke-dasharray="4 4"/>
      <path d="M74 34 H106 M80 34 V66 L50 124 A10 10 0 0 0 59 138 H121 A10 10 0 0 0 130 124 L100 66 V34" stroke="#1f1715" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="#fbf7f0"/>
      <path d="M58 112 C72 104 86 118 102 108 C110 103 118 107 123 113 L127 124 A8 8 0 0 1 120 135 H60 A8 8 0 0 1 53 124 Z" fill="#9e1b1e" fill-opacity=".85"/>
      <path d="M62 114 C75 108 90 119 106 110 C112 107 118 109 122 114" stroke="#c96a4b" stroke-width="2" stroke-linecap="round"/>
      <circle cx="80" cy="122" r="3.5" fill="#f8f2e7" fill-opacity=".75"/>
      <circle cx="96" cy="118" r="2.5" fill="#f8f2e7" fill-opacity=".8"/>
      <circle cx="89" cy="96" r="4" stroke="#5b8fa8" stroke-width="1.6"/>
      <circle cx="96" cy="81" r="2.8" stroke="#5b8fa8" stroke-width="1.5"/>
      <circle cx="86" cy="52" r="3.2" fill="#5b8fa8" fill-opacity=".45"/>
      <path d="M90 12 V22 M76 18 L81 24 M104 18 L99 24" stroke="#c96a4b" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M138 62 C132 54 139 44 148 48 C154 51 150 61 142 64 Z" fill="#D62828" fill-opacity=".82"/>
      <path d="M36 74 C31 68 36 59 44 62 C49 64 46 72 39 75 Z" fill="#c96a4b" fill-opacity=".78"/>
      <path d="M134 94 L148 94 M141 87 L141 101" stroke="#5b8fa8" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`);
    const mkElemStamp=(code,noStr,isTeacher)=>mkSvgNode(`<svg class="cast-elem-svg" viewBox="0 0 68 68" fill="none" aria-hidden="true">
      <path d="M2 2 H56 L66 12 V66 H2 Z" fill="#f4ede2" stroke="#1f1715" stroke-width="1.6"/>
      <path d="M6 6 H54 L62 14 V62 H6 Z" stroke="#9e1b1e" stroke-width=".9" stroke-dasharray="3 2"/>
      <text x="10" y="18" fill="#5b8fa8" font-family="IBM Plex Mono, monospace" font-size="8.5" font-weight="700">[${code}]</text>
      <text x="34" y="42" text-anchor="middle" fill="#9e1b1e" font-family="Oswald, sans-serif" font-size="20" font-weight="700">K40</text>
      <text x="34" y="55" text-anchor="middle" fill="#1f1715" font-family="IBM Plex Mono, monospace" font-size="7.5" letter-spacing=".8">${isTeacher?'TEACHER':'NO.'+noStr}</text>
    </svg>`);
    const mkArchiveStamp=()=>mkSvgNode(`<svg class="cast-stamp-svg" viewBox="0 0 156 32" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="153" height="29" stroke="#9e1b1e" stroke-width="1.5" stroke-dasharray="14 2 48 2 34 2"/>
      <rect x="4.5" y="4.5" width="147" height="23" stroke="#9e1b1e" stroke-width=".8" stroke-opacity=".6"/>
      <text x="78" y="20" text-anchor="middle" fill="#9e1b1e" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="700" letter-spacing="1.2">ĐÃ LƯU TRỮ · B1K40</text>
    </svg>`);
    const mkQuoteMark=()=>mkSvgNode(`<svg class="cast-qmark-svg" viewBox="0 0 38 30" fill="none" aria-hidden="true">
      <path d="M14 4 C7 8 4 14 4 21 C4 25 7 28 11 28 C14.5 28 17 25.5 17 22 C17 18.8 14.8 16.8 12 16.5 C12.5 12.5 15 9.5 18 7 Z M33 4 C26 8 23 14 23 21 C23 25 26 28 30 28 C33.5 28 36 25.5 36 22 C36 18.8 33.8 16.8 31 16.5 C31.5 12.5 34 9.5 37 7 Z" fill="#c96a4b" fill-opacity=".34"/>
    </svg>`);

    let allPeople=[...apiPpl],curRole='all',curQ='';
    const renderRoster=(arr)=>{
      allPeople=[...arr];
      if(note){
        note.textContent=allPeople.length?('THPT Chuyên Lê Quý Đôn · '+allPeople.length+' hồ sơ thành viên'):'THPT Chuyên Lê Quý Đôn';
      }
      const ql=norm(curQ.trim());
      const filtered=allPeople.filter(m=>{
        const okRole=curRole==='all'||(m.role||'student')===curRole;
        const okQ=!ql||norm([m.name,m.nick,m.intro,m.quote,m.fun].join(' ')).includes(ql);
        return okRole&&okQ;
      });
      if(!list)return;
      if(!filtered.length){
        list.replaceChildren();
        if(emptyEl){
          emptyEl.hidden=false;
          emptyEl.textContent=allPeople.length?'Không tìm thấy thành viên phù hợp với từ khóa hoặc bộ lọc hiện tại.':'Chưa có hồ sơ thành viên nào. Bấm “Thêm thành viên” để ghi danh hồ sơ đầu tiên.';
        }
        return;
      }
      if(emptyEl)emptyEl.hidden=true;
      list.replaceChildren(...filtered.map((m,idx)=>{
        const stableNo=String(m.id||idx+1).padStart(2,'0');
        const dispNo=String(idx+1).padStart(2,'0');
        const isTeacher=m.role==='teacher';
        const elemCode=(isTeacher?'GV-':'B1-')+stableNo;
        const roleTxt=(isTeacher?'Thầy / Cô':'Học sinh')+(m.intro?' · '+m.intro:'');
        const media=m.photo
          ? h('div',{className:'cast-card-media'},
              mkWashiTape(),
              h('div',{className:'cast-print-mat'},
                h('img',{src:up(m.photo,m),alt:'Ảnh chân dung '+m.name,loading:idx<4?'eager':'lazy',decoding:'async'}),
                h('span',{className:'cast-card-no'},'NO. '+dispNo)
              )
            )
          : h('div',{className:'cast-card-media is-fallback'},
              mkWashiTape(),
              h('div',{className:'cast-print-mat is-sketch'},
                mkFlaskPlaceholder(),
                h('span',{className:'cast-card-ph-lbl'},'CHƯA LƯU ẢNH HỒ SƠ'),
                h('span',{className:'cast-card-no'},'NO. '+dispNo)
              )
            );
        const nameWrap=h('div',{className:'cast-name-wrap'},
          h('h3',{className:'cast-card-name'},m.name),
          svgEl('cast-name-ul','0 0 220 14',[[BAKED_UL,'']],false)
        );
        const body=h('div',{className:'cast-card-body'},
          h('div',{className:'cast-body-top'},
            h('div',{className:'cast-body-id'},
              nameWrap,
              ...(m.nick?[h('p',{className:'cast-card-nick'},'Biệt danh: ',h('strong',{},m.nick))]:[])
            ),
            mkElemStamp(elemCode,dispNo,isTeacher)
          ),
          h('p',{className:'cast-card-role'},h('span',{className:'cast-card-rlbl'},'Vai trò: '),roleTxt),
          ...(m.quote?[h('blockquote',{className:'cast-card-quote'},mkQuoteMark(),h('span',{},m.quote))]:[]),
          ...(m.fun?[h('p',{className:'cast-card-fun'},m.fun)]:[]),
          h('div',{className:'cast-card-foot'},
            mkArchiveStamp(),
            h('span',{className:'cast-card-more'},'Xem hồ sơ →')
          )
        );
        const cardBtn=h('button',{type:'button',className:'cast-card-btn','aria-label':'Xem hồ sơ '+m.name,onclick:()=>profile(m)},media,body);
        return h('li',{className:'cast-card m-rise is-in'},cardBtn);
      }));
      if(window.B1Motion)window.B1Motion.refresh();
    };
    renderRoster(apiPpl);

    $$('[data-cast-role]').forEach(b=>{
      b.onclick=()=>{
        curRole=b.dataset.castRole||'all';
        $$('[data-cast-role]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
        renderRoster(allPeople);
      };
    });
    if(searchIn)searchIn.oninput=()=>{curQ=searchIn.value;renderRoster(allPeople)};

    // Modal Thêm thành viên (dùng kho button components.html: .btn-ink & .btn-sub)
    const openBtn=$('#cast-add-open'),modal=$('#cast-add-modal'),closeBtn=$('#cast-add-close'),cancelBtn=$('#cast-add-cancel');
    const form=$('#cast-add-form'),subBtn=$('#cast-add-submit'),msgEl=$('#cast-add-msg'),noteEl=$('#cast-add-note');
    const photoIn=$('#cast-f-photo'),prevWrap=$('#cast-f-prev'),prevImg=$('#cast-f-prev-img'),clearPhoto=$('#cast-f-photo-clear');
    if(modal&&openBtn&&form){
      enhanceButtons(modal);
      if(noteEl&&me&&me.admin){
        noteEl.textContent='Bạn đang đăng nhập quản trị — hồ sơ thành viên mới sẽ được thêm và hiển thị ngay trong danh sách.';
      }
      let prevUrl='',submitting=false;
      const clearPreview=()=>{
        if(prevUrl){try{URL.revokeObjectURL(prevUrl)}catch(e){}prevUrl=''}
        if(prevImg)prevImg.src='';
        if(prevWrap)prevWrap.hidden=true;
        if(photoIn)photoIn.value='';
      };
      const closeModal=()=>{
        if(submitting)return;
        modal.hidden=true;
      };
      openBtn.onclick=()=>{
        if(msgEl)msgEl.textContent='';
        if(subBtn)subBtn.classList.remove('is-success','is-error','is-loading');
        modal.hidden=false;
        $('#cast-f-name')?.focus();
      };
      if(closeBtn)closeBtn.onclick=closeModal;
      if(cancelBtn)cancelBtn.onclick=closeModal;
      modal.onclick=e=>{if(e.target===modal)closeModal()};
      if(clearPhoto)clearPhoto.onclick=clearPreview;
      if(photoIn){
        photoIn.onchange=()=>{
          const f=photoIn.files&&photoIn.files[0];
          if(!f){clearPreview();return}
          if(!/^image\/(jpeg|png|webp)$/i.test(f.type)){
            if(msgEl)msgEl.textContent='Ảnh chân dung chỉ hỗ trợ định dạng JPG, PNG hoặc WebP.';
            clearPreview();return;
          }
          if(f.size>6*1024*1024){
            if(msgEl)msgEl.textContent='Ảnh chân dung tối đa 6 MB.';
            clearPreview();return;
          }
          if(msgEl)msgEl.textContent='';
          if(prevUrl)try{URL.revokeObjectURL(prevUrl)}catch(e){}
          prevUrl=URL.createObjectURL(f);
          if(prevImg)prevImg.src=prevUrl;
          if(prevWrap)prevWrap.hidden=false;
        };
      }
      form.onsubmit=async e=>{
        e.preventDefault();
        if(submitting)return;
        const nm=($('#cast-f-name')?.value||'').trim();
        if(!nm){if(msgEl)msgEl.textContent='Vui lòng nhập họ tên thành viên.';return}
        const fd=new FormData(form);
        fd.set('name',nm);
        submitting=true;
        if(subBtn){subBtn.disabled=true;subBtn.classList.remove('is-success','is-error');subBtn.classList.add('is-loading')}
        if(msgEl)msgEl.textContent='Đang gửi hồ sơ thành viên…';
        let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(ex){}
        try{
          const r=await fetch(API+'/api/members/propose',{
            method:'POST',credentials:CRED,
            headers:{'X-Requested-With':'fetch',...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})},
            body:fd
          });
          const d=await r.json().catch(()=>({}));
          if(!r.ok)throw new Error(d.detail||('Không lưu được hồ sơ ('+r.status+')'));
          if(subBtn){subBtn.classList.remove('is-loading');subBtn.classList.add('is-success')}
          form.reset();clearPreview();
          if(d.published){
            delete DATA.members;
            const fresh=await getData('members');
            renderRoster(fresh);
            if(msgEl)msgEl.textContent='Đã thêm thành viên mới vào danh sách B1K40!';
            setTimeout(()=>{if(subBtn)subBtn.classList.remove('is-success');modal.hidden=true},750);
          }else{
            if(msgEl)msgEl.textContent='Đã gửi hồ sơ thành viên! Hồ sơ sẽ hiển thị công khai sau khi quản trị viên duyệt.';
          }
        }catch(err){
          if(subBtn){subBtn.classList.remove('is-loading');subBtn.classList.add('is-error')}
          if(msgEl)msgEl.textContent='Lỗi: '+(err.message||'Thử lại sau.');
        }finally{
          submitting=false;
          if(subBtn)subBtn.disabled=false;
        }
      };
    }
  },
  async stories(){
    const [items,apiMem]=await Promise.all([safe('/stories',[]),getData('memories')]);
    const all=[...CLASS_PHOTOS,...apiMem];
    renderAllSlots(apiMem,all);
    bindPhotoClicks(all);
    const box=$('#clips'),wrap=$('#stories-feed-wrap'),meta=$('#stories-meta'),empty=$('#stories-empty');
    const qIn=$('#st-q'),topicsEl=$('#st-topics'),moreWrap=$('#st-more-wrap'),moreBtn=$('#st-more-btn');
    const writeModal=$('#st-write-modal'),openWrite=$('#st-open-write'),closeWrite=$('#st-write-close'),writeForm=$('#st-write-form'),fMsg=$('#st-f-msg');
    const detModal=$('#st-detail-modal'),detClose=$('#st-det-close'),detTitle=$('#st-det-title'),detBody=$('#st-det-body'),detCmts=$('#st-det-comments'),cmtForm=$('#st-cmt-form'),cmtMsg=$('#st-c-msg');
    const mineWrap=$('#st-mine-wrap'),mineList=$('#st-mine-list');

    const TOPICS=['Tất cả','Chuyện lớp','Thầy cô','Bạn bè','Sự kiện','Cảm nghĩ','B1K40'];
    let curTopic='Tất cả',curQ='',limitN=8,curStoryId=null;

    const openDetail=async id=>{
      curStoryId=id;
      if(!detModal)return;
      detModal.hidden=false;
      if(detBody)detBody.replaceChildren(h('p',{className:'mh-auth-note'},'Đang tải bài viết…'));
      if(detCmts)detCmts.replaceChildren();
      if(cmtMsg)cmtMsg.textContent='';
      try{
        let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(e){}
        const r=await fetch(API+'/api/stories/'+id,{credentials:CRED,headers:{...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})}});
        const s=await r.json();
        if(!r.ok)throw new Error(s.detail||'Không tải được bài viết.');
        if(detTitle)detTitle.textContent=s.title||(s.kind==='quote'?'Trích dẫn B1K40':'Chuyện lớp');
        const bodyNodes=[
          h('p',{className:'st-det-meta'},h('span',{className:'st-tag'},s.topic||'Chuyện lớp'),' · ',h('strong',{},s.author||'B1K40'),...(s.created?[' · '+fmtDateVN(s.created)]:[])),
          ...(s.image?[h('img',{className:'st-det-img',src:up(s.image),alt:s.title||''})]:[]),
          ...String(s.text||'').split(/\n+/).filter(Boolean).map(p=>h('p',{className:'st-det-p'},p))
        ];
        const dl=renderDriveLinksEl(s.drive_links,s.text);
        if(dl)bodyNodes.push(dl);
        if(detBody)detBody.replaceChildren(...bodyNodes);
        const cmts=s.comments||[];
        if(detCmts){
          detCmts.replaceChildren(...(cmts.length?cmts.map(c=>h('div',{className:'st-cmt-item'},
            h('p',{},c.text),
            h('small',{},'— '+c.author+(c.created?' · '+fmtDateVN(c.created):''))
          )):[h('p',{className:'mh-auth-note'},'Chưa có bình luận nào. Hãy để lại bình luận đầu tiên!')]));
        }
      }catch(err){
        if(detBody)detBody.replaceChildren(h('p',{className:'mh-auth-note'},err.message||'Lỗi tải bài viết.'));
      }
    };

    const drawFeed=()=>{
      const ql=norm(curQ.trim());
      const filtered=items.filter(s=>{
        const tp=(s.topic||'Chuyện lớp').trim();
        const okTopic=curTopic==='Tất cả'||tp.toLowerCase()===curTopic.toLowerCase()||(curTopic==='B1K40'&&s.kind==='b1k40');
        const okQ=!ql||norm([s.title,s.text,s.author,tp].join(' ')).includes(ql);
        return okTopic&&okQ;
      });
      if(meta){
        if(filtered.length){meta.hidden=false;meta.textContent=filtered.length+' bài viết'}
        else{meta.hidden=true;meta.textContent=''}
      }
      if(!box)return;
      if(!filtered.length){
        if(wrap)wrap.hidden=true;
        if(empty)empty.hidden=false;
        return;
      }
      if(wrap)wrap.hidden=false;
      if(empty)empty.hidden=true;
      const shown=filtered.slice(0,limitN);
      box.replaceChildren(...shown.map(s=>{
        const excerpt=String(s.text||'').length>220?String(s.text).slice(0,220)+'…':String(s.text||'');
        const card=h('article',{className:'story-item forum-card m-rise is-in'},
          h('div',{className:'forum-meta'},
            h('span',{className:'st-tag'},s.topic||'Chuyện lớp'),
            h('span',{},s.author||'B1K40'),
            ...(s.created?[h('span',{},'· '+fmtDateVN(s.created))]:[]),
            h('span',{},'· '+(s.comment_count||0)+' bình luận')
          ),
          ...(s.title?[h('h3',{className:'forum-title'},h('button',{type:'button',className:'forum-title-btn',onclick:()=>openDetail(s.id)},s.title))]:[]),
          ...(s.image?[h('img',{className:'forum-thumb',src:up(s.image),alt:s.title||'',loading:'lazy'})]:[]),
          s.kind==='quote'?h('blockquote',{},'“'+excerpt+'”'):h('p',{className:'forum-excerpt'},excerpt)
        );
        const dl=renderDriveLinksEl(s.drive_links,s.text);
        if(dl)card.append(dl);
        card.append(h('div',{className:'forum-foot'},h('button',{type:'button',className:'link-pen',onclick:()=>openDetail(s.id)},'Đọc chi tiết & bình luận →')));
        return card;
      }));
      if(moreWrap)moreWrap.hidden=filtered.length<=limitN;
      if(window.B1Motion)window.B1Motion.refresh();
    };

    const drawTopics=()=>{
      if(!topicsEl)return;
      topicsEl.replaceChildren(...TOPICS.map(tp=>h('button',{
        type:'button',role:'tab',className:'mh-mtab'+(curTopic===tp?' is-on':''),
        'aria-selected':String(curTopic===tp),
        onclick:()=>{curTopic=tp;limitN=8;drawTopics();drawFeed()}
      },tp)));
    };
    if(qIn)qIn.oninput=()=>{curQ=qIn.value;limitN=8;drawFeed()};
    if(moreBtn)moreBtn.onclick=()=>{limitN+=8;drawFeed()};
    if(openWrite&&writeModal)openWrite.onclick=()=>{writeModal.hidden=false};
    if(closeWrite&&writeModal)closeWrite.onclick=()=>{writeModal.hidden=true};
    if(writeModal)writeModal.onclick=e=>{if(e.target===writeModal)writeModal.hidden=true};
    if(detClose&&detModal)detClose.onclick=()=>{detModal.hidden=true};
    if(detModal)detModal.onclick=e=>{if(e.target===detModal)detModal.hidden=true};

    if(writeForm){
      writeForm.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('#st-f-submit'),fd=new FormData(writeForm);
        fd.set('kind',fd.get('topic')==='B1K40'?'b1k40':'story');
        if(btn)btn.disabled=true;
        if(fMsg)fMsg.textContent='Đang gửi bài viết…';
        let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(ex){}
        try{
          const r=await fetch(API+'/api/stories/submit',{method:'POST',credentials:CRED,headers:{'X-Requested-With':'fetch',...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})},body:fd});
          const d=await r.json().catch(()=>({}));
          if(btn)btn.disabled=false;
          if(!r.ok)throw new Error(d.detail||'Không gửi được bài viết.');
          const sentTitle=fd.get('title'),sentTopic=fd.get('topic');
          writeForm.reset();
          if(fMsg)fMsg.textContent='Đã gửi bài viết! Trạng thái: Chờ duyệt — sẽ xuất bản sau khi quản trị viên duyệt.';
          if(mineWrap&&mineList){
            mineWrap.hidden=false;
            mineList.prepend(h('div',{className:'b1k40-pending-note'},
              h('span',{className:'mh-badge'},'CHỜ DUYỆT'),
              h('strong',{},sentTitle||'Bài viết vừa gửi'),
              h('small',{},sentTopic+' · '+fmtDateVN(d.created||Date.now()))
            ));
          }
        }catch(err){if(btn)btn.disabled=false;if(fMsg)fMsg.textContent='Lỗi: '+(err.message||'Thử lại sau.')}
      };
    }

    if(cmtForm){
      cmtForm.onsubmit=async e=>{
        e.preventDefault();
        if(!curStoryId)return;
        const a=$('#st-c-author')?.value.trim()||'',tx=$('#st-c-text')?.value.trim()||'';
        if(!a||!tx)return;
        if(cmtMsg)cmtMsg.textContent='Đang gửi bình luận…';
        try{
          const r=await fetch(API+'/api/stories/'+curStoryId+'/comments',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch',...memHdr()},body:JSON.stringify({author:a,text:tx})});
          const d=await r.json().catch(()=>({}));
          if(!r.ok)throw new Error(d.detail||'Không gửi được bình luận.');
          cmtForm.reset();
          if(cmtMsg)cmtMsg.textContent='Đã gửi bình luận — sẽ hiển thị sau khi quản trị viên duyệt.';
        }catch(err){if(cmtMsg)cmtMsg.textContent='Lỗi: '+(err.message||'Thử lại sau.')}
      };
    }

    // Tải bài chờ duyệt của người dùng nếu đã đăng nhập Google
    let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(e){}
    if(gTok&&mineWrap&&mineList){
      try{
        const r=await fetch(API+'/api/stories?mine=1',{credentials:CRED,headers:{'X-Google-Token':gTok}});
        if(r.ok){
          const mine=await r.json();
          if(mine.length){
            mineWrap.hidden=false;
            mineList.replaceChildren(...mine.map(s=>h('div',{className:'b1k40-pending-note'},
              h('span',{className:'mh-badge'},s.status==='approved'?'ĐÃ XUẤT BẢN':(s.status==='rejected'?'BỊ TỪ CHỐI':'CHỜ DUYỆT')),
              h('strong',{},s.title||'Bài viết'),
              h('small',{},(s.topic||'Chuyện lớp')+(s.created?' · '+fmtDateVN(s.created):'')+(s.reject_reason?' · Lý do: '+s.reject_reason:''))
            )));
          }
        }
      }catch(e){}
    }

    drawTopics();
    drawFeed();
  },
  async guestbook(){
    const [items,apiMem]=await Promise.all([safe('/guestbook',[]),getData('memories')]);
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
        list.replaceChildren(...arr.map(g=>{
          const who=g.is_anonymous?'Ẩn danh':(g.name||'Ẩn danh');
          const dt=g.created?(' · '+fmtDateVN(g.created)):'';
          const card=h('article',{className:'gb-note m-rise'},
            h('p',{},g.text),
            h('footer',{},'— '+who+dt)
          );
          const dl=renderDriveLinksEl(g.drive_links,g.text);
          if(dl)card.append(dl);
          return card;
        }));
        if(window.B1Motion)window.B1Motion.refresh();
      }else if(wall){
        wall.hidden=true;
      }
    };
    render(items);
    const fm=$('#gform');
    if(fm){
      const nameWrap=$('#gb-name-wrap'),nameIn=$('#gb-name'),anonHint=$('#gb-anon-hint');
      const syncAnon=()=>{
        const isAnon=($('input[name="anon_mode"]:checked',fm)?.value==='anon');
        if(nameWrap)nameWrap.hidden=isAnon;
        if(anonHint)anonHint.hidden=!isAnon;
        if(nameIn)nameIn.required=!isAnon;
      };
      $$('input[name="anon_mode"]',fm).forEach(r=>{r.onchange=syncAnon});
      syncAnon();
      fm.onsubmit=async e=>{
        e.preventDefault();
        const btn=$('button[type=submit]',fm),msg=$('.msg',fm);
        const isAnon=($('input[name="anon_mode"]:checked',fm)?.value==='anon');
        const fd=new FormData(fm);
        const body={
          name:isAnon?'Ẩn danh':String(fd.get('name')||'').trim(),
          text:String(fd.get('text')||'').trim(),
          is_anonymous:isAnon,
          drive_links:String(fd.get('drive_links')||'').trim()
        };
        if((!isAnon&&!body.name)||!body.text)return;
        btn.classList.remove('is-success','is-error');btn.classList.add('is-loading');btn.disabled=true;
        try{
          const r=await fetch(API+'/api/guestbook',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch',...memHdr()},body:JSON.stringify(body)});
          btn.classList.remove('is-loading');btn.disabled=false;
          if(r.ok){btn.classList.add('is-success');fm.reset();syncAnon();if(msg)msg.textContent='Đã gửi lưu bút'+(isAnon?' (Ẩn danh)':'')+', chờ duyệt hiển thị.'}
          else{const d=await r.json().catch(()=>({}));btn.classList.add('is-error');if(msg)msg.textContent=d.detail||'Không gửi được, thử lại sau.'}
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
        const mkEnvSvg=(s)=>{const d=document.createElement('div');d.innerHTML=s.trim();return d.firstElementChild};
        const mkWaxSvg=(isOpen)=>mkEnvSvg(`<svg class="lt-wax-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <path d="M24 3 C30 2 37 5 41 11 C45 16 46 24 43 31 C41 37 35 44 27 45 C19 46 11 43 7 37 C2 31 2 22 5 15 C8 8 16 4 24 3 Z" fill="${isOpen?'#7a3b2e':'#9e1b1e'}" stroke="${isOpen?'#52231a':'#6b0612'}" stroke-width="1.4"/>
          <circle cx="24" cy="24" r="14.5" stroke="#f8f2e7" stroke-opacity=".35" stroke-width="1.2" stroke-dasharray="6 2"/>
          <text x="24" y="29" text-anchor="middle" fill="#f8f2e7" font-family="Oswald, sans-serif" font-size="14" font-weight="700" letter-spacing=".8">B1</text>
        </svg>`);
        const mkStampPostal=()=>mkEnvSvg(`<div class="lt-postal" aria-hidden="true">
          <svg class="lt-postmark-svg" viewBox="0 0 86 70" fill="none">
            <path d="M3 20 Q16 15 28 20 T54 20 M3 29 Q16 24 28 29 T54 29 M3 38 Q16 33 28 38 T54 38" stroke="#9e1b1e" stroke-opacity=".38" stroke-width="1.1" stroke-linecap="round"/>
            <g transform="translate(52 35) rotate(-12)">
              <circle cx="0" cy="0" r="27" stroke="#9e1b1e" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="26 2 44 2"/>
              <circle cx="0" cy="0" r="21" stroke="#9e1b1e" stroke-opacity=".42" stroke-width=".9"/>
              <text x="0" y="-6" text-anchor="middle" fill="#9e1b1e" fill-opacity=".72" font-family="IBM Plex Mono, monospace" font-size="5.6" font-weight="700">THPT CHUYÊN</text>
              <text x="0" y="2" text-anchor="middle" fill="#9e1b1e" fill-opacity=".8" font-family="Oswald, sans-serif" font-size="7.5" font-weight="700">LÊ QUÝ ĐÔN</text>
              <text x="0" y="10" text-anchor="middle" fill="#5b8fa8" fill-opacity=".85" font-family="IBM Plex Mono, monospace" font-size="5.8" font-weight="700">• B1K40 •</text>
            </g>
          </svg>
          <svg class="lt-stamp-svg" viewBox="0 0 66 76" fill="none">
            <path d="M4 2 H62 V74 H4 Z" fill="#fbf7f0" stroke="#9e1b1e" stroke-width="1.5" stroke-dasharray="3.2 2.4"/>
            <rect x="8" y="6" width="50" height="64" stroke="#5b8fa8" stroke-width="1"/>
            <path d="M29 14 H37 M31 14 V23 L22 39 A3 3 0 0 0 24.6 43.5 H41.4 A3 3 0 0 0 44 39 L35 23 V14" stroke="#1f1715" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M24.5 36.5 C29 34 33 38.5 38 35.8 L41.5 41.5 H24.5 Z" fill="#9e1b1e" fill-opacity=".85"/>
            <path d="M33 9 V12 M27 11 L29 13 M39 11 L37 13" stroke="#c96a4b" stroke-width="1.3" stroke-linecap="round"/>
            <text x="33" y="56" text-anchor="middle" fill="#9e1b1e" font-family="Oswald, sans-serif" font-size="11.5" font-weight="700">B1K40</text>
            <text x="33" y="65" text-anchor="middle" fill="#5b8fa8" font-family="IBM Plex Mono, monospace" font-size="6.2" font-weight="700">CHUYÊN HÓA</text>
          </svg>
        </div>`);
        const mkPlaneDeco=()=>mkEnvSvg(`<svg class="lt-plane-svg" viewBox="0 0 74 44" fill="none" aria-hidden="true">
          <path d="M4 34 Q18 32 30 22" stroke="#5b8fa8" stroke-width="1.2" stroke-dasharray="3 3" stroke-linecap="round"/>
          <path d="M34 19 L68 6 L54 34 L45 24 L34 19 Z M68 6 L45 24 L46 35 L51 29" stroke="#1f1715" stroke-opacity=".55" stroke-width="1.3" stroke-linejoin="round" fill="#fbf7f0" fill-opacity=".75"/>
          <path d="M18 14 C14 9 19 3 25 6 C29 8 26 14 20 16 Z" fill="#D62828" fill-opacity=".55"/>
        </svg>`);

        box.replaceChildren(...arr.map(c=>{
          const openFmt=fmtDateVN(c.open_at);
          const sentFmt=c.created?fmtDateVN(c.created):'';
          const sealTxt=c.locked?('NIÊM PHONG · MỞ SAU '+leftTxt(c.open_at).toUpperCase()):'ĐÃ MỞ NIÊM PHONG';
          const footTxt=(sentFmt?('GỬI NGÀY '+sentFmt+' — '):'')+'MỞ NIÊM PHONG '+openFmt;
          const fullText=String(c.text||'');
          const isLong=!c.locked&&fullText.length>220;
          const bodyEl=c.locked?null:h('p',{className:'lt-body'},isLong?(fullText.slice(0,220)+'…'):fullText);
          let expanded=false;
          const toggleBtn=isLong?h('button',{type:'button',className:'link-pen lt-read-btn',onclick:()=>{
            expanded=!expanded;
            if(bodyEl)bodyEl.textContent=expanded?fullText:(fullText.slice(0,220)+'…');
            toggleBtn.childNodes[0].nodeValue=expanded?'Thu gọn thư':'Đọc toàn văn thư →';
          }},'Đọc toàn văn thư →'):null;
          const card=h('article',{className:'lt-card m-rise'+(c.locked?' is-locked':' is-open')},
            h('div',{className:'lt-airmail lt-air-top','aria-hidden':'true'}),
            h('div',{className:'lt-env-top'},
              h('div',{className:'lt-seal-bar'},
                mkWaxSvg(!c.locked),
                h('span',{className:'lt-seal-strip'},sealTxt)
              ),
              mkStampPostal()
            ),
            h('h3',{className:'lt-name'},c.subject||('Thư của '+c.name)),
            h('p',{className:'lt-people'},'Người gửi: ',h('strong',{},c.name),...(c.recipient?[' · Gửi tới: ',h('strong',{},c.recipient)]:[])),
            ...(bodyEl?[bodyEl]:[]),
            ...(toggleBtn?[h('div',{className:'lt-read-row'},toggleBtn)]:[]),
            h('div',{className:'lt-foot-row'},
              h('p',{className:'lt-date'},footTxt),
              mkPlaneDeco()
            ),
            h('div',{className:'lt-airmail lt-air-bot','aria-hidden':'true'})
          );
          if(!c.locked){
            const dl=renderDriveLinksEl(c.drive_links,c.text);
            if(dl)card.insertBefore(dl,card.lastElementChild);
          }
          return card;
        }));
        enhanceButtons(box);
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
        const fd=new FormData(fm),body={
          name:String(fd.get('name')||'').trim(),
          recipient:String(fd.get('recipient')||'').trim(),
          subject:String(fd.get('subject')||'').trim(),
          text:String(fd.get('text')||'').trim(),
          open_at:String(fd.get('open_at')||''),
          drive_links:String(fd.get('drive_links')||'').trim()
        };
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

    // X. Kỉ yếu cộng đồng kéo thả (hiển thị trang đã duyệt + trình dựng trang kéo thả)
    const commBox=$('#yb-comm-pages'),commEmpty=$('#yb-comm-empty');
    const renderBlockView=bl=>{
      if(bl.type==='quote')return h('blockquote',{className:'yb-blk-quote'},'“'+(bl.text||'')+'”');
      if(bl.type==='photo'){
        const src=bl.src?(/^(https?:|\/)/.test(bl.src)?bl.src:up(bl.src)):'';
        return h('figure',{className:'yb-blk-photo is-align-'+(bl.align||'full')},
          ...(src?[h('img',{src,alt:bl.caption||'',loading:'lazy'})]:[]),
          ...(bl.caption?[h('figcaption',{},bl.caption)]:[])
        );
      }
      return h('p',{className:'yb-blk-text'},bl.text||'');
    };
    const commPages=await safe('/yearbook/pages',[]);
    if(commBox&&commPages.length){
      if(commEmpty)commEmpty.hidden=true;
      commBox.replaceChildren(...commPages.map(pg=>{
        const art=h('article',{className:'yb-comm-card m-rise is-in'},
          h('div',{className:'yb-comm-meta'},h('strong',{},pg.author||'B1K40'),...(pg.created?[h('span',{},' · '+fmtDateVN(pg.created))]:[])),
          h('h3',{className:'yb-comm-h'},pg.title),
          ...(pg.subtitle?[h('p',{className:'ed-inline-meta'},pg.subtitle)]:[]),
          h('div',{className:'yb-comm-body'},...(Array.isArray(pg.layout)?pg.layout:[]).map(renderBlockView))
        );
        const dl=renderDriveLinksEl(pg.drive_links,'');
        if(dl)art.append(dl);
        return art;
      }));
    }

    const bModal=$('#yb-builder-modal'),openBld=$('#yb-open-builder'),closeBld=$('#yb-bld-close');
    const bBlocksEl=$('#yb-bld-blocks'),bPrevEl=$('#yb-bld-preview'),bPrevBtn=$('#yb-toggle-prev'),bMsg=$('#yb-bld-msg');
    let blocks=[
      {id:1,type:'text',text:'Viết lời mở đầu cho trang kỷ yếu của bạn...'},
      {id:2,type:'photo',src:CLASS_PHOTOS[0]?.file||'/assets/photos/b1k40-07-640.webp',caption:'Khoảnh khắc đáng nhớ của B1K40',align:'full'}
    ];
    let bSeq=10,showPrev=false,dragBlockId=null;
    const drawBuilder=()=>{
      if(!bBlocksEl)return;
      if(showPrev&&bPrevEl){
        bPrevEl.hidden=false;bBlocksEl.hidden=true;
        bPrevEl.replaceChildren(
          h('h3',{className:'yb-comm-h'},$('#yb-b-title')?.value.trim()||'Xem trước trang kỷ yếu'),
          h('p',{className:'ed-inline-meta'},$('#yb-b-sub')?.value.trim()||''),
          h('div',{className:'yb-comm-body'},...blocks.map(renderBlockView))
        );
        return;
      }
      if(bPrevEl)bPrevEl.hidden=true;
      bBlocksEl.hidden=false;
      bBlocksEl.replaceChildren(...blocks.map((bl,i)=>{
        const row=h('div',{className:'yb-bld-row',draggable:true,'data-bid':String(bl.id)});
        const head=h('div',{className:'yb-bld-rhead'},
          h('span',{className:'yb-drag-hdl'},'⋮⋮ '+(bl.type==='photo'?'Khối ảnh':bl.type==='quote'?'Trích dẫn':'Đoạn văn')),
          h('div',{className:'yb-bld-rctrl'},
            h('button',{type:'button',className:'mh-row-chip',disabled:i===0,onclick:()=>{[blocks[i-1],blocks[i]]=[blocks[i],blocks[i-1]];drawBuilder()}},'↑'),
            h('button',{type:'button',className:'mh-row-chip',disabled:i===blocks.length-1,onclick:()=>{[blocks[i+1],blocks[i]]=[blocks[i],blocks[i+1]];drawBuilder()}},'↓'),
            h('button',{type:'button',className:'mh-row-chip',onclick:()=>{blocks.splice(i,1);drawBuilder()}},'Xóa')
          )
        );
        row.append(head);
        if(bl.type==='photo'){
          const sel=h('select',{onchange:e=>{bl.src=e.target.value}},
            ...all.slice(0,30).map(p=>h('option',{value:up(p.thumb||p.file,p),selected:bl.src===up(p.thumb||p.file,p)},'Ảnh '+(p.no||p.id||'')+(p.title?' — '+p.title:'')))
          );
          const al=h('select',{onchange:e=>{bl.align=e.target.value}},
            h('option',{value:'full',selected:bl.align==='full'},'Toàn chiều rộng'),
            h('option',{value:'left',selected:bl.align==='left'},'Căn trái (1/2)'),
            h('option',{value:'right',selected:bl.align==='right'},'Căn phải (1/2)')
          );
          const cap=h('input',{value:bl.caption||'',placeholder:'Chú thích cho ảnh...',oninput:e=>{bl.caption=e.target.value}});
          row.append(h('div',{className:'mh-sug-grid'},sel,al),cap);
        }else{
          row.append(h('textarea',{rows:3,value:bl.text||'',placeholder:bl.type==='quote'?'Nhập câu trích dẫn...':'Nhập đoạn văn...',oninput:e=>{bl.text=e.target.value}}));
        }
        row.ondragstart=e=>{dragBlockId=bl.id;row.classList.add('is-dragging');if(e.dataTransfer)e.dataTransfer.setData('text/plain',String(bl.id))};
        row.ondragend=()=>{dragBlockId=null;row.classList.remove('is-dragging')};
        row.ondragover=e=>e.preventDefault();
        row.ondrop=e=>{
          e.preventDefault();
          const fid=dragBlockId||Number(e.dataTransfer&&e.dataTransfer.getData('text/plain'));
          if(!fid||fid===bl.id)return;
          const a=blocks.findIndex(x=>x.id===fid),b=blocks.findIndex(x=>x.id===bl.id);
          if(a>=0&&b>=0){const [mv]=blocks.splice(a,1);blocks.splice(b,0,mv);drawBuilder()}
        };
        return row;
      }));
    };
    if(openBld&&bModal){enhanceButtons(bModal);openBld.onclick=()=>{bModal.hidden=false;drawBuilder()}}
    if(closeBld&&bModal)closeBld.onclick=()=>{bModal.hidden=true};
    if(bModal)bModal.onclick=e=>{if(e.target===bModal)bModal.hidden=true};
    $('#yb-add-text')?.addEventListener('click',()=>{blocks.push({id:++bSeq,type:'text',text:''});showPrev=false;drawBuilder()});
    $('#yb-add-quote')?.addEventListener('click',()=>{blocks.push({id:++bSeq,type:'quote',text:''});showPrev=false;drawBuilder()});
    $('#yb-add-photo')?.addEventListener('click',()=>{blocks.push({id:++bSeq,type:'photo',src:CLASS_PHOTOS[0]?.file||'',caption:'',align:'full'});showPrev=false;drawBuilder()});
    if(bPrevBtn)bPrevBtn.onclick=()=>{showPrev=!showPrev;bPrevBtn.textContent=showPrev?'Quay lại chỉnh sửa':'Xem trước trang';drawBuilder()};

    const sendYbPage=async status=>{
      const title=$('#yb-b-title')?.value.trim()||'';
      if(!title){if(bMsg)bMsg.textContent='Vui lòng nhập tiêu đề trang kỷ yếu.';return}
      if(bMsg)bMsg.textContent='Đang lưu trang kỷ yếu…';
      let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(e){}
      try{
        const r=await fetch(API+'/api/yearbook/pages',{
          method:'POST',credentials:CRED,
          headers:{'Content-Type':'application/json','X-Requested-With':'fetch',...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})},
          body:JSON.stringify({
            title,subtitle:$('#yb-b-sub')?.value.trim()||'',
            author:$('#yb-b-author')?.value.trim()||'',
            drive_links:$('#yb-b-drive')?.value.trim()||'',
            layout:blocks,status
          })
        });
        const d=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(d.detail||'Không lưu được trang kỷ yếu.');
        if(bMsg)bMsg.textContent=status==='draft'?'Đã lưu bản nháp!':'Đã gửi duyệt trang kỷ yếu! Sẽ xuất bản sau khi quản trị viên duyệt.';
      }catch(err){if(bMsg)bMsg.textContent='Lỗi: '+(err.message||'Thử lại sau.')}
    };
    $('#yb-bld-submit')?.addEventListener('click',()=>sendYbPage('pending'));
    $('#yb-bld-draft')?.addEventListener('click',()=>sendYbPage('draft'));
  },
  async playlists(){
    const M=window.B1Music;
    const tracks=M?await M.refreshTracks():await getData('tracks');
    const list=$('#pl-list'),meta=$('#pl-meta'),empty=$('#pl-empty'),tabsEl=$('#pl-tabs');
    const nowCov=$('#pl-now-cov'),nowMode=$('#pl-now-mode'),nowTitle=$('#pl-now-title'),nowArtist=$('#pl-now-artist');
    const prevBtn=$('#pl-prev'),nextBtn=$('#pl-next'),togBtn=$('#pl-toggle'),shufBtn=$('#pl-shuf'),repBtn=$('#pl-rep');
    const searchForm=$('#mh-search-form'),searchQ=$('#mh-search-q'),searchRes=$('#mh-search-res'),searchStatus=$('#mh-search-status');
    const modal=$('#mh-add-modal'),openAddBtn=$('#mh-open-add'),emptyAddBtn=$('#mh-empty-add'),closeAddBtn=$('#mh-add-close');
    const authNote=$('#mh-auth-note'),addStatus=$('#mh-add-status');
    if(meta)meta.textContent=tracks.length?('THPT Chuyên Lê Quý Đôn · '+tracks.length+' bài hát'):'THPT Chuyên Lê Quý Đôn';
    if(!list)return;

    const ytIdOf=tr=>{
      if(!tr)return '';
      if(tr.source_type==='youtube'&&tr.external_id)return tr.external_id;
      if(tr.video_id)return tr.video_id;
      const m=String(tr.link||tr.url||'').match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/|music\.youtube\.com\/watch\?.*?v=)([A-Za-z0-9_-]{11})/);
      return m?m[1]:'';
    };
    const thumbOf=tr=>{
      const ytid=ytIdOf(tr);
      return tr.cover?up(tr.cover):(tr.thumb_url||tr.thumbnail||(ytid?'https://i.ytimg.com/vi/'+ytid+'/hqdefault.jpg':''));
    };

    let activePl='__all__';
    const playlists=[...new Set(tracks.map(t=>(t.playlist_name||'').trim()).filter(Boolean))];
    const renderList=()=>{
      const filtered=tracks.map((tr,realIdx)=>({tr,realIdx})).filter(x=>activePl==='__all__'||(x.tr.playlist_name||'').trim()===activePl);
      if(!tracks.length){
        list.hidden=true;
        if(empty)empty.hidden=false;
        return;
      }
      if(empty)empty.hidden=true;
      list.hidden=false;
      const st=M?M.getState():{idx:-1,playing:false,mode:'bg'};
      list.replaceChildren(...filtered.map(({tr,realIdx},visIdx)=>{
        const ytid=ytIdOf(tr);
        const thumb=thumbOf(tr);
        const srcLbl=ytid?'YouTube':(tr.source_type==='drive'?'Drive':(tr.audio?'Audio':'Link'));
        const isCurrent=st.mode==='bg'&&st.idx===realIdx;
        return h('li',{className:'pl-row m-rise'+(isCurrent?' is-playing':''),'data-real-idx':String(realIdx)},
          h('span',{className:'pl-no'},String(visIdx+1).padStart(2,'0')),
          thumb?h('img',{className:'pl-thumb',src:thumb,alt:'',loading:'lazy'}):h('span',{className:'pl-thumb pl-thumb-ph','aria-hidden':'true'},'♪'),
          h('button',{type:'button',className:'pl-play-btn',onclick:()=>{if(M)M.playIndex(realIdx,true)}},
            h('span',{className:'pl-title'},tr.title||('Bài '+(realIdx+1))),
            h('span',{className:'pl-artist'},(tr.artist||'B1K40')+(tr.playlist_name?' · '+tr.playlist_name:''))
          ),
          h('div',{className:'pl-row-acts'},
            h('button',{type:'button',className:'mh-row-chip',title:'Thêm vào hàng chờ',onclick:()=>{if(M)M.addToQueue(tr)}},'+ Hàng chờ'),
            tr.link&&safeUrl(tr.link)?h('a',{className:'link-pen pl-ext',href:safeUrl(tr.link),target:'_blank',rel:'noopener noreferrer'},srcLbl+' ↗'):h('span',{className:'pl-dur'},srcLbl)
          )
        );
      }));
      if(window.B1Motion)window.B1Motion.refresh();
    };

    if(tabsEl&&playlists.length){
      tabsEl.hidden=false;
      const allTabs=[{k:'__all__',label:'Tất cả ('+tracks.length+')'},...playlists.map(p=>({k:p,label:p}))];
      const drawTabs=()=>{
        tabsEl.replaceChildren(...allTabs.map(tb=>h('button',{
          type:'button',role:'tab',className:'mh-tab'+(activePl===tb.k?' is-on':''),
          'aria-selected':activePl===tb.k?'true':'false',
          onclick:()=>{activePl=tb.k;drawTabs();renderList()}
        },tb.label)));
      };
      drawTabs();
    }

    const syncBar=st=>{
      if(!st)return;
      const tr=st.activeTrack;
      if(nowMode)nowMode.hidden=st.mode!=='preview';
      if(nowTitle)nowTitle.textContent=tr?(tr.title||'Đang phát'):(tracks.length?'Sẵn sàng phát ('+tracks.length+' bài)':'Chưa có bài hát');
      if(nowArtist)nowArtist.textContent=tr?((tr.artist||tr.channel||'B1K40')+(tr.playlist_name?' · '+tr.playlist_name:'')):'Bấm Phát nhạc để nghe danh sách của lớp';
      const cov=tr?thumbOf(tr):'';
      if(nowCov){if(cov){nowCov.src=cov;nowCov.hidden=false}else nowCov.hidden=true}
      if(togBtn)togBtn.textContent=st.playing?'Tạm dừng':'Phát nhạc';
      if(shufBtn){shufBtn.classList.toggle('is-on',!!st.shuf);shufBtn.setAttribute('aria-pressed',st.shuf?'true':'false')}
      if(repBtn){
        repBtn.classList.toggle('is-on',st.repeat!=='off');
        repBtn.textContent=st.repeat==='one'?'Lặp: 1 bài':(st.repeat==='all'?'Lặp: Tất cả':'Lặp: Tắt');
      }
      $$('.pl-row',list).forEach(r=>{
        const ri=Number(r.dataset.realIdx);
        r.classList.toggle('is-playing',st.mode==='bg'&&ri===st.idx);
      });
    };

    if(prevBtn)prevBtn.onclick=()=>{if(M)M.prev(true)};
    if(nextBtn)nextBtn.onclick=()=>{if(M)M.next(true)};
    if(togBtn)togBtn.onclick=()=>{if(M)M.togglePlay()};
    if(shufBtn)shufBtn.onclick=()=>{if(M&&M.toggleShuffle)M.toggleShuffle()};
    if(repBtn)repBtn.onclick=()=>{if(M&&M.cycleRepeat)M.cycleRepeat()};

    renderList();
    if(M){
      syncBar(M.getState());
      const unsub=M.subscribe(syncBar);
      window.__b1PageCleanup=()=>{unsub()};
    }

    // ---- Tái sử dụng trực tiếp logic Đề xuất nhạc từ /upload/ (YouTube Search / Link / Audio) ----
    const gToken=()=>{try{return localStorage.getItem('b1-google-token')||''}catch(e){return ''}};
    const upHdr=(extra)=>({'X-Requested-With':'fetch',...(gToken()?{'X-Google-Token':gToken()}:{}),...(extra||{})});
    const upApi=async(path,opts={})=>{
      const r=await fetch(API+'/api'+path,{
        method:opts.method||(opts.json||opts.body?'POST':'GET'),
        credentials:CRED,
        headers:upHdr(opts.json?{'Content-Type':'application/json'}:{}),
        body:opts.json?JSON.stringify(opts.json):opts.body
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(typeof d.detail==='string'?d.detail:('Lỗi '+r.status));
      return d;
    };
    const sugBox=$('#pl-suggest-box');
    const scrollToSug=()=>{if(sugBox)sugBox.scrollIntoView({behavior:'smooth',block:'start'});$('#up-yt-q')?.focus()};
    if(openAddBtn)openAddBtn.onclick=scrollToSug;
    if(emptyAddBtn)emptyAddBtn.onclick=scrollToSug;

    const syncAuth=()=>{
      if(!authNote)return;
      if(gToken()){
        authNote.replaceChildren(document.createTextNode('Đã đăng nhập Google · Đề xuất sẽ gửi vào hàng chờ duyệt để đưa lên Playlist lớp.'));
      }else{
        authNote.replaceChildren(
          document.createTextNode('Để gửi đề xuất bài hát, vui lòng đăng nhập Google trước tại '),
          h('a',{href:'/upload/',className:'link-pen'},'Trang Đóng góp (/upload/) ↗')
        );
      }
    };
    syncAuth();

    const ytQ=$('#up-yt-q'),ytBtn=$('#up-yt-search-btn'),ytRes=$('#up-yt-results'),
          ytUrl=$('#up-yt-url'),ytPrev=$('#up-yt-preview'),ytThumb=$('#up-yt-thumb'),
          ytPTitle=$('#up-yt-ptitle'),ytPChan=$('#up-yt-pchan'),ytPrevPlay=$('#up-yt-prev-play'),
          mForm=$('#up-music-form'),mAudio=$('#up-audio-file'),mTitle=$('#up-m-title'),
          mArtist=$('#up-m-artist'),mCap=$('#up-m-cap'),mRights=$('#up-m-rights'),mMsg=$('#up-music-msg');
    let selectedYt=null;

    const applyYtSelection=it=>{
      selectedYt=it;
      if(ytUrl)ytUrl.value=it.url||'';
      if(mTitle&&!mTitle.value)mTitle.value=it.title||'';
      if(mArtist&&!mArtist.value)mArtist.value=it.channel||'';
      if(ytPrev){
        if(ytThumb)ytThumb.src=it.thumbnail||'';
        if(ytPTitle)ytPTitle.textContent=it.title||it.url;
        if(ytPChan)ytPChan.textContent=it.channel||'YouTube';
        ytPrev.hidden=false;
      }
    };
    if(ytPrevPlay){
      ytPrevPlay.onclick=()=>{
        if(selectedYt&&M)M.startPreview({title:selectedYt.title,artist:selectedYt.channel,source_type:'youtube',external_id:selectedYt.video_id,link:selectedYt.url,thumb_url:selectedYt.thumbnail});
      };
    }

    if(ytBtn&&ytQ){
      const doYtSearch=async()=>{
        const q=ytQ.value.trim();if(!q)return;
        ytBtn.disabled=true;ytRes.hidden=false;
        ytRes.replaceChildren(h('p',{className:'up-note'},'Đang tìm kiếm trên YouTube…'));
        try{
          const r=await upApi('/youtube/search?q='+encodeURIComponent(q));
          ytRes.replaceChildren();
          if(!r.configured){
            ytRes.replaceChildren(h('p',{className:'up-warn'},r.message||'Chưa cấu hình YouTube API Key — hãy dán trực tiếp link YouTube vào ô bên dưới.'));
          }else if(!r.items||!r.items.length){
            ytRes.replaceChildren(h('p',{className:'up-note'},'Không tìm thấy kết quả phù hợp.'));
          }else{
            r.items.forEach(it=>{
              const row=h('div',{className:'up-yt-item mh-yt-res-row'},
                h('img',{src:it.thumbnail,alt:'',loading:'lazy'}),
                h('button',{type:'button',className:'mh-yt-pick',onclick:()=>{
                  if(mTitle)mTitle.value=it.title||'';
                  if(mArtist)mArtist.value=it.channel||'';
                  applyYtSelection(it);
                  ytRes.hidden=true;
                }},h('strong',{},it.title),h('span',{},it.channel||'YouTube')),
                h('button',{type:'button',className:'mh-row-chip',onclick:()=>{
                  if(M)M.startPreview({title:it.title,artist:it.channel,source_type:'youtube',external_id:it.video_id,link:it.url,thumb_url:it.thumbnail});
                }},'▶ Nghe thử')
              );
              ytRes.append(row);
            });
          }
        }catch(err){
          ytRes.replaceChildren(h('p',{className:'up-warn'},err.message||'Lỗi tìm kiếm YouTube.'));
        }
        ytBtn.disabled=false;
      };
      ytBtn.onclick=doYtSearch;
      ytQ.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();doYtSearch()}};
    }

    if(ytUrl){
      ytUrl.onchange=async()=>{
        const u=ytUrl.value.trim();
        if(!u){selectedYt=null;if(ytPrev)ytPrev.hidden=true;return}
        if(/youtu(\.be|be\.com)/i.test(u)){
          try{
            const r=await upApi('/youtube/resolve',{method:'POST',json:{url:u}});
            applyYtSelection(r);
          }catch(e){if(mMsg)mMsg.textContent=e.message}
        }
      };
    }

    if(mAudio){
      mAudio.onchange=()=>{
        const f=mAudio.files&&mAudio.files[0];if(!f)return;
        if(mTitle&&!mTitle.value)mTitle.value=f.name.replace(/\.[^.]+$/,'');
        selectedYt=null;if(ytPrev)ytPrev.hidden=true;if(ytUrl)ytUrl.value='';
      };
    }

    if(mForm){
      mForm.onsubmit=async e=>{
        e.preventDefault();
        if(mRights&&!mRights.checked){if(mMsg)mMsg.textContent='Vui lòng xác nhận quyền chia sẻ nội dung.';return}
        const f=mAudio&&mAudio.files&&mAudio.files[0];
        const u=ytUrl?ytUrl.value.trim():'';
        if(!f&&!u){if(mMsg)mMsg.textContent='Hãy chọn 1 bài YouTube, dán link YouTube/Drive, hoặc chọn file âm thanh.';return}
        if(mMsg)mMsg.textContent='Đang gửi đề xuất nhạc…';
        try{
          if(f){
            const fd=new FormData();
            fd.set('audio',f);
            fd.set('title',mTitle.value.trim());
            fd.set('artist',mArtist.value.trim());
            fd.set('caption',mCap.value.trim());
            await upApi('/open-upload/submit-audio',{method:'POST',body:fd});
          }else{
            const isYt=/youtu(\.be|be\.com)/i.test(u);
            const isDr=/drive\.google\.com/i.test(u);
            await upApi('/open-upload/submit-link',{
              method:'POST',
              json:{
                kind:'music',
                source_type:isYt?'youtube':(isDr?'drive':'external'),
                source_url:u,
                external_id:(selectedYt&&selectedYt.video_id)||'',
                title:mTitle.value.trim(),
                artist:mArtist.value.trim(),
                caption:mCap.value.trim(),
                thumb_url:(selectedYt&&selectedYt.thumbnail)||''
              }
            });
          }
          mForm.reset();selectedYt=null;if(ytPrev)ytPrev.hidden=true;
          if(mMsg)mMsg.textContent='Đã gửi đề xuất nhạc cho quản trị viên duyệt! Cảm ơn bạn.';
        }catch(err){
          if(mMsg)mMsg.textContent=err.message||'Không gửi được đề xuất.';
        }
      };
    }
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
    const me=await safe('/me',{member:false,has_code:false});
    const permNote=$('#sec-perm-note');
    if(me&&me.member&&await loadSecret())return;
    if(permNote){
      permNote.hidden=false;
      permNote.textContent=me&&me.has_code
        ?'Bạn chưa mở khóa Phòng kín. Nhập mã lớp bên dưới để xác nhận quyền thành viên B1K40.'
        :'Quản trị viên chưa thiết lập Mã lớp cho Phòng kín. Vui lòng liên hệ quản trị viên lớp B1K40.';
    }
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
    // XVII. Hệ thống Đóng góp kiểu Wiki (Thành viên / Chương / Chuyện lớp / B1K40 / Mốc thời gian)
    const wkTabs=$$('#wiki-tabs [data-wtype]'),wkForm=$('#wiki-form'),wkExtra=$('#wk-extra-fields'),
          wkTargetWrap=$('#wk-target-wrap'),wkTarget=$('#wk-target'),wkTitle=$('#wk-title'),
          wkAuthor=$('#wk-author'),wkDrive=$('#wk-drive'),wkMsg=$('#wk-msg'),
          wkMine=$('#wiki-mine'),wkMineList=$('#wiki-mine-list'),legacyWrap=$('#ctb-legacy-wrap');
    let wkType='member',editProposalId=null;
    const [allMembers,allChapters]=await Promise.all([getData('members'),getData('chapters')]);

    const renderWikiFields=()=>{
      if(!wkExtra)return;
      if(wkType==='photo_gate'){
        if(wkForm)wkForm.hidden=true;
        if(legacyWrap)legacyWrap.hidden=false;
        return;
      }
      if(wkForm)wkForm.hidden=false;
      if(legacyWrap)legacyWrap.hidden=true;
      if(wkTargetWrap&&wkTarget){
        if(wkType==='member'){
          wkTargetWrap.hidden=false;
          wkTarget.replaceChildren(h('option',{value:''},'+ Thêm thành viên mới'),...allMembers.map(m=>h('option',{value:String(m.id)},'Sửa: '+m.name)));
        }else if(wkType==='chapter'){
          wkTargetWrap.hidden=false;
          wkTarget.replaceChildren(h('option',{value:''},'+ Đề xuất chương mới'),...allChapters.map(c=>h('option',{value:String(c.id)},'Sửa Chương '+c.number+': '+c.title)));
        }else{
          wkTargetWrap.hidden=true;wkTarget.value='';
        }
      }
      if(wkType==='member'){
        wkExtra.replaceChildren(
          h('div',{className:'mh-sug-grid'},
            h('label',{},'Biệt danh',h('input',{id:'wk-nick',maxLength:40,placeholder:'Biệt danh trong lớp'})),
            h('label',{},'Vai trò',h('select',{id:'wk-role'},h('option',{value:'student'},'Học sinh'),h('option',{value:'teacher'},'Thầy / Cô')))
          ),
          h('label',{},'Câu nói đặc trưng (Quote)',h('input',{id:'wk-quote',maxLength:200,placeholder:'Câu nói quen thuộc'})),
          h('label',{},'Giới thiệu / Dấu mốc',h('textarea',{id:'wk-intro',rows:3,maxLength:300,placeholder:'Thông tin giới thiệu ngắn'})),
          h('label',{},'Fun fact',h('input',{id:'wk-fun',maxLength:200,placeholder:'Điều thú vị về thành viên'}))
        );
      }else if(wkType==='chapter'){
        wkExtra.replaceChildren(
          h('div',{className:'mh-sug-grid'},
            h('label',{},'Số chương',h('input',{id:'wk-num',type:'number',min:1,max:99,value:String(allChapters.length+1)})),
            h('label',{},'Thời gian',h('input',{id:'wk-period',maxLength:60,placeholder:'Ví dụ: Năm học 2023 – 2024'}))
          ),
          h('label',{},'Phụ đề ngắn',h('input',{id:'wk-sub',maxLength:120,placeholder:'Phụ đề cho chương'})),
          h('label',{},'Mô tả nội dung chương',h('textarea',{id:'wk-intro',rows:4,maxLength:1200,placeholder:'Các kỷ niệm chính trong chương này...'})),
          h('label',{},'Câu trích dẫn nổi bật',h('input',{id:'wk-quote',maxLength:200,placeholder:'Trích dẫn đại diện'}))
        );
      }else{
        wkExtra.replaceChildren(
          h('label',{},'Chủ đề / Mốc thời gian',h('input',{id:'wk-topic',maxLength:50,value:wkType==='b1k40'?'B1K40':(wkType==='timeline'?'Mốc thời gian':'Chuyện lớp')})),
          h('label',{},'Nội dung chi tiết',h('textarea',{id:'wk-text',rows:5,maxLength:6000,required:true,placeholder:'Viết nội dung đề xuất...'}))
        );
      }
    };
    wkTabs.forEach(tb=>{
      tb.onclick=()=>{
        wkType=tb.dataset.wtype;editProposalId=null;
        wkTabs.forEach(x=>x.classList.toggle('is-on',x===tb));
        renderWikiFields();
      };
    });
    renderWikiFields();

    const collectPayload=()=>{
      if(wkType==='member')return {name:wkTitle.value.trim(),nick:$('#wk-nick')?.value.trim()||'',role:$('#wk-role')?.value||'student',quote:$('#wk-quote')?.value.trim()||'',intro:$('#wk-intro')?.value.trim()||'',fun:$('#wk-fun')?.value.trim()||''};
      if(wkType==='chapter')return {number:Number($('#wk-num')?.value||1),title:wkTitle.value.trim(),subtitle:$('#wk-sub')?.value.trim()||'',period:$('#wk-period')?.value.trim()||'',intro:$('#wk-intro')?.value.trim()||'',quote:$('#wk-quote')?.value.trim()||''};
      return {title:wkTitle.value.trim(),topic:$('#wk-topic')?.value.trim()||wkType,text:$('#wk-text')?.value.trim()||'',author:wkAuthor.value.trim()};
    };
    const loadMyWiki=async()=>{
      let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(e){}
      if(!gTok||!wkMine||!wkMineList)return;
      try{
        const r=await fetch(API+'/api/wiki/proposals/mine',{credentials:CRED,headers:{'X-Google-Token':gTok}});
        if(!r.ok)return;
        const rows=await r.json();
        if(!rows.length){wkMine.hidden=true;return}
        wkMine.hidden=false;
        const stLbl={draft:'Bản nháp',pending:'Chờ duyệt',approved:'Đã duyệt',published:'Đã xuất bản',rejected:'Bị từ chối'};
        wkMineList.replaceChildren(...rows.map(p=>h('div',{className:'b1k40-pending-note'},
          h('span',{className:'mh-badge'},stLbl[p.status]||p.status),
          h('strong',{},'['+p.target_type.toUpperCase()+'] '+p.title),
          h('small',{},'Ngày '+fmtDateVN(p.created)+(p.reject_reason?' · Lý do từ chối: '+p.reject_reason:'')),
          ...((p.status==='draft'||p.status==='rejected')?[h('button',{type:'button',className:'link-pen',onclick:()=>{
            editProposalId=p.id;wkType=p.target_type;
            wkTabs.forEach(x=>x.classList.toggle('is-on',x.dataset.wtype===wkType));
            renderWikiFields();
            if(wkTitle)wkTitle.value=p.title||'';
            if(wkDrive)wkDrive.value=p.drive_links||'';
            if(wkMsg)wkMsg.textContent='Đang chỉnh sửa đề xuất #'+p.id+' — bấm Gửi đề xuất duyệt để gửi lại.';
          }},'Chỉnh sửa & gửi lại')]:[])
        )));
      }catch(e){}
    };
    const sendWiki=async status=>{
      const title=wkTitle?.value.trim()||'',author=wkAuthor?.value.trim()||'';
      if(!title||!author){if(wkMsg)wkMsg.textContent='Vui lòng nhập tên người đề xuất và tiêu đề.';return}
      const payload=collectPayload();
      const targetId=wkTarget&&wkTarget.value?Number(wkTarget.value):null;
      if(wkMsg)wkMsg.textContent='Đang gửi đề xuất…';
      let gTok='';try{gTok=localStorage.getItem('b1-google-token')||''}catch(e){}
      try{
        const url=editProposalId?(API+'/api/wiki/proposals/'+editProposalId):(API+'/api/wiki/proposals');
        const method=editProposalId?'PATCH':'POST';
        const r=await fetch(url,{
          method,credentials:CRED,
          headers:{'Content-Type':'application/json','X-Requested-With':'fetch',...memHdr(),...(gTok?{'X-Google-Token':gTok}:{})},
          body:JSON.stringify({target_type:wkType,target_id:targetId,action:targetId?'edit':'create',title,payload,drive_links:wkDrive?.value.trim()||'',author_name:author,status})
        });
        const d=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(d.detail||'Không gửi được đề xuất.');
        editProposalId=null;
        wkForm.reset();renderWikiFields();
        if(wkMsg)wkMsg.textContent=status==='draft'?'Đã lưu bản nháp!':'Đã gửi đề xuất duyệt! Quản trị viên sẽ xem xét và xuất bản vào đúng chuyên mục.';
        loadMyWiki();
      }catch(err){if(wkMsg)wkMsg.textContent='Lỗi: '+(err.message||'Thử lại sau.')}
    };
    if(wkForm)wkForm.onsubmit=e=>{e.preventDefault();sendWiki('pending')};
    $('#wk-draft')?.addEventListener('click',()=>sendWiki('draft'));
    loadMyWiki();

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
// GLOBAL PERSISTENT MUSIC CONTROLLER (1 Audio + 1 YouTube IFrame + Preview + Queue)
// Tồn tại xuyên suốt ở document.body, KHÔNG BAO GIỜ bị khởi tạo lại khi chuyển trang PJAX
// =========================================================================
const ytIdOf=tr=>{
  if(!tr)return '';
  if(tr.source_type==='youtube'&&tr.external_id)return tr.external_id;
  if(tr.video_id)return tr.video_id;
  const m=String(tr.link||tr.url||tr.source_url||'').match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/|music\.youtube\.com\/watch\?.*?v=)([A-Za-z0-9_-]{11})/);
  return m?m[1]:'';
};

let ytApiPromise=null;
function loadYtApi(){
  if(window.YT&&window.YT.Player)return Promise.resolve(window.YT);
  if(ytApiPromise)return ytApiPromise;
  ytApiPromise=new Promise(resolve=>{
    const prev=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=()=>{if(prev)try{prev()}catch(e){}resolve(window.YT)};
    if(!$('script[src*="youtube.com/iframe_api"]')){
      const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.async=true;
      document.head.append(s);
    }
  });
  return ytApiPromise;
}

async function initGlobalMusic(){
  if(window.B1Music)return window.B1Music;
  const KEY='b1-mp-state-v2';
  const loadSt=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'{}')}catch(e){return {}}};
  const saveSt=st=>{try{sessionStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};

  let tracks=await getData('tracks');
  if(!Array.isArray(tracks))tracks=[];

  const st0=loadSt();
  let idx=tracks.length?Math.max(0,Math.min(tracks.length-1,Number(st0.idx)||0)):0;
  let open=!!st0.open, playing=false, shuf=!!st0.shuf, repeat=st0.repeat||'all'; // 'off'|'all'|'one'
  let listOpen=false, queue=[];
  let mode='bg', previewItem=null, bgWasPlaying=false;
  let failedSet=new Set(), statusNote='';
  const listeners=new Set();

  // DUY NHẤT 1 audio element cho toàn bộ website
  const audio=new Audio();
  audio.preload='metadata';
  audio.volume=typeof st0.vol==='number'?st0.vol:0.75;

  // DUY NHẤT 1 YouTube Player instance (lazy-init khi có bài YouTube)
  let ytPlayer=null, ytReady=false, pendingYt=null;

  // Mini-Player DOM cố định ngoài <main>
  const fab=h('button',{type:'button',className:'b1-mp-fab','aria-label':'Mở trình phát nhạc của lớp'},'♪ Nhạc lớp');
  const modeTag=h('span',{className:'b1-mp-mode',hidden:true},'NGHE THỬ');
  const titleEl=h('strong',{className:'b1-mp-title'},'Chưa chọn bài');
  const artEl=h('span',{className:'b1-mp-art'},'B1K40');
  const coverEl=h('img',{className:'b1-mp-cov',alt:'',hidden:true});
  const noteEl=h('p',{className:'b1-mp-note',hidden:true});
  const ytBox=h('div',{className:'b1-mp-yt',hidden:true},h('div',{id:'b1-yt-slot'}));
  const progBar=h('input',{type:'range',min:'0',max:'100',step:'1',value:'0',className:'b1-mp-prog','aria-label':'Tiến độ bài hát'});
  const timeEl=h('span',{className:'b1-mp-time'},'0:00 / 0:00');
  const playBtn=h('button',{type:'button',className:'b1-mp-btn is-pri','aria-label':'Phát hoặc tạm dừng'},'▶');
  const prevBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Bài trước'},'⏮');
  const nextBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Bài tiếp'},'⏭');
  const shufBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Phát ngẫu nhiên',title:'Ngẫu nhiên'},'⇄');
  const repBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Lặp lại',title:'Lặp lại'},'🔁');
  const listBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Playlist & Hàng chờ',title:'Danh sách phát'},'☰');
  const closePrevBtn=h('button',{type:'button',className:'b1-mp-btn is-warn',hidden:true,title:'Đóng nghe thử'},'Dừng nghe thử');
  const minBtn=h('button',{type:'button',className:'b1-mp-btn','aria-label':'Thu gọn'},'×');
  const volInp=h('input',{type:'range',min:'0',max:'1',step:'0.05',value:String(audio.volume),className:'b1-mp-vol','aria-label':'Âm lượng'});
  const plList=h('ol',{className:'b1-mp-list',hidden:true});
  const toastEl=h('div',{className:'b1-mp-toast',role:'status',hidden:true});

  const panel=h('aside',{className:'b1-mp-panel',hidden:!open,'aria-label':'Trình phát nhạc B1K40'},
    h('div',{className:'b1-mp-head'},coverEl,h('div',{className:'b1-mp-meta'},modeTag,titleEl,artEl),minBtn),
    noteEl,
    ytBox,
    h('div',{className:'b1-mp-prog-row'},progBar,timeEl),
    h('div',{className:'b1-mp-ctrls'},prevBtn,playBtn,nextBtn,shufBtn,repBtn,volInp,listBtn),
    closePrevBtn,
    plList,
    h('div',{className:'b1-mp-foot'},h('a',{href:'/playlists/'},'Nhạc của lớp'),h('a',{href:'/upload/'},'+ Đề xuất nhạc'))
  );
  const root=h('div',{className:'b1-mp'},toastEl,fab,panel);
  document.body.append(root);

  let toastTm=0;
  function showToast(msg,linkHref,linkTxt){
    clearTimeout(toastTm);
    toastEl.replaceChildren(document.createTextNode(msg+' '),...(linkHref?[h('a',{href:linkHref},linkTxt||'Mở')]:[]));
    toastEl.hidden=false;
    toastTm=setTimeout(()=>{toastEl.hidden=true},4200);
  }
  function fmtT(s){const n=Math.max(0,Math.floor(Number(s)||0));return Math.floor(n/60)+':'+(n%60<10?'0':'')+(n%60)}

  function activeTrack(){return mode==='preview'?previewItem:(tracks[idx]||null)}

  function notify(){
    const tr=activeTrack();
    const isPlayingNow=playing;
    if(window.__syncMusicBtns)window.__syncMusicBtns(isPlayingNow);
    modeTag.hidden=mode!=='preview';
    closePrevBtn.hidden=mode!=='preview';
    titleEl.textContent=tr?(tr.title||('Bài '+(idx+1))):'Chưa có bài hát';
    artEl.textContent=tr?(tr.artist||tr.channel||'B1K40'):'Vào Nhạc của lớp để thêm';
    const ytid=ytIdOf(tr);
    const cov=tr?(tr.cover?up(tr.cover):(tr.thumb_url||tr.thumbnail||(ytid?'https://i.ytimg.com/vi/'+ytid+'/hqdefault.jpg':''))):'';
    if(cov){coverEl.src=cov;coverEl.hidden=false}else coverEl.hidden=true;
    playBtn.textContent=isPlayingNow?'⏸':'▶';
    shufBtn.classList.toggle('is-on',shuf);
    repBtn.classList.toggle('is-on',repeat!=='off');
    repBtn.textContent=repeat==='one'?'🔂':'🔁';
    fab.hidden=open;panel.hidden=!open;
    fab.classList.toggle('is-playing',isPlayingNow);
    fab.textContent=isPlayingNow?('♪ '+(tr&&tr.title?tr.title.slice(0,22):'Đang phát')):'♪ Nhạc lớp';
    if(statusNote){noteEl.textContent=statusNote;noteEl.hidden=false}else noteEl.hidden=true;
    plList.hidden=!listOpen;
    if(listOpen){
      const qRows=queue.map((qt,qi)=>h('li',{className:'is-q'},
        h('button',{type:'button',onclick:()=>{queue.splice(qi,1);playTrackObj(qt,true)}},'Tiếp theo: '+(qt.title||'Bài hát'))
      ));
      const tRows=tracks.map((t,i)=>h('li',{className:(mode==='bg'&&i===idx)?'is-on':''},
        h('button',{type:'button',onclick:()=>{mode='bg';previewItem=null;idx=i;playTrackObj(t,true)}},String(i+1).padStart(2,'0')+'. '+(t.title||'Bài '+(i+1)))
      ));
      plList.replaceChildren(...qRows,...tRows);
    }
    saveSt({idx,open,playing:mode==='bg'&&playing,vol:audio.volume,shuf,repeat,time:audio.currentTime||0});
    listeners.forEach(fn=>{try{fn(getState())}catch(e){}});
  }

  function stopYt(){
    if(ytPlayer&&ytReady){try{ytPlayer.pauseVideo()}catch(e){}}
  }
  function stopAudio(){
    audio.pause();
  }

  async function playYouTube(vid,autoplay){
    stopAudio();
    ytBox.hidden=false;
    statusNote='';
    const YT=await loadYtApi();
    if(!ytPlayer){
      pendingYt={vid,autoplay};
      ytPlayer=new YT.Player('b1-yt-slot',{
        height:'160',width:'284',videoId:vid,
        playerVars:{rel:0,modestbranding:1,playsinline:1,autoplay:autoplay?1:0},
        events:{
          onReady:ev=>{
            ytReady=true;
            try{ev.target.setVolume(Math.round(audio.volume*100))}catch(e){}
            if(pendingYt&&pendingYt.autoplay)ev.target.playVideo();
          },
          onStateChange:ev=>{
            if(ev.data===1){playing=true;statusNote='';failedSet.clear();notify()}
            else if(ev.data===2){playing=false;notify()}
            else if(ev.data===0){playing=false;handleEnded()}
          },
          onError:()=>{
            playing=false;
            statusNote='Video YouTube này không hỗ trợ phát nhúng — mở trực tiếp trên YouTube.';
            notify();
            if(mode==='bg')skipIfPossible();
          }
        }
      });
    }else if(ytReady){
      try{
        if(autoplay)ytPlayer.loadVideoById(vid);
        else ytPlayer.cueVideoById(vid);
      }catch(e){}
    }
    notify();
  }

  function playTrackObj(tr,userStart){
    if(!tr)return;
    statusNote='';
    const ytid=ytIdOf(tr);
    if(ytid){
      playYouTube(ytid,userStart);
      return;
    }
    stopYt();
    ytBox.hidden=true;
    const src=tr.audio?up(tr.audio):safeUrl(tr.link||tr.url||'');
    if(!src){
      playing=false;statusNote='Bài hát chưa có nguồn phát hợp lệ.';notify();
      if(mode==='bg')skipIfPossible();
      return;
    }
    const abs=new URL(src,location.href).href;
    if(audio.src!==abs)audio.src=abs;
    if(userStart){
      audio.play().then(()=>{playing=true;failedSet.clear();notify()}).catch(()=>{
        playing=false;statusNote='Bấm ▶ để phát nhạc (trình duyệt yêu cầu tương tác).';notify();
      });
    }else{
      notify();
    }
  }

  function skipIfPossible(){
    if(!tracks.length)return;
    const cur=tracks[idx];
    if(cur)failedSet.add(cur.id||idx);
    if(failedSet.size>=tracks.length){
      playing=false;statusNote='Không thể phát các bài trong playlist hiện tại.';notify();return;
    }
    next(true);
  }

  function handleEnded(){
    if(mode==='preview'){playing=false;notify();return}
    if(repeat==='one'){
      const tr=tracks[idx];
      if(ytIdOf(tr)&&ytPlayer&&ytReady){ytPlayer.seekTo(0);ytPlayer.playVideo()}
      else{audio.currentTime=0;audio.play().catch(()=>{})}
      return;
    }
    if(queue.length){
      const nextQ=queue.shift();
      playTrackObj(nextQ,true);return;
    }
    if(repeat==='off'&&!shuf&&idx>=tracks.length-1){playing=false;notify();return}
    next(true);
  }

  function next(autoPlay=true){
    if(!tracks.length)return;
    mode='bg';previewItem=null;
    if(queue.length){playTrackObj(queue.shift(),autoPlay);return}
    idx=shuf&&tracks.length>1?Math.floor(Math.random()*tracks.length):((idx+1)%tracks.length);
    playTrackObj(tracks[idx],autoPlay);
  }
  function prev(autoPlay=true){
    if(!tracks.length)return;
    mode='bg';previewItem=null;
    idx=(idx-1+tracks.length)%tracks.length;
    playTrackObj(tracks[idx],autoPlay);
  }

  function togglePlay(){
    const tr=activeTrack();
    if(!tr){
      showToast('Chưa có bài hát nào trong playlist.','/playlists/','Vào Nhạc của lớp →');
      return;
    }
    const ytid=ytIdOf(tr);
    if(playing){
      if(ytid&&ytPlayer&&ytReady)ytPlayer.pauseVideo();
      else audio.pause();
      playing=false;notify();
    }else{
      if(ytid){
        if(ytPlayer&&ytReady&&!ytBox.hidden){try{ytPlayer.playVideo();playing=true;notify();return}catch(e){}}
        playYouTube(ytid,true);
      }else{
        if(audio.src&&audio.currentTime>0){
          audio.play().then(()=>{playing=true;notify()}).catch(()=>{playTrackObj(tr,true)});
        }else{
          playTrackObj(tr,true);
        }
      }
    }
  }

  function toggleFromHeader(){
    if(!tracks.length){
      showToast('Chưa có bài hát nào trong playlist mặc định.','/playlists/','Mở Nhạc của lớp →');
      return;
    }
    if(mode==='preview')stopPreview(false);
    open=true;
    togglePlay();
  }

  function playIndex(i){
    if(!tracks.length)return;
    mode='bg';previewItem=null;
    idx=((i%tracks.length)+tracks.length)%tracks.length;
    open=true;
    playTrackObj(tracks[idx],true);
  }

  function startPreview(item){
    if(!item)return;
    if(mode==='bg'){bgWasPlaying=playing}
    stopAudio();stopYt();
    mode='preview';previewItem=item;open=true;
    playTrackObj(item,true);
  }
  function stopPreview(resumeBg=true){
    if(mode!=='preview')return;
    stopAudio();stopYt();
    mode='bg';previewItem=null;playing=false;
    if(resumeBg&&bgWasPlaying&&tracks[idx]){
      bgWasPlaying=false;
      playTrackObj(tracks[idx],true);
    }else{
      bgWasPlaying=false;
      notify();
    }
  }

  function addToQueue(tr){if(tr){queue.push(tr);showToast('Đã thêm vào hàng chờ: '+(tr.title||'Bài hát'));notify()}}

  async function refreshTracks(){
    delete DATA.tracks;
    const fresh=await getData('tracks');
    if(!Array.isArray(fresh))return tracks;
    const curId=tracks[idx]&&tracks[idx].id;
    tracks=fresh;
    if(curId){
      const ni=tracks.findIndex(t=>t.id===curId);
      if(ni>=0)idx=ni;
    }
    if(idx>=tracks.length)idx=0;
    notify();
    return tracks;
  }

  function getState(){
    return {tracks,idx,playing,mode,previewItem,shuf,repeat,queue,activeTrack:activeTrack(),audio};
  }

  audio.addEventListener('ended',handleEnded);
  audio.addEventListener('error',()=>{if(audio.src){playing=false;statusNote='Không phát được tệp nhạc này.';notify();if(mode==='bg')skipIfPossible()}});
  audio.addEventListener('timeupdate',()=>{
    if(audio.duration&&isFinite(audio.duration)){
      progBar.value=String(Math.round((audio.currentTime/audio.duration)*100));
      timeEl.textContent=fmtT(audio.currentTime)+' / '+fmtT(audio.duration);
    }
  });
  progBar.oninput=()=>{
    if(audio.duration&&isFinite(audio.duration))audio.currentTime=(Number(progBar.value)/100)*audio.duration;
  };
  fab.onclick=()=>{open=true;notify()};
  minBtn.onclick=()=>{open=false;notify()};
  playBtn.onclick=togglePlay;
  prevBtn.onclick=()=>prev(true);
  nextBtn.onclick=()=>next(true);
  shufBtn.onclick=()=>{shuf=!shuf;notify()};
  repBtn.onclick=()=>{repeat=repeat==='all'?'one':(repeat==='one'?'off':'all');notify()};
  listBtn.onclick=()=>{listOpen=!listOpen;notify()};
  closePrevBtn.onclick=()=>stopPreview(true);
  volInp.oninput=()=>{
    audio.volume=Number(volInp.value);
    if(ytPlayer&&ytReady){try{ytPlayer.setVolume(Math.round(audio.volume*100))}catch(e){}}
    notify();
  };

  notify();
  window.B1Music={
    toggleFromHeader,togglePlay,playIndex,next,prev,startPreview,stopPreview,addToQueue,refreshTracks,getState,
    toggleShuffle:()=>{shuf=!shuf;notify()},
    cycleRepeat:()=>{repeat=repeat==='all'?'one':(repeat==='one'?'off':'all');notify()},
    subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
    pause:()=>{if(playing)togglePlay()}
  };
  return window.B1Music;
}

// =========================================================================
// CLIENT-SIDE SOFT ROUTER (PJAX) — CHUYỂN TRANG KHÔNG BAO GIỜ NGẮT NHẠC
// =========================================================================
function initSoftRouter(set){
  if(window.__b1SoftRouterBound)return;
  window.__b1SoftRouterBound=true;
  const SKIP_PREFIXES=['/admin','/upload','/classic','/design','/api','/uploads'];
  const canSoftNav=url=>{
    try{
      const u=new URL(url,location.origin);
      if(u.origin!==location.origin)return false;
      if(SKIP_PREFIXES.some(p=>u.pathname.startsWith(p)))return false;
      return true;
    }catch(e){return false}
  };
  async function navigate(url,push=true){
    try{
      const r=await fetch(url,{credentials:'same-origin'});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const html=await r.text();
      const doc=new DOMParser().parseFromString(html,'text/html');
      const newMain=doc.querySelector('main');
      const curMain=document.querySelector('main');
      if(!newMain||!curMain){location.href=url;return}
      if(typeof window.__b1PageCleanup==='function'){try{window.__b1PageCleanup()}catch(e){}window.__b1PageCleanup=null}
      document.title=doc.title||document.title;
      document.body.className=doc.body.className;
      document.body.dataset.page=doc.body.dataset.page||'';
      document.body.dataset.atmos=doc.body.dataset.atmos||'golden';
      if(!newMain.id)newMain.id='main';
      curMain.replaceWith(newMain);
      if(push)history.pushState({pjax:1},'',url);
      // Đóng menu/search nếu đang mở & cập nhật aria-current
      const nav=$('#zine-nav');
      if(nav&&nav.classList.contains('open'))$('.nav-edge-tab')?.click();
      $$('.zn-link, .zn-extra a').forEach(a=>{
        const match=new URL(a.href,location.origin).pathname===location.pathname;
        if(match)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
      });
      window.scrollTo({top:0,behavior:'instant'});
      enhanceButtons();
      if(window.B1Atmos&&window.B1Atmos.syncTone)window.B1Atmos.syncTone(document.body.dataset.atmos);
      const pg=document.body.dataset.page;
      if(pg&&PAGES[pg]){try{await PAGES[pg](set)}catch(err){console.error('Page init error:',pg,err)}}
      try{initMotion();if(window.B1Motion)window.B1Motion.refresh()}catch(err){console.error('Motion init error:',err)}
    }catch(e){
      location.href=url;
    }
  }
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest('a[href]');
    if(!a||a.target||a.hasAttribute('download'))return;
    const href=a.getAttribute('href');
    if(!href||href.startsWith('#')||href.startsWith('mailto:')||href.startsWith('tel:'))return;
    if(!canSoftNav(a.href))return;
    if(new URL(a.href,location.origin).href===location.href)return;
    e.preventDefault();
    navigate(a.href,true);
  });
  window.addEventListener('popstate',()=>{
    if(canSoftNav(location.href))navigate(location.href,false);
  });
}

window.B1={getPhotos:()=>CLASS_PHOTOS,resolveSlot,renderSlot,openLb,projector,enhanceButtons,sfx,safe,getData,up,stampOf,fmtDateVN,extractDriveLinks,renderDriveLinksEl,h,$,$$,openNav:()=>openNavFn&&openNavFn()};

(async()=>{
  await Promise.all([loadPhotos(),loadSlots()]);
  const raw=await safe('/settings',FALLBACK),set=resolveSettings(raw),pg=document.body.dataset.page;
  chrome(set);
  await initGlobalMusic();
  enhanceButtons();
  if(pg&&PAGES[pg])await PAGES[pg](set);
  initMotion();
  if(pg==='components')initComponentsDemo();
  if(pg==='atmosphere')initAtmosphereDemo();
  initSoftRouter(set);
})();
