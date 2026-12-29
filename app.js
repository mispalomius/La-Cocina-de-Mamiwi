'use strict';
// La cocina de mamá. Todo lo que ella apunta se guarda en su aparato (IndexedDB).
// Los platos, menús y mensajes de Paloma están en datos/cuaderno.json.

const $=s=>document.querySelector(s);
const vista=$('#vista'),dlg=$('#dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sinAcentos=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const MOMENTO=['comida','cena'];
const TIPOS=['Legumbres','Verduras','Pescado','Pollo','Carne','Huevos','Pasta y arroz','Postres','Otros'];
const ICONOS={inicio:'M4 11L12 4L20 11V20H14V14H10V20H4Z',recetas:'M12 6C10 4 6 4 3 5V19C6 18 10 18 12 20C14 18 18 18 21 19V5C18 4 14 4 12 6ZM12 6V20',semana:'M4 6H20V20H4ZM4 10H20M8 3V7M16 3V7',compra:'M5 8H19L20 21H4ZM8.5 8C8.5 2.5 15.5 2.5 15.5 8',mas:'M12 5V19M5 12H19',imprimir:'M7 9V3H17V9M7 18H4V9H20V18H17M7 14H17V21H7Z',cargar:'M12 15V3M7 8L12 3L17 8M4 14V20H20V14',corazon:'M12 20C4 14 3 10 4.5 7C6.5 3.8 10.5 4.5 12 8C13.5 4.5 17.5 3.8 19.5 7C21 10 20 14 12 20Z',reloj:'M12 3.5A8.5 8.5 0 1 0 12 20.5A8.5 8.5 0 1 0 12 3.5M12 7V12L15.5 14',sol:'M12 7.5A4.5 4.5 0 1 0 12 16.5A4.5 4.5 0 1 0 12 7.5M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6.4 6.4M17.6 17.6L19 19M19 5L17.6 6.4M6.4 17.6L5 19',luna:'M19 14.5A8 8 0 1 1 10 4.5A6.5 6.5 0 0 0 19 14.5Z',izq:'M15 5L8 12L15 19',der:'M9 5L16 12L9 19'};
const icono=k=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONOS[k]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ---------- Fechas ---------- */
const dos=n=>String(n).padStart(2,'0');
const clave=d=>`${d.getFullYear()}-${dos(d.getMonth()+1)}-${dos(d.getDate())}`;
const deClave=k=>{const [a,m,d]=k.split('-').map(Number);return new Date(a,m-1,d)};
const mas=(k,n)=>{const d=deClave(k);d.setDate(d.getDate()+n);return clave(d)};
const lunesDe=d=>mas(clave(d),-((d.getDay()+6)%7));
const hoy=()=>clave(new Date());
const mes=d=>d.toLocaleDateString('es-ES',{month:'long'});
function rango(k){const a=deClave(k),b=deClave(mas(k,6));
  return a.getMonth()===b.getMonth()?`Del ${a.getDate()} al ${b.getDate()} de ${mes(b)}`:`Del ${a.getDate()} de ${mes(a)} al ${b.getDate()} de ${mes(b)}`}

/* ---------- Guardado ---------- */
let D={recetas:[],menus:[],mensajes:[]};   // lo que pone Paloma
let E={v:1,semanas:{},recetas:[],personas:2,favoritas:[],ocultas:[],menus:{}};  // lo que se apunta en este aparato
let fotos={};                              // id de receta -> imagen
const nuevas={};                           // fotos recién publicadas, hasta que la web las tenga
let bd=null,memoria=false;
const abrirBD=()=>new Promise((ok,no)=>{const r=indexedDB.open('cuaderno-de-mama',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('cosas');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const leer=()=>new Promise((ok,no)=>{const o={},r=bd.transaction('cosas').objectStore('cosas').openCursor();
  r.onsuccess=()=>{const c=r.result;if(!c)return ok(o);o[c.key]=c.value;c.continue()};r.onerror=()=>no(r.error)});
const poner=(cambios,vaciar)=>new Promise((ok,no)=>{if(!bd)return no(new Error('sin guardado'));
  const t=bd.transaction('cosas','readwrite'),s=t.objectStore('cosas');if(vaciar)s.clear();
  for(const [k,v] of Object.entries(cambios))v===null?s.delete(k):s.put(v,k);
  t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});
async function guardar(extra={}){
  try{await poner({estado:E,...extra});return true}
  catch(e){console.error(e);if(!memoria){memoria=true;avisar('No he podido guardar. Lo que apuntes se perderá al cerrar.')}return false}
}
const FOTO=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const texto=(s,n=300)=>typeof s==='string'?s.slice(0,n):'';
function limpiarReceta(r){return {id:texto(r.id,40).replace(/[^A-Za-z0-9-]/g,''),nombre:texto(r.nombre,120),tipo:TIPOS.includes(r.tipo)?r.tipo:'Otros',
  de:r.de==='paloma'?'paloma':'mama',personas:Math.min(20,Math.max(1,+r.personas||2)),minutos:Math.max(0,+r.minutos||0),
  ingredientes:(Array.isArray(r.ingredientes)?r.ingredientes:[]).map(x=>texto(x)).filter(Boolean),pasos:(Array.isArray(r.pasos)?r.pasos:[]).map(x=>texto(x,3000)).filter(Boolean),consejo:texto(r.consejo,600),desc:texto(r.desc,200),antes:(Array.isArray(r.antes)?r.antes:[]).map(x=>texto(x,600)).filter(Boolean),momento:(Array.isArray(r.momento)?r.momento:[]).filter(x=>MOMENTO.includes(x)),...(RE_FOTO.test(r.foto||'')?{foto:r.foto}:{})}}
function limpiarEstado(x){
  const s={v:1,semanas:{},recetas:[],personas:Math.min(12,Math.max(1,Math.round(+x.personas)||2)),estrenado:!!x.estrenado};
  s.menus=Object.fromEntries(Object.entries(x.menus||{}).filter(([k,v])=>/^\d{4}-\d\d-\d\d$/.test(k)&&Number.isFinite(v)));
  for(const k of ['favoritas','ocultas'])s[k]=(Array.isArray(x[k])?x[k]:[]).filter(i=>typeof i==='string').map(i=>texto(i,60));
  s.recetas=(Array.isArray(x.recetas)?x.recetas:[]).map(limpiarReceta).filter(r=>r.id&&r.nombre);
  for(const [k,w] of Object.entries(x.semanas||{}))if(/^\d{4}-\d\d-\d\d$/.test(k)&&w){
    s.semanas[k]={platos:DIAS.map((_,d)=>MOMENTO.map((_,m)=>{const l=w.platos?.[d]?.[m];return Array.isArray(l)?l.map(p=>({id:p.id?texto(p.id,60):undefined,t:texto(p.t,120)})):[]})),
      hecho:Object.fromEntries(Object.entries(w.hecho||{}).filter(([,v])=>v===true)),extra:(Array.isArray(w.extra)?w.extra:[]).map(e=>({t:texto(e.t,120),ok:!!e.ok})).filter(e=>e.t)}}
  return s}

/* ---------- Recetas y semanas ---------- */
const todas=()=>[...E.recetas,...D.recetas.filter(r=>!E.ocultas.includes(r.id)&&!E.recetas.some(x=>x.id===r.id)).map(r=>({de:'paloma',...r}))];
const receta=id=>todas().find(r=>r.id===id);
const nombre=p=>receta(p.id)?.nombre||p.t||'Plato';
const nuevaSemana=()=>({platos:DIAS.map(()=>[[],[]]),hecho:{},extra:[]});
const semana=k=>E.semanas[k]||nuevaSemana();
const paraCambiar=k=>E.semanas[k]??=nuevaSemana();
const vacia=k=>!semana(k).platos.flat(2).length;
const RE_FOTO=/^fotos\/[A-Za-z0-9-]+\.jpg$/;
const rutaFoto=r=>r?(E.recetas.some(x=>x.id===r.id)?fotos[r.id]:nuevas[r.id])||(RE_FOTO.test(r.foto||'')?r.foto:''):'';
const foto=r=>rutaFoto(r)?`<span class="foto"><img src="${esc(rutaFoto(r))}" alt=""></span>`:'<span class="foto sin"></span>';
let lunes=lunesDe(new Date()),diaVisto=hoy();

/* ---------- Lista de la compra ---------- */
const UNIDADES={g:/^(g|gr|grs|gramos?)$/,kg:/^(kg|kgs|kilos?|kilogramos?)$/,ml:/^(ml|mililitros?)$/,cl:/^cl$/,l:/^(l|litros?)$/};
const CONTADAS=['cucharada','cucharadita','diente','lata','bote','bolsa','paquete','brik','vaso','taza','puñado','pizca','rebanada','loncha','hoja','rama','ramita','manojo','lomo','filete','rodaja','tarro','trozo','chorrito'];
const ABREV={cda:'cucharada',cdas:'cucharada',cdta:'cucharadita',cdtas:'cucharadita',cdita:'cucharadita',cditas:'cucharadita'};
const FRAC={'½':.5,'¼':.25,'¾':.75};
function partir(linea){
  let s=linea.trim().replace(/^[-•*·]\s*/,''),n=null,u='',m;
  if(m=s.match(/^(\d+)\s*(?:-|a|o)\s*(\d+)(?=\s|[a-z])/i))n=+m[2];
  else if(m=s.match(/^(\d+)\s*([½¼¾])/))n=+m[1]+FRAC[m[2]];
  else if(m=s.match(/^(\d+)\s+(\d+)\s*\/\s*([1-9]\d*)/))n=+m[1]+m[2]/m[3];
  else if(m=s.match(/^(\d+)\s*\/\s*([1-9]\d*)/))n=m[1]/m[2];
  else if(m=s.match(/^\d+(?:[.,]\d+)?/))n=/^\d{1,2}\.\d{3}$/.test(m[0])?+m[0].replace('.',''):+m[0].replace(',','.');
  else if(m=s.match(/^[½¼¾]/))n=FRAC[m[0]];
  else if(m=s.match(/^(medi[oa]|una?)(?=\s)/i))n=/^m/i.test(m[0])?.5:1;
  if(n!==null){s=s.slice(m[0].length).trim();
    const w=s.match(/^(\S+?)\.?(?=\s|$)/)?.[1]||'',b=w.toLowerCase();
    for(const k in UNIDADES)if(UNIDADES[k].test(b))u=k;
    if(!u)u=ABREV[b]||CONTADAS.find(c=>b===c||b===c+'s')||'';
    const resto=u?s.slice(w.length).replace(/^\.?\s*(de\s+)?/i,''):s;
    if(u&&!resto)u='';else s=resto;s=s.replace(/^de\s+/i,'');
    if(u==='kg'){u='g';n*=1000}if(u==='l'){u='ml';n*=1000}if(u==='cl'){u='ml';n*=10}}
  s=s.replace(/\s*[(,].*$/,'').replace(/\s+al gusto$/i,'').trim();
  if(/^soja$/i.test(s))s='Salsa de soja';
  return {n,u,nombre:s||linea.trim()}}
const raiz=s=>sinAcentos(s).split(/\s+/).map(w=>w.length>3?w.replace(/s$/,'').replace(/e$/,''):w).join(' ');
const BASICO='Mira si te queda';
const SECCIONES=[
  [BASICO,/^(ajo en polvo|sal|aceit|vinagr|pimienta|pimenton|comino|oregano|azafran|canela|laurel|azucar|agua|nuez moscada|especia|curcuma|curry)( |$)/],
  ['Despensa',/^(caldo|tomat (triturado|frito)|arroz|pasta|espagueti|macarr|fideo|lenteja|garbanzo|alubia|judia blanca|harina|pan |pan$|atun|aceituna|nuec|almendra|salsa|quinoa|cuscu|maiz|miel|levadura|chocolat|avena|pipa|noodl|semilla|sesamo|pasa( |$)|hummu|tortilla de trigo|tortilla de maiz|soja)/],
  ['Fruta y verdura',/^(cebolla|cebolleta|zanahoria|pimiento|ajo|espinaca|patata|limon|perejil|brocoli|coliflor|romero|calabacin|calabaza|judia|alcachofa|tomat|albahaca|puerro|lechuga|champinon|seta|pepino|apio|berenjena|aguacat|manzana|platano|naranja|pera|fresa|jengibr|rucula|canonigo|acelga|repollo|remolacha|boniato|esparrago|guisant|uva|melon|sandia|kiwi|tomillo|cilantro|menta|fruta|verdura|batata|lima( |$)|col( |$)|mezcla de lechuga|mango|edamam)/],
  ['Carne y pescado',/^(pollo|muslo|pechuga|pavo|ternera|cerdo|carn|jamon|chorizo|bacon|conejo|cordero|merluza|salmon|bacalao|dorada|lubina|gamba|langostino|calamar|sepia|mejillon|almeja|pescado|sardina|boqueron|ventresca|lomo|filet|contramuslo|hamburguesa|albondiga)/],
  ['Huevos y lácteos',/^(huevo|lech|queso|quesito|yogur|nata|mantequilla|requeson)/],
  ['Otras cosas',/./]];
const ORDEN=['Fruta y verdura','Carne y pescado','Huevos y lácteos','Despensa','Otras cosas','Mira si te queda'];
const numero=n=>{const e=Math.floor(n),f=n-e;return f===.5?(e||'')+'½':f===.25&&!e?'¼':n.toLocaleString('es-ES',{maximumFractionDigits:2})};
function cantidad(n,u){
  if(u==='g'||u==='ml'){const r=n<20?Math.ceil(n):Math.ceil(n/5)*5;return r>=1000?`${(r/1000).toLocaleString('es-ES',{maximumFractionDigits:2})} ${u==='g'?'kg':'l'}`:`${r} ${u}`}
  const r=Math.ceil(n*2-1e-9)/2;return numero(r)+(u?` ${u}${r>1?'s':''}`:'')}
function compraDe(k){
  const w=semana(k),mapa=new Map();
  for(const p of w.platos.flat(2)){const r=receta(p.id);if(!r)continue;
    for(const l of r.ingredientes){const x=partir(l),q=raiz(x.nombre);
      let c=mapa.get(q);if(!c)mapa.set(q,c={clave:q,nombres:new Set(),u:{},platos:new Set()});
      c.nombres.add(x.nombre);c.platos.add(r.nombre);
      if(x.n!==null)c.u[x.u]=(c.u[x.u]||0)+x.n*E.personas/r.personas}}
  const grupos=Object.fromEntries(ORDEN.map(s=>[s,[]]));
  for(const c of mapa.values()){const varios=(c.u['']||0)>1,ns=[...c.nombres].sort((a,b)=>varios?b.length-a.length:a.length-b.length);
    const s=SECCIONES.find(([,re])=>re.test(c.clave))[0];
    grupos[s].push({clave:c.clave,nombre:ns[0][0].toUpperCase()+ns[0].slice(1),cuanto:Object.entries(c.u).map(([u,n])=>cantidad(n,u)).join(' más '),ok:!!w.hecho[c.clave]})}
  return ORDEN.map(s=>[s,grupos[s].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'))]).filter(([,l])=>l.length)}

/* ---------- Mensajes de Paloma ---------- */
let otro=0;
function mensaje(){const h=hoy(),deHoy=D.mensajes.filter(m=>m.fecha===h),otros=D.mensajes.filter(m=>!m.fecha);
  if(deHoy.length&&!otro)return deHoy[0].texto;
  if(!otros.length)return '¡Te quiero, mamá!';
  return otros[(Math.round(deClave(h)/864e5)+otro)%otros.length].texto}
const nota=(titulo,t,cara='paloma-cara',boton='')=>`<section class="nota"><img src="img/${cara}.svg" alt=""><div><h2>${esc(titulo)}</h2><p>${esc(t)}</p></div>${boton}</section>`;

/* ---------- Pantallas ---------- */
const TONO=['trigo','lila','salvia'];
const titulo=(i,t,extra='')=>`<div class="cabeza"><h2>${icono(i)}${t}</h2>${extra}</div>`;
const navSemana=()=>`<div class="semanas"><button class="boton" data-a="mover" data-n="-7" aria-label="Semana anterior">${icono('izq')}</button><b>${rango(lunes)}</b><button class="boton" data-a="mover" data-n="7" aria-label="Semana siguiente">${icono('der')}</button>${lunes!==lunesDe(new Date())?'<button class="enlace" data-a="hoy">Ir a esta semana</button>':''}</div>`;
const corazon=r=>{const si=E.favoritas.includes(r.id);return `<button class="corazon" data-a="favorita" data-id="${esc(r.id)}" aria-pressed="${si}" aria-label="${esc(r.nombre)}, favorita">${icono('corazon')}</button>`};
const tarjeta=r=>`<li class="tarjeta"><a href="#receta-${esc(r.id)}">${foto(r)}<h3>${esc(r.nombre)}</h3><small>${r.minutos?`${icono('reloj')}${r.minutos} min`:esc(r.tipo)}</small></a>${corazon(r)}</li>`;
const consejoDelDia=()=>nota('Un mensaje de Paloma',mensaje(),'paloma-cara','<button class="boton" data-a="otro">Otro mensaje</button>');

function vInicio(){
  const L=lunesDe(new Date()),w=semana(L),d=(new Date().getDay()+6)%7,h=new Date().getHours(),hoyP=w.platos[d];
  const saludo=h<6||h>=21?'¡Buenas noches':h<14?'¡Buenos días':'¡Buenas tardes';
  const junta=l=>l.map(nombre).join(' con ').toLowerCase();
  const frase=hoyP[0].length&&hoyP[1].length?`Hoy tienes ${junta(hoyP[0])} para comer y ${junta(hoyP[1])} para cenar.`:hoyP[0].length?`Hoy tienes ${junta(hoyP[0])} para comer. ¿Y para cenar?`:hoyP[1].length?`Hoy cenas ${junta(hoyP[1])}. ¿Y para comer?`:'Hoy todavía no has elegido nada. ¿Qué te apetece?';
  const puestas=w.platos.flat().filter(l=>l.length).length;
  const plato=m=>{const l=hoyP[m],r=l.length?receta(l[0].id):null;return `<div class="hoy-plato ${m?'lila':'trigo'}">${l.length?foto(r):'<span class="foto sin"></span>'}<span class="etiqueta">${icono(m?'luna':'sol')}${m?'Cena':'Comida'}</span><div><h3>${l.length?l.map(p=>esc(nombre(p))).join('<br>'):'Sin elegir'}</h3>${r?`<a href="#receta-${esc(r.id)}">Ver receta</a>`:`<button class="enlace" data-a="hoyelegir" data-m="${m}">${l.length?'Cambiar':'Elegir '+MOMENTO[m]}</button>`}</div></div>`};
  const prox=[1,2,3,4,5].map(n=>{const k=mas(hoy(),n),D2=deClave(k),l=lunesDe(D2),i=(D2.getDay()+6)%7,p=semana(l).platos[i];
    return `<li><b class="${TONO[i%3]}">${DIAS[i].slice(0,3)}</b><span>${[0,1].map(m=>p[m].length?p[m].map(x=>esc(nombre(x))).join(', '):`<button class="enlace" data-a="proxelegir" data-l="${l}" data-d="${i}" data-m="${m}">Elegir ${MOMENTO[m]}</button>`).join('<br>')}</span></li>`}).join('');
  const g=compraDe(L).filter(([s])=>s!==BASICO).flatMap(([s,l])=>l.map(c=>({...c,tipo:'hecho'}))),cosas=[...w.extra.map((e,i)=>({clave:String(i),nombre:e.t,ok:e.ok,tipo:'extra'})),...g].sort((a,b)=>a.ok-b.ok);
  const favs=todas().sort((a,b)=>E.favoritas.includes(b.id)-E.favoritas.includes(a.id)||!!rutaFoto(b)-!!rutaFoto(a)).slice(0,4);
  return `<header class="portada"><div><img class="heroe" src="img/paloma-cocina.svg" alt="Paloma con delantal y cuchara de madera"><div class="bocadillo"><h1>${saludo}, mamá!</h1><p>${esc(frase)}</p></div><a class="papelito" href="#semana"><b>Tu semana</b><span>${puestas} de 14 comidas elegidas</span><i><i style="width:${puestas/14*100}%"></i></i></a></div></header>
  <div class="cuerpo rejilla">${menuNuevo(L)?`<div class="todo">${ofertaDe(L)}</div>`:''}<section class="caja">${titulo('corazon','Hoy en tu cocina',`<span class="fecha">${DIAS[d]}, ${new Date().getDate()} de ${mes(new Date())}</span>`)}<div class="hoy">${plato(0)}${plato(1)}</div></section>
  <section class="caja">${titulo('semana','Próximos días')}<ul class="proximos">${prox}</ul></section>
  <section class="caja">${titulo('recetas','Recetas','<a class="boton rosa" href="#recetas">Ver todas</a>')}<ul class="tarjetas cuatro">${favs.map(tarjeta).join('')||'<li>Todavía no hay recetas.</li>'}</ul></section>
  <section class="caja">${titulo('compra','La compra')}${cosas.length?`<ul>${cosas.slice(0,5).map(c=>filaCompra(c,c.tipo)).join('')}</ul>`:'<p>Elige los platos y te preparo la lista.</p>'}<a class="boton rosa ancho" href="#compra">Ver la lista entera</a></section>
  <div class="todo">${consejoDelDia()}</div></div>`}

function hueco(l,d,m){
  if(!l.length)return `<div class="hueco"><button class="boton vacio-b" data-a="elegir" data-d="${d}" data-m="${m}" aria-label="Elegir ${MOMENTO[m]} del ${DIAS[d].toLowerCase()}">${icono('mas')}Elegir ${MOMENTO[m]}</button></div>`;
  return `<div class="hueco">${l.map((p,i)=>`<button class="plato" data-a="plato" data-d="${d}" data-m="${m}" data-i="${i}">${foto(receta(p.id))}<span>${i?'':`<small>${m?'Cena':'Comida'}</small>`}<b>${esc(nombre(p))}</b></span></button>`).join('')}</div>`}
// Menú que Paloma ha publicado para una semana y que aquí aún no se ha puesto ni descartado
const menuNuevo=k=>D.menus.find(m=>m.semana===k&&E.menus[k]!==(m.v||0));
function ofertaDe(k){const m=menuNuevo(k),v=vacia(k);
  if(m)return `<section class="oferta"><img src="img/paloma-feliz.svg" alt=""><div><h2>¡Te he dejado el menú de esta semana!</h2><p>${v?'Ponlo y cambia después lo que quieras.':'Si lo pones, cambiará los platos que ya tienes elegidos.'}</p><div class="fila"><button class="boton oscuro" data-a="menu" data-id="${esc(m.id)}">Poner el menú de Paloma</button>${v?'':`<button class="boton" data-a="nomenu" data-k="${k}">Dejar lo que tengo</button>`}</div></div></section>`;
  if(!v||location.hash!=='#semana')return '';
  return `<section class="oferta"><div><h2>Esta semana está en blanco</h2><p>Elige los platos uno a uno, o empieza con todo puesto y cambia lo que quieras.</p><div class="fila">${D.menus.filter(m=>!m.semana||m.semana===k).map(m=>`<button class="boton oscuro" data-a="menu" data-id="${esc(m.id)}">Poner: ${esc(m.nombre||'el menú de Paloma')}</button>`).join('')}${vacia(mas(k,-7))?'':'<button class="boton" data-a="repetir">Repetir la semana anterior</button>'}<a class="boton" href="#cargar">Cargar la semana</a></div></div></section>`}
function vSemana(){
  const w=semana(lunes),h=hoy(),v=vacia(lunes),oferta=ofertaDe(lunes);
  return `<div class="cuerpo"><div class="cabeza"><h1>Mi semana</h1><div class="fila"><a class="boton" href="#cargar">${icono('cargar')}Cargar la semana</a><button class="boton oscuro" data-a="imprimir" data-que="semana">${icono('imprimir')}Imprimir</button></div></div>${navSemana()}${oferta}
  <ul class="caja dias">${DIAS.map((n,d)=>{const f=mas(lunes,d);return `<li class="dia${f===h?' es-hoy':''}"><h2>${n}<small>${f===h?'Hoy, ':''}${deClave(f).getDate()} de ${mes(deClave(f))}</small></h2>${hueco(w.platos[d][0],d,0)}${hueco(w.platos[d][1],d,1)}</li>`}).join('')}</ul>
  ${v?'':'<p><button class="enlace" data-a="vaciar">Dejar la semana en blanco</button></p>'}</div>`}

let filtro='',busca='';
const coincide=r=>(!filtro||(filtro==='favoritas'?E.favoritas.includes(r.id):filtro==='mama'||filtro==='paloma'?r.de===filtro:r.tipo===filtro))&&(!busca||sinAcentos(r.nombre+' '+r.ingredientes.join(' ')).includes(sinAcentos(busca)));
function tarjetas(){const l=todas().filter(coincide);
  if(!l.length){const [t,s]=busca?['No encuentro ninguna receta así','Prueba con otra palabra, o apúntala tú.']:filtro==='favoritas'?['Todavía no hay favoritas','Toca el corazón de las recetas que más te gusten.']:filtro==='mama'?['Aquí irán las recetas de mamá','Apunta esa que te sale tan bien y no volverás a buscar el papelito.']:['Aquí no hay recetas todavía','Añade la primera.'];
    return `<div class="caja vacio"><img src="img/mama-cara.svg" alt=""><h2>${t}</h2><p>${s}</p><a class="boton oscuro" href="#nueva">Añadir una receta</a></div>`}
  return `<ul class="tarjetas">${l.map(tarjeta).join('')}</ul>`}
function vRecetas(){const usados=TIPOS.filter(t=>todas().some(r=>r.tipo===t));
  return `<div class="cuerpo"><div class="cabeza"><h1>Recetas</h1><a class="boton oscuro" href="#nueva">${icono('mas')}Añadir una receta</a></div>
  <div class="filtros"><input id="busca" type="search" placeholder="Buscar plato o ingrediente" aria-label="Buscar plato o ingrediente" value="${esc(busca)}">${[['','Todas'],['favoritas','Favoritas'],['mama','De mamá'],['paloma','De Paloma'],...usados.map(t=>[t,t])].map(([k,t])=>`<button class="chip" data-a="filtro" data-k="${k}" aria-pressed="${filtro===k}">${t}</button>`).join('')}</div>
  <div id="tarjetas">${tarjetas()}</div></div>`}
function vReceta(id){const r=receta(id);
  if(!r)return `<div class="cuerpo"><div class="caja vacio"><h1>Esta receta ya no está</h1><a class="boton oscuro" href="#recetas">Ver las recetas</a></div></div>`;
  return `<div class="cuerpo"><p class="volver"><a href="#recetas">${icono('izq')}Recetas</a></p><div class="receta-cab"><div class="grande">${foto(r)}</div><div><h1>${esc(r.nombre)}</h1><p>${esc(r.tipo)}, para ${r.personas} ${r.personas===1?'persona':'personas'}${r.minutos?`, unos ${r.minutos} minutos`:''}</p>${r.desc?`<p>${esc(r.desc)}</p>`:''}<div class="fila"><button class="boton oscuro" data-a="poner" data-id="${esc(id)}">${icono('semana')}Poner en mi semana</button><button class="boton" data-a="imprimir" data-que="receta" data-id="${esc(id)}">${icono('imprimir')}Imprimir</button><a class="boton" href="#editar-${esc(id)}">${rutaFoto(r)?'Cambiar':'Cambiar o poner foto'}</a></div></div></div>
  <article class="caja hoja"><section><h2>Ingredientes</h2><ul class="ing">${r.ingredientes.map(i=>`<li>${esc(i)}</li>`).join('')||'<li>Sin apuntar</li>'}</ul></section><section>${r.antes?.length?`<h2>Antes de empezar</h2><ul class="ing antes">${r.antes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><br>`:''}<h2>Cómo se hace</h2>${r.pasos.length?`<ol>${r.pasos.map(p=>`<li><span>${esc(p)}</span></li>`).join('')}</ol>`:'<p>Sin apuntar</p>'}</section></article>
  ${r.consejo?nota(r.de==='mama'?'El truco de mamá':'El truco de Paloma',r.consejo,r.de==='mama'?'mama-cara':'paloma-feliz'):''}<p><button class="enlace" data-a="borrar" data-id="${esc(id)}">Borrar receta</button></p></div>`}

let fotoForm=null; // null: sin cambios, '': quitar, 'data:…': nueva
const BORRADOR='cuaderno-borrador',CARGA='cuaderno-carga';
const leerLocal=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const ponerLocal=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{}};
let nombreNuevo='';
function vForm(id){const r=id?receta(id):null;if(id&&!r)return vReceta(id);
  fotoForm=null;const b=leerLocal(BORRADOR),v=b&&b.id===(id||'')&&!nombreNuevo?b:{nombre:r?.nombre||nombreNuevo,tipo:r?.tipo,de:r?.de||(gh?'paloma':'mama'),personas:r?.personas||2,minutos:r?.minutos||'',ingredientes:r?.ingredientes.join('\n'),pasos:r?.pasos.join('\n'),consejo:r?.consejo,desc:r?.desc,antes:r?.antes?.join('\n')};nombreNuevo='';
  return `<div class="cuerpo"><h1 class="solo">${r?'Cambiar receta':'Añadir una receta'}</h1><form class="caja form" id="form" data-id="${esc(id||'')}" novalidate>
  <div class="form-foto"><div id="ver-foto">${verFoto(r&&rutaFoto(r))}</div><div><label for="f-foto">Foto del plato</label><input id="f-foto" type="file" accept="image/*"><small>Puedes dejarla para otro día.</small></div></div>
  <div><label for="f-nombre">Nombre del plato</label><input id="f-nombre" name="nombre" maxlength="120" value="${esc(v.nombre)}"></div>
  <div><label for="f-desc">En una frase <small>Si quieres.</small></label><input id="f-desc" name="desc" maxlength="200" value="${esc(v.desc)}"></div>
  <fieldset><legend>¿De quién es la receta?</legend><div class="fila">${[['mama','De mamá'],['paloma','De Paloma']].map(([k,t])=>`<label class="quien"><input type="radio" name="de" value="${k}"${v.de===k?' checked':''}><img src="img/${k}-cara.svg" alt="">${t}</label>`).join('')}</div></fieldset>
  <div class="tres"><div><label for="f-tipo">Tipo</label><select id="f-tipo" name="tipo">${TIPOS.map(t=>`<option${t===v.tipo?' selected':''}>${t}</option>`).join('')}</select></div><div><label for="f-personas">Personas</label><input id="f-personas" name="personas" type="number" inputmode="numeric" min="1" max="20" value="${esc(v.personas)}"></div><div><label for="f-minutos">Minutos</label><input id="f-minutos" name="minutos" type="number" inputmode="numeric" min="0" value="${esc(v.minutos)}"></div></div>
  <div class="par"><div><label for="f-ing">Ingredientes <small>Uno en cada línea. Así van solos a la lista de la compra.</small></label><textarea id="f-ing" name="ingredientes" rows="8" placeholder="200 g de arroz&#10;2 tomates&#10;Sal">${esc(v.ingredientes)}</textarea></div>
  <div><label for="f-pasos">Cómo se hace <small>Un paso en cada línea.</small></label><textarea id="f-pasos" name="pasos" rows="8">${esc(v.pasos)}</textarea></div></div>
  <div><label for="f-antes">Antes de empezar <small>Descongelar, marinar… Si hace falta.</small></label><textarea id="f-antes" name="antes" rows="2">${esc(v.antes)}</textarea></div>
  <div><label for="f-consejo">Un truco <small>Si quieres.</small></label><textarea id="f-consejo" name="consejo" rows="2">${esc(v.consejo)}</textarea></div>
  <p class="error" id="error" role="alert"></p>
  <div class="fila"><button class="boton oscuro" type="submit">${gh?'Publicar para mamá':'Guardar receta'}</button><button class="boton" type="submit" value="otra">${gh?'Publicar':'Guardar'} y añadir otra</button><button class="enlace" type="button" data-a="cancelar" data-id="${esc(id||'')}">Cancelar</button></div></form></div>`}
const verFoto=f=>f?`<img src="${esc(f)}" alt="Foto del plato"><button type="button" class="enlace" data-a="sinfoto">Quitar foto</button>`:'<span class="foto sin"></span>';

/* ---------- Cargar la semana ---------- */
let carga=null; // {texto, campos: 14 textos, aviso}: null si no se ha tocado
const camposDe=k=>semana(k).platos.flat().map(l=>l.map(nombre).join('\n'));
const RE_DIA=/^[^\p{L}\d]*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)(?!\p{L})/iu;
const RE_MOM=/^[^\p{L}\d]*(comida|almuerzo|mediod[ií]a|cena|desayuno|media ma[ñn]ana|merienda|tentempi[eé]|snack|recena)\s*(?:[:\-–—.]\s*|$)/iu;
const queDia=s=>{const m=s.match(RE_DIA);return m?DIAS.findIndex(d=>sinAcentos(d)===sinAcentos(m[1])):-1};
const queMom=s=>{const m=s.match(RE_MOM);if(!m)return null;const k=sinAcentos(m[1]);return /^(comida|almuerzo|mediodia)$/.test(k)?0:k==='cena'?1:-1};
// Reparte un menú pegado (por líneas o copiado de una tabla) en 14 huecos
function repartir(txt){
  const c=Array.from({length:14},()=>[]);let fuera=0,sueltas=0;
  const pon=(d,m,s)=>{for(let x of s.split(/\s+\+\s+|\s*[;|]\s*/)){x=x.replace(/^[\s\-–—•*·:.]+/,'').replace(/^(primer(o| plato)?|segundo( plato)?|postre|[12][ºª.)])\s*[:\-–]?\s+/i,'').replace(/[\s.;,]+$/,'');
    if(!x)continue;if(m===-1)fuera++;else if(d<0||m===null)sueltas++;else c[d*2+m].push(x)}};
  const filas=txt.replace(/\r/g,'').split('\n').map(l=>l.split('\t').map(x=>x.trim())).filter(f=>f.some(Boolean));
  const cab=filas.findIndex(f=>f.filter(x=>queDia(x)>=0).length>=2),cabM=filas.findIndex(f=>f.filter(x=>queMom(x)!==null).length>=2&&f.length>1);
  if(cab>=0){const cols=filas[cab].map(queDia);let m=null;
    for(const f of filas.slice(cab+1)){const q=queMom(f[0]);if(q!==null)m=q;f.forEach((x,i)=>{if(cols[i]>=0)pon(cols[i],m,x)})}}
  else if(cabM>=0){const cols=filas[cabM].map(queMom);let d=-1;
    for(const f of filas.slice(cabM+1)){const q=queDia(f[0]);if(q>=0)d=q;f.forEach((x,i)=>{if(cols[i]!==null&&cols[i]!==undefined)pon(d,cols[i],x)})}}
  else{const L=filas.flatMap(f=>f.join('\n').replace(/([.;,)\s])(?=(?:comida|almuerzo|cena|desayuno|merienda|media mañana)\s*:)/giu,'$1\n').split('\n')).map(x=>x.trim()).filter(Boolean);
    const quitaDia=l=>l.replace(RE_DIA,'').replace(/^\s*,?\s*\d{1,2}(\s*(de\s+)?\p{L}+(?=\s*(:|$))|\s*[/-]\s*\d{1,2}([/-]\d{2,4})?)?/iu,'').replace(/^\s*[:\-–—,.]\s*/,'').trim();
    const hayMom=L.some(l=>queMom(quitaDia(l))!==null||queMom(l)!==null);let d=-1,m=null,n=0;
    for(let l of L){const q=queDia(l);if(q>=0){d=q;m=null;n=0;l=quitaDia(l);if(!l)continue}
      const k=queMom(l);if(k!==null){m=k;l=l.replace(RE_MOM,'');if(!l)continue}
      if(hayMom)pon(d,m,l);else for(const x of l.split(/\s+\/\s+/)){pon(d,d<0?null:Math.min(n,1),x);n++}}}
  return {campos:c.map(l=>l.join('\n')),fuera,sueltas,total:c.flat().length}}
function vCargar(){const c=carga||{texto:'',campos:gh&&D.menus.some(m=>m.semana===lunes)?menuAPlatos(D.menus.find(m=>m.semana===lunes)).flat().map(l=>l.map(nombre).join('\n')):camposDe(lunes)};
  return `<div class="cuerpo"><h1 class="solo">Cargar la semana</h1>${navSemana()}
  <section class="caja form"><div><label for="c-texto">Pega aquí el menú entero <small>Copiado de un correo, un documento o una tabla, con los días y si es comida o cena. Yo lo reparto.</small></label><textarea id="c-texto" rows="6" placeholder="Lunes&#10;Comida: Lentejas con verduras&#10;Cena: Tortilla de patatas&#10;Martes…">${esc(c.texto)}</textarea></div><div class="fila"><button class="boton rosa" data-a="repartir">Repartir por días</button><p id="c-aviso" role="status">${esc(c.aviso||'')}</p></div></section>
  <form class="caja" id="carga"><div class="cabeza"><h2>Repasa la semana</h2></div><p>Un plato en cada línea. También puedes escribirlos aquí directamente.</p><div class="carga">${DIAS.map((n,d)=>`<fieldset><legend>${n}</legend>${[0,1].map(m=>`<div><label for="c${d*2+m}">${m?'Cena':'Comida'}</label><textarea id="c${d*2+m}" data-campo="${d*2+m}" rows="2">${esc(c.campos[d*2+m])}</textarea></div>`).join('')}</fieldset>`).join('')}</div><div class="fila"><button class="boton oscuro">${gh?'Publicar para mamá':'Guardar en esta semana'}</button><a class="enlace" href="#semana" data-a="dejarcarga">Cancelar</a></div></form></div>`}
const buscarPorNombre=t=>{const k=raiz(t);return todas().find(r=>raiz(r.nombre)===k)};
const aPlatos=s=>s.split('\n').map(x=>x.trim()).filter(Boolean).map(t=>{const r=buscarPorNombre(t);return r?{id:r.id,t:r.nombre}:{t:t.slice(0,120)}});

/* ---------- Publicar con GitHub (solo Paloma) ---------- */
// La llave se queda en este navegador y solo se envía a api.github.com.
const LLAVE='cocina-github';
let gh=(()=>{const x=leerLocal(LLAVE);return x&&/^[\w.-]+\/[\w.-]+$/.test(x.repo)&&x.llave?x:null})();
class Fallo extends Error{}
async function api(ruta,op={},cx=gh){let r;
  try{r=await fetch(`https://api.github.com/repos/${cx.repo}${ruta}`,{...op,cache:'no-store',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+cx.llave}})}catch{throw new Fallo('No he podido hablar con GitHub. Mira si tienes internet.')}
  if(r.ok)return r.json();
  const e=new Fallo(r.status===401?'GitHub no reconoce la llave. Puede que haya caducado.':r.status===404?'No encuentro ese sitio en GitHub, o la llave no tiene permiso para verlo.':r.status===403?'A la llave le falta permiso para escribir (“Contents: Read and write”), o hay que esperar un rato.':r.status===409||r.status===422?'Algo cambió a la vez en GitHub. Vuelve a intentarlo.':'GitHub ha dado un error. Prueba en un rato.');e.status=r.status;throw e}
const a64=s=>{const b=new TextEncoder().encode(s);let o='';for(let i=0;i<b.length;i+=8192)o+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(o)};
const de64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
const DATOS='/contents/datos/cuaderno.json';
async function traer(cx){const x=await api(DATOS,{},cx);try{const d=JSON.parse(de64(x.content));if(!Array.isArray(d.recetas)||!Array.isArray(d.menus)||!Array.isArray(d.mensajes))throw 0;return {d,sha:x.sha}}catch{throw new Fallo('El archivo de recetas de GitHub no se puede leer.')}}
// Lee lo último publicado, aplica el cambio y lo sube. Si alguien publicó a la vez, repite.
async function publicar(que,cambio){
  for(let n=0;;n++){const {d,sha}=await traer();cambio(d);
    try{await api(DATOS,{method:'PUT',body:JSON.stringify({message:que,content:a64(JSON.stringify(d,null,1)),sha})});D=d;notaEjemplo();return}
    catch(e){if(n<2&&(e.status===409||e.status===422))continue;throw e}}}
async function subirFoto(id,url){const ruta=`fotos/${id}-${Date.now().toString(36)}.jpg`;await api('/contents/'+ruta,{method:'PUT',body:JSON.stringify({message:'Foto de receta',content:url.split(',')[1]})});return ruta}
async function borrarFoto(ruta){if(!RE_FOTO.test(ruta||''))return;try{const x=await api('/contents/'+ruta);await api('/contents/'+ruta,{method:'DELETE',body:JSON.stringify({message:'Quitar foto',sha:x.sha})})}catch(e){console.error(e)}}
const notaEjemplo=()=>{$('#ejemplo').hidden=!D.ejemplo;$('#ejemplo').textContent='Los mensajes de Paloma son de ejemplo.'};
const LISTO='Publicado. Mamá lo verá en un par de minutos.';
async function conEspera(b,f){const t=b?.textContent;if(b){b.disabled=true;b.textContent='Publicando…'}
  try{await f();return true}catch(e){console.error(e);avisar(e instanceof Fallo?e.message:'No se ha podido publicar. No se ha perdido nada: vuelve a intentarlo.');return false}finally{if(b?.isConnected){b.disabled=false;b.textContent=t}}}
const repoDeAqui=()=>{const u=location.hostname.match(/^([\w-]+)\.github\.io$/)?.[1];return u?`${u}/${location.pathname.split('/')[1]||u+'.github.io'}`:''};
const enTexto=m=>m.fecha?`${m.fecha.split('-').reverse().join('/')}: ${m.texto}`:m.texto;
const deTexto=l=>{const m=l.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*:\s*(.+)$/);return m?{fecha:`${m[3]}-${dos(+m[2])}-${dos(+m[1])}`,texto:m[4]}:{texto:l}};
function vPaloma(){
  if(!gh)return `<div class="cuerpo"><h1 class="solo">El rincón de Paloma</h1><form class="caja form" id="conectar"><p>Conecta tu GitHub en este navegador y lo que cargues le llegará a mamá. Lo que ella añade se queda en su aparato.</p>
  ${enPrueba()?'<p class="falta">En esta versión de prueba no se puede conectar. Funcionará cuando la web tenga su propia dirección.</p>':''}
  <div><label for="g-repo">Sitio en GitHub <small>Tu usuario, una barra y el nombre del repositorio.</small></label><input id="g-repo" autocapitalize="off" spellcheck="false" placeholder="usuario/repositorio" value="${esc(repoDeAqui())}"></div>
  <div><label for="g-llave">Tu llave de GitHub <small>Hazla solo para este repositorio y con permiso “Contents: Read and write”.</small></label><input id="g-llave" type="password" autocomplete="off"></div>
  <p class="nota-peq">La llave se guarda solo en este navegador. No la pongas en el móvil de mamá ni en un ordenador compartido. <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Crear una llave en GitHub</a></p>
  <p class="error" id="g-error" role="alert"></p><div class="fila"><button class="boton oscuro"${enPrueba()?' disabled':''}>Conectar</button></div></form></div>`;
  return `<div class="cuerpo"><div class="cabeza"><h1>El rincón de Paloma</h1><button class="boton" data-a="desconectar">Desconectar</button></div>
  <p>Conectada a ${esc(gh.repo)}. Lo que publiques lo verá cualquiera que tenga la dirección de la web.</p>
  <section class="caja form"><h2>Publicar</h2><div class="fila"><a class="boton rosa" href="#nueva">${icono('mas')}Añadir una receta</a><a class="boton rosa" href="#cargar">${icono('cargar')}Cargar la semana</a></div></section>
  <form class="caja form" id="mensajes"><div><label for="g-mensajes">Mensajes para mamá <small>Uno en cada línea. Sale uno distinto cada día. Para una fecha concreta, empieza así: 14/02/2027: ¡Feliz día!</small></label><textarea id="g-mensajes" rows="10">${esc(D.mensajes.map(enTexto).join('\n'))}</textarea></div><div class="fila"><button class="boton oscuro">Publicar mensajes</button></div></form>
  ${D.recetas.some(r=>r.ejemplo)?'<section class="caja form"><h2>Recetas de ejemplo</h2><p>Son las que no tienen foto y venían como muestra. Puedes quitarlas todas a la vez. Las que hayas cambiado tú se quedan.</p><div class="fila"><button class="boton" data-a="sinejemplos">Quitar los ejemplos</button></div></section>':''}</div>`}

/* ---------- La compra ---------- */
const filaCompra=(c,a,extra='')=>`<li class="cosa"><label><input type="checkbox" data-c="${a}" value="${esc(c.clave)}"${c.ok?' checked':''}><span>${esc(c.nombre)}</span><em>${esc(c.cuanto||'')}</em></label>${extra}</li>`;
function vCompra(){const g=compraDe(lunes),w=semana(lunes),hay=g.length||w.extra.length;
  const cosas=g.filter(([s])=>s!==BASICO).flatMap(([,l])=>l),todo=hay&&cosas.every(c=>c.ok)&&w.extra.every(e=>e.ok);
  const sin=[...new Set(w.platos.flat(2).filter(p=>!receta(p.id)).map(nombre))];
  return `<div class="cuerpo"><div class="cabeza"><h1>La compra</h1>${hay?`<button class="boton oscuro" data-a="imprimir" data-que="compra">${icono('imprimir')}Imprimir</button>`:''}</div>${navSemana()}
  <div class="barra"><div class="personas"><span>Cantidades para</span><button class="boton" data-a="personas" data-n="-1" aria-label="Una persona menos">−</button><b>${E.personas}</b><button class="boton" data-a="personas" data-n="1" aria-label="Una persona más">+</button><span>${E.personas===1?'persona':'personas'}</span></div>
  <form class="anadir" id="mas"><input id="f-mas" maxlength="120" placeholder="Algo más: café, pan…" aria-label="Añadir algo a la lista" autocomplete="off"><button class="boton rosa">Añadir</button></form></div>
  ${sin.length?`<p class="falta">Sin receta, así que sus ingredientes no salen en la lista: ${sin.map(esc).join(', ')}.</p>`:''}
  ${hay?`<div class="caja lista">${w.extra.length?`<section><h3>Apuntado a mano</h3><ul>${w.extra.map((e,i)=>filaCompra({clave:String(i),nombre:e.t,ok:e.ok},'extra',`<button class="enlace" data-a="quitarextra" data-i="${i}" aria-label="Quitar ${esc(e.t)}">Quitar</button>`)).join('')}</ul></section>`:''}${g.map(([s,l])=>`<section><h3>${s}</h3><ul>${l.map(c=>filaCompra(c,'hecho')).join('')}</ul></section>`).join('')}</div>`
  :`<div class="caja vacio"><img src="img/mama-cara.svg" alt=""><h2>La lista está vacía</h2><p>Elige los platos de esta semana y te la preparo.</p><a class="boton oscuro" href="#semana">Elegir los platos</a></div>`}
  ${nota('Paloma dice',todo?'¡Todo comprado! Ahora siéntate un ratito, que te lo has ganado.':'Echa un vistazo a la nevera antes de salir y marca lo que ya tengas.',todo?'paloma-feliz':'paloma-cara')}</div>`}

function pintar(arriba){
  const h=location.hash.slice(1)||'inicio';let html,tab='recetas';
  if(h==='recetas')html=vRecetas();else if(h==='semana'){html=vSemana();tab='semana'}else if(h==='cargar'){html=vCargar();tab='cargar'}else if(h==='compra'){html=vCompra();tab='compra'}
  else if(h==='paloma'){html=vPaloma();tab='paloma'}
  else if(h==='nueva'){html=vForm();tab='nueva'}else if(h.startsWith('editar-'))html=vForm(h.slice(7));
  else if(h.startsWith('receta-'))html=vReceta(h.slice(7));else{html=vInicio();tab='inicio'}
  vista.innerHTML=html;
  document.querySelectorAll('nav a[href]').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if(arriba)scrollTo(0,0)}
// Vuelve a pintar y deja el foco donde estaba
function repintar(sel){pintar();if(sel)$(sel)?.focus({preventScroll:true})}

/* ---------- Ventanas y avisos ---------- */
let reloj;
function avisar(t,deshacer){clearTimeout(reloj);const c=$('#toast');c.innerHTML=`<div><span>${esc(t)}</span>${deshacer?'<button class="enlace">Deshacer</button>':''}</div>`;
  if(deshacer)c.querySelector('button').onclick=()=>{E=deshacer;guardar();pintar();c.innerHTML=''};
  reloj=setTimeout(()=>c.innerHTML='',deshacer?9000:5000)}
const copiaE=()=>structuredClone(E);
function abrir(titulo,cuerpo){dlg.innerHTML=`<div class="dcab"><h2 id="dlg-t">${esc(titulo)}</h2><button class="boton" data-a="cerrar">Cerrar</button></div>${cuerpo}`;if(!dlg.open)dlg.showModal()}
const preguntar=(t,cuerpo,si)=>new Promise(ok=>{abrir(t,`<p>${esc(cuerpo)}</p><div class="fila"><button class="boton oscuro" id="d-si">${esc(si)}</button><button class="boton" data-a="cerrar">No, dejarlo</button></div>`);
  let r=false;$('#d-si').onclick=()=>{r=true;dlg.close()};dlg.addEventListener('close',()=>ok(r),{once:true})});
let destino=null,buscaD='';
const va=r=>!r.momento?.length||r.momento.includes(MOMENTO[destino.m])?1:0;
function opciones(){const q=sinAcentos(buscaD),l=todas().filter(r=>!q||sinAcentos(r.nombre+' '+r.tipo+' '+r.ingredientes.join(' ')).includes(q)).sort((a,b)=>va(b)-va(a));
  return (buscaD.trim()?`<button class="plato" data-a="libre">${foto()}<span>Apuntar “${esc(buscaD.trim())}” <small>Sin receta</small></span></button>`:'')+l.map(r=>`<button class="plato" data-a="escoger" data-id="${esc(r.id)}">${foto(r)}<span>${esc(r.nombre)}<small>${esc(r.tipo)}</small></span></button>`).join('')}
function abrirElegir(d,m,i=null){destino={d,m,i};buscaD='';
  abrir(`${DIAS[d]}, ${MOMENTO[m]}`,`<input id="d-busca" type="search" placeholder="Busca, o escribe lo que quieras" aria-label="Buscar o escribir un plato"><div class="elegir" id="d-lista">${opciones()}</div>`)}
function colocar(p){const {d,m,i}=destino,l=paraCambiar(lunes).platos[d][m],antes=copiaE();
  i===null?l.push(p):l[i]=p;guardar();dlg.close();repintar(`[data-a=plato][data-d="${d}"][data-m="${m}"]`);avisar(`${nombre(p)}: ${DIAS[d].toLowerCase()}, ${MOMENTO[m]}.`,antes)}

/* ---------- Imprimir y copias ---------- */
const enPrueba=()=>!!window.claude||window.self!==window.top; // dentro de la vista previa no se puede imprimir ni descargar
function papel(que,id){const p=$('#papel');p.className=que==='semana'?'':'vertical';const w=semana(lunes);
  if(que==='semana')p.innerHTML=`<div class="p-cab"><h1>El menú de la semana</h1><p>${rango(lunes)}</p></div><table class="p-sem"><thead><tr><th></th><th>Comida</th><th>Cena</th></tr></thead><tbody>${DIAS.map((n,d)=>`<tr><th>${n}</th>${[0,1].map(m=>`<td>${w.platos[d][m].map(x=>esc(nombre(x))).join('<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="p-pie"><img src="img/paloma-cocina.svg" alt=""><p>${esc(mensaje())}<br>Paloma</p></div>`;
  if(que==='compra')p.innerHTML=`<div class="p-cab"><h1>La compra</h1><p>${rango(lunes)}</p></div><div class="p-lista">${[...(w.extra.length?[['Apuntado a mano',w.extra.map(e=>({nombre:e.t,ok:e.ok}))]]:[]),...compraDe(lunes)].map(([s,l])=>[s,l.filter(c=>!c.ok)]).filter(([,l])=>l.length).map(([s,l])=>`<section><h3>${s}</h3><ul>${l.map(c=>`<li><span>${esc(c.nombre)}${c.cuanto?`: ${esc(c.cuanto)}`:''}</span></li>`).join('')}</ul></section>`).join('')}</div>`;
  if(que==='receta'){const r=receta(id);p.innerHTML=`<div class="p-rec"><h1>${esc(r.nombre)}</h1><p>Para ${r.personas} ${r.personas===1?'persona':'personas'}</p><h2>Ingredientes</h2><ul class="ing">${r.ingredientes.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>${r.antes?.length?`<h2>Antes de empezar</h2><p>${r.antes.map(esc).join('<br>')}</p>`:''}<h2>Cómo se hace</h2><ol>${r.pasos.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>${r.consejo?`<h2>El truco de ${r.de==='mama'?'mamá':'Paloma'}</h2><p>${esc(r.consejo)}</p>`:''}</div>`}}
async function imprimir(que,id){
  if(enPrueba())return abrir('Imprimir','<p>En esta versión de prueba el botón de imprimir está apagado. Funcionará cuando la web tenga su propia dirección.</p>');
  papel(que,id);await Promise.all([...$('#papel').querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));print()}
function guardarCopia(){
  if(enPrueba())return abrir('Guardar una copia','<p>En esta versión de prueba no se pueden guardar copias. Funcionará cuando la web tenga su propia dirección.</p>');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({cuaderno:1,estado:E,fotos})],{type:'application/json'}));a.download=`la-cocina-de-mama-${hoy()}.json`;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),6e4);avisar('Copia guardada en tus descargas.')}
async function recuperar(f){let x;
  try{x=JSON.parse(await f.text());if(x.cuaderno!==1||!x.estado)throw 0;x.estado=limpiarEstado(x.estado)}catch{return avisar('Ese archivo no es una copia de esta cocina.')}
  if(!await preguntar('Recuperar esta copia','Se cambiará todo lo que hay ahora aquí por lo que hay en la copia.','Sí, recuperar'))return;
  const fs=Object.fromEntries(Object.entries(x.fotos||{}).filter(([k,v])=>/^[A-Za-z0-9-]+$/.test(k)&&typeof v==='string'&&FOTO.test(v)));
  try{await poner({estado:x.estado,...Object.fromEntries(Object.entries(fs).map(([k,v])=>['foto:'+k,v]))},true)}catch{return avisar('No he podido recuperar la copia. Todo sigue como estaba.')}
  E=x.estado;fotos=fs;pintar(true);avisar('Copia recuperada.')}
async function reducir(f){const u=URL.createObjectURL(f);try{const i=new Image();i.src=u;await i.decode();
  const k=Math.min(1,900/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,i.naturalWidth*k);c.height=Math.max(1,i.naturalHeight*k);
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.78)}finally{URL.revokeObjectURL(u)}}

/* ---------- Acciones ---------- */
const A={
  otro(){otro++;repintar('[data-a=otro]')},
  hoyelegir(b){lunes=lunesDe(new Date());abrirElegir((new Date().getDay()+6)%7,+b.dataset.m,semana(lunes).platos[(new Date().getDay()+6)%7][+b.dataset.m].length?0:null)},
  proxelegir(b){lunes=b.dataset.l;abrirElegir(+b.dataset.d,+b.dataset.m)},
  favorita(b){const id=b.dataset.id,i=E.favoritas.indexOf(id);i<0?E.favoritas.push(id):E.favoritas.splice(i,1);guardar();b.setAttribute('aria-pressed',i<0);if(filtro==='favoritas'&&$('#tarjetas'))$('#tarjetas').innerHTML=tarjetas()},
  repartir(){const t=$('#c-texto').value;if(!t.trim()){$('#c-aviso').textContent='Pega primero el menú.';return}
    const x=repartir(t);if(!x.total){$('#c-aviso').textContent='No he sabido repartirlo. Comprueba que salen los días, o escríbelo abajo.';return}
    carga={texto:t,campos:x.campos,aviso:`He colocado ${x.total} platos.${x.fuera?' He dejado fuera desayunos, meriendas y similares.':''}${x.sueltas?` ${x.sueltas===1?'1 línea no sé':x.sueltas+' líneas no sé'} dónde va${x.sueltas===1?'':'n'}: repásalo.`:''}`};ponerLocal(CARGA,carga);pintar();$('#carga').scrollIntoView({block:'nearest'})},
  dejarcarga(){carga=null;ponerLocal(CARGA,null)},
  apuntar(){const {d,m,i}=destino;nombreNuevo=nombre(semana(lunes).platos[d][m][i]);dlg.close();if(location.hash==='#nueva')pintar(true);else location.hash='nueva'},
  mover(b){lunes=mas(lunes,+b.dataset.n);repintar(`[data-a=mover][data-n="${b.dataset.n}"]`)},
  hoy(){lunes=lunesDe(new Date());pintar()},
  elegir(b){abrirElegir(+b.dataset.d,+b.dataset.m)},
  plato(b){const d=+b.dataset.d,m=+b.dataset.m,i=+b.dataset.i,p=semana(lunes).platos[d][m][i],r=receta(p.id);destino={d,m,i};
    abrir(nombre(p),`<p>${DIAS[d]}, ${MOMENTO[m]}</p><div class="columna">${r?`<a class="boton oscuro" href="#receta-${esc(r.id)}">Ver la receta</a>`:'<button class="boton oscuro" data-a="apuntar">Añadir su receta</button>'}<button class="boton" data-a="cambiar">Cambiar por otro plato</button><button class="boton" data-a="anadir">Añadir otro plato a esta ${MOMENTO[m]}</button><button class="boton" data-a="quitar">Quitar</button></div>`)},
  cambiar(){abrirElegir(destino.d,destino.m,destino.i)},
  anadir(){abrirElegir(destino.d,destino.m)},
  quitar(){const {d,m,i}=destino,antes=copiaE(),[p]=paraCambiar(lunes).platos[d][m].splice(i,1);guardar();dlg.close();repintar(`[data-d="${d}"][data-m="${m}"]`);avisar(`He quitado: ${nombre(p)}.`,antes)},
  escoger(b){colocar({id:b.dataset.id,t:receta(b.dataset.id).nombre})},
  libre(){colocar({t:buscaD.trim().slice(0,120)})},
  cerrar(){dlg.close()},
  nomenu(b){E.menus[b.dataset.k]=menuNuevo(b.dataset.k).v||0;guardar();pintar()},
  menu(b){const x=D.menus.find(m=>m.id===b.dataset.id),antes=copiaE();if(location.hash!=='#semana')lunes=x.semana||lunesDe(new Date());if(x.semana)E.menus[x.semana]=x.v||0;paraCambiar(lunes).platos=menuAPlatos(x);guardar();repintar('h1');avisar('Menú puesto. Cambia lo que quieras.',antes)},
  repetir(){const antes=copiaE();paraCambiar(lunes).platos=structuredClone(semana(mas(lunes,-7)).platos);guardar();pintar();avisar('He copiado la semana anterior.',antes)},
  vaciar(){const antes=copiaE(),w=paraCambiar(lunes);w.platos=nuevaSemana().platos;w.hecho={};guardar();pintar(true);avisar('Semana en blanco.',antes)},
  filtro(b){filtro=b.dataset.k;repintar(`[data-a=filtro][data-k="${filtro}"]`)},
  poner(b){const id=b.dataset.id,w=semana(lunes);
    abrir('¿Qué día?',`<p>${rango(lunes)}</p><div class="columna" style="overflow-y:auto">${DIAS.map((n,d)=>`<div class="fila"><b style="flex:1 1 90px">${n}</b>${[0,1].map(m=>`<button class="boton${w.platos[d][m].length?'':' vacio-b'}" data-a="ponerdia" data-d="${d}" data-m="${m}" data-id="${esc(id)}">${m?'Cena':'Comida'}</button>`).join('')}</div>`).join('')}</div><p class="nota-peq">Con borde de puntos: todavía libre. En los demás se añade como otro plato.</p>`)},
  ponerdia(b){destino={d:+b.dataset.d,m:+b.dataset.m,i:null};A.escoger(b)},
  async borrar(b){const r=receta(b.dataset.id);
    if(gh&&D.recetas.some(x=>x.id===r.id)&&!E.recetas.some(x=>x.id===r.id)){
      if(!await preguntar('Borrar receta',`“${r.nombre}” desaparecerá también de la web de mamá.`,'Sí, borrarla'))return;
      if(await conEspera(b,()=>publicar('Borrar receta',d=>{d.recetas=d.recetas.filter(x=>x.id!==r.id);for(const m of d.menus)m.dias=m.dias.map(x=>x.map(l=>l.map(p=>p===r.id?r.nombre:p)))}))){borrarFoto(r.foto);location.hash='recetas';avisar(LISTO)}return}
    if(!await preguntar('Borrar receta',`¿Seguro que quieres borrar “${r.nombre}”?`,'Sí, borrarla'))return;
    const antes=copiaE();E.recetas=E.recetas.filter(x=>x.id!==r.id);if(D.recetas.some(x=>x.id===r.id))E.ocultas.push(r.id);E.favoritas=E.favoritas.filter(x=>x!==r.id);
    for(const w of Object.values(E.semanas))for(const p of w.platos.flat(2))if(p.id===r.id){delete p.id;p.t=r.nombre}
    guardar();location.hash='recetas';avisar('Receta borrada.',antes)},
  cancelar(b){ponerLocal(BORRADOR,null);location.hash=b.dataset.id?'receta-'+b.dataset.id:'recetas'},
  sinfoto(){fotoForm='';$('#ver-foto').innerHTML=verFoto();$('#f-foto').value=''},
  personas(b){E.personas=Math.min(12,Math.max(1,E.personas+ +b.dataset.n));guardar();repintar(`[data-a=personas][data-n="${b.dataset.n}"]`)},
  quitarextra(b){const antes=copiaE(),[e]=paraCambiar(lunes).extra.splice(+b.dataset.i,1);guardar();pintar();avisar(`He quitado: ${e.t}.`,antes)},
  imprimir(b){imprimir(b.dataset.que,b.dataset.id)},
  async desconectar(){if(!await preguntar('Desconectar GitHub','Se borrará la llave de este navegador. Lo publicado sigue en la web.','Sí, desconectar'))return;gh=null;ponerLocal(LLAVE,null);pintar(true)},
  async sinejemplos(b){if(!await preguntar('Quitar los ejemplos','Se quitarán de la web las recetas de ejemplo. Las tuyas se quedan.','Sí, quitarlos'))return;
    if(await conEspera(b,()=>publicar('Quitar ejemplos',d=>{const n=new Map(d.recetas.filter(r=>r.ejemplo).map(r=>[r.id,r.nombre]));d.recetas=d.recetas.filter(r=>!r.ejemplo);d.menus=d.menus.filter(m=>m.semana);for(const m of d.menus)m.dias=m.dias.map(x=>x.map(l=>l.map(p=>n.get(p)||p)))}))){pintar();avisar(LISTO)}},
  imprimirmenu(){imprimir('semana')},
  copia:guardarCopia,recuperar(){$('#archivo').click()}
};
// Los platos apuntados sin receta con este mismo nombre quedan enlazados a ella
const enlazar=r=>{for(const w of Object.values(E.semanas))for(const p of w.platos.flat(2))if(!receta(p.id)&&raiz(p.t||'')===raiz(r.nombre)){p.id=r.id;p.t=r.nombre}};
const menuAPlatos=x=>DIAS.map((_,d)=>MOMENTO.map((_,m)=>(x.dias[d]?.[m]||[]).map(p=>{const r=D.recetas.find(q=>q.id===p);return r?{id:p,t:r.nombre}:{t:String(p)}})));

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(b)return A[b.dataset.a](b);
  if(e.target===dlg||e.target.closest('dialog a'))dlg.close()});
document.addEventListener('input',e=>{const t=e.target;
  if(t.id==='busca'){busca=t.value;$('#tarjetas').innerHTML=tarjetas()}
  else if(t.id==='d-busca'){buscaD=t.value;$('#d-lista').innerHTML=opciones()}
  else if(t.form?.id==='form'&&t.type!=='file'){const f=Object.fromEntries(new FormData(t.form));f.id=t.form.dataset.id;ponerLocal(BORRADOR,f)}
  else if(t.id==='c-texto'||t.dataset.campo){carga={texto:$('#c-texto').value,campos:[...document.querySelectorAll('[data-campo]')].map(x=>x.value)};ponerLocal(CARGA,carga)}});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.id==='archivo'&&t.files[0]){const f=t.files[0];t.value='';return recuperar(f)}
  if(t.id==='f-foto'&&t.files[0]){try{fotoForm=await reducir(t.files[0]);$('#ver-foto').innerHTML=verFoto(fotoForm)}catch{t.value='';avisar('No he podido abrir esa foto. Prueba con otra.')}return}
  if(t.dataset.c){const w=paraCambiar(lunes);if(t.dataset.c==='extra')w.extra[+t.value].ok=t.checked;else if(t.checked)w.hecho[t.value]=true;else delete w.hecho[t.value];
    guardar();repintar(`[data-c="${t.dataset.c}"][value="${CSS.escape(t.value)}"]`)}});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target;
  if(f.id==='mas'){const t=$('#f-mas').value.trim();if(t){paraCambiar(lunes).extra.push({t,ok:false});guardar();repintar('#f-mas')}return}
  if(f.id==='conectar'){if(enPrueba())return;const cx={repo:$('#g-repo').value.trim().replace(/^https:\/\/github\.com\//,'').replace(/\/$/,''),llave:$('#g-llave').value.trim()};
    if(!/^[\w.-]+\/[\w.-]+$/.test(cx.repo)||!cx.llave){$('#g-error').textContent='Faltan datos: escribe usuario/repositorio y tu llave.';return}
    try{e.submitter.disabled=true;D=(await traer(cx)).d;gh=cx;ponerLocal(LLAVE,cx);pintar(true);avisar('Conectada.')}catch(x){$('#g-error').textContent=x.message;e.submitter.disabled=false}return}
  if(f.id==='mensajes'){const l=$('#g-mensajes').value.split('\n').map(x=>x.trim()).filter(Boolean).map(deTexto);
    if(await conEspera(e.submitter,()=>publicar('Mensajes',d=>{d.mensajes=l;d.ejemplo=false})))avisar(LISTO);return}
  if(f.id==='carga'){const antes=copiaE(),campos=[...f.querySelectorAll('[data-campo]')].map(x=>aPlatos(x.value));
    if(gh){const k=lunes;if(!campos.flat().length)return avisar('La semana está vacía. Escribe algún plato.');
      // Solo se publican enlaces a recetas que ya están publicadas; el resto va con su nombre
      const dias=DIAS.map((_,d)=>[campos[d*2],campos[d*2+1]].map(l=>l.map(p=>D.recetas.some(r=>r.id===p.id)?p.id:p.t)));
      if(!await conEspera(e.submitter,()=>publicar('Menú de la semana',d=>{d.menus=d.menus.filter(m=>m.semana!==k);d.menus.push({id:'s'+k,semana:k,nombre:'El menú de Paloma',v:Date.now(),dias})})))return;
      A.dejarcarga();E.menus[k]=D.menus.find(m=>m.semana===k).v;paraCambiar(k).platos=menuAPlatos(D.menus.find(m=>m.semana===k));await guardar();location.hash='semana';avisar(LISTO);return}
    paraCambiar(lunes).platos=DIAS.map((_,d)=>[campos[d*2],campos[d*2+1]]);if(!await guardar())return;
    A.dejarcarga();location.hash='semana';const sin=new Set(campos.flat().filter(p=>!p.id).map(p=>raiz(p.t))).size;
    avisar(sin?`Semana cargada. ${sin===1?'Hay 1 plato':`Hay ${sin} platos`} sin receta: tócalos para añadirla.`:'Semana cargada.',antes);return}
  if(f.id!=='form')return;const otraMas=e.submitter?.value==='otra';
  const seguir=()=>{if(!otraMas)location.hash='receta-'+id;else if(location.hash==='#nueva')pintar(true);else location.hash='nueva'};
  const v=Object.fromEntries(new FormData(f)),lineas=s=>s.split('\n').map(x=>x.trim().replace(/^[-•*·]\s*/,'')).filter(Boolean);
  if(!v.nombre.trim()){$('#error').textContent='Ponle un nombre al plato.';$('#f-nombre').focus();return}
  const id=f.dataset.id||'m'+Date.now().toString(36),r=limpiarReceta({...v,id,nombre:v.nombre.trim(),ingredientes:lineas(v.ingredientes),pasos:lineas(v.pasos),antes:lineas(v.antes),momento:receta(id)?.momento});
  if(gh){const vieja=D.recetas.find(x=>x.id===id);let ruta=fotoForm===''?'':r.foto||vieja?.foto||'';const nueva=fotoForm||(fotoForm===null&&fotos[id])||null;
    const bien=await conEspera(e.submitter,async()=>{if(nueva)ruta=await subirFoto(id,nueva);const lista={...r,...(ruta?{foto:ruta}:{})};if(!ruta)delete lista.foto;
      await publicar('Receta: '+r.nombre,d=>{const k=d.recetas.findIndex(x=>x.id===id);k<0?d.recetas.unshift(lista):d.recetas[k]=lista;for(const m of d.menus)m.dias=m.dias.map(x=>x.map(l=>l.map(p=>raiz(p)===raiz(r.nombre)?id:p)))})});
    if(!bien)return;
    if(nueva)nuevas[id]=nueva;else if(!ruta)delete nuevas[id];if(vieja?.foto&&vieja.foto!==ruta)borrarFoto(vieja.foto);
    E.recetas=E.recetas.filter(x=>x.id!==id);delete fotos[id];enlazar(r);await guardar({['foto:'+id]:null});ponerLocal(BORRADOR,null);avisar(LISTO);return seguir()}
  const antesR=receta(id),i=E.recetas.findIndex(x=>x.id===id);if(i<0&&antesR?.foto&&fotoForm===null)r.foto=antesR.foto;i<0?E.recetas.unshift(r):E.recetas[i]={...r,...(fotoForm===null&&E.recetas[i].foto?{foto:E.recetas[i].foto}:{})};enlazar(r);
  const extra={};if(fotoForm!==null){if(fotoForm)fotos[id]=fotoForm;else delete fotos[id];extra['foto:'+id]=fotoForm||null}
  if(await guardar(extra)){ponerLocal(BORRADOR,null);avisar('¡Receta guardada!')}
  seguir()});
// Una foto que aún no está en la web se ve como plato vacío
document.addEventListener('error',e=>{const s=e.target.closest?.('.foto');if(s&&e.target.tagName==='IMG'){e.target.remove();s.classList.add('sin')}},true);
addEventListener('hashchange',()=>{if(dlg.open)dlg.close();pintar(true)});
// Al volver a abrir la web otro día, pasa a la fecha nueva
document.addEventListener('visibilitychange',()=>{if(document.hidden||hoy()===diaVisto)return;const eraActual=lunes===lunesDe(deClave(diaVisto));diaVisto=hoy();otro=0;if(eraActual)lunes=lunesDe(new Date());if(!$('#form')&&!$('#carga'))pintar()});

$('#nav').innerHTML=[['inicio','Inicio'],['recetas','Recetas'],['semana','Mi semana'],['compra','La compra'],['nueva','Añadir receta','mas'],['cargar','Cargar semana']].map(([h,t,i])=>`<a href="#${h}"${i||h==='cargar'?' class="extra"':''}>${icono(i||h)}<span>${t}</span></a>`).join('')+`<button class="extra" data-a="imprimirmenu">${icono('imprimir')}<span>Imprimir menú</span></button>`;

/* ---------- Empezar ---------- */
(async()=>{
  try{const r=await fetch('datos/cuaderno.json',{cache:'no-cache'});if(!r.ok)throw new Error(r.status);D=await r.json()
    // Conectada: se lee directamente lo último publicado, sin esperar a que la web se actualice
    if(gh)try{D=(await traer()).d}catch(e){avisar(e.message)}}
  catch(e){console.error(e);avisar('No he podido traer las recetas de Paloma. Mira si tienes internet.')}
  try{bd=await abrirBD();const x=await leer();if(x.estado)E=limpiarEstado(x.estado);for(const k in x)if(k.startsWith('foto:'))fotos[k.slice(5)]=x[k];navigator.storage?.persist?.().catch(()=>{})}catch(e){console.error(e)}
  // La primera versión empezaba con una semana de ejemplo: se quita una sola vez
  if(E.estrenado){for(const w of Object.values(E.semanas)){w.platos=nuevaSemana().platos;w.hecho={}}E.estrenado=false;guardar()}
  notaEjemplo();
  carga=leerLocal(CARGA);pintar();
})();
