"use strict";
const $=s=>document.querySelector(s);
const BRL=v=>"R$ "+Number(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const norm=s=>(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const esc=s=>String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const snap=v=>Math.round(v/2.5)*2.5;
const LOJAS={mercadolivre:"Mercado Livre",shopee:"Shopee",amazon:"Amazon",magalu:"Magalu",kabum:"KaBuM",terabyte:"Terabyte",pichau:"Pichau"};

const TIPOS={
 sofa:{nome:"Sofá",kw:["sofa"],block:["poltrona","manta","capa","almofada"]},
 tv:{nome:"Smart TV",kw:["smart tv","tv "],block:["suporte","rack","painel","poltrona","sofa"]},
 mesa:{nome:"Mesa de Jantar",kw:["mesa de jantar","mesa jantar"],block:["jogo de jantar","aparelho de jantar","prato","talher"]},
 poltrona:{nome:"Poltrona",kw:["poltrona"],block:["capa","smart tv","tv "]},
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
 churrasqueira:{nome:"Churrasqueira",kw:["churrasqueira"],block:["soprador","acender","isqueiro","carvao","carvão"]},
 lavadora:{nome:"Lavanderia",kw:["maquina de lavar","lavadora","tanquinho"],block:[]},
 novo:{nome:"Novo espaço",kw:[],block:[]}
};
/* posições iniciais pensadas por cômodo: sem sobreposição */
/* polimento49: grade com folga real — linhas 25/56/85 e colunas 25/75
   (slot ocupa no maximo 46% da largura do comodo; ver CSS). */
const ROOM_TEMPLATES={
 sala:{nome:"Sala de Estar",slots:[["sofa",25,32],["mesa",75,32],["tv",75,72],["poltrona",25,72]]},
 quarto:{nome:"Quarto Casal",slots:[["cama",25,32],["guardaRoupa",75,32],["ventilador",75,72],["roupaCama",25,72]]},
 cozinha:{nome:"Cozinha",slots:[["geladeira",25,25],["airfryer",75,25],["jogoJantar",25,56],["panelas",75,56],["cafeteira",50,85]]},
 banheiro:{nome:"Banheiro",slots:[["balanca",50,25],["escova",50,56],["chuveiro",50,85]]},
 varanda:{nome:"Varanda / Lavanderia",slots:[["churrasqueira",25,54],["lavadora",75,54]]}
};
const OLD_SLOT_POS={sofa:[24,38],mesa:[72,28],tv:[72,66],poltrona:[24,76],cama:[28,40],guardaRoupa:[74,30],
 ventilador:[74,70],roupaCama:[28,78],geladeira:[26,26],airfryer:[74,26],jogoJantar:[26,60],panelas:[74,60],
 cafeteira:[50,86],balanca:[50,22],escova:[50,52],chuveiro:[50,82],churrasqueira:[28,50],lavadora:[72,50]};
let seq=100;
const uid=p=>p+(seq++);
function makeRoom(tipo,x,y,w,h){
 const t=ROOM_TEMPLATES[tipo];
 return {id:uid("r"),tipo,nome:t.nome,x,y,w,h,visible:true,locked:false,accent:"",
  slots:t.slots.map(([s,px,py])=>({id:uid("s"),tipo:s,nome:"",ofertaId:null,x:px,y:py}))};
}
function defaultState(){
 seq=100;
 return {rooms:[
  makeRoom("sala",0,0,52,52),makeRoom("quarto",52,0,48,52),
  makeRoom("varanda",0,52,34,48),makeRoom("cozinha",34,52,38,48),makeRoom("banheiro",72,52,28,48)
 ],selRoom:null,selSlot:null,tool:"select",zoom:1,panX:0,panY:0,grid:true,tab:"todos",sort:"off",query:"",planH:7.35};
}
let ofertas=[],byId={},undoStack=[],hadSaved=false,fromLink=false;
let S=defaultState();
/* polimento49: montagem no endereco (?m=...) — quem abre ve os mesmos
   itens/total. Validado campo a campo; link ruim cai no salvo/padrao. */
function decodeStateLink(){
 try{
  const raw=new URLSearchParams(location.search).get("m");if(!raw)return null;
  const json=decodeURIComponent(escape(atob(raw.replace(/-/g,"+").replace(/_/g,"/"))));
  const d=JSON.parse(json);if(!d||!Array.isArray(d.rooms)||!d.rooms.length||d.rooms.length>10)return null;
  const rooms=d.rooms.map(r=>{
   if(!ROOM_TEMPLATES[r.tipo])return null;
   return{id:uid("r"),tipo:r.tipo,nome:String(r.nome||ROOM_TEMPLATES[r.tipo].nome).slice(0,60),
    x:clamp(+r.x||0,0,90),y:clamp(+r.y||0,0,90),w:clamp(+r.w||30,14,100),h:clamp(+r.h||30,14,100),
    visible:r.visible!==false,locked:!!r.locked,accent:typeof r.accent==="string"?r.accent.slice(0,40):"",
    slots:(Array.isArray(r.slots)?r.slots:[]).slice(0,12).map(s=>({
     id:uid("s"),tipo:TIPOS[s.tipo]?s.tipo:"novo",nome:String(s.nome||"").slice(0,60),
     ofertaId:typeof s.ofertaId==="string"?s.ofertaId:null,
     x:clamp(+s.x||50,10,90),y:clamp(+s.y||50,14,90)}))};
  }).filter(Boolean);
  if(!rooms.length)return null;
  return{rooms,planH:clamp(+d.planH||7.35,6,14)};
 }catch(e){return null}
}
function encodeStateLink(){
 const d={v:1,planH:S.planH,rooms:S.rooms.map(r=>({tipo:r.tipo,nome:r.nome,x:r.x,y:r.y,w:r.w,h:r.h,
  visible:r.visible,locked:r.locked,accent:r.accent,
  slots:r.slots.map(s=>({tipo:s.tipo,nome:s.nome,ofertaId:s.ofertaId,x:s.x,y:s.y}))}))};
 return btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
const shareUrl=()=>location.origin+location.pathname+"?m="+encodeStateLink();
/* Migração v1 -> v2: mantém escolhas, corrige posições sobrepostas */
try{
 const doLink=decodeStateLink();
 if(doLink){fromLink=true;S=Object.assign(defaultState(),doLink);}
 const saved=fromLink?null:JSON.parse(localStorage.getItem("monte-unity-v2")||"null");
 if(saved&&Array.isArray(saved.rooms)&&saved.rooms.length){
  hadSaved=true;S=Object.assign(defaultState(),saved);
 }else{
  const old=JSON.parse(localStorage.getItem("monte-unity-v1")||"null");
  if(old&&Array.isArray(old.rooms)){
   const escolhas={};
   old.rooms.forEach(r=>(r.slots||[]).forEach(s=>{if(s.ofertaId)escolhas[s.tipo]=s.ofertaId}));
   S.rooms.forEach(r=>r.slots.forEach(s=>{if(escolhas[s.tipo])s.ofertaId=escolhas[s.tipo]}));
  }
 }
 const ids=new Set();
 if(S.planH<7.35)S.planH=7.35;
 /* planta padrao antiga (cozinha 30% / banheiro 18%): alarga a fileira */
 const geoAntiga=S.rooms.length===5&&S.rooms.every(r=>
  (r.tipo==="varanda"&&r.x===0&&r.w===52)||(r.tipo==="cozinha"&&r.x===52&&r.w===30)||
  (r.tipo==="banheiro"&&r.x===82&&r.w===18)||r.tipo==="sala"||r.tipo==="quarto");
 if(geoAntiga)S.rooms.forEach(r=>{
  if(r.tipo==="varanda"){r.x=0;r.w=34}if(r.tipo==="cozinha"){r.x=34;r.w=38}
  if(r.tipo==="banheiro"){r.x=72;r.w=28}});
 S.rooms.forEach(r=>{if(ids.has(r.id))r.id=uid("r");ids.add(r.id);
  r.slots.forEach(s=>{if(ids.has(s.id))s.id=uid("s");ids.add(s.id);
   const old=OLD_SLOT_POS[s.tipo];
   if(old&&Math.abs(s.x-old[0])<1&&Math.abs(s.y-old[1])<1){
    const novo=(ROOM_TEMPLATES[r.tipo]?.slots||[]).find(([t])=>t===s.tipo);
    if(novo){s.x=novo[1];s.y=novo[2]}}
   s.x=clamp(+s.x||50,10,90);s.y=clamp(+s.y||50,14,90);});
  deoverlapRoom(r);});
}catch(e){}

function descontoBruto(o){return o.precoAntigo&&o.precoAntigo>o.preco?Math.round((1-o.preco/o.precoAntigo)*100):0}
function precoAConferir(o){return !!(o.conferirPreco||o.revisao)||descontoBruto(o)>=65
 ||(/organizador de cabos/i.test(o.titulo||"")&&o.preco>150)}
/* desconto afirmado so do preco antigo confiavel (regra da home) */
function desconto(o){return precoAConferir(o)?0:descontoBruto(o)}
/* polimento49: nenhum card sobrepoe outro — empurra ate separar,
   dentro do comodo. Pegada: 48% largura (84% banheiro) x 30% altura. */
function deoverlapRoom(room){
 const wPct=room.tipo==="banheiro"?84:48,hPct=30;
 const sobrepoe=(a,b)=>Math.abs(a.x-b.x)<wPct&&Math.abs(a.y-b.y)<hPct;
 room.slots.forEach((s,i)=>{ /* mesmo ponto: espalha antes de separar */
  if(room.slots.slice(0,i).some(o=>o.x===s.x&&o.y===s.y)){s.x=clamp(s.x+(i%2?24:-24),24,76);s.y=clamp(s.y+i*7,20,86)}});
 for(let it=0;it<80;it++){
  let mexeu=false;
  for(let i=0;i<room.slots.length;i++)for(let j=i+1;j<room.slots.length;j++){
   const a=room.slots[i],b=room.slots[j];
   if(!sobrepoe(a,b))continue;
   mexeu=true;
   const dx=b.x-a.x,dy=b.y-a.y;
   if(hPct-Math.abs(dy)<=wPct-Math.abs(dx)){
    const push=(hPct-Math.abs(dy))/2+0.5,dir=dy>=0?1:-1;
    a.y=clamp(a.y-push*dir,20,86);b.y=clamp(b.y+push*dir,20,86);
    if(sobrepoe(a,b)){b.y=clamp(a.y+hPct*dir,20,86);if(sobrepoe(a,b))a.y=clamp(b.y-hPct*dir,20,86)}
   }else{
    const push=(wPct-Math.abs(dx))/2+0.5,dir=dx>=0?1:-1;
    a.x=clamp(a.x-push*dir,24,76);b.x=clamp(b.x+push*dir,24,76);
    if(sobrepoe(a,b)){b.x=clamp(a.x+wPct*dir,24,76);if(sobrepoe(a,b))a.x=clamp(b.x-wPct*dir,24,76)}
   }
  }
  if(!mexeu)break;
 }
 /* ultimo recurso: grade conhecida, um por celula */
 const ainda=room.slots.some((a,i)=>room.slots.slice(i+1).some(b=>sobrepoe(a,b)));
 if(ainda){
  const celulas=room.tipo==="banheiro"?[[50,25],[50,56],[50,85],[50,40],[50,70]]
   :[[25,25],[75,25],[25,56],[75,56],[50,85],[25,85],[75,85]];
  const usadas=[];
  room.slots.forEach(s=>{
   const livre=celulas.find(([x,y])=>!usadas.some(([ux,uy])=>Math.abs(ux-x)<wPct&&Math.abs(uy-y)<hPct));
   if(livre){s.x=livre[0];s.y=livre[1];usadas.push(livre)}
  });
 }
}
function ativa(o){const pa=o&&(o.precoAntigo??o.preco_antigo);return o&&o.preco>0&&pa>o.preco&&o.status!=="expirada"&&o.status!=="invalida"&&!(o.validade&&new Date(o.validade)<new Date())} /* polimento107 */
function matchSlot(tipo){
 const t=TIPOS[tipo];if(!t||!t.kw.length)return[];
 return ofertas.filter(o=>{const n=norm(o.titulo);
  return t.kw.some(k=>n.includes(norm(k)))&&!t.block.some(b=>n.includes(norm(b)));})
  .sort((a,b)=>desconto(b)-desconto(a)||a.preco-b.preco||String(a.id).localeCompare(String(b.id)));
}
function prefill(soComodo){
 const used=new Set();
 S.rooms.forEach(r=>r.slots.forEach(s=>{if(s.ofertaId)used.add(s.ofertaId)}));
 (soComodo?[soComodo]:S.rooms).forEach(r=>r.slots.forEach(s=>{
  if(s.ofertaId&&byId[s.ofertaId])return;
  s.ofertaId=null;
  const cand=matchSlot(s.tipo).find(o=>!used.has(o.id));
  if(cand){s.ofertaId=cand.id;used.add(cand.id);}
 }));
}
function selRoomObj(){return S.rooms.find(r=>r.id===S.selRoom)||S.rooms[0]}
function selSlotObj(){const r=selRoomObj();return r?r.slots.find(s=>s.id===S.selSlot):null}
function slotNome(s){return s.nome||(TIPOS[s.tipo]||TIPOS.novo).nome}
function toast(msg,undo){
 const t=$("#toast");t.innerHTML=esc(msg)+(undo?' <button id="undoBtn">Desfazer</button>':"");
 t.style.display="block";t.classList.add("mostra");clearTimeout(t._h);
 t._h=setTimeout(()=>{t.style.display="none";t.classList.remove("mostra")},undo?8000:5000);
 const b=$("#undoBtn");if(b)b.onclick=()=>{doUndo();t.style.display="none";t.classList.remove("mostra")};
}
function pushUndo(){undoStack.push(JSON.stringify(S.rooms));if(undoStack.length>30)undoStack.shift()}
function doUndo(){
 const prev=undoStack.pop();if(!prev)return;
 S.rooms=JSON.parse(prev);
 if(!S.rooms.some(r=>r.id===S.selRoom))S.selRoom=S.rooms[0]?.id;
 render();save(true);toast("Desfeito.");
}
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&norm(e.key)==="z"){e.preventDefault();doUndo()}
 if(e.key==="Escape"){rulerPts=[];drawRuler();$("#palette").classList.remove("open")}
});
function save(silent){try{localStorage.setItem("monte-unity-v2",JSON.stringify(S))}catch(e){}
 if(!silent)toast("Projeto salvo neste aparelho.")}

/* ---------- Drawers mobile: painéis escondidos, planta é o foco ---------- */
S.tab="todos";S.query=""; /* aba persistida nao sequestra a entrada */
const isMobile=()=>window.matchMedia("(max-width:820px)").matches;
if(isMobile())S.tool="select";
function openDrawer(side){
 if(!isMobile())return;
 document.querySelector(".panel.left").classList.toggle("open",side==="left");
 document.querySelector(".panel.right").classList.toggle("open",side==="right");
 $("#backdrop").classList.add("show");
}
function closeDrawers(){
 document.querySelectorAll(".panel.open").forEach(p=>p.classList.remove("open"));
 const b=$("#backdrop");if(b)b.classList.remove("show");

}
$("#openLeft").onclick=()=>{document.querySelector(".panel.left")?.classList.remove("fechado");setStep(4);openDrawer("left")};
$("#openRight").onclick=()=>{document.querySelector(".panel.right")?.classList.remove("fechado");setStep(3);openDrawer("right")};
$("#barTotalBtn").onclick=()=>{document.querySelector(".panel.left")?.classList.remove("fechado");setStep(4);openDrawer("left")};
$("#backdrop").onclick=closeDrawers;
document.querySelectorAll("[data-close-drawer]").forEach(b=>b.onclick=()=>{const p=b.closest(".panel");
 if(isMobile())closeDrawers();else if(p){p.classList.add("fechado");toast("Painel fechado. Abra de novo nos passos Produto/Total.");}});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeDrawers()});
window.addEventListener("resize",()=>{if(!isMobile())closeDrawers()});

/* ---------- Fluxo simples no celular: cômodo, espaço, produto, total ---------- */
let activeStep=1;
const STEP_HINTS={1:"Escolha um cômodo para começar.",2:"Clique num espaço na planta.",3:"Escolha o produto para este espaço.",4:"Confira o total e finalize quando estiver pronto."};
function renderSteps(){
 const el=$("#steps");if(!el)return;
 const labels=["Cômodo","Espaço","Produto","Total"];
 el.innerHTML=labels.map((n,i)=>{const step=i+1;
  return `<button class="step ${step===activeStep?"on":step<activeStep?"done":""}" data-step="${step}" aria-current="${step===activeStep}"><i>${step<activeStep?"✓":step}</i>${n}</button>`}).join("");
 const hint=$("#stepHint");if(hint)hint.textContent=STEP_HINTS[activeStep];
 el.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>goStep(+b.dataset.step));
}
function setStep(n){activeStep=n;renderSteps()}
function goStep(n){
 if(n===3){document.querySelector(".panel.right")?.classList.remove("fechado");setStep(3);openDrawer("right");return}
 if(n===4){document.querySelector(".panel.left")?.classList.remove("fechado");setStep(4);openDrawer("left");return}
 closeDrawers();setStep(n);
}
function renderRoomChips(){
 const el=$("#roomChips");if(!el)return;
 el.innerHTML=S.rooms.map(r=>{
  const n=r.slots.filter(s=>s.ofertaId&&byId[s.ofertaId]).length;
  return `<button class="roomChip ${r.id===S.selRoom?"on":""}" data-chip-room="${r.id}">${esc(r.nome)} <small>${n}/${r.slots.length}</small></button>`}).join("");
 el.querySelectorAll("[data-chip-room]").forEach(b=>b.onclick=()=>{
  selectRoom(b.dataset.chipRoom);});
}
$("#toolsToggle").onclick=()=>{
 const c=document.querySelector(".center");
 const open=c.classList.toggle("toolsOpen");
 $("#toolsToggle").setAttribute("aria-expanded",open);
 if(open)toast("Ferramentas avançadas abertas. Toque de novo para esconder.");
};

/* ---------- Ferramentas ---------- */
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
 ["pan","Mover","hand"],["select","Selecionar","cursor"],["wall","Criar Parede","wall"],
 ["ruler","Régua","ruler"],["addRoom","Add Cômodo","plus"],["addSlot","Add Espaço","slot"],
 ["erase","Borracha","eraser"],["paint","Pintar","paint"],["zoomTool","Zoom","zoom"],["grid","Grid","grid"]
];
const CORES=[["","Sem cor"],["rgba(249,115,22,.16)","Laranja"],["rgba(59,130,246,.16)","Azul"],
 ["rgba(34,197,94,.15)","Verde"],["rgba(168,85,247,.16)","Roxo"],["rgba(236,72,153,.14)","Rosa"]];
function renderTools(){
 $("#toolbox").innerHTML=TOOLS.map(([id,nome,ic])=>{
  const on=id==="grid"?S.grid:S.tool===id;
  return `<button class="tool ${on?"on":""}" data-tool="${id}" aria-pressed="${on}">${svg(ic)}${nome}</button>`}).join("")+
  `<span class="toolMeta">Grid ${S.grid?"ligado":"desligado"} · Snap 0,25m · Escala 1:50</span>`;
 document.querySelectorAll("[data-tool]").forEach(b=>b.onclick=()=>useTool(b.dataset.tool));
 $("#viewport").classList.toggle("canPan",S.tool==="pan");
}
function useTool(id){
 if(id==="addRoom")return chooseRoomType(t=>placeRoomFree(t));
 if(id==="addSlot")return addSlot();
 if(id==="grid"){S.grid=!S.grid;renderTools();applyGrid();save(true);
  toast(S.grid?"Grid ligado.":"Grid desligado.");return}
 if(id==="zoomTool"){setZoom(S.zoom+0.2);return}
 if(id==="paint"){S.tool="paint";renderTools();renderPalette();return}
 $("#palette").classList.remove("open");
 S.tool=id;if(id!=="ruler"){rulerPts=[];drawRuler()}
 renderTools();
 toast({pan:"Arraste a planta para mover a vista.",
  select:"Clique para selecionar. Arraste o item para reposicionar no cômodo.",
  wall:"Arraste na planta para desenhar o novo cômodo.",
  ruler:"Clique em dois pontos da planta para medir.",
  erase:"Clique num item para remover. Dá para desfazer."}[id]||"");
}
function renderPalette(){
 const r=selRoomObj();const p=$("#palette");
 p.innerHTML=`<span>Pintar <b>${esc(r?r.nome:"")}</b>:</span>`+CORES.map(([c,n])=>
  `<button class="swatch ${r&&r.accent===c?"on":""}" data-cor="${esc(c)}" title="${n}" aria-label="${n}"
    style="background:${c||"#161c27"}"></button>`).join("");
 p.classList.add("open");
 p.querySelectorAll("[data-cor]").forEach(b=>b.onclick=()=>{
  if(!r)return;pushUndo();r.accent=b.dataset.cor;renderPlan();renderPalette();save(true);});
}

/* ---------- Planta ---------- */
function fixture(tipo){
 if(tipo==="banheiro")return `<svg class="fixture" style="right:3px;bottom:3px;width:58px" viewBox="0 0 60 40" fill="none" stroke="currentColor"><rect x="34" y="2" width="24" height="24"/><path d="M34 2l24 24M58 2L34 26"/><ellipse cx="14" cy="26" rx="8" ry="10"/><rect x="4" y="4" width="18" height="10" rx="4"/></svg>`;
 if(tipo==="cozinha")return `<svg class="fixture" style="left:3px;bottom:3px;width:74px" viewBox="0 0 80 26" fill="none" stroke="currentColor"><rect x="2" y="4" width="76" height="18"/><circle cx="58" cy="13" r="5"/><circle cx="70" cy="13" r="4"/><rect x="8" y="8" width="24" height="10"/></svg>`;
 if(tipo==="quarto")return `<svg class="fixture" style="left:5px;top:20px;width:64px" viewBox="0 0 70 44" fill="none" stroke="currentColor"><rect x="4" y="4" width="62" height="36"/><rect x="8" y="8" width="24" height="12"/><rect x="38" y="8" width="24" height="12"/></svg>`;
 if(tipo==="sala")return `<svg class="fixture" style="left:7px;bottom:5px;width:84px" viewBox="0 0 90 30" fill="none" stroke="currentColor"><rect x="4" y="4" width="82" height="22" stroke-dasharray="4 3"/></svg>`;
 return "";
}
function renderPlan(){
 $("#plan").innerHTML=S.rooms.map(r=>`
  <div class="room ${r.id===S.selRoom?"sel":""} ${r.visible?"":"hiddenRoom"}" data-room="${r.id}" data-tipo="${r.tipo}"
   style="left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%;${r.accent?`background:${r.accent}`:""}">
   <span class="roomName">${esc(r.nome.toUpperCase())}</span>
   <span class="door" style="left:6px;bottom:0"></span>
   ${r.slots.map(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;
    return `<button class="slot ${o?"filled":""} ${o&&precoAConferir(o)?"conferir":""} ${s.id===S.selSlot?"sel":""}" data-slot="${s.id}" data-roomid="${r.id}"
      style="left:${s.x}%;top:${s.y}%" title="${esc(slotNome(s))}${o&&precoAConferir(o)?" — preço a conferir na loja":""}">
     ${o?`<img src="${esc(o.imagem||(o.imagens||[])[0]||"")}" alt="" loading="lazy" draggable="false"><div class="nm">${esc(slotNome(s))}</div><div class="pr">${BRL(o.preco)}</div>${precoAConferir(o)?`<div class="conf">preço a conferir</div>`:""}`
        :`<div class="plus">+</div><div class="nm">${esc(slotNome(s))}</div>`}
    </button>`}).join("")}
  </div>`).join("");
 document.querySelectorAll("#plan .slot").forEach(el=>{
  el.addEventListener("pointerdown",e=>slotPointer(e,el));
 });
 applyTransform();drawRuler();
}
function applyGrid(){
 const g=$("#gridBg");
 g.style.display=S.grid?"block":"none";
 const size=Math.max(10,28*S.zoom);
 g.style.backgroundSize=size+"px "+size+"px";
 g.style.transform=`translate(${S.panX}px,${S.panY}px)`;
}
function applyTransform(){
 const wrap=$("#planWrap");
 wrap.style.aspectRatio="9 / "+S.planH;
 wrap.style.transform=`translate(calc(-50% + ${S.panX}px),calc(-50% + ${S.panY}px)) scale(${S.zoom})`;
 $("#zoomLabel").textContent=Math.round(S.zoom*100)+"%";
 const rx=[];for(let m=0;m<=9;m+=1.5)rx.push(`<span>${String(m).replace(".",",")}m</span>`);
 $("#rulerX").innerHTML=rx.join("");
 const ry=[];for(let m=0;m<=S.planH+0.01;m+=1.5)ry.push(`<span>${String(+m.toFixed(2)).replace(".",",")}</span>`);
 $("#rulerY").innerHTML=ry.join("");
 applyGrid();
}
function setZoom(z){S.zoom=clamp(z,.4,2.4);applyTransform();save(true)}
function markSelection(){
 document.querySelectorAll("#plan .room").forEach(el=>el.classList.toggle("sel",el.dataset.room===S.selRoom));
 document.querySelectorAll("#plan .slot").forEach(el=>el.classList.toggle("sel",el.dataset.slot===S.selSlot));
}
function selectRoom(id,keepSlot){
 S.tab="todos";S.query="";const _cs=$("#catSearch");if(_cs)_cs.value="";const _ts=$("#topSearch");if(_ts)_ts.value="";
 S.selRoom=id;const r=selRoomObj();
 if(r&&!keepSlot&&!r.slots.some(s=>s.id===S.selSlot))S.selSlot=r.slots[0]?.id||null;
 markSelection();renderTree();renderCatalog();renderRoomChips();save(true);
 if(typeof setStep==="function")setStep(S.selSlot?3:2);
}
function selectSlot(roomId,slotId){
 S.tab="todos";S.query="";const _cs=$("#catSearch");if(_cs)_cs.value="";const _ts=$("#topSearch");if(_ts)_ts.value="";
 S.selRoom=roomId;S.selSlot=slotId;
 markSelection();renderTree();renderCatalog();renderRoomChips();save(true);
 if(typeof setStep==="function")setStep(3);
}

/* ---------- Drag de slot: sem re-render da planta durante o arrasto ---------- */
function slotPointer(e,el){
 if(S.tool==="pan"||S.tool==="ruler"||S.tool==="wall")return; /* deixa o viewport cuidar */
 e.preventDefault();e.stopPropagation();
 const roomId=el.dataset.roomid,slotId=el.dataset.slot;
 const room=S.rooms.find(r=>r.id===roomId),slot=room.slots.find(s=>s.id===slotId);
 if(S.tool==="erase"){
  pushUndo();
  if(slot.ofertaId){slot.ofertaId=null;toast("Item removido do espaço.",true)}
  else{room.slots=room.slots.filter(s=>s.id!==slotId);S.selSlot=room.slots[0]?.id||null;
   toast("Espaço removido.",true)}
  render();save(true);return;
 }
 selectSlot(roomId,slotId);
 if(room.locked){toast("Cômodo travado. Destrave na hierarquia para arrastar.");return}
 if(S.tool!=="select")return;
 const roomEl=el.closest(".room"),rect=roomEl.getBoundingClientRect();
 const startX=e.clientX,startY=e.clientY,origX=slot.x,origY=slot.y;
 let moved=false;
 el.setPointerCapture&&e.pointerId!==undefined&&el.setPointerCapture(e.pointerId);
 const move=ev=>{
  const dx=(ev.clientX-startX)/rect.width*100,dy=(ev.clientY-startY)/rect.height*100;
  if(!moved&&Math.hypot(ev.clientX-startX,ev.clientY-startY)<4)return;
  moved=true;el.classList.add("dragging");
  slot.x=clamp(snap(origX+dx),10,90);
  slot.y=clamp(snap(origY+dy),14,88);
  el.style.left=slot.x+"%";el.style.top=slot.y+"%";
 };
 const up=()=>{
  el.removeEventListener("pointermove",move);
  el.removeEventListener("pointerup",up);
  el.removeEventListener("pointercancel",up);
  el.classList.remove("dragging");
  if(moved){deoverlapRoom(room);renderPlan();save(true)}
  else if(isMobile()){setStep(3);openDrawer("right")}
 };
 el.addEventListener("pointermove",move);
 el.addEventListener("pointerup",up);
 el.addEventListener("pointercancel",up);
}

/* ---------- Viewport: pan, régua, parede, seleção de cômodo ---------- */
let rulerPts=[];
function planPoint(e){
 const rect=$("#plan").getBoundingClientRect();
 return {px:clamp((e.clientX-rect.left)/rect.width*100,0,100),
         py:clamp((e.clientY-rect.top)/rect.height*100,0,100)};
}
function drawRuler(){
 const svgEl=$("#rulerSvg");
 if(!rulerPts.length){svgEl.innerHTML="";return}
 const [a,b]=rulerPts;
 const dist=b?Math.hypot((a.px-b.px)/100*9,(a.py-b.py)/100*S.planH):0;
 svgEl.setAttribute("viewBox","0 0 100 100");
 svgEl.setAttribute("preserveAspectRatio","none");
 svgEl.innerHTML=
  (b?`<line x1="${a.px}" y1="${a.py}" x2="${b.px}" y2="${b.py}" stroke="#f97316" stroke-width="0.5" stroke-dasharray="1.6 1.2"/>`:"")+
  rulerPts.map(p=>`<circle cx="${p.px}" cy="${p.py}" r="1.1" fill="#f97316" stroke="#fff" stroke-width="0.35"/>`).join("")+
  (b?`<text x="${(a.px+b.px)/2}" y="${Math.max(4,(a.py+b.py)/2-2)}" fill="#fff" font-size="3.4" font-weight="700" text-anchor="middle"
      style="paint-order:stroke" stroke="#0b0e13" stroke-width="0.9">${dist.toFixed(2).replace(".",",")} m</text>`:"");
}
$("#viewport").addEventListener("pointerdown",e=>{
 const slotEl=e.target.closest(".slot");
 if(S.tool==="ruler"){
  e.preventDefault();
  if(rulerPts.length>=2)rulerPts=[];
  rulerPts.push(planPoint(e));drawRuler();
  if(rulerPts.length===2){
   const [a,b]=rulerPts;
   const d=Math.hypot((a.px-b.px)/100*9,(a.py-b.py)/100*S.planH);
   toast("Distância: "+d.toFixed(2).replace(".",",")+" m. Clique de novo para medir outra.");
  }
  return;
 }
 if(S.tool==="wall"&&!slotEl){
  e.preventDefault();
  const start=planPoint(e),prev=$("#wallPreview");
  const move=ev=>{
   const p=planPoint(ev);
   const x=Math.min(start.px,p.px),y=Math.min(start.py,p.py);
   const w=Math.abs(p.px-start.px),h=Math.abs(p.py-start.py);
   prev.style.display="block";
   prev.style.left=x+"%";prev.style.top=y+"%";prev.style.width=w+"%";prev.style.height=h+"%";
   prev.dataset.rect=JSON.stringify({x,y,w,h});
  };
  const up=()=>{
   document.removeEventListener("pointermove",move);
   document.removeEventListener("pointerup",up);
   prev.style.display="none";
   const r=JSON.parse(prev.dataset.rect||"null");
   if(!r||r.w<14||r.h<14){toast("Arraste um retângulo maior para criar o cômodo.");return}
   chooseRoomType(t=>createRoomAt(t,r));
  };
  document.addEventListener("pointermove",move);
  document.addEventListener("pointerup",up);
  return;
 }
 if(S.tool==="pan"||e.button===1){
  e.preventDefault();
  const sx=e.clientX-S.panX,sy=e.clientY-S.panY;
  $("#viewport").classList.add("panning");
  const move=ev=>{S.panX=ev.clientX-sx;S.panY=ev.clientY-sy;applyTransform()};
  const up=()=>{
   document.removeEventListener("pointermove",move);
   document.removeEventListener("pointerup",up);
   $("#viewport").classList.remove("panning");save(true);
  };
  document.addEventListener("pointermove",move);
  document.addEventListener("pointerup",up);
  return;
 }
 const roomEl=e.target.closest(".room");
 if(roomEl&&!slotEl)selectRoom(roomEl.dataset.room);
});
$("#viewport").addEventListener("wheel",e=>{
 if(!e.ctrlKey&&!e.metaKey)return;
 e.preventDefault();setZoom(S.zoom+(e.deltaY<0?0.1:-0.1));
},{passive:false});
$("#zoomIn").onclick=()=>setZoom(S.zoom+.2);
$("#zoomOut").onclick=()=>setZoom(S.zoom-.2);
$("#fitBtn").onclick=()=>{S.zoom=1;S.panX=0;S.panY=0;applyTransform();save(true)};

/* ---------- Criar cômodo/espaço sem sobreposição ---------- */
function rectsOverlap(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y}
function findFreeRect(w,h){
 for(let y=0;y<=100-h;y+=2)for(let x=0;x<=100-w;x+=2){
  const r={x,y,w,h};
  if(!S.rooms.some(o=>rectsOverlap(r,o)))return r;
 }
 return null;
}
function expandPlanForRoom(tipo){
 /* abre uma faixa nova embaixo, reescalando os cômodos atuais */
 const faixaH=3.2,oldH=S.planH,newH=oldH+faixaH,f=oldH/newH;
 S.rooms.forEach(r=>{r.y*=f;r.h*=f});
 S.planH=newH;
 const r=makeRoom(tipo,0,oldH/newH*100,52,faixaH/newH*100);
 return r;
}
function nomeUnico(tipo){
 const base=ROOM_TEMPLATES[tipo].nome;
 const n=S.rooms.filter(x=>x.tipo===tipo).length;
 return n?base+" "+(n+1):base;
}
function finishNewRoom(r){
 r.nome=nomeUnico(r.tipo);
 S.rooms.push(r);S.selRoom=r.id;S.selSlot=r.slots[0]?.id||null;
 prefill(r);render();save(true);
 toast("Cômodo adicionado: "+r.nome+".");
}
function placeRoomFree(tipo){
 pushUndo();
 const free=findFreeRect(34,34)||findFreeRect(28,28);
 if(free)finishNewRoom(makeRoom(tipo,free.x,free.y,free.w,free.h));
 else finishNewRoom(expandPlanForRoom(tipo));
}
function createRoomAt(tipo,rect){
 pushUndo();
 const r=makeRoom(tipo,rect.x,rect.y,rect.w,rect.h);
 if(S.rooms.some(o=>rectsOverlap(r,o))){
  const free=findFreeRect(Math.min(rect.w,36),Math.min(rect.h,36));
  if(free){r.x=free.x;r.y=free.y;r.w=free.w;r.h=free.h;
   toast("Ali já tinha cômodo. Coloquei no espaço livre mais próximo.")}
  else{const exp=expandPlanForRoom(tipo);return finishNewRoom(exp)}
 }
 finishNewRoom(r);
}
function chooseRoomType(cb){
 $("#modalTitle").textContent="Qual cômodo você quer adicionar?";
 $("#modalBody").innerHTML=`<div class="chooser">`+
  Object.keys(ROOM_TEMPLATES).map(t=>
   `<button data-roomtype="${t}">${esc(ROOM_TEMPLATES[t].nome)}</button>`).join("")+`</div>`;
 $("#modal").style.display="flex";
 document.querySelectorAll("[data-roomtype]").forEach(b=>b.onclick=()=>{
  $("#modal").style.display="none";cb(b.dataset.roomtype);});
}
function findFreeSlotPos(room){
 const wPct=room.tipo==="banheiro"?84:48;
 for(const y of[25,56,85,40,70])for(const x of[25,75,50]){
  if(!room.slots.some(s=>Math.abs(s.x-x)<wPct&&Math.abs(s.y-y)<30))return{x,y};
 }
 return{x:50,y:85};
}
function addSlot(){
 const r=selRoomObj();if(!r)return;
 const nome=(prompt("Nome do novo espaço (ex.: Sofá, Geladeira, Mesa):","")||"").trim();
 pushUndo();
 const pos=findFreeSlotPos(r);
 const tipo=Object.keys(TIPOS).find(t=>norm(TIPOS[t].nome)===norm(nome))||"novo";
 const s={id:uid("s"),tipo,nome:nome||"Novo espaço",ofertaId:null,x:pos.x,y:pos.y};
 r.slots.push(s);S.selSlot=s.id;
 S.query=nome;$("#catSearch").value=nome;S.tab="todos";
 render();save(true);
 toast("Espaço criado em "+r.nome+". Escolha um produto no catálogo.");
}

/* ---------- Hierarquia e orçamento ---------- */
function totals(){
 let total=0,eco=0,itens=0,conferir=0;const porComodo={};
 const contadas=new Set();
 S.rooms.forEach(r=>{porComodo[r.id]=0;r.slots.forEach(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;
  if(o){total+=o.preco;porComodo[r.id]+=o.preco;itens++;
   if(precoAConferir(o))conferir++;
   else if(o.precoAntigo>o.preco)eco+=o.precoAntigo-o.preco;}})});
 return{total,eco,itens,conferir,porComodo};
}
function ecoTexto(t){
 if(!t.itens)return"Escolha itens na planta";
 const base=t.eco>0?`Economia conferida: ${BRL(t.eco)}`:"Sem economia afirmada";
 return base+` · ${plural(t.itens,"item","itens")}`
  +(t.conferir?` · ${plural(t.conferir,"item","itens")} com preço a conferir — total pode mudar na loja`:"");
}
const plural=(n,s,p)=>n+" "+(n===1?s:p);
function renderTree(){
 const t=totals();
 $("#tree").innerHTML=`<div class="roomHead"><b>Casa Inteira</b><span class="muted">(${plural(t.itens,"item","itens")})</span></div>`+
 S.rooms.map(r=>`
  <div>
   <button class="roomHead ${r.id===S.selRoom?"sel":""}" data-tree-room="${r.id}">
    <span>${esc(r.nome)}</span><span class="muted">(${plural(r.slots.filter(s=>s.ofertaId&&byId[s.ofertaId]).length,"item","itens")})</span>
    <span style="margin-left:auto;opacity:${r.visible?1:.35}" data-eye="${r.id}" title="Mostrar ou ocultar">${svg("eye","ic")}</span>
    <span data-lock="${r.id}" title="Travar ou destravar" style="opacity:${r.locked?1:.35}">${svg("lock","ic")}</span>
   </button>
   ${r.slots.map(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;
    return `<div class="slotNodeWrap"><button class="slotNode ${s.id===S.selSlot?"sel":""}" data-tree-slot="${s.id}" data-tree-roomid="${r.id}">
     <span class="${o?"chk":"muted"}">${o?"✓":"+"}</span><span>${esc(slotNome(s))}${o&&precoAConferir(o)?` <span class="confTree">a conferir</span>`:""}</span>
     ${o?`<span class="pr">${BRL(o.preco)}</span>`:""}</button>${o?`<button class="removeItem" data-remove-item="${s.id}" data-remove-room="${r.id}" aria-label="Remover ${esc(slotNome(s))} da planta" title="Remover item">×</button>`:""}</div>`}).join("")}
  </div>`).join("");
 document.querySelectorAll("[data-tree-room]").forEach(b=>b.onclick=e=>{
  const eye=e.target.closest("[data-eye]"),lock=e.target.closest("[data-lock]");
  const r=S.rooms.find(x=>x.id===b.dataset.treeRoom);
  if(eye){r.visible=!r.visible;renderPlan();renderTree();save(true);return}
  if(lock){r.locked=!r.locked;renderTree();save(true);
   toast(r.locked?r.nome+" travado.":r.nome+" destravado.");return}
  selectRoom(r.id);});
  document.querySelectorAll("[data-tree-slot]").forEach(b=>b.onclick=()=>{selectSlot(b.dataset.treeRoomid,b.dataset.treeSlot);if(isMobile()){setStep(3);openDrawer("right")}});
 document.querySelectorAll("[data-remove-item]").forEach(b=>b.onclick=()=>removeItem(b.dataset.removeRoom,b.dataset.removeItem));
 $("#total").textContent=BRL(t.total);
  const tc=$("#totalChip");if(tc)tc.textContent="Total "+BRL(t.total)+(t.conferir?" · a conferir":"");
 const bt=$("#barTotal");if(bt)bt.textContent=BRL(t.total);
  $("#eco").textContent=ecoTexto(t);
 const max=Math.max(1,...Object.values(t.porComodo));
 $("#bars").innerHTML=S.rooms.map(r=>`<div class="barRow">${esc(r.nome)} <span class="muted">${BRL(t.porComodo[r.id]||0)}</span>
  <div class="bar"><i style="width:${(t.porComodo[r.id]||0)/max*100}%"></i></div></div>`).join("");
}

function removeItem(roomId,slotId){
 const room=S.rooms.find(r=>r.id===roomId);if(!room)return;
 const slot=room.slots.find(s=>s.id===slotId);if(!slot||!slot.ofertaId)return;
 pushUndo();const nome=slotNome(slot);slot.ofertaId=null;
 S.selRoom=roomId;S.selSlot=slotId;
 render();save(true);
 toast(nome+" removido. Total atualizado: "+BRL(totals().total)+".",true);
}

/* ---------- Catálogo contextual ---------- */
const TABS=[["todos","Para este espaço"]];
const TAB_KW={sofas:["sofa","poltrona"],tvs:["smart tv","tv "],
 eletros:["geladeira","air fryer","fritadeira","cafeteira","ventilador","ar condicionado","lavadora","maquina de lavar"],
 quarto:["cama","guarda-roupa","manta","colchao","ventilador"],
 cozinha:["geladeira","air fryer","panela","facas","cafeteira","jogo de jantar","copo"]};
const ROOM_TAB={sala:"sofas",quarto:"quarto",cozinha:"cozinha",banheiro:"todos",varanda:"eletros"};
function catalogItems(){
 const slot=selSlotObj(),room=selRoomObj();let items,contexto;
 if(S.query&&slot&&slot.tipo!=="novo"){
  const q=norm(S.query);
  items=matchSlot(slot.tipo).filter(o=>norm(o.titulo).includes(q));
  contexto=`Busca por <b>${esc(S.query)}</b> em <b>${esc(slotNome(slot))}</b>`;
 }else if(S.query&&slot){
  const q=norm(S.query), qs=norm(slotNome(slot));
  items=ofertas.filter(o=>norm(o.titulo).includes(q)&&norm(o.titulo).includes(qs));
  contexto=`Busca por <b>${esc(S.query)}</b> em <b>${esc(slotNome(slot))}</b>`;
 }else if(slot&&slot.tipo!=="novo"){
  items=matchSlot(slot.tipo);
  contexto=slot.ofertaId
   ?`Alternativas para trocar <b>${esc(slotNome(slot))}</b> em ${esc(room.nome)}`
   :`Ofertas para <b>${esc(slotNome(slot))}</b> em ${esc(room.nome)}`;
 }else if(slot){
  const q=norm(slotNome(slot));
  items=ofertas.filter(o=>norm(o.titulo).includes(q));
  contexto=`Produtos para <b>${esc(slotNome(slot))}</b> em ${esc(room.nome)}`;
 }else{
  /* sem espaco selecionado: so itens dos espacos deste comodo, nunca a loja toda */
  const tiposComodo=[...new Set((room?room.slots:[]).map(s=>s.tipo))];
  const vistos=new Set();items=[];
  for(const t of tiposComodo)for(const o of matchSlot(t))if(!vistos.has(o.id)){vistos.add(o.id);items.push(o)}
  contexto=`Produtos para <b>${esc(room?room.nome:"a casa")}</b> — clique num espaço pra filtrar mais`;
 }
 items=items.filter(ativa);
 /* polimento53: sem repetir item na trilha do catalogo */
 const _vistosCat=new Set();
 items=items.filter(o=>{const k=o.link&&o.link!=="#"?"l:"+o.link:"i:"+o.id;
  if(_vistosCat.has(k))return false;_vistosCat.add(k);return true;});
 items.sort((a,b)=>S.sort==="price"?a.preco-b.preco:desconto(b)-desconto(a));
 return{items:items.slice(0,30),contexto};
}
function renderCatalog(){
 $("#tabs").innerHTML=TABS.map(([id,n])=>`<button class="tab ${S.tab===id?"on":""}" data-tab="${id}">${n}</button>`).join("");
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{
  S.tab=b.dataset.tab;S.query="";$("#catSearch").value="";renderCatalog()});
 $("#sortPrice").classList.toggle("on",S.sort==="price");
 $("#sortOff").classList.toggle("on",S.sort==="off");
 const slot=selSlotObj(),{items,contexto}=catalogItems();
  const slotAtual=selSlotObj();const ofertaAtual=slotAtual&&slotAtual.ofertaId?byId[slotAtual.ofertaId]:null;
  $("#ctx").innerHTML=contexto+`<br><span class="muted">${plural(items.length,"oferta encontrada","ofertas encontradas")}</span>`
   +(ofertaAtual?`<br><span class="muted">Na planta: <b>${esc(slotNome(slotAtual))}</b> por ${BRL(ofertaAtual.preco)}${precoAConferir(ofertaAtual)?" (preço a conferir)":""}</span> <button type="button" class="mini removeBtn" id="removeAtual">Remover item</button>`:"");
  const rb=$("#removeAtual");if(rb)rb.onclick=()=>removeItem(S.selRoom,slotAtual.id);
 $("#catalog").innerHTML=items.length?items.map(o=>`
  <article class="card"><a class="cardLink" href="${window.dropUrlProduto?window.dropUrlProduto(o):"produto.html?id="+encodeURIComponent(o.id)}" aria-label="Ver oferta"><img src="${esc(o.imagem||(o.imagens||[])[0]||"")}" alt="" loading="lazy"></a>
   <div class="cardBody"><b><a class="cardLink" href="${window.dropUrlProduto?window.dropUrlProduto(o):"produto.html?id="+encodeURIComponent(o.id)}">${esc(window.dropLimparTitulo?window.dropLimparTitulo(o.titulo):o.titulo.replace(/\s*-\s*R\$.*$/,""))}</a></b>
    <span class="old">${o.precoAntigo>o.preco&&desconto(o)?BRL(o.precoAntigo):""}</span>
    <span class="price">${BRL(o.preco)}</span> ${desconto(o)?`<span class="off">${desconto(o)}% OFF</span>`:""} ${precoAConferir(o)?`<span class="off conferirSelo">preço a conferir</span>`:""}
    <div class="store">Anúncio ${window.dropArtigoLoja?window.dropArtigoLoja(LOJAS[o.loja]||o.loja||"loja","no"):"na"} ${esc(LOJAS[o.loja]||o.loja||"loja")}${o.vendedor?" · vendedor "+esc(o.vendedor):""} · link de afiliado #publi${o.ultimaVerificacao&&Number.isFinite(new Date(o.ultimaVerificacao).getTime())?`<br>Preço conferido em ${new Date(o.ultimaVerificacao).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})} às ${new Date(o.ultimaVerificacao).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"})} · pode mudar na loja`:""}</div>
    <button class="addBtn" data-add="${o.id}">${slot&&slot.ofertaId?"Trocar na Planta":"Adicionar à Planta"}</button>
    <div style="clear:both"></div>
   </div></article>`).join("")
  :`<div class="empty">Sem oferta ativa para <b>${esc(slot?slotNome(slot):"esta busca")}</b> no momento — nada inventado por aqui.<br>
     ${(()=>{const room=selRoomObj();const comOferta=(room?room.slots:[]).filter(s=>s.tipo!=="novo"&&matchSlot(s.tipo).filter(ativa).length);
       return comOferta.length?`Neste cômodo tem oferta pra: ${comOferta.map(s=>`<button type="button" class="mini" data-ir-slot="${s.id}">${esc(slotNome(s))} (${matchSlot(s.tipo).filter(ativa).length})</button>`).join(" ")}<br><br>`:""})()}
     Ou busque um similar na caixa acima, veja as abas fora do cômodo, ou as ofertas do site.<br><br>
     <a href="index.html" style="color:#fb923c;font-weight:700">Ver ofertas do site →</a></div>`;
 document.querySelectorAll("[data-ir-slot]").forEach(b=>b.onclick=()=>{S.query="";const cs=$("#catSearch");if(cs)cs.value="";selectSlot(S.selRoom,b.dataset.irSlot);renderCatalog()});
 document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>addToPlant(b.dataset.add));
}
function addToPlant(ofertaId){
 let slot=selSlotObj();const room=selRoomObj();
 /* polimento89: repetido avisa, nao move calado */
 let jaOnde=null;S.rooms.forEach(r=>r.slots.forEach(sl=>{if(sl.ofertaId===ofertaId)jaOnde={r,sl}}));
 if(jaOnde&&slot&&jaOnde.sl===slot){toast("Esse item já está neste espaço da planta.");return}
 if(jaOnde&&!confirm("Esse item já está em "+slotNome(jaOnde.sl)+" ("+jaOnde.r.nome+"). Mover pra cá?")){toast("Mantido onde estava: "+slotNome(jaOnde.sl)+".");return}
 pushUndo();
 if(!slot){
  const pos=findFreeSlotPos(room);
  slot={id:uid("s"),tipo:"novo",nome:"Novo espaço",ofertaId:null,x:pos.x,y:pos.y};
  room.slots.push(slot);
 }
 const troca=!!slot.ofertaId;
 S.rooms.forEach(r=>r.slots.forEach(s=>{if(s!==slot&&s.ofertaId===ofertaId)s.ofertaId=null}));
 slot.ofertaId=ofertaId;S.selSlot=slot.id;
 render();save(true);closeDrawers();if(isMobile())setStep(4);
 toast((troca?"Trocado na planta: ":"Adicionado à planta: ")+slotNome(slot),true);
}
$("#catSearch").addEventListener("input",e=>{S.query=e.target.value;renderCatalog()});
$("#sortPrice").onclick=()=>{S.sort="price";renderCatalog()};
$("#sortOff").onclick=()=>{S.sort="off";renderCatalog()};
/* polimento89: uma busca so, a do catalogo */

/* ---------- Ações ---------- */
$("#addRoomBtn").onclick=()=>chooseRoomType(t=>placeRoomFree(t));
$("#addSlotBtnM").onclick=()=>{closeDrawers();addSlot()};
$("#shareBtnM").onclick=()=>$("#shareBtn").click();
$("#saveBtnM").onclick=()=>$("#saveBtn").click();
$("#exportBtnM").onclick=()=>$("#exportBtn").click();
$("#saveBtn").onclick=(e)=>{save(true);
 try{history.replaceState(null,"",shareUrl())}catch(e){}
 const b=e.currentTarget,antes=b.textContent;b.textContent="Salvo ✓";b.classList.add("confirmado");
 const bm=$("#saveBtnM");if(bm){bm.textContent="Salvo ✓";bm.classList.add("confirmado")}
 setTimeout(()=>{b.textContent=antes;b.classList.remove("confirmado");if(bm){bm.textContent="Salvar";bm.classList.remove("confirmado")}},3500);
 toast("Montagem salva neste aparelho. O link na barra de endereço carrega esta montagem — é só copiar.");};
function budgetText(){
 const t=totals();let lines=["Monte a sua casa — Drop de Ofertas Kynos",""];
 S.rooms.forEach(r=>{const items=r.slots.map(s=>s.ofertaId?byId[s.ofertaId]:null).filter(Boolean);
  if(!items.length)return;lines.push(r.nome+":");
  items.forEach(o=>lines.push(`- ${o.titulo.replace(/\s*-\s*R\$.*$/,"")} — ${BRL(o.preco)}${precoAConferir(o)?" (preço a conferir na loja)":""} — ${o.link}`));});
 lines.push("",`Total: ${BRL(t.total)} · ${ecoTexto(t)}`,
  "Preço e estoque podem mudar na loja. Links de afiliado.",
  "Minha montagem: "+shareUrl(),"#publi");
 return lines.join("\n");
}
async function copyText(txt,msg){
 try{await navigator.clipboard.writeText(txt);toast(msg)}
 catch(e){prompt("Copie seu orçamento:",txt)}
}
$("#shareBtn").onclick=async(e)=>{
 const url=shareUrl(),txt=budgetText();
 const b=e.currentTarget,antes=b.textContent;
 const confirmar=(rotulo)=>{b.textContent=rotulo;b.classList.add("confirmado");
  const bm=$("#shareBtnM");if(bm)bm.textContent=rotulo;
  setTimeout(()=>{b.textContent=antes;b.classList.remove("confirmado");if(bm)bm.textContent="Compartilhar"},3500)};
 try{history.replaceState(null,"",url)}catch(e){}
 if(navigator.share){try{await navigator.share({title:"Monte a sua casa",text:txt,url});
   confirmar("Compartilhado ✓");toast("Compartilhado com o link da montagem.");return}catch(e){if(e&&e.name==="AbortError")return}}
 confirmar("Link copiado ✓");copyText(url+"\n\n"+txt,"Link da montagem copiado — quem abrir vê os mesmos itens e o total.");
};
$("#exportBtn").onclick=async(e)=>{const b=e.currentTarget,antes=b.textContent;b.textContent="Copiado ✓";toast("Orçamento copiado, com o link da montagem.");await copyText(budgetText(),"Orçamento copiado, com o link da montagem.");b.classList.add("confirmado");const bm=$("#exportBtnM");if(bm){bm.textContent="Copiado ✓";bm.classList.add("confirmado")}setTimeout(()=>{b.textContent=antes;b.classList.remove("confirmado");if(bm){bm.textContent="Exportar";bm.classList.remove("confirmado")}},3500)};
function openFinish(){
 const t=totals();const items=[];
 S.rooms.forEach(r=>r.slots.forEach(s=>{const o=s.ofertaId?byId[s.ofertaId]:null;if(o)items.push([r,s,o])}));
 $("#modalTitle").textContent="Seu orçamento";
 $("#modalBody").innerHTML=items.length?
  items.map(([r,s,o])=>`<div class="finishItem"><a href="${esc(o.link)}" target="_blank" rel="noopener sponsored"><b>${esc(r.nome)}</b> · ${esc(o.titulo.replace(/\s*-\s*R\$.*$/,""))}<br><span style="color:#fb923c;font-weight:800">${BRL(o.preco)}</span> <span class="muted">anúncio na ${esc(LOJAS[o.loja]||"loja")} · link de afiliado #publi</span>${precoAConferir(o)?` <span class="off conferirSelo">preço a conferir</span>`:""}</a><button type="button" class="mini removeBtn" data-finish-remove="${s.id}" data-finish-room="${r.id}">Remover</button></div>`).join("")+
  `<p><b>Total: ${BRL(t.total)}</b> · ${esc(ecoTexto(t))}</p><p class="muted">Preço e estoque podem mudar na loja. Links de afiliado. #publi</p>`
  :`<p class="muted">Nenhum item na planta ainda. Clique num espaço e adicione uma oferta.</p>`;
 $("#modal").style.display="flex";
 document.querySelectorAll("[data-finish-remove]").forEach(b=>b.onclick=()=>{
  removeItem(b.dataset.finishRoom,b.dataset.finishRemove);openFinish();});
}
$("#finishBtn").onclick=openFinish;
$("#modalClose").onclick=()=>$("#modal").style.display="none";
$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")e.target.style.display="none"});

function render(){renderTools();renderPlan();renderTree();renderCatalog();renderSteps();renderRoomChips()}

fetch("ofertas.json",{cache:"no-store"}).then(r=>r.json()).then(d=>{
 ofertas=(d.ofertas||d||[]).filter(ativa).filter(o=>String(o.loja||"").toLowerCase()!=="shopee");
 byId={};ofertas.forEach(o=>byId[o.id]=o);
 if(!S.selRoom||!S.selSlot){ /* abre num espaco que TEM oferta (nunca Sofa 0) */
   outer: for(const r of S.rooms) for(const sl of r.slots)
     if(matchSlot(sl.tipo).length){ S.selRoom=r.id; S.selSlot=sl.id; break outer; }
   if(!S.selRoom)S.selRoom=S.rooms[0]?.id;
   if(!S.selSlot)S.selSlot=selRoomObj()?.slots[0]?.id||null;
 }
 render();
 if(fromLink){const gb=$("#guideBar");if(gb)gb.style.display="none";
  toast("Montagem carregada do link: "+plural(totals().itens,"item","itens")+", total "+BRL(totals().total)+".");}
}).catch(()=>{render();toast("Não consegui carregar as ofertas agora.")});
const guideBar=$("#guideBar");
if(hadSaved||localStorage.getItem("monte-guia-fechada"))guideBar.style.display="none";

$("#guideClose").onclick=()=>{guideBar.style.display="none";try{localStorage.setItem("monte-guia-fechada","1")}catch(e){}};
$("#guideEmpty").onclick=()=>{const n=totals().itens;if(n&&!confirm("Esvaziar a planta? Saem "+n+" itens. Dá pra desfazer."))return;pushUndo();S.rooms.forEach(r=>r.slots.forEach(s=>s.ofertaId=null));render();save(true);toast("Planta vazia. Toque num espaço pra começar.",true)};
$("#guideSuggest").onclick=()=>{pushUndo();prefill();render();save(true);toast("Sugestão aplicada: "+totals().itens+" itens. Troque o que quiser.",true)};
render();
