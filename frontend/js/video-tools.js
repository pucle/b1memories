'use strict';
(()=>{
const PRESETS={
  original:{label:'Giữ bản gốc',maxH:0,vBps:0,aBps:0},
  high:{label:'High Quality (1080p)',maxH:1080,vBps:4500000,aBps:128000},
  balanced:{label:'Balanced (720p)',maxH:720,vBps:2200000,aBps:96000},
  small:{label:'Smaller File (480p)',maxH:480,vBps:1000000,aBps:64000}
};

function fmtDur(sec){
  const s=Math.max(0,Math.round(Number(sec)||0));
  const m=Math.floor(s/60),r=s%60;
  return m+':'+(r<10?'0':'')+r;
}
function fmtBytes(b){
  if(b>=1024*1024)return (b/(1024*1024)).toFixed(2)+' MB';
  if(b>=1024)return Math.round(b/1024)+' KB';
  return b+' B';
}

async function sha256File(file){
  try{
    if(!crypto||!crypto.subtle)return '';
    const slice=file.slice(0,Math.min(file.size,4*1024*1024));
    const buf=await slice.arrayBuffer();
    const meta=new TextEncoder().encode('|'+file.size+'|'+file.type);
    const merged=new Uint8Array(buf.byteLength+meta.byteLength);
    merged.set(new Uint8Array(buf),0);
    merged.set(meta,buf.byteLength);
    const digest=await crypto.subtle.digest('SHA-256',merged);
    return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
  }catch(e){return ''}
}

function probeVideo(file){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file);
    const v=document.createElement('video');
    v.preload='auto';v.muted=true;v.playsInline=true;
    let settled=false,timer=0;
    const done=(err,res)=>{
      if(settled)return;settled=true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      if(err)reject(err);else resolve(res);
    };
    // Tránh treo hàng đợi nếu trình duyệt không bao giờ phát sự kiện
    timer=setTimeout(()=>done(new Error('Đọc video quá lâu.')),15000);
    v.onerror=()=>done(new Error('Không đọc được định dạng video này trên trình duyệt.'));
    v.onloadedmetadata=()=>{
      const dur=isFinite(v.duration)?v.duration:0;
      const w=v.videoWidth||0,h=v.videoHeight||0;
      const seekTo=dur>0.4?Math.min(1.0,dur*0.15):0;
      const grab=()=>{
        try{
          if(w&&h){
            const max=640;
            let tw=w,th=h;
            if(tw>max||th>max){
              if(tw>=th){th=Math.round(th*max/tw);tw=max}
              else{tw=Math.round(tw*max/th);th=max}
            }
            const c=document.createElement('canvas');c.width=tw;c.height=th;
            c.getContext('2d').drawImage(v,0,0,tw,th);
            c.toBlob(b=>{
              done(null,{duration:dur,width:w,height:h,thumbBlob:b,thumbUrl:b?URL.createObjectURL(b):''});
            },'image/jpeg',0.84);
            return;
          }
        }catch(e){}
        done(null,{duration:dur,width:w,height:h,thumbBlob:null,thumbUrl:''});
      };
      if(seekTo>0){
        v.onseeked=grab;
        try{v.currentTime=seekTo}catch(e){grab()}
      }else{
        v.onloadeddata=grab;
      }
    };
    v.src=url;
  });
}

// Nén bằng /js/video-compress.js (MP4 H.264 + AAC; không chắc chắn tốt thì giữ bản gốc)
async function compressVideo(file,presetKey,onProgress){
  const keep=reason=>({file,compressed:false,before:file.size,after:file.size,reason});
  if(!PRESETS[presetKey]||!PRESETS[presetKey].maxH)return keep();
  try{
    const mod=await import('/js/video-compress.js');
    let last=-1;
    const res=await mod.compressVideo(file,presetKey,pct=>{
      if(pct!==last&&onProgress){last=pct;onProgress(pct)}
    });
    return {...res,before:file.size};
  }catch(e){
    console.error('[B1VideoTools]',e);
    return keep('Không tải được bộ nén, giữ bản gốc');
  }
}

window.B1VideoTools={PRESETS,fmtDur,fmtBytes,sha256File,probeVideo,compressVideo};
})();