"use strict";
const $=s=>document.querySelector(s);
const BRL=v=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const norm=s=>(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const esc=s=>String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const LOJAS={mercadolivre:"Mercado Livre",shopee:"Shopee",amazon:"Amazon",magalu:"Magalu",kabum:"KaBuM",terabyte:"Terabyte",pichau:"Pichau"};

/* Slot types: keywords that match, words that block (matcher honesto) */
const TIPOS={
 sofa:{nome:"Sofá",kw:["sofa"],block:["poltrona","manta","capa","almofada"]},
 tv:{nome:"Smart TV",kw:["smart tv","tv "],block:["suporte","rack","painel"]},
 mesa:{nome:"Mesa de Jantar",kw:["mesa de jantar","mesa jantar"],block:["jogo de jantar","aparelho de jantar","prato","talher"]},
 poltrona:{nome:"Poltrona",kw:["poltrona"],block:["capa"]},
 cama:{nome:"Cama Casal",kw:["cama casal","cama box","colchao"],block:["manta","lencol","jogo de cama","roupa de cama","cobertor"]},
 roupaCama:{nome:"Roupa de Cama",kw:["manta","cobertor","jogo de cama","lencol"],block:[]},
 guardaRoupa:{nome:"Guarda-roupa",kw:["guarda-roupa","guarda roupa","armario"],block:["organizador"]},
 ventilador:{nome:"Ventilador / Ar",kw:["ventilador","ar condicionado","ar-condicionado","climatizador"],block:[]},
 geladeira:{nome:"Geladeira",kw:["geladeira","refrigerador"],block:["organizador","adesivo"]},
 airfryer:{nome:"Air Fryer",kw:["air fryer","fritadeira"],block:[]},
 jogoJantar:{nome:"Jogo de Jantar",kw:["jogo de jantar","aparelho de jantar","jogo de pratos"],block:[]},
 panelas:{nome:"Panelas / Facas",kw:["panela","jogo de facas","facas tramontina"],block:["cafeteira","capsula","nescafe","dolce"]},
 cafeteira:{nome:"Cafeteira",kw:["cafeteira"],block:["capsula"]},
 balanca:{nome:"Balança",kw:["balanca"],block:[]},
 escova:{nome:"Secador / Escova",kw:["escova secadora","secador"],block:[]},
 chuveiro:{nome:"Chuveiro / Espelho",kw:["chuveiro","espelho"],block:[]},
 churrasqueira:{nome:"Churrasqueira",kw:["churrasqueira"],block:[]},
 lavadora:{nome:"Lavanderia",kw:["maquina de lavar","lavadora","tanquinho"],block:[]},
 novo:{nome:"Novo espaço",kw:[],block:[]}
};
const ROOM_TEMPLATES={
 sala:{nome:"Sala de Estar",slots:["sofa","mesa","tv","poltrona"]},
 quarto:{nome:"Quarto Casal",slots:["cama","guardaRoupa","ventilador","roupaCama"]},
 cozinha:{nome:"Cozinha",slots:["geladeira","airfryer","jogoJantar","panelas","cafeteira"]},
 banheiro:{nome:"Banheiro",slots:["balanca","escova","chuveiro"]},
 varanda:{nome:"Varanda / Lavanderia",slots:["churrasqueira","lavadora"]}
};
let seq=100;
const uid=p=>p+(seq++);
function makeRoom(tipo,x,y,w,h){
 const t=ROOM_TEMPLATES[tipo];
 const pos=[[30,42],[68,34],[68,68],[30,74],[50,50]];
 return {id:uid("r"),tipo,nome:t.nome,x,y,w,h,visible:true,locked:false,accent:"",
  slots:t.slots.map((s,i)=>({id:uid("s"),tipo:s,ofertaId:null,x:pos[i%pos.length][0],y:pos[i%pos.length][1]}))};
}
function defaultState(){
 seq=100;
 return {rooms:[
  makeRoom("sala",0,0,52,52),makeRoom("quarto",52,0,48,52),
  makeRoom("cozinha",52,52,30,48),makeRoom("banheiro",82,52,18,48),makeRoom("varanda",0,52,52,48)
 ],selRoom:null,selSlot:null,tool:"select",zoom:1,panX:0,panY:0,grid:true,tab:"todos",sort:"off",query:""};
}
let ofertas=[],byId={};
let S=defaultState();
try{const saved=JSON.parse(localStorage.getItem("monte-unity-v1")||"null");
 if(saved&&Array.isArray(saved.rooms)&&saved.rooms.length){S=Object.assign(defaultState(),saved);
  const ids=new Set();let max=100;
  S.rooms.forEach(r=>{if(ids.has(r.id))r.id=uid("r");ids.add(r.id);
   r.slots.forEach(s=>{if(ids.has(s.id))s.id=uid("s");ids.add(s.id);});});
 }}catch(e){}

function desconto(o){return o.precoAntigo&&o.precoAntigo>o.preco?Math.round((1-o.preco/o.precoAntigo)*100):0}
function ativa(o){return o&&o.preco>0&&o.status!=="expirada"&&!(o.validade&&new Date(o.validade)<new Date())}
function matchSlot(tipo){
 const t=TIPOS[tipo];if(!t||!t.kw.length)return[];
 return ofertas.filter(o=>{const n=norm(o.titulo);
  return t.kw.some(k=>n.includes(norm(k)))&&!t.block.some(b=>n.includes(norm(b)));})
  .sort((a,b)=>desconto(b)-desconto(a));
}
function prefill(){
 const used=new Set();
 S.rooms.forEach(r=>r.slots.forEach(s=>{if(s.ofertaId)used.add(s.ofertaId)}));
 S.rooms.forEach(r=>r.slots.forEach(s=>{
  if(s.ofertaId&&byId[s.ofertaId])return;
  const cand=matchSlot(s.tipo).find(o=>!used.has(o.id));
  if(cand){s.ofertaId=cand.id;used.add(cand.id);}
 }));
}
function selRoomObj(){return S.rooms.find(r=>r.id===S.selRoom)||S.rooms[0]}
function selSlotObj(){const r=selRoomObj();return r?r.slots.find(s=>s.id===S.selSlot):null}
function toast(msg){const t=$("#toast");t.textContent=msg;t.style.display="block";clearTimeout(t._h);t._h=setTimeout(()=>t.style.display="none",3200)}
function save(silent){try{localStorage.setItem("monte-unity-v1",JSON.stringify(S))}catch(e){}
 if(!silent)toast("Projeto salvo neste aparelho.")}

/* ---------- Tools ---------- */
const ICONS={
 hand:'<path d="M8 12V5a1.5 1.5 0 0 1 3 0v6V4a1.5 1.5 0 0 1 3 0v7V5a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-4l-1.6-3.2A1.6 1.6 0 0 1 4.2 11L8 13"/>',
 cursor:'<path d="M5 3l14 7-6 2-2 6z"/>',wall:'<path d="M4 20V8l8-4 8 4v12"/><path d="M4 12h16M12 8v12"/>',
 ruler:'<rect x="3" y="9" width="18" height="6"/><path d="M7 9v3M11 9v3M15 9v3"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',slot:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 9v6M9 12h6"/>',
 eraser:'<path d="M5 15l8-9 6 6-5 5H8z"/><path d="M3 21h18"/>',
 paint:'<path d="M4 4h13v6H4zM17 7h3v6h-8v3"/><rect x="10" y="16" width="4" height="5"/>',
 zoom:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/>',
 grid:'<rect x="4" y="4" width="16" height="16"/><path d="M4 9h16M4 14h16M9 4v16M14 4v16"/>',
 eye:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 lock:'<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const svg=(n,cls)=>`<svg class="${cls||""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||""}</svg>`;
const TOOLS=[
 ["pan","Mover/Pan","hand"],["select","Selecionar Item","cursor"],["wall","Criar Parede","wall"],
 ["ruler","Régua/Medir","ruler"],["addRoom","Add Cômodo","plus"],["addSlot","Add Slot de Móvel","slot"],
 ["erase","Borracha/Remover","eraser"],["paint","Estilo/Pintar","paint"],["zoomTool","Zoom","zoom"],["grid","Camadas/Grid","grid"]
];
function renderTools(){
 $("#toolbox").innerHTML=TOOLS.map(([id,nome,ic])=>
  `<button class="tool ${S.tool===id?"on":""}" data-tool="${id}">${svg(ic)}${nome}</button>`).join("")+
  `<span class="toolMeta">Grid: 0,5m · Snap: On · Escala 1:50</span>`;
 document.querySelectorAll("[data-tool]").forEach(b=>b.onclick=()=>useTool(b.dataset.tool));
}
function useTool(id){
 if(id==="addRoom")return addRoom();
 if(id==="addSlot")return addSlot();
 if(id==="grid"){S.grid=!S.grid;$("#viewport").classList.toggle("noGrid",!S.grid);toast(S.grid?"Grid ligado.":"Grid desligado.");return}
 if(id==="zoomTool"){setZoom(S.zoom+0.15);return}
 if(id==="paint"){const r=selRoomObj();const cores=["","rgba(249,115,22,.14)","rgba(59,130,246,.14)","rgba(34,197,94,.13)","rgba(168,85,247,.14)"];
  r.accent=cores[(cores.indexOf(r.accent)+1)%cores.length];render();save(true);return}
 S.tool=id;renderTools();
 toast({pan:"Arraste a planta para mover.",select:"Clique num slot para selecionar. Arraste para reposicionar.",
  wall:"Clique num cômodo para selecionar; use Add Cômodo para criar outro.",
  ruler:"Clique em dois pontos da planta para medir.",
  erase:"Clique num slot para remover o item dele."}[id]||"");
}

/* ---------- Render ---------- */
function fixture(tipo){
 if(tipo==="banheiro")return `<svg class="fixture" style="right:4px;bottom:4px;width:64px" viewBox="0 0 60 40" fill="none" stroke="currentColor"><rect x="34" y="2" width="24" height="24"/><path d="M34 2l24 24M58 2L34 26"/><ellipse cx="14" cy="26" rx="8" ry="10"/><rect x="4" y="4" width="18" height="10" rx="4"/></svg>`;
 if(tipo==="cozinha")return `<svg class="fixture" style="left:4px;bottom:4px;width:80px" viewBox="0 0 80 26" fill="none" stroke="currentColor"><rect x="2" y="4" width="76" height="18"/><circle cx="58" cy="13" r="5"/><circle cx="70" cy="13" r="4"/><rect x="8" y="8" width="24" height="10"/></svg>`;
 if(tipo==="quarto")return `<svg class="fixture" style="left:6px;top:22px;width:70px" viewBox="0 0 70 44" fill="none" stroke="currentColor"><rect x="4" y="4" width="62" height="36"/><rect x="8" y="8" width="24" height="12"/><rect x="38" y="8" width="24" height="12"/></svg>`;
 if(tipo==="sala")return `<svg class="fixture" style="left:8px;bottom:6px;width:90px" viewBox="0 0 90 30" fill="none" stroke="currentColor"><rect x="4" y="4" width="82" height="22" stroke-dasharray="4 3"/></svg>`;
 return "";
}
function renderPlan(){
 const plan=$("#plan");
 plan.innerHTML=S.rooms.map(r=>`
  <div class="room ${r.id===S.selRoom?"sel":""} ${r.visible?"":"hiddenRoom"}" data-room="${r.id}"
   style="left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%;${r.accent?`background:${r.accent}`:""}">
   <span class="roomName">${esc(r.nome.toUpperCase())}</span>${fixture(r.tipo)}
   <span class="door" style="left:6px;bottom:0"></span>
   ${r.slots.map(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;const t=TIPOS[s.tipo]||TIPOS.novo;
    return `<button class="slot ${o?"filled":""} ${s.id===S.selSlot?"sel":""}" data-slot="${s.id}" data-roomid="${r.id}"
      style="left:${s.x}%;top:${s.y}%" title="${esc(t.nome)}">
     ${o?`<img src="${esc(o.imagem||(o.imagens||[])[0]||"")}" alt="" loading="lazy"><div class="nm">${esc(t.nome)}</div><div class="pr">${BRL(o.preco)}</div>`
        :`<div class="plus">+</div><div class="nm">${esc(t.nome)}</div><div class="hint">Clique para escolher</div>`}
    </button>`}).join("")}
  </div>`).join("");
 plan.querySelectorAll(".room").forEach(el=>el.addEventListener("pointerdown",e=>{
  if(e.target.closest(".slot"))return;
  selectRoom(el.dataset.room);
 }));
 plan.querySelectorAll(".slot").forEach(el=>{
  el.addEventListener("pointerdown",e=>slotPointer(e,el));
 });
 applyTransform();
}
function applyTransform(){
 $("#planWrap").style.transform=`translate(calc(-50% + ${S.panX}px),calc(-50% + ${S.panY}px)) scale(${S.zoom})`;
 $("#zoomLabel").textContent=Math.round(S.zoom*100)+"%";
}
function setZoom(z){S.zoom=Math.min(2.2,Math.max(.45,z));applyTransform()}
function selectRoom(id){S.selRoom=id;const r=selRoomObj();if(r&&!r.slots.some(s=>s.id===S.selSlot))S.selSlot=r.slots[0]?.id||null;render()}
function selectSlot(roomId,slotId){S.selRoom=roomId;S.selSlot=slotId;render()}

let drag=null,rulerPts=[];
function slotPointer(e,el){
 e.preventDefault();e.stopPropagation();
 const roomId=el.dataset.roomid,slotId=el.dataset.slot;
 const room=S.rooms.find(r=>r.id===roomId),slot=room.slots.find(s=>s.id===slotId);
 if(S.tool==="erase"){slot.ofertaId=null;selectSlot(roomId,slotId);save(true);toast("Item removido do slot.");return}
 selectSlot(roomId,slotId);
 if(room.locked||S.tool!=="select")return;
 const roomEl=el.closest(".room"),rect=roomEl.getBoundingClientRect();
 drag={slot,rect,moved:false};
 const move=ev=>{if(!drag)return;
  slot.x=Math.min(88,Math.max(12,(ev.clientX-rect.left)/rect.width*100));
  slot.y=Math.min(86,Math.max(16,(ev.clientY-rect.top)/rect.height*100));
  el.style.left=slot.x+"%";el.style.top=slot.y+"%";drag.moved=true;};
 const up=()=>{document.removeEventListener("pointermove",move);document.removeEventListener("pointerup",up);
  if(drag&&drag.moved)save(true);drag=null;};
 document.addEventListener("pointermove",move);document.addEventListener("pointerup",up);
}
$("#viewport").addEventListener("pointerdown",e=>{
 if(e.target.closest(".slot"))return;
 if(S.tool==="ruler"){
  const rect=$("#plan").getBoundingClientRect();
  rulerPts.push([(e.clientX-rect.left)/rect.width*9,(e.clientY-rect.top)/rect.height*6.75]);
  if(rulerPts.length===2){const d=Math.hypot(rulerPts[0][0]-rulerPts[1][0],rulerPts[0][1]-rulerPts[1][1]);
   toast("Distância: "+d.toFixed(2).replace(".",",")+" m");rulerPts=[];}
  return;
 }
 if(S.tool!=="pan")return;
 const sx=e.clientX-S.panX,sy=e.clientY-S.panY;
 const move=ev=>{S.panX=ev.clientX-sx;S.panY=ev.clientY-sy;applyTransform()};
 const up=()=>{document.removeEventListener("pointermove",move);document.removeEventListener("pointerup",up);save(true)};
 document.addEventListener("pointermove",move);document.addEventListener("pointerup",up);
});
$("#zoomIn").onclick=()=>setZoom(S.zoom+.15);
$("#zoomOut").onclick=()=>setZoom(S.zoom-.15);
$("#fitBtn").onclick=()=>{S.zoom=1;S.panX=0;S.panY=0;applyTransform();save(true)};

function totals(){
 let total=0,eco=0,itens=0;const porComodo={};
 S.rooms.forEach(r=>{porComodo[r.id]=0;r.slots.forEach(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;
  if(o){total+=o.preco;porComodo[r.id]+=o.preco;itens++;
   if(o.precoAntigo>o.preco)eco+=o.precoAntigo-o.preco;}})});
 return{total,eco,itens,porComodo};
}
function renderTree(){
 const t=totals();
 $("#tree").innerHTML=`<div class="roomHead"><b>Casa Inteira</b><span class="muted">(${t.itens} itens)</span></div>`+
 S.rooms.map(r=>`
  <div class="roomNode">
   <button class="roomHead ${r.id===S.selRoom?"sel":""}" data-tree-room="${r.id}">
    <span>${esc(r.nome)}</span><span class="muted">(${r.slots.filter(s=>s.ofertaId).length} itens)</span>
    <span style="margin-left:auto" data-eye="${r.id}" title="Mostrar/ocultar">${svg("eye","ic")}</span>
    <span data-lock="${r.id}" title="Travar/destravar" style="opacity:${r.locked?1:.35}">${svg("lock","ic")}</span>
   </button>
   ${r.slots.map(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;const tp=TIPOS[s.tipo]||TIPOS.novo;
    return `<button class="slotNode ${s.id===S.selSlot?"sel":""}" data-tree-slot="${s.id}" data-tree-roomid="${r.id}">
     <span class="${o?"chk":"muted"}">${o?"✓":"+"}</span><span>${esc(tp.nome)}${o?"":" (vazio)"}</span>
     ${o?`<span class="pr">${BRL(o.preco)}</span>`:""}</button>`}).join("")}
  </div>`).join("");
 document.querySelectorAll("[data-tree-room]").forEach(b=>b.onclick=e=>{
  const eye=e.target.closest("[data-eye]"),lock=e.target.closest("[data-lock]");
  const r=S.rooms.find(x=>x.id===b.dataset.treeRoom);
  if(eye){r.visible=!r.visible;render();save(true);return}
  if(lock){r.locked=!r.locked;render();save(true);return}
  selectRoom(r.id);});
 document.querySelectorAll("[data-tree-slot]").forEach(b=>b.onclick=()=>selectSlot(b.dataset.treeRoomid,b.dataset.treeSlot));
 $("#total").textContent=BRL(t.total);
 $("#eco").textContent=t.itens?`Economia: ${BRL(t.eco)} · ${t.itens} itens`:"Escolha itens na planta";
 const max=Math.max(1,...Object.values(t.porComodo));
 $("#bars").innerHTML=S.rooms.map(r=>`<div class="barRow">${esc(r.nome)} <span class="muted">${BRL(t.porComodo[r.id]||0)}</span>
  <div class="bar"><i style="width:${(t.porComodo[r.id]||0)/max*100}%"></i></div></div>`).join("");
}

/* ---------- Catalog ---------- */
const TABS=[["todos","Todos"],["sofas","Sofás"],["tvs","TVs"],["eletros","Eletros"],["quarto","Quarto"],["cozinha","Cozinha"]];
const TAB_KW={sofas:["sofa","poltrona"],tvs:["smart tv","tv "],eletros:["geladeira","air fryer","fritadeira","cafeteira","ventilador","ar condicionado","lavadora","maquina de lavar"],
 quarto:["cama","guarda-roupa","manta","colchao","ventilador"],cozinha:["geladeira","air fryer","panela","facas","cafeteira","jogo de jantar","copo"]};
function catalogItems(){
 const slot=selSlotObj();let items;
 if(S.query){const q=norm(S.query);items=ofertas.filter(o=>norm(o.titulo).includes(q));}
 else if(S.tab!=="todos"){items=ofertas.filter(o=>TAB_KW[S.tab].some(k=>norm(o.titulo).includes(norm(k))));}
 else if(slot&&slot.tipo!=="novo"){items=matchSlot(slot.tipo);}
 else items=[...ofertas];
 items=items.filter(ativa);
 items.sort((a,b)=>S.sort==="price"?a.preco-b.preco:desconto(b)-desconto(a));
 return items.slice(0,30);
}
function renderCatalog(){
 $("#tabs").innerHTML=TABS.map(([id,n])=>`<button class="tab ${S.tab===id?"on":""}" data-tab="${id}">${n}</button>`).join("");
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{S.tab=b.dataset.tab;S.query="";$("#catSearch").value="";renderCatalog()});
 $("#sortPrice").classList.toggle("on",S.sort==="price");
 $("#sortOff").classList.toggle("on",S.sort==="off");
 const slot=selSlotObj(),items=catalogItems();
 $("#catalog").innerHTML=items.length?items.map(o=>`
  <article class="card"><img src="${esc(o.imagem||(o.imagens||[])[0]||"")}" alt="" loading="lazy">
   <div class="cardBody"><b>${esc(o.titulo.replace(/\s*-\s*R\$.*$/,""))}</b>
    ${o.precoAntigo>o.preco?`<span class="old">${BRL(o.precoAntigo)}</span><br>`:""}
    <span class="price">${BRL(o.preco)}</span> ${desconto(o)?`<span class="off">${desconto(o)}% OFF</span>`:""}
    <div class="store">${esc(LOJAS[o.loja]||o.loja||"")}</div>
    <button class="addBtn" data-add="${o.id}">Adicionar à Planta</button><div style="clear:both"></div>
   </div></article>`).join("")
  :`<div class="empty">Sem oferta ativa para <b>${esc(slot?(TIPOS[slot.tipo]||{}).nome||"este slot":"esta busca")}</b> no momento.<br>
     Nada inventado por aqui. Tente outra aba, busque um similar ou veja as ofertas do site.<br><br>
     <a href="index.html" style="color:#fb923c;font-weight:700">Ver ofertas do site →</a></div>`;
 document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>addToPlant(b.dataset.add));
}
function addToPlant(ofertaId){
 let slot=selSlotObj();const room=selRoomObj();
 if(!slot){slot={id:uid("s"),tipo:"novo",ofertaId:null,x:50,y:50};room.slots.push(slot);}
 slot.ofertaId=ofertaId;S.selSlot=slot.id;render();save(true);
 toast("Adicionado à planta: "+(TIPOS[slot.tipo]||TIPOS.novo).nome);
}
$("#catSearch").addEventListener("input",e=>{S.query=e.target.value;renderCatalog()});
$("#sortPrice").onclick=()=>{S.sort="price";renderCatalog()};
$("#sortOff").onclick=()=>{S.sort="off";renderCatalog()};
$("#topSearchBtn").onclick=()=>{S.query=$("#topSearch").value;$("#catSearch").value=S.query;renderCatalog()};
$("#topSearch").addEventListener("keydown",e=>{if(e.key==="Enter")$("#topSearchBtn").click()});

/* ---------- Actions ---------- */
function addRoom(){
 const tipos=Object.keys(ROOM_TEMPLATES);
 const tipo=tipos[S.rooms.length%tipos.length];
 const r=makeRoom(tipo,4,4,42,42);r.nome=ROOM_TEMPLATES[tipo].nome+" "+(S.rooms.filter(x=>x.tipo===tipo).length+1);
 S.rooms.push(r);S.selRoom=r.id;S.selSlot=r.slots[0]?.id;prefill();render();save(true);
 toast("Cômodo adicionado: "+r.nome+". Arraste os slots para posicionar.");
}
function addSlot(){
 const r=selRoomObj();if(!r)return;
 const s={id:uid("s"),tipo:"novo",ofertaId:null,x:50,y:50};
 r.slots.push(s);S.selSlot=s.id;S.tab="todos";S.query="";render();save(true);
 toast("Novo espaço criado. Escolha um produto no catálogo.");
}
$("#addRoomBtn").onclick=addRoom;
$("#saveBtn").onclick=()=>save(false);
function budgetText(){
 const t=totals();let lines=["Monte a sua casa — Drop de Ofertas Kynos",""];
 S.rooms.forEach(r=>{const items=r.slots.map(s=>s.ofertaId?byId[s.ofertaId]:null).filter(Boolean);
  if(!items.length)return;lines.push(r.nome+":");
  items.forEach(o=>lines.push(`- ${o.titulo.replace(/\s*-\s*R\$.*$/,"")} — ${BRL(o.preco)} — ${o.link}`));});
 lines.push("",`Total: ${BRL(t.total)} · Economia: ${BRL(t.eco)}`,"Site: https://ofertas.kynoslabs.com.br/monte.html","#publi");
 return lines.join("\n");
}
async function copyText(txt,msg){
 try{await navigator.clipboard.writeText(txt);toast(msg)}
 catch(e){prompt("Copie seu orçamento:",txt)}
}
$("#shareBtn").onclick=async()=>{
 const txt=budgetText();
 if(navigator.share){try{await navigator.share({title:"Monte a sua casa",text:txt});return}catch(e){}}
 copyText(txt,"Orçamento copiado para compartilhar.");
};
$("#exportBtn").onclick=()=>copyText(budgetText(),"Orçamento exportado (copiado).");
$("#finishBtn").onclick=()=>{
 const t=totals();
 const items=[];S.rooms.forEach(r=>r.slots.forEach(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;if(o)items.push([r,o])}));
 $("#modalBody").innerHTML=items.length?
  items.map(([r,o])=>`<a href="${esc(o.link)}" target="_blank" rel="noopener sponsored"><b>${esc(r.nome)}</b> · ${esc(o.titulo.replace(/\s*-\s*R\$.*$/,""))}<br><span style="color:#fb923c;font-weight:800">${BRL(o.preco)}</span> <span class="muted">${esc(LOJAS[o.loja]||"")}</span></a>`).join("")+
  `<p><b>Total: ${BRL(t.total)}</b> · Economia: ${BRL(t.eco)}</p><p class="muted">Links de afiliado. #publi</p>`
  :`<p class="muted">Nenhum item na planta ainda. Clique num slot e adicione uma oferta.</p>`;
 $("#modal").style.display="flex";
};
$("#modalClose").onclick=()=>$("#modal").style.display="none";
$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")e.target.style.display="none"});

function render(){renderTools();renderPlan();renderTree();renderCatalog();
 $("#viewport").classList.toggle("noGrid",!S.grid);}

fetch("ofertas.json",{cache:"no-store"}).then(r=>r.json()).then(d=>{
 ofertas=(d.ofertas||d||[]).filter(ativa);
 byId={};ofertas.forEach(o=>byId[o.id]=o);
 if(!S.selRoom)S.selRoom=S.rooms[0]?.id;
 prefill();render();save(true);
}).catch(()=>{render();toast("Não consegui carregar as ofertas agora.");});
render();
