'use strict';
const API=(window.API_BASE||'').replace(/\/$/,''),UPL=API+'/uploads/',CRED=API?'include':'same-origin';
const memTok=()=>{try{return localStorage.getItem('mem-token')||''}catch(e){return ''}};
const memHdr=()=>memTok()?{'X-Member-Token':memTok()}:{};
const up=(f,p)=>{if(!f)return '';if(String(f).startsWith('/'))return f;return UPL+f+((p&&p.secret&&memTok())?'?t='+encodeURIComponent(memTok()):'')};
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

// 8 ảnh lớp B1K40 thật — KHÔNG tự viết chú thích AI; chỉ hiện số khung & tên file thật
const CLASS_PHOTOS=[
  {local:1,no:'07',origName:'b1k40-07.jpg',file:'/assets/photos/b1k40-07-1024.webp',thumb:'/assets/photos/b1k40-07-640.webp',w:1024,h:931,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 07',picked:1},
  {local:1,no:'01',origName:'b1k40-01.jpg',file:'/assets/photos/b1k40-01-1024.webp',thumb:'/assets/photos/b1k40-01-640.webp',w:1024,h:768,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 01',picked:1},
  {local:1,no:'02',origName:'b1k40-02.jpg',file:'/assets/photos/b1k40-02-1024.webp',thumb:'/assets/photos/b1k40-02-640.webp',w:1024,h:768,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 02'},
  {local:1,no:'06',origName:'b1k40-06.jpg',file:'/assets/photos/b1k40-06-1024.webp',thumb:'/assets/photos/b1k40-06-640.webp',w:1024,h:1024,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 06'},
  {local:1,no:'04',origName:'b1k40-04.jpg',file:'/assets/photos/b1k40-04-1024.webp',thumb:'/assets/photos/b1k40-04-640.webp',w:1024,h:625,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 04'},
  {local:1,no:'05',origName:'b1k40-05.jpg',file:'/assets/photos/b1k40-05-1024.webp',thumb:'/assets/photos/b1k40-05-640.webp',w:1024,h:667,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 05'},
  {local:1,no:'03',origName:'b1k40-03.jpg',file:'/assets/photos/b1k40-03-1024.webp',thumb:'/assets/photos/b1k40-03-640.webp',w:1024,h:768,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 03'},
  {local:1,no:'08',origName:'b1k40-08.jpg',file:'/assets/photos/b1k40-08-1024.webp',thumb:'/assets/photos/b1k40-08-640.webp',w:1024,h:1024,category:'Ảnh lớp',title:'',caption:'',alt:'Ảnh lớp B1K40 — khung 08'}
];

// Theo dõi trạng thái đã xem trong phiên (hiển thị duotone đỏ nhẹ)
const viewedSet=(()=>{try{return new Set(JSON.parse(sessionStorage.getItem('b1k40-viewed')||'[]'))}catch(e){return new Set()}})();
const photoKey=p=>p.origName||p.file||String(p.id||'');
const markViewed=p=>{const k=photoKey(p);if(!k)return;viewedSet.add(k);try{sessionStorage.setItem('b1k40-viewed',JSON.stringify([...viewedSet]))}catch(e){}
  $$('[data-pkey]').forEach(el=>{if(el.dataset.pkey===k)el.classList.add('is-viewed')})};

const FALLBACK={class_name:'B1K40 · B1asting Elements',grad_date:'',tagline:'Khu vườn nhỏ nơi thanh xuân vẫn đang nở hoa.',fb1:'https://www.facebook.com/k40b1astingelements',fb2:''};
const resolveSettings=s=>{
  const out={...FALLBACK,...(s||{})};
  if(!out.class_name||out.class_name==='Lớp của chúng mình')out.class_name=FALLBACK.class_name;
  if(!out.tagline||out.tagline.startsWith('Ảnh, bạn bè, thầy cô'))out.tagline=FALLBACK.tagline;
  if(!out.fb1)out.fb1=FALLBACK.fb1;
  return out;
};

const sfx={on:(()=>{try{return localStorage.getItem('sfx')==='1'}catch(e){return false}})(),ctx:null,
  init(){if(!this.ctx){try{this.ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}return this.ctx},
  burst(dur,f0,f1,gain){const c=this.ctx;if(!c)return;const n=c.createBufferSource(),len=Math.floor(c.sampleRate*dur),b=c.createBuffer(1,len,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);n.buffer=b;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(f0,c.currentTime);bp.frequency.exponentialRampToValueAtTime(f1,c.currentTime+dur);const g=c.createGain();g.gain.value=gain;n.connect(bp);bp.connect(g);g.connect(c.destination);n.start()},
  shutter(){if(!this.on||!this.init())return;this.burst(.05,2400,900,.45);setTimeout(()=>this.burst(.07,1200,500,.35),70)},
  page(){if(!this.on||!this.init())return;this.burst(.28,1800,300,.2)},
  toggle(){this.on=!this.on;try{localStorage.setItem('sfx',this.on?'1':'0')}catch(e){}if(this.on&&this.init()){if(this.ctx.resume)this.ctx.resume();this.shutter()}}};

const skelBox=()=>h('p',{className:'sh'},'Đang tải…');
function emptyNote(title,desc,href,cta){
  const box=h('div',{className:'empty-raw'},h('h2',{},title),...(desc?[h('p',{},desc)]:[]));
  if(href&&cta)box.append(h('p',{},h('a',{href},cta)));
  return box;
}
function ensureSvgDefs(){
  if($('#v5-svg-defs'))return;
  const ns='http://www.w3.org/2000/svg',wrap=document.createElement('div');
  wrap.innerHTML='<svg id="v5-svg-defs" class="defs" width="0" height="0" aria-hidden="true" focusable="false" xmlns="'+ns+'">'
    +'<filter id="toner" color-interpolation-filters="sRGB">'
    +'<feColorMatrix type="matrix" values=".2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  0 0 0 1 0"/>'
    +'<feComponentTransfer><feFuncR type="linear" slope="1.45" intercept="-.16"/><feFuncG type="linear" slope="1.45" intercept="-.16"/><feFuncB type="linear" slope="1.45" intercept="-.16"/></feComponentTransfer>'
    +'<feComponentTransfer><feFuncR type="table" tableValues=".561 .984"/><feFuncG type="table" tableValues=".039 .867"/><feFuncB type="table" tableValues=".106 .878"/></feComponentTransfer>'
    +'</filter>'
    +'<filter id="grease" x="-15%" y="-15%" width="130%" height="130%">'
    +'<feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="7" result="warp"/>'
    +'<feDisplacementMap in="SourceGraphic" in2="warp" scale="8" xChannelSelector="R" yChannelSelector="G" result="moved"/>'
    +'<feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed="3" result="wax"/>'
    +'<feColorMatrix in="wax" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.3" result="waxA"/>'
    +'<feComposite in="moved" in2="waxA" operator="in"/>'
    +'</filter></svg>';
  document.body.prepend(wrap.firstElementChild);
}
function greaseSvg(cls,vb,d){
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');
  s.setAttribute('class',cls);s.setAttribute('viewBox',vb);s.setAttribute('preserveAspectRatio','none');s.setAttribute('aria-hidden','true');
  const p=document.createElementNS(ns,'path');p.setAttribute('filter','url(#grease)');p.setAttribute('d',d);
  s.append(p);return s;
}

function pic(p){
  const w=h('span',{className:'pic'});
  if(p&&(p.file||p.photo||p.thumb)){
    w.append(h('img',{src:up(p.thumb||p.file||p.photo,p),alt:p.alt||p.title||p.name||'',loading:'lazy',decoding:'async',draggable:false}));
  }
  return w;
}
async function shrink(file,max=1600){try{if(!/^image\/(jpeg|png|webp)$/.test(file.type))return file;const bmp=await createImageBitmap(file),k=Math.min(1,max/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));return b&&b.size<file.size?new File([b],'photo.jpg',{type:'image/jpeg'}):file}catch(e){return file}}

// ---- Lightbox ----
let LB,LBl=[],LBi=0;
function mkLb(){
  const st=h('div',{className:'stage'}),m=h('p'),n=h('span',{className:'n'});
  const go=d=>{LBi=(LBi+d+LBl.length)%LBl.length;drawLb()},sx={x:0};
  LB=h('dialog',{className:'lb','aria-label':'Xem ảnh'},st,h('div',{className:'bar'},m,h('div',{className:'ctl'},h('button',{className:'nv',type:'button','aria-label':'Ảnh trước',onclick:()=>go(-1)},'TRƯỚC'),n,h('button',{className:'nv',type:'button','aria-label':'Ảnh sau',onclick:()=>go(1)},'SAU'),h('button',{className:'x',type:'button','aria-label':'Đóng (Esc)',onclick:()=>LB.close()},'ĐÓNG'))));
  LB.go=go;LB.st=st;LB.m=m;LB.n=n;LB.pp=h('div',{className:'lbpp'});LB.append(LB.pp);
  st.onpointerdown=e=>sx.x=e.clientX;st.onpointerup=e=>{const d=e.clientX-sx.x;if(Math.abs(d)>50)go(d<0?1:-1)};
  document.addEventListener('keydown',e=>{if(!LB.open)return;if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1)});
  LB.onclick=e=>{if(e.target===LB)LB.close()};LB.addEventListener('close',()=>{const v=LB.querySelector('video');if(v)v.pause()});document.body.append(LB);
}
function drawLb(){
  const p=LBl[LBi];
  markViewed(p);
  LB.st.replaceChildren(p.video?h('video',{src:up(p.video,p),poster:up(p.file,p),controls:true,playsInline:true,preload:'metadata'}):h('img',{src:up(p.file,p),alt:p.alt||p.title||''}));
  const parts=[p.no?('#'+p.no):'',p.caption||p.title||p.origName||'',stampOf(p),p.place||''].filter(Boolean);
  LB.m.textContent=parts.join(' · ');
  LB.n.textContent=(LBi+1)+' / '+LBl.length;
  const nx=LBl[(LBi+1)%LBl.length];if(nx&&nx.file)new Image().src=up(nx.file,nx);
  LB.pp.replaceChildren();const ids=tagList(p);
  if(ids.length)getData('members').then(ms=>{if(LBl[LBi]!==p)return;LB.pp.replaceChildren(h('span',{className:'sh'},'CÓ MẶT:'),...ids.map(id=>ms.find(x=>x.id===id)).filter(Boolean).map(m=>h('button',{className:'chipb',type:'button',onclick:()=>profile(m)},m.name)))});
}
function openLb(list,i){if(!list||!list.length)return;sfx.shutter();if(!LB)mkLb();LBl=list;LBi=i;drawLb();LB.showModal()}

// ---- Máy chiếu toàn màn hình ----
async function projector(list,set){
  if(!list||!list.length)return;
  const items=[{t:'title'},...list.map(p=>({t:'photo',p})),{t:'end'}],name=(set&&set.class_name)||'B1K40';
  const layers=h('div',{className:'pj-layers'}),sub=h('p',{className:'pj-sub'}),meta=h('p',{className:'pj-meta'}),bar=h('b'),pause=h('button',{className:'pj-b',type:'button'},'TẠM DỪNG'),xb=h('button',{className:'pj-b',type:'button'},'ESC');
  const root=h('div',{className:'proj',role:'dialog'},layers,h('div',{className:'pj-top'},h('span',{className:'pj-meta'},'B1K40 · CHIẾU PHIM'),h('span',{className:'pj-ctl'},pause,xb)),h('div',{className:'pj-cap'},meta,sub),h('div',{className:'pj-bar'},bar));
  root.setAttribute('aria-label','Chiếu phim');document.body.append(root);document.body.classList.add('proj-open');
  try{if(root.requestFullscreen)root.requestFullscreen().catch(()=>{})}catch(e){}
  let i=-1,tm=0,tw=0,paused=false,aud=null,closed=false;
  const dur=it=>it.t==='photo'?6200:it.t==='title'?3000:4000;
  const slideEl=it=>{const s=h('div',{className:'pj-slide'});
    if(it.t==='photo'){const p=it.p,el=h('img',{className:'pj-img',src:up(p.file,p),alt:''});
      el.style.setProperty('--z1',(1.06+Math.random()*.05).toFixed(3));el.style.setProperty('--x',((Math.random()<.5?-1:1)*(1+Math.random()*1.4)).toFixed(1)+'%');el.style.setProperty('--y',((Math.random()<.5?-1:1)*(.5+Math.random())).toFixed(1)+'%');s.append(el)}
    else s.append(h('div',{className:'pj-card'},h('h2',{},it.t==='title'?name:'Hết cuộn.'),h('p',{},it.t==='title'?'THPT Chuyên Lê Quý Đôn':'Khu vườn nhỏ nơi thanh xuân vẫn đang nở hoa.')));
    return s};
  const next=()=>{if(i===items.length-1)close();else show(i+1)};
  const show=n=>{if(closed)return;clearTimeout(tm);clearInterval(tw);i=(n+items.length)%items.length;const it=items[i],el=slideEl(it);layers.append(el);sfx.shutter();requestAnimationFrame(()=>el.classList.add('on'));
    const kids=[...layers.children];kids.slice(0,-2).forEach(x=>x.remove());if(kids.length>1)kids[kids.length-2].classList.remove('on');
    const p=it.p,txt=it.t==='photo'?(p.caption||p.title||''):'';meta.textContent=it.t==='photo'?[p.no||'',p.origName||'',stampOf(p),p.place||''].filter(Boolean).join(' · '):'';sub.textContent='';
    if(txt){let c=0;tw=setInterval(()=>{sub.textContent=txt.slice(0,++c);if(c>=txt.length)clearInterval(tw)},28)}
    bar.style.animation='none';void bar.offsetWidth;bar.style.animation='pjbar '+dur(it)+'ms linear forwards';if(!paused)tm=setTimeout(next,dur(it))};
  const setPause=b=>{paused=b;pause.textContent=b?'TIẾP TỤC':'TẠM DỪNG';root.classList.toggle('paused',b);if(b){clearTimeout(tm);if(aud)aud.pause()}else{tm=setTimeout(next,3000);if(aud)aud.play().catch(()=>{})}};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='ArrowRight'){clearTimeout(tm);show(i+1)}else if(e.key==='ArrowLeft'){clearTimeout(tm);show(i-1)}else if(e.key===' '){e.preventDefault();setPause(!paused)}};
  const fs=()=>{if(!document.fullscreenElement)close()};
  function close(){if(closed)return;closed=true;clearTimeout(tm);clearInterval(tw);removeEventListener('keydown',key);document.removeEventListener('fullscreenchange',fs);document.body.classList.remove('proj-open');
    if(aud){const a=aud;let v=a.volume;const f=setInterval(()=>{v=Math.max(0,v-.08);a.volume=v;if(v<=0){clearInterval(f);a.pause()}},60)}root.classList.add('out');setTimeout(()=>root.remove(),450);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}
  pause.onclick=()=>setPause(!paused);xb.onclick=close;root.addEventListener('click',e=>{if(e.target===root||e.target.closest('.pj-layers'))setPause(!paused)});
  addEventListener('keydown',key);document.addEventListener('fullscreenchange',fs);show(0);
  getData('tracks').then(T=>{const t=T.find(x=>x.audio);if(!t||closed)return;aud=new Audio(UPL+t.audio);aud.loop=true;aud.volume=0;aud.play().then(()=>{let v=0;const f=setInterval(()=>{v=Math.min(.5,v+.04);aud.volume=v;if(v>=.5)clearInterval(f)},120)}).catch(()=>{})});
}

// ---- Mục lục zine V5 (giữ nguyên cấu trúc đã được duyệt) ----
const NAV_ITEMS=[
  {u:'/',t:'Trang chủ',sz:'zn-lg',img:'/assets/photos/b1k40-07-640.webp',cap:'07 · b1k40-07.jpg'},
  {u:'/film-roll/',t:'Cuộn phim',sz:'zn-lg',img:'/assets/photos/b1k40-01-640.webp',cap:'01 · b1k40-01.jpg'},
  {u:'/chapters/',t:'Các chương',sz:'zn-md',img:'/assets/photos/b1k40-05-640.webp',cap:'05 · b1k40-05.jpg'},
  {u:'/the-cast/',t:'Thành viên',sz:'zn-lg',img:'/assets/photos/b1k40-04-640.webp',cap:'04 · b1k40-04.jpg'},
  {u:'/stories/',t:'Chuyện lớp',sz:'zn-md',img:'/assets/photos/b1k40-08-640.webp',cap:'08 · b1k40-08.jpg'},
  {u:'/yearbook/',t:'Kỷ yếu',sz:'zn-lg',img:'/assets/photos/b1k40-03-640.webp',cap:'03 · b1k40-03.jpg'},
  {u:'/letters/',t:'Hộp thư',sz:'zn-md',img:'/assets/photos/b1k40-02-640.webp',cap:'02 · b1k40-02.jpg'},
  {u:'/playlists/',t:'Nhạc của lớp',sz:'zn-sm',img:'',cap:''},
  {u:'/guestbook/',t:'Lưu bút',sz:'zn-lg',img:'/assets/photos/b1k40-06-640.webp',cap:'06 · b1k40-06.jpg'},
  {u:'/about/',t:'Về B1K40',sz:'zn-sm',img:'/assets/b1k40-cover-480.webp',cap:'b1k40-cover.jpg'}
];

let openSearchFn=null,openNavFn=null;

function searchUI(){
  const inp=h('input',{className:'sin',type:'search',placeholder:'Gõ tên mục, bạn bè, tên file ảnh hoặc câu chuyện…',autocomplete:'off'});inp.setAttribute('aria-label','Tìm kiếm');
  const res=h('div',{className:'sres'}),box=h('div',{className:'sbox2',role:'dialog','aria-label':'Tìm kiếm'},h('div',{className:'sin-wrap'},inp,h('button',{className:'sx',type:'button',onclick:()=>close()},'ĐÓNG (ESC)')),res);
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
    if(!s){res.replaceChildren(h('p',{className:'sh'},'Gõ tên mục, tên bạn bè hoặc từ khóa ảnh.'));return}
    const pages=NAV_ITEMS.filter(x=>norm(x.t).includes(s));
    const [mem,mb2,st,ch]=await Promise.all(['memories','members','stories','chapters'].map(getData));
    const allPhotos=[...CLASS_PHOTOS,...mem];
    const people=mb2.filter(x=>norm([x.name,x.nick,x.quote].join(' ')).includes(s)),ids=new Set(people.map(x=>x.id));
    const photos=allPhotos.filter(p=>norm([p.title,p.caption,p.origName,p.place,p.category,p.year,p.taken,p.no].join(' ')).includes(s)||tagList(p).some(id=>ids.has(id)));
    const chs=ch.filter(c=>norm([c.title,c.subtitle,c.period].join(' ')).includes(s));
    const sts=st.filter(x=>norm([x.text,x.author].join(' ')).includes(s));
    const G=[],grp=(tt,...k)=>G.push(h('section',{className:'sg'},h('h4',{},tt),...k));
    if(pages.length)grp('MỤC LỤC', ...pages.map(x=>h('a',{className:'spl',href:x.u,onclick:()=>close()},x.t)));
    if(people.length)grp('THÀNH VIÊN · '+people.length,h('div',{className:'sppl'},...people.slice(0,8).map(m=>h('button',{type:'button',className:'spp',onclick:()=>{close();profile(m)}},h('b',{},m.name),h('i',{},m.nick||'')))));
    if(photos.length)grp('ẢNH · '+photos.length,h('div',{className:'spgrid'},...photos.slice(0,24).map((p,i)=>h('button',{type:'button',className:'spth',onclick:()=>{close();openLb(photos,i)}},pic(p)))));
    if(chs.length)grp('CÁC CHƯƠNG',...chs.slice(0,6).map(c=>h('a',{className:'spl',href:'/chapter/?s='+encodeURIComponent(c.slug)},c.title,h('i',{},c.period?' · '+c.period:''))));
    if(sts.length)grp('CHUYỆN LỚP',...sts.slice(0,6).map(x=>h('a',{className:'spl',href:'/stories/'},x.text.slice(0,90)+(x.text.length>90?'…':''),h('i',{},x.author?' — '+x.author:''))));
    res.replaceChildren(...(G.length?G:[h('p',{className:'sh'},'Không tìm thấy kết quả.')]));
  };
}

function chrome(set){
  ensureSvgDefs();
  const mainEl=$('main');if(mainEl&&!mainEl.id)mainEl.id='main';
  const curPath=location.pathname;
  const sfxLabel=()=>sfx.on?'♪ bật':'♪ tắt';
  const sfxBtns=[];
  const syncSfx=()=>sfxBtns.forEach(b=>{b.textContent=sfxLabel();b.setAttribute('aria-pressed',String(sfx.on))});

  const brand=h('a',{className:'v5-brand',href:'/'},h('img',{src:'/assets/b1k40-logo-128.webp',width:32,height:32,alt:'Logo B1K40'}),h('span',{},'B1K40'));
  const sb1=h('button',{className:'v5-ctl',type:'button','aria-pressed':String(sfx.on),onclick:()=>{sfx.toggle();syncSfx()}},sfxLabel());sfxBtns.push(sb1);
  const srchBtn=h('button',{className:'v5-ctl',type:'button','aria-label':'Tìm kiếm',onclick:()=>{if(openSearchFn)openSearchFn()}},'tìm (/)');
  const menuBtn=h('button',{className:'v5-ctl v5-ctl-menu',type:'button','aria-expanded':'false','aria-controls':'zine-nav'},'Mục lục');
  const bar=h('header',{className:'v5-bar'},brand,h('div',{className:'v5-tools'},srchBtn,sb1,menuBtn));

  const prevImg=h('img',{src:'/assets/photos/b1k40-07-640.webp',alt:''}),prevCap=h('figcaption',{}),prevFig=h('figure',{className:'zn-prev'},prevImg,prevCap);
  const stage=h('aside',{className:'zn-stage','aria-hidden':'true'},prevFig);
  const showPrev=(img,cap)=>{if(!img){prevFig.classList.remove('show');return}prevImg.src=img;prevCap.textContent=cap||'';prevFig.classList.add('show')};
  const hidePrev=()=>prevFig.classList.remove('show');

  const ul=h('ol',{className:'zn-list'},...NAV_ITEMS.map((it,idx)=>{
    const isCur=it.u===curPath||(it.u==='/chapters/'&&curPath==='/chapter/');
    const label=h('span',{className:'zn-label'},it.t,greaseSvg('zn-ul','0 0 220 12','M2 9 C 62 3, 148 11, 218 4'));
    const a=h('a',{className:'zn-link',href:it.u},label,h('span',{className:'zn-num'},String(idx+1).padStart(2,'0')));
    if(isCur)a.setAttribute('aria-current','page');
    a.addEventListener('pointerenter',()=>showPrev(it.img,it.cap));
    a.addEventListener('focus',()=>showPrev(it.img,it.cap));
    a.addEventListener('pointerleave',hidePrev);
    return h('li',{className:'zn-item '+it.sz},a);
  }));

  const extraLinks=[['/secret/','Phòng kín'],['/contribute/','Đóng góp kỷ niệm'],['/admin/','Quản trị']].map(([u,t])=>{
    const a=h('a',{href:u},t);if(u===curPath)a.setAttribute('aria-current','page');
    a.addEventListener('pointerenter',hidePrev);return a;
  });

  const sb2=h('button',{type:'button','aria-pressed':String(sfx.on),onclick:()=>{sfx.toggle();syncSfx()}},sfxLabel());sfxBtns.push(sb2);
  const closeBtn=h('button',{type:'button',onclick:()=>toggleNav(false)},'Đóng (Esc)');
  const zineTop=h('div',{className:'zn-top'},
    h('span',{className:'zn-id'},h('img',{src:'/assets/b1k40-logo-128.webp',width:32,height:32,alt:''}),'B1K40 · B1asting Elements · THPT Chuyên Lê Quý Đôn'),
    h('div',{className:'zn-acts'},h('button',{type:'button',onclick:()=>{toggleNav(false);if(openSearchFn)openSearchFn()}},'Tìm (/)'),sb2,closeBtn)
  );
  const leftCol=h('div',{},ul,h('div',{className:'zn-extra'},...extraLinks));
  const nav=h('nav',{className:'zine-nav',id:'zine-nav','aria-label':'Mục lục B1K40'},zineTop,leftCol,stage);

  const toggleNav=open=>{
    nav.classList.toggle('open',open);
    menuBtn.setAttribute('aria-expanded',String(open));
    menuBtn.textContent=open?'Đóng':'Mục lục';
    document.body.classList.toggle('menu-open',open);
    if(open)closeBtn.focus();else hidePrev();
  };
  openNavFn=()=>toggleNav(true);
  menuBtn.onclick=()=>toggleNav(!nav.classList.contains('open'));
  nav.onclick=e=>{if(e.target.closest('a'))toggleNav(false)};
  addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open'))toggleNav(false)});

  const skip=h('a',{className:'skip',href:'#main'},'Bỏ qua tới nội dung chính');
  document.body.prepend(skip,bar,nav);

  const fb=[[safeUrl(set.fb1),'Facebook B1K40'],[safeUrl(set.fb2),'Facebook 2']].filter(a=>a[0]).map(a=>h('li',{},h('a',{href:a[0],target:'_blank',rel:'noopener noreferrer'},a[1])));
  document.body.append(h('footer',{className:'v5-foot'},
    h('p',{className:'v5-foot-say'},'Khu vườn nhỏ nơi thanh xuân vẫn đang nở hoa.'),
    h('ul',{className:'v5-foot-links'},...NAV_ITEMS.map(x=>h('li',{},h('a',{href:x.u},x.t))),...fb,h('li',{},h('a',{href:'/secret/'},'Phòng kín')),h('li',{},h('a',{href:'/contribute/'},'Đóng góp kỷ niệm')),h('li',{},h('a',{href:'/admin/'},'Quản trị'))),
    h('p',{className:'v5-foot-sign'},'B1K40 · B1asting Elements · THPT Chuyên Lê Quý Đôn')
  ));

  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="/"]');
    if(!a||a.target||e.metaKey||e.ctrlKey||e.shiftKey||RM||(a.pathname===location.pathname&&a.hash))return;
    e.preventDefault();document.body.classList.add('leaving');setTimeout(()=>location.href=a.href,180);
  });
  searchUI();
}

function profile(m){
  let d=$('#prof');if(!d){d=h('dialog',{id:'prof'});document.body.append(d);d.onclick=e=>{if(e.target===d)d.close()}}
  const gal=h('div',{className:'pgal'});
  d.replaceChildren(h('div',{},
    h('p',{className:'sh'},m.role==='teacher'?'THẦY CÔ':'BẠN HỌC'),
    h('h3',{},m.name),
    ...(m.photo?[h('p',{},h('img',{src:up(m.photo,m),alt:m.name,width:240}))]:[]),
    ...(m.nick?[h('p',{className:'cast-nick'},m.nick)]:[]),
    ...(m.intro?[h('p',{},m.intro)]:[]),
    ...(m.fun?[h('p',{},h('strong',{},'Ghi chú: '),m.fun)]:[]),
    ...(m.quote?[h('p',{},'“'+m.quote+'”')]:[]),
    gal,
    h('button',{className:'x',type:'button',onclick:()=>d.close()},'ĐÓNG')
  ));
  d.showModal();
  if(m.id!=null)getData('memories').then(L=>{const mine=L.filter(p=>tagList(p).includes(m.id));if(!mine.length)return;gal.append(h('p',{className:'sh'},'ẢNH CÓ '+m.name.toUpperCase()+' · '+mine.length),h('div',{className:'spgrid'},...mine.map((p,i)=>h('button',{className:'spth',type:'button',onclick:()=>openLb(mine,i)},pic(p)))))});
}

// ---- Các trang ----
const PAGES={
  async home(set){
    const apiMem=await getData('memories');
    const all=[...CLASS_PHOTOS,...apiMem];
    $$('[data-photo-no]').forEach(el=>{
      const idx=all.findIndex(p=>p.no===el.dataset.photoNo);
      if(idx<0)return;
      const key=photoKey(all[idx]);
      el.closest('.photo-box')?.setAttribute('data-pkey',key);
      if(viewedSet.has(key))el.closest('.photo-box')?.classList.add('is-viewed');
      el.addEventListener('click',()=>openLb(all,idx));
    });
    const openToc=$('#open-toc-inline');if(openToc)openToc.onclick=()=>{if(openNavFn)openNavFn()};
    const projBtn=$('#proj');if(projBtn)projBtn.onclick=()=>projector(all,set);
    const extraBox=$('#home-extra'),extraGrid=$('#home-extra-grid');
    if(extraBox&&extraGrid&&apiMem.length){
      extraBox.hidden=false;
      extraGrid.replaceChildren(...apiMem.slice(0,8).map((p,i)=>{
        const k=photoKey(p);
        return h('figure',{className:'photo-box'+(viewedSet.has(k)?' is-viewed':''),'data-pkey':k},
          h('button',{className:'photo-btn',type:'button','aria-label':p.title||p.file||'Xem ảnh',onclick:()=>openLb(all,CLASS_PHOTOS.length+i)},
            h('img',{src:up(p.thumb||p.file,p),loading:'lazy',decoding:'async',alt:p.title||''})
          )
        );
      }));
    }
  },

  async roll(set){
    const apiMem=await getData('memories');
    const ph=[...CLASS_PHOTOS,...apiMem];
    const pj=$('#proj');if(pj){if(ph.length)pj.onclick=()=>projector(ph,set);else pj.disabled=true}

    const cats=['Tất cả',...new Set(ph.map(p=>p.category||'Ảnh lớp'))];
    let cur='Tất cả';
    const SPANS=['pf-span-8','pf-span-4','pf-span-5','pf-span-7','pf-span-4','pf-span-8','pf-span-7','pf-span-5'];

    const draw=()=>{
      const chips=$('#chips');
      if(chips)chips.replaceChildren(...cats.map(c=>h('button',{className:'chip-raw',type:'button','aria-pressed':String(c===cur),onclick:()=>{cur=c;draw()}},c)));
      const list=ph.filter(p=>cur==='Tất cả'||(p.category||'Ảnh lớp')===cur);
      const cnt=$('#count');
      if(cnt){
        if(list.length>0){cnt.hidden=false;cnt.textContent=list.length+' khung · màu gốc'}
        else{cnt.hidden=true;cnt.textContent=''}
      }
      const rolls=$('#rolls');if(!rolls)return;
      if(!list.length){rolls.replaceChildren(emptyNote('Chưa có ảnh ở mục này',''));return}

      const by={};list.forEach(p=>(by[p.category||'Ảnh lớp']??=[]).push(p));
      let ringCount=0;
      rolls.replaceChildren(...Object.entries(by).map(([cat,items],si)=>{
        const ol=h('ol',{className:'proof-flow'},...items.map((p,idx)=>{
          const k=photoKey(p);
          const spanCls=SPANS[idx%SPANS.length];
          const useRing=Boolean(p.picked)&&ringCount<2;
          if(useRing)ringCount++;
          const num=p.no||String(idx+1).padStart(2,'0');
          // Chỉ hiện số khung + tên file / ngày thật (hoặc chú thích thật do admin nhập)
          const sub=p.caption||p.title||stampOf(p)||p.origName||'';
          const li=h('li',{className:'pf-cell '+spanCls+(useRing?' is-picked':'')+(viewedSet.has(k)?' is-viewed':''),'data-pkey':k});
          const btn=h('button',{className:'pf-btn',type:'button','aria-label':'Xem khung '+num+(sub?' · '+sub:''),onclick:()=>openLb(list,list.indexOf(p))},
            h('img',{src:up(idx<2?p.file:(p.thumb||p.file),p),alt:p.alt||('Ảnh lớp B1K40 — khung '+num),loading:idx<2?'eager':'lazy',decoding:'async'}),
            h('span',{className:'pf-meta'},h('span',{},num),...(sub?[h('span',{className:'pf-file'},sub)]:[]))
          );
          li.append(btn);
          if(useRing){
            li.append(greaseSvg('grease grease-ring','0 0 200 160','M26 74 C 18 28, 98 8, 156 22 C 198 34, 196 118, 144 140 C 86 160, 18 138, 14 92 C 12 64, 40 36, 82 30'));
          }
          return li;
        }));
        return h('section',{className:'proof-sheet'},
          ...(Object.keys(by).length>1?[h('p',{className:'proof-group-slug'},cat+' · '+items.length+' khung')]:[]),
          ol
        );
      }));
    };
    draw();
  },

  async cast(){
    const root=$('#pols');if(!root)return;
    root.replaceChildren(skelBox());
    const all=await safe('/members',[]);
    if(!all.length){
      if($('#chips'))$('#chips').replaceChildren();
      root.replaceChildren(emptyNote('Chưa có danh sách thành viên','[cần nội dung thật] — thêm thành viên B1K40 trong trang quản trị.','/admin/','Mở trang quản trị →'));
      return;
    }
    let role='all',q='';
    const draw=()=>{
      if($('#chips'))$('#chips').replaceChildren(...[['all','Tất cả'],['student','Bạn học'],['teacher','Thầy cô']].map(([r,t])=>h('button',{className:'chip-raw',type:'button','aria-pressed':String(r===role),onclick:()=>{role=r;draw()}},t)));
      const f=all.filter(m=>(role==='all'||m.role===role)&&norm((m.name||'')+' '+(m.nick||'')).includes(norm(q)));
      if(!f.length){root.replaceChildren(emptyNote('Không tìm thấy thành viên','Thử gõ tên khác.'));return}
      const ol=h('ol',{className:'cast-rows'},...f.map((m,idx)=>{
        const btn=h('button',{className:'cast-btn',type:'button',onclick:()=>profile(m)},
          h('span',{className:'cast-no'},String(idx+1).padStart(2,'0')),
          h('span',{className:'cast-name'},m.name),
          ...(m.nick?[h('span',{className:'cast-nick'},m.nick)]:[h('span',{})]),
          ...(m.photo?[h('img',{className:'cast-thumb',src:up(m.photo,m),alt:m.name,loading:'lazy'})]:[h('span',{className:'cast-role'},m.role==='teacher'?'Thầy cô':'Thành viên')])
        );
        return h('li',{className:'cast-row'},btn);
      }));
      root.replaceChildren(ol);
    };
    const find=$('#find');if(find)find.oninput=e=>{q=e.target.value.trim();draw()};
    draw();
  },

  async guestbook(){
    const box=$('#gnotes');if(!box)return;
    box.replaceChildren(skelBox());
    const draw=async()=>{
      const g=await safe('/guestbook',[]);
      if(!g.length){
        box.replaceChildren(h('div',{className:'gb-empty'},
          h('h2',{},'Chưa có dòng lưu bút nào'),
          h('p',{},'Viết lời nhắn đầu tiên ở cột bên cạnh. Sau khi duyệt, từng dòng sẽ hiện tại đây.')
        ));
        return;
      }
      box.replaceChildren(...g.map(x=>h('article',{className:'gnote'},h('p',{},x.text),h('b',{},x.name))));
    };
    draw();
    const form=$('#gform');
    if(form)form.onsubmit=async e=>{
      e.preventDefault();const m=$('.msg',e.target);
      try{
        const r=await fetch(API+'/api/guestbook',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
        if(!r.ok)throw new Error((await r.json()).detail||'Chưa gửi được.');
        m.textContent='Đã gửi. Lời nhắn sẽ hiện sau khi được duyệt.';e.target.reset();
      }catch(x){m.textContent=typeof x.message==='string'?x.message:'Kiểm tra lại các ô đã nhập.'}
    };
  },

  async about(set){
    const [mem,mb,ch,cp]=await Promise.all([safe('/memories',[]),safe('/members',[]),safe('/chapters',[]),safe('/capsules',[])]);
    if($('#aname'))$('#aname').textContent=set.class_name;
    if($('#atag'))$('#atag').textContent=set.tagline;
    if($('#atxt'))$('#atxt').textContent=set.about||'[cần nội dung thật] — Phần giới thiệu về B1K40 có thể cập nhật trong trang Quản trị.';
    const parts=[];
    const nPh=CLASS_PHOTOS.length+mem.length;if(nPh>0)parts.push(nPh+' ảnh');
    if(mb.length>0)parts.push(mb.length+' thành viên');
    if(ch.length>0)parts.push(ch.length+' chương');
    if(cp.length>0)parts.push(cp.length+' lá thư');
    const st=$('#stats');
    if(st){
      if(parts.length){st.hidden=false;st.textContent=parts.join(' · ')}
      else{st.hidden=true;st.textContent=''}
    }
  },

  async stories(){
    $('#clips').replaceChildren(skelBox());
    const L=await safe('/stories',[]);
    if(!L.length){$('#clips').replaceChildren(emptyNote('Chưa có chuyện lớp','[cần nội dung thật]','/contribute/','Gửi câu chuyện'));return}
    $('#clips').replaceChildren(...L.map(x=>h('figure',{className:'clip '+x.kind},h('blockquote',{},x.text),...(x.author?[h('figcaption',{},'— '+x.author)]:[]))));
  },
  async chapters(){
    $('#chs').replaceChildren(skelBox());
    const L=await safe('/chapters',[]);
    if(!L.length){$('#chs').replaceChildren(emptyNote('Chưa có chương nào','[cần nội dung thật]','/admin/','Tạo chương'));return}
    $('#chs').replaceChildren(...L.map(c=>h('a',{className:'chrow',href:'/chapter/?s='+encodeURIComponent(c.slug)},h('span',{className:'mono'},'CHƯƠNG '+String(c.number).padStart(2,'0')),h('span',{className:'cht'},h('b',{},c.title),...(c.subtitle?[h('i',{},c.subtitle)]:[])),h('span',{className:'mono chm'},(c.period||'')+(c.count?'\n'+c.count+' KHUNG':'')),h('span',{className:'chcover'},pic(c.cover?{file:c.cover,title:c.title}:{title:c.title})))));
  },
  async chapter(){
    const slug=new URLSearchParams(location.search).get('s')||'',L=await safe('/chapters',[]),i=L.findIndex(c=>c.slug===slug),root=$('#chv');
    if(i<0){root.append(emptyNote('Chưa tìm thấy chương này','','/chapters/','Quay lại danh sách chương'));return}
    const c=L[i],ph=((await safe('/chapters/'+encodeURIComponent(c.slug),{photos:[]})).photos||[]);document.title=c.title+' · B1K40';
    const shot=(p,big)=>h('button',{className:'cph',type:'button',onclick:()=>openLb(ph,ph.indexOf(p))},pic(big?{...p,thumb:null}:p),h('span',{className:'hand'},p.caption||p.title||''),h('span',{className:'mono'},[p.category,stampOf(p)].filter(Boolean).join(' · ')));
    const PAT=[['full',1],['pair',2],['tall',1],['trio',3],['wide',1]],blocks=[];for(let k=0,j=0;k<ph.length;j++){const [t,n]=PAT[j%5];blocks.push([t,ph.slice(k,k+n)]);k+=n}
    const pad=n=>String(n).padStart(2,'0'),nav=(x,lab)=>x?h('a',{href:'/chapter/?s='+encodeURIComponent(x.slug)},h('span',{className:'mono'},lab+' · CHƯƠNG '+pad(x.number)),h('b',{},x.title)):h('span');
    root.append(
      h('section',{className:'chero'},h('div',{className:'bg'},ph[0]?pic({...ph[0],thumb:null}):h('span',{className:'pic'})),h('p',{className:'mono crumbs'},h('button',{type:'button',onclick:()=>history.back()},'QUAY LẠI'),' / ',h('a',{href:'/chapters/'},'Các chương'),' / Chương '+pad(c.number)),
        h('div',{className:'hi'},h('p',{className:'mono'},'CHƯƠNG '+pad(c.number)+(c.period?' · '+c.period:'')),h('h1',{},c.title),...(c.subtitle?[h('p',{className:'sb'},c.subtitle)]:[]))),
      h('article',{className:'cbody'},
        h('div',{className:'cintro'},...((c.intro||'').split('\n').filter(Boolean).map(t=>h('p',{},t)))),
        ...(c.quote?[h('p',{className:'cpull'},'“'+c.quote+'”')]:[]),
        h('div',{className:'cblocks'},...(blocks.length?blocks.map(([t,p])=>h('div',{className:'cb cb-'+t},...(t==='tall'?[shot(p[0]),h('p',{},p[0].caption||p[0].title||'')]:p.map(x=>shot(x,t==='full'||t==='wide'))))):[emptyNote('Chưa có ảnh trong chương này','')])),
        h('nav',{className:'cnav','aria-label':'Chuyển chương'},nav(L[i-1],'TRƯỚC'),nav(L[i+1],'TIẾP'))));
  },
  async yearbook(){
    const [mem,st,mb]=await Promise.all([safe('/memories',[]),safe('/stories',[]),safe('/members',[])]);
    const all=[...CLASS_PHOTOS,...mem],root=$('#yb');
    if(!all.length){root.replaceWith(emptyNote('Chưa có ảnh kỷ yếu','','/contribute/','Đóng góp ảnh'));$('.deck').hidden=true;return}
    const P=all,notes=[...st.map(x=>x.text),...mb.map(m=>m.quote||'').filter(Boolean)],N=notes.length?notes:['B1K40 — B1asting Elements · THPT Chuyên Lê Quý Đôn.'];
    const posGet=()=>{try{return JSON.parse(localStorage.getItem('yb-pos')||'{}')}catch(e){return {}}},posSet=(k,v)=>{try{const o=posGet();o[k]=v;localStorage.setItem('yb-pos',JSON.stringify(o))}catch(e){}};
    const total=Math.max(4,2*Math.ceil(P.length*.7)),pad=n=>String(n).padStart(2,'0');let wide=false,p=0,busy=false;
    const page=j=>{const a=(j*2)%P.length,b=(j*2+1)%P.length,c=(j*2+2)%P.length,n=N[j%N.length],v=j%4,el=h('div',{className:'pg pg'+v});
      const ph=(x,cls)=>{const b=h('button',{className:'snapc '+cls,type:'button',onclick:()=>openLb(P,P.indexOf(x))},pic(x),h('span',{className:'hand'},x.caption||x.title||'')),k=String(x.id??x.no??x.title),sp=posGet()[k];b.dataset.k=k;if(sp){b.dataset.dx=sp[0];b.dataset.dy=sp[1];b.style.translate=sp[0]+'px '+sp[1]+'px'}return b};
      if(v===0)el.append(ph(P[a],'s1'));if(v===1)el.append(h('p',{className:'pnote s1'},n),ph(P[a],'s2'));if(v===2)el.append(ph(P[a],'s1'),ph(P[b],'s2'));
      if(v===3)el.append(h('div',{className:'pmini'},...[a,b,c].map(k=>h('button',{type:'button',onclick:()=>openLb(P,k)},pic(P[k])))),h('p',{className:'pnote s2'},n));
      el.append(h('span',{className:'pn'},pad(j+1)));return el};
    const label=()=>{const L=wide?total/2:total;$('#ylab').textContent='TRANG '+(p>=L?'CUỐI':wide?(p===0?pad(1):pad(2*p)+'–'+pad(2*p+1)):pad(p+1))+' / '+pad(total);$('#yprev').disabled=p===0;$('#ynext').disabled=p>=L};
    const build=()=>{const L=wide?total/2:total;root.className='yb'+(wide?' wide':'');root.replaceChildren();p=0;for(let k=0;k<L;k++){const lf=h('div',{className:'leaf'},h('div',{className:'face front'},page(wide?2*k:k)),h('div',{className:'face back'},...(wide?[page(2*k+1)]:[])));lf.style.zIndex=L-k;root.append(lf)}label()};
    const turn=dir=>{const lv=$$('.leaf',root),k=dir>0?p:p-1;if(busy||k<0||k>=lv.length)return;busy=true;sfx.page();const lf=lv[k];lf.style.zIndex=200;
      const fin=()=>{lf.style.zIndex=dir>0?100+k:lv.length-k;busy=false;p+=dir;label()};
      if(RM){lf.classList.toggle('flipped',dir>0);return fin()}
      const on=e=>{if(e.target!==lf)return;lf.removeEventListener('transitionend',on);fin()};lf.addEventListener('transitionend',on);lf.classList.toggle('flipped',dir>0)};
    const mq=matchMedia('(min-width:900px)');const setW=()=>{wide=mq.matches;build()};mq.addEventListener('change',setW);setW();
    $('#yreset').onclick=()=>{try{localStorage.removeItem('yb-pos')}catch(e){}$$('.snapc',root).forEach(el=>{el.style.translate='';delete el.dataset.dx;delete el.dataset.dy})};$('#yprev').onclick=()=>turn(-1);$('#ynext').onclick=()=>turn(1);
    addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='ArrowRight')turn(1);if(e.key==='ArrowLeft')turn(-1)});
  },
  async playlists(){
    const [tr,ch]=await Promise.all([safe('/tracks',[]),safe('/chapters',[])]);
    if(!tr.length){$('#ctitle').textContent='B1K40';$('#cart').textContent='Chưa có bài hát';$('#tnote').textContent='[cần nội dung thật]';$('#tg').replaceChildren(emptyNote('Chưa có bài hát nào','','/admin/','Thêm bài hát'));$('#tprev').disabled=true;$('#tplay').disabled=true;$('#tnext').disabled=true;return}
    const T=tr;let i=0,an=null,raf=0;const au=$('#au'),cvs=$('#viz'),mm=x=>isFinite(x)?Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0'):'0:00',groups=[];
    T.forEach((x,k)=>{const nm=(ch.find(c=>c.id===x.chapter_id)||{}).title||'Danh sách';let g=groups.find(y=>y.nm===nm);if(!g)groups.push(g={nm,it:[]});g.it.push(k)});
    $('#tg').replaceChildren(...groups.flatMap(g=>[h('h3',{},g.nm.toUpperCase()),...g.it.map(k=>{const x=T[k];return h('button',{className:'trow',type:'button',onclick:()=>load(k,true)},h('span',{className:'tc'},pic(x.cover?{file:x.cover,title:x.title}:{title:x.title})),h('span',{className:'tt'},h('b',{},x.title),h('span',{className:'mono'},x.artist||'')),h('span',{className:'mono'},x.audio?'AUDIO':x.link?'LINK':'—'))})]));
    const rows=$$('.trow'),setPlay=b=>{$('#tplay').textContent=b?'PAUSE':'PLAY';cancelAnimationFrame(raf);if(cvs){const c=cvs.getContext('2d');c.clearRect(0,0,cvs.width,cvs.height);if(b&&an&&!RM){const d=new Uint8Array(an.frequencyBinCount),loop=()=>{an.getByteFrequencyData(d);c.clearRect(0,0,cvs.width,cvs.height);const w=cvs.width/d.length;d.forEach((v,n)=>{const hh=v/255*cvs.height;c.fillStyle='#8F0A1B';c.fillRect(n*w+1,cvs.height-hh,w-2,hh)});raf=requestAnimationFrame(loop)};loop()}}};
    const setup=()=>{try{const AC=window.AudioContext||window.webkitAudioContext,ctx=new AC(),src=ctx.createMediaElementSource(au),n=ctx.createAnalyser();n.fftSize=64;src.connect(n);n.connect(ctx.destination);an=n}catch(e){}};
    const toggle=async()=>{if(!T[i].audio)return;if(au.paused){try{if(!an)setup();await au.play();setPlay(true)}catch(e){setPlay(false)}}else{au.pause();setPlay(false)}};
    const load=(k,play)=>{i=k;const x=T[k],nt=$('#tnote');$('#ctitle').textContent=x.title;$('#cart').textContent=x.artist||'—';rows.forEach((r,n)=>r.setAttribute('aria-current',n===k));nt.textContent='';
      if(x.audio){au.src=UPL+x.audio;if(play)toggle()}else{au.pause();au.removeAttribute('src');au.load();setPlay(false);nt.textContent='Bài này chưa có file nhạc';const lk=safeUrl(x.link);if(lk)nt.append(' ',h('a',{href:lk,target:'_blank',rel:'noopener noreferrer'},'Nghe ở nguồn gốc'))}};
    const go=d=>load((i+d+T.length)%T.length,!au.paused);
    au.ontimeupdate=()=>{$('#tseek').value=au.currentTime;$('#ttime').textContent=mm(au.currentTime)+' / '+mm(au.duration)};au.onloadedmetadata=()=>{$('#tseek').max=au.duration};au.onended=()=>go(1);
    $('#tseek').oninput=e=>{au.currentTime=+e.target.value};$('#tvol').oninput=e=>{au.volume=+e.target.value};au.volume=.8;
    $('#tplay').onclick=toggle;$('#tprev').onclick=()=>go(-1);$('#tnext').onclick=()=>go(1);load(0,false);
  },
  async secret(){
    const form=$('#sform'),box=$('#sbox'),msg=$('.msg',form),me=await safe('/me',{has_code:false});
    const render=d=>{form.hidden=true;const L=[];
      if(d.memories.length)L.push(h('div',{className:'pols'},...d.memories.map((p,i)=>h('button',{className:'pol',type:'button',onclick:()=>openLb(d.memories,i)},pic(p),h('b',{},p.title||''),h('span',{className:'hand'},p.category||''),h('p',{className:'q'},p.caption||'')))));
      if(d.stories.length)L.push(h('div',{className:'clips'},...d.stories.map(x=>h('figure',{className:'clip '+x.kind},h('blockquote',{},x.text),...(x.author?[h('figcaption',{},'— '+x.author)]:[])))));
      if(!L.length)L.push(emptyNote('Phòng kín chưa có kỷ niệm nào',''));box.replaceChildren(...L)};
    const load=async()=>{try{const r=await fetch(API+'/api/secret',{credentials:CRED,headers:memHdr()});if(!r.ok)return false;render(await r.json());return true}catch(e){return false}};
    if(await load())return;
    if(!me.has_code){msg.textContent='Phòng kín chưa được mở.';$('button',form).disabled=true}
    form.onsubmit=async e=>{e.preventDefault();msg.textContent='';try{const r=await fetch(API+'/api/unlock',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify({code:form.code.value})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.detail||'Mã lớp chưa đúng.');try{localStorage.setItem('mem-token',j.token||'')}catch(x){}await load()}catch(x){msg.textContent=typeof x.message==='string'?x.message:'Mã lớp chưa đúng.'}};
  },
  async contribute(){
    const gate=$('#cgate'),forms=$('#cforms'),gm=$('.msg',gate);
    const open=()=>{gate.hidden=true;forms.hidden=false};
    const send=async(form,build,okMsg)=>{const m=$('.msg',form);m.textContent='Đang gửi…';try{const fd=await build(new FormData(form));const r=await fetch(API+'/api/submit',{method:'POST',credentials:CRED,headers:{'X-Requested-With':'fetch',...memHdr()},body:fd});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(typeof j.detail==='string'?j.detail:'Chưa gửi được.');form.reset();m.textContent=okMsg}catch(x){m.textContent=x.message}};
    $('#cphoto').onsubmit=e=>{e.preventDefault();send(e.target,async fd=>{const f=fd.get('file');if(!f||!f.size)throw new Error('Hãy chọn một ảnh.');fd.set('thumb',await shrink(f,640));fd.set('file',await shrink(f));fd.set('kind','photo');return fd},'Đã gửi! Ban quản trị sẽ xem và đăng ảnh của bạn.')};
    $('#cstory').onsubmit=e=>{e.preventDefault();send(e.target,async fd=>{fd.set('kind','story');return fd},'Đã gửi! Ban quản trị sẽ xem và đăng câu chuyện của bạn.')};
    const me=await safe('/me',{});if(me.member)return open();
    if(!me.has_code){gm.textContent='Trang Đóng góp chưa được mở.';$('button',gate).disabled=true}
    gate.onsubmit=async e=>{e.preventDefault();gm.textContent='';try{const r=await fetch(API+'/api/unlock',{method:'POST',credentials:CRED,headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify({code:gate.code.value})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.detail||'Mã lớp chưa đúng.');try{localStorage.setItem('mem-token',j.token||'')}catch(x){}open()}catch(x){gm.textContent=typeof x.message==='string'?x.message:'Mã lớp chưa đúng.'}};
  },
  async letters(){
    $('#envs').replaceChildren(skelBox());
    const L=await safe('/capsules',[]);
    const dlg=h('dialog');document.body.append(dlg);dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
    if(!L.length){$('#envs').replaceChildren(emptyNote('Chưa có lá thư nào','Viết lá thư đầu tiên ở khung bên cạnh.'))}
    else{$('#envs').replaceChildren(...L.map(l=>{const b=h('button',{className:'env'+(l.locked?' sealed':''),type:'button'},h('span',{},l.name+'\n'+(l.locked?'Mở ngày '+l.open_at.split('-').reverse().join('/')+' · còn '+leftTxt(l.open_at):'Đã mở · '+l.open_at.split('-').reverse().join('/'))));
      b.onclick=()=>{if(l.locked)return;b.classList.add('open');setTimeout(()=>{dlg.replaceChildren(h('div',{className:'sheet'},h('p',{className:'sh'},'HỘP THƯ'),h('h3',{},l.name),h('p',{},l.text),h('button',{className:'x',type:'button',onclick:()=>dlg.close()},'Đóng')));dlg.showModal()},RM?0:240)};
      dlg.addEventListener('close',()=>b.classList.remove('open'));return b}))}
    $('#lform').onsubmit=async e=>{e.preventDefault();const m=$('.msg',e.target);try{const r=await fetch(API+'/api/capsules',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});if(!r.ok)throw new Error((await r.json()).detail||'Chưa gửi được.');m.textContent='Đã niêm phong lá thư.';e.target.reset()}catch(x){m.textContent=typeof x.message==='string'?x.message:'Kiểm tra lại các ô đã nhập.'}};
  }
};

(async()=>{
  const raw=await safe('/settings',FALLBACK),set=resolveSettings(raw),pg=document.body.dataset.page;
  chrome(set);
  if(pg&&PAGES[pg])await PAGES[pg](set);
})();
