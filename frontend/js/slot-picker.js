/* B1K40 — A'7 Slot Picker & Focal/Zoom Crop Editor
   Reusable 4-step placement component for /admin/ (and /contribute/ in Dot 3).
   No inline styles/handlers (CSP safe). */
(()=>{
  'use strict';
  const isLocal=(location.hostname==='127.0.0.1'||location.hostname==='localhost');
  const API=isLocal?'':((typeof window.API_BASE==='string'&&window.API_BASE)?window.API_BASE:(typeof window.B1_API==='string'?window.B1_API:'')).replace(/\/$/,'');
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,Number(v)||0));
  function admTok(){try{return localStorage.getItem('adm-token')||''}catch(e){return ''}}

  function h(tag,props,...kids){
    const el=document.createElement(tag);
    if(props)for(const[k,v]of Object.entries(props)){
      if(k==='class'||k==='className')el.className=v;
      else if(k.startsWith('on')&&typeof v==='function')el.addEventListener(k.slice(2).toLowerCase(),v);
      else if(k==='checked'||k==='disabled'||k==='selected')el[k]=!!v;
      else if(v!=null&&v!==false)el.setAttribute(k,String(v));
    }
    for(const kid of kids.flat()){
      if(kid==null||kid===false)continue;
      el.appendChild(typeof kid==='string'||typeof kid==='number'?document.createTextNode(String(kid)):kid);
    }
    return el;
  }

  function mediaUrl(path){
    if(!path)return '';
    const s=String(path);
    if(/^https?:\/\/|^blob:|^data:/.test(s))return s;
    if(s.startsWith('/uploads/')){
      const t=admTok();
      return API+s+(t?'?t='+encodeURIComponent(t):'');
    }
    if(s.startsWith('/'))return s;
    const t=admTok();
    return API+'/uploads/'+s+(t?'?t='+encodeURIComponent(t):'');
  }

  async function req(path,opt={}){
    const tok=admTok();
    const headers=Object.assign({'X-Requested-With':'fetch'},tok?{'Authorization':'Bearer '+tok}:{},opt.headers||{});
    let body=opt.body;
    if(opt.json!==undefined){headers['Content-Type']='application/json';body=JSON.stringify(opt.json)}
    const res=await fetch(API+'/api'+path,{method:opt.method||'GET',headers,body,credentials:API?'include':'same-origin'});
    const ct=res.headers.get('content-type')||'';
    const data=ct.includes('json')?await res.json():await res.text();
    if(!res.ok)throw new Error((data&&data.detail)||res.statusText||'Lỗi '+res.status);
    return data;
  }

  function applyCrop(img,fx,fy,zoom){
    img.style.objectPosition=`${clamp(fx,0,100).toFixed(1)}% ${clamp(fy,0,100).toFixed(1)}%`;
    img.style.transformOrigin=`${clamp(fx,0,100).toFixed(1)}% ${clamp(fy,0,100).toFixed(1)}%`;
    img.style.transform=`scale(${clamp(zoom,1,3).toFixed(2)})`;
  }

  async function open(memory,onSaved){
    if(!memory||!memory.id)return;
    let slotData={pages:[],slots:[]},allMems=[];
    try{
      [slotData,allMems]=await Promise.all([req('/slots'),req('/memories?include_secret=1').catch(()=>req('/memories'))]);
    }catch(e){
      alert('Không tải được danh sách ô ảnh: '+e.message);
      return;
    }

    const pages=slotData.pages||[];
    const slots=slotData.slots||[];
    const slotMap=new Map(slots.map(s=>[s.id,s]));

    // Build occupancy map per slot (excluding current memory for clarity, or keeping all)
    const occBySlot=new Map();
    for(const s of slots)occBySlot.set(s.id,[]);
    for(const m of (Array.isArray(allMems)?allMems:[])){
      for(const p of (m.placements||[])){
        if(!occBySlot.has(p.slot_id))occBySlot.set(p.slot_id,[]);
        occBySlot.get(p.slot_id).push({memory:m,placement:p});
      }
    }

    // Working copy of this memory's placements
    const drafts=(memory.placements||[]).map(p=>({
      slot_id:p.slot_id,
      ord:Number(p.ord)||0,
      focal_x:clamp(p.focal_x??50,0,100),
      focal_y:clamp(p.focal_y??50,0,100),
      zoom:clamp(p.zoom??1,1,3),
      mode:'replace'
    }));

    const selectedPages=new Set(
      drafts.map(d=>slotMap.get(d.slot_id)?.page).filter(Boolean)
    );
    if(!selectedPages.size&&pages.length)selectedPages.add(pages[0].id);
    let activeSlotId=drafts[0]?.slot_id||null;
    let statusMsg='';
    let saving=false;

    const bg=h('div',{class:'mbg sp-mbg',role:'dialog','aria-modal':'true','aria-label':'Chọn vị trí và crop ảnh'});
    const close=()=>{bg.remove();window.removeEventListener('keydown',onEsc)};
    const onEsc=e=>{if(e.key==='Escape')close()};
    window.addEventListener('keydown',onEsc);
    bg.addEventListener('click',e=>{if(e.target===bg)close()});

    const box=h('div',{class:'modal wide sp-modal'});
    const head=h('div',{class:'mh'},
      h('h3',{},`Vị trí & crop · ${memory.title||'Ảnh #'}${memory.id}`),
      h('button',{class:'x',type:'button','aria-label':'Đóng',onclick:close},'×')
    );
    const body=h('div',{class:'mb sp-body'});
    const foot=h('div',{class:'mf sp-foot'});
    box.append(head,body,foot);
    bg.append(box);
    document.body.appendChild(bg);

    function findDraft(slotId){return drafts.find(d=>d.slot_id===slotId)}

    function toggleSlot(slot){
      if(memory.secret&&slot.allow_public!==false){
        statusMsg='Ảnh bí mật chỉ đặt được vào ô Phòng kín.';
        render();
        return;
      }
      const idx=drafts.findIndex(d=>d.slot_id===slot.id);
      if(idx>=0){
        drafts.splice(idx,1);
        if(activeSlotId===slot.id)activeSlotId=drafts[0]?.slot_id||null;
      }else{
        const occ=(occBySlot.get(slot.id)||[]).filter(x=>x.memory.id!==memory.id);
        const d={
          slot_id:slot.id,
          ord:0,
          focal_x:50,
          focal_y:42,
          zoom:1.0,
          mode:occ.length>=slot.capacity?'replace':'append'
        };
        drafts.push(d);
        activeSlotId=slot.id;
      }
      statusMsg='';
      render();
    }

    function render(){
      body.innerHTML='';
      foot.innerHTML='';

      // Step 1: Select pages
      const pageList=h('div',{class:'sp-pages'},
        ...pages.map(pg=>{
          const pgSlots=slots.filter(s=>s.page===pg.id);
          const countOnPage=drafts.filter(d=>slotMap.get(d.slot_id)?.page===pg.id).length;
          const active=selectedPages.has(pg.id);
          return h('button',{
            type:'button',
            class:'sp-page-btn'+(active?' is-on':''),
            onclick:()=>{
              if(selectedPages.has(pg.id)){if(selectedPages.size>1)selectedPages.delete(pg.id)}
              else selectedPages.add(pg.id);
              render();
            }
          },
            h('span',{},pg.label),
            countOnPage?h('span',{class:'sp-badge'},String(countOnPage)):(pgSlots.length?null:null)
          );
        })
      );

      // Step 2: Mini wireframe of slots on selected pages
      const visibleSlots=slots.filter(s=>selectedPages.has(s.page));
      const slotGrid=h('div',{class:'sp-slots'},
        ...visibleSlots.map(slot=>{
          const d=findDraft(slot.id);
          const occ=(occBySlot.get(slot.id)||[]).filter(x=>x.memory.id!==memory.id);
          const isFull=occ.length>=slot.capacity;
          const lockedSecret=!!(memory.secret&&slot.allow_public!==false);
          const isActive=activeSlotId===slot.id;
          const card=h('div',{class:'sp-slot'+(d?' is-picked':'')+(isActive?' is-active':'')+(lockedSecret?' is-locked':'')},
            h('div',{class:'sp-slot-top'},
              h('div',{},
                h('strong',{},slot.label),
                h('div',{class:'sp-slot-meta'},`${slot.id} · 1440 (${slot.ratio_1440}) · 390 (${slot.ratio_390}) · ${occ.length + (d?1:0)}/${slot.capacity}`)
              ),
              h('button',{
                type:'button',
                class:'btn sm'+(d?' pri':''),
                disabled:lockedSecret,
                onclick:()=>toggleSlot(slot)
              },lockedSecret?'Chỉ Phòng kín':(d?'Đã chọn ✓':'Chọn ô'))
            ),
            occ.length?h('div',{class:'sp-occ'},
              h('span',{class:'sp-occ-lbl'},'Đang có:'),
              ...occ.slice(0,4).map(x=>h('img',{src:mediaUrl(x.memory.thumb||x.memory.file),alt:x.memory.title||'',title:x.memory.title||''}))
            ):h('div',{class:'sp-occ sp-occ-empty'},slot.defaults?.length?'Đang dùng ảnh mặc định của trang':'Chưa có ảnh'),
            (d&&isFull)?h('div',{class:'sp-mode'},
              h('span',{},`Ô đã đủ (${slot.capacity}/${slot.capacity}): `),
              h('label',{},
                h('input',{type:'radio',name:'mode-'+slot.id,checked:d.mode!=='append',onchange:()=>{d.mode='replace';render()}}),
                ' Thay thế ảnh cũ'
              ),
              h('label',{},
                h('input',{type:'radio',name:'mode-'+slot.id,checked:d.mode==='append',onchange:()=>{d.mode='append';render()}}),
                ' Thêm vào (đẩy ảnh cuối)'
              )
            ):null,
            d?h('div',{class:'sp-ord-row'},
              h('label',{},'Thứ tự:',
                h('input',{type:'number',min:0,max:20,value:d.ord,onchange:e=>{d.ord=clamp(e.target.value,0,20)}})
              ),
              h('button',{type:'button',class:'btn sm',onclick:()=>{activeSlotId=slot.id;render()}},isActive?'Đang chỉnh crop':'Chỉnh crop')
            ):null
          );
          return card;
        })
      );

      // Step 3: Interactive focal & zoom editor
      const activeDraft=findDraft(activeSlotId);
      const activeSlot=activeDraft?slotMap.get(activeDraft.slot_id):null;
      let editorEl;
      if(activeDraft&&activeSlot){
        const stageImg=h('img',{src:mediaUrl(memory.file),alt:memory.title||''});
        const pv1440Img=h('img',{src:mediaUrl(memory.file),alt:''});
        const pv390Img=h('img',{src:mediaUrl(memory.file),alt:''});
        const pin=h('span',{class:'sp-pin','aria-hidden':'true'});
        const coordReadout=h('span',{class:'sp-coords'});
        const zoomInput=h('input',{type:'range',min:'1',max:'3',step:'0.05',value:String(activeDraft.zoom),'aria-label':'Thu phóng ảnh'});

        const pv1440Box=h('div',{class:'sp-pv-frame'},pv1440Img);
        pv1440Box.style.aspectRatio=activeSlot.ratio_1440||'4 / 3';
        const pv390Box=h('div',{class:'sp-pv-frame sp-pv-mob'},pv390Img);
        pv390Box.style.aspectRatio=activeSlot.ratio_390||'4 / 3';

        function syncEditor(){
          pin.style.left=activeDraft.focal_x.toFixed(1)+'%';
          pin.style.top=activeDraft.focal_y.toFixed(1)+'%';
          zoomInput.value=String(activeDraft.zoom);
          coordReadout.textContent=`Tâm: ${Math.round(activeDraft.focal_x)}%, ${Math.round(activeDraft.focal_y)}% · Zoom: ${activeDraft.zoom.toFixed(2)}×`;
          applyCrop(stageImg,activeDraft.focal_x,activeDraft.focal_y,activeDraft.zoom);
          applyCrop(pv1440Img,activeDraft.focal_x,activeDraft.focal_y,activeDraft.zoom);
          applyCrop(pv390Img,activeDraft.focal_x,activeDraft.focal_y,activeDraft.zoom);
        }

        const stage=h('div',{
          class:'sp-stage',
          tabindex:'0',
          'aria-label':'Khung chọn tâm ảnh (kéo hoặc dùng phím mũi tên, +/- để phóng to)'
        },stageImg,pin);

        const updateFromPointer=(e)=>{
          const r=stage.getBoundingClientRect();
          if(!r.width||!r.height)return;
          const pt=e.touches?e.touches[0]:e;
          activeDraft.focal_x=clamp(((pt.clientX-r.left)/r.width)*100,0,100);
          activeDraft.focal_y=clamp(((pt.clientY-r.top)/r.height)*100,0,100);
          syncEditor();
        };
        let dragging=false;
        stage.addEventListener('pointerdown',e=>{dragging=true;stage.setPointerCapture(e.pointerId);updateFromPointer(e)});
        stage.addEventListener('pointermove',e=>{if(dragging)updateFromPointer(e)});
        stage.addEventListener('pointerup',()=>{dragging=false});
        stage.addEventListener('pointercancel',()=>{dragging=false});
        stage.addEventListener('keydown',e=>{
          const step=e.shiftKey?8:2;
          let handled=true;
          if(e.key==='ArrowLeft')activeDraft.focal_x=clamp(activeDraft.focal_x-step,0,100);
          else if(e.key==='ArrowRight')activeDraft.focal_x=clamp(activeDraft.focal_x+step,0,100);
          else if(e.key==='ArrowUp')activeDraft.focal_y=clamp(activeDraft.focal_y-step,0,100);
          else if(e.key==='ArrowDown')activeDraft.focal_y=clamp(activeDraft.focal_y+step,0,100);
          else if(e.key==='+'||e.key==='=')activeDraft.zoom=clamp(activeDraft.zoom+0.1,1,3);
          else if(e.key==='-'||e.key==='_')activeDraft.zoom=clamp(activeDraft.zoom-0.1,1,3);
          else handled=false;
          if(handled){e.preventDefault();syncEditor();}
        });
        zoomInput.addEventListener('input',()=>{activeDraft.zoom=clamp(zoomInput.value,1,3);syncEditor()});

        syncEditor();
        editorEl=h('div',{class:'sp-editor'},
          h('div',{class:'sp-stage-wrap'},
            h('div',{class:'sp-sec-h'},`Bước 3 · Chỉnh tâm & zoom cho "${activeSlot.label}"`),
            stage,
            h('div',{class:'sp-controls'},
              coordReadout,
              h('label',{class:'sp-zoom-lbl'},'Phóng:',zoomInput),
              h('button',{type:'button',class:'btn sm',onclick:()=>{activeDraft.focal_x=50;activeDraft.focal_y=50;activeDraft.zoom=1.0;syncEditor()}},'Đặt lại')
            )
          ),
          h('div',{class:'sp-previews'},
            h('div',{class:'sp-sec-h'},'Xem trước theo tỉ lệ khung thật'),
            h('div',{class:'sp-pv-item'},h('small',{},`Desktop 1440 (${activeSlot.ratio_1440})`),pv1440Box),
            h('div',{class:'sp-pv-item'},h('small',{},`Mobile 390 (${activeSlot.ratio_390})`),pv390Box)
          )
        );
      }else{
        editorEl=h('div',{class:'sp-empty-ed'},'Chọn một ô ở Bước 2 để kéo chọn tâm ảnh và mức phóng.');
      }

      // Step 4: Active placements list ("Đang dùng ở:")
      const usedList=h('div',{class:'sp-used'},
        h('div',{class:'sp-sec-h'},`Bước 4 · Đang dùng ở (${drafts.length} ô):`),
        drafts.length?h('ul',{class:'sp-used-list'},
          ...drafts.map(d=>{
            const s=slotMap.get(d.slot_id);
            const pg=s?pages.find(p=>p.id===s.page):null;
            return h('li',{class:activeSlotId===d.slot_id?'is-active':''},
              h('span',{},`${pg?pg.label:d.slot_id} — ${s?s.label:d.slot_id} (${Math.round(d.focal_x)}%, ${Math.round(d.focal_y)}%, ${d.zoom.toFixed(1)}×)`),
              h('div',{class:'sp-used-acts'},
                h('button',{type:'button',class:'btn sm',onclick:()=>{activeSlotId=d.slot_id;render()}},'Sửa crop'),
                h('button',{type:'button',class:'btn sm danger',onclick:()=>{
                  const i=drafts.indexOf(d);if(i>=0)drafts.splice(i,1);
                  if(activeSlotId===d.slot_id)activeSlotId=drafts[0]?.slot_id||null;
                  render();
                }},'Gỡ khỏi ô')
              )
            );
          })
        ):h('p',{class:'mute'},'Ảnh này chưa được gán vào ô nào.')
      );

      body.append(
        h('div',{class:'sp-step'},h('div',{class:'sp-sec-h'},'Bước 1 · Chọn trang muốn đặt ảnh'),pageList),
        h('div',{class:'sp-step'},h('div',{class:'sp-sec-h'},'Bước 2 · Chọn ô trên trang'),slotGrid),
        h('div',{class:'sp-step'},editorEl),
        h('div',{class:'sp-step'},usedList),
        statusMsg?h('p',{class:'errtxt'},statusMsg):null
      );

      foot.append(
        h('button',{type:'button',class:'btn',onclick:close},'Hủy'),
        h('button',{
          type:'button',
          class:'btn pri',
          disabled:saving,
          onclick:async()=>{
            saving=true;statusMsg='';render();
            try{
              const res=await req(`/memories/${memory.id}/placements`,{
                method:'PUT',
                json:{placements:drafts}
              });
              memory.placements=res.placements||drafts;
              close();
              if(typeof onSaved==='function')await onSaved(res);
            }catch(e){
              saving=false;
              statusMsg='Lỗi lưu vị trí: '+e.message;
              render();
            }
          }
        },saving?'Đang lưu…':'Lưu vị trí')
      );
    }

    render();
  }

  async function openLocal(file,initialDrafts,onConfirm){
    if(!file)return;
    let slotData={pages:[],slots:[]};
    try{slotData=await req('/slots')}catch(e){alert('Không tải được danh sách ô ảnh: '+e.message);return}
    const pages=(slotData.pages||[]).filter(p=>p.id!=='secret');
    const slots=(slotData.slots||[]).filter(s=>s.allow_public!==false);
    const slotMap=new Map(slots.map(s=>[s.id,s]));
    const objUrl=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result||''));fr.onerror=rej;fr.readAsDataURL(file)});

    const drafts=(Array.isArray(initialDrafts)?initialDrafts:[]).map(p=>({
      slot_id:p.slot_id,
      ord:Number(p.ord)||0,
      focal_x:clamp(p.focal_x??50,0,100),
      focal_y:clamp(p.focal_y??50,0,100),
      zoom:clamp(p.zoom??1,1,3)
    })).filter(d=>slotMap.has(d.slot_id));

    const selectedPages=new Set(drafts.map(d=>slotMap.get(d.slot_id)?.page).filter(Boolean));
    let activeSlotId=drafts[0]?.slot_id||null;
    const friendlyRatio=r=>{
      const s=String(r||'4 / 3').replace(/\s+/g,'');
      if(s==='1/1')return 'khung vuông 1:1';
      if(s==='16/10'||s==='16/9')return 'khung ngang rộng '+s.replace('/',':');
      return 'khung ngang '+s.replace('/',':');
    };

    const bg=h('div',{class:'mbg sp-mbg',role:'dialog','aria-modal':'true','aria-label':'Đề xuất vị trí và crop ảnh'});
    const close=()=>{bg.remove();window.removeEventListener('keydown',onEsc)};
    const onEsc=e=>{if(e.key==='Escape')close()};
    window.addEventListener('keydown',onEsc);
    bg.addEventListener('click',e=>{if(e.target===bg)close()});

    const box=h('div',{class:'modal wide sp-modal'});
    const head=h('div',{class:'mh'},
      h('h3',{},`Đề xuất vị trí & crop · ${file.name}`),
      h('button',{class:'x',type:'button','aria-label':'Đóng',onclick:close},'×')
    );
    const body=h('div',{class:'mb sp-body'});
    const foot=h('div',{class:'mf sp-foot'});
    box.append(head,body,foot);
    bg.append(box);
    document.body.appendChild(bg);

    const findDraft=sid=>drafts.find(d=>d.slot_id===sid);

    function render(){
      body.innerHTML='';foot.innerHTML='';
      const pageList=h('div',{class:'sp-pages'},
        ...pages.map(pg=>{
          const countOnPage=drafts.filter(d=>slotMap.get(d.slot_id)?.page===pg.id).length;
          const active=selectedPages.has(pg.id);
          return h('button',{
            type:'button',
            class:'sp-page-btn'+(active?' is-on':''),
            onclick:()=>{
              if(selectedPages.has(pg.id))selectedPages.delete(pg.id);
              else selectedPages.add(pg.id);
              render();
            }
          },h('span',{},pg.label),countOnPage?h('span',{class:'sp-badge'},String(countOnPage)):null);
        })
      );

      const pickedPages=pages.filter(pg=>selectedPages.has(pg.id));
      const slotGrid=pickedPages.length?h('div',{class:'sp-groups'},
        ...pickedPages.map(pg=>{
          const pgSlots=slots.filter(s=>s.page===pg.id);
          return h('div',{class:'sp-group'},
            h('div',{class:'sp-group-h'},pg.label),
            h('div',{class:'sp-slots'},
              ...pgSlots.map(slot=>{
                const d=findDraft(slot.id);
                return h('div',{class:'sp-slot'+(d?' is-picked':'')+(activeSlotId===slot.id?' is-active':'')},
                  h('div',{class:'sp-slot-top'},
                    h('div',{},
                      h('strong',{},slot.label),
                      h('div',{class:'sp-slot-meta'},friendlyRatio(slot.ratio_1440))
                    ),
                    h('button',{
                      type:'button',
                      class:'btn sm'+(d?' pri':''),
                      onclick:()=>{
                        const i=drafts.findIndex(x=>x.slot_id===slot.id);
                        if(i>=0){drafts.splice(i,1);if(activeSlotId===slot.id)activeSlotId=drafts[0]?.slot_id||null}
                        else{drafts.push({slot_id:slot.id,ord:drafts.length,focal_x:50,focal_y:42,zoom:1});activeSlotId=slot.id}
                        render();
                      }
                    },d?'Đã chọn ✓':'Chọn ô')
                  ),
                  d?h('div',{class:'sp-ord-row'},
                    h('label',{},'Thứ tự:',h('input',{type:'number',min:0,max:20,value:d.ord,onchange:e=>{d.ord=clamp(e.target.value,0,20)}})),
                    h('button',{type:'button',class:'btn sm',onclick:()=>{activeSlotId=slot.id;render()}},activeSlotId===slot.id?'Đang chỉnh crop':'Chỉnh crop')
                  ):null
                );
              })
            )
          );
        })
      ):h('div',{class:'sp-empty-ed'},'Chọn ít nhất một trang ở Bước 1 để xem các ô ảnh tương ứng.');

      const activeDraft=findDraft(activeSlotId);
      const activeSlot=activeDraft?slotMap.get(activeDraft.slot_id):null;
      let editorEl;
      if(activeDraft&&activeSlot){
        const stageImg=h('img',{src:objUrl,alt:''});
        const pv1440Img=h('img',{src:objUrl,alt:''});
        const pv390Img=h('img',{src:objUrl,alt:''});
        const pin=h('span',{class:'sp-pin','aria-hidden':'true'});
        const coordReadout=h('span',{class:'sp-coords'});
        const zoomInput=h('input',{type:'range',min:'1',max:'3',step:'0.05',value:String(activeDraft.zoom),'aria-label':'Thu phóng ảnh'});
        const pv1440Box=h('div',{class:'sp-pv-frame'},pv1440Img);pv1440Box.style.aspectRatio=activeSlot.ratio_1440||'4 / 3';
        const pv390Box=h('div',{class:'sp-pv-frame sp-pv-mob'},pv390Img);pv390Box.style.aspectRatio=activeSlot.ratio_390||'4 / 3';

        function syncEditor(){
          pin.style.left=activeDraft.focal_x.toFixed(1)+'%';
          pin.style.top=activeDraft.focal_y.toFixed(1)+'%';
          zoomInput.value=String(activeDraft.zoom);
          coordReadout.textContent=`Tâm: ${Math.round(activeDraft.focal_x)}%, ${Math.round(activeDraft.focal_y)}% · Zoom: ${activeDraft.zoom.toFixed(2)}×`;
          applyCrop(stageImg,activeDraft.focal_x,activeDraft.focal_y,activeDraft.zoom);
          applyCrop(pv1440Img,activeDraft.focal_x,activeDraft.focal_y,activeDraft.zoom);
          applyCrop(pv390Img,activeDraft.focal_x,activeDraft.focal_y,activeDraft.zoom);
        }
        const stage=h('div',{class:'sp-stage',tabindex:'0','aria-label':'Khung chọn tâm ảnh (kéo hoặc phím mũi tên, +/- để phóng)'},stageImg,pin);
        const updPt=e=>{
          const r=stage.getBoundingClientRect();if(!r.width||!r.height)return;
          const pt=e.touches?e.touches[0]:e;
          activeDraft.focal_x=clamp(((pt.clientX-r.left)/r.width)*100,0,100);
          activeDraft.focal_y=clamp(((pt.clientY-r.top)/r.height)*100,0,100);
          syncEditor();
        };
        let drag=false;
        stage.addEventListener('pointerdown',e=>{drag=true;stage.setPointerCapture(e.pointerId);updPt(e)});
        stage.addEventListener('pointermove',e=>{if(drag)updPt(e)});
        stage.addEventListener('pointerup',()=>{drag=false});
        stage.addEventListener('keydown',e=>{
          const step=e.shiftKey?8:2;let ok=true;
          if(e.key==='ArrowLeft')activeDraft.focal_x=clamp(activeDraft.focal_x-step,0,100);
          else if(e.key==='ArrowRight')activeDraft.focal_x=clamp(activeDraft.focal_x+step,0,100);
          else if(e.key==='ArrowUp')activeDraft.focal_y=clamp(activeDraft.focal_y-step,0,100);
          else if(e.key==='ArrowDown')activeDraft.focal_y=clamp(activeDraft.focal_y+step,0,100);
          else if(e.key==='+'||e.key==='=')activeDraft.zoom=clamp(activeDraft.zoom+0.1,1,3);
          else if(e.key==='-'||e.key==='_')activeDraft.zoom=clamp(activeDraft.zoom-0.1,1,3);
          else ok=false;
          if(ok){e.preventDefault();syncEditor();}
        });
        zoomInput.addEventListener('input',()=>{activeDraft.zoom=clamp(zoomInput.value,1,3);syncEditor()});
        syncEditor();
        editorEl=h('div',{class:'sp-editor'},
          h('div',{class:'sp-stage-wrap'},h('div',{class:'sp-sec-h'},`Bước 3 · Chỉnh tâm & zoom cho "${activeSlot.label}"`),stage,
            h('div',{class:'sp-controls'},coordReadout,h('label',{class:'sp-zoom-lbl'},'Phóng:',zoomInput),
              h('button',{type:'button',class:'btn sm',onclick:()=>{activeDraft.focal_x=50;activeDraft.focal_y=50;activeDraft.zoom=1;syncEditor()}},'Đặt lại'))),
          h('div',{class:'sp-previews'},h('div',{class:'sp-sec-h'},'Xem trước theo tỉ lệ khung thật'),
            h('div',{class:'sp-pv-item'},h('small',{},`Máy tính · ${friendlyRatio(activeSlot.ratio_1440)}`),pv1440Box),
            h('div',{class:'sp-pv-item'},h('small',{},`Điện thoại · ${friendlyRatio(activeSlot.ratio_390)}`),pv390Box))
        );
      }else{
        editorEl=h('div',{class:'sp-empty-ed'},'Chọn một ô ở Bước 2 để kéo chọn tâm ảnh và mức phóng.');
      }

      body.append(
        h('div',{class:'sp-step'},h('div',{class:'sp-sec-h'},'Bước 1 · Chọn trang muốn đặt ảnh'),pageList),
        h('div',{class:'sp-step'},h('div',{class:'sp-sec-h'},'Bước 2 · Chọn ô trên trang'),slotGrid),
        h('div',{class:'sp-step'},editorEl)
      );
      foot.append(
        h('button',{type:'button',class:'btn',onclick:close},'Hủy'),
        h('button',{type:'button',class:'btn pri',onclick:()=>{const res=[...drafts];close();if(typeof onConfirm==='function')onConfirm(res)}},`Xác nhận đề xuất (${drafts.length})`)
      );
    }
    render();
  }

  window.B1SlotPicker={open,openLocal};
})();
