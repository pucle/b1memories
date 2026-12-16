'use strict';
(()=>{
const API=(location.hostname==='127.0.0.1'||location.hostname==='localhost')?'':(window.API_BASE||'').replace(/\/$/,'');let TOKEN='',STATS={};try{TOKEN=localStorage.getItem('adm-token')||''}catch(e){}
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p)){if(a==='class')e.className=v;else if(a in e&&a!=='list')e[a]=v;else if(v!==false&&v!=null)e.setAttribute(a,v)}e.append(...k.flat().filter(x=>x!==false&&x!=null));return e};
const norm=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const U=f=>API+'/uploads/'+f+(TOKEN?'?t='+encodeURIComponent(TOKEN):'');
const mbytes=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const tagList=t=>(t||'').split(',').filter(Boolean).map(Number);
function fmtDateVN(val){
  if(val===null||val===undefined||val==='')return '';
  if(typeof val==='string'){
    const m=val.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if(m)return `${m[3]}/${m[2]}/${m[1]}`;
    const d=new Date(val);
    if(!isNaN(d.getTime()))return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
    return val;
  }
  const n=Number(val);if(!isFinite(n)||n<=0)return '';
  const d=new Date(n<1e12?n*1000:n);if(isNaN(d.getTime()))return '';
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}
function driveLinksEl(raw,extra){
  const re=/https:\/\/(?:drive|docs)\.google\.com\/[^\s<>"'\]\)]+/gi,out=[],seen=new Set();
  [raw||'',extra||''].forEach(s=>{let m;while((m=re.exec(String(s)))!==null){const u=m[0].replace(/[.,;)]+$/,'');if(!seen.has(u)){seen.add(u);out.push(u)}}});
  if(!out.length)return null;
  return h('div',{class:'note',style:'margin:6px 0;padding:8px 10px'},
    h('small',{class:'mute'},'Liên kết Google Drive: '),
    ...out.map((u,i)=>h('div',{},h('a',{href:u,target:'_blank',rel:'noopener noreferrer'},'Mở Google Drive'+(out.length>1?' #'+(i+1):'')+' ↗ — '+u)))
  );
}
async function api(path,o={}){
  const r=await fetch(API+'/api'+path,{method:o.method||(o.json||o.body?'POST':'GET'),credentials:API?'include':'same-origin',headers:{'X-Requested-With':'fetch',...(TOKEN?{Authorization:'Bearer '+TOKEN}:{}),...(o.json?{'Content-Type':'application/json'}:{})},body:o.json?JSON.stringify(o.json):o.body});
  if(r.status===401&&TOKEN&&path!=='/login'){logout();throw new Error('Phiên đăng nhập đã hết hạn.')}
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(typeof d.detail==='string'?d.detail:'Dữ liệu chưa hợp lệ.');return d}
function upload(path,fd,onp){return new Promise((ok,no)=>{const x=new XMLHttpRequest();x.open('POST',API+'/api'+path);x.withCredentials=!!API;x.setRequestHeader('X-Requested-With','fetch');if(TOKEN)x.setRequestHeader('Authorization','Bearer '+TOKEN);
  x.upload.onprogress=e=>{if(e.lengthComputable&&onp)onp(e.loaded/e.total)};x.onload=()=>{let d={};try{d=JSON.parse(x.responseText)}catch(e){}x.status<300?ok(d):no(new Error(typeof d.detail==='string'?d.detail:'Tải lên thất bại.'))};x.onerror=()=>no(new Error('Mất kết nối tới máy chủ.'));x.send(fd)})}
function toast(m,err){const t=h('div',{class:'toast'+(err?' err':'')},m);$('#toasts').append(t);setTimeout(()=>t.remove(),3800)}
function modal(title,body,actions=[],wide){const bg=h('div',{class:'mbg'}),close=()=>bg.remove(),box=h('div',{class:'modal'+(wide?' wide':'')},h('div',{class:'mh'},h('h3',{},title),h('button',{class:'x',type:'button',onclick:close},'×')),h('div',{class:'mb'},body),h('div',{class:'mf'},...actions));bg.append(box);bg.onclick=e=>{if(e.target===bg)close()};document.body.append(bg);return{close}}
const confirmBox=(msg,ok='Xóa')=>new Promise(res=>{const m=modal('Xác nhận',h('p',{},msg),[h('button',{class:'btn',type:'button',onclick:()=>{m.close();res(false)}},'Hủy'),h('button',{class:'btn danger',type:'button',onclick:()=>{m.close();res(true)}},ok)])});
const fld=(label,input,hint)=>h('label',{class:'fld'},h('span',{},label),input,hint?h('small',{},hint):null);
const opt=(v,t,sel)=>h('option',{value:String(v),selected:!!sel},t);
const head=(root,title,...acts)=>root.append(h('div',{class:'top'},h('h2',{},title),h('div',{},...acts)));
async function shrink(file,max=1600){try{if(!/^image\/(jpeg|png|webp)$/.test(file.type))return file;const bmp=await createImageBitmap(file),k=Math.min(1,max/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));return b&&b.size<file.size?new File([b],'photo.jpg',{type:'image/jpeg'}):file}catch(e){return file}}
function poster(file){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=u;v.onloadeddata=()=>{v.currentTime=Math.min(.5,(v.duration||1)/2)};v.onseeked=()=>{const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);c.toBlob(b=>{URL.revokeObjectURL(u);b?ok(new File([b],'poster.jpg',{type:'image/jpeg'})):no(new Error('Không lấy được ảnh bìa từ video.'))},'image/jpeg',.88)};v.onerror=()=>no(new Error('Không đọc được video.'))})}
const tagBox=(members,have)=>h('div',{class:'tagbox'},...members.map(m=>h('label',{},h('input',{type:'checkbox',value:m.id,checked:have.includes(m.id)}),m.name)));
const tagsOf=box=>$$('input:checked',box).map(i=>i.value);
/* ======================= Tổng quan ======================= */
async function Dash(root){
  const s=STATS=await api('/admin/stats');head(root,'Tổng quan');
  const st=(n,l,href)=>h('a',{class:'stat',href},h('b',{},String(n)),h('span',{},l));
  root.append(h('div',{class:'stats'},st(s.memories,'Ảnh & video','#/photos'),st(s.members,'Thành viên','#/people'),st(s.chapters,'Chương','#/chapters'),st(s.stories,'Câu chuyện','#/content'),st(s.guest,'Lưu bút đã đăng','#/content'),st(s.capsules,'Thư hộp thời gian','#/content'),st(s.tracks,'Bài hát','#/music')));
  const todo=[];const add=(bad,text,href,btn)=>todo.push(h('li',{},h('i',{class:'dot'+(bad?'':' ok')}),h('span',{},text),h('span',{class:'grow'}),href?h('a',{class:'btn sm',href},btn||'Mở'):null));
  if(s.guest_pending)add(1,s.guest_pending+' lời nhắn lưu bút đang chờ duyệt','#/content','Duyệt');
  if(s.subs)add(1,s.subs+' đóng góp của thành viên đang chờ duyệt','#/content','Duyệt');
  if(!s.has_code)add(1,'Chưa đặt mã lớp: Phòng kín và trang Đóng góp chưa dùng được','#/settings','Đặt mã');
  if(s.neon_files)add(1,s.neon_files+' tệp blob vẫn nằm trong Postgres (tốn mạng). Chuyển sang Backblaze.','#/files','Chuyển');
  if(s.no_thumb)add(1,s.no_thumb+' ảnh chưa có bản thu nhỏ (trang tải chậm hơn)','#/files','Tạo');
  if(!s.memories)add(1,'Chưa có ảnh nào. Hãy tải những tấm ảnh đầu tiên.','#/photos','Tải ảnh');
  if(!s.members)add(1,'Chưa có thành viên nào trong danh sách lớp','#/people','Thêm');
  if(!todo.length)add(0,'Mọi thứ đều ổn. Không có việc nào cần xử lý.');
  root.append(h('div',{class:'card'},h('h3',{},'Việc cần làm'),h('ul',{class:'todo'},...todo)));
  const mbv=s.bytes/1048576;const where=s.file_store==='b2'?'Backblaze B2 (metadata trên '+(s.db==='postgres'?'Postgres':'SQLite')+')':(s.db==='postgres'?'Postgres':'SQLite');root.append(h('div',{class:'card'},h('h3',{},'Dung lượng đang dùng'),h('p',{},mbytes(s.bytes)+' cho '+s.files+' tệp ('+where+'). '+(s.file_store==='b2'?'Ảnh công khai trình duyệt tải thẳng từ Backblaze.':(s.db==='postgres'?'Nên chuyển object sang Backblaze để Postgres khỏi tốn mạng khi khách xem ảnh.':''))),h('div',{class:'meter'},h('i'))));
  $('.meter i',root).style.width=Math.min(100,mbv/10)+'%';
  root.append(h('div',{class:'card'},h('h3',{},'Sao lưu'),h('p',{},'Tải về một file .zip chứa toàn bộ dữ liệu, ảnh, video, nhạc. Nên làm định kỳ.'),h('button',{class:'btn pri',type:'button',onclick:backup},'Tải bản sao lưu')));
}
async function backup(){try{toast('Đang tạo bản sao lưu…');const r=await fetch(API+'/api/export',{headers:TOKEN?{Authorization:'Bearer '+TOKEN}:{},credentials:API?'include':'same-origin'});if(!r.ok)throw new Error('Không tạo được bản sao lưu.');const b=await r.blob(),a=h('a',{href:URL.createObjectURL(b),download:'class-backup-'+new Date().toISOString().slice(0,10)+'.zip'});document.body.append(a);a.click();a.remove();toast('Đã tải bản sao lưu.')}catch(e){toast(e.message,1)}}
/* ======================= Ảnh & video ======================= */
async function Photos(root){
  let [mem,mb,chs]=await Promise.all([api('/memories'),api('/members'),api('/chapters')]);
  const PAGE_SIZE=24;
  const st={q:'',cat:'',chap:'',stat:'',sort:'order',sel:new Set(),reorder:false,page:1};
  const grid=h('div',{class:'pgrid'}),bulk=h('div'),pager=h('div',{class:'toolbar'}),cnt=h('span',{class:'mute'}),catSel=h('select',{onchange:e=>{st.cat=e.target.value;st.page=1;draw()}});
  const reload=async()=>{mem=await api('/memories');const ids=new Set(mem.map(m=>m.id));st.sel=new Set([...st.sel].filter(i=>ids.has(i)));draw()};
  const view=()=>{let l=mem.slice();if(!st.reorder){const q=norm(st.q);l=l.filter(m=>(!q||norm([m.title,m.caption,m.place,m.category,m.year,m.taken].join(' ')).includes(q))&&(!st.cat||m.category===st.cat)&&(!st.chap||String(m.chapter_id||'')===st.chap)&&(!st.stat||(st.stat==='featured'?m.featured:st.stat==='secret'?m.secret:st.stat==='video'?m.video:st.stat==='nothumb'?!m.thumb:st.stat==='nochap'?!m.chapter_id:true)));if(st.sort==='new')l.sort((a,b)=>b.id-a.id);if(st.sort==='name')l.sort((a,b)=>a.title.localeCompare(b.title,'vi'))}return l};
  const bulkBar=()=>{if(!st.sel.size)return h('span');const ids=[...st.sel];
    const run=async(a,v,msg)=>{try{await api('/memories/bulk',{json:{ids,action:a,value:v||''}});toast(msg||'Đã cập nhật '+ids.length+' mục');if(a==='delete')st.sel.clear();await reload()}catch(e){toast(e.message,1)}};
    const chSel=h('select',{onchange:e=>{if(e.target.value!=='')run('chapter',e.target.value,e.target.value==='0'?'Đã bỏ khỏi chương':'Đã gán vào chương')}},opt('','Chương…'),opt('0','Bỏ khỏi chương'),...chs.map(c=>opt(c.id,'Chương '+c.number+': '+c.title)));
    return h('div',{class:'bulkbar'},
      h('b',{},'Đã chọn '+ids.length),
      h('button',{class:'btn sm',type:'button',onclick:()=>run('feature')},'Nổi bật'),
      h('button',{class:'btn sm',type:'button',onclick:()=>run('unfeature')},'Bỏ nổi bật'),
      h('button',{class:'btn sm',type:'button',onclick:()=>run('public')},'Công khai'),
      h('button',{class:'btn sm',type:'button',onclick:()=>run('secret')},'Phòng kín'),
      chSel,
      h('button',{class:'btn sm',type:'button',onclick:()=>{const box=tagBox(mb,[]);const m=modal('Gắn người vào '+ids.length+' mục',box,[h('button',{class:'btn pri',type:'button',onclick:async()=>{const t=tagsOf(box);m.close();if(t.length)await run('tags_add',t.join(','),'Đã gắn người')}},'Gắn')])}},'Gắn người'),
      h('button',{class:'btn sm danger',type:'button',onclick:async()=>{if(await confirmBox('Xóa vĩnh viễn '+ids.length+' ảnh/video đã chọn? Không thể hoàn tác.'))run('delete',null,'Đã xóa')}},'Xóa'),
      h('button',{class:'btn sm',type:'button',onclick:()=>{st.sel.clear();draw()}},'Bỏ chọn')
    )};
  const card=m=>{const c=h('div',{class:'pc'+(st.sel.has(m.id)?' sel':''),draggable:st.reorder});
    const thumbSrc=m.thumb&&/^https?:\/\//.test(m.thumb)?m.thumb:(m.file&&/^https?:\/\//.test(m.file)?m.file:U(m.thumb||m.file));
    c.append(h('div',{class:'pimg',onclick:()=>edit(m)},h('img',{src:thumbSrc,loading:'lazy',alt:''}),h('div',{class:'badges'},m.featured?h('i',{class:'b star'},'★'):null,m.secret?h('i',{class:'b lock'},'KÍN'):null,m.video?h('i',{class:'b'},'VIDEO'):null,m.drive_links?h('i',{class:'b'},'DRIVE'):null)),
      h('input',{type:'checkbox',checked:st.sel.has(m.id),title:'Chọn mục này',onclick:e=>{e.stopPropagation();st.sel.has(m.id)?st.sel.delete(m.id):st.sel.add(m.id);draw()}}),
      h('div',{class:'pt'},h('b',{},m.title),h('span',{},[m.category,m.taken?fmtDateVN(m.taken):m.year].filter(Boolean).join(' · '))));
    if(st.reorder){c.ondragstart=e=>{e.dataTransfer.setData('text/plain',String(m.id));c.classList.add('drag')};c.ondragend=()=>c.classList.remove('drag');c.ondragover=e=>e.preventDefault();c.ondrop=e=>{e.preventDefault();const id=+e.dataTransfer.getData('text/plain');if(id===m.id)return;const a=mem.findIndex(x=>x.id===id),[it]=mem.splice(a,1),b=mem.findIndex(x=>x.id===m.id);mem.splice(b,0,it);draw()}}
    return c};
  let curSlice=[];
  function draw(){
    const l=view(),cur=st.cat;
    catSel.replaceChildren(opt('','Mọi nhóm'),...[...new Set(mem.map(m=>m.category).filter(Boolean))].sort().map(c=>opt(c,c,c===cur)));catSel.value=cur;
    const totalPages=Math.max(1,Math.ceil(l.length/PAGE_SIZE));
    st.page=Math.max(1,Math.min(totalPages,st.page));
    curSlice=st.reorder?l:l.slice((st.page-1)*PAGE_SIZE,st.page*PAGE_SIZE);
    grid.replaceChildren(...(curSlice.length?curSlice.map(card):[h('p',{class:'empty'},mem.length?'Không có ảnh nào khớp bộ lọc.':'Chưa có ảnh nào. Bấm "Tải ảnh lên" để bắt đầu.')]));
    bulk.replaceChildren(bulkBar());
    cnt.textContent=`Hiển thị ${curSlice.length} / ${l.length} kết quả (tổng ${mem.length})`;
    pager.replaceChildren(
      !st.reorder&&l.length?h('button',{class:'btn sm',type:'button',onclick:()=>{curSlice.forEach(m=>st.sel.add(m.id));draw()}},'Chọn trang này ('+curSlice.length+')'):null,
      !st.reorder&&l.length>curSlice.length?h('button',{class:'btn sm',type:'button',onclick:()=>{l.forEach(m=>st.sel.add(m.id));draw()}},'Chọn toàn bộ bộ lọc ('+l.length+')'):null,
      h('span',{class:'grow'}),
      !st.reorder&&totalPages>1?h('button',{class:'btn sm',type:'button',disabled:st.page<=1,onclick:()=>{st.page--;draw()}},'← Trang trước'):null,
      !st.reorder&&totalPages>1?h('span',{class:'mute'},`Trang ${st.page} / ${totalPages}`):null,
      !st.reorder&&totalPages>1?h('button',{class:'btn sm',type:'button',disabled:st.page>=totalPages,onclick:()=>{st.page++;draw()}},'Trang sau →'):null
    );
  }
  function edit(m){
    const f={title:h('input',{value:m.title}),caption:h('input',{value:m.caption||''}),category:h('input',{value:m.category||'',list:'catlist'}),place:h('input',{value:m.place||''}),taken:h('input',{type:'date',value:m.taken||''}),year:h('input',{type:'number',value:m.year}),ord:h('input',{type:'number',min:0,value:m.ord||0}),chap:h('select',{},opt('0','Không thuộc chương nào'),...chs.map(c=>opt(c.id,'Chương '+c.number+': '+c.title,c.id===m.chapter_id))),feat:h('input',{type:'checkbox',checked:!!m.featured}),sec:h('input',{type:'checkbox',checked:!!m.secret})},tags=tagBox(mb,tagList(m.tags));
    const fSrc=m.file&&/^https?:\/\//.test(m.file)?m.file:U(m.file);
    const pv=m.video?h('video',{class:'pv',src:/^https?:\/\//.test(m.video)?m.video:U(m.video),poster:fSrc,controls:true,preload:'none'}):h('img',{class:'pv',src:fSrc,alt:''});
    const body=h('div',{class:'edit'},h('div',{},pv,h('p',{class:'mute'},[m.video?'Video':'Ảnh','ID '+m.id].join(' · ')),driveLinksEl(m.drive_links,m.caption),h('button',{class:'btn sm',type:'button',onclick:()=>{if(window.B1SlotPicker)window.B1SlotPicker.open(m,async()=>{await reload()})}},'Vị trí & crop'+(m.placements&&m.placements.length?' · '+m.placements.length+' ô':''))),h('div',{},fld('Tên ảnh',f.title),fld('Chú thích',f.caption),h('div',{class:'row2'},fld('Nhóm',f.category),fld('Chương',f.chap)),h('div',{class:'row2'},fld('Ngày chụp',f.taken),fld('Năm',f.year)),h('div',{class:'row2'},fld('Địa điểm',f.place),fld('Thứ tự ưu tiên (1 là đầu)',f.ord)),fld('Ai có mặt trong ảnh',tags),h('label',{class:'chk'},f.feat,'Ảnh nổi bật (ưu tiên hiện ở trang chủ)'),h('label',{class:'chk'},f.sec,'Bí mật (chỉ hiện trong Phòng kín)')));
    const mo=modal('Sửa ảnh',body,[h('button',{class:'btn danger',type:'button',onclick:async()=>{if(await confirmBox('Xóa ảnh "'+m.title+'"?')){try{await api('/memories/'+m.id,{method:'DELETE'});mo.close();toast('Đã xóa ảnh');await reload()}catch(e){toast(e.message,1)}}}},'Xóa'),h('span',{class:'grow'}),h('button',{class:'btn',type:'button',onclick:()=>mo.close()},'Đóng'),
      h('button',{class:'btn pri',type:'button',onclick:async()=>{try{await api('/memories/'+m.id,{method:'PATCH',json:{title:f.title.value.trim()||m.title,caption:f.caption.value,category:f.category.value.trim()||'Khác',place:f.place.value,taken:f.taken.value,year:+f.year.value||m.year,ord:+f.ord.value||0,chapter_id:+f.chap.value||0,featured:f.feat.checked,secret:f.sec.checked,tags:tagsOf(tags)}});mo.close();toast('Đã lưu');await reload()}catch(e){toast(e.message,1)}}},'Lưu')],true)}
  /* ---- tải lên nhiều ảnh/video ---- */
  const up=h('div',{class:'panel',hidden:true}),queue=[];
  const qbox=h('div',{class:'queue'}),fileIn=h('input',{type:'file',multiple:true,accept:'image/jpeg,image/png,image/webp,video/mp4,video/webm',hidden:true,onchange:e=>{add([...e.target.files]);e.target.value=''}});
  const o={cat:h('input',{list:'catlist',placeholder:'Ví dụ: School Days',value:''}),year:h('input',{type:'number',value:new Date().getFullYear()}),chap:h('select',{},opt('0','Không thuộc chương nào'),...chs.map(c=>opt(c.id,'Chương '+c.number+': '+c.title))),feat:h('input',{type:'checkbox'}),sec:h('input',{type:'checkbox'})},otags=tagBox(mb,[]);
  const dz=h('div',{class:'drop',onclick:()=>fileIn.click()},h('b',{},'Kéo thả ảnh hoặc video vào đây'),h('span',{},'hoặc bấm để chọn nhiều tệp (ảnh JPG/PNG/WebP, video MP4/WebM tối đa 15 MB)'));
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('over')};dz.ondragleave=()=>dz.classList.remove('over');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('over');add([...e.dataTransfer.files])};
  const go=h('button',{class:'btn pri',type:'button',onclick:start,disabled:true},'Tải lên');
  function add(files){for(const f of files){if(!/^(image|video)\//.test(f.type))continue;queue.push({file:f,title:f.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim(),state:'',prog:0})}drawQ()}
  function drawQ(){qbox.replaceChildren(...queue.map((it,i)=>{const th=it.file.type.startsWith('image/')?h('img',{src:URL.createObjectURL(it.file),alt:''}):h('div',{class:'ph'});return h('div',{class:'qi'},th,h('input',{value:it.title,oninput:e=>{it.title=e.target.value},disabled:!!it.state}),h('span',{class:'st '+(it.state||''),id:'q'+i},it.state==='ok'?'Xong':it.state==='err'?(it.err||'Lỗi'):it.prog?Math.round(it.prog*100)+'%':mbytes(it.file.size)),h('button',{class:'x',type:'button',onclick:()=>{queue.splice(i,1);drawQ()}},'×'))}));go.disabled=!queue.some(q=>q.state!=='ok')}
  async function start(){go.disabled=true;let ok=0;for(let i=0;i<queue.length;i++){const it=queue[i];if(it.state==='ok')continue;try{
    if(it.file.type.startsWith('video/')&&it.file.size>15*1048576)throw new Error('Video quá 15 MB');
    const fd=new FormData();let img=it.file,vid=null;if(it.file.type.startsWith('video/')){vid=it.file;img=await poster(it.file)}
    fd.set('title',it.title||'Ảnh');fd.set('category',o.cat.value.trim()||'Khác');fd.set('year',o.year.value||new Date().getFullYear());fd.set('chapter_id',o.chap.value);if(o.feat.checked)fd.set('featured','1');if(o.sec.checked)fd.set('secret','1');const t=tagsOf(otags);if(t.length)fd.set('tags',t.join(','));
    fd.set('file',await shrink(img));fd.set('thumb',await shrink(img,640));if(vid)fd.set('video',vid);
    await upload('/memories',fd,p=>{it.prog=p;const el=$('#q'+i);if(el)el.textContent=Math.round(p*100)+'%'});it.state='ok';ok++}catch(e){it.state='err';it.err=e.message}drawQ()}
    toast(ok?'Đã tải lên '+ok+' tệp':'Không tải được tệp nào',!ok);if(ok){queue.splice(0,queue.length,...queue.filter(q=>q.state!=='ok'));drawQ();await reload()}go.disabled=!queue.length}
  up.append(h('h3',{},'Tải ảnh và video lên'),dz,fileIn,qbox,h('div',{class:'row2'},fld('Nhóm cho cả đợt tải',o.cat),fld('Năm',o.year)),h('div',{class:'row2'},fld('Chương',o.chap),fld('Ai có mặt (áp dụng cho cả đợt)',otags)),h('label',{class:'chk'},o.feat,'Đặt tất cả là ảnh nổi bật'),h('label',{class:'chk'},o.sec,'Đặt tất cả là bí mật'),go);
  const dl=h('datalist',{id:'catlist'},...['Everyday','School Days','Events','Friends','Behind the Scenes'].map(c=>h('option',{value:c})));
  const modeBtn=h('button',{class:'btn',type:'button',onclick:async()=>{if(!st.reorder){st.reorder=true;st.sel.clear();modeBtn.textContent='Lưu thứ tự';saveBtn.hidden=false;draw()}else{try{await api('/memories/reorder',{json:{ids:mem.map(m=>m.id)}});toast('Đã lưu thứ tự');st.reorder=false;modeBtn.textContent='Sắp xếp thứ tự';saveBtn.hidden=true;await reload()}catch(e){toast(e.message,1)}}}},'Sắp xếp thứ tự'),saveBtn=h('button',{class:'btn',type:'button',hidden:true,onclick:async()=>{st.reorder=false;modeBtn.textContent='Sắp xếp thứ tự';saveBtn.hidden=true;await reload()}},'Hủy');
  head(root,'Ảnh & video',modeBtn,saveBtn,h('button',{class:'btn pri',type:'button',onclick:()=>{up.hidden=!up.hidden}},'Tải ảnh lên'));
  const tb=h('div',{class:'toolbar'},h('input',{class:'grow',type:'search',placeholder:'Tìm theo tên, chú thích, địa điểm…',oninput:e=>{st.q=e.target.value;st.page=1;draw()}}),catSel,
    h('select',{onchange:e=>{st.chap=e.target.value;st.page=1;draw()}},opt('','Mọi chương'),...chs.map(c=>opt(c.id,'Chương '+c.number+': '+c.title))),
    h('select',{onchange:e=>{st.stat=e.target.value;st.page=1;draw()}},opt('','Mọi trạng thái'),opt('featured','Ảnh nổi bật'),opt('secret','Phòng kín'),opt('video','Có video'),opt('nothumb','Chưa có ảnh thu nhỏ'),opt('nochap','Chưa vào chương')),
    h('select',{onchange:e=>{st.sort=e.target.value;st.page=1;draw()}},opt('order','Thứ tự hiển thị'),opt('new','Mới tải lên'),opt('name','Tên A–Z')),
    cnt);
  root.append(dl,up,tb,pager,bulk,grid);draw();
}
/* ======================= Thành viên ======================= */
async function People(root){
  const list=await api('/members');head(root,'Thành viên',h('button',{class:'btn pri',type:'button',onclick:()=>edit(null)},'Thêm thành viên'));
  const rows=list.map(m=>h('tr',{},h('td',{},m.photo?h('img',{class:'avatar',src:U(m.photo),alt:''}):h('span',{class:'avatar'},(m.name||'?').trim().slice(-1))),h('td',{},h('b',{},m.name),h('br'),h('small',{class:'mute'},m.nick||'')),h('td',{},m.role==='teacher'?'Thầy cô':'Bạn học'),h('td',{},(m.quote||'').slice(0,60)),h('td',{},h('button',{class:'btn sm',type:'button',onclick:()=>edit(m)},'Sửa'),h('button',{class:'btn sm danger',type:'button',onclick:async()=>{if(await confirmBox('Xóa '+m.name+' khỏi danh sách lớp?')){await api('/members/'+m.id,{method:'DELETE'});toast('Đã xóa');route()}}},'Xóa'))));
  root.append(h('div',{class:'card'},list.length?h('table',{},h('thead',{},h('tr',{},h('th',{},''),h('th',{},'TÊN'),h('th',{},'VAI TRÒ'),h('th',{},'QUOTE'),h('th',{},''))),h('tbody',{},...rows)):h('p',{class:'empty'},'Chưa có thành viên nào.')));
  function edit(m){const f={name:h('input',{value:m?m.name:''}),nick:h('input',{value:m?m.nick||'':''}),role:h('select',{},opt('student','Bạn học',!m||m.role!=='teacher'),opt('teacher','Thầy cô',m&&m.role==='teacher')),quote:h('input',{value:m?m.quote||'':'',maxLength:200}),intro:h('textarea',{value:m?m.intro||'':'',maxLength:300}),fun:h('input',{value:m?m.fun||'':'',maxLength:200}),photo:h('input',{type:'file',accept:'image/jpeg,image/png,image/webp'})};
    const mo=modal(m?'Sửa thành viên':'Thêm thành viên',h('div',{},fld('Họ tên',f.name),h('div',{class:'row2'},fld('Biệt danh',f.nick),fld('Vai trò',f.role)),fld('Câu nói đặc trưng',f.quote),fld('Giới thiệu ngắn',f.intro),fld('Fun fact',f.fun),fld('Ảnh đại diện',f.photo,m&&m.photo?'Chọn ảnh mới để thay ảnh hiện tại':'Không bắt buộc')),[h('button',{class:'btn',type:'button',onclick:()=>mo.close()},'Hủy'),h('button',{class:'btn pri',type:'button',onclick:async()=>{if(!f.name.value.trim())return toast('Hãy nhập họ tên',1);try{const body={name:f.name.value.trim(),nick:f.nick.value,role:f.role.value,quote:f.quote.value,intro:f.intro.value,fun:f.fun.value};let id=m&&m.id;if(m)await api('/members/'+id,{method:'PATCH',json:body});else id=(await api('/members',{json:body})).id;if(f.photo.files[0]){const fd=new FormData();fd.set('file',await shrink(f.photo.files[0],800));await upload('/members/'+id+'/photo',fd)}mo.close();toast('Đã lưu');route()}catch(e){toast(e.message,1)}}},'Lưu')])}
}
/* ======================= Chương ======================= */
async function Chapters(root){
  const list=await api('/chapters');head(root,'Chương',h('button',{class:'btn pri',type:'button',onclick:()=>edit(null)},'Thêm chương'));
  root.append(h('div',{class:'card'},list.length?h('table',{},h('thead',{},h('tr',{},h('th',{},'SỐ'),h('th',{},'TÊN CHƯƠNG'),h('th',{},'THỜI GIAN'),h('th',{},'ẢNH'),h('th',{},''))),h('tbody',{},...list.map(c=>h('tr',{},h('td',{},String(c.number)),h('td',{},h('b',{},c.title),h('br'),h('small',{class:'mute'},c.subtitle||'')),h('td',{},c.period||''),h('td',{},String(c.count||0)),h('td',{},h('button',{class:'btn sm',type:'button',onclick:()=>edit(c)},'Sửa'),h('button',{class:'btn sm danger',type:'button',onclick:async()=>{if(await confirmBox('Xóa chương "'+c.title+'"? Ảnh trong chương vẫn được giữ.')){await api('/chapters/'+c.id,{method:'DELETE'});toast('Đã xóa');route()}}},'Xóa')))))):h('p',{class:'empty'},'Chưa có chương nào. Hãy thêm chương đầu tiên rồi gán ảnh vào chương ở mục Ảnh & video.')));
  function edit(c){const f={number:h('input',{type:'number',min:1,max:99,value:c?c.number:list.length+1}),title:h('input',{value:c?c.title:'',maxLength:80}),subtitle:h('input',{value:c?c.subtitle||'':'',maxLength:120}),period:h('input',{value:c?c.period||'':'',maxLength:60}),intro:h('textarea',{value:c?c.intro||'':'',maxLength:1200}),quote:h('input',{value:c?c.quote||'':'',maxLength:200})};
    const mo=modal(c?'Sửa chương':'Thêm chương',h('div',{},h('div',{class:'row2'},fld('Số chương',f.number),fld('Thời gian',f.period)),fld('Tên chương',f.title),fld('Phụ đề',f.subtitle),fld('Đoạn giới thiệu',f.intro,'Xuống dòng để tách đoạn'),fld('Câu trích dẫn nổi bật',f.quote)),[h('button',{class:'btn',type:'button',onclick:()=>mo.close()},'Hủy'),h('button',{class:'btn pri',type:'button',onclick:async()=>{if(!f.title.value.trim())return toast('Hãy nhập tên chương',1);const body={number:+f.number.value||1,title:f.title.value.trim(),subtitle:f.subtitle.value,period:f.period.value,intro:f.intro.value,quote:f.quote.value};try{c?await api('/chapters/'+c.id,{method:'PATCH',json:body}):await api('/chapters',{json:body});mo.close();toast('Đã lưu');route()}catch(e){toast(e.message,1)}}},'Lưu')],true)}
}
/* ======================= Nội dung & duyệt ======================= */
let CTAB='';
async function Content(root){
  const [stories,gb,caps,subs,wiki,ybPages,cmts]=await Promise.all([
    api('/stories'),api('/admin/guestbook'),api('/admin/capsules'),api('/admin/submissions'),
    api('/admin/wiki/proposals').catch(()=>[]),api('/yearbook/pages').catch(()=>[]),api('/admin/comments').catch(()=>[])
  ]);
  head(root,'Nội dung & duyệt');const box=h('div'),bar=h('div',{class:'tabs'});
  const act=async(fn,msg)=>{try{await fn();toast(msg);route()}catch(e){toast(e.message,1)}};
  const date=t=>fmtDateVN(t);

  const Subs=()=>{
    const sel=new Set();let queueRunning=false;
    const wrap=h('div'),bulkBox=h('div'),listBox=h('div');
    const queueSubs=async(action,ids,label)=>{
      if(queueRunning||!ids.length)return;
      queueRunning=true;
      const total=ids.length,progress=h('p',{class:'mute',role:'status'});
      bulkBox.append(progress);[...$$('button',bulkBox),...$$('button',listBox)].forEach(b=>b.disabled=true);
      let done=0,failed=false;
      try{
        for(const id of ids){
          progress.textContent='Đang xử lý '+(done+1)+' / '+total+' · mục #'+id+'…';
          await api('/admin/submissions/bulk',{json:{action,ids:[id]}});
          done++;
        }
        toast(label+' '+done+' mục');
      }catch(e){
        failed=true;
        progress.textContent='Đã xác nhận '+done+' / '+total+' mục; dừng ở #'+ids[done]+'. Tải lại danh sách để kiểm tra trạng thái. ';
        progress.append(h('button',{class:'btn sm',type:'button',onclick:()=>route()},'Tải lại danh sách'));
        toast('Hàng đợi đã dừng ở mục #'+ids[done]+'. Kiểm tra trạng thái mục này trước khi chạy lại.',1);
      }finally{
        queueRunning=false;
        if(!failed)await route();
        else [...$$('button',bulkBox),...$$('button',listBox)].forEach(b=>b.disabled=false);
      }
    };
    const previewSub=s=>{
      const isVid=s.kind==='video',isMus=s.kind==='music';
      const isYt=s.source_type==='youtube'&&s.external_id;
      const vidSrc=s.video?U(s.video):(s.storage_url||'');
      const imgSrc=s.thumb_url||(s.thumb?U(s.thumb):'')||(s.file?U(s.file):'')||(s.storage_url||'');
      let mediaEl;
      if(isYt){
        mediaEl=h('iframe',{src:'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(s.external_id)+'?rel=0',class:'vcms-pv-media',style:'aspect-ratio:16/9;border:0',allow:'encrypted-media; picture-in-picture',allowFullscreen:true});
      }else if(isMus&&s.audio){
        mediaEl=h('audio',{src:U(s.audio),controls:true,style:'width:100%;margin:8px 0'});
      }else if(isVid){
        mediaEl=h('video',{src:vidSrc,poster:imgSrc,controls:true,playsInline:true,class:'vcms-pv-media'});
      }else if(s.kind==='photo'){
        mediaEl=h('img',{src:s.file?U(s.file):imgSrc,alt:'',class:'vcms-pv-media'});
      }else{
        mediaEl=h('div',{class:'note'},h('p',{},s.text||s.storage_url||''));
      }
      const props=Array.isArray(s.proposed_placements)?s.proposed_placements:[];
      const emailTag=s.uploader_email?(' · Google: '+s.uploader_email):'';
      const edT=h('input',{value:s.title||'',maxLength:120,placeholder:'Tiêu đề'});
      const edA=h('input',{value:s.artist||'',maxLength:100,placeholder:'Nghệ sĩ / Ca sĩ'});
      const edC=h('input',{value:s.caption||'',maxLength:300,placeholder:'Chú thích / mô tả'});
      const inPl=h('input',{type:'checkbox',checked:true});
      const rejIn=h('input',{maxLength:200,placeholder:'Lý do từ chối (không bắt buộc)'});
      const body=h('div',{class:'vcms-pv-wrap'},
        mediaEl,
        h('p',{class:'mute'},'Nguồn: '+(s.source_type||'upload')+' · Gửi bởi '+s.name+emailTag+' · '+date(s.created)),
        driveLinksEl(s.drive_links,(s.storage_url||'')+' '+(s.caption||'')),
        (isMus||isVid||s.kind==='photo')?fld('Tiêu đề',edT):null,
        isMus?fld('Nghệ sĩ',edA):null,
        (isMus||isVid||s.kind==='photo')?fld('Chú thích',edC):null,
        isMus?h('label',{class:'chk'},inPl,'Đưa ngay vào Playlist đang phát trên web'):null,
        fld('Nếu từ chối — lý do gửi cho người đóng góp',rejIn)
      );
      let cls;
      const m=modal((isMus?'Nghe thử & duyệt nhạc':isVid?'Xem trước video':'Xem trước đóng góp')+' · '+s.name,body,[
        h('button',{class:'btn danger',type:'button',onclick:()=>{cls();act(()=>api('/admin/submissions/'+s.id+'/reject',{method:'POST',json:{reason:rejIn.value.trim()}}),'Đã từ chối')}},'Từ chối'),
        h('button',{class:'btn',type:'button',onclick:()=>cls()},'Đóng'),
        h('button',{class:'btn pri',type:'button',onclick:()=>{cls();act(()=>api('/admin/submissions/'+s.id+'/approve',{method:'POST',json:{title:edT.value.trim(),artist:edA.value.trim(),caption:edC.value.trim(),in_playlist:isMus?inPl.checked:true,placements:props}}),'Đã duyệt và đăng')}},isMus?'Duyệt bài hát':isVid?'Duyệt video':'Duyệt và đăng')
      ],true);
      cls=m.close;
    };
    const drawSubs=()=>{
      if(!subs.length){
        bulkBox.replaceChildren();
        listBox.replaceChildren(h('p',{class:'empty'},'Chưa có đóng góp nào đang chờ.'));
        return;
      }
      bulkBox.replaceChildren(h('div',{class:'toolbar'},
        h('button',{class:'btn sm',type:'button',onclick:()=>{subs.forEach(x=>sel.add(x.id));drawSubs()}},'Chọn tất cả ('+subs.length+')'),
        sel.size?h('button',{class:'btn sm',type:'button',onclick:()=>{sel.clear();drawSubs()}},'Bỏ chọn'):null,
        sel.size?h('button',{class:'btn pri sm',type:'button',onclick:()=>queueSubs('approve_selected',[...sel],'Đã duyệt')},'Duyệt đã chọn lần lượt ('+sel.size+')'):null,
        h('button',{class:'btn pri sm',type:'button',onclick:async()=>{if(await confirmBox('Duyệt lần lượt tất cả '+subs.length+' đóng góp đang chờ?','Duyệt tất cả'))queueSubs('approve_selected',subs.map(x=>x.id),'Đã duyệt')}},'Duyệt tất cả lần lượt'),
        sel.size?h('button',{class:'btn danger sm',type:'button',onclick:async()=>{if(await confirmBox('Từ chối lần lượt '+sel.size+' mục đã chọn?','Từ chối'))queueSubs('reject_selected',[...sel],'Đã từ chối')}},'Từ chối lần lượt'):null,
        sel.size?h('button',{class:'btn danger sm',type:'button',onclick:async()=>{if(await confirmBox('Xóa vĩnh viễn lần lượt '+sel.size+' mục đã chọn?'))queueSubs('delete_selected',[...sel],'Đã xóa')}},'Xóa lần lượt'):null
      ));
      listBox.replaceChildren(...subs.map(s=>{
        const props=Array.isArray(s.proposed_placements)?s.proposed_placements:[];
        const isVid=s.kind==='video',isMus=s.kind==='music';
        const isDrv=s.source_type==='drive'||/drive\.google\.com/i.test(String(s.storage_url||'')+' '+String(s.drive_links||''));
        const mediaThumb=s.thumb_url||s.thumb||s.file||(s.kind==='photo'?s.storage_url:'');
        const hasImg=!!(mediaThumb&&(s.kind==='photo'||isVid||s.thumb_url));
        const thumbSrc=hasImg?(/^https?:\/\//.test(mediaThumb)?mediaThumb:U(mediaThumb)):'';

        const thumbWrap=h('div',{class:'sub-thumb-wrap',title:'Bấm để xem trước',onclick:()=>previewSub(s)},
          hasImg
            ? h('img',{src:thumbSrc,alt:'Ảnh xem trước',loading:'lazy'})
            : h('span',{class:'sub-thumb-ph'},isMus?'♪ NHẠC':(isVid?'▶ VIDEO':'“ BÀI VIẾT')),
          (isVid||s.source_type==='youtube'||(isDrv&&isVid))?h('span',{class:'sub-play-badge'},'▶'):null
        );
        const leftCol=h('div',{class:'sub-left'},
          h('input',{type:'checkbox',class:'sub-chk',checked:sel.has(s.id),'aria-label':'Chọn mục này',onclick:()=>{sel.has(s.id)?sel.delete(s.id):sel.add(s.id);drawSubs()}}),
          thumbWrap
        );

        const titleTxt=isMus
          ? ((s.title||'Đề xuất nhạc')+(s.artist?' — '+s.artist:''))
          : isVid
            ? (s.title||'Video của '+s.name)
            : (s.kind==='photo'?(s.title||'Ảnh của '+s.name):(s.title||'Câu chuyện của '+s.name));
        const badgeLbl=s.source_type&&s.source_type!=='upload'
          ? s.source_type.toUpperCase()
          : (isMus?'AUDIO':(isVid?'VIDEO':(s.kind==='photo'?'ẢNH':'CHUYỆN')));

        const rawCap=(s.kind==='photo'||isVid||isMus)?(s.caption||'').trim():(s.text||'').trim();
        const capEl=h('p',{class:'sub-cap'+(rawCap?'':' is-empty')},rawCap||'Không có chú thích');

        // Box Google Drive 1 dòng gọn gàng có ellipsis + nút Copy nhanh
        const driveRe=/https:\/\/(?:drive|docs)\.google\.com\/[^\s<>"'\]\)]+/gi;
        const dLinks=[],dSeen=new Set();
        [s.drive_links||'',s.storage_url||'',s.caption||'',s.text||''].forEach(txt=>{
          let m;while((m=driveRe.exec(String(txt)))!==null){
            const u=m[0].replace(/[.,;)]+$/,'');
            if(!dSeen.has(u)){dSeen.add(u);dLinks.push(u)}
          }
        });
        const driveBox=dLinks.length?h('div',{class:'sub-drive-list'},...dLinks.map(u=>{
          const cpBtn=h('button',{type:'button',class:'sub-drive-copy',onclick:async()=>{
            try{await navigator.clipboard.writeText(u);cpBtn.textContent='Đã chép';setTimeout(()=>{cpBtn.textContent='Sao chép'},1500)}
            catch(e){toast('Không sao chép được, hãy mở link trực tiếp',1)}
          }},'Sao chép');
          return h('div',{class:'sub-drive-bar'},
            h('span',{class:'sub-drive-ico','aria-hidden':'true'},'▲'),
            h('a',{class:'sub-drive-open',href:u,target:'_blank',rel:'noopener noreferrer'},'Mở Google Drive ↗'),
            h('span',{class:'sub-drive-url',title:u},u),
            cpBtn
          );
        })):null;

        const metaParts=['Gửi bởi '+s.name];
        if(s.uploader_email)metaParts.push('Google: '+s.uploader_email);
        if(s.year)metaParts.push(String(s.year));
        const dStr=date(s.created);
        if(dStr)metaParts.push(dStr);
        const metaEl=h('div',{class:'sub-meta'},...metaParts.map((part,idx)=>idx?[' • ',h('span',{},part)]:h('span',{},part)));

        const midCol=h('div',{class:'sub-mid'},
          h('div',{class:'sub-title-row'},h('span',{class:'sub-title',title:titleTxt},titleTxt),h('span',{class:'sub-src-pill'},badgeLbl)),
          capEl,
          driveBox,
          metaEl
        );

        const rightCol=h('div',{class:'sub-right'},
          h('button',{class:'btn sm',type:'button',onclick:()=>previewSub(s)},'Xem trước'),
          h('div',{class:'sub-right-pair'},
            h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/admin/submissions/'+s.id+'/approve',{method:'POST',json:{placements:props,in_playlist:true}}),'Đã duyệt và đăng')},'Duyệt'),
            h('button',{class:'btn danger sm',type:'button',onclick:()=>previewSub(s)},'Từ chối')
          )
        );

        return h('article',{class:'sub'+(sel.has(s.id)?' is-sel':'')},leftCol,midCol,rightCol);
      }));
    };
    drawSubs();wrap.append(bulkBox,listBox);return wrap;
  };

  const WikiTab=()=>{
    let fType='',fStat='',fAuthor='';
    const sel=new Set(),wrap=h('div'),listBox=h('div');
    const stMap={draft:'Nháp',pending:'Chờ duyệt',published:'Đã xuất bản',rejected:'Từ chối'};
    const previewWiki=p=>{
      const rejIn=h('input',{maxLength:200,placeholder:'Lý do từ chối (nếu từ chối)'});
      const curTxt=p.current_target?JSON.stringify(p.current_target,null,2):'(Tạo mới — chưa có bản cũ)';
      const newTxt=JSON.stringify(p.payload||{},null,2);
      const body=h('div',{},
        h('p',{class:'mute'},`Loại: ${p.target_type} · ${p.action==='edit'?'Chỉnh sửa':'Tạo mới'} · Gửi bởi: ${p.author_name} · ${date(p.created)}`),
        driveLinksEl(p.drive_links,newTxt),
        h('div',{class:'row2'},
          h('div',{},h('b',{},'Nội dung hiện tại'),h('pre',{class:'note',style:'white-space:pre-wrap;font-size:12px'},curTxt)),
          h('div',{},h('b',{},'Nội dung đề xuất'),h('pre',{class:'note',style:'white-space:pre-wrap;font-size:12px'},newTxt))
        ),
        fld('Lý do từ chối (nếu từ chối)',rejIn)
      );
      let cls;
      const m=modal('Đề xuất Wiki: '+p.title,body,[
        p.status==='pending'?h('button',{class:'btn danger',type:'button',onclick:()=>{cls();act(()=>api('/admin/wiki/proposals/'+p.id+'/reject',{json:{reason:rejIn.value.trim()}}),'Đã từ chối đề xuất')}},'Từ chối'):null,
        h('button',{class:'btn',type:'button',onclick:()=>cls()},'Đóng'),
        p.status==='pending'?h('button',{class:'btn pri',type:'button',onclick:()=>{cls();act(()=>api('/admin/wiki/proposals/'+p.id+'/approve',{method:'POST',json:{}}),'Đã duyệt & xuất bản vào website')}},'Duyệt & Xuất bản'):null
      ],true);
      cls=m.close;
    };
    const drawW=()=>{
      const fl=wiki.filter(p=>(!fType||p.target_type===fType)&&(!fStat||p.status===fStat)&&(!fAuthor||norm((p.author_name||'')+' '+(p.title||'')).includes(norm(fAuthor))));
      listBox.replaceChildren(
        h('div',{class:'toolbar'},
          sel.size?h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/admin/wiki/proposals/bulk',{json:{action:'approve',ids:[...sel]}}),'Đã duyệt '+sel.size+' đề xuất')},'Duyệt đã chọn ('+sel.size+')'):null,
          sel.size?h('button',{class:'btn danger sm',type:'button',onclick:()=>act(()=>api('/admin/wiki/proposals/bulk',{json:{action:'reject',ids:[...sel]}}),'Đã từ chối '+sel.size+' đề xuất')},'Từ chối chọn'):null,
          h('button',{class:'btn sm',type:'button',onclick:async()=>{
            const logs=await api('/admin/wiki/audit').catch(()=>[]);
            modal('Lịch sử thay đổi Wiki',h('div',{},...(logs.length?logs.map(l=>h('div',{class:'note'},h('b',{},'#'+l.proposal_id+' · '+l.action+' · '+l.actor),' ',h('small',{class:'mute'},date(l.created)),h('p',{},l.note||''))):[h('p',{class:'empty'},'Chưa có lịch sử.')])),[],true);
          }},'Lịch sử thay đổi')
        ),
        ...(fl.length?fl.map(p=>h('div',{class:'note'},
          h('div',{class:'toolbar'},
            p.status==='pending'?h('input',{type:'checkbox',checked:sel.has(p.id),onclick:()=>{sel.has(p.id)?sel.delete(p.id):sel.add(p.id);drawW()}}):null,
            h('b',{},`[${p.target_type.toUpperCase()}] ${p.title}`),
            h('span',{class:'pill'},stMap[p.status]||p.status)
          ),
          h('small',{class:'mute'},'Gửi bởi '+p.author_name+' · '+date(p.created)),
          driveLinksEl(p.drive_links,''),
          h('div',{class:'acts'},
            h('button',{class:'btn sm',type:'button',onclick:()=>previewWiki(p)},'Xem & so sánh'),
            p.status==='pending'?h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/admin/wiki/proposals/'+p.id+'/approve',{method:'POST',json:{}}),'Đã duyệt & xuất bản')},'Duyệt & Xuất bản'):null
          )
        )):[h('p',{class:'empty'},'Không có đề xuất Wiki nào.')])
      );
    };
    const tb=h('div',{class:'toolbar'},
      h('select',{onchange:e=>{fType=e.target.value;drawW()}},opt('','Mọi loại'),opt('member','Thành viên'),opt('chapter','Chương'),opt('story','Chuyện lớp'),opt('b1k40','B1K40'),opt('yearbook','Kỷ yếu'),opt('timeline','Mốc thời gian')),
      h('select',{onchange:e=>{fStat=e.target.value;drawW()}},opt('','Mọi trạng thái'),opt('pending','Chờ duyệt'),opt('published','Đã xuất bản'),opt('rejected','Từ chối'),opt('draft','Nháp')),
      h('input',{class:'grow',placeholder:'Lọc theo người gửi hoặc tiêu đề…',oninput:e=>{fAuthor=e.target.value;drawW()}})
    );
    drawW();wrap.append(tb,listBox);return wrap;
  };

  const YearbookTab=()=>{
    return ybPages.length?h('div',{},...ybPages.map(pg=>h('div',{class:'note'},
      h('b',{},pg.title+' '),h('span',{class:'pill'},pg.status==='approved'?'Đã xuất bản':(pg.status==='rejected'?'Từ chối':'Chờ duyệt')),
      h('p',{},(pg.subtitle||'')+' · '+(Array.isArray(pg.layout)?pg.layout.length:0)+' khối nội dung'),
      driveLinksEl(pg.drive_links,''),
      h('small',{class:'mute'},'Biên soạn: '+(pg.author||'B1K40')+' · '+date(pg.created)),
      h('div',{class:'acts'},
        pg.status!=='approved'?h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/admin/yearbook/pages/'+pg.id+'/approve',{method:'POST'}),'Đã xuất bản trang kỷ yếu')},'Duyệt xuất bản'):null,
        pg.status==='pending'?h('button',{class:'btn danger sm',type:'button',onclick:()=>act(()=>api('/admin/yearbook/pages/'+pg.id+'/reject',{json:{reason:'Cần chỉnh sửa thêm'}}),'Đã từ chối')},'Từ chối'):null,
        h('button',{class:'btn danger sm',type:'button',onclick:async()=>{if(await confirmBox('Xóa trang kỷ yếu này?'))act(()=>api('/admin/yearbook/pages/'+pg.id,{method:'DELETE'}),'Đã xóa')}},'Xóa')
      )
    ))):h('p',{class:'empty'},'Chưa có trang kỷ yếu cộng đồng nào.');
  };

  const Guest=()=>{const pend=gb.filter(x=>!x.approved),ok=gb.filter(x=>x.approved);
    const item=(x,p)=>h('div',{class:'note'},h('p',{},x.text),driveLinksEl(x.drive_links,x.text),h('small',{},(x.is_anonymous?'[Ẩn danh · tên gốc: '+x.name+']':x.name)+' · '+date(x.created)),h('div',{class:'acts'},p?h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/guestbook/'+x.id+'/approve',{method:'POST'}),'Đã duyệt')},'Duyệt'):null,h('button',{class:'btn danger sm',type:'button',onclick:async()=>{if(await confirmBox('Xóa lời nhắn này?'))act(()=>api('/guestbook/'+x.id,{method:'DELETE'}),'Đã xóa')}},'Xóa')));
    return h('div',{},h('div',{class:'card'},h('h3',{},'Chờ duyệt ('+pend.length+')'),...(pend.length?pend.map(x=>item(x,1)):[h('p',{class:'mute'},'Không có lời nhắn nào chờ duyệt.')])),h('div',{class:'card'},h('h3',{},'Đã đăng ('+ok.length+')'),...(ok.length?ok.map(x=>item(x,0)):[h('p',{class:'mute'},'Chưa có lời nhắn nào được đăng.')])))};

  const Stories=()=>{
    const pendS=stories.filter(x=>x.status==='pending'),okS=stories.filter(x=>x.status!=='pending'&&x.status!=='rejected');
    const pendC=cmts.filter(c=>!c.approved);
    return h('div',{},
      h('p',{},h('button',{class:'btn pri',type:'button',onclick:()=>edit(null)},'Thêm câu chuyện / bài B1K40')),
      pendS.length?h('div',{class:'card'},h('h3',{},'Bài viết chờ duyệt ('+pendS.length+')'),...pendS.map(x=>h('div',{class:'note'},
        h('b',{},(x.title||'Bài viết')+' ['+(x.topic||x.kind)+']'),
        h('p',{},x.text),driveLinksEl(x.drive_links,x.text),
        h('small',{},(x.author||'B1K40')+' · '+date(x.created)),
        h('div',{class:'acts'},
          h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/admin/stories/'+x.id+'/approve',{method:'POST'}),'Đã duyệt & xuất bản bài viết')},'Duyệt xuất bản'),
          h('button',{class:'btn danger sm',type:'button',onclick:()=>act(()=>api('/admin/stories/'+x.id+'/reject',{json:{reason:'Chưa phù hợp'}}),'Đã từ chối')},'Từ chối')
        )
      ))):null,
      pendC.length?h('div',{class:'card'},h('h3',{},'Bình luận chờ duyệt ('+pendC.length+')'),...pendC.map(c=>h('div',{class:'note'},
        h('p',{},c.text),h('small',{},c.author+' trên "'+(c.story_title||'Bài viết')+'" · '+date(c.created)),
        h('div',{class:'acts'},
          h('button',{class:'btn pri sm',type:'button',onclick:()=>act(()=>api('/admin/comments/'+c.id+'/approve',{method:'POST'}),'Đã duyệt bình luận')},'Duyệt'),
          h('button',{class:'btn danger sm',type:'button',onclick:()=>act(()=>api('/admin/comments/'+c.id,{method:'DELETE'}),'Đã xóa bình luận')},'Xóa')
        )
      ))):null,
      h('div',{class:'card'},h('h3',{},'Đã xuất bản ('+okS.length+')'),...(okS.length?okS.map(x=>h('div',{class:'note'},
        x.title?h('b',{},x.title+' ['+(x.topic||x.kind)+']'):null,
        h('p',{},x.text),driveLinksEl(x.drive_links,x.text),
        h('small',{},(x.kind==='quote'?'Quote':x.kind==='b1k40'?'B1K40':'Chuyện lớp')+(x.author?' · '+x.author:'')+(x.created?' · '+date(x.created):'')+(x.secret?' · Phòng kín':'')),
        h('div',{class:'acts'},h('button',{class:'btn sm',type:'button',onclick:()=>edit(x)},'Sửa'),h('button',{class:'btn danger sm',type:'button',onclick:async()=>{if(await confirmBox('Xóa mục này?'))act(()=>api('/stories/'+x.id,{method:'DELETE'}),'Đã xóa')}},'Xóa'))
      )):[h('p',{class:'empty'},'Chưa có câu chuyện nào.')]))
    );
  };

  function edit(x){const f={title:h('input',{value:x?x.title||'':'',maxLength:140}),text:h('textarea',{value:x?x.text:'',maxLength:6000}),author:h('input',{value:x?x.author||'':'',maxLength:60}),topic:h('input',{value:x?x.topic||'Chuyện lớp':'Chuyện lớp',maxLength:50}),kind:h('select',{},opt('story','Chuyện lớp',!x||x.kind==='story'),opt('b1k40','B1K40',x&&x.kind==='b1k40'),opt('quote','Quote kinh điển',x&&x.kind==='quote')),sec:h('input',{type:'checkbox',checked:!!(x&&x.secret)})};
    const mo=modal(x?'Sửa bài viết':'Thêm câu chuyện / B1K40',h('div',{},fld('Tiêu đề',f.title),fld('Nội dung',f.text),h('div',{class:'row2'},fld('Tác giả',f.author),fld('Chủ đề',f.topic)),fld('Loại',f.kind),h('label',{class:'chk'},f.sec,'Bí mật (chỉ hiện trong Phòng kín)')),[h('button',{class:'btn',type:'button',onclick:()=>mo.close()},'Hủy'),h('button',{class:'btn pri',type:'button',onclick:async()=>{if(!f.text.value.trim())return toast('Hãy nhập nội dung',1);const b={title:f.title.value.trim(),text:f.text.value.trim(),author:f.author.value,topic:f.topic.value,kind:f.kind.value,secret:f.sec.checked};mo.close();act(()=>x?api('/stories/'+x.id,{method:'PATCH',json:b}):api('/stories',{json:{...b,secret:b.secret?1:0}}),'Đã lưu')}},'Lưu')])}

  const Caps=()=>caps.length?h('div',{},...caps.map(x=>h('div',{class:'note'},
    x.subject?h('b',{},x.subject):null,
    h('p',{},x.text),driveLinksEl(x.drive_links,x.text),
    h('small',{},'Từ: '+x.name+(x.recipient?' → Gửi tới: '+x.recipient:'')+(x.created?' · Gửi ngày '+date(x.created):'')+' · Mở ngày '+fmtDateVN(x.open_at)),
    h('div',{class:'acts'},h('button',{class:'btn danger sm',type:'button',onclick:async()=>{if(await confirmBox('Xóa lá thư này?'))act(()=>api('/capsules/'+x.id,{method:'DELETE'}),'Đã xóa')}},'Xóa'))
  ))):h('p',{class:'empty'},'Chưa có lá thư nào trong hộp thời gian.');

  const wikiPend=wiki.filter(x=>x.status==='pending').length;
  const ybPend=ybPages.filter(x=>x.status==='pending').length;
  const stPend=stories.filter(x=>x.status==='pending').length+cmts.filter(c=>!c.approved).length;
  const T=[['subs','Đóng góp',subs.length,Subs],['wiki','Đề xuất Wiki',wikiPend,WikiTab],['yb','Kỷ yếu',ybPend,YearbookTab],['gb','Lưu bút',gb.filter(x=>!x.approved).length,Guest],['stories','Chuyện lớp & B1K40',stPend,Stories],['caps','Thư ('+caps.length+')',0,Caps]];
  T.forEach(([k,t,n])=>bar.append(h('button',{type:'button','data-k':k,onclick:()=>show(k)},t,n?h('span',{class:'pill'},String(n)):null)));
  const show=k=>{CTAB=k;$$('button',bar).forEach(b=>b.classList.toggle('on',b.dataset.k===k));box.replaceChildren(T.find(t=>t[0]===k)[3]())};
  root.append(bar,box);show(CTAB||(subs.length?'subs':wikiPend?'wiki':stPend?'stories':gb.some(x=>!x.approved)?'gb':'stories'));
}
/* ======================= Nhạc & Playlist ======================= */
async function Music(root){
  const [tr,chs]=await Promise.all([api('/tracks?all=1'),api('/chapters')]);head(root,'Nhạc & Playlist',h('button',{class:'btn pri',type:'button',onclick:()=>edit(null)},'Thêm bài hát'));
  let q='';const qIn=h('input',{class:'grow',placeholder:'Tìm tên bài hát hoặc nghệ sĩ…',oninput:e=>{q=e.target.value.trim().toLowerCase();draw()}});
  const card=h('div',{class:'card'});
  root.append(h('div',{class:'toolbar'},qIn),card);
  async function move(idx,dir){
    const ni=idx+dir;if(ni<0||ni>=tr.length)return;
    [tr[idx],tr[ni]]=[tr[ni],tr[idx]];
    try{await api('/admin/tracks/reorder',{method:'POST',json:{ids:tr.map(x=>x.id)}});toast('Đã lưu thứ tự playlist');draw()}catch(e){toast(e.message,1)}
  }
  function draw(){
    const list=q?tr.filter(t=>((t.title||'')+' '+(t.artist||'')).toLowerCase().includes(q)):tr;
    card.replaceChildren(list.length?h('table',{},h('thead',{},h('tr',{},h('th',{},''),h('th',{},'BÀI HÁT'),h('th',{},'TRẠNG THÁI'),h('th',{},'NGHE THỬ'),h('th',{},''))),h('tbody',{},...list.map((t,i)=>{
      const onPl=t.in_playlist!==0;
      const thumb=t.cover?U(t.cover):(t.thumb_url||'');
      return h('tr',{},
        h('td',{},thumb?h('img',{class:'thumb',src:thumb,alt:''}):h('span',{class:'thumb'})),
        h('td',{},h('b',{},t.title),h('br'),h('small',{class:'mute'},(t.artist||'')+(t.source_type?' · '+t.source_type:'')+(t.playlist_name?' · '+t.playlist_name:''))),
        h('td',{},h('button',{class:'btn sm'+(onPl?' pri':''),type:'button',onclick:async()=>{await api('/tracks/'+t.id,{method:'PATCH',json:{in_playlist:onPl?0:1}});toast(onPl?'Đã gỡ khỏi Playlist (vẫn giữ trong thư viện)':'Đã bật trên Playlist web');route()}},onPl?'Đang phát':'Chỉ thư viện')),
        h('td',{},t.audio?h('audio',{controls:true,preload:'none',src:U(t.audio)}):t.external_id&&t.source_type==='youtube'?h('a',{href:'https://www.youtube.com/watch?v='+t.external_id,target:'_blank',class:'btn sm'},'YouTube ↗'):h('small',{class:'mute'},t.link?'Link ngoài':'Chưa có nguồn')),
        h('td',{},
          !q&&i>0?h('button',{class:'btn sm',type:'button',title:'Đưa lên',onclick:()=>move(i,-1)},'↑'):null,
          !q&&i<list.length-1?h('button',{class:'btn sm',type:'button',title:'Đưa xuống',onclick:()=>move(i,1)},'↓'):null,
          h('button',{class:'btn sm',type:'button',onclick:()=>edit(t)},'Sửa'),
          h('button',{class:'btn sm danger',type:'button',onclick:async()=>{if(await confirmBox('Xóa vĩnh viễn bài "'+t.title+'"?')){await api('/tracks/'+t.id,{method:'DELETE'});toast('Đã xóa');route()}}},'Xóa')
        )
      );
    }))):h('p',{class:'empty'},tr.length?'Không tìm thấy bài hát phù hợp.':'Chưa có bài hát nào. Bạn có thể thêm trực tiếp (MP3/WAV/YouTube) hoặc duyệt bài cộng đồng gửi ở mục Nội dung & duyệt.'));
  }
  draw();
  function edit(t){const f={title:h('input',{value:t?t.title:'',maxLength:100}),artist:h('input',{value:t?t.artist||'':'',maxLength:100}),pl:h('input',{value:t?(t.playlist_name||'Nhạc của lớp'):'Nhạc của lớp',maxLength:60}),chap:h('select',{},opt('0','Không thuộc chương nào'),...chs.map(c=>opt(c.id,'Chương '+c.number+': '+c.title,t&&c.id===t.chapter_id))),link:h('input',{value:t?t.link||'':'',maxLength:300,placeholder:'https://www.youtube.com/watch?v=...'}),ord:h('input',{type:'number',min:0,value:t?t.ord||0:0}),inPl:h('input',{type:'checkbox',checked:t?(t.in_playlist!==0):true}),audio:h('input',{type:'file',accept:'audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,audio/flac,.mp3,.wav,.m4a,.aac,.ogg,.flac'}),cover:h('input',{type:'file',accept:'image/jpeg,image/png,image/webp'})},prog=h('div',{class:'prog'},h('i'));
    const mo=modal(t?'Sửa bài hát':'Thêm bài hát',h('div',{},fld('Tên bài hát',f.title),h('div',{class:'row2'},fld('Nghệ sĩ',f.artist),fld('Tên playlist',f.pl)),h('div',{class:'row2'},fld('Chương',f.chap),fld('Thứ tự (1 là đầu)',f.ord)),fld('Link YouTube / Google Drive (không bắt buộc)',f.link),h('label',{class:'chk'},f.inPl,'Hiển thị trong Playlist phát trên web'),...(t?[]:[fld('File nhạc hợp pháp (MP3, WAV, M4A, AAC, OGG, FLAC · ≤ 15 MB)',f.audio),fld('Ảnh bìa (không bắt buộc)',f.cover)]),prog),[h('button',{class:'btn',type:'button',onclick:()=>mo.close()},'Hủy'),h('button',{class:'btn pri',type:'button',onclick:async()=>{if(!f.title.value.trim())return toast('Hãy nhập tên bài hát',1);try{if(t){await api('/tracks/'+t.id,{method:'PATCH',json:{title:f.title.value.trim(),artist:f.artist.value,playlist_name:f.pl.value,link:f.link.value,ord:+f.ord.value||0,in_playlist:f.inPl.checked?1:0}})}else{const fd=new FormData();fd.set('title',f.title.value.trim());fd.set('artist',f.artist.value);fd.set('playlist_name',f.pl.value);fd.set('chapter_id',f.chap.value);fd.set('link',f.link.value);fd.set('in_playlist',f.inPl.checked?'1':'0');if(f.audio.files[0])fd.set('audio',f.audio.files[0]);if(f.cover.files[0])fd.set('cover',await shrink(f.cover.files[0],800));await upload('/tracks',fd,p=>{$('i',prog).style.width=Math.round(p*100)+'%'})}mo.close();toast('Đã lưu');route()}catch(e){toast(e.message,1)}}},'Lưu')])}
}
/* ======================= Tệp & dung lượng ======================= */
async function Files(root){
  const [fl,mem]=await Promise.all([api('/admin/files'),api('/memories')]);head(root,'Tệp & dung lượng');
  const orph=fl.files.filter(f=>f.orphan),osz=orph.reduce((a,f)=>a+f.size,0),nothumb=mem.filter(m=>!m.thumb&&!m.demo);
  const msg=h('p',{class:'mute'});
  root.append(h('div',{class:'stats'},h('div',{class:'stat'},h('b',{},mbytes(fl.total)),h('span',{},'Tổng dung lượng')),h('div',{class:'stat'},h('b',{},String(fl.files.length)),h('span',{},'Số tệp')),h('div',{class:'stat'},h('b',{},String(orph.length)),h('span',{},'Tệp thừa ('+mbytes(osz)+')')),h('div',{class:'stat'},h('b',{},String(nothumb.length)),h('span',{},'Ảnh chưa có bản thu nhỏ'))));
  const neonN=fl.neon_files||0;
  root.append(h('div',{class:'card'},h('h3',{},'Công cụ'),h('p',{class:'mute'},'Tệp thừa là ảnh, video, nhạc không còn thuộc về nội dung nào (ví dụ sau khi xóa), dọn đi để tiết kiệm dung lượng. '+(fl.b2?(neonN?'Còn '+neonN+' tệp blob trong Postgres — bấm chuyển sang Backblaze.':'Ảnh công khai đang được trình duyệt tải thẳng từ Backblaze.'):'Đặt B2_KEY_ID và B2_APPLICATION_KEY trên Render để chuyển object sang Backblaze.')),
    h('button',{class:'btn pri',type:'button',disabled:!fl.b2||!neonN,onclick:async e=>{e.target.disabled=true;let moved=0;try{for(;;){msg.textContent='Đang chuyển sang Backblaze… đã '+moved+(neonN?' / ~'+neonN:'');const r=await api('/admin/files/to-b2',{method:'POST'});moved+=r.moved||0;if(r.errors&&r.errors.length)throw new Error(r.errors[0].error||'Lỗi B2');if(!r.left)break}toast('Đã chuyển '+moved+' tệp sang Backblaze');route()}catch(x){msg.textContent=x.message;e.target.disabled=false}}},'Chuyển tệp Postgres → Backblaze'),' ',
    h('button',{class:'btn',type:'button',disabled:!orph.length,onclick:async()=>{if(await confirmBox('Xóa '+orph.length+' tệp thừa ('+mbytes(osz)+')?','Dọn')){const r=await api('/admin/files/clean',{method:'POST'});toast('Đã xóa '+r.deleted+' tệp thừa');route()}}},'Dọn tệp thừa'),' ',
    h('button',{class:'btn',type:'button',disabled:!nothumb.length,onclick:async e=>{e.target.disabled=true;let n=0;try{for(const m of nothumb){msg.textContent='Đang tạo bản thu nhỏ '+(++n)+' / '+nothumb.length+'…';const blob=await (await fetch(U(m.file))).blob(),f=await shrink(new File([blob],'a.jpg',{type:blob.type||'image/jpeg'}),640),fd=new FormData();fd.set('file',f);await upload('/memories/'+m.id+'/thumb',fd)}toast('Đã tạo xong bản thu nhỏ');route()}catch(x){msg.textContent=x.message;e.target.disabled=false}}},'Tạo ảnh thu nhỏ cho ảnh cũ'),msg));
  root.append(h('div',{class:'card'},h('h3',{},'Tất cả tệp (lớn nhất trước)'),h('table',{},h('thead',{},h('tr',{},h('th',{},''),h('th',{},'TỆP'),h('th',{},'LOẠI'),h('th',{},'DUNG LƯỢNG'),h('th',{},'ĐANG DÙNG CHO'),h('th',{},''))),h('tbody',{},...fl.files.map(f=>h('tr',{},h('td',{},f.ctype.startsWith('image/')?h('img',{class:'thumb',src:U(f.name),loading:'lazy',alt:''}):h('span',{class:'thumb'})),h('td',{},h('small',{},f.name.slice(0,12)+'…'+f.name.slice(-5)),f.secret?h('span',{class:'b lock'},' KÍN'):null),h('td',{},f.ctype.split('/')[0]==='image'?'Ảnh':f.ctype.split('/')[0]==='video'?'Video':'Nhạc'),h('td',{},mbytes(f.size)),h('td',{},f.orphan?h('b',{class:'errtxt'},'Không dùng'):f.used.map(u=>({memories:'Ảnh',members:'Thành viên',tracks:'Nhạc',submissions:'Đóng góp'}[u]||u)).join(', ')),h('td',{},f.orphan?h('button',{class:'btn sm danger',type:'button',onclick:async()=>{await api('/admin/files/'+f.name,{method:'DELETE'});toast('Đã xóa');route()}},'Xóa'):null)))))));
}
/* ======================= Cài đặt ======================= */
async function Settings(root){
  const [s,st]=await Promise.all([api('/settings'),api('/admin/stats')]);head(root,'Cài đặt');
  const f={class_name:h('input',{value:s.class_name||'',maxLength:140}),tagline:h('input',{value:s.tagline||'',maxLength:140}),grad_date:h('input',{type:'date',value:s.grad_date||''}),about:h('textarea',{value:s.about||'',maxLength:1200}),chapters_intro:h('textarea',{value:s.chapters_intro||'',maxLength:600}),stories_intro:h('textarea',{value:s.stories_intro||'',maxLength:600}),secret_note:h('input',{value:s.secret_note||'',maxLength:200}),fb1:h('input',{value:s.fb1||'',placeholder:'https://…'}),fb2:h('input',{value:s.fb2||'',placeholder:'https://…'}),accent:h('input',{value:s.accent||'',maxLength:7,placeholder:'#B3261E'})};
  const pick=h('input',{type:'color',value:/^#[0-9a-f]{6}$/i.test(s.accent||'')?s.accent:'#b3261e',oninput:e=>{f.accent.value=e.target.value}});
  root.append(h('div',{class:'card'},h('h3',{},'Văn bản & thông tin của lớp'),h('div',{class:'row2'},fld('Tên lớp',f.class_name),fld('Ngày ra trường',f.grad_date)),fld('Khẩu hiệu (hiện ở trang chủ & Về B1K40)',f.tagline),fld('Đoạn giới thiệu (trang Về B1K40, để trống sẽ ẩn)',f.about),fld('Lời mở trang Các chương (để trống sẽ ẩn)',f.chapters_intro),fld('Lời mở trang Chuyện lớp (để trống sẽ ẩn)',f.stories_intro),fld('Ghi chú trang Phòng kín (để trống sẽ ẩn)',f.secret_note),h('div',{class:'row2'},fld('Link Facebook 1',f.fb1),fld('Link Facebook 2',f.fb2)),fld('Màu chủ đạo của web (khớp màu logo lớp)',h('div',{class:'toolbar'},pick,f.accent),'Dạng #RRGGBB, để trống để dùng đỏ phượng mặc định'),h('button',{class:'btn pri',type:'button',onclick:async()=>{try{await api('/settings',{json:Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.value]))});toast('Đã lưu văn bản của lớp')}catch(e){toast(e.message,1)}}},'Lưu')));
  const gcid=h('input',{maxLength:200,value:st.google_client_id||'',placeholder:'xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com'});
  root.append(h('div',{class:'card'},h('h3',{},'Đăng nhập Google (Trang Gửi ảnh tự do /upload/)'),h('p',{class:'mute'},'Dán OAuth 2.0 Web Client ID từ Google Cloud Console để bật nút Đăng nhập bằng Google trên trang /upload/. Ảnh gửi lên sẽ tự động vào mục Nội dung & duyệt → Đóng góp.'),fld('Google Client ID',gcid),h('button',{class:'btn pri',type:'button',onclick:async()=>{try{await api('/admin/google-client-id',{json:{client_id:gcid.value}});toast(gcid.value.trim()?'Đã lưu Google Client ID':'Đã tắt đăng nhập Google');route()}catch(e){toast(e.message,1)}}},'Lưu Google Client ID')));
  const ytk=h('input',{maxLength:120,type:'password',placeholder:st.has_youtube_key?'Đã cấu hình (nhập mới để đổi, để trống để tắt)':'AIzaSy… (YouTube Data API v3 Key)'});
  root.append(h('div',{class:'card'},h('h3',{},'Tìm kiếm nhạc YouTube (YouTube Data API v3)'),h('p',{class:'mute'},'Cấu hình API Key để thành viên gõ tên bài hát và tìm trực tiếp trên YouTube ở trang /upload/. Nếu chưa cấu hình, thành viên vẫn dán link YouTube trực tiếp được. '+(st.has_youtube_key?'Trạng thái: Đã bật.':'Trạng thái: Chưa cấu hình.')),fld('YouTube API Key',ytk),h('button',{class:'btn pri',type:'button',onclick:async()=>{try{await api('/admin/youtube-api-key',{json:{api_key:ytk.value}});toast(ytk.value.trim()?'Đã lưu YouTube API Key':'Đã tắt tìm kiếm YouTube');route()}catch(e){toast(e.message,1)}}},'Lưu YouTube API Key')));
  const code=h('input',{maxLength:100,placeholder:st.has_code?'Nhập mã mới để đổi, để trống để tắt':'Ít nhất 4 ký tự'});
  root.append(h('div',{class:'card'},h('h3',{},'Mã lớp'),h('p',{class:'mute'},'Mã dùng chung cho cả lớp: mở Phòng kín (nội dung bí mật) và cho phép thành viên gửi ảnh, câu chuyện ở trang Đóng góp. '+(st.has_code?'Hiện đã có mã.':'Hiện chưa có mã nên các tính năng này chưa dùng được.')),fld('Mã lớp',code),h('button',{class:'btn pri',type:'button',onclick:async()=>{try{await api('/member-code',{json:{code:code.value}});toast(code.value?'Đã đặt mã lớp':'Đã tắt mã lớp');route()}catch(e){toast(e.message,1)}}},'Lưu mã lớp')));
  const pw={o:h('input',{type:'password',autocomplete:'current-password'}),n:h('input',{type:'password',autocomplete:'new-password'}),c:h('input',{type:'password',autocomplete:'new-password'})};
  root.append(h('div',{class:'card'},h('h3',{},'Đổi mật khẩu quản trị'),fld('Mật khẩu hiện tại',pw.o),h('div',{class:'row2'},fld('Mật khẩu mới (ít nhất 8 ký tự)',pw.n),fld('Nhập lại mật khẩu mới',pw.c)),h('button',{class:'btn pri',type:'button',onclick:async()=>{if(pw.n.value!==pw.c.value)return toast('Hai mật khẩu mới chưa khớp',1);try{await api('/admin/password',{json:{old:pw.o.value,new:pw.n.value}});toast('Đã đổi mật khẩu');pw.o.value=pw.n.value=pw.c.value=''}catch(e){toast(e.message,1)}}},'Đổi mật khẩu')));
  root.append(h('div',{class:'card'},h('h3',{},'Sao lưu'),h('p',{class:'mute'},'Một file .zip gồm toàn bộ dữ liệu, ảnh, video, nhạc và mã lớp. Khôi phục bằng restore_backup.py. Giữ file ở nơi an toàn.'),h('button',{class:'btn',type:'button',onclick:backup},'Tải bản sao lưu')));
}
/* ======================= Visual Media CMS ======================= */
async function Visual(root){
  if(window.B1VisualCMS)window.B1VisualCMS(root,{h,api,upload,U,toast,confirmBox,modal});
  else root.replaceChildren(h('p',{class:'empty'},'Không tải được module Biên tập trực quan.'));
}
/* ======================= Khung trang, đăng nhập ======================= */
const NAV=[['dash','Tổng quan'],['visual','Biên tập trực quan'],['photos','Ảnh & video'],['people','Thành viên'],['chapters','Chương'],['content','Nội dung & duyệt'],['music','Nhạc'],['files','Tệp & dung lượng'],['settings','Cài đặt']];
const PAGES={dash:Dash,visual:Visual,photos:Photos,people:People,chapters:Chapters,content:Content,music:Music,files:Files,settings:Settings};
function logout(){try{localStorage.removeItem('adm-token')}catch(e){}TOKEN='';fetch(API+'/api/logout',{method:'POST',headers:{'X-Requested-With':'fetch'},credentials:API?'include':'same-origin'}).catch(()=>{});showLogin()}
function showLogin(msg){let err;const form=h('form',{onsubmit:async e=>{e.preventDefault();try{const r=await api('/login',{json:{username:form.u.value,password:form.p.value}});TOKEN=r.token||'';try{localStorage.setItem('adm-token',TOKEN)}catch(x){}boot()}catch(x){err.textContent=x.message}}},h('h1',{},'Quản trị'),h('p',{},'Kỷ yếu điện tử'),fld('Tên đăng nhập',h('input',{name:'u',value:'admin',autocomplete:'username',required:true})),fld('Mật khẩu',h('input',{name:'p',type:'password',autocomplete:'current-password',required:true})),h('button',{class:'btn pri',type:'submit'},'Đăng nhập'),err=h('p',{class:'errtxt'},msg||''));$('#app').replaceChildren(h('div',{class:'login'},form))}
function shell(){const nav=NAV.map(([k,t])=>{const n=k==='content'?(STATS.guest_pending||0)+(STATS.subs||0):0;return h('a',{href:'#/'+k,'data-k':k,onclick:()=>{if(location.hash==='#/'+k)route()}},t,n?h('span',{class:'pill'},String(n)):null)});
  $('#app').replaceChildren(h('div',{class:'app'},h('aside',{class:'side'},h('h1',{},'Quản trị',h('small',{},'KỶ YẾU ĐIỆN TỬ')),...nav,h('span',{class:'sp'}),h('a',{href:'/',class:'small',target:'_blank'},'Xem trang web'),h('a',{href:'#',class:'small',onclick:e=>{e.preventDefault();logout()}},'Đăng xuất')),h('main',{id:'main'})));window.onhashchange=route}
async function route(){const k=(location.hash.replace(/^#\/?/,'')||'dash').split('/')[0],P=PAGES[k]||Dash;$$('.side a[data-k]').forEach(a=>a.classList.toggle('on',a.dataset.k===k));const main=$('#main');main.replaceChildren(h('p',{class:'empty'},'Đang tải…'));try{const root=h('div');await P(root);main.replaceChildren(root)}catch(e){main.replaceChildren(h('p',{class:'empty'},e.message))}}
async function boot(){try{const me=await api('/me');if(!me||!me.admin)return showLogin();STATS=await api('/admin/stats')}catch(e){return showLogin()}shell();route()}
boot();
})();
