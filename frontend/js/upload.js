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
      retryBtn=$('#up-retry'),
      msgEl=$('#up-msg'),
      mineSec=$('#up-mine-sec'),
      mineGrid=$('#up-mine-grid');

if(!gate||!form)return;

let gToken='';
try{gToken=localStorage.getItem(STORE_KEY)||''}catch(e){}
let queue=[]; // [{id, kind, file, workingFile, url, thumbBlob, thumbUrl, duration, width, height, preset, caption, status, statusText, pct, bytesDone, bytesTotal, uploadId, offset}]
let seq=0;
let gsiRendered=false;
let vtPromise=null;

function loadVideoTools(){
  if(window.B1VideoTools)return Promise.resolve(window.B1VideoTools);
  if(vtPromise)return vtPromise;
  vtPromise=new Promise((resolve,reject)=>{
    const sc=document.createElement('script');
    sc.src='/js/video-tools.js';
    sc.onload=()=>resolve(window.B1VideoTools);
    sc.onerror=()=>reject(new Error('Không tải được bộ xử lý video.'));
    document.head.append(sc);
  });
  return vtPromise;
}

function fmtBytes(b){
  if(b>=1024*1024)return (b/(1024*1024)).toFixed(2)+' MB';
  if(b>=1024)return Math.round(b/1024)+' KB';
  return b+' B';
}
function fmtDur(sec){
  const s=Math.max(0,Math.round(Number(sec)||0));
  const m=Math.floor(s/60),r=s%60;
  return m+':'+(r<10?'0':'')+r;
}
function fmtDate(ts){
  if(!ts)return '';
  try{return new Date(ts*1000).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}
}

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
function friendlyErr(status,detail,path){
  if(status===401)return 'Phiên đăng nhập Google đã hết hạn — hãy bấm Đăng xuất rồi đăng nhập lại.';
  if(status===403)return 'Yêu cầu bị chặn quyền truy cập (403). Vui lòng tải lại trang.';
  if(status===404){
    if(String(path||'').includes('open-upload/init'))return 'Máy chủ chưa cập nhật API tải video phân mảnh (/api/open-upload/init trả về 404). Hãy redeploy backend lên Render.';
    return detail||'Phiên tải lên không còn tồn tại (404) — hãy bấm "Thử lại mục lỗi".';
  }
  if(status===413)return detail||'Tệp vượt quá giới hạn dung lượng cho phép — hãy chọn chế độ nén nhỏ hơn.';
  if(status===429)return 'Bạn gửi quá nhiều tệp trong thời gian ngắn. Chờ vài phút rồi thử lại.';
  if(status>=500)return 'Máy chủ lưu trữ tạm thời gặp sự cố ('+status+'). Hãy bấm "Thử lại mục lỗi".';
  if(!status)return 'Mất kết nối mạng hoặc máy chủ đang khởi động lại — bấm "Thử lại mục lỗi" để tiếp tục.';
  return detail||('Lỗi tải lên ('+status+')');
}
async function apiJson(path,opt={}){
  let r;
  try{
    r=await fetch(API+'/api'+path,{
      method:opt.method||'GET',
      headers:hdrs(opt.json?{'Content-Type':'application/json'}:{}),
      body:opt.json?JSON.stringify(opt.json):opt.body,
      credentials:API?'include':'same-origin'
    });
  }catch(netErr){
    console.error('[B1Upload] Network error:',{path,error:String(netErr)});
    const e=new Error(friendlyErr(0,'',path));e.status=0;throw e;
  }
  let d=null;
  try{d=await r.json()}catch(e){}
  if(!r.ok){
    const rawDetail=(d&&typeof d.detail==='string')?d.detail:'';
    console.error('[B1Upload] HTTP error:',{path,status:r.status,detail:d});
    const e=new Error(friendlyErr(r.status,rawDetail,path));
    e.status=r.status;e.rawDetail=rawDetail;
    throw e;
  }
  return d;
}
function mediaUrl(name){
  if(!name)return '';
  if(/^https?:\/\//.test(name))return name;
  return (API||'')+'/uploads/'+encodeURIComponent(name);
}

function makeImgThumb(file){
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
      const c=document.createElement('canvas');c.width=w;c.height=h;
      c.getContext('2d').drawImage(img,0,0,w,h);
      c.toBlob(b=>resolve(b?new File([b],'thumb.jpg',{type:'image/jpeg'}):null),'image/jpeg',0.82);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);resolve(null)};
    img.src=url;
  });
}

function renderQueue(){
  queueEl.innerHTML='';
  const pending=queue.filter(x=>x.status!=='done');
  const failed=queue.filter(x=>x.status==='error');
  if(!queue.length){
    queueEl.hidden=true;
    submitBtn.disabled=true;
    retryBtn.hidden=true;
    return;
  }
  queueEl.hidden=false;
  submitBtn.disabled=pending.length===0;
  retryBtn.hidden=failed.length===0;

  queue.forEach(item=>{
    const row=document.createElement('div');
    row.className='up-q-item is-'+item.status;

    const thumbBox=document.createElement('div');
    thumbBox.className='up-q-thumb-box';
    const img=document.createElement('img');
    img.className='up-q-thumb';
    img.src=item.thumbUrl||item.url||'';
    img.alt=item.file.name;
    thumbBox.append(img);
    if(item.kind==='video'){
      const badge=document.createElement('span');
      badge.className='up-q-vbadge';
      badge.textContent='▶ '+(item.duration?fmtDur(item.duration):'VIDEO');
      thumbBox.append(badge);
    }

    const body=document.createElement('div');
    body.className='up-q-body';

    const meta=document.createElement('div');
    meta.className='up-q-meta';
    const dimTxt=(item.width&&item.height)?` · ${item.width}×${item.height}`:'';
    const sizeTxt=item.compressedSize
      ? `${fmtBytes(item.file.size)} → ${fmtBytes(item.compressedSize)}`
      : fmtBytes(item.file.size);
    meta.textContent=`${item.file.name} (${sizeTxt}${dimTxt})`;

    const inp=document.createElement('input');
    inp.type='text';inp.maxLength=300;
    inp.placeholder='Chú thích (không bắt buộc)';
    inp.value=item.caption;
    inp.disabled=item.status==='uploading'||item.status==='compressing'||item.status==='done';
    inp.setAttribute('aria-label','Chú thích cho '+item.file.name);
    inp.addEventListener('input',()=>{item.caption=inp.value});

    const controls=document.createElement('div');
    controls.className='up-q-ctrls';

    if(item.kind==='video'&&item.status!=='done'){
      const sel=document.createElement('select');
      sel.className='up-q-preset';
      sel.disabled=item.status==='uploading'||item.status==='compressing';
      sel.setAttribute('aria-label','Chất lượng nén video');
      [
        ['original','Giữ bản gốc'],
        ['high','Nén High Quality (1080p)'],
        ['balanced','Nén Balanced (720p)'],
        ['small','Nén Smaller File (480p)']
      ].forEach(([val,lbl])=>{
        const o=document.createElement('option');o.value=val;o.textContent=lbl;
        if(item.preset===val)o.selected=true;
        sel.append(o);
      });
      sel.addEventListener('change',()=>{item.preset=sel.value;item.workingFile=null;item.compressedSize=0;renderQueue()});
      controls.append(sel);
    }

    const stEl=document.createElement('span');
    stEl.className='up-q-status';
    if(item.status==='compressing')stEl.textContent=`Đang nén ${item.pct||0}%…`;
    else if(item.status==='uploading'){
      const rem=Math.max(0,(item.bytesTotal||0)-(item.bytesDone||0));
      stEl.textContent=`Đang tải ${item.pct||0}% (${fmtBytes(item.bytesDone||0)} / còn ${fmtBytes(rem)})`;
    }else if(item.status==='done')stEl.textContent=item.statusText||'Hoàn thành';
    else if(item.status==='error')stEl.textContent='Lỗi: '+(item.statusText||'Thử lại');
    else stEl.textContent=item.statusText||'Sẵn sàng';
    controls.append(stEl);

    if(item.status!=='uploading'&&item.status!=='compressing'){
      const rm=document.createElement('button');
      rm.type='button';rm.className='link-pen up-q-rm';
      rm.textContent='Bỏ';
      rm.addEventListener('click',()=>{
        if(item.url)URL.revokeObjectURL(item.url);
        if(item.thumbUrl&&item.thumbUrl!==item.url)URL.revokeObjectURL(item.thumbUrl);
        queue=queue.filter(x=>x.id!==item.id);
        renderQueue();
      });
      controls.append(rm);
    }

    body.append(meta,inp,controls);
    if(item.status==='uploading'||item.status==='compressing'){
      const bar=document.createElement('div');bar.className='up-q-bar';
      const fill=document.createElement('b');fill.style.width=(item.pct||0)+'%';
      bar.append(fill);
      body.append(bar);
    }

    row.append(thumbBox,body);
    queueEl.append(row);
  });
}

async function addFiles(fileList){
  msgEl.textContent='';
  const imgTypes=['image/jpeg','image/png','image/webp'];
  const vidTypes=['video/mp4','video/quicktime','video/webm'];
  let skipped=0;
  for(const f of Array.from(fileList||[])){
    const isImg=imgTypes.includes(f.type)||/\.(jpe?g|png|webp)$/i.test(f.name);
    const isVid=vidTypes.includes(f.type)||/\.(mp4|mov|webm)$/i.test(f.name);
    if(!isImg&&!isVid){skipped++;continue}
    if(isImg&&f.size>6*1024*1024){skipped++;continue}
    if(isVid&&f.size>200*1024*1024){skipped++;continue}
    const item={
      id:++seq,
      kind:isVid?'video':'photo',
      file:f,
      workingFile:null,
      url:isImg?URL.createObjectURL(f):'',
      thumbBlob:null,
      thumbUrl:'',
      duration:0,width:0,height:0,
      preset:isVid&&(f.size>18*1024*1024)?'balanced':'original',
      caption:'',
      status:'ready',
      statusText:isVid?'Đang đọc metadata video…':'Sẵn sàng',
      pct:0,bytesDone:0,bytesTotal:f.size,
      uploadId:'',offset:0,compressedSize:0
    };
    queue.push(item);
    renderQueue();
    if(isVid){
      try{
        const vt=await loadVideoTools();
        const info=await vt.probeVideo(f);
        item.duration=info.duration;
        item.width=info.width;
        item.height=info.height;
        item.thumbBlob=info.thumbBlob;
        item.thumbUrl=info.thumbUrl;
        item.statusText='Sẵn sàng';
      }catch(err){
        item.statusText='Không tạo được ảnh xem trước (vẫn gửi được)';
      }
      renderQueue();
    }
  }
  if(skipped){
    msgEl.textContent=`Đã bỏ qua ${skipped} tệp không hỗ trợ hoặc vượt giới hạn dung lượng.`;
  }
  fileInput.value='';
  renderQueue();
}

dropZone.addEventListener('click',()=>fileInput.click());
dropZone.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fileInput.click()}});
fileInput.addEventListener('change',()=>addFiles(fileInput.files));
['dragenter','dragover'].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.add('is-over')}));
['dragleave','drop'].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.remove('is-over')}));
dropZone.addEventListener('drop',e=>{e.preventDefault();dropZone.classList.remove('is-over');if(e.dataTransfer&&e.dataTransfer.files)addFiles(e.dataTransfer.files)});

// Upload phân mảnh resumable (giữ offset nếu lỗi tạm thời, thử lại chunk tự động)
async function uploadItemChunked(item){
  const vt=await loadVideoTools();
  let sendFile=item.workingFile||item.file;

  if(item.kind==='video'&&item.preset!=='original'&&!item.workingFile){
    item.status='compressing';item.pct=0;renderQueue();
    const res=await vt.compressVideo(item.file,item.preset,p=>{item.pct=p;renderQueue()});
    sendFile=res.file;
    item.workingFile=sendFile;
    if(res.compressed)item.compressedSize=res.after;
    else if(res.reason)item.statusText=res.reason;
  }

  item.status='uploading';
  item.bytesTotal=sendFile.size;
  item.pct=item.offset?Math.round((item.offset/sendFile.size)*100):0;
  renderQueue();

  const hash=await vt.sha256File(sendFile);
  let chunkSize=2*1024*1024;
  if(!item.uploadId){
    let init;
    try{
      init=await apiJson('/open-upload/init',{
        method:'POST',
        json:{kind:item.kind,filename:sendFile.name,total_size:sendFile.size,media_hash:hash}
      });
    }catch(initErr){
      // Fallback sang POST /api/open-upload cho ảnh nếu backend chưa có endpoint /init (404)
      if(initErr&&initErr.status===404&&item.kind==='photo'){
        const thumbFile=await makeImgThumb(sendFile);
        const fd=new FormData();
        fd.set('file',sendFile);
        if(thumbFile)fd.set('thumb',thumbFile);
        fd.set('caption',item.caption.trim());
        await apiJson('/open-upload',{method:'POST',body:fd});
        item.status='done';item.statusText='Đã lưu ảnh vào kho';item.pct=100;renderQueue();
        return;
      }
      throw initErr;
    }
    if(init.duplicate){
      item.status='done';item.statusText='Tệp đã có trong kho trước đó';item.pct=100;renderQueue();
      return;
    }
    item.uploadId=init.upload_id;
    chunkSize=init.chunk_size||chunkSize;
    item.offset=0;
  }

  while(item.offset<sendFile.size){
    const end=Math.min(sendFile.size,item.offset+chunkSize);
    const slice=sendFile.slice(item.offset,end);
    const fd=new FormData();
    fd.set('upload_id',item.uploadId);
    fd.set('offset',String(item.offset));
    fd.set('chunk',slice,'chunk.bin');
    let ok=false,lastErr=null;
    for(let attempt=0;attempt<3;attempt++){
      try{
        await apiJson('/open-upload/chunk',{method:'POST',body:fd});
        ok=true;break;
      }catch(err){
        lastErr=err;
        if(err&&err.status===404){item.uploadId='';item.offset=0;throw err}
        await new Promise(r=>setTimeout(r,600*(attempt+1)));
      }
    }
    if(!ok)throw lastErr||new Error('Mất kết nối khi tải mảnh dữ liệu.');
    item.offset=end;
    item.bytesDone=end;
    item.pct=Math.round((end/sendFile.size)*100);
    renderQueue();
  }

  let thumbFile=null;
  if(item.kind==='video'&&item.thumbBlob){
    thumbFile=new File([item.thumbBlob],'vthumb.jpg',{type:'image/jpeg'});
  }else if(item.kind==='photo'){
    thumbFile=await makeImgThumb(sendFile);
  }
  const doneFd=new FormData();
  doneFd.set('upload_id',item.uploadId);
  doneFd.set('caption',item.caption.trim());
  doneFd.set('duration',String(item.duration||0));
  if(thumbFile)doneFd.set('thumb',thumbFile);
  await apiJson('/open-upload/complete',{method:'POST',body:doneFd});
  item.status='done';
  item.statusText='Đã lưu vào kho thành công';
  item.pct=100;
  item.uploadId='';
  renderQueue();
}

async function runUploads(onlyFailed){
  const list=queue.filter(x=>onlyFailed?x.status==='error':x.status!=='done');
  if(!list.length)return;
  submitBtn.disabled=true;
  retryBtn.hidden=true;
  progWrap.hidden=false;
  progBar.style.width='0%';

  let okCount=0,failCount=0;
  for(let i=0;i<list.length;i++){
    const item=list[i];
    msgEl.textContent=`Đang xử lý mục ${i+1}/${list.length}: ${item.file.name}…`;
    try{
      await uploadItemChunked(item);
      okCount++;
    }catch(err){
      failCount++;
      item.status='error';
      item.statusText=err.message||'Gửi thất bại';
      renderQueue();
    }
    progBar.style.width=Math.round(((i+1)/list.length)*100)+'%';
  }
  setTimeout(()=>{progWrap.hidden=true;progBar.style.width='0%'},600);
  if(okCount&&!failCount){
    msgEl.textContent=`Đã gửi thành công ${okCount} tệp vào kho lưu trữ! Cảm ơn bạn.`;
  }else if(okCount&&failCount){
    msgEl.textContent=`Đã gửi ${okCount} tệp, còn ${failCount} tệp lỗi — bấm "Thử lại mục lỗi" để tiếp tục.`;
  }else{
    msgEl.textContent='Có lỗi khi gửi tệp. Bấm "Thử lại mục lỗi" để tiếp tục từ điểm dừng.';
  }
  renderQueue();
  loadMine();
}

form.addEventListener('submit',e=>{e.preventDefault();runUploads(false)});
retryBtn.addEventListener('click',()=>runUploads(true));

async function loadMine(){
  try{
    const list=await apiJson('/open-upload/mine');
    mineGrid.innerHTML='';
    if(!list||!list.length){mineSec.hidden=true;return}
    mineSec.hidden=false;
    for(const item of list){
      const card=document.createElement('figure');
      card.className='up-mine-card';
      const wrap=document.createElement('div');
      wrap.className='up-mine-media';
      const img=document.createElement('img');
      img.alt=item.caption||(item.kind==='video'?'Video đã gửi':'Ảnh đã gửi');
      img.loading='lazy';
      const srcRef=item.thumb_url||item.thumb||item.file||item.storage_url;
      const u=mediaUrl(srcRef);
      if(u&&gToken&&!(/^https?:\/\//.test(srcRef))){
        fetch(u,{headers:hdrs(),credentials:API?'include':'same-origin'})
          .then(r=>r.ok?r.blob():null)
          .then(b=>{if(b)img.src=URL.createObjectURL(b)})
          .catch(()=>{});
      }else if(u){
        img.src=u;
      }
      wrap.append(img);
      if(item.kind==='video'){
        const vb=document.createElement('span');
        vb.className='vid-dur-badge';
        vb.textContent='▶ '+(item.duration?fmtDur(item.duration):'VIDEO');
        wrap.append(vb);
      }
      const cap=document.createElement('figcaption');
      const p=document.createElement('p');
      p.textContent=item.caption||'Không có chú thích';
      const sm=document.createElement('small');
      sm.textContent=(item.kind==='video'?'Video · ':'Ảnh · ')+fmtDate(item.created)+' · Chờ duyệt';
      cap.append(p,sm);
      card.append(wrap,cap);
      mineGrid.append(card);
    }
  }catch(e){
    mineSec.hidden=true;
  }
}

function showSignedIn(user){
  gate.hidden=true;workspace.hidden=false;
  nameEl.textContent=user.name||user.email;
  emailEl.textContent=user.email||'';
  if(user.picture){avatarEl.src=user.picture;avatarEl.alt=user.name||'';avatarEl.hidden=false}
  else avatarEl.hidden=true;
  loadMine();
}
function showSignedOut(clientId){
  workspace.hidden=true;gate.hidden=false;
  if(!clientId){noCid.hidden=false;gbtn.innerHTML='';return}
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
          }catch(e){authMsg.textContent=e.message||'Đăng nhập Google thất bại.'}
        }
      });
      gbtn.innerHTML='';
      window.google.accounts.id.renderButton(gbtn,{theme:'outline',size:'large',text:'signin_with',shape:'rectangular',locale:'vi',width:280});
    }else if(++tries<40)setTimeout(tryInit,150);
    else authMsg.textContent='Không tải được nút đăng nhập Google. Vui lòng tắt trình chặn script hoặc tải lại trang.';
  };
  tryInit();
}

logoutBtn.addEventListener('click',async()=>{
  try{await apiJson('/auth/google/logout',{method:'POST'})}catch(e){}
  saveToken('');
  queue.forEach(x=>{if(x.url)URL.revokeObjectURL(x.url);if(x.thumbUrl&&x.thumbUrl!==x.url)URL.revokeObjectURL(x.thumbUrl)});
  queue=[];renderQueue();gsiRendered=false;boot();
});

async function boot(){
  authMsg.textContent='';
  try{
    const info=await apiJson('/auth/google/me');
    const cid=info.client_id||window.GOOGLE_CLIENT_ID||'';
    if(info.signed_in&&info.user)showSignedIn(info.user);
    else showSignedOut(cid);
  }catch(e){
    showSignedOut(window.GOOGLE_CLIENT_ID||'');
    authMsg.textContent='Không kết nối được máy chủ xác thực.';
  }
}
boot();
})();
