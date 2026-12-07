'use strict';
const API=(window.API_BASE||'').replace(/\/$/,''),UPL=API+'/uploads/',CRED=API?'include':'same-origin',memTok=()=>{try{return localStorage.getItem('mem-token')||''}catch(e){return ''}},memHdr=()=>memTok()?{'X-Member-Token':memTok()}:{},up=(f,p)=>UPL+f+((p&&p.secret&&memTok())?'?t='+encodeURIComponent(memTok()):'');
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p)){if(a in e)e[a]=v;else e.setAttribute(a,v)}e.append(...k);return e};
const DATA={},getData=k=>DATA[k]||(DATA[k]=safe('/'+k,[])),tagList=p=>(p.tags||'').split(',').filter(Boolean).map(Number);
const sfx={on:(()=>{try{return localStorage.getItem('sfx')==='1'}catch(e){return false}})(),ctx:null,
  init(){if(!this.ctx){try{this.ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}return this.ctx},
  burst(dur,f0,f1,gain){const c=this.ctx;if(!c)return;const n=c.createBufferSource(),len=Math.floor(c.sampleRate*dur),b=c.createBuffer(1,len,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);n.buffer=b;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(f0,c.currentTime);bp.frequency.exponentialRampToValueAtTime(f1,c.currentTime+dur);const g=c.createGain();g.gain.value=gain;n.connect(bp);bp.connect(g);g.connect(c.destination);n.start()},
  shutter(){if(!this.on||!this.init())return;this.burst(.05,2400,900,.5);setTimeout(()=>this.burst(.07,1200,500,.4),70)},
  page(){if(!this.on||!this.init())return;this.burst(.28,1800,300,.22)},
  toggle(){this.on=!this.on;try{localStorage.setItem('sfx',this.on?'1':'0')}catch(e){}if(this.on&&this.init()){if(this.ctx.resume)this.ctx.resume();this.shutter()}}};
const leftTxt=d=>{const n=Math.max(1,Math.ceil((new Date(d)-Date.now())/864e5));if(n<60)return n+' ngày';if(n<730)return Math.round(n/30)+' tháng';return Math.floor(n/365)+' năm '+Math.round((n%365)/30)+' tháng'};
const norm=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
function ghostNum(){const p=$('.phead>.mono');if(!p)return;const m=p.textContent.match(/^(\d{2})/);if(!m)return;const g=h('span',{className:'ghost'},m[1]);g.setAttribute('aria-hidden','true');p.parentElement.append(g)}
function cursorFx(){ // con trỏ ống ngắm máy ảnh đi theo chuột (chỉ trên máy có chuột)
  if(RM||!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
  const v=h('div',{className:'vf'},h('i'),h('b'));v.setAttribute('aria-hidden','true');document.body.append(v);let x=innerWidth/2,y=innerHeight/2,tx=x,ty=y;
  addEventListener('pointermove',e=>{tx=e.clientX;ty=e.clientY;v.classList.add('on')},{passive:true});document.addEventListener('mouseleave',()=>v.classList.remove('on'));
  document.addEventListener('pointerover',e=>{const t=e.target;v.classList.toggle('hot',!!t.closest('a,button,input,select,textarea,summary,.cell,.pol'));const l=t.closest('.cell,.pol,.snapc,.pth,.cph,.spth')?'VIEW':'';v.classList.toggle('lab',!!l);v.lastChild.textContent=l},{passive:true});
  const tick=()=>{x+=(tx-x)*.2;y+=(ty-y)*.2;v.style.transform='translate3d('+x+'px,'+y+'px,0)';requestAnimationFrame(tick)};tick();
}
(function(){const seq=['arrowup','arrowup','arrowdown','arrowdown','arrowleft','arrowright','arrowleft','arrowright','b','a'];let i=0;addEventListener('keydown',e=>{if(/input|textarea|select/i.test(e.target.tagName))return;const k=e.key.toLowerCase();i=k===seq[i]?i+1:(k==='arrowup'?1:0);if(i===seq.length){i=0;petals();const r=h('div',{className:'rew'});document.body.append(r);setTimeout(()=>r.remove(),5200)}})})();
function searchUI(){ // tìm kiếm toàn trang: bạn bè (kèm kỷ niệm có mặt), ảnh, chương, câu chuyện
  const inp=h('input',{className:'sin',type:'search',placeholder:'Tìm tên bạn bè, địa điểm, chương…',autocomplete:'off'});inp.setAttribute('aria-label','Tìm kiếm');
  const res=h('div',{className:'sres'}),box=h('div',{className:'sbox2',role:'dialog'},h('div',{className:'sin-wrap'},inp,h('button',{className:'sx',type:'button',onclick:()=>close()},'ESC')),res);box.setAttribute('aria-label','Tìm kiếm');document.body.append(box);
  const btn=h('button',{className:'srch',type:'button',onclick:()=>open()},h('i'));btn.setAttribute('aria-label','Tìm kiếm');
  const sb=h('button',{className:'sfxb',type:'button',onclick:()=>{sfx.toggle();sb.setAttribute('aria-pressed',String(sfx.on));sb.textContent=sfx.on?'SOUND ON':'SOUND OFF'}},sfx.on?'SOUND ON':'SOUND OFF');sb.setAttribute('aria-pressed',String(sfx.on));
  const mb=$('.menu'),tools=h('div',{className:'tools'});mb.replaceWith(tools);tools.append(sb,btn,mb);
  const open=()=>{document.body.classList.add('search-open');box.classList.add('on');inp.value='';render('');setTimeout(()=>inp.focus(),50)},close=()=>{document.body.classList.remove('search-open');box.classList.remove('on')};
  let t;inp.oninput=()=>{clearTimeout(t);t=setTimeout(()=>render(inp.value),120)};
  addEventListener('keydown',e=>{if(e.key==='Escape')close();const typing=/input|textarea|select/i.test(e.target.tagName);if((e.key==='/'&&!typing)||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();open()}});
  const render=async q=>{
    const s=norm(q.trim());if(!s){res.replaceChildren(h('p',{className:'mono sh'},'Gõ tên bạn bè, địa điểm, chương hoặc câu chuyện'));return}
    const [mem,mb2,st,ch]=await Promise.all(['memories','members','stories','chapters'].map(getData));
    const people=mb2.filter(x=>norm([x.name,x.nick,x.quote].join(' ')).includes(s)),ids=new Set(people.map(x=>x.id));
    const photos=mem.filter(p=>norm([p.title,p.caption,p.place,p.category,p.year,p.taken].join(' ')).includes(s)||tagList(p).some(id=>ids.has(id)));
    const chs=ch.filter(c=>norm([c.title,c.subtitle,c.period].join(' ')).includes(s)),sts=st.filter(x=>norm([x.text,x.author].join(' ')).includes(s)),G=[];
    const grp=(t,...k)=>G.push(h('section',{className:'sg'},h('h4',{},t),...k));
    if(people.length)grp('PEOPLE · '+people.length,h('div',{className:'sppl'},...people.slice(0,8).map(m=>h('button',{type:'button',className:'spp',onclick:()=>{close();profile(m)}},h('b',{},m.name),h('i',{},m.nick||'')))));
    if(photos.length)grp('PHOTOS · '+photos.length,h('div',{className:'spgrid'},...photos.slice(0,24).map((p,i)=>h('button',{type:'button',className:'spth',onclick:()=>{close();openLb(photos,i)}},pic(p)))));
    if(chs.length)grp('CHAPTERS',...chs.slice(0,6).map(c=>h('a',{className:'spl',href:'/chapter/?s='+encodeURIComponent(c.slug)},c.title,h('i',{},' · '+(c.period||'')))));
    if(sts.length)grp('STORIES',...sts.slice(0,6).map(x=>h('a',{className:'spl',href:'/stories/'},x.text.slice(0,90)+(x.text.length>90?'…':''),h('i',{},x.author?' — '+x.author:''))));
    res.replaceChildren(...(G.length?G:[h('p',{className:'mono sh'},'Không tìm thấy kết quả')]));
  };
}
async function projector(list,set){ // chế độ chiếu phim toàn màn hình: Ken Burns, phụ đề đánh máy, tiếng máy chiếu, nhạc nền nếu có
  if(!list.length)return;
  const items=[{t:'title'},...list.map(p=>({t:'photo',p})),{t:'end'}],name=(set&&set.class_name)||'Lớp mình';
  const layers=h('div',{className:'pj-layers'}),sub=h('p',{className:'pj-sub'}),meta=h('p',{className:'pj-meta mono'}),bar=h('b'),pause=h('button',{className:'pj-b',type:'button'},'PAUSE'),xb=h('button',{className:'pj-b',type:'button'},'ESC');
  const root=h('div',{className:'proj',role:'dialog'},layers,h('div',{className:'pj-flick'}),h('div',{className:'pj-grain'}),h('div',{className:'pj-vig'}),h('div',{className:'pj-top'},h('span',{className:'mono'},'ANALOG 400'),h('span',{className:'pj-ctl'},pause,xb)),h('div',{className:'pj-cap'},meta,sub),h('div',{className:'pj-bar'},bar));
  root.setAttribute('aria-label','Chiếu phim');document.body.append(root);document.body.classList.add('proj-open');
  try{if(root.requestFullscreen)root.requestFullscreen().catch(()=>{})}catch(e){}
  let i=-1,tm=0,tw=0,paused=false,aud=null,closed=false;const dur=it=>it.t==='photo'?6500:it.t==='title'?3800:5200;
  const slideEl=it=>{const s=h('div',{className:'pj-slide'});
    if(it.t==='photo'){const p=it.p;let el;if(p.demo||!p.file){el=h('span',{className:'demo pj-fill'});const t=p.tone||TONES[0];el.style.setProperty('--a',t[0]);el.style.setProperty('--b',t[1])}else el=h('img',{className:'pj-img',src:UPL+p.file,alt:''});
      el.style.setProperty('--z1',(1.08+Math.random()*.08).toFixed(3));el.style.setProperty('--x',((Math.random()<.5?-1:1)*(1.5+Math.random()*2)).toFixed(1)+'%');el.style.setProperty('--y',((Math.random()<.5?-1:1)*(.8+Math.random()*1.4)).toFixed(1)+'%');s.append(el)}
    else s.append(h('div',{className:'pj-card'},h('h2',{},it.t==='title'?name:'Fin.'),h('p',{},it.t==='title'?'A film diary of our youth':'We were here. We were young.')));return s};
  const next=()=>{if(i===items.length-1)close();else show(i+1)};
  const show=n=>{if(closed)return;clearTimeout(tm);clearInterval(tw);i=(n+items.length)%items.length;const it=items[i],el=slideEl(it);layers.append(el);sfx.shutter();requestAnimationFrame(()=>el.classList.add('on'));
    const kids=[...layers.children];kids.slice(0,-2).forEach(x=>x.remove());if(kids.length>1)kids[kids.length-2].classList.remove('on');
    const p=it.p,txt=it.t==='photo'?(p.caption||p.title):'';meta.textContent=it.t==='photo'?[p.category,stampOf(p),p.place].filter(Boolean).join('  ·  '):'';sub.textContent='';
    if(txt){let c=0;tw=setInterval(()=>{sub.textContent=txt.slice(0,++c);if(c>=txt.length)clearInterval(tw)},34)}
    bar.style.animation='none';void bar.offsetWidth;bar.style.animation='pjbar '+dur(it)+'ms linear forwards';if(!paused)tm=setTimeout(next,dur(it))};
  const setPause=b=>{paused=b;pause.textContent=b?'PLAY':'PAUSE';root.classList.toggle('paused',b);if(b){clearTimeout(tm);if(aud)aud.pause()}else{tm=setTimeout(next,3000);if(aud)aud.play().catch(()=>{})}};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='ArrowRight'){clearTimeout(tm);show(i+1)}else if(e.key==='ArrowLeft'){clearTimeout(tm);show(i-1)}else if(e.key===' '){e.preventDefault();setPause(!paused)}};
  const fs=()=>{if(!document.fullscreenElement)close()};
  function close(){if(closed)return;closed=true;clearTimeout(tm);clearInterval(tw);removeEventListener('keydown',key);document.removeEventListener('fullscreenchange',fs);document.body.classList.remove('proj-open');
    if(aud){const a=aud;let v=a.volume;const f=setInterval(()=>{v=Math.max(0,v-.08);a.volume=v;if(v<=0){clearInterval(f);a.pause()}},60)}root.classList.add('out');setTimeout(()=>root.remove(),500);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}
  pause.onclick=()=>setPause(!paused);xb.onclick=close;root.addEventListener('click',e=>{if(e.target===root||e.target.closest('.pj-layers'))setPause(!paused)});
  addEventListener('keydown',key);document.addEventListener('fullscreenchange',fs);show(0);
  getData('tracks').then(T=>{const t=T.find(x=>x.audio);if(!t||closed)return;aud=new Audio(UPL+t.audio);aud.loop=true;aud.volume=0;aud.play().then(()=>{let v=0;const f=setInterval(()=>{v=Math.min(.5,v+.04);aud.volume=v;if(v>=.5)clearInterval(f)},120)}).catch(()=>{})});
}
async function motd(){ // thanh "ngày này năm xưa" hoặc một kỷ niệm ngẫu nhiên, nằm dưới cùng trang chủ
  let off=false;try{off=sessionStorage.getItem('motd-x')}catch(e){}if(off||innerWidth<721)return;
  const [mem,st]=await Promise.all([getData('memories'),getData('stories')]),items=[...mem.map(p=>({p})),...st.map(s=>({s}))];if(!items.length)return;
  const now=new Date(),md=String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0'),same=mem.filter(p=>p.taken&&p.taken.slice(5)===md&&+p.taken.slice(0,4)<now.getFullYear()),card=h('aside',{className:'motd'});card.setAttribute('aria-label','Một kỷ niệm');document.body.append(card);let last=-1;
  const draw=first=>{let it,label;if(first&&same.length){it={p:same[Math.floor(Math.random()*same.length)]};label='NGÀY NÀY NĂM XƯA'}else{let k;do{k=Math.floor(Math.random()*items.length)}while(items.length>1&&k===last);last=k;it=items[k];label='MỘT KỶ NIỆM NGẪU NHIÊN'}
    const thumb=it.p?h('button',{className:'mo-t',type:'button',onclick:()=>openLb(mem,mem.indexOf(it.p))},pic(it.p)):h('span',{className:'mo-q'},'“');if(it.p)thumb.setAttribute('aria-label','Xem ảnh');
    const text=it.p?(it.p.caption||it.p.title):it.s.text+(it.s.author?' — '+it.s.author:'');
    const x=h('button',{type:'button',className:'mo-x',onclick:()=>{try{sessionStorage.setItem('motd-x','1')}catch(e){}card.remove()}},'×');x.setAttribute('aria-label','Đóng');
    card.replaceChildren(thumb,h('div',{className:'mo-b'},h('span',{className:'mono'},label),h('p',{},text)),h('button',{className:'mo-n mono',type:'button',onclick:()=>draw(false)},'KHÁC'),x);card.classList.remove('in');void card.offsetWidth;card.classList.add('in')};
  setTimeout(()=>draw(true),2600);
}
function credits(mb,c){ // cuối trang chủ: bộ đếm và credits chạy như cuối phim
  const all=mb.length?mb:demoCast(),stu=all.filter(x=>x.role!=='teacher'),tea=all.filter(x=>x.role==='teacher'),roll=$('#crroll'),cn=$('#counts');if(!roll||!cn)return;
  const gr=(t,l)=>l.length?h('div',{className:'crg'},h('p',{className:'mono'},t),...l.map(x=>h('p',{className:'crn'},h('b',{},x.name),...(x.nick?[h('i',{},' “'+x.nick+'”')]:[])))):document.createTextNode('');
  roll.replaceChildren(h('div',{className:'crh'},h('h3',{},c.name),h('p',{className:'mono'},'A FILM DIARY OF OUR YOUTH')),gr('CAST',stu),gr('SPECIAL THANKS',tea),h('p',{className:'crend'},'We were here.'));roll.style.animationDuration=Math.max(32,all.length*2.4+16)+'s';
  cn.replaceChildren(...c.items.map(([k,v])=>h('div',{},h('b',{'data-to':String(v)},'00'),h('span',{},k))));
  const io=new IntersectionObserver(es=>{if(!es[0].isIntersecting)return;io.disconnect();$$('b[data-to]',cn).forEach(b=>{const to=+b.dataset.to;if(RM||!to){b.textContent=String(to).padStart(2,'0');return}let t0=null;const f=t=>{if(t0===null)t0=t;const k=Math.min(1,(t-t0)/1300);b.textContent=String(Math.round(to*(1-Math.pow(1-k,3)))).padStart(2,'0');if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)})},{threshold:.4});io.observe(cn);
}
function applyAccent(hex){ // màu chủ đạo do ban quản trị đặt (khớp logo lớp)
  if(!/^#[0-9a-f]{6}$/i.test(hex||''))return;const n=parseInt(hex.slice(1),16),sh=k=>'#'+[16,8,0].map(s=>Math.round(((n>>s)&255)*k).toString(16).padStart(2,'0')).join(''),r=document.documentElement.style;
  r.setProperty('--red',hex);r.setProperty('--terra',hex);r.setProperty('--brick',sh(.78));r.setProperty('--olive',sh(.78));
}
async function shrink(file,max=1600){try{if(!/^image\/(jpeg|png|webp)$/.test(file.type))return file;const bmp=await createImageBitmap(file),k=Math.min(1,max/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));return b&&b.size<file.size?new File([b],'photo.jpg',{type:'image/jpeg'}):file}catch(e){return file}}
function textures(){ // giấy và hạt phim sinh ngay trên trình duyệt, độ phân giải 1:1 nên không bị vỡ hạt
  const mk=(n,f)=>{const c=document.createElement('canvas');c.width=c.height=n;f(c.getContext('2d'),n);return 'url('+c.toDataURL('image/png')+')'},r=document.documentElement.style;
  r.setProperty('--paper-tex',mk(512,(x,n)=>{const im=x.createImageData(n,n),d=im.data;for(let i=0;i<d.length;i+=4){const v=Math.random();d[i]=70;d[i+1]=52;d[i+2]=34;d[i+3]=v*v*24}x.putImageData(im,0,0);x.lineCap='round';
    for(let i=0;i<1100;i++){const px=Math.random()*n,py=Math.random()*n,a=Math.random()*6.28,l=6+Math.random()*26;x.strokeStyle=Math.random()<.6?'rgba(96,72,46,'+(.04+Math.random()*.07)+')':'rgba(255,250,238,'+(.1+Math.random()*.12)+')';x.lineWidth=.5+Math.random()*.7;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+Math.cos(a+.6)*l*.5,py+Math.sin(a+.6)*l*.5,px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}}));
  r.setProperty('--grain-tex',mk(256,(x,n)=>{const im=x.createImageData(n,n),d=im.data;for(let i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=128+(Math.random()+Math.random()+Math.random()-1.5)*90;d[i+3]=255}x.putImageData(im,0,0)}));
}
function petals(){for(let i=0;i<46;i++){const p=h('i',{className:'petal'});p.style.left=Math.random()*100+'vw';p.style.setProperty('--dx',(Math.random()*160-80)+'px');p.style.setProperty('--d',(5+Math.random()*4)+'s');p.style.animationDelay=Math.random()*1.4+'s';document.body.append(p);setTimeout(()=>p.remove(),11000)}}
let EGG=0;document.addEventListener('click',e=>{if(e.target.closest('.hbook')&&++EGG%5===0)petals()});
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const safe=(p,d)=>fetch(API+'/api'+p,{credentials:CRED,headers:memHdr()}).then(r=>r.ok?r.json():d).catch(()=>d);
const TONES=[['#A66E4F','#D4B77B'],['#78816C','#E9DFC9'],['#806D58','#D4B77B'],['#25221F','#A66E4F'],['#78816C','#D4B77B'],['#A66E4F','#E9DFC9']];
const demoPhotos=()=>Array.from({length:12},(_,i)=>({demo:1,title:'DEMO '+String(i+1).padStart(2,'0'),category:['Everyday','School Days','Events','Friends'][i%4],year:new Date().getFullYear(),caption:'',tone:TONES[i%6]}));
const demoChapters=()=>['The Beginning','Ordinary Days','Little Adventures','The Last Summer','Until We Meet Again'].map((t,i)=>({demo:1,slug:'demo-'+(i+1),number:i+1,title:t,subtitle:'Phụ đề mẫu của chương',period:'DEMO · thay bằng dữ liệu thật',count:6,intro:'Đây là đoạn giới thiệu mẫu (DEMO) của chương.\nĐoạn thứ hai giúp bạn thấy chữ cái đầu dòng được dựng như trang tạp chí.',quote:'Câu trích dẫn mẫu (DEMO) nổi bật của chương.'}));
const demoCast=()=>['An','Bình','Chi','Dũng','Em','Phúc'].map((n,i)=>({demo:1,name:'DEMO · '+n,nick:'biệt danh',quote:'Câu quote mẫu của thành viên.',tone:TONES[i%6]}));
const stampOf=p=>p.taken?'’'+p.taken.slice(2,4)+' '+p.taken.slice(5,7)+' '+p.taken.slice(8,10):yy(p);
const yy=p=>'’'+String(p.year||'').slice(-2);
const FALLBACK={class_name:'Tên lớp của bạn',grad_date:'',tagline:'',fb1:'',fb2:''};
function pic(p,ratio){
  const w=h('span',{className:'pic'});
  if(p.demo||(!p.file&&!p.photo)){const d=h('span',{className:'demo'+(p.demo?'':' ini')},p.demo?'DEMO':String((p.name||'?').trim().slice(0,1)));const t=p.tone||TONES[0];d.style.setProperty('--a',t[0]);d.style.setProperty('--b',t[1]);w.append(d)}
  else w.append(h('img',{src:up(p.thumb||p.file||p.photo,p),alt:(p.title||p.name||'')+(p.caption?'. '+p.caption:''),loading:'lazy',decoding:'async',draggable:false}));
  if(p.year||p.taken)w.append(h('i',{className:'stamp'},stampOf(p)));if(p.video)w.append(h('i',{className:'play'}));return w;
}
const perfs=()=>h('span',{className:'perfs'},h('span'),h('span'),h('span'),h('span'));
function cell(p,idx,list,dup){
  const c=h('button',{className:'cell',type:'button',onclick:()=>openLb(list,idx)},perfs(),pic(p),h('span',{className:'lab'},h('i',{},String(idx+1).padStart(2,'0')+'A'),h('i',{},'ANALOG 400')),perfs(),
    h('span',{className:'cap'},h('b',{},p.title),' · '+p.category+' · '+stampOf(p)+(p.place?' · '+p.place:'')));
  if(dup){c.tabIndex=-1;c.setAttribute('aria-hidden','true')}return c;
}
// ---- lightbox ----
let LB,LBl=[],LBi=0;
function mkLb(){
  const st=h('div',{className:'stage'}),m=h('p'),n=h('span',{className:'n'});
  const go=d=>{LBi=(LBi+d+LBl.length)%LBl.length;drawLb()},sx={x:0};
  LB=h('dialog',{className:'lb','aria-label':'Xem ảnh'},st,h('div',{className:'bar'},m,h('div',{className:'ctl'},h('button',{className:'nv',type:'button','aria-label':'Ảnh trước',onclick:()=>go(-1)},'PREV'),n,h('button',{className:'nv',type:'button','aria-label':'Ảnh sau',onclick:()=>go(1)},'NEXT'),h('button',{className:'x',type:'button','aria-label':'Đóng (Esc)',onclick:()=>LB.close()},'CLOSE'))));
  LB.go=go;LB.st=st;LB.m=m;LB.n=n;LB.pp=h('div',{className:'lbpp'});LB.append(LB.pp);
  st.onpointerdown=e=>sx.x=e.clientX;st.onpointerup=e=>{const d=e.clientX-sx.x;if(Math.abs(d)>50)go(d<0?1:-1)};
  document.addEventListener('keydown',e=>{if(!LB.open)return;if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1)});
  LB.onclick=e=>{if(e.target===LB)LB.close()};LB.addEventListener('close',()=>{const v=LB.querySelector('video');if(v)v.pause()});document.body.append(LB);
}
function drawLb(){
  const p=LBl[LBi];LB.st.replaceChildren(p.demo?h('span',{className:'demo'},'DEMO'):p.video?h('video',{src:up(p.video,p),poster:up(p.file,p),controls:true,playsInline:true,preload:'metadata'}):h('img',{src:up(p.file,p),alt:p.title+(p.caption?'. '+p.caption:'')}));
  if(p.demo){LB.st.firstChild.style.setProperty('--a',p.tone[0]);LB.st.firstChild.style.setProperty('--b',p.tone[1])}
  LB.m.textContent=p.title+(p.caption?'. '+p.caption:'')+'  ['+p.category+' · '+stampOf(p)+(p.place?' · '+p.place:'')+']';LB.n.textContent=String(LBi+1).padStart(2,'0')+' / '+String(LBl.length).padStart(2,'0');
  const nx=LBl[(LBi+1)%LBl.length];if(!nx.demo)new Image().src=up(nx.file,nx);
  LB.pp.replaceChildren();const ids=tagList(p);if(ids.length)getData('members').then(ms=>{if(LBl[LBi]!==p)return;LB.pp.replaceChildren(h('span',{className:'mono'},'CÓ MẶT:'),...ids.map(id=>ms.find(x=>x.id===id)).filter(Boolean).map(m=>h('button',{className:'chipb',type:'button',onclick:()=>profile(m)},m.name)))});
}
function openLb(list,i){sfx.shutter();if(!LB)mkLb();LBl=list;LBi=i;drawLb();LB.showModal()}
// ---- film strip engine: nhiều hàng, trôi theo thời gian + cuộn trang, khung giữa phóng nhẹ ----
function strips(root,list,nRows){
  root.replaceChildren();const fw=innerWidth<720?236:300,rows=[];document.documentElement.style.setProperty('--fw',fw+'px');
  const per=Math.max(list.length,Math.ceil(innerWidth*1.15/fw));
  for(let r=0;r<nRows;r++){
    const set=Array.from({length:per},(_,i)=>(i+r*3)%list.length),strip=h('div',{className:'strip'});
    const mk=dup=>set.map((li,i)=>cell(list[li],li,list,dup)),a=mk(false);strip.append(...a);
    if(!RM)strip.append(...mk(true));
    root.append(h('div',{className:'rowwrap'},strip));rows.push({el:strip,cells:[...strip.children],dir:r%2?-1:1,v:[18,26,14][r%3],k:[.45,.8,.3][r%3],W:per*fw,fw});
  }
  if(RM){document.body.classList.add('rm');return}
  let vis=false,raf=0,last=performance.now(),acc=0,sp=1,hov=false;root.addEventListener('pointerover',e=>{hov=!!e.target.closest('.cell')});root.addEventListener('pointerleave',()=>{hov=false});root.addEventListener('focusin',e=>{if(e.target.closest('.cell'))hov=true});root.addEventListener('focusout',()=>{hov=false});const room=root.closest('section');
  const tick=now=>{
    const dt=Math.min(.05,(now-last)/1000);last=now;sp+=((hov?0:1)-sp)*.08;acc+=dt*sp;const sy=scrollY,cx=innerWidth/2;
    for(const r of rows){const o=(((acc*r.v+sy*r.k)%r.W)+r.W)%r.W,x=r.dir>0?-o:o-r.W;r.el.style.transform='translate3d('+x+'px,0,0)';
      for(let j=0;j<r.cells.length;j++){const c=x+j*r.fw+r.fw/2;if(c<-r.fw||c>innerWidth+r.fw)continue;r.cells[j].style.setProperty('--s',(1+.07*Math.max(0,1-Math.abs(c-cx)/cx)).toFixed(3))}}
    raf=requestAnimationFrame(tick)};
  new IntersectionObserver(e=>{vis=e[0].isIntersecting;cancelAnimationFrame(raf);if(vis){last=performance.now();raf=requestAnimationFrame(tick)}}).observe(room);
}
// ---- khung chung: lưới hạt phim, rò sáng, menu, chuyển trang, footer ----
const NAV=[['/','The Cover'],['/film-roll/','Film Roll'],['/chapters/','Chapters'],['/the-cast/','Our People'],['/stories/','Class Stories'],['/yearbook/','Yearbook'],['/letters/','Time Capsule'],['/playlists/','Soundtrack'],['/guestbook/','Guestbook'],['/about/','About']];
function chrome(set){
  textures();
  const dr=h('nav',{className:'drawer',id:'drawer','aria-label':'Menu'},...NAV.map(([u,t],i)=>{const a=h('a',{href:u},h('i',{},String(i+1).padStart(2,'0')),t);a.style.setProperty('--i',i);if(u===location.pathname||(u==='/chapters/'&&location.pathname==='/chapter/'))a.setAttribute('aria-current','page');return a}));
  dr.append(h('p',{className:'mfoot'},'Made of moments, held by memories.'),h('p',{className:'mwm'},'We were here.'));const mb=h('button',{className:'menu',type:'button','aria-expanded':'false','aria-controls':'drawer'},'MENU');
  const tg=o=>{dr.classList.toggle('open',o);mb.setAttribute('aria-expanded',o);document.body.classList.toggle('menu-open',o);mb.textContent=o?'CLOSE':'MENU'};
  mb.onclick=()=>tg(!dr.classList.contains('open'));dr.onclick=e=>{if(e.target.closest('a'))tg(false)};addEventListener('keydown',e=>{if(e.key==='Escape')tg(false)});
  document.body.prepend(h('div',{className:'grain'}),h('div',{className:'leak'}),h('div',{className:'veil'}),h('div',{className:'pgs'}),h('header',{className:'top'},h('a',{className:'logo',href:'/'},set.class_name,h('small',{},'ANALOG SUMMER')),mb),dr);
  const fb=[[set.fb1,'Facebook 1'],[set.fb2,'Facebook 2']].filter(a=>a[0]).map(a=>h('a',{href:a[0],target:'_blank',rel:'noopener noreferrer'},a[1]));
  document.body.append(h('footer',{className:'foot'},h('p',{className:'big'},'Made of moments, held by memories.'),h('p',{className:'hand'},'— '+set.class_name),h('nav',{},...NAV.map(([u,t])=>h('a',{href:u},t)),...fb,h('a',{href:'/secret/'},'Phòng kín'),h('a',{href:'/contribute/'},'Đóng góp'),h('a',{href:'/admin/'},'Quản trị'))));
  document.addEventListener('click',e=>{const a=e.target.closest('a[href^="/"]');if(!a||a.target||e.metaKey||e.ctrlKey||e.shiftKey||RM||(a.pathname===location.pathname&&a.hash))return;e.preventDefault();document.body.classList.add('leaving');setTimeout(()=>location.href=a.href,380)});
  fx();ghostNum();searchUI();cursorFx();
}
function fx(){ // hiệu ứng toàn trang: tiến độ cuộn, thị sai, ánh đèn theo chuột, bụi vàng
  const root=document.documentElement,cover=$('.cover');let t=0;
  const upd=()=>{t=0;const y=scrollY,m=root.scrollHeight-innerHeight;root.style.setProperty('--sy',y.toFixed(1));document.body.classList.toggle('past-cover',y>innerHeight*.55);root.style.setProperty('--sp',Math.min(1,y/innerHeight).toFixed(3));root.style.setProperty('--p',m>0?(y/m).toFixed(4):'0')};
  addEventListener('scroll',()=>{if(!t){t=1;requestAnimationFrame(upd)}},{passive:true});upd();
  if(!cover||RM)return;
  const box=h('div',{className:'motes'});box.setAttribute('aria-hidden','true');
  for(let i=0;i<18;i++){const m=h('i',{className:'mote'}),s=6+Math.random()*22;m.style.cssText='';m.style.left=Math.random()*100+'%';m.style.top=Math.random()*100+'%';m.style.width=m.style.height=s+'px';m.style.setProperty('--o',(.25+Math.random()*.5).toFixed(2));m.style.setProperty('--d',(9+Math.random()*10).toFixed(1)+'s');m.style.setProperty('--x',(Math.random()*80-40)+'px');m.style.setProperty('--y',(-30-Math.random()*90)+'px');box.append(m)}
  cover.append(box);
  if(matchMedia('(hover:hover)').matches){let q=0,px=.5,py=.4;cover.addEventListener('pointermove',e=>{const r=cover.getBoundingClientRect();px=(e.clientX-r.left)/r.width;py=(e.clientY-r.top)/r.height;if(!q){q=1;requestAnimationFrame(()=>{q=0;cover.style.setProperty('--ry',((px-.5)*2).toFixed(3));cover.style.setProperty('--rx',((py-.5)*2).toFixed(3));cover.style.setProperty('--mx',(px*100).toFixed(1)+'%');cover.style.setProperty('--my',(py*100).toFixed(1)+'%')})}})}
}
function autoReveal(){
  if(RM)return;const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12,rootMargin:'0px 0px -6% 0px'});
  $$('.phead>*,h2.sec,.sec,.glim figure,.pol,.clip,.gnote,.env,.roll,.chrow,.foot>*,.room .wrap>*,.cintro>*,.cpull,.cb,.cnav').forEach((el,i)=>{el.classList.add('rv');el.style.transitionDelay=(i%6)*70+'ms';io.observe(el)});
}
function reveal(){const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.15});$$('.reveal').forEach(el=>io.observe(el))}
function pol(m,onclick){return h('button',{className:'pol',type:'button',onclick},pic(m),h('b',{},m.name),h('span',{className:'hand'},m.nick||''),h('p',{className:'q'},m.quote||''))}
function profile(m){
  let d=$('#prof');if(!d){d=h('dialog',{id:'prof'});document.body.append(d);d.onclick=e=>{if(e.target===d)d.close()}}
  const gal=h('div',{className:'pgal'});
  d.replaceChildren(h('div',{className:'sheet prof'},h('p',{className:'mono'},(m.demo?'DEMO · ':'')+(m.role==='teacher'?'OUR TEACHERS':'OUR PEOPLE')),h('h3',{},m.name),...(m.nick?[h('p',{className:'hand'},m.nick)]:[]),...(m.intro?[h('p',{},m.intro)]:[]),...(m.fun?[h('p',{className:'funf'},h('b',{className:'mono'},'FUN FACT'),m.fun)]:[]),...(m.quote?[h('p',{className:'pq'},'“'+m.quote+'”')]:[]),gal,h('button',{className:'x',type:'button',onclick:()=>d.close()},'CLOSE')));d.showModal();
  if(m.id!=null)getData('memories').then(L=>{const mine=L.filter(p=>tagList(p).includes(m.id));if(!mine.length)return;gal.append(h('p',{className:'mono'},'KỶ NIỆM CÓ '+m.name.toUpperCase()+' · '+mine.length),h('div',{className:'pgrid'},...mine.map((p,i)=>h('button',{className:'pth',type:'button',onclick:()=>openLb(mine,i)},pic(p)))))});
}
// ---- các trang ----
const PAGES={
  async home(set){
    const [mem,mb,chs,cap]=await Promise.all([getData('memories'),getData('members'),getData('chapters'),safe('/capsules',[])]),ph=mem.length?mem:demoPhotos();
    $('#cls').textContent=set.class_name;$('#tag').textContent=set.tagline||'Some moments deserve to be developed, not forgotten.';
    const g=set.grad_date,dt=g?new Date(g):null;$('#yr').textContent='Summer '+(dt?'’'+String(dt.getFullYear()).slice(-2):'’XX');$('#date').textContent=dt?dt.toLocaleDateString('vi-VN'):'— / — / ——';
    $('#t1').replaceChildren(pic(ph[0]));$('#t2').replaceChildren(pic(ph[1%ph.length]));$('#bkyr').textContent=dt?'’'+String(dt.getFullYear()).slice(-2):'’XX';$('#rand').onclick=()=>openLb(ph,Math.floor(Math.random()*ph.length));
    const draw=()=>strips($('#rows'),ph,innerWidth<720?2:3);draw();let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(draw,300)});
    $('#glim').replaceChildren(...[0,1,2].map(i=>{const p=ph[i%ph.length];return h('figure',{className:'g'+(i+1)},h('div',{className:'reveal'},pic(p)),h('figcaption',{},h('span',{className:'hand'},p.caption||p.title)))}));
    const cast=mb.length?mb.slice(0,4):demoCast().slice(0,4);$('#castpv').replaceChildren(...cast.map(m=>pol(m,()=>profile(m))));reveal();credits(mb,{name:set.class_name,items:[['FRAMES',mem.length],['PEOPLE',mb.length],['CHAPTERS',chs.length],['LETTERS',cap.length]]});motd();const pj=$('#proj');if(pj)pj.onclick=()=>projector(ph,set);
  },
  async roll(set){
    const mem=await safe('/memories',[]),ph=mem.length?mem:demoPhotos(),cats=['All',...new Set(ph.map(p=>p.category))];let cur='All';const pj=$('#proj');if(pj)pj.onclick=()=>projector(ph,set);
    const draw=()=>{
      $('#chips').replaceChildren(...cats.map(c=>h('button',{className:'chip',type:'button','aria-pressed':String(c===cur),onclick:()=>{cur=c;draw()}},c)));
      const list=ph.filter(p=>cur==='All'||p.category===cur),by={};list.forEach(p=>(by[p.category]??=[]).push(p));
      $('#rolls').replaceChildren(...Object.entries(by).map(([c,l],i)=>h('section',{className:'roll'},h('h3',{},'ROLL '+String(i+1).padStart(2,'0')+' · '+c.toUpperCase()+' · '+l.length+' FRAMES'),h('div',{className:'track'},...l.map((p,j)=>{const k=list.indexOf(p);return cell(p,k,list,false)})))));
      $('#count').textContent=list.length+' frames';
    };draw();
  },
  async cast(){const mb=await safe('/members',[]),all=mb.length?mb:demoCast();let role='all',q='';
    const draw=()=>{$('#chips').replaceChildren(...[['all','Our People'],['student','Bạn học'],['teacher','Our Teachers']].map(([r,t])=>h('button',{className:'chip',type:'button','aria-pressed':String(r===role),onclick:()=>{role=r;draw()}},t)));
      $('#pols').replaceChildren(...all.filter(m=>(role==='all'||m.role===role||m.demo)&&((m.name||'')+' '+(m.nick||'')).toLowerCase().includes(q)).map(m=>pol(m,()=>profile(m))))};
    $('#find').oninput=e=>{q=e.target.value.trim().toLowerCase();draw()};draw()},
  async stories(){const st=await safe('/stories',[]),L=st.length?st:[{kind:'quote',text:'DEMO · Câu quote kinh điển của lớp sẽ nằm ở đây.',author:'DEMO'},{kind:'story',text:'DEMO · Một câu chuyện hài hước, khó quên của lớp, kể bằng vài dòng như được đánh máy trên trang giấy cũ.',author:'DEMO'},{kind:'quote',text:'DEMO · Một câu nói nữa.',author:'DEMO'}];
    $('#clips').replaceChildren(...L.map(x=>h('figure',{className:'clip '+x.kind},h('blockquote',{},x.text),...(x.author?[h('figcaption',{},'— '+x.author)]:[]))))},
  async guestbook(){const draw=async()=>{const g=await safe('/guestbook',[]);$('#gnotes').replaceChildren(...(g.length?g:[{name:'DEMO',text:'Lời nhắn mẫu trên bảng lưu bút.'}]).map(x=>h('article',{className:'gnote'},h('p',{},x.text),h('b',{},x.name))))};draw();
    $('#gform').onsubmit=async e=>{e.preventDefault();const m=$('.msg',e.target);try{const r=await fetch(API+'/api/guestbook',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});if(!r.ok)throw new Error((await r.json()).detail||'Chưa gửi được.');m.textContent='Đã gửi. Lời nhắn sẽ được dán lên sau khi duyệt.';e.target.reset()}catch(x){m.textContent=typeof x.message==='string'?x.message:'Kiểm tra lại các ô đã nhập.'}}},
  async chapters(){const real=await safe('/chapters',[]),L=real.length?real:demoChapters();
    $('#chs').replaceChildren(...L.map(c=>h('a',{className:'chrow',href:'/chapter/?s='+encodeURIComponent(c.slug)},h('span',{className:'mono'},'CHAPTER '+String(c.number).padStart(2,'0')),h('span',{className:'cht'},h('b',{},c.title),...(c.subtitle?[h('i',{},c.subtitle)]:[])),h('span',{className:'mono chm'},(c.period||'')+'\n'+(c.count||0)+' FRAMES'),h('span',{className:'chcover'},pic(c.cover?{file:c.cover,title:c.title}:{demo:!!c.demo,title:c.title,tone:TONES[1]})))))},
  async chapter(){
    const slug=new URLSearchParams(location.search).get('s')||'',real=await safe('/chapters',[]),L=real.length?real:demoChapters(),i=L.findIndex(c=>c.slug===slug),root=$('#chv');
    if(i<0){root.append(h('header',{className:'phead'},h('h1',{},'Không tìm thấy chương này')));return}
    const c=L[i],ph=c.demo?demoPhotos(9):((await safe('/chapters/'+encodeURIComponent(c.slug),{photos:[]})).photos||[]);document.title=c.title+' · Analog Summer';
    const shot=(p,big)=>h('button',{className:'cph',type:'button',onclick:()=>openLb(ph,ph.indexOf(p))},pic(big?{...p,thumb:null}:p),h('span',{className:'hand'},p.caption||p.title),h('span',{className:'mono'},p.category+' · '+stampOf(p)));
    const PAT=[['full',1],['pair',2],['tall',1],['trio',3],['wide',1]],blocks=[];for(let k=0,j=0;k<ph.length;j++){const [t,n]=PAT[j%5];blocks.push([t,ph.slice(k,k+n)]);k+=n}
    const pad=n=>String(n).padStart(2,'0'),nav=(x,lab)=>x?h('a',{href:'/chapter/?s='+encodeURIComponent(x.slug)},h('span',{className:'mono'},lab+' · CHAPTER '+pad(x.number)),h('b',{},x.title)):h('span');
    root.append(
      h('section',{className:'chero'},h('div',{className:'bg'},ph[0]?pic({...ph[0],thumb:null}):h('span',{className:'pic'})),h('p',{className:'mono crumbs'},h('button',{type:'button',onclick:()=>history.back()},'BACK'),' / ',h('a',{href:'/chapters/'},'Chapters'),' / Chapter '+pad(c.number)),
        h('div',{className:'hi'},h('p',{className:'mono',style:'color:var(--yellow)'},'CHAPTER '+pad(c.number)+(c.period?' · '+c.period:'')),h('h1',{},c.title),...(c.subtitle?[h('p',{className:'sb'},c.subtitle)]:[]))),
      h('article',{className:'cbody'},
        h('div',{className:'cintro'},...((c.intro||'').split('\n').filter(Boolean).map(t=>h('p',{},t)))),
        ...(c.quote?[h('p',{className:'cpull'},'“'+c.quote+'”')]:[]),
        h('div',{className:'cblocks'},...blocks.map(([t,p])=>h('div',{className:'cb cb-'+t},...(t==='tall'?[shot(p[0]),h('p',{},p[0].caption||p[0].title)]:p.map(x=>shot(x,t==='full'||t==='wide')))))),
        h('nav',{className:'cnav','aria-label':'Chuyển chương'},nav(L[i-1],'PREV'),nav(L[i+1],'NEXT'))));
  },
  async yearbook(){
    const [mem,st,mb]=await Promise.all([safe('/memories',[]),safe('/stories',[]),safe('/members',[])]);
    const P=mem.length?[...mem].sort((a,b)=>(b.category==='Behind the Scenes')-(a.category==='Behind the Scenes')):demoPhotos(),notes=[...st.map(x=>x.text),...mb.map(m=>m.quote||'').filter(Boolean)],N=notes.length?notes:['DEMO · Câu nói vui mẫu của lớp.','DEMO · Một kỷ niệm mẫu.','DEMO · Ghi chú viết tay mẫu.'];
    const posGet=()=>{try{return JSON.parse(localStorage.getItem('yb-pos')||'{}')}catch(e){return {}}},posSet=(k,v)=>{try{const o=posGet();o[k]=v;localStorage.setItem('yb-pos',JSON.stringify(o))}catch(e){}};
    const total=Math.max(8,2*Math.ceil(P.length*.7)),root=$('#yb'),pad=n=>String(n).padStart(2,'0');let wide=false,p=0,busy=false;
    const page=j=>{const a=(j*2)%P.length,b=(j*2+1)%P.length,c=(j*2+2)%P.length,n=N[j%N.length],v=j%4,el=h('div',{className:'pg pg'+v});
      const ph=(x,cls)=>{const b=h('button',{className:'snapc '+cls,type:'button',onclick:()=>openLb(P,P.indexOf(x))},pic(x),h('span',{className:'hand'},x.caption||x.title)),k=String(x.id??x.title),sp=posGet()[k];b.dataset.k=k;if(sp){b.dataset.dx=sp[0];b.dataset.dy=sp[1];b.style.translate=sp[0]+'px '+sp[1]+'px'}return b};
      if(v===0)el.append(ph(P[a],'s1'),h('i',{className:'pclip'}),h('span',{className:'stk'},stampOf(P[a])));
      if(v===1)el.append(h('p',{className:'pnote s1'},n),ph(P[a],'s2'),h('i',{className:'ptape'}));
      if(v===2)el.append(ph(P[a],'s1'),ph(P[b],'s2'),h('span',{className:'stk'},P[b].category));
      if(v===3)el.append(h('div',{className:'pmini'},...[a,b,c].map(k=>h('button',{type:'button',onclick:()=>openLb(P,k)},pic(P[k])))),h('p',{className:'pnote s2'},n));
      el.append(h('span',{className:'pn'},pad(j+1)));return el};
    const label=()=>{const L=wide?total/2:total;$('#ylab').textContent='PAGE '+(p>=L?'END':wide?(p===0?pad(1):pad(2*p)+'–'+pad(2*p+1)):pad(p+1))+' / '+pad(total);$('#yprev').disabled=p===0;$('#ynext').disabled=p>=L};
    const build=()=>{const L=wide?total/2:total;root.className='yb'+(wide?' wide':'');root.replaceChildren();p=0;for(let k=0;k<L;k++){const lf=h('div',{className:'leaf'},h('div',{className:'face front'},page(wide?2*k:k)),h('div',{className:'face back'},...(wide?[page(2*k+1)]:[])));lf.style.zIndex=L-k;root.append(lf)}label()};
    const turn=dir=>{const lv=$$('.leaf',root),k=dir>0?p:p-1;if(busy||k<0||k>=lv.length)return;busy=true;sfx.page();const lf=lv[k];lf.style.zIndex=200;
      const fin=()=>{lf.style.zIndex=dir>0?100+k:lv.length-k;busy=false;p+=dir;label()};
      if(RM){lf.classList.toggle('flipped',dir>0);return fin()}
      const on=e=>{if(e.target!==lf)return;lf.removeEventListener('transitionend',on);fin()};lf.addEventListener('transitionend',on);lf.classList.toggle('flipped',dir>0)};
    let dr=null,jd=0; // kéo thả polaroid
    root.addEventListener('pointerdown',e=>{const t=e.target.closest('.snapc');if(!t)return;e.stopPropagation();dr={t,x:e.clientX,y:e.clientY,ox:+t.dataset.dx||0,oy:+t.dataset.dy||0,moved:false};t.setPointerCapture(e.pointerId);t.classList.add('held')});
    root.addEventListener('pointermove',e=>{if(!dr)return;const dx=e.clientX-dr.x,dy=e.clientY-dr.y;if(!dr.moved&&Math.hypot(dx,dy)<6)return;dr.moved=true;dr.t.dataset.dx=dr.ox+dx;dr.t.dataset.dy=dr.oy+dy;dr.t.style.translate=(dr.ox+dx)+'px '+(dr.oy+dy)+'px'});
    const endDrag=e=>{if(!dr)return;e.stopPropagation();dr.t.classList.remove('held');if(dr.moved){jd=Date.now();posSet(dr.t.dataset.k,[+dr.t.dataset.dx,+dr.t.dataset.dy])}dr=null};
    root.addEventListener('pointerup',endDrag);root.addEventListener('pointercancel',endDrag);
    root.addEventListener('click',e=>{if(Date.now()-jd<250){e.stopPropagation();e.preventDefault()}},true);
    const mq=matchMedia('(min-width:900px)');const set=()=>{wide=mq.matches;build()};mq.addEventListener('change',set);set();
    $('#yreset').onclick=()=>{try{localStorage.removeItem('yb-pos')}catch(e){}$$('.snapc',root).forEach(el=>{el.style.translate='';delete el.dataset.dx;delete el.dataset.dy})};$('#yprev').onclick=()=>turn(-1);$('#ynext').onclick=()=>turn(1);
    addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='ArrowRight')turn(1);if(e.key==='ArrowLeft')turn(-1)});
    let sx=0;const wrap=$('.ybwrap');wrap.onpointerdown=e=>sx=e.clientX;wrap.onpointerup=e=>{const d=e.clientX-sx;if(Math.abs(d)>70)turn(d<0?1:-1)};
  },
  async playlists(){
    const [tr,ch]=await Promise.all([safe('/tracks',[]),safe('/chapters',[])]);
    const T=tr.length?tr:['Bài hát mẫu một','Bài hát mẫu hai','Bài hát mẫu ba','Bài hát mẫu bốn'].map(t=>({demo:1,title:'DEMO · '+t,artist:'Nghệ sĩ mẫu'}));
    let i=0,an=null,raf=0;const au=$('#au'),cvs=$('#viz'),mm=x=>isFinite(x)?Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0'):'0:00',groups=[];
    T.forEach((x,k)=>{const nm=(ch.find(c=>c.id===x.chapter_id)||{}).title||'Mixtape';let g=groups.find(y=>y.nm===nm);if(!g)groups.push(g={nm,it:[]});g.it.push(k)});
    $('#tg').replaceChildren(...groups.flatMap(g=>[h('h3',{},'SIDE · '+g.nm.toUpperCase()),...g.it.map(k=>{const x=T[k];return h('button',{className:'trow',type:'button',onclick:()=>load(k,true)},h('span',{className:'tc'},pic(x.cover?{file:x.cover,title:x.title}:{demo:1,tone:TONES[k%6]})),h('span',{className:'tt'},h('b',{},x.title),h('span',{className:'mono'},x.artist||'')),h('span',{className:'mono'},x.audio?'AUDIO':x.link?'LINK':'—'))})]));
    const rows=$$('.trow'),setPlay=b=>{$('#tplay').textContent=b?'PAUSE':'PLAY';$('#r1').classList.toggle('on',b);$('#r2').classList.toggle('on',b);cancelAnimationFrame(raf);const c=cvs.getContext('2d');c.clearRect(0,0,cvs.width,cvs.height);if(b&&an&&!RM){const d=new Uint8Array(an.frequencyBinCount),loop=()=>{an.getByteFrequencyData(d);c.clearRect(0,0,cvs.width,cvs.height);const w=cvs.width/d.length;d.forEach((v,n)=>{const hh=v/255*cvs.height;c.fillStyle='#D4B77B';c.fillRect(n*w+1,cvs.height-hh,w-2,hh)});raf=requestAnimationFrame(loop)};loop()}};
    const setup=()=>{try{const AC=window.AudioContext||window.webkitAudioContext,ctx=new AC(),src=ctx.createMediaElementSource(au),n=ctx.createAnalyser();n.fftSize=64;src.connect(n);n.connect(ctx.destination);an=n}catch(e){}};
    const toggle=async()=>{if(!T[i].audio)return;if(au.paused){try{if(!an)setup();await au.play();setPlay(true)}catch(e){setPlay(false)}}else{au.pause();setPlay(false)}};
    const load=(k,play)=>{i=k;const x=T[k],nt=$('#tnote');$('#ctitle').textContent=x.title;$('#cart').textContent=x.artist||'—';rows.forEach((r,n)=>r.setAttribute('aria-current',n===k));nt.textContent='';
      if(x.audio){au.src=UPL+x.audio;if(play)toggle()}else{au.pause();au.removeAttribute('src');au.load();setPlay(false);nt.textContent=x.demo?'DEMO · chưa có file nhạc':'Bài này chưa có file nhạc';if(x.link)nt.append(' ',h('a',{href:x.link,target:'_blank',rel:'noopener noreferrer'},'Nghe ở nguồn gốc'))}};
    const go=d=>load((i+d+T.length)%T.length,!au.paused);
    au.ontimeupdate=()=>{$('#tseek').value=au.currentTime;$('#ttime').textContent=mm(au.currentTime)+' / '+mm(au.duration)};au.onloadedmetadata=()=>{$('#tseek').max=au.duration};au.onended=()=>go(1);
    $('#tseek').oninput=e=>{au.currentTime=+e.target.value};$('#tvol').oninput=e=>{au.volume=+e.target.value};au.volume=.8;
    $('#tplay').onclick=toggle;$('#tprev').onclick=()=>go(-1);$('#tnext').onclick=()=>go(1);load(0,false);
  },
  async about(set){
    const [mem,mb,ch,cp]=await Promise.all([safe('/memories',[]),safe('/members',[]),safe('/chapters',[]),safe('/capsules',[])]);
    $('#aname').textContent=set.class_name;$('#atag').textContent=set.tagline||'Some moments deserve to be developed, not forgotten.';$('#atxt').textContent=set.about||'DEMO · Đoạn giới thiệu mẫu của lớp.';
    const g=set.grad_date?new Date(set.grad_date):null;$('#agrad').textContent=g?g.toLocaleDateString('vi-VN'):'— / — / ——';
    $('#stats').replaceChildren(...[['FRAMES',mem.length],['CAST',mb.length],['CHAPTERS',ch.length],['LETTERS',cp.length]].map(([k,v])=>h('div',{},h('dt',{},k),h('dd',{},String(v).padStart(2,'0')))));
  },
  async secret(){
    const form=$('#sform'),box=$('#sbox'),msg=$('.msg',form),me=await safe('/me',{has_code:false});
    const render=d=>{form.hidden=true;const L=[];
      if(d.memories.length)L.push(h('div',{className:'pols'},...d.memories.map((p,i)=>h('button',{className:'pol',type:'button',onclick:()=>openLb(d.memories,i)},pic(p),h('b',{},p.title),h('span',{className:'hand'},p.category),h('p',{className:'q'},p.caption||'')))));
      if(d.stories.length)L.push(h('div',{className:'clips'},...d.stories.map(x=>h('figure',{className:'clip '+x.kind},h('blockquote',{},x.text),...(x.author?[h('figcaption',{},'— '+x.author)]:[])))));
      if(!L.length)L.push(h('p',{className:'mono'},'Chưa có nội dung bí mật.'));box.replaceChildren(...L)};
    const load=async()=>{const r=await fetch(API+'/api/secret',{credentials:CRED,headers:memHdr()});if(!r.ok)return false;render(await r.json());return true};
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
    const c=await safe('/capsules',[]),L=c.length?c:[{demo:1,name:'DEMO · An',text:'Thư mẫu để bạn thấy phong bì mở ra thế nào. Thư thật gửi ở biểu mẫu bên dưới.',open_at:'2020-01-01'},{demo:1,name:'DEMO · Bình',open_at:'2999-01-01',locked:true}];
    const dlg=h('dialog');document.body.append(dlg);dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
    $('#envs').replaceChildren(...L.map(l=>{const b=h('button',{className:'env'+(l.locked?' sealed':''),type:'button'},h('span',{},l.name+'\n'+(l.locked?'Mở ngày '+l.open_at.split('-').reverse().join('/')+' · còn '+leftTxt(l.open_at):'Đã mở · '+l.open_at.split('-').reverse().join('/'))));
      b.onclick=()=>{if(l.locked)return;b.classList.add('open');setTimeout(()=>{dlg.replaceChildren(h('div',{className:'sheet'},h('p',{className:'mono'},'THƯ GỬI TƯƠNG LAI'),h('h3',{},l.name),h('p',{},l.text),h('button',{className:'x',type:'button',onclick:()=>dlg.close()},'CLOSE')));dlg.showModal()},RM?0:650)};
      dlg.addEventListener('close',()=>b.classList.remove('open'));return b}));
    $('#lform').onsubmit=async e=>{e.preventDefault();const m=$('.msg',e.target);try{const r=await fetch(API+'/api/capsules',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});if(!r.ok)throw new Error((await r.json()).detail||'Chưa gửi được.');m.textContent='Đã niêm phong. Thư sẽ mở vào ngày bạn chọn.';e.target.reset()}catch(x){m.textContent=typeof x.message==='string'?x.message:'Kiểm tra lại các ô đã nhập.'}};
  }
};
function preloader(done){
  const p=$('#intro');let seen=false;try{seen=sessionStorage.getItem('as')}catch(e){}
  if(!p||seen||RM){p&&p.remove();return done()}
  const t=$('#preName'),n=$('#preN'),b=$('#preBar'),name=t.textContent;t.setAttribute('aria-label',name);t.replaceChildren();
  let c=0;name.split(' ').forEach((w,wi,arr)=>{const ws=h('span',{className:'w'});ws.setAttribute('aria-hidden','true');[...w].forEach(ch=>{const sp=h('span',{},ch);sp.style.setProperty('--i',c++);ws.append(sp)});t.append(ws);if(wi<arr.length-1)t.append(' ')});
  let k=1,fin=0;const end=()=>{if(fin++)return;clearInterval(iv);try{sessionStorage.setItem('as','1')}catch(e){}p.classList.add('out');done();setTimeout(()=>p.remove(),1200)};
  const iv=setInterval(()=>{k++;n.textContent=String(Math.min(k,36)).padStart(2,'0');b.style.width=(Math.min(k,36)/36*100)+'%';if(k>=36)setTimeout(end,350)},70);
  $('#skip').onclick=end;setTimeout(end,4200);
}
(async()=>{
  const set=await safe('/settings',FALLBACK),pg=document.body.dataset.page;
  applyAccent(set.accent);chrome(set);const pn=$('#preName');if(pn)pn.textContent=set.class_name;
  if(pg==='home')preloader(()=>$('#cover').classList.add('go'));
  await PAGES[pg](set);autoReveal();
})();
