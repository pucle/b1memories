'use strict';
const $=(s,r=document)=>r.querySelector(s);
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p)){if(a in e)e[a]=v;else e.setAttribute(a,v)}e.append(...k);return e};
const S={mem:[],people:[],stories:[],set:{},role:'student'};
const fmt=d=>d.split('-').reverse().join('/');
async function api(path,o={}){
  const r=await fetch('/api'+path,{method:o.method||(o.json||o.body?'POST':'GET'),credentials:'same-origin',
    headers:{'X-Requested-With':'fetch',...(o.json?{'Content-Type':'application/json'}:{})},body:o.json?JSON.stringify(o.json):o.body});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(typeof d.detail==='string'?d.detail:'Dữ liệu chưa hợp lệ. Kiểm tra lại các ô đã nhập.');
  return d;
}
const none=t=>h('p',{className:'empty'},t);
let Z=5;
function drag(el){let sx,sy,ox=0,oy=0;
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);sx=e.clientX-ox;sy=e.clientY-oy;el.style.zIndex=++Z;el.classList.add('held')};
  el.onpointermove=e=>{if(!el.hasPointerCapture(e.pointerId))return;ox=e.clientX-sx;oy=e.clientY-sy;el.style.setProperty('--dx',ox+'px');el.style.setProperty('--dy',oy+'px')};
  el.onpointerup=el.onpointercancel=()=>el.classList.remove('held');
}
function drawFilm(){
  const f=$('#desk');f.replaceChildren();
  for(let i=0;i<5;i++){const m=S.mem[i],s=h('div',{className:'snap'},m?h('img',{src:'/uploads/'+m.file,alt:m.title,draggable:false}):h('div',{className:'e'},'Dán ảnh vào đây'),h('p',{},m?m.title:'chưa có ảnh'));
    s.style.setProperty('--i',i);drag(s);f.append(s)}
}
function drawGrid(){
  const c=$('#cat'),v=c.value,cats=[...new Set(S.mem.map(m=>m.category))];
  c.replaceChildren(h('option',{value:''},'Tất cả'),...cats.map(x=>h('option',{value:x},x)));c.value=cats.includes(v)?v:'';
  const l=S.mem.filter(m=>!c.value||m.category===c.value);
  $('#grid').replaceChildren(...(l.length?l.map(m=>h('button',{className:'ph',onclick:()=>openLb(m)},
    h('img',{src:'/uploads/'+m.file,alt:m.title,loading:'lazy'}),h('span',{},m.title),h('small',{},m.year+' · '+m.category))):[none('Chưa có ảnh nào. Ban quản trị thêm ảnh ở mục Quản trị cuối trang.')]));
}
function drawTl(){
  const by={};S.mem.forEach(m=>(by[m.year]??=[]).push(m));
  const ys=Object.keys(by).sort((a,b)=>b-a);
  $('#tl').replaceChildren(...(ys.length?ys.map(y=>h('li',{},h('span',{className:'yr'},y),h('div',{},...by[y].map(m=>h('p',{},m.title))))):[h('li',{},none('Dòng thời gian sẽ hiện khi có ảnh đầu tiên.'))]));
}
function drawRoster(){
  const t=$('#q').value.trim().toLowerCase();
  const l=S.people.filter(p=>p.role===S.role&&(p.name+' '+p.nick).toLowerCase().includes(t));
  $('#roster').replaceChildren(...(l.length?l.map(p=>h('li',{onclick:e=>e.currentTarget.classList.toggle('here')},h('strong',{},p.photo?h('img',{className:'av',src:'/uploads/'+p.photo,alt:''}):h('i',{className:'av'},p.name.trim().slice(-1)),p.name),h('em',{},p.nick),h('span',{},p.quote))):[h('li',{},none('Không tìm thấy ai.'))]));
}
async function drawCaps(){
  const c=await api('/capsules');
  $('#caps').replaceChildren(...(c.length?c.map(x=>h('article',{className:x.locked?'cap locked':'cap'},h('b',{},x.name),h('p',{},x.locked?'Mở ngày '+fmt(x.open_at)+', còn '+Math.max(1,Math.ceil((new Date(x.open_at)-Date.now())/864e5))+' ngày.':x.text))):[none('Chưa có thư nào. Viết lá thư đầu tiên và chọn ngày mở.')]));
}
async function drawBook(){
  const g=await api('/guestbook');
  $('#book').replaceChildren(...(g.length?g.map(x=>h('article',{className:'note'},h('b',{},x.name),h('p',{},x.text))):[none('Chưa có lời nhắn nào. Hãy viết dòng đầu tiên.')]));
}
async function refresh(){
  [S.mem,S.people,S.stories]=await Promise.all([api('/memories'),api('/members'),api('/stories')]);loadSettings();
  drawFilm();drawReel();drawStories();drawGrid();drawTl();drawRoster();await Promise.all([drawCaps(),drawBook()]);
}
function bind(sel,fn,ok){const f=$(sel);f.onsubmit=async e=>{e.preventDefault();const m=$('.msg',f);m.textContent='';
  try{await fn(f);f.reset();m.textContent=ok}catch(x){m.textContent=x.message}}}
bind('#capForm',f=>api('/capsules',{json:Object.fromEntries(new FormData(f))}).then(drawCaps),'Đã niêm phong. Thư sẽ hiện vào ngày mở.');
bind('#gbForm',f=>api('/guestbook',{json:Object.fromEntries(new FormData(f))}),'Đã gửi. Lời nhắn hiện sau khi được duyệt.');
$('#cat').onchange=drawGrid;$('#q').oninput=drawRoster;
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{S.role=b.dataset.role;document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b));drawRoster()});
$('#lb').onclick=e=>{if(e.target.id==='lb')e.target.close()};
// ---- quản trị ----
const field=(n,p,extra={})=>h('input',{name:n,placeholder:p,...extra});
function form(fields,btn,fn){const m=h('p',{className:'msg',role:'status'}),f=h('form',{},...fields,h('button',{className:'btn'},btn),m);
  f.onsubmit=async e=>{e.preventDefault();try{await fn(new FormData(f));await refresh();await openAdmin()}catch(x){m.textContent=x.message}};return f}
async function openAdmin(){
  const d=$('#dlg'),me=await api('/me');
  if(!me.admin){d.replaceChildren(h('h3',{},'Đăng nhập quản trị'),form([field('username','Tên đăng nhập',{required:true,autocomplete:'username'}),field('password','Mật khẩu',{type:'password',required:true,autocomplete:'current-password'})],'Đăng nhập',fd=>api('/login',{json:Object.fromEntries(fd)})));}
  else{
    const pend=await api('/guestbook/pending'),chs=await api('/chapters'),trk=await api('/tracks');
    const act=(label,fn)=>h('button',{onclick:async()=>{await fn();await refresh();await openAdmin()}},label);
    d.replaceChildren(
      h('h3',{},'Thêm ảnh'),
      form([field('title','Tên ảnh',{required:true,maxLength:80}),field('category','Nhóm: Everyday, School Days, Events, Friends, Behind the Scenes',{maxLength:30}),field('caption','Chú thích ngắn',{maxLength:200}),h('select',{name:'chapter_id'},h('option',{value:0},'Không thuộc chương nào'),...chs.map(c=>h('option',{value:c.id},'Chương '+c.number+': '+c.title))),field('year','Năm',{type:'number',min:1990,max:2100,required:true}),field('taken','Ngày chụp',{type:'date'}),field('place','Địa điểm',{maxLength:80}),h('label',{},h('input',{type:'checkbox',name:'featured',value:1}),' Ảnh nổi bật (hiện ở trang chủ)'),h('label',{},'Ai có mặt trong ảnh (giữ Ctrl/Cmd để chọn nhiều)',h('select',{name:'tagsel',multiple:true,size:5},...S.people.map(p=>h('option',{value:p.id},p.name)))),h('label',{},h('input',{type:'checkbox',name:'secret',value:1}),' Bí mật (chỉ hiện trong Phòng kín)'),h('label',{},'Video ngắn (MP4/WebM, tối đa 15 MB, không bắt buộc)',field('video','',{type:'file',accept:'video/mp4,video/webm'})),field('file','',{type:'file',accept:'image/jpeg,image/png,image/webp'})],'Tải ảnh lên',async fd=>{const tg=fd.getAll('tagsel');fd.delete('tagsel');if(tg.length)fd.set('tags',tg.join(','));const v=fd.get('video');let f=fd.get('file');if(!v||!v.size)fd.delete('video');if((!f||!f.size)&&v&&v.size)f=await poster(v);if(!f||!f.size)throw new Error('Chọn ảnh, hoặc chọn video để lấy ảnh bìa tự động.');fd.set('thumb',await shrink(f,640));fd.set('file',await shrink(f));return api('/memories',{body:fd})}),
      h('hr'),h('h3',{},'Thêm thành viên'),
      form([field('name','Họ tên',{required:true}),field('nick','Biệt danh'),field('quote','Câu nói đặc trưng'),field('intro','Giới thiệu ngắn',{maxLength:300}),field('fun','Fun fact',{maxLength:200}),h('select',{name:'role'},h('option',{value:'student'},'Bạn học'),h('option',{value:'teacher'},'Thầy cô'))],'Thêm thành viên',fd=>api('/members',{json:Object.fromEntries(fd)})),
      h('hr'),h('h3',{},'Ảnh đại diện thành viên'),
      form([h('select',{name:'id',required:true},...S.people.map(p=>h('option',{value:p.id},p.name))),field('file','',{type:'file',accept:'image/jpeg,image/png,image/webp',required:true})],'Tải ảnh',async fd=>{fd.set('file',await shrink(fd.get('file')));return api('/members/'+fd.get('id')+'/photo',{body:fd})}),
      h('hr'),h('h3',{},'Thêm câu chuyện hoặc quote'),
      form([h('textarea',{name:'text',placeholder:'Nội dung',maxLength:400,required:true,rows:3}),field('author','Ai nói / ai kể',{maxLength:40}),h('select',{name:'kind'},h('option',{value:'quote'},'Quote kinh điển'),h('option',{value:'story'},'Câu chuyện')),h('label',{},h('input',{type:'checkbox',name:'secret',value:1}),' Bí mật (chỉ hiện trong Phòng kín)')],'Thêm',fd=>api('/stories',{json:Object.fromEntries(fd)})),
      h('hr'),h('h3',{},'Thông tin lớp'),
      form([field('class_name','Tên lớp',{value:S.set.class_name||''}),field('tagline','Câu giới thiệu',{value:S.set.tagline||''}),field('grad_date','Ngày ra trường',{type:'date',value:S.set.grad_date||''}),field('fb1','Link Facebook 1 (https://…)',{value:S.set.fb1||''}),field('fb2','Link Facebook 2 (https://…)',{value:S.set.fb2||''}),field('accent','Màu chủ đạo (#RRGGBB, để trống = mặc định)',{value:S.set.accent||'',maxLength:7}),h('textarea',{name:'about',placeholder:'Giới thiệu lớp (trang About)',rows:4,maxLength:1200,value:S.set.about||''})],'Lưu thông tin',fd=>api('/settings',{json:Object.fromEntries(fd)})),
      h('hr'),h('h3',{},'Ảnh thu nhỏ cho ảnh cũ'),
      (()=>{const todo=S.mem.filter(m=>!m.thumb),msg=h('p',{className:'msg'},todo.length?'Có '+todo.length+' ảnh chưa có bản thu nhỏ.':'Tất cả ảnh đã có bản thu nhỏ.'),b=h('button',{className:'btn',type:'button',disabled:!todo.length,onclick:async()=>{b.disabled=true;let n=0;try{for(const m of todo){msg.textContent='Đang xử lý '+(++n)+' / '+todo.length+'…';const blob=await (await fetch('/uploads/'+m.file)).blob(),f=await shrink(new File([blob],'a.jpg',{type:blob.type||'image/jpeg'}),640),fd=new FormData();fd.set('file',f);await api('/memories/'+m.id+'/thumb',{body:fd})}await refresh();await openAdmin()}catch(x){msg.textContent=x.message;b.disabled=false}}},'Tạo ảnh thu nhỏ');return h('div',{},b,msg)})(),
      h('hr'),h('h3',{},'Sao lưu'),h('a',{className:'btn',href:'/api/export',download:''},'Tải bản sao lưu (.zip)'),h('p',{className:'msg'},'Gồm toàn bộ dữ liệu, ảnh, video, nhạc và mã lớp. Giữ file này ở nơi an toàn.'),
      h('hr'),h('h3',{},'Mã lớp (mở Phòng kín)'),
      form([field('code','Mã lớp mới, ít nhất 4 ký tự (để trống để tắt Phòng kín)',{maxLength:100})],'Lưu mã lớp',fd=>api('/member-code',{json:{code:fd.get('code')||''}})),
      h('hr'),h('h3',{},'Sửa chương (để trống ô nào thì giữ nguyên)'),
      form([h('select',{name:'id',required:true},...chs.map(c=>h('option',{value:c.id},'Chương '+c.number+': '+c.title))),field('number','Số chương mới',{type:'number',min:1,max:99}),field('title','Tên mới',{maxLength:80}),field('subtitle','Phụ đề mới',{maxLength:120}),field('period','Thời gian mới',{maxLength:60}),h('textarea',{name:'intro',placeholder:'Giới thiệu mới',maxLength:1200,rows:3}),field('quote','Trích dẫn mới',{maxLength:200})],'Lưu thay đổi',fd=>patchForm('/chapters/',fd)),
      h('hr'),h('h3',{},'Sửa thành viên (để trống ô nào thì giữ nguyên)'),
      form([h('select',{name:'id',required:true},...S.people.map(p=>h('option',{value:p.id},p.name))),field('name','Tên mới',{maxLength:60}),field('nick','Biệt danh mới',{maxLength:40}),field('quote','Quote mới',{maxLength:200}),field('intro','Giới thiệu mới',{maxLength:300}),field('fun','Fun fact mới',{maxLength:200}),h('select',{name:'role'},h('option',{value:''},'Vai trò: giữ nguyên'),h('option',{value:'student'},'Bạn học'),h('option',{value:'teacher'},'Thầy cô'))],'Lưu thay đổi',fd=>patchForm('/members/',fd)),
      h('hr'),h('h3',{},'Sửa bài hát (để trống ô nào thì giữ nguyên)'),
      form([h('select',{name:'id',required:true},...trk.map(t=>h('option',{value:t.id},t.title))),field('title','Tên mới',{maxLength:100}),field('artist','Nghệ sĩ mới',{maxLength:100}),field('link','Link mới (https://…)',{maxLength:300}),field('ord','Thứ tự (1 là đầu tiên)',{type:'number',min:0,max:999})],'Lưu thay đổi',fd=>patchForm('/tracks/',fd)),
      h('hr'),h('h3',{},'Sửa ảnh (để trống ô nào thì giữ nguyên)'),
      form([h('select',{name:'mid',required:true},...S.mem.map(m=>h('option',{value:m.id},m.title+' ('+m.year+')'))),field('title','Tên mới',{maxLength:80}),field('caption','Chú thích mới',{maxLength:200}),field('category','Nhóm mới',{maxLength:30}),field('place','Địa điểm mới',{maxLength:80}),field('taken','Ngày chụp mới',{type:'date'}),field('ord','Thứ tự ưu tiên (1 là đầu tiên, 0 là bình thường)',{type:'number',min:0,max:999}),h('select',{name:'featured'},h('option',{value:''},'Ảnh nổi bật: giữ nguyên'),h('option',{value:'1'},'Đặt là ảnh nổi bật'),h('option',{value:'0'},'Bỏ ảnh nổi bật')),h('select',{name:'secret'},h('option',{value:''},'Phòng kín: giữ nguyên'),h('option',{value:'1'},'Chuyển vào Phòng kín'),h('option',{value:'0'},'Đưa ra công khai')),h('label',{},'Người có mặt (chọn lại để thay đổi)',h('select',{name:'tagsel',multiple:true,size:4},...S.people.map(p=>h('option',{value:p.id},p.name))))],'Lưu thay đổi',fd=>{const o={};for(const[k,v] of fd.entries()){if(k==='mid'||k==='tagsel'||v==='')continue;o[k]=(k==='featured'||k==='secret')?v==='1':v}const tg=fd.getAll('tagsel');if(tg.length)o.tags=tg.join(',');return api('/memories/'+fd.get('mid'),{method:'PATCH',json:o})}),
      h('hr'),h('h3',{},'Thêm chương'),
      form([field('number','Số chương',{type:'number',min:1,max:99,required:true}),field('title','Tên chương (ví dụ: The Beginning)',{required:true,maxLength:80}),field('subtitle','Phụ đề',{maxLength:120}),field('period','Thời gian (ví dụ: 2023 – 2024)',{maxLength:60}),h('textarea',{name:'intro',placeholder:'Đoạn giới thiệu chương',maxLength:1200,rows:4}),field('quote','Một câu trích dẫn nổi bật',{maxLength:200})],'Thêm chương',fd=>api('/chapters',{json:Object.fromEntries(fd)})),
      h('hr'),h('h3',{},'Gán ảnh vào chương'),
      form([h('select',{name:'mid',required:true},...S.mem.map(m=>h('option',{value:m.id},m.title+' ('+m.year+')'))),h('select',{name:'cid'},h('option',{value:0},'Bỏ khỏi chương'),...chs.map(c=>h('option',{value:c.id},'Chương '+c.number+': '+c.title)))],'Gán',fd=>api('/memories/'+fd.get('mid')+'/chapter',{json:{chapter_id:+fd.get('cid')}})),
      h('hr'),h('h3',{},'Thêm bài hát (Soundtrack)'),
      form([field('title','Tên bài hát',{required:true,maxLength:100}),field('artist','Nghệ sĩ',{maxLength:100}),h('select',{name:'chapter_id'},h('option',{value:0},'Không thuộc chương nào'),...chs.map(c=>h('option',{value:c.id},'Chương '+c.number+': '+c.title))),field('link','Link nghe (https://…, không bắt buộc)',{maxLength:300}),h('label',{},'File nhạc (MP3, M4A, OGG, tối đa 12 MB; chỉ dùng nhạc bạn được phép)',field('audio','',{type:'file',accept:'audio/mpeg,audio/mp4,audio/ogg,.mp3,.m4a,.ogg'})),h('label',{},'Ảnh bìa (không bắt buộc)',field('cover','',{type:'file',accept:'image/jpeg,image/png,image/webp'}))],'Thêm bài hát',async fd=>{for(const k of ['audio','cover']){const f=fd.get(k);if(!f||!f.size)fd.delete(k);else if(k==='cover')fd.set(k,await shrink(f,800))}return api('/tracks',{body:fd})}),
      h('hr'),h('h3',{},'Lưu bút chờ duyệt ('+pend.length+')'),
      ...pend.map(p=>h('div',{className:'row'},h('span',{},p.name+': '+p.text),h('span',{},act('Duyệt',()=>api('/guestbook/'+p.id+'/approve',{method:'POST'})),act('Xóa',()=>api('/guestbook/'+p.id,{method:'DELETE'}))))),
      h('hr'),h('h3',{},'Dữ liệu hiện có'),
      ...S.mem.map(m=>h('div',{className:'row'},h('span',{},'Ảnh: '+m.title),act('Xóa',()=>api('/memories/'+m.id,{method:'DELETE'})))),
      ...trk.map(t=>h('div',{className:'row'},h('span',{},'Bài hát: '+t.title),act('Xóa',()=>api('/tracks/'+t.id,{method:'DELETE'})))),
      ...chs.map(c=>h('div',{className:'row'},h('span',{},'Chương '+c.number+': '+c.title),act('Xóa',()=>api('/chapters/'+c.id,{method:'DELETE'})))),
      ...S.stories.map(x=>h('div',{className:'row'},h('span',{},'Câu chuyện: '+x.text.slice(0,30)),act('Xóa',()=>api('/stories/'+x.id,{method:'DELETE'})))),
      ...S.people.map(p=>h('div',{className:'row'},h('span',{},p.name),act('Xóa',()=>api('/members/'+p.id,{method:'DELETE'})))),
      h('hr'),h('button',{className:'link',onclick:async()=>{await api('/logout',{method:'POST'});d.close()}},'Đăng xuất'),' ',h('button',{className:'link',onclick:()=>d.close()},'Đóng'));
  }
  if(!d.open)d.showModal();
}
$('#adminBtn').onclick=openAdmin;
refresh().catch(()=>{$('#grid').replaceChildren(none('Không tải được dữ liệu. Kiểm tra server đang chạy.'))});

// ---- cuộn phim ----
function drawReel(){
  const st=$('#strip'),src=S.mem,n=Math.max(8,src.length);
  const perfs=()=>h('div',{className:'perfs'},h('span'),h('span'),h('span'),h('span'));
  const cell=(i,dup)=>{const m=src.length?src[i%src.length]:null;
    const c=h(m?'button':'div',{className:'cell'},perfs(),
      m?h('img',{src:'/uploads/'+m.file,alt:dup?'':m.title,loading:'lazy',draggable:false}):h('div',{className:'e'},'chưa có ảnh'),
      h('div',{className:'lab'},h('i',{},(i+1)+'A'),h('i',{},'SAFETY FILM 5063')),perfs());
    if(m)c.onclick=()=>openLb(m);
    if(dup){c.tabIndex=-1;c.setAttribute('aria-hidden','true')}return c};
  st.style.setProperty('--dur',n*5+'s');
  st.replaceChildren(...Array.from({length:n},(_,i)=>cell(i)),...Array.from({length:n},(_,i)=>cell(i,true)));
}
(function(){ // hạt phim, vệt xước, bụi
  const c=$('#grain'),x=c.getContext('2d');c.width=320;c.height=200;
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const img=x.createImageData(320,200);let vis=true;
  new IntersectionObserver(e=>vis=e[0].isIntersecting).observe(c);
  setInterval(()=>{if(!vis||document.hidden)return;const d=img.data;
    for(let i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=Math.random()*255;d[i+3]=Math.random()<.55?0:Math.random()*46}
    x.putImageData(img,0,0);
    if(Math.random()<.2){x.fillStyle='rgba(255,246,220,'+(.15+Math.random()*.3)+')';x.fillRect(Math.random()*320,0,1,200)}
    if(Math.random()<.15){x.fillStyle='rgba(255,240,200,.55)';x.fillRect(Math.random()*320,Math.random()*200,1+Math.random()*2,1+Math.random()*2)}},80);
})();

// ---- hoàn thiện: lightbox, câu chuyện, cài đặt, mục lục, hiệu ứng ----
let LB=0;
function openLb(m){const d=$('#lb');LB=Math.max(0,S.mem.indexOf(m));showLb();if(!d.open)d.showModal()}
function showLb(){const m=S.mem[LB],d=$('#lb');$('img',d).src='/uploads/'+m.file;$('img',d).alt=m.title;$('#lbt').textContent=m.title+' · '+m.year;$('#lbc').textContent=m.caption||''}
const step=d=>{if(S.mem.length){LB=(LB+d+S.mem.length)%S.mem.length;showLb()}};
$('#lbx').onclick=()=>$('#lb').close();$('#lbp').onclick=()=>step(-1);$('#lbn').onclick=()=>step(1);
document.addEventListener('keydown',e=>{if(!$('#lb').open)return;if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
$('#rand').onclick=()=>S.mem.length?openLb(S.mem[Math.floor(Math.random()*S.mem.length)]):toast('Chưa có ảnh nào để lật. Ban quản trị thêm ảnh ở mục Quản trị.');
function toast(t){const e=h('div',{className:'toast',role:'status'},t);document.body.append(e);setTimeout(()=>e.remove(),3400)}
addEventListener('unhandledrejection',e=>toast((e.reason&&e.reason.message)||'Có lỗi xảy ra, thử lại nhé.'));
function drawStories(){
  const l=S.stories;
  $('#clips').replaceChildren(...(l.length?l.map(x=>h('figure',{className:'clip '+x.kind},h('blockquote',{},x.text),...(x.author?[h('figcaption',{},'— '+x.author)]:[]))):[none('Chưa có câu chuyện nào. Ban quản trị thêm quote kinh điển của lớp ở mục Quản trị.')]));
}
function tickSince(){const g=S.set.grad_date,el=$('#since');if(!g){el.textContent='';return}
  const d=Math.floor((Date.now()-new Date(g))/864e5);el.textContent=d>=0?'Đã ra trường '+d.toLocaleString('vi-VN')+' ngày':'Còn '+(-d)+' ngày nữa là ra trường'}
async function loadSettings(){
  const s=S.set=await api('/settings');
  $('#clsName').textContent=s.class_name;$('#tag').textContent=s.tagline;document.title=s.class_name+' · Kỷ yếu điện tử';tickSince();
  $('#flinks').replaceChildren(...[[s.fb1,'Page Facebook 1'],[s.fb2,'Page Facebook 2']].filter(a=>a[0]).map(a=>h('a',{href:a[0],target:'_blank',rel:'noopener noreferrer'},a[1])));
}
setInterval(tickSince,36e5);
(function(){ // mục lục dạng thẻ phân trang bên mép vở
  const SECS=[['memories','Kỷ niệm'],['timeline','Thời khóa biểu'],['stories','Câu chuyện'],['people','Điểm danh'],['capsule','Hộp thời gian'],['guestbook','Lưu bút']],nav=$('#side');
  SECS.forEach(([id,t],i)=>nav.append(h('a',{href:'#'+id,className:'t'+i},t)));
  const spy=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)nav.querySelectorAll('a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+e.target.id))}),{rootMargin:'-40% 0px -55% 0px'});
  SECS.forEach(([id])=>spy.observe($('#'+id)));
  new IntersectionObserver(e=>nav.classList.toggle('show',!e[0].isIntersecting&&e[0].boundingClientRect.top<0)).observe($('#reel'));
})();
let eg=0;$('.label').onclick=()=>{if(++eg%5)return;
  for(let i=0;i<70;i++){const c=h('i',{className:'confetti'});c.style.left=Math.random()*100+'vw';c.style.background=['#e0212f','#ffe14d','#fff','#2f5fd8'][i%4];c.style.animationDelay=Math.random()*.7+'s';document.body.append(c);setTimeout(()=>c.remove(),3600)}
  toast('Cả lớp ơi, thanh xuân vẫn còn đây!')};

async function shrink(file,max=1600){ // thu nhỏ ảnh còn tối đa 1600px, JPEG 85%
  try{if(!/^image\/(jpeg|png|webp)$/.test(file.type))return file;
    const bmp=await createImageBitmap(file),k=Math.min(1,max/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
    c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
    return b&&b.size<file.size?new File([b],'photo.jpg',{type:'image/jpeg'}):file}catch(e){return file}
}
if(location.hash==='#admin')openAdmin();

function patchForm(path,fd){const o={};for(const[k,v] of fd.entries()){if(k==='id'||v==='')continue;o[k]=v}return api(path+fd.get('id'),{method:'PATCH',json:o})}
function poster(file){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=u;v.onloadeddata=()=>{v.currentTime=Math.min(.5,(v.duration||1)/2)};v.onseeked=()=>{const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);c.toBlob(b=>{URL.revokeObjectURL(u);b?ok(new File([b],'poster.jpg',{type:'image/jpeg'})):no(new Error('Không lấy được ảnh bìa từ video.'))},'image/jpeg',.88)};v.onerror=()=>no(new Error('Không đọc được video.'))})}
