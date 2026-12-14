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
    v.preload='metadata';v.muted=true;v.playsInline=true;
    let settled=false;
    const done=(err,res)=>{
      if(settled)return;settled=true;
      URL.revokeObjectURL(url);
      if(err)reject(err);else resolve(res);
    };
    v.onerror=()=>done(new Error('Không đọc được định dạng video này trên trình duyệt.'));
    v.onloadedmetadata=()=>{
      const dur=isFinite(v.duration)?v.duration:0;
      const w=v.videoWidth||0,h=v.videoHeight||0;
      const seekTo=dur>0.4?Math.min(1.0,dur*0.15):0;
      const grab=()=>{
        let thumbBlob=null,thumbUrl='';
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
              thumbBlob=b;
              if(b)thumbUrl=URL.createObjectURL(b);
              done(null,{duration:dur,width:w,height:h,thumbBlob,thumbUrl});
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

function pickRecorderMime(){
  if(typeof MediaRecorder==='undefined')return '';
  const cands=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'];
  return cands.find(m=>MediaRecorder.isTypeSupported(m))||'';
}

// Nén video trên trình duyệt (lazy-invoked, giữ tỷ lệ khung hình, giữ âm thanh, fallback về file gốc nếu không hỗ trợ)
async function compressVideo(file,presetKey,onProgress){
  const p=PRESETS[presetKey]||PRESETS.original;
  if(!p.maxH)return {file,compressed:false,before:file.size,after:file.size};
  const mime=pickRecorderMime();
  if(!mime||typeof HTMLCanvasElement.prototype.captureStream!=='function'){
    return {file,compressed:false,before:file.size,after:file.size,reason:'Trình duyệt không hỗ trợ nén video — sẽ giữ bản gốc.'};
  }
  return new Promise(resolve=>{
    const url=URL.createObjectURL(file);
    const v=document.createElement('video');
    v.src=url;v.muted=true;v.playsInline=true;v.crossOrigin='anonymous';
    const fail=reason=>{
      URL.revokeObjectURL(url);
      resolve({file,compressed:false,before:file.size,after:file.size,reason});
    };
    v.onerror=()=>fail('Không thể giải mã định dạng video này để nén — sẽ tải bản gốc.');
    v.onloadedmetadata=()=>{
      const dur=isFinite(v.duration)&&v.duration>0?v.duration:0;
      const vw=v.videoWidth,vh=v.videoHeight;
      if(!vw||!vh||!dur){fail('Không đọc được thông số video.');return}
      const scale=vh>p.maxH?(p.maxH/vh):1;
      const cw=Math.max(2,Math.round((vw*scale)/2)*2);
      const ch=Math.max(2,Math.round((vh*scale)/2)*2);
      const c=document.createElement('canvas');c.width=cw;c.height=ch;
      const ctx=c.getContext('2d');
      const stream=c.captureStream(30);
      try{
        if(typeof v.captureStream==='function'){
          const vs=v.captureStream();
          vs.getAudioTracks().forEach(t=>stream.addTrack(t));
        }
      }catch(e){}
      const chunks=[];
      let rec;
      try{
        rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:p.vBps,audioBitsPerSecond:p.aBps});
      }catch(e){fail('Không khởi tạo được bộ nén video.');return}
      rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
      rec.onstop=()=>{
        URL.revokeObjectURL(url);
        const ext=mime.includes('mp4')?'.mp4':'.webm';
        const outBlob=new Blob(chunks,{type:mime.split(';')[0]});
        if(!outBlob.size||outBlob.size>=file.size){
          resolve({file,compressed:false,before:file.size,after:file.size,reason:'Bản gốc đã tối ưu sẵn — giữ nguyên bản gốc.'});
          return;
        }
        const base=file.name.replace(/\.[^.]+$/,'');
        const outFile=new File([outBlob],base+'-'+presetKey+ext,{type:outBlob.type});
        resolve({file:outFile,compressed:true,before:file.size,after:outFile.size,width:cw,height:ch});
      };
      let raf=0;
      const draw=()=>{
        if(v.paused||v.ended)return;
        ctx.drawImage(v,0,0,cw,ch);
        if(onProgress&&dur)onProgress(Math.min(99,Math.round((v.currentTime/dur)*100)));
        raf=requestAnimationFrame(draw);
      };
      v.onended=()=>{
        cancelAnimationFrame(raf);
        if(onProgress)onProgress(100);
        if(rec.state!=='inactive')rec.stop();
      };
      rec.start(250);
      v.play().then(draw).catch(()=>fail('Trình duyệt chặn phát nén — sẽ tải bản gốc.'));
    };
  });
}

window.B1VideoTools={PRESETS,fmtDur,fmtBytes,sha256File,probeVideo,compressVideo};
})();
