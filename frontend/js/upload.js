'use strict';
(()=>{
const isLocal=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API=isLocal?'':(window.API_BASE||'').replace(/\/$/,'');
const $=s=>document.querySelector(s);
const STORE_KEY='b1-google-token';

const gate=$('#up-gate'),
      workspace=$('#up-workspace'),
      gbtn=$('#up-gbtn'),
      noCid=$('#up-no-cid'),
      authMsg=$('#up-auth-msg'),
      avatarEl=$('#up-avatar'),
      nameEl=$('#up-user-name'),
      emailEl=$('#up-user-email'),
      logoutBtn=$('#up-logout'),
      form=$('#up-form'),
      fileInput=$('#up-file'),
      dropZone=$('#up-drop'),
      queueEl=$('#up-queue'),
      progWrap=$('#up-prog'),
      progBar=$('#up-prog-bar'),
      submitBtn=$('#up-submit'),
      msgEl=$('#up-msg'),
      mineSec=$('#up-mine-sec'),
      mineGrid=$('#up-mine-grid');

if(!gate||!form)return;

let gToken='';
try{gToken=localStorage.getItem(STORE_KEY)||''}catch(e){}
let queue=[]; // [{id, file, url, caption}]
let seq=0;
let gsiRendered=false;

function saveToken(t){
  gToken=t||'';
  try{
    if(gToken)localStorage.setItem(STORE_KEY,gToken);
    else localStorage.removeItem(STORE_KEY);
  }catch(e){}
}

function hdrs(extra){
  const h={'X-Requested-With':'fetch',...(extra||{})};
  if(gToken)h['X-Google-Token']=gToken;
  return h;
}

async function apiJson(path,opt={}){
  const r=await fetch(API+'/api'+path,{
    method:opt.method||'GET',
    headers:hdrs(opt.json?{'Content-Type':'application/json'}:{}),
    body:opt.json?JSON.stringify(opt.json):opt.body,
    credentials:API?'include':'same-origin'
  });
  let d=null;
  try{d=await r.json()}catch(e){}
  if(!r.ok)throw new Error((d&&d.detail)||('Lỗi '+r.status));
  return d;
}

function imgUrl(name){
  if(!name)return '';
  const base=(API||'')+'/uploads/'+encodeURIComponent(name);
  return base;
}

function fmtDate(ts){
  if(!ts)return '';
  try{return new Date(ts*1000).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}
}

// Tạo ảnh thu nhỏ 640px ở client (giảm tải cho admin & lưu kho nhanh)
function makeThumb(file){
  return new Promise(resolve=>{
    const url=URL.createObjectURL(file);
    const img=new Image();
    img.onload=()=>{
      URL.revokeObjectURL(url);
      const max=640;
      let w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h){resolve(null);return}
      if(w>max||h>max){
        if(w>=h){h=Math.round(h*max/w);w=max}
        else{w=Math.round(w*max/h);h=max}
      }
      const c=document.createElement('canvas');
      c.width=w;c.height=h;
      const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0,w,h);
      c.toBlob(b=>{
        if(!b){resolve(null);return}
        resolve(new File([b],'thumb.jpg',{type:'image/jpeg'}));
      },'image/jpeg',0.82);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);resolve(null)};
    img.src=url;
  });
}

function renderQueue(){
  queueEl.innerHTML='';
  if(!queue.length){
    queueEl.hidden=true;
    submitBtn.disabled=true;
    return;
  }
  queueEl.hidden=false;
  submitBtn.disabled=false;
  queue.forEach(item=>{
    const row=document.createElement('div');
    row.className='up-q-item';

    const img=document.createElement('img');
    img.className='up-q-thumb';
    img.src=item.url;
    img.alt=item.file.name;

    const body=document.createElement('div');
    body.className='up-q-body';

    const meta=document.createElement('div');
    meta.className='up-q-meta';
    const mb=(item.file.size/(1024*1024)).toFixed(2);
    meta.textContent=`${item.file.name} (${mb} MB)`;

    const inp=document.createElement('input');
    inp.type='text';
    inp.maxLength=300;
    inp.placeholder='Chú thích cho ảnh này (không bắt buộc)';
    inp.value=item.caption;
    inp.setAttribute('aria-label','Chú thích cho '+item.file.name);
    inp.addEventListener('input',()=>{item.caption=inp.value});

    const rm=document.createElement('button');
    rm.type='button';
    rm.className='link-pen up-q-rm';
    rm.textContent='Bỏ ảnh';
    rm.addEventListener('click',()=>{
      URL.revokeObjectURL(item.url);
      queue=queue.filter(x=>x.id!==item.id);
      renderQueue();
    });

    body.append(meta,inp,rm);
    row.append(img,body);
    queueEl.append(row);
  });
}

function addFiles(fileList){
  msgEl.textContent='';
  const okTypes=['image/jpeg','image/png','image/webp'];
  let skipped=0;
  for(const f of Array.from(fileList||[])){
    if(!okTypes.includes(f.type)||f.size>6*1024*1024){
      skipped++;continue;
    }
    queue.push({id:++seq,file:f,url:URL.createObjectURL(f),caption:''});
  }
  if(skipped){
    msgEl.textContent=`Đã bỏ qua ${skipped} tệp không phải JPG/PNG/WebP hoặc lớn hơn 6 MB.`;
  }
  fileInput.value='';
  renderQueue();
}

dropZone.addEventListener('click',()=>fileInput.click());
dropZone.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();fileInput.click()}
});
fileInput.addEventListener('change',()=>addFiles(fileInput.files));
['dragenter','dragover'].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.add('is-over')}));
['dragleave','drop'].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.remove('is-over')}));
dropZone.addEventListener('drop',e=>{
  e.preventDefault();
  dropZone.classList.remove('is-over');
  if(e.dataTransfer&&e.dataTransfer.files)addFiles(e.dataTransfer.files);
});

async function loadMine(){
  try{
    const list=await apiJson('/open-upload/mine');
    mineGrid.innerHTML='';
    if(!list||!list.length){mineSec.hidden=true;return}
    mineSec.hidden=false;
    for(const item of list){
      const card=document.createElement('figure');
      card.className='up-mine-card';
      const img=document.createElement('img');
      img.alt=item.caption||'Ảnh đã gửi';
      img.loading='lazy';
      // Tải ảnh bằng fetch kèm X-Google-Token nếu khác origin (vì <img> không gửi header tùy chỉnh)
      const u=imgUrl(item.thumb||item.file);
      if(gToken){
        fetch(u,{headers:hdrs(),credentials:API?'include':'same-origin'})
          .then(r=>r.ok?r.blob():null)
          .then(b=>{if(b)img.src=URL.createObjectURL(b)})
          .catch(()=>{});
      }else{
        img.src=u;
      }
      const cap=document.createElement('figcaption');
      const p=document.createElement('p');
      p.textContent=item.caption||'Không có chú thích';
      const sm=document.createElement('small');
      sm.textContent=fmtDate(item.created)+' · Chờ quản trị viên sử dụng';
      cap.append(p,sm);
      card.append(img,cap);
      mineGrid.append(card);
    }
  }catch(e){
    mineSec.hidden=true;
  }
}

function showSignedIn(user){
  gate.hidden=true;
  workspace.hidden=false;
  nameEl.textContent=user.name||user.email;
  emailEl.textContent=user.email||'';
  if(user.picture){
    avatarEl.src=user.picture;
    avatarEl.alt=user.name||'';
    avatarEl.hidden=false;
  }else{
    avatarEl.hidden=true;
  }
  loadMine();
}

function showSignedOut(clientId){
  workspace.hidden=true;
  gate.hidden=false;
  if(!clientId){
    noCid.hidden=false;
    gbtn.innerHTML='';
    return;
  }
  noCid.hidden=true;
  renderGsiButton(clientId);
}

function renderGsiButton(clientId){
  if(gsiRendered)return;
  let tries=0;
  const tryInit=()=>{
    if(window.google&&window.google.accounts&&window.google.accounts.id){
      gsiRendered=true;
      window.google.accounts.id.initialize({
        client_id:clientId,
        callback:async resp=>{
          authMsg.textContent='Đang xác thực tài khoản Google…';
          try{
            const r=await apiJson('/auth/google',{method:'POST',json:{credential:resp.credential}});
            saveToken(r.token||'');
            authMsg.textContent='';
            showSignedIn(r.user);
          }catch(e){
            authMsg.textContent=e.message||'Đăng nhập Google thất bại.';
          }
        }
      });
      gbtn.innerHTML='';
      window.google.accounts.id.renderButton(gbtn,{
        theme:'outline',
        size:'large',
        text:'signin_with',
        shape:'rectangular',
        locale:'vi',
        width:280
      });
    }else if(++tries<40){
      setTimeout(tryInit,150);
    }else{
      authMsg.textContent='Không tải được nút đăng nhập Google. Vui lòng tắt trình chặn script hoặc tải lại trang.';
    }
  };
  tryInit();
}

logoutBtn.addEventListener('click',async()=>{
  try{await apiJson('/auth/google/logout',{method:'POST'})}catch(e){}
  saveToken('');
  queue.forEach(x=>URL.revokeObjectURL(x.url));
  queue=[];
  renderQueue();
  gsiRendered=false;
  boot();
});

form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!queue.length)return;
  submitBtn.disabled=true;
  progWrap.hidden=false;
  progBar.style.width='0%';
  msgEl.textContent='Đang chuẩn bị tải ảnh…';

  let okCount=0,failCount=0;
  const total=queue.length;
  const remaining=[];

  for(let i=0;i<total;i++){
    const item=queue[i];
    msgEl.textContent=`Đang gửi ảnh ${i+1}/${total}…`;
    try{
      const thumb=await makeThumb(item.file);
      const fd=new FormData();
      fd.set('file',item.file);
      if(thumb)fd.set('thumb',thumb);
      fd.set('caption',item.caption.trim());
      await apiJson('/open-upload',{method:'POST',body:fd});
      okCount++;
      URL.revokeObjectURL(item.url);
    }catch(err){
      failCount++;
      remaining.push(item);
      if(String(err.message||'').includes('401')||String(err.message||'').includes('Google')){
        msgEl.textContent=err.message;
        break;
      }
    }
    progBar.style.width=Math.round(((i+1)/total)*100)+'%';
  }

  queue=remaining;
  renderQueue();
  setTimeout(()=>{progWrap.hidden=true;progBar.style.width='0%'},600);

  if(okCount&&!failCount){
    msgEl.textContent=`Đã gửi thành công ${okCount} ảnh vào kho lưu trữ! Cảm ơn bạn.`;
  }else if(okCount&&failCount){
    msgEl.textContent=`Đã gửi ${okCount} ảnh, còn ${failCount} ảnh lỗi — bạn có thể bấm gửi lại.`;
  }else{
    msgEl.textContent='Không gửi được ảnh. Vui lòng thử lại.';
  }
  loadMine();
});

async function boot(){
  authMsg.textContent='';
  try{
    const info=await apiJson('/auth/google/me');
    const cid=info.client_id||window.GOOGLE_CLIENT_ID||'';
    if(info.signed_in&&info.user){
      showSignedIn(info.user);
    }else{
      showSignedOut(cid);
    }
  }catch(e){
    const cid=window.GOOGLE_CLIENT_ID||'';
    showSignedOut(cid);
    authMsg.textContent='Không kết nối được máy chủ xác thực.';
  }
}

boot();
})();
