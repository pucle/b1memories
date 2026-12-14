'use strict';
window.B1VisualCMS = function(root, ctx){
  const { h, api, upload, U, toast, confirmBox, modal } = ctx;
  const DEFAULT_FILES = {
    '01':'/assets/photos/b1k40-01-640.webp','02':'/assets/photos/b1k40-02-640.webp','03':'/assets/photos/b1k40-03-640.webp',
    '04':'/assets/photos/b1k40-04-640.webp','05':'/assets/photos/b1k40-05-640.webp','06':'/assets/photos/b1k40-06-640.webp',
    '07':'/assets/photos/b1k40-07-640.webp','08':'/assets/photos/b1k40-08-640.webp','12':'/assets/photos/b1k40-12-640.webp',
    '13':'/assets/photos/b1k40-13-640.webp','14':'/assets/photos/b1k40-14-640.webp','16':'/assets/photos/b1k40-16-640.webp'
  };

  function mThumb(m){
    if(!m)return '';
    const f=m.thumb||m.file||'';
    return /^https?:\/\/|^\//.test(f)?f:U(f);
  }
  function mFull(m){
    if(!m)return '';
    const f=m.video||m.file||'';
    return /^https?:\/\/|^\//.test(f)?f:U(f);
  }
  function fmtDur(sec){
    const s=Math.max(0,Math.round(Number(sec)||0));
    return s?(Math.floor(s/60)+':'+(s%60<10?'0':'')+(s%60)):'VIDEO';
  }

  let memories=[], slotsCfg={pages:[],slots:[]};
  let curPage='home', curVp='desktop', selectedSlotId='';
  let libSearch='', libKind='all', libUsage='all', libSort='newest';
  let draftSlots={};       // slot_id -> [{memory_id, focal_x, focal_y, zoom}]
  let savedSlots={};
  let draftOrder=[];       // [memory_id, ...] cho /film-roll/
  let savedOrder=[];
  let undoStack=[], redoStack=[];
  let dragPayload=null;    // {source:'library'|'slot'|'gallery', memoryId, fromSlot?, fromIdx?}

  const cloneState=()=>({
    slots:JSON.parse(JSON.stringify(draftSlots)),
    order:draftOrder.slice()
  });
  function pushHistory(){
    undoStack.push(cloneState());
    if(undoStack.length>40)undoStack.shift();
    redoStack=[];
  }
  function dirtySlotIds(){
    return Object.keys(draftSlots).filter(sid=>JSON.stringify(draftSlots[sid]||[])!==JSON.stringify(savedSlots[sid]||[]));
  }
  function isOrderDirty(){
    return JSON.stringify(draftOrder)!==JSON.stringify(savedOrder);
  }
  function dirtyCount(){
    return dirtySlotIds().length+(isOrderDirty()?1:0);
  }
  function usageMap(){
    const mp={};
    for(const [sid,arr] of Object.entries(draftSlots)){
      (arr||[]).forEach(it=>{
        if(!mp[it.memory_id])mp[it.memory_id]=[];
        if(!mp[it.memory_id].includes(sid))mp[it.memory_id].push(sid);
      });
    }
    return mp;
  }
  const byId=id=>memories.find(m=>m.id===id);
  const slotById=id=>(slotsCfg.slots||[]).find(s=>s.id===id);

  function warnLeave(e){
    if(dirtyCount()>0){e.preventDefault();e.returnValue=''}
  }
  window.addEventListener('beforeunload',warnLeave);

  function previewModal(m){
    const body=h('div',{class:'vcms-pv-wrap'},
      m.video
        ? h('video',{src:mFull(m),poster:mThumb(m),controls:true,playsInline:true,class:'vcms-pv-media'})
        : h('img',{src:mFull(m),alt:m.title||'',class:'vcms-pv-media'}),
      h('p',{class:'mute'},(m.video?'Video':'Ảnh')+(m.duration?' · '+fmtDur(m.duration):'')+(m.caption?' · '+m.caption:''))
    );
    const {close}=modal(m.title||'Xem trước media',body,[h('button',{class:'btn',type:'button',onclick:()=>close()},'Đóng')],true);
  }

  function changeThumb(m){
    const inp=h('input',{type:'file',accept:'image/jpeg,image/png,image/webp'});
    inp.onchange=async()=>{
      const f=inp.files&&inp.files[0];if(!f)return;
      try{
        const fd=new FormData();fd.set('file',f);
        await upload('/memories/'+m.id+'/thumb',fd);
        toast('Đã cập nhật ảnh đại diện (thumbnail)');
        await reloadData();
      }catch(e){toast(e.message,1)}
    };
    inp.click();
  }

  async function deleteFromLibrary(m){
    const used=usageMap()[m.id]||[];
    const warn=used.length
      ? `Tệp này đang hiển thị ở ${used.length} vị trí trên web. Xóa vĩnh viễn khỏi kho dữ liệu sẽ gỡ tệp khỏi mọi vị trí đó. Tiếp tục?`
      : 'Xóa vĩnh viễn tệp này khỏi kho dữ liệu (Storage/DB)?';
    if(!(await confirmBox(warn,'Xóa vĩnh viễn')))return;
    try{
      await api('/memories/'+m.id,{method:'DELETE'});
      toast('Đã xóa vĩnh viễn khỏi kho');
      await reloadData();
    }catch(e){toast(e.message,1)}
  }

  function dropIntoSlot(slotId, payload, replaceIdx){
    const slot=slotById(slotId);if(!slot)return;
    const cap=Math.max(1,Number(slot.capacity||1));
    pushHistory();
    const cur=(draftSlots[slotId]||[]).slice();
    if(payload.source==='library'){
      const item={memory_id:payload.memoryId,focal_x:50,focal_y:50,zoom:1.0};
      if(cap===1){
        draftSlots[slotId]=[item];
      }else if(typeof replaceIdx==='number'&&replaceIdx>=0&&replaceIdx<cur.length){
        cur[replaceIdx]=item;
        draftSlots[slotId]=cur;
      }else{
        const existingIdx=cur.findIndex(x=>x.memory_id===payload.memoryId);
        if(existingIdx>=0)cur.splice(existingIdx,1);
        cur.push(item);
        draftSlots[slotId]=cur.slice(0,cap);
      }
      selectedSlotId=slotId;
      toast('Đã đưa vào "'+slot.label+'" (chưa lưu)');
    }else if(payload.source==='slot'&&payload.fromSlot===slotId){
      const from=payload.fromIdx;
      const to=typeof replaceIdx==='number'?replaceIdx:cur.length-1;
      if(from>=0&&from<cur.length&&to>=0&&to<cur.length&&from!==to){
        const [mv]=cur.splice(from,1);
        cur.splice(to,0,mv);
        draftSlots[slotId]=cur;
      }
    }
    render();
  }

  function reorderGallery(fromId, toId){
    if(fromId===toId)return;
    const fi=draftOrder.indexOf(fromId),ti=draftOrder.indexOf(toId);
    if(fi<0||ti<0)return;
    pushHistory();
    const [mv]=draftOrder.splice(fi,1);
    draftOrder.splice(ti,0,mv);
    render();
  }

  async function saveAll(){
    const changedSlots=dirtySlotIds();
    const ordChanged=isOrderDirty();
    if(!changedSlots.length&&!ordChanged){toast('Không có thay đổi nào cần lưu');return}
    try{
      for(const sid of changedSlots){
        await api('/admin/slots/'+encodeURIComponent(sid),{method:'PUT',json:{items:draftSlots[sid]||[]}});
      }
      if(ordChanged){
        await api('/admin/memories/reorder',{method:'POST',json:{ids:draftOrder}});
      }
      savedSlots=JSON.parse(JSON.stringify(draftSlots));
      savedOrder=draftOrder.slice();
      toast('Đã lưu & xuất bản lên website thật!');
      render();
    }catch(e){toast(e.message,1)}
  }

  function renderLibrary(){
    const uMap=usageMap();
    const filtered=memories.filter(m=>{
      if(libKind==='photo'&&m.video)return false;
      if(libKind==='video'&&!m.video)return false;
      const used=(uMap[m.id]||[]).length>0;
      if(libUsage==='used'&&!used)return false;
      if(libUsage==='unused'&&used)return false;
      if(libSearch){
        const q=libSearch.toLowerCase();
        if(!(m.title||'').toLowerCase().includes(q)&&!(m.caption||'').toLowerCase().includes(q))return false;
      }
      return true;
    }).sort((a,b)=>{
      if(libSort==='oldest')return a.id-b.id;
      if(libSort==='order')return draftOrder.indexOf(a.id)-draftOrder.indexOf(b.id);
      return b.id-a.id;
    });

    const qInp=h('input',{placeholder:'Tìm tên ảnh / chú thích…',value:libSearch,oninput:e=>{libSearch=e.target.value;render()}});
    const kSel=h('select',{onchange:e=>{libKind=e.target.value;render()}},
      h('option',{value:'all',selected:libKind==='all'},'Tất cả loại'),
      h('option',{value:'photo',selected:libKind==='photo'},'Chỉ ảnh'),
      h('option',{value:'video',selected:libKind==='video'},'Chỉ video')
    );
    const uSel=h('select',{onchange:e=>{libUsage=e.target.value;render()}},
      h('option',{value:'all',selected:libUsage==='all'},'Mọi trạng thái'),
      h('option',{value:'used',selected:libUsage==='used'},'Đang dùng trên web'),
      h('option',{value:'unused',selected:libUsage==='unused'},'Chưa gắn vị trí')
    );
    const sSel=h('select',{onchange:e=>{libSort=e.target.value;render()}},
      h('option',{value:'newest',selected:libSort==='newest'},'Mới nhất'),
      h('option',{value:'oldest',selected:libSort==='oldest'},'Cũ nhất'),
      h('option',{value:'order',selected:libSort==='order'},'Thứ tự Cuộn phim')
    );

    const grid=h('div',{class:'vcms-lib-grid'},
      ...(filtered.length?filtered.map(m=>{
        const usedSlots=uMap[m.id]||[];
        const card=h('div',{
          class:'vcms-mcard',
          draggable:true,
          title:'Kéo thả vào bất kỳ vị trí nào trên bản xem trước website bên phải'
        },
          h('div',{class:'vcms-mthumb',onclick:()=>previewModal(m)},
            h('img',{src:mThumb(m),alt:m.title||'',loading:'lazy'}),
            m.video?h('span',{class:'vcms-vtag'},'▶ '+fmtDur(m.duration)):null,
            usedSlots.length?h('span',{class:'vcms-utag'},usedSlots.length+' vị trí'):null
          ),
          h('div',{class:'vcms-minfo'},
            h('b',{},m.title||('Media #'+m.id)),
            h('div',{class:'vcms-macts'},
              h('button',{type:'button',class:'vcms-mini',onclick:()=>changeThumb(m)},'Đổi ảnh bìa'),
              h('button',{type:'button',class:'vcms-mini errtxt',onclick:()=>deleteFromLibrary(m)},'Xóa kho')
            )
          )
        );
        card.addEventListener('dragstart',e=>{
          dragPayload={source:'library',memoryId:m.id};
          card.classList.add('is-dragging');
          if(e.dataTransfer){e.dataTransfer.effectAllowed='copyMove';e.dataTransfer.setData('text/plain',String(m.id))}
        });
        card.addEventListener('dragend',()=>{dragPayload=null;card.classList.remove('is-dragging')});
        return card;
      }):[h('p',{class:'mute'},'Không có ảnh/video nào phù hợp bộ lọc.')])
    );

    return h('aside',{class:'vcms-lib'},
      h('div',{class:'vcms-lib-head'},
        h('h3',{},'Kho Media ('+memories.length+')'),
        h('small',{class:'mute'},'Kéo trực tiếp ảnh/video sang bản xem trước bên phải')
      ),
      h('div',{class:'vcms-lib-filters'},qInp,kSel,uSel,sSel),
      grid
    );
  }

  function renderInspector(){
    if(!selectedSlotId||curPage==='film-roll')return null;
    const slot=slotById(selectedSlotId);if(!slot)return null;
    const items=draftSlots[selectedSlotId]||[];
    const cap=Math.max(1,Number(slot.capacity||1));

    return h('div',{class:'vcms-insp'},
      h('div',{class:'vcms-insp-head'},
        h('div',{},
          h('strong',{},slot.label+' '),
          h('code',{},slot.id),
          h('span',{class:'mute'},` · Tối đa ${cap} mục · Tỉ lệ ${slot.ratio_1440}`)
        ),
        h('button',{type:'button',class:'btn sm',onclick:()=>{selectedSlotId='';render()}},'Đóng bảng')
      ),
      items.length
        ? h('div',{class:'vcms-insp-list'},...items.map((it,idx)=>{
            const m=byId(it.memory_id);
            const fx=Math.round(it.focal_x??50),fy=Math.round(it.focal_y??50),zm=Number(it.zoom||1);
            const focalBox=h('div',{class:'vcms-focal-box',title:'Bấm vào ảnh để đặt tâm lấy nét (focal point)'},
              h('img',{src:m?mThumb(m):'',style:`object-position:${fx}% ${fy}%;transform:scale(${zm})`}),
              h('span',{class:'vcms-focal-dot',style:`left:${fx}%;top:${fy}%`})
            );
            focalBox.onclick=e=>{
              const r=focalBox.getBoundingClientRect();
              pushHistory();
              it.focal_x=Math.max(0,Math.min(100,Math.round(((e.clientX-r.left)/r.width)*100)));
              it.focal_y=Math.max(0,Math.min(100,Math.round(((e.clientY-r.top)/r.height)*100)));
              render();
            };
            const zmInp=h('input',{type:'range',min:'1',max:'2.5',step:'0.05',value:String(zm),oninput:e=>{it.zoom=Number(e.target.value);render()}});
            return h('div',{class:'vcms-insp-item'},
              focalBox,
              h('div',{class:'vcms-insp-meta'},
                h('b',{},(idx+1)+'. '+(m?(m.title||'Media #'+m.id):'#'+it.memory_id)),
                h('small',{class:'mute'},`Tâm: ${fx}%, ${fy}% · Phóng: ${zm.toFixed(2)}×`),
                h('label',{class:'vcms-zoom-row'},h('span',{},'Phóng to'),zmInp),
                h('div',{class:'vcms-insp-acts'},
                  idx>0?h('button',{type:'button',class:'btn sm',onclick:()=>{pushHistory();const a=draftSlots[selectedSlotId];[a[idx-1],a[idx]]=[a[idx],a[idx-1]];render()}},'← Lên'):null,
                  idx<items.length-1?h('button',{type:'button',class:'btn sm',onclick:()=>{pushHistory();const a=draftSlots[selectedSlotId];[a[idx+1],a[idx]]=[a[idx],a[idx+1]];render()}},'Xuống →'):null,
                  h('button',{type:'button',class:'btn sm danger',onclick:()=>{pushHistory();draftSlots[selectedSlotId]=items.filter((_,j)=>j!==idx);render()}},'Gỡ khỏi vị trí này')
                )
              )
            );
          }))
        : h('p',{class:'mute'},'Vị trí này đang dùng ảnh mặc định của lớp. Kéo ảnh từ Kho Media bên trái thả vào đây để thay thế.')
    );
  }

  function renderPreview(){
    const pages=[...(slotsCfg.pages||[]),{id:'film-roll',url:'/film-roll/',label:'Cuộn phim (Sắp xếp album)'}];
    const dirty=dirtyCount();

    const pageTabs=h('div',{class:'vcms-ptabs'},...pages.map(p=>{
      const pSlots=(slotsCfg.slots||[]).filter(s=>s.page===p.id);
      const pDirty=p.id==='film-roll'?(isOrderDirty()?1:0):pSlots.filter(s=>dirtySlotIds().includes(s.id)).length;
      return h('button',{
        type:'button',
        class:curPage===p.id?'on':'',
        onclick:()=>{curPage=p.id;selectedSlotId='';render()}
      },p.label,pDirty?h('span',{class:'pill'},String(pDirty)):null);
    }));

    const toolbar=h('div',{class:'vcms-bar'},
      h('div',{class:'vcms-vp-sw'},
        h('button',{type:'button',class:'btn sm'+(curVp==='desktop'?' pri':''),onclick:()=>{curVp='desktop';render()}},'Desktop 1440'),
        h('button',{type:'button',class:'btn sm'+(curVp==='mobile'?' pri':''),onclick:()=>{curVp='mobile';render()}},'Mobile 390')
      ),
      h('span',{class:'vcms-state '+(dirty?'is-dirty':'is-saved')},dirty?`Chưa lưu (${dirty} vùng thay đổi)`:'Đã đồng bộ với website'),
      h('div',{class:'vcms-hist'},
        h('button',{type:'button',class:'btn sm',disabled:!undoStack.length,onclick:()=>{if(!undoStack.length)return;redoStack.push(cloneState());const st=undoStack.pop();draftSlots=st.slots;draftOrder=st.order;render()}},'Hoàn tác'),
        h('button',{type:'button',class:'btn sm',disabled:!redoStack.length,onclick:()=>{if(!redoStack.length)return;undoStack.push(cloneState());const st=redoStack.pop();draftSlots=st.slots;draftOrder=st.order;render()}},'Làm lại'),
        h('button',{type:'button',class:'btn sm',disabled:!dirty,onclick:()=>{pushHistory();draftSlots=JSON.parse(JSON.stringify(savedSlots));draftOrder=savedOrder.slice();render()}},'Hủy thay đổi'),
        h('button',{type:'button',class:'btn sm pri',disabled:!dirty,onclick:saveAll},'Lưu & xuất bản')
      )
    );

    let canvasBody;
    if(curPage==='film-roll'){
      const ordered=draftOrder.map(byId).filter(Boolean);
      canvasBody=h('div',{class:'vcms-roll-wrap'},
        h('p',{class:'mute'},'Kéo thả trực tiếp các thẻ ảnh/video bên dưới để đổi thứ tự hiển thị trên trang Cuộn phim (/film-roll/), sau đó bấm "Lưu & xuất bản".'),
        h('div',{class:'vcms-roll-grid'},...ordered.map((m,idx)=>{
          const tile=h('div',{class:'vcms-rtile',draggable:true},
            h('img',{src:mThumb(m),alt:m.title||''}),
            m.video?h('span',{class:'vcms-vtag'},'▶ '+fmtDur(m.duration)):null,
            h('span',{class:'vcms-rno'},String(idx+1).padStart(2,'0')),
            h('div',{class:'vcms-rcap'},m.title||('Media #'+m.id))
          );
          tile.addEventListener('dragstart',e=>{
            dragPayload={source:'gallery',memoryId:m.id};
            tile.classList.add('is-dragging');
            if(e.dataTransfer)e.dataTransfer.setData('text/plain',String(m.id));
          });
          tile.addEventListener('dragend',()=>{dragPayload=null;tile.classList.remove('is-dragging')});
          tile.addEventListener('dragover',e=>{if(dragPayload&&dragPayload.source==='gallery'){e.preventDefault();tile.classList.add('is-drop-ok')}});
          tile.addEventListener('dragleave',()=>tile.classList.remove('is-drop-ok'));
          tile.addEventListener('drop',e=>{
            e.preventDefault();tile.classList.remove('is-drop-ok');
            if(dragPayload&&dragPayload.source==='gallery')reorderGallery(dragPayload.memoryId,m.id);
          });
          return tile;
        }))
      );
    }else{
      const pageSlots=(slotsCfg.slots||[]).filter(s=>s.page===curPage);
      const pgMeta=(slotsCfg.pages||[]).find(p=>p.id===curPage);
      canvasBody=h('div',{class:'vcms-page-canvas'},
        h('div',{class:'vcms-page-banner'},
          h('strong',{},pgMeta?pgMeta.label:curPage),
          h('span',{class:'mute'},' · '+((pgMeta&&pgMeta.url)||'/')),
          pgMeta?h('a',{href:pgMeta.url,target:'_blank',class:'vcms-open-live'},'Mở trang thật ↗'):null
        ),
        ...pageSlots.map(slot=>{
          const items=draftSlots[slot.id]||[];
          const cap=Math.max(1,Number(slot.capacity||1));
          const isDirty=dirtySlotIds().includes(slot.id);
          const isSel=selectedSlotId===slot.id;
          const ratio=(curVp==='mobile'?slot.ratio_390:slot.ratio_1440)||'4 / 3';

          const slotBox=h('section',{
            class:'vcms-slot'+(isSel?' is-sel':'')+(isDirty?' is-dirty':''),
            'data-slot-id':slot.id,
            onclick:()=>{selectedSlotId=slot.id;render()}
          },
            h('div',{class:'vcms-slot-hd'},
              h('div',{},h('b',{},slot.label),h('small',{class:'mute'},` (${items.length}/${cap}) · ${slot.id}`)),
              h('span',{class:'vcms-slot-hint'},isDirty?'Đã chỉnh (chưa lưu)':'Thả ảnh/video vào đây')
            ),
            h('div',{class:'vcms-slot-grid'+(cap===1?' is-one':'')},
              ...(items.length
                ? items.map((it,idx)=>{
                    const m=byId(it.memory_id);
                    const fx=Math.round(it.focal_x??50),fy=Math.round(it.focal_y??50),zm=Number(it.zoom||1);
                    const cell=h('div',{class:'vcms-scell',style:`aspect-ratio:${ratio}`,draggable:cap>1},
                      h('img',{src:m?mThumb(m):'',alt:m?(m.title||''):'',style:`object-position:${fx}% ${fy}%;transform:scale(${zm})`}),
                      m&&m.video?h('span',{class:'vcms-vtag'},'▶ '+fmtDur(m.duration)):null,
                      h('span',{class:'vcms-rno'},String(idx+1))
                    );
                    cell.addEventListener('dragstart',e=>{
                      e.stopPropagation();
                      dragPayload={source:'slot',memoryId:it.memory_id,fromSlot:slot.id,fromIdx:idx};
                      cell.classList.add('is-dragging');
                    });
                    cell.addEventListener('dragend',()=>{dragPayload=null;cell.classList.remove('is-dragging')});
                    cell.addEventListener('dragover',e=>{
                      if(dragPayload&&(dragPayload.source==='library'||(dragPayload.source==='slot'&&dragPayload.fromSlot===slot.id))){
                        e.preventDefault();e.stopPropagation();cell.classList.add('is-drop-ok');
                      }
                    });
                    cell.addEventListener('dragleave',()=>cell.classList.remove('is-drop-ok'));
                    cell.addEventListener('drop',e=>{
                      e.preventDefault();e.stopPropagation();cell.classList.remove('is-drop-ok');
                      if(dragPayload)dropIntoSlot(slot.id,dragPayload,idx);
                    });
                    return cell;
                  })
                : (slot.defaults||[{no:'01'}]).slice(0,cap).map(df=>
                    h('div',{class:'vcms-scell is-default',style:`aspect-ratio:${ratio}`},
                      h('img',{src:DEFAULT_FILES[df.no]||'/assets/photos/b1k40-01-640.webp',alt:'Ảnh mặc định'}),
                      h('span',{class:'vcms-def-lbl'},'Mặc định · Khung '+(df.no||'—'))
                    )
                  )
              )
            )
          );

          slotBox.addEventListener('dragover',e=>{
            if(dragPayload&&(dragPayload.source==='library'||(dragPayload.source==='slot'&&dragPayload.fromSlot===slot.id))){
              e.preventDefault();slotBox.classList.add('is-drop-ok');
            }
          });
          slotBox.addEventListener('dragleave',()=>slotBox.classList.remove('is-drop-ok'));
          slotBox.addEventListener('drop',e=>{
            e.preventDefault();slotBox.classList.remove('is-drop-ok');
            if(dragPayload)dropIntoSlot(slot.id,dragPayload);
          });
          return slotBox;
        })
      );
    }

    return h('div',{class:'vcms-stage'},
      pageTabs,
      toolbar,
      h('div',{class:'vcms-frame is-'+curVp},canvasBody),
      renderInspector()
    );
  }

  function render(){
    root.replaceChildren(
      h('div',{class:'top'},h('h2',{},'Biên tập trực quan (Visual Media CMS)')),
      h('div',{class:'vcms-shell'},renderLibrary(),renderPreview())
    );
  }

  async function reloadData(){
    const [mems,sc]=await Promise.all([api('/memories'),api('/slots')]);
    memories=mems||[];
    slotsCfg=sc||{pages:[],slots:[]};
    const map={};
    (slotsCfg.slots||[]).forEach(s=>{map[s.id]=[]});
    memories.forEach(m=>{
      (m.placements||[]).forEach(pl=>{
        if(!map[pl.slot_id])map[pl.slot_id]=[];
        map[pl.slot_id].push({memory_id:m.id,ord:pl.ord||0,focal_x:pl.focal_x??50,focal_y:pl.focal_y??50,zoom:pl.zoom??1.0});
      });
    });
    Object.keys(map).forEach(k=>map[k].sort((a,b)=>(a.ord||0)-(b.ord||0)));
    Object.keys(map).forEach(k=>{map[k]=map[k].map(({memory_id,focal_x,focal_y,zoom})=>({memory_id,focal_x,focal_y,zoom}))});
    draftSlots=JSON.parse(JSON.stringify(map));
    savedSlots=JSON.parse(JSON.stringify(map));
    draftOrder=memories.map(m=>m.id);
    savedOrder=draftOrder.slice();
    undoStack=[];redoStack=[];
    render();
  }

  reloadData().catch(e=>root.replaceChildren(h('p',{class:'empty'},e.message)));
};
