/* Atalaya 360° · Mapa societario (mapa.html)
 * Quién es dueño de qué en el grupo, qué riesgos hay y qué papel falta, sacado de las escrituras.
 * Pestañas: Mapa, Riesgos, Supuestos, Documentación, Cuentas, Inmuebles, Movimientos, Inspección tributaria, Marco legal,
 * Informes y Actas. Los datos viven por empresa en el servidor (js/mapa/plataforma.js); la IA lee escrituras y cuentas y
 * propone cambios que solo se aplican si se confirman. Todo lo legal y fiscal, a validar con la asesoría.
 */
(function(){
'use strict';
const $=(s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
let ST={soc:[],per:[],rie:[],fal:[],mov:[],esc:[],sup:[],his:[]};
let GRP={nombre:'',corto:'',dom:'',domCorto:'',familia:[],interlocutor:'la asesoría',contexto:'',compradores:[],prefijo:'',cuadrosLibres:true};
let db=null, sample=null, sel=GRP.dom, verFam=false, supuesto=[];
const NIVEL={rojo:'Rojo',ambar:'Ámbar',verde:'Verde'};
const SIN_IA='La lectura con IA no está disponible: el servidor de Atalaya no tiene la conexión con Claude configurada. Puede introducir los datos a mano.';
const TIPO={familia:'Familia',grupo:'Sociedad del grupo',tercero:'Tercero',sale:'Tiene que salir',sin_papel:'Sin papeles'};
const FAMILIA=GRP.familia;
const eur=n=>n==null||isNaN(n)?'—':Math.round(n).toLocaleString('es-ES')+' €';
const pc=n=>n==null||isNaN(n)?'—':(n>100&&n<100.1?(n=100):0,(Math.round(n*100)/100).toLocaleString('es-ES',{maximumFractionDigits:2})+' %');
function h(tag,attrs,...kids){const e=document.createElement(tag);if(attrs)for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='text')e.textContent=v;else e.setAttribute(k,v===true?'':v)}for(const k of kids.flat()){if(k==null||k===false)continue;e.append(k.nodeType?k:document.createTextNode(String(k)))}return e}
function s(tag,attrs,...kids){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);if(attrs)for(const[k,v]of Object.entries(attrs)){if(v==null)continue;if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='text')e.textContent=v;else e.setAttribute(k,v)}for(const k of kids.flat())if(k)e.append(k);return e}
function toast(t){const d=h('div',{class:'toast',text:t,role:'status'});(document.getElementById('mapaApp')||document.body).append(d);setTimeout(()=>d.remove(),4200)}
const socById=id=>ST.soc.find(x=>x.id===id);
// Identificador único aunque se creen muchos en el mismo milisegundo (la lectura en bloque aplica varias escrituras seguidas)
let uidN=0;const uid=p=>p+Date.now().toString(36)+(++uidN).toString(36)+Math.random().toString(36).slice(2,5);
const nombreSoc=id=>id==='grupo'?'Todo el grupo':(socById(id)?.corto||((ST.apar||{}).soc||[]).find(x=>x.id===id)?.corto||id);

/* ---------- cálculo ---------- */
function riesgosAbiertos(id){return ST.rie.filter(r=>r.soc===id&&r.estado!=='resuelto')}
const TRAMOS=[[85,'t1','Acción inminente','Esta semana'],[70,'t2','Prioridad alta','En 30 días'],[50,'t3','Prioridad media','En 60–90 días'],[30,'t4','Programada','En 3–6 meses'],[0,'t5','Baja','En 12 meses']];
// El peso sale del motor de riesgos (js/mapa/motor-riesgos.js), que se rehace solo cuando cambian los datos que usa
let MOTOR=null;function motor(){const k=[ST.soc,ST.cue,ST.rie,ST.trib,ST.pro,ST.esc];if(!MOTOR||k.some((x,i)=>x!==MOTOR.k[i]))MOTOR={k,m:window.A360Motor({soc:(ST.soc||[]).filter(c=>!c.fuera_grupo),cue:ST.cue||[],rie:ST.rie||[],trib:ST.trib||[],pro:ST.pro||[],esc:ST.esc||[]})};return MOTOR.m}
function pesoR(r){return motor().peso(r)}
function tramo(p){return TRAMOS.find(t=>p>=t[0])||TRAMOS[4]}
const colT=p=>`var(--${tramo(p)[1]})`;
function pesoSoc(id){const ab=riesgosAbiertos(id);return ab.length?Math.max(...ab.map(pesoR)):null}
function semaforo(soc){
  if(!soc.documentada)return 'gris';
  const ab=riesgosAbiertos(soc.id);
  if(ab.some(r=>r.nivel==='rojo'))return 'rojo';
  if(ab.some(r=>r.nivel==='ambar'))return 'ambar';
  return 'verde';
}
function alcance(soc){const ab=riesgosAbiertos(soc.id);if(ab.some(r=>r.nivel==='rojo'&&r.alcance==='grupo'))return 'Pone en riesgo el conjunto';if(ab.length)return 'Fisura local';return soc.documentada?'Sin riesgos abiertos':'Sin escrituras en la carpeta'}
function participacionDe(socs,holders){
  const idx=Object.fromEntries(socs.map(x=>[x.id,x]));const memo={};
  function own(holder,cid,depth){const k=holder+'>'+cid;if(k in memo)return memo[k];if(depth>8)return 0;const c=idx[cid],s=(c?.socios||[]).reduce((a,x)=>a+(+x.pct||0),0),red=s>100&&s<=100.1?s:100;let t=0; // 100,01 % por redondeo es el 100 %
    for(const so of (c?.socios||[])){const p=(+so.pct||0)/red;if(!p)continue;if(so.ref===holder)t+=p;else if(so.ref&&idx[so.ref]&&so.ref!==cid&&so.ref!==holder)t+=p*own(holder,so.ref,depth+1)}
    return memo[k]=t}
  const out={};for(const c of socs){out[c.id]=c.id===holders[0]&&holders.length===1?100:holders.reduce((a,f)=>a+own(f,c.id,0),0)*100}
  return out;
}
function grupoFiscal(socs,dom,umbral){
  const idx=Object.fromEntries(socs.map(x=>[x.id,x]));const dir=(h,c)=>(idx[c]?.socios||[]).filter(so=>so.ref===h).reduce((a,so)=>a+(+so.pct||0),0);
  const pct={},dentro=new Set();let cambia=true,vueltas=0;
  while(cambia&&vueltas++<10){cambia=false;for(const c of socs){if(c.id===dom)continue;let v=dir(dom,c.id);for(const k of dentro){if(k!==c.id)v+=dir(k,c.id)*pct[k]/100}pct[c.id]=v;
    if(v>=umbral&&!dentro.has(c.id)){dentro.add(c.id);cambia=true}}}
  return {pct,dentro};
}
function participacionFamilia(socs){
  const idx=Object.fromEntries(socs.map(x=>[x.id,x]));
  const memo={};
  function own(holder,cid,depth){const k=holder+'>'+cid;if(k in memo)return memo[k];if(depth>8)return 0;const c=idx[cid],s=(c?.socios||[]).reduce((a,x)=>a+(+x.pct||0),0),red=s>100&&s<=100.1?s:100;let t=0;
    for(const so of (c?.socios||[])){const p=(+so.pct||0)/red;if(!p)continue;if(so.ref===holder)t+=p;else if(so.ref&&idx[so.ref]&&so.ref!==cid)t+=p*own(holder,so.ref,depth+1)}
    return memo[k]=t}
  // Si a la familia, o a una sociedad por la que pasa, le falta un porcentaje por confirmar, el total no consta: null, no una suma a medias
  const duda=(id,v)=>{const c=idx[id];if(!c||v.has(id))return false;v.add(id);return (c.socios||[]).some(so=>so.ref&&(FAMILIA.includes(so.ref)||idx[so.ref])&&(c.reparto_dudoso&&so.pct==null||duda(so.ref,v)))};
  const out={};for(const c of socs){out[c.id]=duda(c.id,new Set())?null:FAMILIA.reduce((a,f)=>a+own(f,c.id,0),0)*100}
  return out;
}

/* ---------- KPIs ---------- */
function pintarKpis(){
  const ab=ST.rie.filter(r=>r.estado!=='resuelto');
  const fam=participacionFamilia(ST.soc);
  const falt=ST.fal.filter(f=>f.estado!=='recibido').length;
  const k=[['g',ST.soc.filter(x=>x.documentada&&!x.fuera_grupo).length,'sociedades con escrituras'],['r',ab.filter(r=>pesoR(r)>=85).length,'acciones inminentes (≥ 85 %)'],['a',ab.filter(r=>pesoR(r)>=50&&pesoR(r)<85).length,'riesgos a 30–90 días'],['',falt,'documentos que faltan'],['g',pc(fam[GRP.dom]),'de la cabecera'+(GRP.domCorto?' ('+GRP.domCorto+')':'')+' es de la familia'+(fam[GRP.dom]==null&&GRP.dom?' (faltan porcentajes por confirmar)':'')+(ST.soc.some(c=>c.id!==GRP.dom&&!c.fuera_grupo&&(c.socios||[]).some(s=>s.tipo==='tercero'||s.tipo==='sale'))?' · en otras sociedades hay socios de fuera':''),'kpiFamilia']];
  const c=$('#kpis');c.replaceChildren(...k.map(([cl,v,t,id])=>h('div',{class:'kpi '+cl,id:id||null},h('b',{text:String(v)}),h('span',{text:t}))));
}

/* ---------- mapa ---------- */
/* Círculo de una persona a la medida de su nombre (de 18 a 32 de radio); si aun así no cabe, la letra se reduce */
const radioPer=p=>Math.max(18,Math.min(32,Math.round(String(p.nombre||'').length*3.6+5)));
const letraPer=p=>{const n=String(p.nombre||'').length||1;return Math.max(8.5,Math.min(11.5,Math.floor((2*radioPer(p)-8)/(n*0.62)*10)/10))};
function pintarMapa(){
  const svg=$('#red');svg.replaceChildren();
  autoPos();separarCajas();const ancho=anchoMapa();svg.setAttribute('viewBox','0 0 '+ancho+' '+altoMapa());
  // Letra legible: el dibujo no baja del 90 % de su tamaño (si no cabe, se desliza dentro del lienzo)
  svg.style.minWidth=(ancho>1000?Math.round(ancho*0.9):760)+'px';ajustarAncho(ancho);
  const W=150,H=64, fam=participacionFamilia(ST.soc);
  const SOC=socDibujo();pintarFuera();
  const pos=Object.fromEntries([...SOC.map(x=>[x.id,{x:x.x,y:x.y,soc:x}]),...perDibujo().map(p=>[p.id,{x:p.x,y:p.y,per:p}])]);
  const gA=s('g'), gN=s('g'), gT=s('g'); // los porcentajes van encima de todo: ninguno queda tapado por una caja
  const libre=(x,y)=>!SOC.some(c=>Math.abs(c.x-x)<W/2+16&&Math.abs(c.y-y)<H/2+8)&&!gT._p.some(p=>Math.abs(p[0]-x)<36&&Math.abs(p[1]-y)<12);gT._p=[];
  for(const c of SOC){for(const so of c.socios||[]){if(!so.ref||!pos[so.ref])continue;const a=pos[so.ref],b=pos[c.id];
    const y1=a.y+(a.per?radioPer(a.per)-2:H/2), y2=b.y-H/2, my=(y1+y2)/2;
    const hi=sel&&(c.id===sel||so.ref===sel);
    const peq=so.pct!=null&&so.pct<3;
    // Dos sociedades a la misma altura se unen de lado a lado; las demás, de arriba abajo
    // (si hay otra caja entre las dos, por debajo de la fila: por detrás no se vería de quién es la línea)
    const lado=!a.per&&y2-y1<14,tapa=lado&&Math.abs(a.y-b.y)<20&&SOC.some(c=>c!==a.soc&&c!==b.soc&&Math.abs(c.y-a.y)<H&&(c.x-a.x)*(c.x-b.x)<0),dx=b.x>a.x?1:-1,P=tapa?[[a.x,a.y+H/2],[a.x+dx*30,a.y+H/2+44],[b.x-dx*30,b.y+H/2+44],[b.x,b.y+H/2]]:lado?[[a.x+dx*W/2,a.y],[(a.x+b.x)/2,a.y],[(a.x+b.x)/2,b.y],[b.x-dx*W/2,b.y]]:[[a.x,y1],[a.x,my],[b.x,my],[b.x,y2]];
    gA.append(s('path',{d:`M${P[0]} C${P[1]} ${P[2]} ${P[3]}`,class:'arista'+(so.tipo==='familia'?' fam':'')+(hi?' hi':''),'stroke-dasharray':peq?'3 4':null,opacity:peq&&!hi?0.55:null}));
    const en=t=>{const u=1-t,k=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];return [0,1].map(e=>P.reduce((x,p,n)=>x+k[n]*p[e],0))},t0=lado?0.5:a.per?(a.per.rol?(y2-y1<60?0.85:0.55):0.32):0.78;
    // El primer hueco libre de la línea, empezando por su sitio de siempre
    const q=[t0,...[0.06,-0.06,0.12,-0.12,0.18,-0.18,0.26,-0.26,0.34,-0.34,0.42,-0.42].map(d=>t0+d)].filter(t=>t>0.08&&t<0.94).map(en).concat([[(a.x+b.x)/2,Math.max(a.y,b.y)+H/2+12],[(a.x+b.x)/2,Math.min(a.y,b.y)-H/2-12]]).find(([x,y])=>libre(x,y))||en(t0);gT._p.push(q);
    gT.append(s('text',{x:q[0],y:q[1]+3,'text-anchor':'middle',class:'pct','data-de':so.ref,'data-a':c.id,text:so.pct==null?'% ?':pc(so.pct)}))}}
  if(sinEnlazar!=null)gA.append(s('text',{x:24,y:sinEnlazar,class:'pct',id:'sinEnlazar',text:'Sin enlazar con la familia: no consta quién las tiene'}));
  for(const p of perDibujo()){gN.append(s('g',{class:'persona'+(p.familia===false?' ext':''),transform:`translate(${p.x},${p.y})`},s('title',{text:(p.completo||p.nombre)+(p.rol?' · '+p.rol:'')}),s('circle',{r:radioPer(p)}),s('text',{y:4,'text-anchor':'middle',class:'nom',style:`font-size:${letraPer(p)}px`,text:p.nombre}),p.rol?s('text',{y:radioPer(p)+13,'text-anchor':'middle',class:'rol',text:p.rol}):null))}
  for(const c of SOC){const ps=pesoSoc(c.id), col=!c.documentada?'var(--gris)':ps==null?'var(--t5)':colT(ps), n=riesgosAbiertos(c.id).length;
    const g=s('g',{class:'nodo'+(c.id===sel?' sel':''),'data-id':c.id,transform:`translate(${c.x-W/2},${c.y-H/2})`,tabindex:'0',role:'button','aria-label':c.corto,
      onclick:()=>{if(!MOV)elegir(c.id)},onkeydown:e=>{if(MOV)return moverTecla(e,c);if(e.key==='Enter'||e.key===' '){e.preventDefault();elegir(c.id)}},onpointerdown:e=>moverCaja(e,c,g)});
    g.append(s('rect',{class:'caja',width:W,height:H,rx:9,stroke:col,'stroke-dasharray':c.documentada?null:'5 4'}));
    g.append(s('rect',{x:0,y:0,width:5,height:H,rx:2,fill:col}));
    g.append((t=>s('text',{x:13,y:21,class:'t1',style:t.length>20?`font-size:${t.length>23?9.5:11}px`:null,text:t.length>27?t.slice(0,26).trim()+'…':t}))(bonito(c.corto||c.nombre)));
    g.append(s('text',{x:13,y:37,class:'t2',text:verFam?('Familia: '+pc(fam[c.id])):(c.documentada?(n?(ps?`${n} ${n===1?'riesgo':'riesgos'} · máx. ${ps} %`:`${n} a revisar`):'Sin riesgos abiertos'):'Sin escrituras')}));
    if(!verFam&&fam[c.id]>0)g.append(s('text',{x:13,y:52,class:'t2 fam',text:'Familia: '+pc(fam[c.id])}));
    if(n){g.append(s('circle',{cx:W-4,cy:4,r:10,fill:col}));g.append(s('text',{x:W-4,y:8,'text-anchor':'middle',style:'font-size:11px;font-weight:700;fill:#fff',text:String(n)}))}
    gN.append(g)}
  svg.append(gA,gN,gT);
}
function elegir(id){sel=id;pintarMapa();pintarPanel();
  // Con el mapa a todo el ancho la ficha queda debajo: se lleva a la vista
  const g=$('.mapa-grid');if(g&&getComputedStyle(g).gridTemplateColumns.split(' ').length===1){const p=$('#panel');if(p&&p.scrollIntoView)p.scrollIntoView({behavior:'smooth',block:'start'})}}
/* Mapa a todo el ancho: por defecto en los grupos que no caben con la ficha al lado; cada persona puede cambiarlo */
const PREF_ANCHO='atalaya.mapa.ancho';
function prefAncho(){try{return localStorage.getItem(PREF_ANCHO)}catch(e){return null}}
function ajustarAncho(ancho){const g=$('.mapa-grid'),b=$('#btnAncho');if(!g)return;const pr=prefAncho(),todo=pr!=null?pr==='1':ancho>1000;
  g.classList.toggle('ancho',todo);if(b)b.textContent=todo?'Ficha al lado del mapa':'Mapa a todo el ancho';
  const l=$('.lienzo'),d=$('#mapaDesliza');if(l&&d)requestAnimationFrame(()=>{d.hidden=!(l.scrollWidth>l.clientWidth+4)})}
function pintarPanel(){
  const c=socById(sel), p=$('#panel');
  if(!c){p.replaceChildren(h('div',{class:'vacio',text:'Toque o pulse una sociedad del mapa.'}));return}
  const sem=semaforo(c), fam=participacionFamilia(ST.soc)[c.id];
  const kids=[h('button',{class:'btn volver-mapa',type:'button',onclick:()=>{const l=$('.lienzo');if(l)l.scrollIntoView({behavior:'smooth',block:'start'})}},'↑ Volver al mapa'),h('div',{class:'eyebrow',text:c.documentada?'Sociedad':'Sin escrituras en la carpeta'}),h('h2',{text:c.nombre}),
    h('div',{class:'fila'},(()=>{const ps=pesoSoc(c.id);return !c.documentada?h('span',{class:'chip gris',text:'Sin papeles'}):ps==null?h('span',{class:'chip',style:'background:var(--t5);color:#fff',text:'Sin riesgos abiertos'}):h('span',{class:'chip',style:`background:${colT(ps)};color:#fff`,text:`Máx. ${ps} % · ${tramo(ps)[2]} · ${tramo(ps)[3]}`})})(),h('span',{class:'chip neutro',text:alcance(c)})),
    h('p',{class:'nota',text:c.papel||''})];
  const fi=h('dl',{class:'ficha'});const add=(k,v)=>{if(v){fi.append(h('dt',{text:k}),h('dd',{text:v}))}};
  add('CIF',c.cif);add('Capital',c.capital?eur(c.capital):'');add('Participaciones',c.participaciones?c.participaciones.toLocaleString('es-ES')+(c.nominal?` de ${c.nominal} €`:''):'');add('Administración',c.admin);if(c.admin_ev&&c.admin){fi.lastChild.append(' ',enlaceEv(c.admin_ev))}add('De la familia',pc(fam));
  kids.push(fi);
  if(c.documentada&&GRP.dom!==c.id)kids.push(h('button',{class:'btn',type:'button',style:'margin-bottom:6px',onclick:async()=>{try{await cfgGuardar({cabecera:c.id,cabecera_confirmada:true,cabecera_motivo:'elegida a mano',cabecera_ev:null,cabecera_fecha:new Date().toISOString()});await log('Cabecera del grupo: '+c.corto+' (elegida a mano)');toast('Cabecera: '+c.corto)}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Hacer cabecera del grupo'));
  kids.push(h('h3',{text:'Socios'}));
  for(const so of (c.socios||[])){kids.push(h('div',{class:'socio'},h('span',{class:'n'},so.nombre,' ',h('span',{class:'chip neutro',style:'font-size:10.5px;padding:1px 7px',text:TIPO[so.tipo]||so.tipo})),h('span',{class:'p',text:so.pct==null?'—':pc(so.pct)}),h('div',{class:'barra'},h('i',{class:'tipo-'+so.tipo,style:`width:${Math.min(100,+so.pct||0)}%`})),(so.nota||so.ev)?h('small',{},so.nota||'',' ',enlaceEv(so.ev,so.ev&&!so.ev.pagina?'Ver la escritura':'Ver en la escritura (p. '+((so.ev||{}).pagina||1)+')')):null,so.pct!=null&&!so.ev?h('small',{class:'nota',text:'Sin documento enlazado'}):null))}
  // Trazabilidad: socios y administración según cada escritura, por fecha
  const traza=[...(c.socios_hist||[]).map(e=>({f:e.fecha,t:`${e.tipo||'Escritura'} · ${e.parcial?'solo nombra a':'socios'}: ${(e.socios||[]).map(so=>so.nombre+' '+(so.pct==null?'—':pc(so.pct))).join(', ')}`,esc:e.esc})),...(c.admin_hist||[]).map(e=>({f:e.fecha,t:`${e.tipo||'Escritura'} · administración: ${e.admin}`,esc:e.esc}))].sort((a,b)=>String(a.f||'').localeCompare(String(b.f||'')));
  if(traza.length)kids.push(h('details',{class:'hist-soc',id:'histSoc'},h('summary',{text:`Socios y administración a lo largo del tiempo (${traza.length})`}),h('ul',{},traza.map(x=>h('li',{},`${fechaEs(x.f)} · ${x.t}`,x.esc&&(ST.esc||[]).some(e=>e.id===x.esc&&e.paginas)?h('button',{class:'enlace-p',type:'button',onclick:()=>verEscritura(x.esc)},'Ver la escritura'):null)))));
  if(c.valor&&c.participaciones){kids.push(h('h3',{text:'Valor orientativo de una participación'}),h('div',{class:'valor'},h('div',{},h('b',{text:(c.valor.bajo/c.participaciones).toLocaleString('es-ES',{maximumFractionDigits:2})+' €'}),h('span',{text:'Bajo · empresa '+eur(c.valor.bajo)})),h('div',{},h('b',{text:(c.valor.alto/c.participaciones).toLocaleString('es-ES',{maximumFractionDigits:2})+' €'}),h('span',{text:'Alto · empresa '+eur(c.valor.alto)}))),h('p',{class:'nota',text:c.valor.base}))}
  if(c.documentada){const u=ultima(c.id);kids.push(h('h3',{text:'Cuentas'}),u?h('p',{class:'nota',text:`Ejercicio ${u.ejercicio}: cifra ${eur(u.cifra_negocios)} · resultado ${eur(u.resultado_neto??u.resultado)} · patrimonio neto ${eur(u.patrimonio_neto)}`}):h('p',{class:'nota',text:'Sin cuentas todavía.'}),h('button',{class:'btn',onclick:()=>{ctaSoc=c.id;vista('cta');pintarCuentas()}},u?'Ver el cuadro de cuentas':'Subir sus cuentas'),' ',h('button',{class:'btn',onclick:()=>{vista('inf');pintarInformes();$('#infAlc').value=c.id}},'Informe de esta sociedad'))}
  if(c.documentada){const li=(ST.inm||[]).filter(i=>i.soc===c.id);kids.push(h('h3',{text:'Inmuebles'}),tablaInmuebles(li),h('button',{class:'btn',style:'margin-top:8px',onclick:()=>nuevoInmueble(c.id)},'Añadir un inmueble'))}
  const rs=ST.rie.filter(r=>r.soc===c.id).sort(ordenRiesgo);
  kids.push(h('h3',{text:'Riesgos para la familia'}));
  kids.push(rs.length?h('div',{class:'lista'},rs.map(tarjetaRiesgo)):h('p',{class:'nota',text:'Sin riesgos registrados.'}));
  const nts=(ST.not||[]).filter(x=>x.soc===c.id);if(nts.length)kids.push(h('h3',{text:'Notas de las escrituras'}),h('div',{class:'lista'},nts.map(tarjetaNota)));
  const fs=ST.fal.filter(f=>f.soc===c.id);
  if(fs.length){kids.push(h('h3',{text:'Documentos que faltan'}),h('div',{class:'lista'},fs.map(filaFaltante)))}
  kids.push(h('h3',{text:'Preguntar a la IA por esta sociedad'}),cajaPregunta(()=>contextoSociedad(c),PREG_SOC));
  p.replaceChildren(...kids);
}
function ordenRiesgo(a,b){return (a.estado==='resuelto')-(b.estado==='resuelto')||pesoR(b)-pesoR(a)}
function tarjetaRiesgo(r){return h('button',{class:'riesgo'+(r.estado==='resuelto'?' resuelto':'')+(r.clase?' clase-'+r.clase:''),onclick:()=>abrirRiesgo(r.id)},h('span',{class:'franja',style:'background:'+(r.clase==='revisar'?'var(--ambar)':colT(pesoR(r)))}),h('span',{},h('b',{text:r.titulo}),h('span',{text:window.A360Motor.ORIGEN[motor().origen(r)][0]+' · '+nombreSoc(r.soc)+(r.area?' · '+r.area:'')+' · '+tramo(pesoR(r))[3]+' · '+(r.alcance==='grupo'?'afecta al grupo':'fisura local')+(r.ev&&r.ev.pagina?' · p. '+r.ev.pagina+(r.ev.img&&!r.ev.esc&&!/escritura/i.test(r.ev.nombre||'')?' del documento':' de la escritura'):'')})),h('span',{class:'fila',style:'gap:6px;flex-wrap:nowrap'},r.clase?chipClase(r.clase,r.norma):null,r.clase==='revisar'?null:h('span',{class:'chip',style:`background:${colT(pesoR(r))};color:#fff`,text:pesoR(r)+' %'}),h('span',{class:'chip '+(r.estado==='resuelto'?'verde':r.estado==='en curso'?'ambar':'neutro'),text:r.estado})))}

/* ---------- riesgo en detalle ---------- */
function abrirRiesgo(id){
  const r=ST.rie.find(x=>x.id===id);if(!r)return;
  const txt=h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:nombreSoc(r.soc)}),h('h2',{style:'font-family:var(--f-display);font-size:28px;margin:4px 0',text:r.titulo}),
    h('div',{class:'fila'},r.clase?chipClase(r.clase,r.norma):null,r.clase==='revisar'?null:h('span',{class:'chip',style:`background:${colT(pesoR(r))};color:#fff`,text:`${pesoR(r)} % · ${tramo(pesoR(r))[3]}`}),h('span',{class:'chip neutro',text:r.alcance==='grupo'?'Pone en riesgo el conjunto':'Fisura local'}),r.area?h('span',{class:'chip neutro',id:'rArea',text:'Área: '+r.area}):null),r.registro_rechaza?h('p',{class:'nota',text:'El Registro Mercantil lo rechazaría (calificación negativa).'}):null,
    h('div',{class:'bloque'},h('b',{text:'Qué pasa'}),h('div',{text:r.que})),h('div',{class:'bloque'},h('b',{text:'Por qué importa'}),h('div',{text:r.porque})),
    h('div',{class:'bloque'},h('b',{text:'Acción correctora'}),h('div',{text:r.accion})),motor().notaPromotora(r)?h('div',{class:'bloque',id:'rPromotora'},h('b',{text:'Criterio de promotora'}),h('div',{text:motor().notaPromotora(r)})):null,
    h('div',{class:'bloque'},h('b',{text:'Origen'}),h('select',{id:'rOrigen','aria-label':'Origen del riesgo',onchange:async e=>{if(!db)return;try{await db.doc('riesgos/'+r.id).update({categoria:e.target.value});toast('Origen guardado')}catch(x){toast('No se ha podido guardar')}}},Object.entries(window.A360Motor.ORIGEN).map(([k,o])=>h('option',{value:k,text:o[0],selected:k===motor().origen(r)||null})))),
    r.ev?h('div',{class:'bloque'},h('b',{text:'Dónde está'}),h('div',{text:`${r.ev.nombre}${r.ev.pagina?' · página '+r.ev.pagina:(r.ev.hoja?' · '+r.ev.hoja:'')}`}),r.ev.cita?h('div',{style:'margin-top:4px'},h('mark',{class:'subraya',text:'«'+r.ev.cita+'»'})):null,fuenteDeEv(r.ev)?h('button',{class:'btn',type:'button',id:'rVerPagina',style:'margin-top:6px',onclick:()=>verEv(r.ev,true)},`Ver la página ${r.ev.pagina||1} de la escritura`):h('div',{class:'nota',text:'De este documento no hay páginas guardadas en Atalaya.'}),dondeEv(r.ev)):h('div',{class:'bloque'},h('b',{text:'Fuente'}),h('div',{text:r.fuente||'—'})),
    h('div',{class:'bloque'},h('b',{text:'Peso del riesgo y plazo'}),h('div',{class:'fila'},h('span',{class:'chip',id:'rPesoChip',style:`background:${colT(pesoR(r))};color:#fff`,text:`${pesoR(r)} % · ${tramo(pesoR(r))[2]} · ${tramo(pesoR(r))[3]}`})),h('input',{type:'range',id:'rPeso',min:0,max:100,step:1,value:pesoR(r),style:'width:100%;accent-color:var(--gold)',oninput:e=>{const v=+e.target.value,t=tramo(v),c=$('#rPesoChip');c.textContent=`${v} % · ${t[2]} · ${t[3]}`;c.style.background=colT(v)}}),h('p',{class:'nota',text:r.peso_motivo||'Ajuste el peso si cambia la situación; el plazo se recalcula solo.'})),
    h('div',{class:'bloque'},h('b',{text:'Estado'}),h('select',{id:'rEstado'},['abierto','en curso','resuelto'].map(o=>h('option',{value:o,selected:r.estado===o,text:o})))),
    h('div',{class:'bloque'},h('b',{text:'Notas'}),h('textarea',{id:'rNota',placeholder:'Qué se ha hecho, quién lo lleva…'},r.nota||'')),
    h('div',{class:'fila',style:'margin-top:10px'},h('button',{class:'btn oro',onclick:async()=>{await guardarRiesgo(r,$('#rEstado').value,$('#rNota').value,+$('#rPeso').value)}},'Guardar')),
    h('h3',{text:'Preguntar a la IA por este riesgo'}),cajaPregunta(()=>JSON.stringify({riesgo:r,sociedad:socById(r.soc),marco_legal:(ST.nor||[]).map(n=>n.norma)}),PREG_RIE));
  const fu=r.ev&&fuenteDeEv(r.ev);
  const img=h('div',{class:'modal-img'},fu?visor(fu,+r.ev.pagina||1,{pagina:+r.ev.pagina||1,cita:r.ev.cita,caja:r.ev.caja,problema:true}):h('div',{class:'vacio',text:r.ev?'De este documento no hay páginas guardadas en Atalaya.':'Este riesgo sale de la reunión o del análisis, no de una página concreta.'}));
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-in'},txt,img));
  $('#dlg').showModal();
}
async function guardarRiesgo(r,estado,nota,peso){
  if(!db){toast('No se puede guardar: la base de datos no está disponible.');return}
  try{await db.doc('riesgos/'+r.id).update({estado,nota,...(peso!=null&&peso!==pesoR(r)?{peso}:{})});await log(`Riesgo «${r.titulo}»: ${estado}`);toast('Guardado');$('#dlg').close()}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}
}

/* ---------- Claude ---------- */
function contextoSociedad(c){return JSON.stringify({marco_legal:(ST.nor||[]).map(n=>({norma:n.norma,articulos:n.articulos.map(a=>a.art+': '+a.que)})),estrategias:(ST.est||[]).map(e=>e.titulo+': '+e.que),participacion_cabecera:participacionDe(ST.soc,[GRP.dom])[c.id],cuentas:cuentasDe(c.id),inmuebles:(ST.inm||[]).filter(i=>i.soc===c.id),sociedad:c,riesgos:ST.rie.filter(r=>r.soc===c.id),faltan:ST.fal.filter(f=>f.soc===c.id&&f.estado!=='recibido'),participacion_familia:participacionFamilia(ST.soc)[c.id],escrituras:ST.esc.filter(e=>e.soc===c.id).map(e=>e.nombre)})}
const PREG_SOC=[
 ['Mejoras a nivel estatutario','Revisa los estatutos y los socios de esta sociedad y propón las mejoras estatutarias concretas: transmisión y valoración de participaciones, arrastre y acompañamiento, separación y exclusión, mayorías, retribución del administrador, desempates y arbitraje. Para cada una: qué artículo cambiar, por qué y qué mayoría hace falta (Ley de Sociedades de Capital y Reglamento del Registro Mercantil).'],
 ['Mejoras tributarias','Propón mejoras tributarias para esta sociedad dentro de la ley: exención de dividendos y plusvalías (art. 21 LIS), grupo fiscal o de IVA, operaciones vinculadas a valor de mercado, reserva de capitalización, compensación de bases negativas, tipo aplicable y riesgo de sociedad patrimonial. Di qué requisito se cumple hoy y qué faltaría.'],
 ['Protección del patrimonio familiar','¿Qué riesgos tiene esta sociedad para el patrimonio de la familia y qué movimientos lo protegerían (poderes, avales, separación de activos, pactos, seguros)? Ordénalos por urgencia.'],
 ['Errores en las escrituras','Con lo que consta en las escrituras de esta sociedad, enumera los errores o incoherencias en los movimientos (titularidad, numeración, pagos, ratificaciones, actas de titular real) y cómo se subsana cada uno.'],
 ['Encaje en la estructura del grupo','¿Qué papel tiene esta sociedad en la estructura del grupo y cómo encajaría mejor (quién debería tenerla, con qué porcentaje y para qué), pensando en control, fiscalidad y relevo?'],
 ['Salida de socios','Si hay socios que tienen que salir de esta sociedad, ¿qué vía es mejor (compra por un socio, por la sociedad, por otra del grupo), cómo se fija el precio según los estatutos y la ley y qué riesgos hay?'],
 ['Qué pedir y a quién','¿Qué documentos faltan de esta sociedad, por qué importan y quién debería conseguirlos (notaría, Registro, asesoría, la propia empresa)?'],
 ['Preguntas para la asesoría','Prepara cinco preguntas cortas para hacerle a la asesoría sobre esta sociedad en la próxima sesión, ordenadas de más a menos importante.'],
 ['Plan a 90 días','Propón un plan de acción a 90 días para esta sociedad: qué se hace, quién lo hace y en qué orden.']];
const PREG_RIE=[
 ['Cómo se corrige','Explica paso a paso cómo se corrige este riesgo: documento, notaría o Registro, y quién interviene.'],
 ['Qué pasa si no se hace nada','¿Qué puede pasar si no se corrige este riesgo? Escenarios realistas y probabilidad.'],
 ['Coste y plazo','¿Qué coste y plazo aproximados tiene corregirlo (notaría, Registro, abogado, impuestos)? Di que son estimaciones.'],
 ['Norma aplicable','¿Qué artículos de la Ley de Sociedades de Capital, del Reglamento del Registro Mercantil, del Código de Comercio o de las leyes tributarias afectan a este riesgo?']];
function cajaPregunta(ctx,presets){
  const ta=h('textarea',{placeholder:'Por ejemplo: ¿qué pregunto a la asesoría sobre esto?','aria-label':'Pregunta'}), out=h('div',{class:'respuesta',hidden:true});
  const b=h('button',{class:'btn pri',onclick:async()=>{
    if(!sample){toast(SIN_IA);return}
    const q=ta.value.trim();if(!q)return;b.disabled=true;out.hidden=false;out.textContent='Pensando…';
    try{await sample(`Eres el asistente del Mapa societario de Atalaya 360° para ${GRP.nombre}, ${GRP.contexto}. Responde en castellano, claro y breve, sin jerga. Lo legal y fiscal, siempre «a validar con abogado o asesoría». No inventes datos: si no están en el contexto, dilo.\n\nCONTEXTO (datos del mapa societario, JSON):\n${ctx()}\n\nPREGUNTA:\n${q}`,{onText:({text})=>{out.textContent=text},cache:false})}
    catch(e){out.textContent='No se ha podido preguntar: '+(e.message||e.code)}
    b.disabled=false}},'Preguntar');
  const chips=h('div',{class:'chips-preg'},(presets||[]).map(([lab,q])=>h('button',{class:'chip neutro',style:'border:1px solid var(--line);cursor:pointer;font-weight:500',type:'button',onclick:()=>{ta.value=q;b.click()}},lab)));
  return h('div',{},presets?chips:null,ta,h('div',{class:'fila',style:'margin-top:6px'},b),out);
}

/* ---------- riesgos ---------- */
function pintarRiesgos(){
  const n=$('#fNivel').value,e=$('#fEstado').value,so=$('#fSoc').value;
  const rs=ST.rie.filter(r=>(!n||r.nivel===n)&&(!e||r.estado===e)&&(!so||r.soc===so)&&(!rieCat||motor().origen(r)===rieCat)).sort(ordenRiesgo);
  pintarHallazgos();pintarMatriz();pintarArrastre();
  $('#listaRiesgos').replaceChildren(...(rs.length?rs.map(tarjetaRiesgo):[h('div',{class:'vacio',text:'No hay riesgos con esos filtros.'})]));
  const ns=(ST.not||[]).filter(x=>!so||x.soc===so);$('#notasRiesgos').hidden=!ns.length;$('#listaNotas').replaceChildren(...ns.map(tarjetaNota));
}

/* ---------- todos los hallazgos del grupo (js/mapa/hallazgos.js) ---------- */
let halDe='',halTodos=false,HAL=null;
function hallazgos(){const k=[ST.soc,ST.cue,ST.rie,ST.trib,ST.act,ST.ofi];if(!HAL||k.some((x,i)=>x!==HAL.k[i])){const o=ST.ofi||{},pro=Object.keys(o).filter(x=>x.startsWith('proyectos.')).map(x=>({id:x.slice(10),...o[x]}));
  HAL={k,L:window.A360Hallazgos({soc:ST.soc||[],cue:ST.cue||[],rie:ST.rie||[],trib:ST.trib||[],act:ST.act||[],pro,ofi:o,motor:motor()})}}return HAL.L}
function resumenHallazgos(){const n={};hallazgos().forEach(x=>{n[x.de]=(n[x.de]||0)+1});return n}
function pintarMasHallazgos(){const z=$('#masHallazgos');if(!z)return;const n=resumenHallazgos(),D=window.A360Hallazgos.DE,otros=Object.keys(D).filter(k=>k!=='riesgos'&&n[k]),t=otros.reduce((a,k)=>a+n[k],0),su=window.A360Hallazgos.sueltos(ST.rie,ST.soc);z.hidden=!t&&!su.length;if(z.hidden)return;
  hijos(z,t?h('span',{text:`Las cajas cuentan los riesgos de escrituras y cuentas. Hay ${t} hallazgos más: ${otros.map(k=>D[k][0].toLowerCase()+' '+n[k]).join(', ')}. `}):null,su.length?h('b',{text:`${su.length} ${su.length===1?'riesgo es de una sociedad que no está':'riesgos son de sociedades que no están'} en el mapa. `}):null,h('button',{class:'btn',type:'button',id:'verHallazgos',style:'margin-top:6px',onclick:()=>{vista('riesgos');scrollTo({top:0})},text:'Ver todos los hallazgos'}))}
function pintarHallazgos(){
  const z=$('#hallazgos');if(!z)return;const so=$('#fSoc').value,D=window.A360Hallazgos.DE,todo=hallazgos().filter(x=>!so||x.socs.includes(so)),su=window.A360Hallazgos.sueltos(ST.rie,ST.soc);z.hidden=!todo.length&&!su.length;if(z.hidden)return;
  const n={};todo.forEach(x=>{n[x.de]=(n[x.de]||0)+1});if(halDe&&!n[halDe])halDe='';const L=todo.filter(x=>!halDe||x.de===halDe),ver=halTodos?L:L.slice(0,10);
  const abrir=x=>x.rie&&x.de!=='hacienda'?abrirRiesgo(x.rie):x.trib?vista('trib'):fichaHallazgo(x);
  hijos(z,h('h3',{style:'margin:0',text:`Todos los hallazgos · ${todo.length}`}),h('p',{class:'nota',text:'Lo que sale de las escrituras, las cuentas, los proyectos, el equipo y el plan, junto y por orden de peso. El color es el del plazo.'}),
    h('div',{class:'fila',id:'halChips'},h('button',{class:'chip neutro',type:'button','aria-pressed':String(!halDe),onclick:()=>{halDe='';pintarHallazgos()}},`Todos · ${todo.length}`),Object.keys(D).filter(k=>n[k]).map(k=>h('button',{class:'chip neutro',type:'button','data-de':k,title:D[k][1],'aria-pressed':String(halDe===k),onclick:()=>{halDe=halDe===k?'':k;halTodos=false;pintarHallazgos()}},`${D[k][0]} · ${n[k]}`))),
    su.length?h('p',{class:'aviso-modo',id:'rieSueltos',text:`${su.length} ${su.length===1?'riesgo es de una sociedad que no está':'riesgos son de sociedades que no están'} en el mapa y no se ${su.length===1?'ve':'ven'} en ninguna caja: ${su.slice(0,4).map(r=>r.titulo).join(' · ')}${su.length>4?'…':''}`}):null,
    h('div',{class:'lista',id:'listaHallazgos',style:'margin-top:8px'},ver.map(x=>h('button',{class:'riesgo',type:'button','data-hal':x.id,onclick:()=>abrir(x)},h('span',{class:'franja',style:'background:'+colT(x.g)}),h('span',{},h('b',{text:x.titulo}),h('span',{text:[D[x.de][0],x.socs.map(nombreSoc).join(', '),tramo(x.g)[3]].filter(Boolean).join(' · ')})),h('span',{class:'chip',style:`background:${colT(x.g)};color:${x.g>=70?'#fff':'#14160c'}`,text:x.g+' %'})))),
    L.length>10?h('button',{class:'btn',type:'button',id:'halMas',style:'margin-top:8px',onclick:()=>{halTodos=!halTodos;pintarHallazgos()}},halTodos?'Ver solo los 10 primeros':`Ver los ${L.length}`):null)}
function fichaHallazgo(x){const D=window.A360Hallazgos.DE,b=(t,v)=>v?h('div',{class:'bloque'},h('b',{text:t}),h('div',{text:v})):null;
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',id:'fichaHallazgo'},h('div',{class:'eyebrow',text:D[x.de][0]+(x.socs.length?' · '+x.socs.map(nombreSoc).join(', '):'')}),h('h2',{style:'font-family:var(--f-display);font-size:28px;margin:4px 0',text:x.titulo}),h('span',{class:'chip',style:`background:${colT(x.g)};color:${x.g>=70?'#fff':'#14160c'}`,text:`${x.g} % · ${tramo(x.g)[2]} · ${tramo(x.g)[3]}`}),...[b('Qué pasa',x.detalle),b('Qué hacer',x.accion),b('De dónde sale',x.fuente)].filter(Boolean)));$('#dlg').showModal()}

/* ---------- riesgos por origen y qué arrastra a qué (js/mapa/motor-riesgos.js) ---------- */
let rieCat='';const ESC_REC={ventas:15,activos:10,foco:''};
function pintarMatriz(){
  const z=$('#rieMapa');if(!z)return;const M=motor().matriz(),O=window.A360Motor.ORIGEN;z.hidden=!M.n;if(!M.n){rieCat='';return}
  const ap=((ST.apar||{}).rie||[]).length,elige=(k,soc)=>{rieCat=rieCat===k&&soc==null?'':k;if(soc!=null)$('#fSoc').value=soc;pintarRiesgos();if(soc!=null)$('#listaRiesgos').scrollIntoView({behavior:'smooth'})};
  hijos(z,h('h3',{style:'margin:0',text:'Riesgos por origen'}),h('p',{class:'nota',text:'Cuántos riesgos abiertos tiene cada sociedad y de dónde vienen; el color es el del más grave. Incluye los puntos de la inspección tributaria. Toque una casilla para ver la lista.'}),
    h('div',{class:'tabla-wrap'},h('table',{class:'heat',id:'rieTabla'},h('thead',{},h('tr',{},h('th',{text:'Sociedad'}),M.origenes.map(k=>h('th',{title:O[k][1]},h('span',{class:'cat-dot',style:'background:'+O[k][2]}),O[k][0])),h('th',{class:'num',text:'Total'}))),
      h('tbody',{},M.filas.map(f=>h('tr',{'data-soc':f.soc},h('td',{},h('b',{text:nombreSoc(f.soc)})),f.celdas.map((c,i)=>h('td',{class:'hm'},c?h('button',{class:'hm-b',type:'button',style:`background:${colT(c.max)};color:${c.max>=70?'#fff':'#14160c'}`,'aria-label':`${nombreSoc(f.soc)}, ${O[M.origenes[i]][0]}: ${c.n}, máximo ${c.max} %`,title:`${c.n} · máximo ${c.max} %`,onclick:()=>elige(M.origenes[i],f.soc)},String(c.n)):null)),h('td',{class:'num',text:String(f.total)}))),
        h('tr',{class:'tot'},h('td',{text:'Grupo'}),M.total.map(n=>h('td',{class:'num',text:String(n)})),h('td',{class:'num',text:String(M.n)}))))),
    h('div',{class:'fila'},rieCat?h('button',{class:'btn',type:'button',id:'rieQuitar',onclick:()=>{rieCat='';pintarRiesgos()}},`Solo ${O[rieCat][0].toLowerCase()} · quitar el filtro`):M.origenes.map((k,i)=>M.total[i]?h('button',{class:'chip neutro',type:'button','data-origen':k,onclick:()=>elige(k)},`${O[k][0]} · ${M.total[i]}`):null)),
    ap?h('div',{class:'fila'},h('span',{class:'nota',id:'rieApartados',text:`${ap} ${ap===1?'riesgo de una lectura anterior está apartado':'riesgos de lecturas anteriores están apartados'} al traer el mapa de la oficina.`}),h('button',{class:'btn',type:'button',onclick:async()=>{for(const r of (ST.apar.rie||[]).slice())await db.doc('riesgos/'+r.id).update({apartado:false})}},'Recuperarlos')):null)}
function pintarArrastre(){
  const z=$('#rieContagio');if(!z)return;const D=ST.soc.filter(c=>c.documentada&&!c.fuera_grupo),con=D.filter(c=>(ST.cue||[]).some(x=>x.soc===c.id));z.hidden=!con.length;if(!con.length)return;
  if(!D.some(c=>c.id===ESC_REC.foco)){const p=con.map(c=>[c,pesoSoc(c.id)||0]).sort((a,b)=>b[1]-a[1])[0];ESC_REC.foco=p?p[0].id:''}
  const M=motor(),dK=n=>n==null?'—':Math.abs(n)>=1e6?(n/1e6).toLocaleString('es-ES',{maximumFractionDigits:2})+' M€':eur(n),tabla=h('tbody',{id:'arrTabla'}),vias=h('div',{class:'lista',id:'arrVias',style:'margin-top:10px'}),G={3:['Arrastre fuerte','rojo'],2:['Arrastre medio','ambar'],1:['Leve','verde']};
  const pinta=()=>{const R=Object.values(M.estres(ESC_REC)),L=R.filter(x=>!x.sinDatos).sort((a,b)=>a.pnS-b.pnS);tabla.replaceChildren(...L.map(x=>{const [t,c]=M.situacion(x);return h('tr',{'data-soc':x.c.id},h('td',{},h('b',{text:x.c.corto}),x.vias.length?h('div',{class:'nota',text:'La arrastra: '+[...new Set(x.vias)].join(', ')}):null),h('td',{class:'num',text:dK(x.pn)}),h('td',{class:'num',text:dK(x.pnS)}),h('td',{},h('span',{class:'chip '+c,text:t})))}))};
  const pv=()=>vias.replaceChildren(...M.vias(ESC_REC.foco).map(v=>h('div',{class:'riesgo',style:'cursor:default'},h('span',{class:'franja',style:`background:var(--${G[v.g][1]})`}),h('span',{},h('b',{text:`${v.via} · ${v.a==='grupo'?'sociedades del grupo':v.a==='admin'?'quien administra':v.a==='familia'?'familia y avalistas':nombreSoc(v.a)}`}),h('span',{text:v.txt}),v.esc?h('span',{},' ',h('button',{class:'enlace-p',type:'button',onclick:()=>verEscritura(v.esc)},'Ver la escritura')):null),h('span',{class:'chip neutro',text:G[v.g][0]}))));
  const rng=(k,t,max)=>{const s1=h('span',{text:`${t}: ${ESC_REC[k]} %`});return h('label',{class:'rng'},s1,h('input',{type:'range',min:0,max,step:5,value:ESC_REC[k],'data-esc':k,oninput:e=>{ESC_REC[k]=+e.target.value;s1.textContent=`${t}: ${ESC_REC[k]} %`;pinta()}}))};
  hijos(z,h('h3',{style:'margin:0 0 4px',text:'Si una sociedad cae, a cuál arrastra'}),h('p',{class:'nota',text:'Estimación con las cuentas cargadas. No incluye avales ni deudas personales. A validar con la asesoría y el abogado.'}),
    h('div',{class:'dos'},h('div',{class:'caja'},h('h3',{style:'margin-top:0',text:'Si vienen mal dadas'}),rng('ventas','Caída de ventas',60),rng('activos','Caída del valor de inmuebles y existencias',50),h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},h('th',{text:'Sociedad'}),h('th',{class:'num',text:'Patrimonio hoy'}),h('th',{class:'num',text:'Con esa caída'}),h('th',{text:'Situación'}))),tabla)),
        h('p',{class:'nota',text:'Cada sociedad pierde el 30 % de las ventas que dejan de entrar y la caída de valor de sus inmuebles y existencias. Si una cae, sus socias del grupo pierden su parte y sus acreedoras del grupo, la mitad de lo que les debe. Una promotora con patrimonio negativo no se da por caída si sus existencias, a precio de venta, cubren la deuda.'})),
      h('div',{class:'caja'},h('h3',{style:'margin-top:0',text:'Por dónde se contagia'}),h('label',{},'Sociedad ',h('select',{id:'arrFoco',onchange:e=>{ESC_REC.foco=e.target.value;pv()}},D.map(c=>h('option',{value:c.id,text:c.corto,selected:c.id===ESC_REC.foco||null})))),vias)));pinta();pv()}

/* ---------- supuestos ---------- */
const COMPRADORES=GRP.compradores;
function camposSupuesto(){
  const c=socById($('#sSoc').value), t=$('#sTipo').value, box=$('#sCampos');if(!c){box.replaceChildren();return}
  if(t==='compra'){
    const lv=(c.socios||[]).filter(x=>x.pct);const iSale=Math.max(0,lv.findIndex(x=>x.tipo==='sale'||x.tipo==='sin_papel'));const vend=h('select',{id:'sVend'},lv.map((x,i)=>h('option',{value:i,selected:i===iSale,text:`${x.nombre} (${pc(x.pct)})`})));
    const comp=h('select',{id:'sComp'},COMPRADORES.filter(([id])=>id!==c.id).map(([id,n])=>h('option',{value:id,text:n})));
    const v=c.valor||{};const val=h('select',{id:'sVal'},h('option',{value:'bajo',text:'Valor bajo '+(v.bajo?eur(v.bajo):'(sin dato)')}),h('option',{value:'alto',text:'Valor alto '+(v.alto?eur(v.alto):'(sin dato)')}),h('option',{value:'propio',text:'Precio que fije usted'}));
    box.replaceChildren(h('label',{},'Quién vende',vend),h('label',{},'Quién compra',comp),h('label',{},'% que compra (vacío = todo)',h('input',{type:'number',id:'sPct',min:0,step:'0.01'})),h('label',{},'Precio',val),h('label',{},'Precio total en € (si lo fija usted)',h('input',{type:'number',id:'sPrecio',min:0,step:'100'})));
  }else{
    const sus=h('select',{id:'sSus'},GRP.compradores.filter(([id])=>id!==c.id).map(([id,n])=>h('option',{value:id,text:n})));
    box.replaceChildren(h('label',{},'Importe de la ampliación (€)',h('input',{type:'number',id:'sImp',min:0,step:'1000',value:'300000'})),h('label',{},'Precio por participación (€) · el nominal es '+(c.nominal||1),h('input',{type:'number',id:'sPpp',min:0,step:'0.01',value:String(c.nominal||1)})),h('label',{},'Quién suscribe',sus));
  }
}
function anadirAccion(){
  const c=socById($('#sSoc').value),t=$('#sTipo').value;if(!c)return;
  if(t==='compra'){const so=(c.socios||[]).filter(x=>x.pct)[+$('#sVend').value];if(!so)return;const pct=+$('#sPct').value||so.pct;
    let precio=null;const mv=$('#sVal').value;if(mv==='propio')precio=+$('#sPrecio').value||0;else if(c.valor&&c.valor[mv])precio=c.valor[mv]*pct/100;
    supuesto.push({tipo:'compra',soc:c.id,vendedor:so.nombre,comprador:$('#sComp').value,pct:Math.min(pct,so.pct),precio});
  }else{supuesto.push({tipo:'ampliacion',soc:c.id,importe:+$('#sImp').value||0,ppp:+$('#sPpp').value||c.nominal||1,suscriptor:$('#sSus').value})}
  pintarSupuesto();
}
function aplicarSupuesto(socs,acc){
  const S=JSON.parse(JSON.stringify(socs)), notas=[];let coste=0;
  for(const a of acc){const c=S.find(x=>x.id===a.soc);if(!c)continue;
    if(a.tipo==='compra'){const so=c.socios.find(x=>x.nombre===a.vendedor);if(!so)continue;const p=Math.min(a.pct,+so.pct||0);so.pct=(+so.pct||0)-p;
      if(a.comprador==='amortiza'){const resto=100-p;c.socios.forEach(x=>{if(x.pct)x.pct=x.pct*100/resto});notas.push(`${nombreSoc(a.soc)}: se amortiza el ${pc(p)} de ${a.vendedor}; el resto de socios sube en proporción.`)}
      else{let d=c.socios.find(x=>x.ref===a.comprador);if(!d){const n=COMPRADORES.find(([id])=>id===a.comprador)?.[1]||a.comprador;d={nombre:n,pct:0,ref:a.comprador,tipo:FAMILIA.includes(a.comprador)?'familia':'grupo'};c.socios.push(d)}d.pct=(+d.pct||0)+p}
      c.socios=c.socios.filter(x=>x.pct==null||x.pct>0.0001||x.tipo==='sale');
      if(a.precio!=null)coste+=a.precio;else notas.push(`${nombreSoc(a.soc)}: sin valor de referencia para poner precio a la compra a ${a.vendedor}.`);
    }else{const P=c.participaciones||c.capital||0;if(!P){notas.push(`${nombreSoc(a.soc)}: falta el número de participaciones.`);continue}
      const nuevas=a.importe/(a.ppp||1), f=P/(P+nuevas);c.socios.forEach(x=>{if(x.pct)x.pct=x.pct*f});
      let d=c.socios.find(x=>x.ref===a.suscriptor);if(!d){d={nombre:a.suscriptor==='inversor'?'Inversor externo':(COMPRADORES.find(([id])=>id===a.suscriptor)?.[1]||a.suscriptor),pct:0,ref:a.suscriptor==='inversor'?null:a.suscriptor,tipo:a.suscriptor==='inversor'?'tercero':(FAMILIA.includes(a.suscriptor)?'familia':'grupo')};c.socios.push(d)}
      d.pct+=(1-f)*100;c.participaciones=Math.round(P+nuevas);
      if(a.suscriptor!=='inversor')coste+=a.importe;
      notas.push(`${nombreSoc(a.soc)}: los socios que no acudan pasan a tener el ${Math.round(f*1000)/10} % de lo que tenían. Ojo: derecho de preferencia y riesgo de impugnación si se hace para diluir.`)}}
  return {S,coste,notas};
}
function pintarSupuesto(){
  const lista=$('#sAcciones');
  lista.replaceChildren(...(supuesto.length?supuesto.map((a,i)=>h('div',{class:'accion'},h('span',{text:a.tipo==='compra'?`${nombreSoc(a.soc)} · ${COMPRADORES.find(([id])=>id===a.comprador)?.[1]||a.comprador} compra a ${a.vendedor} el ${pc(a.pct)}${a.precio!=null?' por '+eur(a.precio):''}`:`${nombreSoc(a.soc)} · ampliación de ${eur(a.importe)} a ${a.ppp} €/part. que suscribe ${a.suscriptor}`}),h('button',{class:'btn',onclick:()=>{supuesto.splice(i,1);pintarSupuesto()},'aria-label':'Quitar'},'Quitar'))):[h('div',{class:'vacio',text:'Todavía no hay movimientos. Pruebe con la salida de un socio en una de las sociedades.'})]));
  const hoy=participacionFamilia(ST.soc), {S,coste,notas}=aplicarSupuesto(ST.soc,supuesto), des=participacionFamilia(S);
  $('#sCoste').textContent='Coste para la familia y el grupo: '+eur(coste);
  $('#sTabla').replaceChildren(...ST.soc.filter(c=>c.documentada).map(c=>{const d=des[c.id]-hoy[c.id];return h('tr',{},h('td',{text:c.corto}),h('td',{class:'num',text:pc(hoy[c.id])}),h('td',{class:'num',text:pc(des[c.id])}),h('td',{class:'num '+(d>0.005?'sube':d<-0.005?'baja':''),text:Math.abs(d)<0.005?'—':(d>0?'+':'')+pc(d)}))}));
  $('#sNotas').replaceChildren(...notas.map(n=>h('div',{text:'· '+n})));
  if(ST.est)pintarLegal();
}
async function guardarSupuesto(){
  if(!supuesto.length){toast('Añada al menos un movimiento.');return}if(!db){toast('La base de datos no está disponible.');return}
  const nombre=$('#sNombre').value.trim()||'Supuesto sin nombre';
  try{await db.collection('supuestos').add({nombre,acciones:supuesto,creado:new Date().toISOString()});toast('Supuesto guardado');$('#sNombre').value=''}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}
}
function pintarGuardados(){$('#sGuardados').replaceChildren(...(ST.sup.length?ST.sup.map(x=>h('div',{class:'accion'},h('span',{text:`${x.nombre} · ${(x.acciones||[]).length} movimientos`}),h('button',{class:'btn',onclick:()=>{supuesto=JSON.parse(JSON.stringify(x.acciones||[]));pintarSupuesto()}},'Cargar'))):[h('p',{class:'nota',text:'Aún no hay supuestos guardados.'})]))}

/* ---------- documentación ---------- */
function filaFaltante(f){
  const ok=f.estado==='recibido';
  return h('div',{class:'accion'},h('span',{},h('b',{text:f.documento}),h('br'),h('span',{class:'nota',text:`${nombreSoc(f.soc)} · ${f.para}${ok&&f.archivo?' · recibido: '+f.archivo:''}${f.origen==='automático'?' · añadido por el actualizador':''}`}),ok&&f.esc?h('span',{},' ',h('button',{class:'enlace-p',type:'button',onclick:()=>verEscritura(f.esc)},'Ver la escritura')):null,ok?dondeEsta(f):null),
    ok?h('span',{class:'chip verde',text:'Recibido'}):h('button',{class:'btn oro',onclick:()=>elegirFichero({faltante:f,soc:f.soc})},'Subir'));
}
function pintarDocs(){
  const tot=ST.fal.length, rec=ST.fal.filter(f=>f.estado==='recibido').length;
  $('#progFalt').style.width=(tot?rec/tot*100:0)+'%';
  const ord={alta:0,media:1,baja:2};
  $('#listaFalt').replaceChildren(...[...ST.fal].sort((a,b)=>(a.estado==='recibido')-(b.estado==='recibido')||ord[a.prioridad]-ord[b.prioridad]).map(filaFaltante));
  const porSoc={};for(const e of ST.esc){(porSoc[e.soc]=porSoc[e.soc]||[]).push(e)}
  $('#listaEsc').replaceChildren(...Object.entries(porSoc).map(([sid,es])=>h('details',{},h('summary',{text:`${nombreSoc(sid)} · ${es.length}`}),h('ul',{},es.slice().sort((a,b)=>(a.fecha||'9999').localeCompare(b.fecha||'9999')).map(e=>h('li',{},e.fecha||e.acto?h('span',{class:'nota',text:`${fechaEs(e.fecha)} · prot. ${e.protocolo||'—'} · ${e.acto||''} — `}):null,h('span',{text:e.nombre}),e.nueva?h('span',{class:'chip ambar',style:'margin-left:6px',text:'nueva'}):null,' ',e.paginas?h('button',{class:'enlace-p',type:'button','data-esc':e.id,onclick:()=>verEscritura(e.id)},'Ver · '+textoPaginas(e.paginas)):h('span',{class:'nota',text:'· sin páginas guardadas'}),dondeEsta(e)))))));
  $('#historial').replaceChildren(...(ST.his.length?[...ST.his].sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')).slice(0,30).map(x=>h('div',{text:`${(x.fecha||'').slice(0,16).replace('T',' ')} · ${x.texto}`})):[h('span',{text:'Sin cambios todavía.'})]));
}
async function log(texto){try{if(db)await db.collection('historial').add({texto,fecha:new Date().toISOString()})}catch(e){}}

function b64(buf){let s='';const b=new Uint8Array(buf);for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));return btoa(s)}
// Un documento como imágenes, por partes de LECT_PAGINAS páginas: {total, parte(desde, hasta) → imágenes de esas páginas}
async function documentoComoImagenes(file){
  if(file.type.startsWith('image/'))return {total:1,async parte(){return [file]},cerrar(){}};
  const L=await pdfjs();
  const pdf=await L.getDocument({data:await file.arrayBuffer()}).promise;
  return {total:pdf.numPages,cerrar:()=>pdf.destroy(),async parte(desde,hasta){const out=[];
    for(let i=desde;i<=Math.min(pdf.numPages,hasta);i++){const pg=await pdf.getPage(i);const vp=pg.getViewport({scale:1.4});const cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;
      await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;out.push(await new Promise(r=>cv.toBlob(r,'image/jpeg',0.7)))}
    return out}};
}
// Cuentas leídas por partes: cada ejercicio se completa con lo que traiga la parte siguiente (sin borrar lo ya leído)
function fusionarCuentas(a,b){if(!a)return b;if(!b||typeof b!=='object')return a;const out={sociedad:vacioL(b.sociedad)?a.sociedad:b.sociedad,ejercicios:(a.ejercicios||[]).map(x=>Object.assign({},x))};
  for(const e of (b.ejercicios||[])){if(!e||!e.ejercicio)continue;const p=out.ejercicios.find(x=>+x.ejercicio===+e.ejercicio);if(!p){out.ejercicios.push(e);continue}for(const [k,v] of Object.entries(e))if(!vacioL(v))p[k]=v}
  return out}
/* ---------- inmuebles ---------- */
const meur=n=>n==null||isNaN(n)?'—':(Math.abs(n)>=1e6?(n/1e6).toLocaleString('es-ES',{maximumFractionDigits:2})+' M€':Math.round(n/1000).toLocaleString('es-ES')+' k€');
function compraTxt(i){if(i.valor_compra!=null)return eur(i.valor_compra);if(i.indicio_compra)return '≈ '+eur(i.indicio_compra.importe)+' (indicio)';return 'No consta'}
function mercadoMedio(i){const m=i.mercado||{};return m.medio??(m.bajo!=null&&m.alto!=null?(m.bajo+m.alto)/2:null)}
function tablaInmuebles(lista,compacta){
  if(!lista.length)return h('p',{class:'nota',text:'No constan inmuebles en las escrituras aportadas de esta sociedad.'});
  return h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},h('th',{text:'Inmueble'}),h('th',{class:'num',text:'Compra'}),h('th',{class:'num',text:'En libros'}),h('th',{class:'num',text:'Mercado'}))),
    h('tbody',{},lista.map(i=>h('tr',{style:'cursor:pointer',onclick:()=>abrirInmueble(i.id)},h('td',{},h('b',{text:i.nombre}),h('br'),h('span',{class:'nota',text:(i.superficie?i.superficie.toLocaleString('es-ES')+' m² · ':'')+(i.direccion||'')})),h('td',{class:'num',text:compraTxt(i)}),h('td',{class:'num',text:meur(i.valor_libros)}),h('td',{class:'num',text:i.mercado?meur(i.mercado.bajo)+' – '+meur(i.mercado.alto):'—'}))))));
}
function grafInmuebles(lista){
  const W=900,fila=74,H=lista.length*fila+40,max=Math.max(1,...lista.flatMap(i=>[i.valor_libros||0,i.valor_catastral||0,i.mercado?.alto||0,i.valor_compra||i.indicio_compra?.importe||0]));
  const x=v=>170+(W-200)*v/max, svg=s('svg',{viewBox:`0 0 ${W} ${H}`,width:'100%',style:'max-width:820px;display:block',role:'img','aria-label':'Comparación de valores por inmueble'});
  for(let k=0;k<=4;k++){const v=max*k/4;svg.append(s('line',{x1:x(v),x2:x(v),y1:10,y2:H-24,stroke:'var(--line)'}),s('text',{x:x(v),y:H-8,'text-anchor':'middle',style:'font-size:11px;fill:var(--muted)',text:meur(v)}))}
  const series=[['Compra','compra','var(--gris)'],['En libros','libros','var(--gold)'],['Catastral','cat','#6E7FA8'],['Mercado (rango)','mer','var(--verde)']];
  lista.forEach((i,n)=>{const y0=14+n*fila;svg.append(s('text',{x:0,y:y0+30,style:'font-size:12.5px;font-weight:600;fill:var(--ink)',text:i.nombre.length>24?i.nombre.slice(0,23)+'…':i.nombre}));
    const vals={compra:i.valor_compra??i.indicio_compra?.importe,libros:i.valor_libros,cat:i.valor_catastral};
    series.forEach(([lab,k,col],j)=>{const y=y0+j*14;if(k==='mer'){if(i.mercado){svg.append(s('rect',{x:x(i.mercado.bajo),y,width:Math.max(2,x(i.mercado.alto)-x(i.mercado.bajo)),height:10,rx:3,fill:col,opacity:.85}))}}
      else if(vals[k]!=null){svg.append(s('rect',{x:170,y,width:Math.max(2,x(vals[k])-170),height:10,rx:3,fill:col,opacity:k==='compra'&&i.valor_compra==null?.45:.9}))}});});
  const ley=h('div',{class:'leyenda',style:'margin-top:6px'},series.map(([l,,c])=>h('span',{},h('i',{style:`background:${c}`}),l)),h('span',{text:'· Compra en gris claro = indicio por el impuesto pagado'}));
  return h('div',{style:'overflow-x:auto'},svg,ley);
}
function pintarInmuebles(){
  const L=ST.inm||[], suma=f=>L.reduce((a,i)=>a+(f(i)||0),0);
  const libros=suma(i=>i.valor_libros), cat=suma(i=>i.valor_catastral), mb=suma(i=>i.mercado?.bajo), ma=suma(i=>i.mercado?.alto), comp=suma(i=>i.valor_compra??i.indicio_compra?.importe);
  $('#inmKpis').replaceChildren(...[['',String(L.length),'inmuebles en escrituras'],['',meur(comp),'compra (documentada o indicio)'],['g',meur(libros),'valor en libros'],['',meur(cat),'valor catastral'],['',meur(mb)+' – '+meur(ma),'mercado estimado'],['r',meur(libros-(mb+ma)/2),'libros por encima del mercado']].map(([cl,v,t])=>h('div',{class:'kpi claro '+cl},h('b',{text:v,style:'color:var(--ink)'}),h('span',{text:t}))));
  $('#inmGraf').replaceChildren(L.length?grafInmuebles(L):h('div',{class:'vacio',text:'Aún no hay inmuebles.'}));
  $('#inmTabla').replaceChildren(...L.map(i=>{const d=i.valor_libros!=null&&i.mercado?i.valor_libros-mercadoMedio(i):null;return h('tr',{style:'cursor:pointer',onclick:()=>abrirInmueble(i.id)},h('td',{},h('b',{text:i.nombre}),h('br'),h('span',{class:'nota',text:i.direccion||''})),h('td',{text:nombreSoc(i.soc)}),h('td',{class:'num',text:i.superficie?i.superficie.toLocaleString('es-ES'):'—'}),h('td',{class:'num',text:compraTxt(i)}),h('td',{class:'num',text:eur(i.valor_libros)}),h('td',{class:'num',text:eur(i.valor_catastral)}),h('td',{class:'num',text:i.mercado?eur(i.mercado.bajo)+' – '+eur(i.mercado.alto):'—'}),h('td',{class:'num '+(d>0?'baja':d<0?'sube':''),text:d==null?'—':(d>0?'+':'')+eur(d)}))}));
  const con=new Set(L.map(i=>i.soc));$('#inmSin').textContent=ST.soc.filter(c=>c.documentada&&!con.has(c.id)).map(c=>c.corto).join(' · ')+'. Para verlos hacen falta sus escrituras de compra.';
}
function abrirInmueble(id){
  const i=(ST.inm||[]).find(x=>x.id===id);if(!i)return;const m=i.mercado||{};
  const fb=h('input',{type:'number',id:'mBajo',value:m.bajo??''}),fa=h('input',{type:'number',id:'mAlto',value:m.alto??''}),ff=h('input',{type:'text',id:'mFuente',value:m.fuente||''});
  const fila=(k,v)=>v?h('div',{class:'bloque'},h('b',{text:k}),h('div',{text:v})):null;
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:nombreSoc(i.soc)}),h('h2',{style:'font-family:var(--f-display);font-size:28px;margin:4px 0',text:i.nombre}),
    fila('Descripción',i.descripcion),fila('Dirección',i.direccion),fila('Superficie',i.superficie?i.superficie.toLocaleString('es-ES')+' m² construidos':''),fila('Registro',i.finca),fila('Referencia catastral',i.rc),
    fila('Cómo se adquirió',i.adquisicion),fila('Precio de compra',i.valor_compra!=null?eur(i.valor_compra):(i.indicio_compra?`No consta (escritura de compra no aportada). Indicio: ${i.indicio_compra.base}`:'No consta')),
    fila('Valor en libros',i.valor_libros!=null?eur(i.valor_libros)+(i.libros_origen?' · '+i.libros_origen:''):''),fila('Valor catastral',i.valor_catastral!=null?eur(i.valor_catastral)+' (2026)':''),fila('Cargas',i.cargas),
    
    h('h3',{text:'Valor de mercado estimado'}),h('p',{class:'nota',text:(m.metodo||'')+(m.fecha?' · '+m.fecha:'')}),h('div',{class:'form-g'},h('label',{},'Bajo (€)',fb),h('label',{},'Alto (€)',fa),h('label',{},'Fuente o tasación',ff)),
    h('div',{class:'fila',style:'margin-top:10px'},h('button',{class:'btn oro',onclick:async()=>{if(!db)return;try{await db.doc('inmuebles/'+i.id).update({mercado:{...m,bajo:+fb.value||null,alto:+fa.value||null,fuente:ff.value,fecha:new Date().toISOString().slice(0,10)}});await log(`Valor de mercado de «${i.nombre}» actualizado`);toast('Guardado');$('#dlg').close()}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Guardar valor'))));
  $('#dlg').showModal();
}
function nuevoInmueble(socId){
  const sel=h('select',{id:'iSoc'},ST.soc.filter(c=>c.documentada).map(c=>h('option',{value:c.id,selected:c.id===socId,text:c.corto})));
  const campos=[['iNombre','Nombre','text'],['iDir','Dirección','text'],['iSup','Superficie (m²)','number'],['iCompra','Precio de compra (€)','number'],['iLibros','Valor en libros (€)','number'],['iCat','Valor catastral (€)','number'],['iMb','Mercado bajo (€)','number'],['iMa','Mercado alto (€)','number'],['iEsc','Escritura de compra (n.º y fecha)','text']];
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Añadir un inmueble'}),h('div',{class:'form-g'},h('label',{},'Sociedad',sel),campos.map(([id,l,t])=>h('label',{},l,h('input',{type:t,id})))),
    h('div',{class:'fila',style:'margin-top:10px'},h('button',{class:'btn oro',onclick:async()=>{if(!db)return;const v=id=>$('#'+id).value.trim(),n=id=>v(id)?+v(id):null;if(!v('iNombre')){toast('Escriba un nombre.');return}
      const id='i'+Date.now().toString(36);try{await db.doc('inmuebles/'+id).set({id,soc:sel.value,nombre:v('iNombre'),direccion:v('iDir'),superficie:n('iSup'),valor_compra:n('iCompra'),valor_libros:n('iLibros'),valor_catastral:n('iCat'),adquisicion:v('iEsc'),mercado:(n('iMb')||n('iMa'))?{bajo:n('iMb'),alto:n('iMa'),fuente:'Añadido a mano',fecha:new Date().toISOString().slice(0,10)}:null});await log(`Inmueble añadido: ${v('iNombre')}`);toast('Inmueble añadido');$('#dlg').close()}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Añadir'))));
  $('#dlg').showModal();
}

/* ---------- cuentas, controles legales, impuestos y escenarios ---------- */
const CAMPOS_BAL=[['activo_no_corriente','Activo no corriente'],['inversiones_inmobiliarias','  de ello, inversiones inmobiliarias'],['existencias','Existencias'],['deudores','Deudores comerciales'],['creditos_grupo','Créditos a sociedades del grupo'],['tesoreria','Tesorería'],['activo_total','Activo total'],
  ['capital','Capital'],['reserva_legal','Reserva legal'],['otras_reservas','Otras reservas'],['resultados_anteriores','Resultados de ejercicios anteriores'],['resultado','Resultado del ejercicio'],['patrimonio_neto','Patrimonio neto'],
  ['deudas_lp','Deudas a largo plazo'],['deudas_cp','Deudas a corto plazo'],['deudas_grupo','Deudas con sociedades del grupo'],['acreedores','Acreedores comerciales']];
const CAMPOS_PYG=[['cifra_negocios','Cifra de negocios'],['aprovisionamientos','Aprovisionamientos'],['gastos_personal','Gastos de personal'],['otros_gastos','Otros gastos de explotación'],['amortizacion','Amortización'],['resultado_explotacion','Resultado de explotación'],
  ['ingresos_financieros','Ingresos financieros'],['gastos_financieros','Gastos financieros'],['resultado_antes_impuestos','Resultado antes de impuestos'],['impuesto','Impuesto sobre sociedades'],['resultado_neto','Resultado del ejercicio']];
const CAMPOS_OTROS=[['empleados','Plantilla media'],['bins','Bases negativas pendientes de compensar'],['iva_a_devolver','IVA pendiente de devolver'],['iva_a_ingresar_anual','IVA a ingresar en el año']];
let ctaSoc='__todas', ctaEsc={anos:4,crec:5,margen:null,reparto:30,estructura:'actual'};
const cuentasDe=id=>(ST.cue||[]).filter(x=>x.soc===id).sort((a,b)=>a.ejercicio-b.ejercicio);
const ultima=id=>{const l=cuentasDe(id);return l[l.length-1]};
function fisc(ano){const L=(ST.fis||[]).sort((a,b)=>a.ano-b.ano);return L.find(x=>x.ano===ano)||L.filter(x=>x.ano<=ano).pop()||L[0]||{general:25,reducida:25,micro1:25,micro2:25,micro_tramo:50000,umbral_micro:1e6,umbral_reducida:1e7,bins_pct:70,bins_min:1e6,gf_pct:30,gf_min:1e6,div_exencion:95}}
function ebitda(c){return c.resultado_explotacion!=null?(c.resultado_explotacion+(Math.abs(c.amortizacion||0))):null}
function cuotaIS(base,cifra,patrimonial,ano,bins){
  const f=fisc(ano);let b=Math.max(0,base||0), comp=0;
  if(b>0&&bins>0){const lim=Math.max(f.bins_min,b*f.bins_pct/100);comp=Math.min(bins,lim,b);b-=comp}
  let cuota;
  if(patrimonial||cifra==null||cifra>=f.umbral_reducida)cuota=b*f.general/100;
  else if(cifra<f.umbral_micro)cuota=Math.min(b,f.micro_tramo)*f.micro1/100+Math.max(0,b-f.micro_tramo)*f.micro2/100;
  else cuota=b*f.reducida/100;
  return {cuota,compensado:comp,base_liquidable:b};
}
function controles(soc,c,prev){
  const out=[],cap=c.capital??soc.capital,pn=c.patrimonio_neto,f=fisc(c.ejercicio);
  const add=(nivel,titulo,norma,detalle)=>out.push({nivel,titulo,norma,detalle});
  if(pn!=null&&pn<0)add('rojo','Patrimonio neto negativo','Arts. 363 y 365 LSC','Los fondos propios son negativos: hay que actuar en dos meses (convocar junta) o los administradores responden de las deudas posteriores.');
  if(pn!=null&&cap&&pn<cap/2&&pn>=0)add('rojo','Causa de disolución por pérdidas','Art. 363.1.e LSC',`Patrimonio neto (${eur(pn)}) por debajo de la mitad del capital (${eur(cap)}). Hay que aumentar o reducir capital, o disolver.`);
  else if(pn!=null&&pn>=0&&cap&&pn<cap*2/3){const p2=prev&&prev.patrimonio_neto!=null&&prev.patrimonio_neto<cap*2/3;add(p2?'rojo':'ambar','Reducción de capital obligatoria','Art. 327 LSC',p2?'El patrimonio neto lleva más de un ejercicio por debajo de 2/3 del capital: la reducción es obligatoria.':'Patrimonio neto por debajo de 2/3 del capital: si sigue así un ejercicio, la reducción será obligatoria.')}
  if(cap&&c.resultado>0&&(c.reserva_legal??0)<cap*0.2)add('ambar','Dotar la reserva legal','Art. 274 LSC',`Destinar al menos el 10 % del beneficio (${eur(c.resultado*0.1)}) hasta que la reserva legal llegue al 20 % del capital (${eur(cap*0.2)}).`);
  const sup=x=>[x.activo_total>2850000,x.cifra_negocios>5700000,x.empleados>50].filter(Boolean).length;
  if(sup(c)>=2&&prev&&sup(prev)>=2)add('ambar','Auditoría de cuentas obligatoria','Art. 263 LSC','Supera dos de los tres límites (activo 2,85 M€, cifra 5,7 M€, 50 empleados) dos ejercicios seguidos.');
  else if(sup(c)>=2)add('verde','Vigilar la auditoría obligatoria','Art. 263 LSC','Supera dos límites este ejercicio; si se repite el próximo, la auditoría será obligatoria.');
  const ab=x=>[x.activo_total>4000000,x.cifra_negocios>8000000,x.empleados>50].filter(Boolean).length;
  if(ab(c)>=2)add('verde','Balance normal, no abreviado','Arts. 257–258 LSC','Supera dos límites del balance abreviado.');
  const gfn=(c.gastos_financieros||0)-(c.ingresos_financieros||0), eb=ebitda(c);
  if(gfn>0&&eb!=null&&gfn>Math.max(f.gf_min,eb*f.gf_pct/100))add('ambar','Gastos financieros no deducibles','Art. 16 LIS',`Los gastos financieros netos (${eur(gfn)}) superan el límite de 1 M€ o el 30 % del beneficio operativo; el exceso no se deduce este año.`);
  if(soc.patrimonial)add('ambar','Entidad patrimonial','Arts. 5.2 y 29 LIS','Más de la mitad del activo no está afecto a una actividad: tributa al tipo general y pierde ventajas (tipos reducidos, compensación de bases en ciertos casos).');
  if((c.deudas_grupo||0)>0||(c.creditos_grupo||0)>0)add('ambar','Operaciones con sociedades del grupo','Art. 18 LIS · art. 190 LSC',`Saldos con el grupo (${eur((c.deudas_grupo||0)+(c.creditos_grupo||0))}): contrato, interés de mercado y documentación de operaciones vinculadas.`);
  if(c.estado!=='cerrado')add('verde','Cuentas provisionales','Arts. 253, 272 y 279 LSC','Formular en 3 meses desde el cierre, aprobar en 6 y depositar en el Registro en el mes siguiente a la aprobación.');
  if(c.iva_a_devolver>0)add('ambar','IVA pendiente de devolver','Ley 37/1992, arts. 115 y 163 quinquies',`${eur(c.iva_a_devolver)} pendientes. Valorar el grupo de IVA para compensarlo con el IVA a ingresar de otras sociedades.`);
  return out;
}
function filaTabla(campos,lista){return campos.map(([k,l])=>h('tr',{},h('td',{text:l,style:l.startsWith('  ')?'padding-left:24px;color:var(--muted)':''}),lista.map(c=>h('td',{class:'num',text:c[k]==null?'—':eur(c[k])}))))}
function vistaSociedad(soc){
  const L=cuentasDe(soc.id);
  if(!L.length)return h('div',{class:'vacio'},h('p',{text:`No hay cuentas de ${soc.corto} todavía.`}),h('p',{class:'nota',text:'Suba el balance y la cuenta de resultados (PDF o Excel): la IA los lee y se guardan por ejercicio cuando usted lo confirme. También puede introducirlos a mano.'}),h('div',{class:'fila',style:'justify-content:center'},h('button',{class:'btn oro',onclick:()=>subirCuentas(soc.id)},'Subir balance y PyG'),h('button',{class:'btn',onclick:()=>editarCuentas(soc.id)},'Introducir a mano')));
  const c=L[L.length-1],prev=L[L.length-2], eb=ebitda(c), is=cuotaIS(c.resultado_antes_impuestos,c.cifra_negocios,soc.patrimonial,c.ejercicio,c.bins||0);
  const deudaNeta=(c.deudas_lp||0)+(c.deudas_cp||0)-(c.tesoreria||0);
  const k=[[eur(c.cifra_negocios),'cifra de negocios'],[eur(eb),'EBITDA'],[eur(c.resultado_neto??c.resultado),'resultado'],[eur(c.patrimonio_neto),'patrimonio neto'],[eur(deudaNeta),'deuda neta'],[eur(is.cuota),'impuesto estimado '+c.ejercicio]];
  const ratios=[['Margen de explotación',c.cifra_negocios?pc(c.resultado_explotacion/c.cifra_negocios*100):'—'],['Margen neto',c.cifra_negocios?pc((c.resultado_neto??c.resultado)/c.cifra_negocios*100):'—'],['Rentabilidad del patrimonio (ROE)',c.patrimonio_neto>0?pc((c.resultado_neto??c.resultado)/c.patrimonio_neto*100):'—'],['Endeudamiento (deuda / patrimonio)',c.patrimonio_neto>0?((c.deudas_lp||0)+(c.deudas_cp||0))/c.patrimonio_neto:null],['Liquidez inmediata (tesorería / deuda a corto)',c.deudas_cp?(c.tesoreria||0)/c.deudas_cp:null],['Deuda neta / EBITDA',eb>0?deudaNeta/eb:null]].map(([a,b])=>[a,typeof b==='number'?b.toLocaleString('es-ES',{maximumFractionDigits:2}):b]);
  const ctr=controles(soc,c,prev);
  return h('div',{},
    h('div',{class:'fila',style:'justify-content:space-between'},h('span',{class:'chip '+(c.estado==='cerrado'?'verde':'ambar'),text:`Ejercicio ${c.ejercicio} · ${c.estado==='cerrado'?'cerrado':'provisional'}`}),h('div',{class:'fila'},h('button',{class:'btn',onclick:()=>editarCuentas(soc.id,c)},'Corregir datos'),h('button',{class:'btn oro',onclick:()=>subirCuentas(soc.id)},'Subir otro ejercicio'))),
    h('div',{class:'kpis',style:'margin:12px 0'},k.map(([v,t])=>h('div',{class:'kpi claro'},h('b',{text:v,style:'color:var(--ink);font-size:24px'}),h('span',{text:t})))),
    h('div',{class:'dos'},
      h('div',{class:'caja'},h('h3',{style:'margin-top:0',text:'Controles legales y fiscales'}),ctr.length?h('div',{class:'lista'},ctr.map(x=>h('div',{class:'riesgo',style:'cursor:default'},h('span',{class:'franja '+x.nivel}),h('span',{},h('b',{text:x.titulo}),h('span',{text:x.detalle})),h('span',{class:'chip neutro',text:x.norma})))):h('p',{class:'nota',text:'Sin alertas con los datos de este ejercicio.'}),
        h('h3',{text:'Ratios'}),h('div',{class:'tabla-wrap'},h('table',{},h('tbody',{},ratios.map(([a,b])=>h('tr',{},h('td',{text:a}),h('td',{class:'num',text:b??'—'})))))),
        h('h3',{text:'Impuesto sobre sociedades estimado'}),h('p',{class:'nota',text:`Base: resultado antes de impuestos ${eur(c.resultado_antes_impuestos)}; bases negativas compensadas ${eur(is.compensado)}; base liquidable ${eur(is.base_liquidable)}; cuota ${eur(is.cuota)}. Sin ajustes extracontables: a validar con la asesoría.`})),
      h('div',{class:'caja'},h('h3',{style:'margin-top:0',text:'Balance'}),h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},h('th',{text:''}),L.map(x=>h('th',{class:'num',text:String(x.ejercicio)})))),h('tbody',{},filaTabla(CAMPOS_BAL,L)))),
        h('h3',{text:'Cuenta de pérdidas y ganancias'}),h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},h('th',{text:''}),L.map(x=>h('th',{class:'num',text:String(x.ejercicio)})))),h('tbody',{},filaTabla(CAMPOS_PYG,L)))))));
}
function proyectar(S2){
  const socs=S2.filter(c=>c.documentada&&ultima(c.id)), anos=ctaEsc.anos, out=[];
  const gIS=grupoFiscal(S2,GRP.dom,75).dentro; gIS.add(GRP.dom);
  const usaGrupo=ctaEsc.estructura==='grupo';
  for(let t=1;t<=anos;t++){
    const base0=Math.max(...socs.map(c=>ultima(c.id).ejercicio)), ano=base0+t;
    let indiv=0,grupoBase=0,grupoCifra=0,fuera=0,div=0;
    const filas=socs.map(c=>{const u=ultima(c.id),ventas=(u.cifra_negocios||0)*Math.pow(1+ctaEsc.crec/100,t+(base0-u.ejercicio));
      const m=ctaEsc.margen!=null?ctaEsc.margen/100:(u.cifra_negocios?(u.resultado_antes_impuestos||0)/u.cifra_negocios:0);
      const bai=u.cifra_negocios?ventas*m:(u.resultado_antes_impuestos||0);const is=cuotaIS(bai,ventas,c.patrimonial,ano,0).cuota;
      indiv+=is; if(gIS.has(c.id)){grupoBase+=bai;grupoCifra+=ventas}else fuera+=is;
      const neto=bai-is, d=Math.max(0,neto*ctaEsc.reparto/100), pR=(c.socios||[]).filter(s=>s.ref===GRP.dom).reduce((a,s)=>a+(+s.pct||0),0)/100; div+=d*pR;
      return {soc:c.corto,ventas,bai,is}});
    const cuotaGrupo=cuotaIS(grupoBase,grupoCifra,false,ano,0).cuota+fuera;
    const f=fisc(ano), taxDiv=div*(1-f.div_exencion/100)*f.general/100;
    out.push({ano,filas,indiv,grupo:cuotaGrupo,ahorro:indiv-cuotaGrupo,usaGrupo,div,taxDiv,miembros:[...gIS]});
  }
  return out;
}
function vistaConjunto(){
  const socs=ST.soc.filter(c=>c.documentada), con=socs.filter(c=>ultima(c.id)), fam=participacionFamilia(ST.soc);
  const fiscBox=h('div',{class:'caja'},h('h3',{style:'margin-top:0',text:'Política fiscal por año'}),h('p',{class:'nota',text:'Parámetros que usa el cálculo. Cámbielos cuando la asesoría confirme los de cada año.'}),
    h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},['Año','General','Reducida (< 10 M€)','Micro tramo 1','Micro resto','Bases negativas','Exención dividendos'].map(t=>h('th',{class:t==='Año'?'':'num',text:t})))),
      h('tbody',{},(ST.fis||[]).sort((a,b)=>a.ano-b.ano).map(f=>h('tr',{},h('td',{text:String(f.ano)}),['general','reducida','micro1','micro2'].map(k=>h('td',{class:'num'},h('input',{type:'number',step:'0.5',value:f[k],style:'width:70px;text-align:right',onchange:async e=>{if(db)await db.doc('fiscal/'+f.id).update({[k]:+e.target.value})}}),' %')),h('td',{class:'num',text:`${f.bins_pct} % (mín. ${meur(f.bins_min)})`}),h('td',{class:'num',text:f.div_exencion+' %'})))))),
    h('p',{class:'nota',text:(ST.fis||[])[0]?.fuente||''}));
  if(!con.length)return h('div',{},h('div',{class:'vacio',style:'margin-bottom:14px'},h('p',{text:'Todavía no hay cuentas de ninguna sociedad.'}),h('p',{class:'nota',text:'En cuanto suba los balances y las cuentas de resultados, aquí verá el conjunto del grupo, los controles de cada sociedad, el impuesto individual frente al de un grupo fiscal y los escenarios a varios años.'}),h('button',{class:'btn oro',onclick:()=>subirCuentas('')},'Subir balance y PyG')),fiscBox);
  const tot=f=>con.reduce((a,c)=>a+(f(ultima(c.id))||0),0), atrib=f=>con.reduce((a,c)=>a+(f(ultima(c.id))||0)*(fam[c.id]||0)/100,0);
  const tabla=h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},['Sociedad','Ejercicio','Cifra de negocios','EBITDA','Resultado','Patrimonio neto','Deuda neta','Familia','Alertas'].map((t,i)=>h('th',{class:i>1&&i<8?'num':'',text:t})))),
    h('tbody',{},socs.map(c=>{const u=ultima(c.id);if(!u)return h('tr',{},h('td',{text:c.corto}),h('td',{colspan:8,class:'nota',text:'Sin cuentas'}));const al=controles(c,u,cuentasDe(c.id).slice(-2,-1)[0]);const r=al.filter(x=>x.nivel==='rojo').length,a=al.filter(x=>x.nivel==='ambar').length;
      return h('tr',{style:'cursor:pointer',onclick:()=>{ctaSoc=c.id;pintarCuentas()}},h('td',{},h('b',{text:c.corto})),h('td',{text:u.ejercicio+(u.estado==='cerrado'?'':' (prov.)')}),h('td',{class:'num',text:eur(u.cifra_negocios)}),h('td',{class:'num',text:eur(ebitda(u))}),h('td',{class:'num',text:eur(u.resultado_neto??u.resultado)}),h('td',{class:'num',text:eur(u.patrimonio_neto)}),h('td',{class:'num',text:eur((u.deudas_lp||0)+(u.deudas_cp||0)-(u.tesoreria||0))}),h('td',{class:'num',text:pc(fam[c.id])}),h('td',{},r?h('span',{class:'chip rojo',text:r+' rojas'}):null,' ',a?h('span',{class:'chip ambar',text:a+' ámbar'}):null))})),
    h('tfoot',{},h('tr',{},h('td',{},h('b',{text:'Agregado'})),h('td',{text:''}),h('td',{class:'num',text:eur(tot(u=>u.cifra_negocios))}),h('td',{class:'num',text:eur(tot(ebitda))}),h('td',{class:'num',text:eur(tot(u=>u.resultado_neto??u.resultado))}),h('td',{class:'num',text:eur(tot(u=>u.patrimonio_neto))}),h('td',{class:'num',text:''}),h('td',{class:'num',text:''}),h('td',{})),
      h('tr',{},h('td',{},h('b',{text:'Atribuible a la familia'+(con.some(c=>fam[c.id]==null)?' (sin las sociedades con porcentajes por confirmar)':'')})),h('td',{}),h('td',{class:'num',text:eur(atrib(u=>u.cifra_negocios))}),h('td',{class:'num',text:eur(atrib(ebitda))}),h('td',{class:'num',text:eur(atrib(u=>u.resultado_neto??u.resultado))}),h('td',{class:'num',text:eur(atrib(u=>u.patrimonio_neto))}),h('td',{colspan:3})))));
  const S2=aplicarSupuesto(ST.soc,supuesto).S, P=proyectar(S2);
  const ctrl=(id,lab,val,min,max,step)=>h('label',{},lab,h('input',{type:'number',id,value:val??'',min,max,step,onchange:e=>{const k=id.slice(1);ctaEsc[k]=e.target.value===''?null:+e.target.value;pintarCuentas()}}));
  const esc=h('div',{class:'caja'},h('h3',{style:'margin-top:0',text:'Escenarios a varios años'}),
    h('p',{class:'nota',text:'Parte de las últimas cuentas de cada sociedad. Usa la estructura del supuesto activo en «Supuestos» (por ejemplo, una entrada o salida de socios).'}),
    h('div',{class:'form-g',style:'grid-template-columns:repeat(auto-fit,minmax(150px,1fr))'},ctrl('xanos','Años',ctaEsc.anos,1,10,1),ctrl('xcrec','Crecimiento de ventas (%)',ctaEsc.crec,-50,100,1),ctrl('xmargen','Margen antes de impuestos (%) · vacío = el de cada sociedad',ctaEsc.margen,-50,100,0.5),ctrl('xreparto','Dividendos repartidos (% del beneficio)',ctaEsc.reparto,0,100,5)),
    h('div',{class:'tabla-wrap',style:'margin-top:10px'},h('table',{},h('thead',{},h('tr',{},['Año','IS de cada sociedad por separado','IS con grupo fiscal','Ahorro','Dividendos que llegan a la cabecera','Impuesto de la cabecera sobre ellos'].map((t,i)=>h('th',{class:i?'num':'',text:t})))),
      h('tbody',{},P.map(p=>h('tr',{},h('td',{text:String(p.ano)}),h('td',{class:'num',text:eur(p.indiv)}),h('td',{class:'num',text:eur(p.grupo)}),h('td',{class:'num '+(p.ahorro>0?'sube':''),text:eur(p.ahorro)}),h('td',{class:'num',text:eur(p.div)}),h('td',{class:'num',text:eur(p.taxDiv)})))))),
    h('p',{class:'nota',text:`Grupo fiscal con la estructura del supuesto: ${(P[0]?.miembros||[]).map(nombreSoc).join(', ')||'—'}. Sin ajustes extracontables ni eliminaciones de operaciones entre sociedades. Cifras orientativas, a validar con la asesoría.`}));
  return h('div',{},h('div',{class:'kpis',style:'margin:0 0 14px'},[[eur(tot(u=>u.cifra_negocios)),'cifra de negocios agregada'],[eur(tot(ebitda)),'EBITDA agregado'],[eur(tot(u=>u.resultado_neto??u.resultado)),'resultado agregado'],[eur(atrib(u=>u.resultado_neto??u.resultado)),'resultado atribuible a la familia'],[eur(tot(u=>u.iva_a_devolver)),'IVA pendiente de devolver']].map(([v,t])=>h('div',{class:'kpi claro'},h('b',{text:v,style:'color:var(--ink);font-size:24px'}),h('span',{text:t})))),
    h('h3',{text:'Todas las sociedades'}),tabla,h('div',{class:'dos',style:'margin-top:14px'},esc,fiscBox));
}
function pintarCuentas(){
  const sel=$('#ctaSoc');if(!sel)return;
  sel.replaceChildren(h('option',{value:'__todas',text:'Todas las sociedades'}),...ST.soc.filter(c=>c.documentada).map(c=>h('option',{value:c.id,text:c.corto+(ultima(c.id)?'':' · sin cuentas')})));sel.value=ctaSoc;
  const soc=socById(ctaSoc);$('#ctaCuerpo').replaceChildren(soc?vistaSociedad(soc):vistaConjunto());
}
function editarCuentas(socId,c){
  c=c||{ejercicio:new Date().getFullYear()-1,estado:'provisional'};
  const selS=h('select',{},ST.soc.filter(x=>x.documentada).map(x=>h('option',{value:x.id,selected:x.id===socId,text:x.corto})));
  const inp={};const grupo=(t,campos)=>h('div',{},h('h3',{text:t}),h('div',{class:'form-g',style:'grid-template-columns:repeat(auto-fit,minmax(200px,1fr))'},campos.map(([k,l])=>h('label',{},l.trim(),inp[k]=h('input',{type:'number',step:'0.01',value:c[k]??''})))));
  const ej=h('input',{type:'number',value:c.ejercicio}),es=h('select',{},['provisional','cerrado'].map(o=>h('option',{value:o,selected:c.estado===o,text:o})));
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Cuentas de una sociedad'}),h('div',{class:'form-g',style:'grid-template-columns:repeat(auto-fit,minmax(180px,1fr))'},h('label',{},'Sociedad',selS),h('label',{},'Ejercicio',ej),h('label',{},'Estado',es)),c.fuente?h('p',{class:'nota',text:'Fuente: '+c.fuente}):null,dondeEsta(c)||'',
    grupo('Balance',CAMPOS_BAL),grupo('Pérdidas y ganancias',CAMPOS_PYG),grupo('Otros datos',CAMPOS_OTROS),
    h('div',{class:'fila',style:'margin-top:12px'},h('button',{class:'btn oro',onclick:async()=>{if(!db)return;const d={soc:selS.value,ejercicio:+ej.value,estado:es.value,fuente:c.fuente||'Introducido a mano'};if(c.drive){d.drive=c.drive;d.drive_carpeta=c.drive_carpeta||null}for(const[k,el]of Object.entries(inp))d[k]=el.value===''?null:+el.value;
      try{await db.doc(`cuentas/${d.soc}_${d.ejercicio}`).set(d);await log(`Cuentas ${d.ejercicio} de ${nombreSoc(d.soc)} guardadas`);toast('Guardado');$('#dlg').close();ctaSoc=d.soc}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Guardar'))));
  $('#dlg').showModal();
}
let ctaCtx=null;
function subirCuentas(socId){ctaCtx=socId;const i=$('#ficheroCuentas');i.value='';i.click()}
async function textoDeFichero(f){
  if(/\.(xlsx|xls|csv)$/i.test(f.name)){await window.A360.lib('xlsx');const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});return wb.SheetNames.map(n=>'### Hoja '+n+'\n'+XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n\n').slice(0,180000)}
  return null;
}
// Cuentas de un documento. Primero sin IA (modelo 200 y cuentas depositadas en el Registro: js/cuentas-oficiales.js, por el
// número de cada casilla); si no es uno de esos impresos, con IA (con su texto si lo trae; si es un escaneo, sus páginas)
async function textosPdf(f){const L=await pdfjs(),pdf=await L.getDocument({data:await f.arrayBuffer()}).promise,P=[];
  try{for(let i=1;i<=Math.min(pdf.numPages,80);i++){const t=await(await pdf.getPage(i)).getTextContent();P.push(t.items.map(x=>({s:x.str,x:x.transform[4],y:x.transform[5],w:x.width})))}}finally{pdf.destroy()}return P}
async function cuentasSinIA(f){if(!/\.pdf$/i.test(f.name)||!window.Atalaya||!window.Atalaya.cuentasOficiales)return null;
  try{return window.Atalaya.cuentasOficiales.leer(await textosPdf(f))}catch(e){console.warn(e);return null}}
async function cuentasConIA(f,avisar){
  const campos=[...CAMPOS_BAL,...CAMPOS_PYG,...CAMPOS_OTROS].map(([k,l])=>`${k}: ${l.trim()}`).join('\n');
  const prompt=`Eres analista financiero. Extrae del documento las cuentas anuales de una sociedad española (balance y pérdidas y ganancias, modelo PGC). Devuelve SOLO JSON: {"sociedad":"","nif":"","ejercicios":[{"ejercicio":2025,"estado":"cerrado|provisional","desde":"AAAA-MM-DD","hasta":"AAAA-MM-DD", ...campos}]}. Un objeto por cada año que aparezca (actual y anterior si los hay). «hasta» es la fecha a la que están hechas las cuentas; si no es el cierre del ejercicio (por ejemplo, un balance a 30 de septiembre), estado «provisional». Importes en euros como números (gastos en negativo como en el PGC; el resultado con su signo). Si un campo no aparece, null. Campos:\n${campos}`;
  let txt=await textoDeFichero(f);
  if(!txt&&/\.pdf$/i.test(f.name)){try{const P=await textosPdf(f),t=P.map((p,i)=>`--- Página ${i+1} ---\n`+p.map(x=>x.s).join(' ').replace(/\s+/g,' ')).join('\n');if(t.length>P.length*350)txt=t.slice(0,95000)}catch(e){console.warn(e)}}
  if(txt){avisar('La IA está leyendo el documento…');return await sample.json(prompt+'\n\nDOCUMENTO:\n'+txt,{modelTier:'complex'})}
  let r;const lim=await sample.limits(),porParte=Math.max(1,Math.min(lim.images?.maxCount||LECT_PAGINAS,LECT_PAGINAS)),D=await documentoComoImagenes(f),T=Math.ceil(D.total/porParte);
  // Todas las páginas, por partes: cada parte recibe lo leído en las anteriores
  try{for(let k=0;k<T;k++){const d=k*porParte+1,hh=Math.min(D.total,d+porParte-1),imgs=await D.parte(d,hh);
    avisar(T>1?`La IA está leyendo las páginas ${d}–${hh} de ${D.total}…`:`La IA está leyendo ${imgs.length===1?'la página':'las '+imgs.length+' páginas'}…`);
    const extra=T>1?`\n\nLECTURA POR PARTES: el documento tiene ${D.total} páginas y se lee entero en ${T} partes. Parte ${k+1} de ${T}: páginas ${d} a ${hh}.${r?` Lo leído en las páginas anteriores es este JSON: complétalo con estas páginas y devuelve el JSON COMPLETO (sin quitar ejercicios ni datos ya leídos): ${JSON.stringify(r)}`:''}`:'';
    const x=await sample.json(prompt+extra,{images:imgs,modelTier:'complex'});r=fusionarCuentas(r,x)}}
  finally{D.cerrar()}
  return r}
async function leerCuentas(f,alGuardar){
  const est=h('div',{class:'respuesta',text:'Preparando el documento…'}), zona=h('div');
  const selS=h('select',{},ST.soc.filter(x=>x.documentada).map(x=>h('option',{value:x.id,selected:x.id===ctaCtx,text:x.corto})));
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Cuentas'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:f.name}),h('label',{class:'form-g'},'Sociedad',selS),est,zona));
  $('#dlg').showModal();
  try{let r=await cuentasSinIA(f);const libre=!!r;
    if(!r){if(!sample){est.textContent='La lectura con IA no está disponible. Use «Introducir a mano».';return}r=await cuentasConIA(f,t=>{est.textContent=t})}
    if(!ctaCtx){const id=socDeCuentas(r,'');if(id)selS.value=id}
    const ejs=(r&&r.ejercicios||[]).filter(x=>x&&x.ejercicio);
    est.textContent=ejs.length?`Leído${libre?' sin IA, por sus casillas':''}: ${r.sociedad||'sociedad sin nombre'} · ejercicios ${ejs.map(x=>x.ejercicio).join(', ')}. Revise y guarde.`:r&&r.inactiva?`${r.sociedad||'La sociedad'} declara no tener actividad en ${r.anio}: no hay cuentas que guardar.`:'No se han encontrado cuentas en el documento.';
    const tabla=h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},h('th',{text:''}),ejs.map(x=>h('th',{class:'num',text:String(x.ejercicio)})))),h('tbody',{},filaTabla([...CAMPOS_BAL,...CAMPOS_PYG],ejs))));
    if(ejs.length)zona.replaceChildren(tabla,h('p',{class:'nota',text:libre?'Cifras tomadas de las casillas del impreso oficial. Después puede corregir cada dato.':'La IA puede leer mal un escaneo: compare con el documento antes de guardar. Después puede corregir cada dato.'}),h('div',{class:'fila'},h('button',{class:'btn oro',onclick:async()=>{if(!db)return;try{for(const x of ejs){const d={...x,soc:selS.value,fuente:f.name};await db.doc(`cuentas/${d.soc}_${d.ejercicio}`).set(d)}await log(`Cuentas leídas de «${f.name}» para ${nombreSoc(selS.value)}`);toast('Cuentas guardadas');ctaSoc=selS.value;$('#dlg').close();if(alGuardar)await alGuardar(selS.value)}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Guardar en el cuadro')));
  }catch(e){est.textContent='No se ha podido leer: '+(e.message||e.code)}
}
/* ---------- Cuentas de la carpeta, todas a la vez ----------
   Los modelos 200 y las cuentas depositadas se leen solos y sin IA; el resto (balances de la asesoría, Excel, escaneos), con IA
   si usted lo pide. Cada ejercicio va al cuadro de SU sociedad. Nada se guarda hasta pulsar «Guardar». */
const limpiaNom=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\bs\W{0,3}[lac]\W{0,2}(u|p|n\W?e)?\b\W*$/,'').replace(/[^a-z0-9]+/g,'');
function socDeCuentas(r,ruta){
  const L=ST.soc.filter(x=>x.documentada),nif=String((r&&(r.nif||r.cif))||'').replace(/\W/g,'').toUpperCase();
  const a=nif&&L.find(c=>String(c.cif||'').replace(/\W/g,'').toUpperCase()===nif);if(a)return a.id;
  const casa=t=>{const n=limpiaNom(t);if(n.length<4)return null;const ex=L.filter(c=>limpiaNom(c.nombre)===n);if(ex.length===1)return ex[0].id;const pc=n.length>=7?L.filter(c=>{const m=limpiaNom(c.nombre);return m.length>=7&&(m.startsWith(n)||n.startsWith(m))}):[];return pc.length===1?pc[0].id:null};
  const b=casa(r&&r.sociedad);if(b)return b;
  // El nombre fiscal puede ser otro que el de la escritura (cambio de denominación): vale la carpeta de la sociedad en que está
  for(const sg of String(ruta||'').split('/').slice(0,-1).reverse()){const x=casa(sg);if(x)return x}
  return ''}
const rutaDeCola=it=>it.ruta||(it.ctx&&it.ctx.archivo&&it.ctx.archivo.ruta)||'';
const colaCuentas=()=>COLA.filter(x=>x.tipo==='cuentas'&&x.estado==='pendiente'&&x.file);
let cuentasTrab=null;
async function leerCuentasLibres(){const L=colaCuentas().filter(x=>!x.ct);if(cuentasTrab)return cuentasTrab;if(!L.length)return;
  cuentasTrab=(async()=>{for(const [i,it] of L.entries()){pintarProgCuentas(`Leyendo sin IA ${i+1} de ${L.length}: ${it.nombre}`);const r=await cuentasSinIA(it.file);it.ct=r?{r,libre:true}:{falta:true}}})();
  try{await cuentasTrab}finally{cuentasTrab=null;pintarProgCuentas('')}}
async function leerCuentasIA(){const L=colaCuentas().filter(x=>x.ct&&x.ct.falta&&!x.ct.r);if(cuentasTrab||!L.length||!iaCola())return;
  let corte=null;cuentasTrab=(async()=>{for(const [i,it] of L.entries()){pintarProgCuentas(`Leyendo con IA ${i+1} de ${L.length}: ${it.nombre}`);
    try{const r=await cuentasConIA(it.file,()=>{});it.ct=r&&(r.ejercicios||[]).length?{r}:{falta:true,error:'No se han encontrado cuentas en el documento.'}}
    catch(e){if(e&&(e.status===429||e.code==='red')){corte=e;break}it.ct={falta:true,error:'No se ha podido leer: '+(e.message||e.code)}}}})();
  try{await cuentasTrab}finally{cuentasTrab=null;if(corte)toast(corte.code==='red'?corte.message:'Sin IA disponible: lo ya leído se conserva; puede seguir después.');pintarCola(true)}}
function pintarProgCuentas(t){const p=$('#cuProg');if(p){p.textContent=t;p.hidden=!t}}
// Lo leído, por sociedad y ejercicio. Con varios documentos del mismo año manda el cerrado y oficial; los demás solo completan
// lo que falte, y si dicen otra cosa se avisa
const etqCampo=Object.fromEntries([...CAMPOS_BAL,...CAMPOS_PYG,...CAMPOS_OTROS].map(([k,l])=>[k,l.trim()]));
function reunirCuentas(){
  const por={},sin=[],nombres={};
  // Todos los documentos de un mismo NIF son de la misma sociedad, aunque en alguno el nombre salga cortado
  colaCuentas().forEach(it=>{const r=it.ct&&it.ct.r;if(r&&r.nif){const s=it.ctaSoc||socDeCuentas(r,'');if(s&&!nombres[r.nif])nombres[r.nif]=s}});
  const porCarpeta=new Set();colaCuentas().forEach(it=>{const r=it.ct&&it.ct.r;if(r&&r.nif&&!nombres[r.nif]){const s=socDeCuentas(r,rutaDeCola(it));if(s){nombres[r.nif]=s;porCarpeta.add(r.nif)}}});
  for(const it of colaCuentas()){const r=it.ct&&it.ct.r;if(!r)continue;const soc=it.ctaSoc!=null?it.ctaSoc:(r.nif&&nombres[r.nif])||socDeCuentas(r,rutaDeCola(it));
    if(!soc){if((r.ejercicios||[]).length)sin.push(it);continue}
    for(const e of r.ejercicios||[]){if(!e||!+e.ejercicio)continue;const x=Object.assign({},e,{ejercicio:+e.ejercicio});
      if(x.hasta&&!/-12-31$/.test(x.hasta)&&!it.ct.libre)x.estado='provisional';
      const k=soc+'_'+x.ejercicio;(por[k]=por[k]||{soc,ejercicio:x.ejercicio,docs:[]}).docs.push({it,x,peso:(x.estado==='provisional'?0:4)+(it.ct.libre?2:0)+(r.tipo==='modelo200'?1:0)})}}
  const filas=Object.values(por).map(g=>{g.docs.sort((a,b)=>b.peso-a.peso);const d=Object.assign({},g.docs[0].x),dif=[];
    for(const {x,peso} of g.docs.slice(1)){if(x.estado==='provisional'&&d.estado!=='provisional')continue;
      for(const k of Object.keys(etqCampo)){if(x[k]==null)continue;if(d[k]==null)d[k]=x[k];else if(peso>=4&&Math.abs(d[k]-x[k])>1&&!dif.includes(k))dif.push(k)}}
    const ya=(ST.cue||[]).find(c=>c.soc===g.soc&&+c.ejercicio===g.ejercicio);
    if(ya&&/a mano/i.test(ya.fuente||''))for(const k of Object.keys(etqCampo))if(ya[k]!=null)d[k]=ya[k];
    const viejo=ya&&ya.estado==='cerrado'&&d.estado==='provisional';
    return {soc:g.soc,ejercicio:g.ejercicio,d,dif,docs:g.docs.map(z=>z.it),otro:(z=>z&&z.it.ct.r.sociedad)(g.docs.find(z=>z.it.ct.r.nif&&porCarpeta.has(z.it.ct.r.nif)&&!z.it.ctaSoc)),ya:!!ya,viejo}});
  filas.sort((a,b)=>nombreSoc(a.soc).localeCompare(nombreSoc(b.soc))||a.ejercicio-b.ejercicio);
  return {filas,sin}}
function abrirCuentasCola(){const d=dlgCola();if($('#dlg').open)$('#dlg').close();colaVista='cuentas';if(!d.open)d.showModal();pintarCola(true);leerCuentasLibres().then(()=>pintarCola(true))}
function pintarCuentasCola(){
  const c=$('#colaCuerpo');c.dataset.vista='cuentas';const L=colaCuentas(),pl=(n,a,b)=>`${n} ${n===1?a:b}`;
  const {filas,sin}=reunirCuentas(),falta=L.filter(x=>x.ct&&x.ct.falta),porVer=L.filter(x=>!x.ct),inact=L.filter(x=>x.ct&&x.ct.r&&x.ct.r.inactiva),guardar=filas.filter(f=>!f.viejo),disp=iaDisponible();
  const anios={};filas.filter(f=>f.d.estado!=='provisional').forEach(f=>{(anios[f.soc]=anios[f.soc]||new Set((ST.cue||[]).filter(x=>x.soc===f.soc&&x.estado!=='provisional').map(x=>+x.ejercicio))).add(f.ejercicio)});
  const con3=Object.keys(anios).filter(k=>anios[k].size>=3);
  const elegir=it=>h('select',{'aria-label':'Sociedad de '+it.nombre,'data-cusoc':it.nombre,onchange:e=>{const nif=it.ct.r.nif;colaCuentas().forEach(x=>{if(x===it||(nif&&x.ct&&x.ct.r&&x.ct.r.nif===nif))x.ctaSoc=e.target.value||null});pintarCola(true)}},h('option',{value:'',text:'Elija la sociedad'}),ST.soc.filter(x=>x.documentada).map(x=>h('option',{value:x.id,text:x.corto})));
  hijos(c,h('div',{class:'fila',style:'justify-content:space-between'},h('button',{class:'btn',type:'button',id:'colaVolver',onclick:()=>{colaVista=null;pintarCola(true)}},'‹ Volver a la cola')),
    h('div',{class:'eyebrow',text:'Cuentas de la carpeta · '+(GRP.nombre||'grupo')}),h('h2',{class:'cola-tit',text:'Cuentas de cada sociedad'}),
    h('p',{class:'nota',text:'Los modelos 200 y las cuentas presentadas en el Registro se leen en su navegador, casilla a casilla y sin IA. Nada se guarda hasta que pulse «Guardar».'}),
    h('p',{class:'aviso-modo',id:'cuProg',hidden:!cuentasTrab,text:cuentasTrab?'Leyendo…':''}),
    L.length?h('p',{class:'bor-resumen',id:'cuResumen',text:[pl(L.length,'archivo de cuentas','archivos de cuentas'),pl(L.filter(x=>x.ct&&x.ct.libre).length,'leído sin IA','leídos sin IA'),falta.length?`${falta.length} sin leer`:'',porVer.length?`${porVer.length} por abrir`:''].filter(Boolean).join(' · ')}):h('p',{class:'aviso-modo',id:'cuNada',text:'No quedan cuentas por leer.'}),
    !ST.soc.some(x=>x.documentada)&&L.length?h('p',{class:'aviso-modo',id:'cuSinMapa',text:'Todavía no hay sociedades en el mapa. Lea antes las escrituras y cree el mapa: después cada cuenta irá a su sociedad.'}):null,
    filas.length?h('div',{class:'tabla-wrap'},h('table',{id:'cuTabla'},h('thead',{},h('tr',{},['Sociedad','Ejercicio','Cifra de negocios','Resultado','Tesorería','De dónde sale'].map((t,i)=>h('th',{class:i>1&&i<5?'num':'',text:t})))),h('tbody',{},filas.map(f=>h('tr',{'data-cu':f.soc+'_'+f.ejercicio},h('td',{},h('b',{text:nombreSoc(f.soc)})),h('td',{text:f.ejercicio+(f.d.estado==='provisional'?` · provisional${f.d.hasta?' a '+fechaEs(f.d.hasta):''}`:'')+(f.viejo?' · ya hay cuentas cerradas: no se cambia':f.ya?' · se actualiza':'')}),h('td',{class:'num',text:eur(f.d.cifra_negocios)}),h('td',{class:'num',text:eur(f.d.resultado_neto??f.d.resultado)}),h('td',{class:'num',text:eur(f.d.tesoreria)}),
      h('td',{class:'cu-doc'},h('span',{text:f.docs.map(x=>x.nombre).join(' · ')}),f.otro?h('div',{},`El documento es de «${f.otro}»: se asigna por la carpeta en que está.`):null,f.dif.length?h('div',{class:'cu-dif'},h('b',{text:'Sus documentos no coinciden: '}),f.dif.map(k=>etqCampo[k]).join(', ')+'. Se usa el primero; conviene aclararlo con la asesoría.'):null)))))):null,
    sin.length?h('div',{class:'aviso-modo',id:'cuSinSoc'},h('b',{text:`${pl(sin.length,'archivo sin','archivos sin')} sociedad reconocida: `}),h('ul',{},sin.map(it=>h('li',{},`${it.nombre} (${(it.ct.r.sociedad||'sin nombre')}) `,elegir(it))))):null,
    inact.length?h('p',{class:'nota',text:'Sin actividad declarada, no hay cuentas que guardar: '+inact.map(x=>`${x.ct.r.sociedad||x.nombre} (${x.ct.r.anio})`).join(', ')+'.'}):null,
    falta.length?h('details',{class:'bor-hist',id:'cuFalta'},h('summary',{text:`Sin leer (${falta.length}): no son impresos oficiales con texto`}),h('ul',{},falta.map(x=>h('li',{text:x.nombre+(x.ct.error?' · '+x.ct.error:'')})))):null,
    con3.length?h('p',{class:'aviso-modo',id:'cuTres',text:`Con tres ejercicios cerrados o más, el Rumbo podrá calcular la tendencia de: ${con3.map(nombreSoc).join(', ')}.`}):null,
    h('div',{class:'fila cola-botones'},guardar.length?h('button',{class:'btn oro btn-grande',type:'button',id:'cuGuardar',disabled:!!cuentasTrab,onclick:()=>guardarCuentasCola(guardar)},`Guardar ${pl(guardar.length,'ejercicio','ejercicios')} en sus sociedades`):null,
      falta.length&&iaCola()?h('button',{class:'btn',type:'button',id:'cuIA',disabled:!!cuentasTrab,onclick:()=>{const p=leerCuentasIA();pintarCola(true);return p}},`Leer con IA ${falta.length===1?'el que falta':'los '+falta.length+' que faltan'} (≈ ${falta.length*2} consultas${disp!=null?`; le quedan ${disp}`:''})`):null))}
async function guardarCuentasCola(filas){
  if(!db||cuentasTrab)return;const b=$('#cuGuardar');if(b){b.disabled=true;b.textContent='Guardando…'}
  try{const hechos=new Set();
    for(const f of filas){const d=Object.assign({},f.d,{soc:f.soc,ejercicio:f.ejercicio,fuente:f.docs.map(x=>x.nombre).join(' · ')});if(f.dif.length)d.no_coincide=f.dif;else delete d.no_coincide;await db.doc(`cuentas/${f.soc}_${f.ejercicio}`).set(d);f.docs.forEach(x=>hechos.add(x))}
    for(const it of colaCuentas())if(hechos.has(it)||(it.ct&&it.ct.r&&it.ct.r.inactiva)||(it.ct&&it.ct.r&&reunirSolo(it))){it.estado='aplicada';await registrarArchivo(it,'procesado',null)}
    await log(`Cuentas de la carpeta: ${filas.length} ejercicios guardados en ${new Set(filas.map(f=>f.soc)).size} sociedades`);toast(`Guardados ${filas.length} ejercicios.`)}
  catch(e){toast('No se han podido guardar todas las cuentas: '+(e.message||e.code))}
  pintarCola(true)}
// Un documento cuyos ejercicios ya tienen cuentas cerradas mejores se da por visto (no vuelve a salir en cada actualización)
const reunirSolo=it=>{const s=it.ctaSoc||socDeCuentas(it.ct.r,rutaDeCola(it));return !!s&&(it.ct.r.ejercicios||[]).every(e=>(ST.cue||[]).some(c=>c.soc===s&&+c.ejercicio===+e.ejercicio))};

/* ---------- informes para el cliente (estilo de la Oficina FE) ---------- */

const AREA=new Proxy({},{get:(o,id)=>{const r=ST.rie.find(x=>x.id===id);return r&&r.area?[r.area,r.quien||'Abogado o asesoría']:undefined}});
const PRIO={urgente:[0,'Inminente'],alta:[1,'Alta'],media:[2,'Media'],programada:[3,'Programada'],baja:[4,'Baja']};
function prioridad(r){const p=pesoR(r);return p>=85?'urgente':p>=70?'alta':p>=50?'media':p>=30?'programada':'baja'}
const CL=t=>t==null?'':String(t);
const TIPO_CLI={familia:'Familia',grupo:'Sociedad del grupo',tercero:'Tercero',sale:'Tercero',sin_papel:'Sin documentar'};
const INF_CSS=`
.inf{width:794px;background:#fff;color:#2A2F3A;font:12.4px/1.5 'Libre Franklin','Libre Franklin',system-ui,sans-serif}
.inf *{box-sizing:border-box}
.inf .pag{padding:0 60px}
.inf .cover{background:#05060a;color:#F8F5EC;height:1080px;position:relative;padding:90px 80px;overflow:hidden}
.inf .cover .band{position:absolute;right:0;top:0;width:34px;height:100%;background:#6e7d14}
.inf .cover .mark{font:600 10.5px 'Libre Franklin';letter-spacing:.3em;text-transform:uppercase;color:#6e7d14}
.inf .cover .rule{width:106px;height:2px;background:#6e7d14;margin:230px 0 26px}
.inf .cover .tipo{font:600 11px 'Libre Franklin';letter-spacing:.24em;text-transform:uppercase;color:#6e7d14;margin-bottom:18px}
.inf .cover h1{font:600 50px/1.04 'Archivo',Georgia,serif;margin:0 0 24px;color:#F8F5EC;max-width:560px}
.inf .cover .sub{font:400 15.5px/1.5 'Libre Franklin';color:#CFCBC0;max-width:520px}
.inf .cover .meta{position:absolute;left:80px;right:80px;bottom:80px;display:grid;grid-template-columns:repeat(3,1fr);gap:22px;border-top:1px solid rgba(212,172,53,.45);padding-top:22px}
.inf .cover .meta div{font:400 10.5px/1.45 'Libre Franklin';color:#CFCBC0}.inf .cover .meta b{display:block;font:600 9px 'Libre Franklin';letter-spacing:.18em;text-transform:uppercase;color:#6e7d14;margin-bottom:5px}
.inf .runhead{display:flex;justify-content:space-between;font:600 9px 'Libre Franklin';letter-spacing:.16em;text-transform:uppercase;color:#5B606B;border-bottom:1px solid #E3DCC8;padding:0 0 7px;margin:0 0 16px}
.inf .runhead b{color:#05060a}
.inf h1.sec{font:600 29px/1.1 'Archivo',Georgia,serif;color:#05060a;margin:30px 0 14px;padding-top:14px;border-top:1.6px solid #05060a}
.inf h1.sec .n{font:600 13px 'Libre Franklin';color:#5a6610;letter-spacing:.1em;margin-right:14px;vertical-align:4px}
.inf h2{font:600 15px/1.3 'Libre Franklin';color:#05060a;margin:18px 0 6px}
.inf h3{font:600 10px 'Libre Franklin';letter-spacing:.16em;text-transform:uppercase;color:#5a6610;margin:14px 0 6px}
.inf p{margin:0 0 9px}
.inf table{width:100%;border-collapse:collapse;margin:0 0 14px;font-size:11.2px}
.inf th{background:#05060a;color:#F8F5EC;font:600 9.8px 'Libre Franklin';letter-spacing:.06em;text-align:left;padding:7px 9px;vertical-align:bottom}
.inf td{padding:6px 9px;border-bottom:.7px solid #E3DCC8;vertical-align:top}
.inf tr:nth-child(even) td{background:#FBF8F0}
.inf td:first-child{font-weight:600;color:#05060a}
.inf td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.inf .kpi{display:grid;grid-template-columns:repeat(var(--n),1fr);margin:10px 0 18px;border-top:1.6px solid #05060a;border-bottom:.8px solid #E3DCC8}
.inf .kpi div{padding:11px 10px 11px 0;border-right:.7px solid #E3DCC8;margin-right:10px}.inf .kpi div:last-child{border-right:none}
.inf .kpi .v{font:600 24px/1.05 'Archivo',Georgia,serif;color:#05060a}.inf .kpi .t{font:500 10px/1.35 'Libre Franklin';color:#5B606B;margin-top:5px}
.inf .clave{background:#05060a;color:#F8F5EC;padding:16px 18px;margin:10px 0 16px;font:500 16.5px/1.35 'Archivo',Georgia,serif}
.inf .clave::before{content:"LO ESENCIAL";display:block;font:600 9px 'Libre Franklin';letter-spacing:.2em;color:#6e7d14;margin-bottom:6px}
.inf .idea{border-left:3px solid #6e7d14;background:#FBF8F0;padding:11px 14px;margin:10px 0 14px;font-size:12px}
.inf .ficha{display:grid;grid-template-columns:1fr 1fr;gap:0 28px;border-top:1.6px solid #05060a;border-bottom:.8px solid #E3DCC8;padding:10px 0;margin:0 0 18px}
.inf .ficha div{font-size:11px;padding:4px 0;border-bottom:.6px dotted #E3DCC8;display:grid;grid-template-columns:120px 1fr;gap:8px}
.inf .ficha b{font:600 9px 'Libre Franklin';letter-spacing:.14em;text-transform:uppercase;color:#5a6610}
.inf .riesgo-b{border:.8px solid #E3DCC8;border-left:4px solid #6e7d14;padding:11px 14px;margin:0 0 12px}
.inf .riesgo-b.p-urgente{border-left-color:#B03A2A}.inf .riesgo-b.p-alta{border-left-color:#C47A10}.inf .riesgo-b.p-media{border-left-color:#6e7d14}.inf .riesgo-b.p-baja{border-left-color:#3C8656}
.inf .riesgo-b h2{margin:0 0 6px;display:flex;justify-content:space-between;gap:12px}
.inf .pr{font:700 9px 'Libre Franklin';letter-spacing:.14em;text-transform:uppercase;padding:3px 8px;border-radius:3px;color:#fff;white-space:nowrap;height:fit-content}
.inf .pr.p-programada{background:#8F7E1E}.inf .riesgo-b.p-programada{border-left-color:#B9A331}.inf .pr.p-urgente{background:#B03A2A}.inf .pr.p-alta{background:#C47A10}.inf .pr.p-media{background:#5a6610}.inf .pr.p-baja{background:#3C8656}
.inf .riesgo-b p,.inf .riesgo-b span{color:#2A2F3A}.inf .riesgo-b .lbl{color:#5a6610}.inf .riesgo-b .pr{color:#fff}
.inf .lbl{font:600 9px 'Libre Franklin';letter-spacing:.14em;text-transform:uppercase;color:#5a6610;display:block;margin-top:6px}
.inf .fuente{font-size:10px;color:#5B606B;margin-top:6px}
.inf .cierre{background:#05060a;color:#CFCBC0;padding:40px 60px;margin-top:30px;font-size:11px}
.inf .cierre b{color:#6e7d14;font:600 22px 'Archivo',serif;display:block;margin-bottom:6px}
.inf .keep{break-inside:avoid;page-break-inside:avoid}
.inf .pb{page-break-before:always;break-before:page}
.inf .cover .band,.inf .cover .rule{background:#c9f24d}.inf .cover .mark{color:#c9f24d}
`;
function hi(tag,cls,...k){return h(tag,cls?{class:cls}:null,...k)}
function tablaInf(cab,filas,nums){return h('table',{},h('thead',{},h('tr',{},cab.map(c=>h('th',{text:c})))),h('tbody',{},filas.map(f=>h('tr',{class:'keep'},f.map((v,i)=>h('td',{class:(nums||[]).includes(i)?'n':null,text:CL(v)}))))))}
function kpiInf(items){return h('div',{class:'kpi keep',style:`--n:${items.length}`},items.map(([v,t])=>h('div',{},hi('div','v',String(v)),hi('div','t',t))))}
function portadaInf(o){return h('div',{class:'cover'},hi('div','band'),h('div',{class:'mark',text:'Atalaya 360° · Mapa societario'}),hi('div','rule'),h('div',{class:'tipo',text:o.tipo}),h('h1',{text:o.titulo}),h('div',{class:'sub',text:o.sub}),h('div',{class:'meta'},h('div',{},h('b',{text:'Cliente'}),GRP.nombre),h('div',{},h('b',{text:'Fecha'}),new Date().toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'})),h('div',{},h('b',{text:'Preparado con'}),'Atalaya 360°',h('br'),'Mapa societario')))}
function riesgosDe(ids){return ST.rie.filter(r=>ids.includes(r.soc)&&r.estado!=='resuelto').sort((a,b)=>pesoR(b)-pesoR(a))}
function bloqueRiesgo(r){const p=prioridad(r),[area,quien]=AREA[r.id]||['Societario','Abogado o asesoría'];
  return h('div',{class:'riesgo-b keep p-'+p},h('h2',{},h('span',{text:CL(r.titulo)}),h('span',{class:'pr p-'+p,text:`${PRIO[p][1]} · ${pesoR(r)} % · ${tramo(pesoR(r))[3]}`})),
    h('span',{class:'lbl',text:'Qué ocurre'}),h('p',{text:CL(r.que)}),h('span',{class:'lbl',text:'Por qué importa'}),h('p',{text:CL(r.porque)}),
    h('span',{class:'lbl',text:'Qué hacer'}),h('p',{text:CL(r.accion)}),
    h('div',{class:'fuente',text:`Área: ${area} · Quién: ${quien}`+(r.ev?` · Fuente: escritura ${r.ev.nombre}, página ${r.ev.pagina}`:(r.fuente?' · Fuente: '+CL(r.fuente):''))}))}
function juntos(...k){return h('div',{class:'keep'},...k)}
function seccionSociedad(c,n,op){
  const out=[h('h1',{class:'sec'+(n>1?' pb':'')},h('span',{class:'n',text:String(n).padStart(2,'0')}),CL(c.nombre))];
  const rs=riesgosDe([c.id]),sem=semaforo(c);
  out.push(h('div',{class:'ficha keep'},[['CIF',c.cif||'No consta'],['Capital',c.capital?eur(c.capital)+(c.nota_capital?' (deducido)':''):'No consta'],['Participaciones',c.participaciones?c.participaciones.toLocaleString('es-ES'):'No consta'],['Administración',c.admin||'No consta'],['Situación',sem==='rojo'?'Requiere actuación urgente':sem==='ambar'?'Puntos a corregir':'Sin riesgos abiertos'],['Puntos abiertos',String(rs.length)]].map(([k,v])=>h('div',{},h('b',{text:k}),h('span',{text:CL(v)})))));
  if(op.socios&&(c.socios||[]).length){out.push(juntos(h('h3',{text:'Socios según las escrituras'}),tablaInf(['Socio','Participaciones','%','Tipo'],c.socios.filter(s=>s.pct!=null).map(s=>[CL(s.nombre),s.part!=null?s.part.toLocaleString('es-ES'):'—',pc(s.pct),TIPO_CLI[s.tipo]||'']),[1,2])))}
  if(op.riesgos){const bl=rs.length?rs.map(bloqueRiesgo):[h('p',{text:'No hay puntos abiertos en esta sociedad.'})];out.push(juntos(h('h3',{text:'Puntos a solucionar'}),bl[0]),...bl.slice(1))}
  if(op.inmuebles){const li=(ST.inm||[]).filter(i=>i.soc===c.id);if(li.length)out.push(h('h3',{text:'Inmuebles'}),tablaInf(['Inmueble','m²','Compra','En libros','Catastral','Mercado estimado'],li.map(i=>[i.nombre,i.superficie?i.superficie.toLocaleString('es-ES'):'—',compraTxt(i),eur(i.valor_libros),eur(i.valor_catastral),i.mercado?eur(i.mercado.bajo)+' – '+eur(i.mercado.alto):'—']),[1,2,3,4,5]),h('p',{class:'fuente',text:'El valor de mercado es una estimación por comparables de la zona, no una tasación.'}))}
  if(op.cuentas){const u=ultima(c.id);if(u){out.push(juntos(h('h3',{text:`Cuentas ${u.ejercicio}${u.estado==='cerrado'?'':' (provisionales)'}`}),kpiInf([[eur(u.cifra_negocios),'Cifra de negocios'],[eur(ebitda(u)),'EBITDA'],[eur(u.resultado_neto??u.resultado),'Resultado'],[eur(u.patrimonio_neto),'Patrimonio neto']])));const ct=controles(c,u,cuentasDe(c.id).slice(-2,-1)[0]);if(ct.length)out.push(tablaInf(['Control','Norma','Detalle'],ct.map(x=>[x.titulo,x.norma,x.detalle])))}}
  if(op.docs){const fs=ST.fal.filter(f=>f.soc===c.id&&f.estado!=='recibido');if(fs.length)out.push(h('h3',{text:'Documentación pendiente'}),tablaInf(['Documento','Para qué'],fs.map(f=>[f.documento,f.para])))}
  return out;
}
function construirInforme(o){
  const todas=o.alcance==='__todas', socs=todas?ST.soc.filter(c=>c.documentada):[socById(o.alcance)];
  const ids=socs.map(c=>c.id), rs=riesgosDe(ids), cnt=k=>rs.filter(r=>prioridad(r)===k).length;
  const nombre=todas?GRP.nombre:CL(socs[0].nombre);
  const el=h('div',{class:'inf'});el.append(h('style',{text:INF_CSS}));
  el.append(portadaInf({tipo:o.tipo==='simple'?'Informe de prioridades':'Diagnóstico societario',titulo:o.tipo==='simple'?`Lo que hay que solucionar · ${nombre}`:`Diagnóstico societario · ${nombre}`,sub:o.tipo==='simple'?'Áreas a solucionar y su prioridad, a partir de las escrituras aportadas.':'Estructura, socios, puntos a solucionar y próximos pasos, a partir de las escrituras aportadas.'}));
  const pag=h('div',{class:'pag'});el.append(pag);
  pag.append(h('div',{class:'runhead'},h('span',{},h('b',{text:'Atalaya 360°'}),' · '+(o.tipo==='simple'?'Informe de prioridades':'Diagnóstico societario')),h('span',{text:nombre})));
  pag.append(kpiInf([[socs.length,todas?'sociedades revisadas':'sociedad'],[cnt('urgente'),'puntos urgentes'],[cnt('alta'),'prioridad alta'],[cnt('media')+cnt('programada')+cnt('baja'),'prioridad media o programada'],[ST.fal.filter(f=>(ids.includes(f.soc)||(todas&&f.soc==='grupo'))&&f.estado!=='recibido').length,'documentos pendientes']]));
  if(esFicticio())pag.append(h('div',{class:'idea keep',text:'Todos los datos de este informe son ficticios: es un caso creado para la demostración de la aplicación.'}));
  pag.append(h('div',{class:'clave',text:cnt('urgente')?`Hay ${cnt('urgente')} ${cnt('urgente')===1?'punto urgente':'puntos urgentes'} que conviene resolver antes de cualquier operación sobre el capital o los socios.`:'No hay puntos urgentes abiertos; los pendientes se pueden ordenar por prioridad.'}));
  // tabla de prioridades (simple y extenso)
  pag.append(h('h1',{class:'sec'},h('span',{class:'n',text:'01'}),'Áreas a solucionar por prioridad'));
  pag.append(rs.length?tablaInf(['Prioridad','Peso','Plazo','Sociedad','Área','Qué solucionar','Qué hacer','Quién'],rs.map(r=>{const[a,q]=AREA[r.id]||['Societario','Abogado o asesoría'];return[PRIO[prioridad(r)][1],pesoR(r)+' %',tramo(pesoR(r))[3],nombreSoc(r.soc),a,r.titulo,r.accion,q]})):h('p',{text:'No hay puntos abiertos.'}));
  if(o.tipo==='simple'){
    if(o.op.docs){const fs=ST.fal.filter(f=>(ids.includes(f.soc)||(todas&&f.soc==='grupo'))&&f.estado!=='recibido');if(fs.length)pag.append(h('h3',{text:'Documentación pendiente'}),tablaInf(['Documento','Sociedad','Para qué'],fs.map(f=>[f.documento,nombreSoc(f.soc),f.para])))}
  }else{
    const RG=resumenGrupo();
    if(todas){pag.append(h('h1',{class:'sec pb'},h('span',{class:'n',text:'02'}),'La estructura del grupo'),...(RG?[...RG.parrafos.map(t=>h('p',{text:CL(t)})),(RG.riesgos||[]).length?juntos(h('h3',{text:'Riesgos principales'}),h('ul',{},RG.riesgos.map(t=>h('li',{text:CL(t)})))):null].filter(Boolean):[]),h('p',{text:'Cómo está cada sociedad según sus escrituras.'}),
      tablaInf(['Sociedad','Socios principales','Situación'],socs.map(c=>[c.corto,(c.socios||[]).filter(s=>s.pct).sort((a,b)=>b.pct-a.pct).slice(0,3).map(s=>CL(s.nombre)+' '+pc(s.pct)).join(' · ')||'No consta',semaforo(c)==='rojo'?'Urgente':semaforo(c)==='ambar'?'A corregir':'Sin puntos abiertos'])))}
    let n=todas?3:2;
    for(const c of socs){const sec=seccionSociedad(c,n++,o.op);pag.append(...sec)}
    if(o.op.movimientos){const ms=ST.mov.filter(m=>todas||m.soc===o.alcance||(m.riesgos||[]).some(id=>(ST.rie.find(r=>r.id===id)||{}).soc===o.alcance));if(ms.length){pag.append(h('h1',{class:'sec pb'},h('span',{class:'n',text:String(n++).padStart(2,'0')}),'Movimientos recomendados'),tablaInf(['Movimiento','Para qué','Plazo'],ms.map(m=>[m.titulo,m.detalle,m.plazo])))}}
    if(o.op.legal&&todas&&(ST.trib||[]).length){pag.append(h('h1',{class:'sec pb'},h('span',{class:'n',text:String(n++).padStart(2,'0')}),'Revisión tributaria preventiva'),h('div',{class:'idea keep',text:'Nada de esto indica que vaya a haber una inspección. Son puntos que conviene tener ordenados con la asesoría; la mayoría se resuelve con documentación.'}),
      tablaInf(['Punto','Calificación','Cómo se resuelve','Plazo'],(ST.trib||[]).filter(t=>t.estado!=='resuelto').sort((a,b)=>(a.dias||999)-(b.dias||999)).map(t=>[t.titulo,(CALIF[t.calificacion]||CALIF.revisar)[0],t.solucion,t.plazo])))}
    if(o.op.legal&&todas){pag.append(h('h1',{class:'sec pb'},h('span',{class:'n',text:String(n++).padStart(2,'0')}),'Marco legal y estrategias'),h('p',{text:'Normas que aplican a la estructura y estrategias de protección y ahorro a estudiar con la asesoría.'}));
      for(const e of (ST.est||[]))pag.append(h('div',{class:'idea keep'},h('b',{text:CL(e.titulo)+' · '+e.objetivo}),h('br'),CL(e.que),h('br'),h('span',{class:'fuente',text:'Situación hoy: '+CL(e.hoy)})));
      pag.append(tablaInf(['Norma','Artículos clave'],(ST.nor||[]).map(nm=>[nm.norma+' ('+nm.ref+')',nm.articulos.map(a=>a.art).join(' · ')])))}
  }
  pag.append(h('div',{class:'idea keep',text:'Este informe se basa solo en las escrituras aportadas. Lo legal y lo fiscal debe validarse con el abogado y la asesoría de la empresa antes de ejecutar cualquier movimiento.'}));
  el.append(h('div',{class:'cierre keep'},h('b',{text:'Atalaya 360°'}),'Mapa societario · informe generado con los datos del mapa y las escrituras aportadas. Lo legal y lo fiscal, a validar con el abogado y la asesoría de la empresa.'));
  return {el,nombre:`${o.tipo==='simple'?'Prioridades':'Diagnóstico societario'} · ${nombre}`};
}
/* ---------- PDF por páginas: se maqueta cada hoja A4 por separado (sin tope de longitud, sin cortes) ---------- */
const A4H=1122,PAD_T=46,PAD_B=58;
function hojaNueva(host,estilo){const p=document.createElement('div');p.className='inf';p.style.cssText=`width:794px;height:${A4H}px;overflow:hidden;position:relative;background:#fff`;if(estilo)p.append(estilo.cloneNode(true));const c=document.createElement('div');c.className='pag';c.style.paddingTop=PAD_T+'px';p.append(c);host.append(p);return {p,c}}
function paginarInforme(el){
  const estilo=el.querySelector(':scope>style'),host=document.createElement('div');host.style.cssText='position:fixed;left:-12000px;top:0;width:794px';document.body.append(host);
  const hojas=[],limite=A4H-PAD_B;
  const cover=el.querySelector(':scope>.cover');
  if(cover){const p=document.createElement('div');p.className='inf';p.style.cssText=`width:794px;height:${A4H}px;overflow:hidden;background:#fff`;if(estilo)p.append(estilo.cloneNode(true));p.append(cover.cloneNode(true));host.append(p);hojas.push(p)}
  const bloques=[];for(const ch of el.children){if(ch.tagName==='STYLE'||ch.classList.contains('cover'))continue;if(ch.classList.contains('pag'))bloques.push(...[...ch.children].map(x=>x.cloneNode(true)));else bloques.push(ch.cloneNode(true))}
  let pg=null;const nueva=()=>{pg=hojaNueva(host,estilo);hojas.push(pg.p)};nueva();
  const vacia=()=>!pg.c.children.length,cabe=(extra)=>pg.c.scrollHeight+(extra||0)<=limite;
  const esTitulo=b=>/^H[1-3]$/.test(b.tagName);
  function partirTabla(b){
    const tabla=b.tagName==='TABLE'?b:b.querySelector('table');const thead=tabla.querySelector('thead'),filas=[...tabla.querySelectorAll('tbody>tr')];
    const prefijo=b===tabla?[]:[...b.children].filter(x=>x!==tabla&&!x.contains(tabla));
    const trozo=conPref=>{const t=tabla.cloneNode(false);if(thead)t.append(thead.cloneNode(true));const tb=document.createElement('tbody');t.append(tb);
      let cont;if(b===tabla)cont=t;else{cont=b.cloneNode(false);cont.classList.remove('keep');if(conPref)prefijo.forEach(x=>cont.append(x.cloneNode(true)));cont.append(t)}
      return {cont,tb}};
    let conPref=prefijo.length>0,{cont,tb}=trozo(conPref);pg.c.append(cont);let i=0;
    while(i<filas.length){tb.append(filas[i]);
      if(cabe()){i++;conPref=false;continue}
      filas[i].remove();
      if(!tb.children.length){
        if(pg.c.children.length===1){tb.append(filas[i]);i++;conPref=false;continue} // fila más alta que una hoja: se deja
        cont.remove();nueva();({cont,tb}=trozo(conPref));pg.c.append(cont);continue}
      nueva();({cont,tb}=trozo(false));pg.c.append(cont)}
  }
  for(let i=0;i<bloques.length;i++){const b=bloques[i];
    if(b.classList&&b.classList.contains('pb')&&!vacia())nueva();
    pg.c.append(b);
    if(cabe(esTitulo(b)?110:0))continue; // un título necesita sitio para lo que le sigue
    b.remove();
    if(b.querySelector&&(b.tagName==='TABLE'||b.querySelector('table'))&&!esTitulo(b)){
      // si cabe entero en una hoja nueva, se pasa entero; si no, se parte por filas
      if(!vacia()){nueva();pg.c.append(b);if(cabe())continue;b.remove()}
      partirTabla(b);continue}
    if(!vacia())nueva();
    pg.c.append(b)}
  return {hojas,host}}
async function pdfDeInforme(el,titulo,o){o=o||{};
  await window.A360.lib('html2pdf');
  const opt={margin:0,filename:titulo+'.pdf',image:{type:'jpeg',quality:o.quality||0.92},html2canvas:{scale:o.scale||2,useCORS:true,backgroundColor:'#ffffff'},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:['css']}};
  let pdf;
  if(el.querySelector(':scope>.pag')||el.querySelector(':scope>.cover')){
    const {hojas,host}=paginarInforme(el);
    try{let w=html2pdf().set(opt).from(hojas[0]).toPdf();
      for(const hj of hojas.slice(1))w=w.get('pdf').then(p=>{p.addPage()}).from(hj).toContainer().toCanvas().toPdf();
      pdf=await w.get('pdf')}finally{host.remove()}}
  else{pdf=await html2pdf().set(Object.assign({},opt,{margin:[8,0,12,0],pagebreak:{mode:['css','legacy'],avoid:['.keep','tr','h2','h3']}})).from(el).toPdf().get('pdf')}
  const n=pdf.internal.getNumberOfPages();
  for(let i=2;i<=n;i++){pdf.setPage(i);pdf.setFontSize(7);pdf.setTextColor(91,96,107);pdf.text('Atalaya 360° · Mapa societario · '+GRP.nombre,16,290);pdf.text('Confidencial · '+i+' de '+n,194,290,{align:'right'})}
  return pdf.output('blob');
}
// Resumen escrito de cómo funciona el grupo y sus riesgos principales (config/general.resumen), si lo hay
const resumenGrupo=()=>{const r=(ST.cfg||{}).resumen;return r&&Array.isArray(r.parrafos)&&r.parrafos.length?r:null};
const esFicticio=()=>!!((window.A360.empresa||{}).modelo||(ST.cfg||{}).ficticio);
function pintarResumenInf(){const f=$('#infForm');if(!f)return;let c=$('#infResumen');const r=resumenGrupo();
  if(!r){if(c)c.remove();return}
  if(!c){c=h('div',{class:'caja resumen-grupo',id:'infResumen',style:'margin-bottom:14px'});f.before(c)}
  if(c.dataset.k===JSON.stringify(r))return;c.dataset.k=JSON.stringify(r);
  c.replaceChildren(h('div',{class:'eyebrow',text:'Resumen del grupo'}),h('b',{style:'font-size:16px',text:r.titulo||'Cómo funciona el grupo'}),...r.parrafos.map(t=>h('p',{class:'nota',text:t})),
    (r.riesgos||[]).length?h('div',{},h('b',{text:'Riesgos principales'}),h('ul',{},r.riesgos.map(t=>h('li',{text:t})))):null,
    h('p',{class:'nota',text:'Sale en el informe extenso de todas las sociedades.'+(esFicticio()?' Datos ficticios, creados para la demostración.':'')}))}
function pintarInformes(){
  pintarResumenInf();
  const box=$('#infForm');if(!box||box.dataset.ok)return;box.dataset.ok='1';
  const alc=h('select',{id:'infAlc'},h('option',{value:'__todas',text:'Todas las sociedades (informe global)'}),ST.soc.filter(c=>c.documentada).map(c=>h('option',{value:c.id,text:c.corto})));
  const tipo=h('div',{class:'fila'},[['extenso','Extenso','Ficha, socios, cada punto a solucionar explicado, inmuebles, cuentas, documentación, movimientos y marco legal.'],['simple','Simple','Una tabla de áreas a solucionar con su prioridad, qué hacer y quién, y la documentación pendiente.']].map(([v,t,d],i)=>h('label',{class:'caja',style:'flex:1;min-width:220px;cursor:pointer'},h('input',{type:'radio',name:'infTipo',value:v,checked:i===0}),' ',h('b',{text:t}),h('p',{class:'nota',style:'margin:4px 0 0',text:d}))));
  const ops=[['socios','Socios'],['riesgos','Puntos a solucionar'],['inmuebles','Inmuebles'],['cuentas','Cuentas'],['docs','Documentación pendiente'],['movimientos','Movimientos recomendados'],['legal','Marco legal y estrategias']];
  const chk=h('div',{class:'fila'},ops.map(([k,l])=>h('label',{class:'toggle'},h('input',{type:'checkbox',id:'op_'+k,checked:true}),l)));
  box.replaceChildren(h('div',{class:'form-g'},h('label',{},'Alcance',alc),h('div',{},h('span',{class:'nota',text:'Tipo de informe'}),tipo),h('div',{},h('span',{class:'nota',text:'Qué incluir en el extenso'}),chk),
    h('div',{class:'fila'},h('button',{class:'btn oro',onclick:generarInforme},'Generar informe'))));
}
let infActual=null;
function generarInforme(){
  const o={alcance:$('#infAlc').value,tipo:(document.querySelector('input[name=infTipo]:checked')||{}).value||'extenso',op:Object.fromEntries(['socios','riesgos','inmuebles','cuentas','docs','movimientos','legal'].map(k=>[k,$('#op_'+k).checked]))};
  infActual=construirInforme(o);
  const fecha=new Date().toISOString().slice(0,10), titulo=`Mapa societario · ${GRP.corto} · ${infActual.nombre} (borrador ${fecha})`.replace(/[\/\\:]/g,'-');
  const est=h('span',{class:'nota'});
  const bDesc=h('button',{class:'btn oro',id:'infDescargar'},'Descargar PDF');
  bDesc.onclick=async()=>{est.textContent='Generando el PDF…';try{const blob=await pdfDeInforme(infActual.el,titulo);await window.A360.descargas.save({filename:titulo+'.pdf',data:blob});await log('Informe descargado: '+titulo);est.textContent='Descargado.'}catch(e){est.textContent='No se ha podido: '+(e.message||e.code)}};
  const prev=h('div',{style:'background:var(--surface2);padding:16px;overflow:auto;max-height:70vh'},h('div',{style:'margin:0 auto;width:794px;box-shadow:0 6px 30px #0004'},infActual.el));
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Informe para el cliente'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:infActual.nombre}),h('p',{class:'nota',text:'Revise el borrador. Nada sale de Atalaya hasta que usted lo descargue y lo envíe.'}),h('div',{class:'fila',style:'margin:8px 0'},bDesc,est),prev));
  $('#dlg').showModal();
}

/* ---------- lo que falta: documento oficial y actualizador ---------- */

function claveF(soc,texto){return 'a_'+soc+'_'+texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,60)}
function deberiaFaltar(){
  const out=[], anoAct=new Date().getFullYear(), escDe=id=>ST.esc.filter(e=>e.soc===id).map(e=>e.nombre.toUpperCase());
  const add=(soc,documento,para,prioridad,motivo)=>out.push({id:claveF(soc,documento),soc,documento,para,prioridad,motivo});
  for(const c of ST.soc){
    if(!c.documentada){add(c.id,'Escritura de constitución y estatutos vigentes','Incorporar la sociedad al mapa con sus socios reales','media','Aparece en la estructura pero no tiene escrituras');continue}
    const es=escDe(c.id);
    if(!es.some(n=>/CONSTITUC|ESCRIPTURA|ESCRITURA .*REGISTRADA|ORIGINAL/.test(n)))add(c.id,'Escritura de constitución','Comprobar estatutos y socios fundadores','alta','No hay escritura de constitución en la carpeta');
    add(c.id,'Libro registro de socios','Cuadro de socios oficial','alta','Ninguna sociedad lo ha aportado todavía');
    const notaGeneral=ST.fal.some(f=>f.soc==='grupo'&&f.estado!=='recibido'&&/nota[s]? simple/i.test(f.documento)&&f.documento.includes(c.corto.split(' ')[0]));
    if(!notaGeneral)add(c.id,'Nota simple actualizada del Registro Mercantil','Estatutos y cargos vigentes','media','Contrastar la última situación inscrita');
    const fechas=ST.esc.filter(e=>e.soc===c.id&&e.fecha).map(e=>+String(e.fecha).slice(0,4)).filter(Boolean), desde=Math.max(anoAct-3,fechas.length?Math.min(...fechas):anoAct-3);
    for(let a=desde;a<=anoAct;a++){if(!cuentasDe(c.id).some(x=>x.ejercicio===a))add(c.id,`Balance y cuenta de resultados ${a}${a===anoAct?' (provisional)':''}`,'Cuadro de cuentas, controles legales e impuestos',a>=anoAct-1?'alta':'media',`No hay cuentas de ${a} en el mapa`)}
    if((c.socios||[]).some(s=>s.tipo==='sin_papel'))add(c.id,'Escrituras de los movimientos de capital sin titular documentado','Saber quién es socio y con cuántas participaciones','alta','Hay participaciones sin titular documentado');
    if((c.socios||[]).filter(s=>s.ref==null&&s.tipo!=='sin_papel').length&&!es.some(n=>/PACTO/.test(n)))add(c.id,'Pacto de socios, si existe','Ver acuerdos sobre transmisión, valoración y salida','media','Hay socios externos y no consta pacto');
  }
  for(const i of (ST.inm||[])){
    if(i.valor_compra==null)add(i.soc,`Escritura de compra · ${i.nombre}`,'Precio de compra real del inmueble','alta','El precio de compra no consta');
    if(!i.mercado||!/tasaci/i.test(i.mercado.fuente||''))add(i.soc,`Tasación · ${i.nombre}`,'Sustituir la estimación por un valor de tasación','media','El valor de mercado es una estimación');
  }
  for(const r of ST.rie.filter(r=>r.estado!=='resuelto')){
    if(/titular real/i.test(r.titulo))add(r.soc,'Acta de titularidad real vigente','Comprobar la declaración de titular real','media','Hay un riesgo abierto de titularidad real');
    if(/pago|justificante|ratific/i.test(r.titulo+' '+r.que))add(r.soc,`Justificante o ratificación · ${r.titulo}`,'Cerrar el riesgo con el documento que falta','alta','Riesgo abierto que depende de un justificante');
  }
  add('grupo','Relación de avales y garantías personales de la familia','Proteger el patrimonio familiar','media','Movimiento recomendado sin datos');
  add('grupo','Saldos y contratos de préstamos entre sociedades','Operaciones vinculadas y riesgo fiscal','alta','Hay dinero entre sociedades sin contrato en las escrituras');
  return out;
}
// Documentos que deberían pedirse y aún no están en la lista (ni uno parecido)
function faltanNuevos(){const ya=new Set((ST.fal||[]).map(f=>f.id));const pal=t=>new Set(String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>3));const exist=(ST.fal||[]).map(f=>pal(f.documento));const repe=d=>{const a=pal(d);return exist.some(b=>{let c=0;a.forEach(w=>{if(b.has(w))c++});return a.size&&c/a.size>=0.5})};
  return deberiaFaltar().filter(f=>!ya.has(f.id)&&!repe(f.documento)&&!/^Justificante o ratificación/.test(f.documento))}
function parecido(a,b){const n=t=>t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');const A=n(a),B=n(b);return A.includes(B.slice(0,22))||B.includes(A.slice(0,22))}
function actualizarFaltantes(){
  const sug=deberiaFaltar(), ya=ST.fal;
  const nuevos=sug.filter(s=>!ya.some(f=>f.id===s.id||(f.soc===s.soc&&parecido(f.documento,s.documento))));
  const resueltos=ya.filter(f=>f.estado!=='recibido'&&/^Balance y cuenta de resultados (\d{4})/.test(f.documento)&&cuentasDe(f.soc).some(x=>x.ejercicio===+f.documento.match(/(\d{4})/)[1]));
  if(nuevos.some(x=>/^Balance y cuenta de resultados/.test(x.documento)))for(const f of ya.filter(f=>f.soc==='grupo'&&f.estado!=='recibido'&&/^Cuentas \d{4}/.test(f.documento)))resueltos.push(Object.assign({},f,{_sust:true}));
  const selN=new Set(nuevos.map(x=>x.id)), selR=new Set(resueltos.map(x=>x.id));
  const fila=(x,set,txt)=>h('label',{class:'accion',style:'cursor:pointer'},h('span',{},h('input',{type:'checkbox',checked:true,onchange:e=>{e.target.checked?set.add(x.id):set.delete(x.id)}}),' ',h('b',{text:x.documento}),h('br'),h('span',{class:'nota',text:`${nombreSoc(x.soc)} · ${txt(x)}`})),h('span',{class:'chip '+(x.prioridad==='alta'?'rojo':x.prioridad==='media'?'ambar':'neutro'),text:x.prioridad||''}));
  const bAp=h('button',{class:'btn oro'},'Aplicar los cambios marcados');
  bAp.onclick=async()=>{if(!db)return;bAp.disabled=true;try{
      for(const x of nuevos.filter(x=>selN.has(x.id))){const c=socById(x.soc);await db.doc('faltantes/'+x.id).set({id:x.id,soc:x.soc,documento:x.documento,para:x.para,prioridad:x.prioridad,estado:'falta',origen:'automático',motivo:x.motivo,carpeta:(c&&c.carpeta)||ST.carpetaGrupo||''})}
      for(const f of resueltos.filter(x=>selR.has(x.id)))await db.doc('faltantes/'+f.id).update(f._sust?{estado:'recibido',archivo:'Sustituido por el detalle por sociedad',fecha:new Date().toISOString()}:{estado:'recibido',archivo:'Cuentas cargadas en el mapa',fecha:new Date().toISOString()});
      await log(`Lista de lo que falta actualizada: ${[...selN].length} nuevos, ${[...selR].length} cerrados`);toast('Lista actualizada');$('#dlg').close()}catch(e){toast('No se ha podido actualizar: '+(e.message||e.code));bAp.disabled=false}};
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Documentación'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Actualizar lo que falta'}),
    h('p',{class:'nota',text:'Se revisa el mapa tal como está hoy (sociedades, socios, inmuebles, cuentas y riesgos abiertos) y se proponen los documentos que deberían estar en la lista. Desmarque lo que no quiera añadir.'}),
    h('h3',{text:`Documentos nuevos que pedir · ${nuevos.length}`}),nuevos.length?h('div',{},Object.entries(nuevos.reduce((g,x)=>((g[x.soc]=g[x.soc]||[]).push(x),g),{})).map(([sid,L])=>{const caja=h('div',{class:'lista'},L.map(x=>fila(x,selN,y=>y.motivo)));return h('details',{open:true,style:'margin:8px 0'},h('summary',{style:'cursor:pointer;font-weight:600'},`${nombreSoc(sid)} · ${L.length} `,h('button',{class:'btn',type:'button',style:'padding:3px 8px;font-size:12px',onclick:e=>{e.preventDefault();const cb=[...caja.querySelectorAll('input')];const on=cb.some(i=>!i.checked);cb.forEach((i,k)=>{i.checked=on;on?selN.add(L[k].id):selN.delete(L[k].id)})}},'Marcar o desmarcar')),caja)})):h('p',{class:'nota',text:'La lista ya recoge todo lo que el mapa necesita.'}),
    h('h3',{text:`Ya cubiertos por datos del mapa · ${resueltos.length}`}),resueltos.length?h('div',{class:'lista'},resueltos.map(x=>fila(x,selR,y=>y._sust?'Se sustituye por la petición detallada por sociedad':'Las cuentas de ese año ya están cargadas'))):h('p',{class:'nota',text:'Nada que cerrar.'}),
    h('div',{class:'fila',style:'margin-top:12px'},bAp)));
  $('#dlg').showModal();
}
function fechaEs(f){if(!f)return '—';const m=String(f).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:String(f)}
function documentoFaltantes(){
  const pend=ST.fal.filter(f=>f.estado!=='recibido'), ord={alta:0,media:1,baja:2};
  const el=h('div',{class:'inf'});el.append(h('style',{text:INF_CSS}));
  el.append(portadaInf({tipo:'Documentación',titulo:'Documentación del proyecto · '+GRP.nombre+'',sub:'Lo que necesitamos para completar el diagnóstico y lo que ya hemos recibido, sociedad por sociedad.'}));
  const pag=h('div',{class:'pag'});el.append(pag);
  pag.append(h('div',{class:'runhead'},h('span',{},h('b',{text:'Atalaya 360°'}),' · Documentación pendiente'),h('span',{text:GRP.nombre})));
  pag.append(kpiInf([[pend.length,'documentos pendientes'],[pend.filter(f=>f.prioridad==='alta').length,'de prioridad alta'],[new Set(pend.map(f=>f.soc)).size,'sociedades afectadas']]));
  pag.append(h('div',{class:'clave',text:'Con esta documentación cerramos el cuadro de socios, comprobamos cada movimiento de las escrituras y podemos poner cifras a las decisiones.'}));
  pag.append(h('h1',{class:'sec'},h('span',{class:'n',text:'01'}),'Cómo entregarla'));
  pag.append(h('p',{text:'Envíen cada documento en PDF o Excel por el canal que hayan acordado con su asesoría o consultor, indicando de qué sociedad es. No hace falta ordenarlo. Si algún documento no existe, díganoslo: también es información.'}));
  const grupos={};for(const f of pend){(grupos[f.soc]=grupos[f.soc]||[]).push(f)}
  const ordenSoc=Object.keys(grupos).sort((a,b)=>a==='grupo'?1:b==='grupo'?-1:nombreSoc(a).localeCompare(nombreSoc(b)));
  pag.append(h('h1',{class:'sec'},h('span',{class:'n',text:'02'}),'Documentos por sociedad'));
  for(const sid of ordenSoc){const L=grupos[sid].sort((a,b)=>ord[a.prioridad]-ord[b.prioridad]);
    pag.append(h('div',{class:'keep'},h('h2',{text:sid==='grupo'?'Todo el grupo':CL((socById(sid)||{}).nombre||nombreSoc(sid))}),tablaInf(['Documento','Para qué','Prioridad'],L.map(f=>[CL(f.documento),CL(f.para),{alta:'Alta',media:'Media',baja:'Baja'}[f.prioridad]||'']))))}
  const recib=ST.fal.filter(f=>f.estado==='recibido'), escPor={};for(const e of ST.esc){(escPor[e.soc]=escPor[e.soc]||[]).push(e)}
  pag.append(h('h1',{class:'sec pb'},h('span',{class:'n',text:'03'}),'Documentación ya recibida'),h('p',{text:`Ya tenemos ${ST.esc.length} escrituras y ${recib.length} documentos de la lista. Este es el detalle de cada una, para que sepáis qué no hace falta volver a enviar.`}));
  for(const sid of Object.keys(escPor).sort((a,b)=>nombreSoc(a).localeCompare(nombreSoc(b)))){
    const L=escPor[sid].slice().sort((a,b)=>(a.fecha||'9999').localeCompare(b.fecha||'9999'));
    pag.append(h('div',{class:'keep'},h('h2',{text:CL((socById(sid)||{}).nombre||nombreSoc(sid))}),tablaInf(['Fecha','Protocolo','Qué recoge','Notario'],L.map(e=>[fechaEs(e.fecha),e.protocolo||'—',CL(e.acto||e.nombre),e.notario||'—']))))}
  if(recib.length)pag.append(h('div',{class:'keep'},h('h2',{text:'Documentos de la lista ya entregados'}),tablaInf(['Documento','Sociedad','Recibido'],recib.map(f=>[CL(f.documento),nombreSoc(f.soc),fechaEs((f.fecha||'').slice(0,10))]))));
  pag.append(h('div',{class:'idea keep',text:'Toda la documentación se trata con confidencialidad y solo para este proyecto.'}));
  el.append(h('div',{class:'cierre keep'},h('b',{text:'Atalaya 360°'}),'Mapa societario · informe generado con los datos del mapa. Lo legal y lo fiscal, a validar con la asesoría.'));
  const fecha=new Date().toISOString().slice(0,10), titulo=`Mapa societario · ${GRP.corto} · Documentación pendiente y recibida (borrador ${fecha})`.replace(/[\/\\:]/g,'-');
  const est=h('span',{class:'nota'}), bDesc=h('button',{class:'btn oro'},'Descargar PDF');
  bDesc.onclick=async()=>{est.textContent='Generando el PDF…';try{const blob=await pdfDeInforme(el,titulo);await window.A360.descargas.save({filename:titulo+'.pdf',data:blob});est.textContent='Descargado.'}catch(e){est.textContent='No se ha podido: '+(e.message||e.code)}};
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Documento para la familia'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Documentación del proyecto'}),h('p',{class:'nota',text:'Lo que falta y lo que ya se ha recibido. Borrador para revisar: nada sale de Atalaya hasta que usted lo descargue y lo envíe.'}),h('div',{class:'fila',style:'margin:8px 0'},bDesc,est),h('div',{style:'background:var(--surface2);padding:16px;overflow:auto;max-height:70vh'},h('div',{style:'margin:0 auto;width:794px;box-shadow:0 6px 30px #0004'},el))));
  $('#dlg').showModal();
}

/* ---------- inspección tributaria ---------- */
const CALIF={prioridad:['A revisar con prioridad','var(--t2)'],revisar:['A revisar','var(--t3)'],ordenado:['Ordenar sin prisa','var(--t5)']};
function pintarTributaria(){
  const L=(ST.trib||[]).slice().sort((a,b)=>(a.estado==='resuelto')-(b.estado==='resuelto')||(a.dias||999)-(b.dias||999));
  const ab=L.filter(t=>t.estado!=='resuelto');
  $('#tribKpis').replaceChildren(...[[String(ab.length),'puntos abiertos'],[String(ab.filter(t=>t.calificacion==='prioridad').length),'a revisar con prioridad'],[ab.length?(ab[0].plazo):'—','el plazo más corto'],[String(L.filter(t=>t.estado==='resuelto').length),'resueltos']].map(([v,t])=>h('div',{class:'kpi claro'},h('b',{text:v,style:'color:var(--ink);font-size:22px'}),h('span',{text:t}))));
  $('#tribLista').replaceChildren(...(L.length?L.map(t=>{const [lab,col]=CALIF[t.calificacion]||CALIF.revisar;
    const sel=h('select',{'aria-label':'Estado'},['pendiente','en marcha','resuelto'].map(o=>h('option',{value:o,selected:t.estado===o,text:o})));
    sel.onchange=async()=>{if(!db)return;try{await db.doc('tributaria/'+t.id).update({estado:sel.value});await log(`Inspección tributaria «${t.titulo}»: ${sel.value}`)}catch(e){toast('No se ha podido guardar')}};
    return h('div',{class:'trib',style:t.estado==='resuelto'?'opacity:.6':''},
      h('div',{},h('div',{class:'fila'},h('span',{class:'chip',style:`background:${col};color:#fff`,text:lab}),h('span',{class:'chip neutro',text:'Plazo: '+t.plazo}),h('span',{class:'nota',text:(t.socs||[]).map(nombreSoc).join(' · ')})),
        h('h3',{style:'margin:10px 0 0;font-size:16px;letter-spacing:0;text-transform:none;color:var(--ink)',text:t.titulo}),
        h('dl',{},h('dt',{text:'Qué hay'}),h('dd',{text:t.situacion}),h('dt',{text:'Por qué conviene revisarlo'}),h('dd',{text:t.porque}),h('dt',{text:'Cómo se resuelve'}),h('dd',{text:t.solucion}),h('dt',{text:'Norma'}),h('dd',{text:t.norma}),(t.documentos||[]).length?h('dt',{text:'Documentos'}):null,(t.documentos||[]).length?h('dd',{text:t.documentos.join(' · ')}):null)),
      h('div',{},h('span',{class:'nota',text:'Estado'}),sel))}):[h('div',{class:'vacio',text:'Sin puntos de revisión.'})]));
}

/* ---------- estrategias: situación actual frente a estrategia aplicada ---------- */
const SUP_DEF={dividendo:100000,irpf:23,interes:4,compensable:60};
function supE(){return Object.assign({},SUP_DEF,ST.cfgEst||{})}
const nf=(v,suf)=>v==null||isNaN(v)?'—':(Math.round(v*100)/100).toLocaleString('es-ES',{maximumFractionDigits:2})+(suf||'');
function clon(x){return JSON.parse(JSON.stringify(x))}
function moverA(S,socId,filtro,destino){const c=S.find(x=>x.id===socId);if(!c)return S;let p=0;c.socios=c.socios.filter(s=>{if(filtro(s)){p+=(+s.pct||0);return false}return true});
  let d=c.socios.find(s=>s.ref===destino);if(!d){d={nombre:nombreSoc(destino),pct:0,ref:destino,tipo:'grupo'};c.socios.push(d)}d.pct=(+d.pct||0)+p;return S}
function isGrupoAnual(S){const con=S.filter(c=>c.documentada&&ultima(c.id));if(!con.length)return null;const g=grupoFiscal(S,GRP.dom,75).dentro;g.add(GRP.dom);
  let ind=0,base=0,cifra=0,fuera=0;for(const c of con){const u=ultima(c.id),q=cuotaIS(u.resultado_antes_impuestos,u.cifra_negocios,c.patrimonial,u.ejercicio,u.bins||0).cuota;ind+=q;if(g.has(c.id)){base+=(u.resultado_antes_impuestos||0);cifra+=(u.cifra_negocios||0)}else fuera+=q}
  const ano=Math.max(...con.map(c=>ultima(c.id).ejercicio));return {ind,grupo:cuotaIS(base,cifra,false,ano,0).cuota+fuera}}
function cuadroEstrategia(id){
  if(GRP.cuadrosLibres){const e=(ST.est||[]).find(x=>x.id===id)||{};return {filas:(e.cuadro||[]).map(r=>({ind:r.indicador,act:r.hoy,est:r.con,dif:r.dif||'',nota:r.nota||''})),ahorro:+e.ahorro||0,liquidez:+e.liquidez||0,proteccion:+e.proteccion||0}}
  return {filas:[]};
}
function pintarEstrategias(){
  const res=(ST.est||[]).map(e=>({e,c:cuadroEstrategia(e.id)}));
  const ahorro=res.reduce((a,x)=>a+(x.c.ahorro||0),0), liq=res.reduce((a,x)=>a+(x.c.liquidez||0),0), prot=res.reduce((a,x)=>a+(x.c.proteccion||0),0);
  const cerr=ST.rie.filter(r=>r.estado!=='resuelto').length;
  const sp=supE();
  const inp=(k,l,suf)=>h('label',{},l,h('input',{type:'number',value:sp[k],step:'any',onchange:async e=>{const v=+e.target.value;ST.cfgEst=Object.assign({},ST.cfgEst||{},{[k]:v});pintarEstrategias();try{if(db)await db.doc('config/estrategia').set(Object.assign({},supE()))}catch(er){}}}),suf?h('span',{class:'nota',text:suf}):null);
  $('#estCabecera').replaceChildren(
    h('div',{class:'kpis',style:'margin:0 0 12px'},[[eur(ahorro),'ahorro fiscal anual cuantificable'],[eur(liq),'liquidez que se adelanta (IVA)'],[eur(prot),'exposición fiscal que se cubre'],[String(cerr),'riesgos abiertos que trabajan las estrategias']].map(([v,t])=>h('div',{class:'kpi claro'},h('b',{text:v,style:'color:var(--ink);font-size:24px'}),h('span',{text:t})))),
    h('details',{class:'caja',style:'margin-bottom:12px'},h('summary',{style:'cursor:pointer;font-weight:600',text:'Supuestos de cálculo'}),h('div',{class:'form-g',style:'grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin-top:8px'},inp('dividendo','Dividendo anual que sube a la familia (€)'),inp('irpf','Tipo medio del IRPF del ahorro (%)'),inp('interes','Interés de mercado de los préstamos (%)'),inp('compensable','IVA compensable si no hay datos (%)')),h('p',{class:'nota',text:'Las cifras dependen de estos supuestos y de las cuentas cargadas. Orientativas, a validar con la asesoría.'})),
    ...(ST.estAct?[h('p',{class:'nota',text:'Última actualización: '+ST.estAct})]:[]));
  $('#listaEstr').replaceChildren(...res.map(({e,c})=>h('details',{class:'caja'},
    h('summary',{style:'cursor:pointer'},h('b',{style:'font-size:15.5px',text:e.titulo}),' ',h('span',{class:'chip neutro',text:e.objetivo}),c.ahorro?h('span',{class:'chip verde',style:'margin-left:6px',text:'Ahorro '+eur(c.ahorro)+'/año'}):null,c.liquidez?h('span',{class:'chip verde',style:'margin-left:6px',text:'Liquidez '+eur(c.liquidez)}):null,c.proteccion?h('span',{class:'chip verde',style:'margin-left:6px',text:'Cubre '+eur(c.proteccion)}):null),
    h('p',{text:e.que}),
    h('h3',{text:'Cuadro de mando: hoy frente a la estrategia aplicada'}),
    h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},['Indicador','Situación actual','Con la estrategia','Diferencia'].map((t,i)=>h('th',{class:i?'num':'',text:t})))),h('tbody',{},c.filas.map(f=>h('tr',{},h('td',{},h('span',{text:f.ind}),f.nota?h('div',{class:'nota',text:f.nota}):null),h('td',{class:'num',text:f.act}),h('td',{class:'num',text:f.est}),h('td',{class:'num '+(/^-/.test(f.dif||'')?'sube':''),text:f.dif||''})))))),
    h('div',{class:'bloque'},h('b',{text:'Cómo está hoy en '+GRP.corto}),h('div',{text:e.hoy})),h('div',{class:'bloque'},h('b',{text:'Requisitos'}),h('ul',{},(e.requisitos||[]).map(x=>h('li',{text:x})))),
    h('div',{class:'bloque'},h('b',{text:'Pasos'}),h('ol',{},(e.pasos||[]).map(x=>h('li',{text:x})))),h('div',{class:'bloque'},h('b',{text:'Ojo'}),h('div',{text:e.ojo})))));
}
async function actualizarEstrategias(){
  const est=h('div',{class:'respuesta',text:'Recalculando con los datos actuales del mapa…'}), zona=h('div');
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Marco legal y estrategias'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Actualizar con el mapa y la documentación'}),est,zona));
  $('#dlg').showModal();
  const resumen=(ST.est||[]).map(e=>({id:e.id,titulo:e.titulo,cuadro:cuadroEstrategia(e.id).filas}));
  const fecha=new Date().toISOString();
  try{if(db){await db.collection('estrategias_hist').add({fecha,resumen});await db.doc('config/estrategia').set(Object.assign({},supE(),{actualizado:fecha}))}await log('Estrategias recalculadas con el mapa')}catch(e){}
  ST.estAct=fecha.slice(0,16).replace('T',' ');pintarEstrategias();
  est.textContent='Cuadros recalculados con las sociedades, socios, cuentas, inmuebles, riesgos y documentos recibidos de hoy.';
  if(!sample){zona.replaceChildren(h('p',{class:'nota',text:SIN_IA}));return}
  const b=h('button',{class:'btn pri'},'Revisar también los textos con IA');zona.replaceChildren(h('p',{class:'nota',text:'La IA puede revisar cómo está hoy cada estrategia con la documentación nueva y proponer estrategias que falten. Usted aprueba los cambios.'}),b);
  b.onclick=async()=>{b.disabled=true;est.textContent='La IA está revisando las estrategias…';
    try{const ctx={estrategias:ST.est,cuadros:resumen,sociedades:ST.soc.filter(c=>c.documentada).map(c=>({id:c.id,nombre:c.nombre,socios:c.socios,capital:c.capital})),cuentas:ST.cue||[],inmuebles:ST.inm||[],riesgos_abiertos:ST.rie.filter(r=>r.estado!=='resuelto').map(r=>({titulo:r.titulo,soc:r.soc,peso:pesoR(r)})),documentos_recibidos:ST.fal.filter(f=>f.estado==='recibido').map(f=>f.documento),tributaria:ST.trib||[],normas:(ST.nor||[]).map(n=>n.norma)};
      const r=await sample.json(`Eres asesor de empresa familiar en España (derecho mercantil y fiscal). Con estos datos actualizados de ${GRP.nombre}, revisa las estrategias de protección y ahorro. Devuelve SOLO JSON: {"actualizaciones":[{"id":"e1","hoy":"cómo está hoy, en dos frases, con los datos nuevos"}],"nuevas":[{"titulo":"","objetivo":"Protección|Ahorro fiscal|Liquidez","que":"","requisitos":[""],"hoy":"","pasos":[""],"ojo":""}]}. Solo propone estrategias nuevas si los datos lo justifican y son legales. Castellano claro, sin alarmismo; lo fiscal, a validar con la asesoría.\n\nDATOS:\n${JSON.stringify(ctx)}`,{modelTier:'complex'});
      const act=(r&&r.actualizaciones||[]).filter(x=>x&&x.id&&x.hoy), nue=(r&&r.nuevas||[]).filter(x=>x&&x.titulo);
      est.textContent=`La IA propone ${act.length} actualizaciones y ${nue.length} estrategias nuevas. Revise y aplique lo que quiera.`;
      const selA=new Set(act.map(x=>x.id)),selN=new Set(nue.map((x,i)=>i));
      const chk=(set,k)=>h('input',{type:'checkbox',checked:true,onchange:e=>{e.target.checked?set.add(k):set.delete(k)}});
      const bAp=h('button',{class:'btn oro'},'Aplicar lo marcado');
      bAp.onclick=async()=>{if(!db)return;bAp.disabled=true;try{for(const x of act.filter(x=>selA.has(x.id)))await db.doc('estrategias/'+x.id).update({hoy:x.hoy});for(const [i,x] of nue.entries()){if(!selN.has(i))continue;const id='e'+Date.now().toString(36)+i;await db.doc('estrategias/'+id).set(Object.assign({id},x))}await log('Estrategias revisadas con IA');toast('Estrategias actualizadas');$('#dlg').close()}catch(e){toast('No se ha podido aplicar: '+(e.message||e.code));bAp.disabled=false}};
      zona.replaceChildren(h('h3',{text:'Cómo está hoy cada estrategia'}),h('div',{class:'lista'},act.map(x=>h('label',{class:'accion'},h('span',{},chk(selA,x.id),' ',h('b',{text:((ST.est||[]).find(e=>e.id===x.id)||{}).titulo||x.id}),h('br'),h('span',{class:'nota',text:x.hoy}))))),
        h('h3',{text:'Estrategias nuevas'}),nue.length?h('div',{class:'lista'},nue.map((x,i)=>h('label',{class:'accion'},h('span',{},chk(selN,i),' ',h('b',{text:x.titulo+' · '+(x.objetivo||'')}),h('br'),h('span',{class:'nota',text:x.que}))))):h('p',{class:'nota',text:'Ninguna nueva.'}),h('div',{class:'fila',style:'margin-top:10px'},bAp));
    }catch(e){est.textContent='No se ha podido revisar: '+(e.message||e.code);b.disabled=false}};
}

const ACTA_CSS=`
.acta-doc{width:794px;background:#fff;color:#1d1f24;font:13px/1.6 Georgia,'Times New Roman',serif;padding:56px 64px;margin:0 auto;outline:none}
.acta-doc .ad-cab{display:flex;flex-direction:column;align-items:center;text-align:center;font:11px/1.5 'Libre Franklin',system-ui,sans-serif;color:#555;border-bottom:1px solid #bbb;padding-bottom:10px;margin-bottom:18px}
.acta-doc .ad-cab b{font:700 13px 'Libre Franklin',system-ui,sans-serif;color:#1d1f24;letter-spacing:.06em}
.acta-doc h1{font:700 15px 'Libre Franklin',system-ui,sans-serif;text-align:center;letter-spacing:.04em;margin:8px 0 18px}
.acta-doc h2{font:700 12px 'Libre Franklin',system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;margin:20px 0 8px;color:#1d1f24}
.acta-doc h3{font:700 13px Georgia,serif;margin:14px 0 4px;color:#1d1f24;text-transform:none;letter-spacing:0}
.acta-doc p{margin:0 0 8px;text-align:justify}.acta-doc p.vot{font-style:italic;color:#333}.acta-doc p.nota-ad{font-size:11.5px;color:#555}
.acta-doc ol,.acta-doc ul{margin:0 0 8px 22px;padding:0}
.acta-doc .ad-tab{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:12px}.acta-doc .ad-tab td{border:1px solid #bbb;padding:5px 8px;vertical-align:top}.acta-doc .ad-tab td.n{text-align:right;white-space:nowrap}
.acta-doc .ad-firmas{display:flex;gap:40px;justify-content:space-around;margin-top:50px;page-break-inside:avoid}.acta-doc .ad-firmas>div{display:flex;flex-direction:column;align-items:center;min-width:220px;font-size:12px}.acta-doc .ad-firmas .linea{width:220px;border-bottom:1px solid #333;height:60px;margin-bottom:6px}
.acta-doc .ad-despues{margin-top:28px;padding:10px 12px;border:1px dashed #b98a1b;background:#fbf6e9;font:12px/1.5 'Libre Franklin',system-ui,sans-serif;color:#6b5312}
`;
try{document.head.append(Object.assign(document.createElement('style'),{textContent:ACTA_CSS}))}catch(e){}
/* ---------- generador de actas ---------- */

const URL_FIRMA='https://valide.redsara.es/valide/firmar/ejecutar.html',URL_VALIDAR='https://valide.redsara.es/valide/validarFirma/ejecutar.html',URL_AUTOFIRMA='https://firmaelectronica.gob.es/Home/Descargas.html';
const hoyISO=()=>new Date().toISOString().slice(0,10);
const fLarga=iso=>{try{return new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'})}catch(e){return iso}};
const eurT=n=>(+n||0).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' euros';
const lineas=t=>String(t||'').split('\n').map(x=>x.trim()).filter(Boolean);
/* Cada plantilla: órgano, riesgos que cierra, finalidad, campos y acuerdos. Ninguna acta se antedata: se fecha el día real y lo anterior se ratifica con efectos desde su fecha. */
/* ---------- actas: datos de la sociedad activa (salen del mapa, que manda la escritura) ---------- */
let SOCX={id:null,nombre:'[SOCIEDAD]',cif:'[CIF]',domicilio:'[domicilio social]',registro:'[datos registrales]',capital:'[capital social]',totalPart:'',socias:[{id:'s1',nombre:'[Socio 1]',corto:'Socio 1',pct:100,part:''}],admin:'[administrador]',adminCargo:'administrador único'};
const slug=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,30)||'x';
function socxDe(c){
  if(!c)return SOCX;
  const part=+c.participaciones||null, nom=+c.nominal||null;
  const socs=(c.socios||[]).filter(s=>s.tipo!=='sin_papel').map((s,i)=>({id:s.ref||slug(s.nombre)||('s'+i),nombre:s.nombre,corto:String(s.nombre||'').replace(/^(don|doña|d\.|dña\.)\s+/i,'').split(/[ ,]/)[0]||('Socio '+(i+1)),pct:+s.pct||0,part:s.part?(+s.part).toLocaleString('es-ES')+' participaciones':(s.numeracion||'')}));
  return {id:c.id,nombre:String(c.nombre||'').toUpperCase(),cif:c.cif||'[CIF]',domicilio:c.domicilio||'[domicilio social]',registro:c.registro||'[datos registrales]',
    capital:c.capital?`${eurT(c.capital)}${part?`, dividido en ${part.toLocaleString('es-ES')} participaciones${nom?' de '+eurT(nom)+' de valor nominal cada una':''}`:''}`:'[capital social]',
    totalPart:part?part.toLocaleString('es-ES')+' participaciones':'',
    socias:socs.length?socs:[{id:'s1',nombre:'[Socio]',corto:'Socio',pct:100,part:''}],
    admin:c.admin||'[administrador]',adminCargo:c.admin_cargo||'administrador único'};
}
// Riesgos abiertos de la sociedad activa que tocan los temas de una plantilla (por su campo «tema» o por palabras)
const TEMAS={cuentas:/cuenta|dep[oó]sito|reserva legal|aplicaci[oó]n del resultado|junta ordinaria/i,vinculadas:/vinculad|conflicto|pr[eé]stamo.*socio|cuenta con socios|lealtad/i,
  retribucion:/retribu|sueldo|n[oó]mina del administrador|cargo gratuito/i,administracion:/administrador|cargo|nombramiento|cese|poder/i,caja:/caja|efectivo|cobro|pago en met[aá]lico/i,
  gastos:/gasto|dieta|veh[ií]culo|kilometr/i,libros:/libro|legaliz|registro de socios|acta/i,domicilio:/domicilio/i,transmision:/transmisi|compraventa de participaciones|titularidad|socio externo/i};
function riesgosTema(t){return ST.rie.filter(r=>r.soc===SOCX.id&&(r.tema===t||(!r.tema&&TEMAS[t]&&TEMAS[t].test((r.titulo||'')+' '+(r.que||''))))).map(r=>r.id)}
const selSocios=()=>SOCX.socias.map(s=>[s.id,s.corto]);
/* Catálogo común de actas para sociedades limitadas. Ninguna acta se antedata: se fecha el día real y lo anterior se ratifica con efectos desde su fecha. */
const PLANT=[
 {id:'cuentas',titulo:'Junta ordinaria: cuentas anuales, aplicación del resultado y depósito',organo:'junta',tipoJunta:'ordinaria',tema:'cuentas',get riesgos(){return riesgosTema('cuentas')},fin:'Cumplimiento y ahorro',base:'Arts. 164, 253, 272–274 y 279 LSC; arts. 25 y 105 LIS',docs:[],
  get campos(){return [['ej','Ejercicio','num',String(new Date().getFullYear()-1)],['res','Resultado del ejercicio (€)','num',''],['legal','Dotación a reserva legal (€)','num','0'],['capit','Reserva de capitalización (€)','num','0'],['divid','Dividendo (€)','num','0']]},
  orden:v=>[`Examen y, en su caso, aprobación de las cuentas anuales del ejercicio ${v.ej}.`,'Aplicación del resultado.','Aprobación de la gestión social.','Depósito de las cuentas y declaración de titularidad real.'],
  acuerdos:v=>{const r=+v.res||0,l=+v.legal||0,c=+v.capit||0,d=+v.divid||0,rem=r-l-c-d,tit=SOCX.socias.filter(s=>s.pct>=25);
    return [{t:'Aprobación de las cuentas',x:`Se aprueban las cuentas anuales del ejercicio ${v.ej}, formuladas por el órgano de administración, con un resultado de ${eurT(r)}.`,vot:'Aprobado por unanimidad.'},
      {t:'Aplicación del resultado',x:r>0?`Se aplica así: reserva legal, ${eurT(l)} (art. 274 LSC); reserva de capitalización, indisponible durante cinco años (art. 25 LIS), ${eurT(c)}; dividendo, ${eurT(d)}; reservas voluntarias, ${eurT(rem)}.`:`Se aplica el resultado negativo a resultados negativos de ejercicios anteriores, para su compensación con beneficios futuros.`,vot:'Aprobado por unanimidad.'},
      {t:'Gestión social',x:'Se aprueba la gestión del órgano de administración durante el ejercicio.',vot:'Aprobado; el administrador que sea socio se abstiene en lo que a él se refiere.'},
      {t:'Depósito y titularidad real',x:`Se faculta al órgano de administración para depositar las cuentas en el Registro Mercantil en el mes siguiente a su aprobación (art. 279 LSC), con la declaración de titularidad real${tit.length?': '+tit.map(s=>`${s.nombre} (${s.pct.toLocaleString('es-ES')} %)`).join(', '):' que corresponda'}.`,vot:'Aprobado por unanimidad.'}]},
  despues:['Depositar las cuentas en el Registro Mercantil en un mes','Reflejar las reservas en el balance','Comprobar con la asesoría la reserva de capitalización en el modelo 200']},
 {id:'vinculadas',titulo:'Dispensa y ratificación de operaciones con personas vinculadas',organo:'junta',tema:'vinculadas',get riesgos(){return riesgosTema('vinculadas')},fin:'Protección',base:'Arts. 190 y 228–231 LSC; art. 18 LIS',docs:[],
  get campos(){return [['ops','Operaciones a dispensar (una por línea)','area',''],['mercado','Cómo se acredita el valor de mercado','text','con referencia a precios de mercado de operaciones comparables, que quedan unidas al expediente']]},
  orden:v=>['Dispensa, conforme a los artículos 230 y 231 de la Ley de Sociedades de Capital, de operaciones realizadas con personas vinculadas y ratificación de su formalización.','Medidas para las operaciones vinculadas futuras.'],
  acuerdos:v=>[...(lineas(v.ops).length?lineas(v.ops):['[describir la operación]']).map(op=>({t:`Dispensa y ratificación: ${op}`,x:`La junta, informada de que la otra parte de la operación es persona vinculada (art. 231 LSC), y valorada ${v.mercado}, acuerda dispensarla conforme al art. 230.2 LSC y ratificarla con efectos desde su fecha.`,vot:'Aprobado. El socio afectado se abstiene (art. 190 LSC).'})),
    {t:'Medidas para el futuro',x:'Toda operación entre la sociedad y sus socios, sus administradores o personas vinculadas a ellos se someterá a la junta antes de realizarse, se documentará por escrito a valor de mercado (art. 18 LIS) y se incluirá, cuando proceda, en la declaración informativa de operaciones vinculadas.',vot:'Aprobado por unanimidad.'}],
  despues:['Unir al expediente los soportes del valor de mercado','Revisar con la asesoría si procede el modelo 232']},
 {id:'retribucion',titulo:'Retribución del cargo de administrador',organo:'junta',tema:'retribucion',get riesgos(){return riesgosTema('retribucion')},fin:'Ahorro y protección',base:'Arts. 217–220 y 285–290 LSC; art. 15.e LIS',docs:[],
  get campos(){return [['art','Artículo de los estatutos que se modifica','text','[artículo]'],['importe','Importe máximo anual (€)','num','']]},
  orden:v=>[`Modificación del ${v.art} de los estatutos: retribución del cargo de administrador.`,'Fijación del importe máximo anual de la retribución.'],
  acuerdos:v=>[{t:'Modificación estatutaria',x:`Se modifica el ${v.art} de los estatutos, que queda redactado así: «El cargo de administrador será retribuido. La retribución consistirá en una asignación fija en metálico. El importe máximo anual de la remuneración del conjunto de los administradores lo aprobará la junta general y permanecerá vigente mientras no se apruebe su modificación».`,vot:'Aprobado por unanimidad.'},
    {t:'Importe máximo anual',x:`Se fija un importe máximo anual de ${v.importe?eurT(v.importe):'[importe]'} para el conjunto de los administradores, con efectos desde la inscripción de la modificación estatutaria. No tiene efectos retroactivos.`,vot:'Aprobado; el administrador que sea socio se abstiene.'},
    {t:'Elevación a público',x:'Se faculta al órgano de administración para elevar a público estos acuerdos e inscribirlos en el Registro Mercantil.',vot:'Aprobado por unanimidad.'}],
  despues:['Elevar a escritura pública la modificación estatutaria','Inscribir en el Registro Mercantil','Desde la inscripción, retribución con retención']},
 {id:'administracion',titulo:'Cese y nombramiento de administrador',organo:'junta',tema:'administracion',get riesgos(){return riesgosTema('administracion')},fin:'Protección',base:'Arts. 214–215 y 223 LSC; arts. 94 y 192 RRM',docs:[],
  get campos(){return [['cesa','Administrador que cesa (si lo hay)','text',''],['nombra','Persona que se nombra','text',''],['cargo','Cargo','text','administrador único'],['plazo','Plazo','text','por tiempo indefinido']]},
  orden:v=>[...(v.cesa?[`Cese de ${v.cesa} como administrador.`]:[]),`Nombramiento de ${v.nombra||'[persona]'} como ${v.cargo}.`],
  acuerdos:v=>[...(v.cesa?[{t:'Cese',x:`Se acuerda el cese de ${v.cesa} en su cargo, agradeciéndole los servicios prestados.`,vot:'Aprobado por unanimidad.'}]:[]),
    {t:'Nombramiento',x:`Se nombra ${v.cargo} a ${v.nombra||'[persona]'}, ${v.plazo}, quien, presente, acepta el cargo y declara no estar incurso en ninguna prohibición o incompatibilidad legal.`,vot:'Aprobado por unanimidad.'},
    {t:'Inscripción',x:'Se faculta a la persona nombrada para elevar a público estos acuerdos e inscribirlos en el Registro Mercantil.',vot:'Aprobado por unanimidad.'}],
  despues:['Elevar a escritura e inscribir en el Registro Mercantil','Actualizar firmas en bancos y en Hacienda']},
 {id:'caja',titulo:'Arqueo de caja y política de cobros y pagos',organo:'admin',tema:'caja',get riesgos(){return riesgosTema('caja')},fin:'Protección',base:'Art. 7 de la Ley 7/2012 (límite de pagos en efectivo); arts. 25 y 29 CCom',docs:[],
  get campos(){return [['fecha','Fecha del arqueo','date',''],['contado','Saldo contado (€)','num',''],['contable','Saldo contable (€)','num',''],['fija','Caja fija máxima (€)','num','300']]},
  orden:v=>[],
  acuerdos:v=>{const dif=(+v.contado||0)-(+v.contable||0);return [{t:'Arqueo de caja',x:`Se practica el arqueo de caja a ${v.fecha?fLarga(v.fecha):'[fecha]'}: saldo contado ${v.contado?eurT(v.contado):'[importe]'}, saldo contable ${v.contable?eurT(v.contable):'[importe]'}${v.contado&&v.contable?', diferencia '+eurT(dif):''}. Las diferencias se analizarán con la asesoría.`},
    {t:'Política de cobros y pagos',x:`Desde hoy, los cobros de clientes se harán por transferencia o domiciliación. No se aceptarán ni harán pagos en efectivo de 1.000 euros o más con empresarios o profesionales. El efectivo que exceda de una caja fija de ${eurT(v.fija)} se ingresará en el banco.`}]},
  despues:['Ingresar en el banco el exceso de caja','Pasar el acta de arqueo a la asesoría']},
 {id:'gastos',titulo:'Política de gastos, dietas y uso de vehículos',organo:'junta',tema:'gastos',get riesgos(){return riesgosTema('gastos')},fin:'Ahorro y protección',base:'Art. 15 LIS; art. 9 RIRPF',docs:[],
  get campos(){return [['km','Importe por kilómetro (€)','num','0.26'],['limite','Gasto que requiere autorización previa (€)','num','300']]},
  orden:v=>['Aprobación de la política de gastos, dietas y vehículos.'],
  acuerdos:v=>[{t:'Principios',x:'Solo se pagan gastos necesarios para la actividad, razonables y justificados con factura completa a nombre de la sociedad, indicando el motivo y, en comidas, los asistentes y el cliente o proyecto.',vot:'Aprobado por unanimidad.'},
    {t:'Dietas y desplazamientos',x:`Las dietas siguen los límites exentos del art. 9 del Reglamento del IRPF. El kilometraje con vehículo particular se abona a ${(+v.km).toLocaleString('es-ES')} euros por kilómetro, con un registro de fecha, trayecto, kilómetros y motivo.`,vot:'Aprobado por unanimidad.'},
    {t:'Autorización',x:`Los gastos de más de ${eurT(v.limite)} necesitan autorización previa del órgano de administración.`,vot:'Aprobado por unanimidad.'}],
  despues:['Repartir la política al equipo','Crear el registro de kilómetros y de uso de vehículos']},
 {id:'libros',titulo:'Libros obligatorios y expediente ante inspección',organo:'admin',tema:'libros',get riesgos(){return riesgosTema('libros')},fin:'Protección',base:'Arts. 25–27 y 30 CCom; art. 104 LSC',docs:[],
  get campos(){return [['resp','Responsable del expediente','text','El órgano de administración']]},
  orden:v=>[],
  acuerdos:v=>[{t:'Libro registro de socios',x:'Se completa el libro registro de socios con todas las anotaciones que resultan de las escrituras incorporadas al mapa, en orden de fecha.'},
    {t:'Libro de actas y legalización',x:'Se trasladan al libro de actas las juntas y decisiones pendientes y se legalizan telemáticamente los libros de cada ejercicio en los cuatro meses siguientes a su cierre.'},
    {t:'Expediente de inspección',x:`${v.resp} mantendrá un expediente con escrituras, actas, cuentas y depósitos, modelos presentados, contratos con personas vinculadas y sus soportes, conservado durante seis años (art. 30 CCom).`}],
  despues:['Legalizar los libros en el Registro Mercantil','Pedir una nota simple actualizada']},
 {id:'domicilio',titulo:'Traslado del domicilio social dentro del mismo término municipal',organo:'admin',tema:'domicilio',get riesgos(){return riesgosTema('domicilio')},fin:'Cumplimiento',base:'Art. 285.2 LSC',docs:[],
  get campos(){return [['nuevo','Nuevo domicilio','text','']]},
  orden:v=>[],
  acuerdos:v=>[{t:'Traslado del domicilio',x:`Se traslada el domicilio social a ${v.nuevo||'[nuevo domicilio]'}, dentro del mismo término municipal, modificando el artículo de los estatutos que lo recoge, conforme al art. 285.2 LSC.`},{t:'Inscripción',x:'Se elevará a público y se inscribirá en el Registro Mercantil; se comunicará el cambio a Hacienda (modelo 036).'}],
  despues:['Elevar a escritura e inscribir','Presentar el modelo 036']},
 {id:'transmision',titulo:'Toma de razón de una transmisión de participaciones',organo:'admin',tema:'transmision',get riesgos(){return riesgosTema('transmision')},fin:'Protección',base:'Arts. 104–108 LSC',docs:[],
  get campos(){return [['detalle','Transmisión (quién transmite, a quién, cuántas participaciones y escritura)','area','']]},
  orden:v=>[],
  acuerdos:v=>[{t:'Toma de razón',x:`El órgano de administración toma razón de la siguiente transmisión: ${lineas(v.detalle).join('; ')||'[detalle]'}, comprobado que se ha seguido el régimen de transmisión de los estatutos.`},{t:'Libro registro de socios',x:'Se inscribe la transmisión en el libro registro de socios (art. 104 LSC) y se actualiza la declaración de titularidad real si cambia.'}],
  despues:['Anotar en el libro registro de socios','Actualizar el mapa societario con la escritura']}
];


/* Chat «Explícamelo fácil»: qué se firma y qué consecuencias tiene, antes de aprobar */
function chatActa(getTexto,titulo){
  const log=h('div',{class:'chat-log',role:'log','aria-live':'polite'}),ta=h('textarea',{rows:2,placeholder:'Escriba su pregunta sobre esta acta…','aria-label':'Pregunta sobre el acta'}),bE=h('button',{class:'btn oro'},'Preguntar');
  const hist=[];let ocupado=false;
  const msg=(quien,t)=>{const m=h('div',{class:'chat-msg '+quien,text:t});log.append(m);log.scrollTop=log.scrollHeight;return m};
  const SYS=()=>`Eres el asistente del Mapa societario de Atalaya 360° y explicas un acta societaria de ${SOCX.nombre} a sus socios, que no son juristas.
Reglas: castellano de España, frases cortas, sin tecnicismos (si usas uno, explícalo entre paréntesis); di qué se firma, por qué conviene, qué obliga a hacer después, qué pasa si no se firma y qué riesgos tiene para cada persona; usa ejemplos sencillos; no inventes nada que no esté en el acta o en el contexto; si algo depende de la asesoría o del notario, dilo; no des el visto bueno por la asesoría. Máximo 180 palabras salvo que pidan más.
ACTA «${titulo}»:
${getTexto()}
DOCUMENTACIÓN DE LA SOCIEDAD (manda sobre lo demás):
${docsTexto()}
RIESGOS QUE CIERRA: ${JSON.stringify((ACT.pl?ACT.pl.riesgos:[]).map(id=>ST.rie.find(r=>r.id===id)).filter(Boolean).map(r=>r.titulo))}`;
  async function preguntar(q){q=String(q||'').trim();if(!q||ocupado)return;if(!sample){msg('sys',SIN_IA);return}
    ocupado=true;bE.disabled=true;msg('yo',q);hist.push({role:'user',content:q});const m=msg('ia','Pensando…');
    try{const msgs=hist.map((x,i)=>i===0?{role:'user',content:SYS()+'\n\nPREGUNTA: '+x.content}:x);
      const r=await sample(msgs,{cache:false,onText:({text})=>{m.textContent=text;log.scrollTop=log.scrollHeight}});
      m.textContent=r.text;hist.push({role:'assistant',content:r.text})}
    catch(e){m.textContent='No he podido responder: '+(e.message||e.code);hist.pop()}
    finally{ocupado=false;bE.disabled=false}}
  bE.onclick=()=>{const q=ta.value;ta.value='';preguntar(q)};
  ta.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();bE.click()}};
  const chips=['¿Qué se firma, en pocas palabras?','¿Qué consecuencias tiene para cada socio?','¿Qué pasa si no se firma?','¿Qué hay que hacer después de firmar?','¿Qué riesgos tiene?'].map(t=>h('button',{class:'chip-q',type:'button',onclick:()=>preguntar(t)},t));
  return h('div',{class:'chat-acta'},h('div',{class:'eyebrow',text:'Explicación sencilla'}),h('p',{class:'nota',text:'Pregunte antes de aprobar. La respuesta, en lenguaje sencillo y a partir del texto del acta, no sustituye a la asesoría.'}),h('div',{class:'fila',style:'flex-wrap:wrap;gap:6px'},chips),log,h('div',{class:'chat-in'},ta,bE))}
const txtDe=el=>{try{const c=el.cloneNode(true);const d=c.querySelector('.ad-despues');return (c.innerText||c.textContent||'').replace(/\n{3,}/g,'\n\n').slice(0,14000)+(d?'\n'+d.textContent:'')}catch(e){return ''}};
/* Aplicaciones de firma digital */
const APPS_FIRMA=[
 ['VALIDE · firmar en la web','https://valide.redsara.es/valide/firmar/ejecutar.html','Del Gobierno de España. Se firma el PDF desde el navegador con el certificado o el DNIe. Gratuito.',true],
 ['AutoFirma · en el ordenador','https://firmaelectronica.gob.es/Home/Descargas.html','Aplicación oficial para Mac y Windows. Se instala una vez y se firma el PDF con el certificado (PAdES).',false],
 ['Cliente @firma móvil · en el móvil','https://firmaelectronica.gob.es/Home/Descargas.html','Para firmar desde el teléfono con el certificado instalado en el móvil.',false],
 ['Comprobar una firma','https://valide.redsara.es/valide/validarFirma/ejecutar.html','Se sube el PDF firmado y dice quién lo ha firmado y si la firma es válida.',false],
 ['Pedir el certificado de la FNMT','https://www.sede.fnmt.gob.es/certificados/persona-fisica','Si algún socio aún no tiene certificado electrónico.',false]];
function bloqueAppsFirma(){return h('div',{class:'apps-firma'},APPS_FIRMA.map(([n,u,d,pri])=>h('a',{class:'app-firma'+(pri?' pri':''),href:u,target:'_blank',rel:'noopener'},h('b',{text:n+' ↗'}),h('span',{text:d}))))}

/* Toda acta se redacta y se revisa con TODAS las escrituras, actas y contratos de la sociedad: mandan los documentos */
const ordFecha=f=>{const m=String(f||'').match(/(\d{2})\/(\d{2})\/(\d{4})/);return m?m[3]+m[2]+m[1]:String(f||'')};
const docsSoc=()=>(ST.dso||[]).slice().sort((a,b)=>ordFecha(a.fecha).localeCompare(ordFecha(b.fecha)));
const docsTexto=()=>docsSoc().map(d=>`- ${d.fecha} · ${d.tipo}${d.ref?' '+d.ref:''}: ${d.resumen}${d.nota?' [Nota: '+d.nota+']':''}`).join('\n');
function docsDePlantilla(p){const refs=p.docs||[];return docsSoc().filter(d=>refs.some(r=>(d.ref&&d.ref===r)||(r.startsWith('acta ')&&String(d.tipo).startsWith('acta')&&String(d.fecha).startsWith(r.slice(5)))))}
function cajaDocs(p){const rel=docsDePlantilla(p),n=docsSoc().length;
  return h('details',{class:'caja docs-acta',open:rel.length>0},h('summary',{style:'cursor:pointer;font-weight:600',text:`Documentos que tiene en cuenta (${n} de la sociedad)`}),
    h('p',{class:'nota',text:'Al redactar y al revisar se leen todas las escrituras, actas y contratos de la sociedad, en orden de fecha. Estos son los que más afectan a esta acta:'}),
    rel.length?h('ul',{},rel.map(d=>h('li',{},h('b',{text:`${d.fecha} · ${d.tipo}${d.ref?' '+d.ref:''}`}),' ',h('span',{text:d.resumen}),d.nota?h('div',{class:'nota',text:d.nota}):null))):h('p',{class:'nota',text:'Ninguno en particular; se revisan todos.'}))}
async function revisarContraEscrituras(out){if(!sample){out.textContent=SIN_IA;return}out.textContent='Revisando el acta contra todas las escrituras, actas y contratos…';
  try{const r=await sample.json(`Eres abogado mercantilista. Comprueba si este borrador de acta de ${SOCX.nombre} es coherente con TODA la documentación de la sociedad. Mandan las escrituras y los documentos firmados, por orden de fecha: si una escritura posterior extinguió, modificó o sustituyó algo, el acta no puede tratarlo como vigente (por ejemplo, deudas canceladas por una dación en pago o cuentas ya aprobadas). No inventes nada.
Devuelve SOLO JSON: {"coherente":true|false,"incoherencias":[{"acuerdo":"","documento":"fecha y referencia","explicacion":"","propuesta":""}],"faltan_por_tener_en_cuenta":[""]}.
DOCUMENTACIÓN:
${docsTexto()}
BORRADOR:
${txtDe(ACT.el)}`,{modelTier:'complex'});
    const L=(r&&r.incoherencias)||[];out.replaceChildren(h('b',{text:r&&r.coherente&&!L.length?'Coherente con la documentación.':`${L.length} punto${L.length===1?'':'s'} a corregir`}),
      L.length?h('ul',{},L.map(x=>h('li',{},h('b',{text:x.acuerdo+': '}),x.explicacion+' ('+x.documento+'). ',h('i',{text:'Propuesta: '+x.propuesta})))):null,
      (r&&r.faltan_por_tener_en_cuenta||[]).length?h('div',{class:'nota',text:'También: '+r.faltan_por_tener_en_cuenta.join(' · ')}):null)}
  catch(e){out.textContent='No se ha podido revisar: '+(e.message||e.code)}}
let ACT={pl:null,val:{},el:null,id:null};
const ESTADOS_ACTA=[['borrador','Borrador'],['para firmar','Para firmar'],['firmada','Firmada'],['elevada','Elevada a público'],['inscrita','Inscrita']];
const actaFirmada=a=>['firmada','elevada','inscrita'].includes(a.estado);
const tituloActa=a=>`Acta · ${(socById(a.soc)||{}).corto||GRP.corto} · ${a.titulo} (${a.fecha})`.replace(/[\/\\:]/g,'-');
function estadoActas(){const L=(ST.act||[]).filter(a=>!a.soc||a.soc===SOCX.id).slice().sort((a,b)=>String(b.creada).localeCompare(String(a.creada)));const hechas=new Set(L.map(a=>a.plantilla));
  return {L,porGenerar:PLANT.filter(p=>!hechas.has(p.id)),pendFirma:L.filter(a=>!actaFirmada(a)),firmadas:L.filter(actaFirmada)}}
function pintarActas(){
  const box=$('#actasCat');if(!box)return;const af=$('#appsFirma');if(af&&!af.children.length)af.append(bloqueAppsFirma());
  const E=estadoActas();
  const bar=$('#actasBarra');if(bar){const bAct=h('button',{class:'btn oro',type:'button'},'↻ Actualizar'),bDes=h('button',{class:'btn',type:'button',disabled:!E.pendFirma.length},'Descargar las pendientes de firma'),bSub=h('button',{class:'btn',type:'button'},'Registrar un acta firmada');
    bAct.onclick=actualizarActas;bDes.onclick=()=>descargarVarias(E.pendFirma,bDes);bSub.onclick=()=>subirActa(null);
    bar.replaceChildren(h('div',{class:'fila',style:'gap:8px;flex-wrap:wrap'},selSocActas(),bAct,bDes,bSub),h('div',{class:'fila resumen-actas'},
      h('span',{class:'chip neutro',text:`${E.porGenerar.length} por generar`}),h('span',{class:'chip',style:'background:var(--t3);color:#fff',text:`${E.pendFirma.length} pendiente${E.pendFirma.length===1?'':'s'} de firma`}),h('span',{class:'chip',style:'background:var(--t5);color:#fff',text:`${E.firmadas.length} firmada${E.firmadas.length===1?'':'s'}`}),
      ST.actasAct?h('span',{class:'nota',text:'Actualizado '+fechaHora(ST.actasAct)}):null))}
  $('#actasCatTit').textContent=`Por generar (${E.porGenerar.length})`;
  box.replaceChildren(...(E.porGenerar.length?E.porGenerar.map(p=>{const rs=p.riesgos.map(id=>ST.rie.find(r=>r.id===id)).filter(Boolean),pmax=rs.length?Math.max(...rs.map(pesoR)):0,ab=rs.filter(r=>r.estado!=='resuelto').length;
    return h('div',{class:'caja',style:'display:flex;flex-direction:column;gap:6px'},h('div',{class:'fila'},h('span',{class:'chip neutro',text:p.organo==='junta'?(p.tipoJunta==='ordinaria'?'Junta ordinaria':'Junta universal'):'Decisión del órgano de administración'}),h('span',{class:'chip neutro',text:p.fin}),pmax?h('span',{class:'chip',style:`background:${colT(pmax)};color:#fff`,text:`Cierra hasta ${pmax} %`}):null),
      h('b',{style:'font-size:15px',text:p.titulo}),h('span',{class:'nota',text:p.base}),h('span',{class:'nota',text:`${ab} riesgo${ab===1?'':'s'} abierto${ab===1?'':'s'}: `+rs.map(r=>r.id).join(', ')}),h('div',{},h('button',{class:'btn oro',onclick:()=>abrirActa(p.id)},'Preparar acta')))}):[h('p',{class:'nota',text:'Todas las actas del catálogo están generadas.'})]));
  const fila=a=>{const sel=h('select',{'aria-label':'Estado'},ESTADOS_ACTA.map(([v,t])=>h('option',{value:v,selected:a.estado===v,text:t})));
    sel.onchange=async()=>{await guardarActa(a.id,{estado:sel.value});if(actaFirmada({estado:sel.value}))await riesgosEnCurso(Object.assign({},a,{estado:sel.value}))};
    const firm=a.firmas||{},falta=SOCX.socias.filter(s=>!firm[s.id]).map(s=>s.corto);
    return h('tr',{},h('td',{text:a.fecha||''}),h('td',{},h('b',{text:a.titulo}),!actaFirmada(a)&&falta.length?h('div',{class:'nota',text:'Falta la firma de '+falta.join(' y ')}):null),h('td',{},sel),
      h('td',{},a.archivo_firmado?h('span',{class:'nota',text:'Firmada: '+a.archivo_firmado.nombre}):a.archivo?h('span',{class:'nota',text:'Revisada: '+a.archivo.nombre}):h('span',{class:'nota',text:'—'})),
      h('td',{class:'acc-acta'},actaFirmada(a)?null:h('button',{class:'btn oro',onclick:()=>panelFirma(a)},'Firmar'),h('button',{class:'btn',onclick:()=>reabrirActa(a)},'Abrir'),h('button',{class:'btn',onclick:e=>descargarActa(a,e.currentTarget)},'Descargar'),h('button',{class:'btn',onclick:()=>subirActa(a)},'Registrar PDF')))};
  const tabla=L=>h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},['Fecha','Acta','Estado','Documento',''].map(t=>h('th',{text:t})))),h('tbody',{},L.map(fila))));
  $('#actasReg').replaceChildren(
    h('h3',{text:`Pendientes de firma (${E.pendFirma.length})`}),E.pendFirma.length?tabla(E.pendFirma):h('p',{class:'nota',text:'Ninguna acta pendiente de firma.'}),
    h('h3',{text:`Firmadas (${E.firmadas.length})`}),E.firmadas.length?tabla(E.firmadas):h('p',{class:'nota',text:'Aún no hay actas firmadas.'}))}
function actualizarActas(){ST.actasAct=new Date().toISOString();pintarActas();const E=estadoActas();
  toast(`${E.porGenerar.length} por generar · ${E.pendFirma.length} pendiente${E.pendFirma.length===1?'':'s'} de firma · ${E.firmadas.length} firmada${E.firmadas.length===1?'':'s'}`);
  log(`Actas actualizadas: ${E.porGenerar.length} por generar, ${E.pendFirma.length} pendientes de firma, ${E.firmadas.length} firmadas`)}
async function descargarActa(a,btn){const t0=btn?btn.textContent:'';if(btn){btn.disabled=true;btn.textContent='Generando…'}
  try{const blob=await pdfActa(elActa(a),tituloActa(a));await window.A360.descargas.save({filename:tituloActa(a)+'.pdf',data:blob})}
  catch(e){toast('No se ha podido descargar: '+(e.message||e.code))}finally{if(btn){btn.disabled=false;btn.textContent=t0}}}
async function descargarVarias(L,btn){if(!L.length)return;const t0=btn.textContent;btn.disabled=true;
  try{const dl=window.A360.descargas;
    for(const [i,a] of L.entries()){btn.textContent=`Generando ${i+1} de ${L.length}…`;const blob=await pdfActa(elActa(a),tituloActa(a));await dl.save({filename:tituloActa(a)+'.pdf',data:blob})}
    toast(`${L.length} acta${L.length===1?'':'s'} descargada${L.length===1?'':'s'}`)}
  catch(e){toast('No se ha podido descargar: '+(e.message||e.code))}finally{btn.disabled=false;btn.textContent=t0}}
function subirActa(a){const L=(ST.act||[]).slice().sort((x,y)=>String(y.creada).localeCompare(String(x.creada)));
  const selA=h('select',{},L.map(x=>h('option',{value:x.id,selected:a&&x.id===a.id,text:`${x.fecha} · ${x.titulo}`})));
  const tipo=h('select',{},[['firmada','El PDF firmado (marca el acta como firmada)'],['revisada','Una versión revisada, sin firmar (queda para firmar)']].map(([v,t])=>h('option',{value:v,selected:a&&actaFirmada(a)?v==='firmada':v==='revisada',text:t})));
  const inF=h('input',{type:'file',accept:'application/pdf'}),est=h('div',{class:'respuesta',text:'Elija el acta, qué registra y el archivo PDF. Atalaya anota el nombre, el tamaño y la fecha del archivo; guarde el PDF en el archivo de la sociedad.'}),bOk=h('button',{class:'btn oro'},'Registrar');
  bOk.onclick=async()=>{const f=inF.files[0],x=L.find(y=>y.id===selA.value);if(!x){est.textContent='Primero genere el acta en el catálogo.';return}if(!f){est.textContent='Elija el archivo PDF.';return}
    bOk.disabled=true;est.textContent='Registrando…';const firmada=tipo.value==='firmada';const meta={nombre:f.name,bytes:f.size,fecha:new Date().toISOString()};
    try{if(firmada){const all=Object.fromEntries(SOCX.socias.map(s=>[s.id,(x.firmas||{})[s.id]||hoyISO()]));await guardarActa(x.id,{archivo_firmado:meta,estado:'firmada',firmas:all});await riesgosEnCurso(Object.assign({},x,{estado:'firmada'}));await log('Acta firmada registrada: '+x.titulo);est.textContent='Registrada como firmada. Pasa a «Firmadas» y los riesgos que cierra quedan «en curso».'}
      else{await guardarActa(x.id,{archivo:meta,estado:x.estado==='borrador'?'para firmar':x.estado});await log('Versión revisada registrada: '+x.titulo);est.textContent='Registrada. El acta queda para firmar.'}}
    catch(e){est.textContent='No se ha podido registrar: '+(e.message||e.code)}finally{bOk.disabled=false}};
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Registrar un acta'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Registrar un PDF del acta'}),
    L.length?h('div',{class:'acta-form'},h('label',{class:'campo'},h('span',{class:'nota',text:'Acta'}),selA),h('label',{class:'campo'},h('span',{class:'nota',text:'Qué registra'}),tipo),h('label',{class:'campo'},h('span',{class:'nota',text:'Archivo'}),inF),h('div',{class:'fila'},bOk),est):h('p',{class:'nota',text:'Todavía no hay actas generadas. Prepare una en el catálogo y guárdela en el registro.'})));
  if(!$('#dlg').open)$('#dlg').showModal()}
function abrirActa(id,val){const p=PLANT.find(x=>x.id===id);ACT={pl:p,val:Object.assign({},...p.campos.map(c=>({[c[0]]:c[3]})),{fecha:hoyISO(),hora:'10:00',lugar:'el domicilio social, '+SOCX.domicilio,pres:(SOCX.socias[0]||{}).id,secr:(SOCX.socias[1]||SOCX.socias[0]||{}).id},val||{}),el:null,id:null,ia:null};
  const est=h('div',{class:'respuesta',hidden:true}),vista=h('div',{class:'acta-vista'});
  const inp=(k,l,t,opts)=>{const v=ACT.val[k]??'';const e=t==='area'?h('textarea',{rows:4,style:'width:100%'},v):t==='sel'?h('select',{},opts.map(([a,b])=>h('option',{value:a,selected:v===a,text:b}))):h('input',{type:t==='num'?'number':t==='date'?'date':'text',step:'any',value:v,style:'width:100%'});e.oninput=e.onchange=()=>{ACT.val[k]=e.value;ACT.ia=null;render()};return h('label',{class:'campo'},h('span',{class:'nota',text:l}),e)};
  const comunes=ACT.pl.organo==='junta'?[inp('fecha','Fecha de la junta (la real)','date'),inp('hora','Hora','text'),inp('lugar','Lugar','text'),inp('pres','Presidente','sel',SOCX.socias.map(s=>[s.id,s.corto])),inp('secr','Secretario','sel',SOCX.socias.map(s=>[s.id,s.corto]))]:[inp('fecha','Fecha de la decisión (la real)','date'),inp('lugar','Lugar','text')];
  const instr=h('textarea',{rows:2,style:'width:100%',placeholder:'Instrucciones para la IA (opcional): por ejemplo, «añadir un acuerdo sobre…» o «más breve»'});
  const revOut=h('div',{class:'respuesta'}),bRev=h('button',{class:'btn'},'Comprobar contra todas las escrituras');bRev.onclick=async()=>{bRev.disabled=true;await revisarContraEscrituras(revOut);bRev.disabled=false};
  const bIA=h('button',{class:'btn pri'},'Redactar a medida con IA'),bG=h('button',{class:'btn oro'},'Guardar en el registro'),bPdf=h('button',{class:'btn'},'Descargar PDF');
  function render(){ACT.el=documentoActa();vista.replaceChildren(ACT.el)}
  bIA.onclick=async()=>{if(!sample){est.hidden=false;est.textContent=SIN_IA;return}bIA.disabled=true;est.hidden=false;est.textContent='La IA está redactando el acta…';
    try{const base=textoActa();const r=await sample.json(`Eres un abogado mercantilista español. Revisa y mejora este borrador de acta de ${SOCX.nombre} (S.L.) para que proteja a la sociedad y a la familia ante una inspección, dentro de la ley vigente (LSC, Código de Comercio, Reglamento del Registro Mercantil, LIS, LIRPF, LGT). Reglas: no antedates nada (la fecha es la real; lo anterior se ratifica con efectos desde su fecha); respeta el régimen de abstención del art. 190 LSC; no inventes datos que no estén en el borrador o en el contexto; escribe en castellano jurídico claro; lo fiscal, a validar con la asesoría. ${instr.value?'Instrucciones de quien prepara el acta: '+instr.value:''}
Mandan las escrituras y los documentos firmados, por orden de fecha: no trates como vigente nada que una escritura posterior haya extinguido o modificado (por ejemplo, deudas ya canceladas o cuentas ya aprobadas).
DOCUMENTACIÓN DE LA SOCIEDAD:
${docsTexto()}
Devuelve SOLO JSON: {"orden":["punto del orden del día"],"acuerdos":[{"t":"título","x":"texto del acuerdo","vot":"votación"}],"despues":["paso posterior"],"avisos":["riesgo o cosa a revisar"]}.
BORRADOR: ${JSON.stringify(base)}
CONTEXTO (riesgos que debe cerrar): ${JSON.stringify(ACT.pl.riesgos.map(id=>ST.rie.find(r=>r.id===id)).filter(Boolean).map(r=>({titulo:r.titulo,que:r.que,norma:r.porque,accion:r.accion})))}`,{modelTier:'complex'});
      if(!r||!Array.isArray(r.acuerdos)||!r.acuerdos.length)throw new Error('La IA no ha devuelto acuerdos');ACT.ia={orden:r.orden||base.orden,acuerdos:r.acuerdos,despues:r.despues||base.despues,avisos:r.avisos||[]};render();
      est.textContent='Redactada. Revise el texto: puede corregirlo directamente sobre el acta antes de guardarla.'+((r.avisos||[]).length?' Avisos: '+r.avisos.join(' · '):'')}
    catch(e){est.textContent='No se ha podido redactar: '+(e.message||e.code)}finally{bIA.disabled=false}};
  bG.onclick=async()=>{bG.disabled=true;try{const id=await guardarNueva();est.hidden=false;est.textContent='Guardada en el registro de actas. Ahora puede preparar la firma.';const a=(ST.act||[]).find(x=>x.id===id)||{id,titulo:ACT.pl.titulo,html:ACT.el.outerHTML,fecha:ACT.val.fecha,estado:'borrador',firmas:{}};panelFirma(a)}catch(e){est.hidden=false;est.textContent='No se ha podido guardar: '+(e.message||e.code)}finally{bG.disabled=false}};
  bPdf.onclick=async()=>{est.hidden=false;est.textContent='Generando el PDF…';try{const blob=await pdfActa(ACT.el,nombreActa());await window.A360.descargas.save({filename:nombreActa()+'.pdf',data:blob});est.textContent='Descargado.'}catch(e){est.textContent='No se ha podido: '+(e.message||e.code)}};
  render();
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',style:'max-width:1100px'},h('div',{class:'eyebrow',text:'Generador de actas · '+(p.organo==='junta'?'junta':'decisión del órgano de administración')}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0 2px',text:p.titulo}),h('p',{class:'nota',text:'Base: '+p.base+'. Borrador a validar con la asesoría antes de firmar.'}),
    h('div',{class:'acta-grid'},h('div',{class:'acta-form'},...comunes,...p.campos.map(c=>inp(c[0],c[1],c[2],c[4])),instr,h('div',{class:'fila'},bIA,bRev),revOut,h('div',{class:'fila'},bG,bPdf),est),h('div',{},cajaDocs(p),vista,chatActa(()=>txtDe(ACT.el),p.titulo)))));
  $('#dlg').showModal()}
function textoActa(){const p=ACT.pl,v=ACT.val;return ACT.ia||{orden:p.orden(v),acuerdos:p.acuerdos(v),despues:p.despues}}
function nombreActa(){return `Acta · ${GRP.corto} · ${ACT.pl.titulo} (${ACT.val.fecha||hoyISO()})`.replace(/[\/\\:]/g,'-')}
function documentoActa(){const p=ACT.pl,v=ACT.val,T=textoActa(),pres=SOCX.socias.find(s=>s.id===v.pres)||SOCX.socias[0],secr=SOCX.socias.find(s=>s.id===v.secr)||SOCX.socias[1]||SOCX.socias[0];
  const d=h('div',{class:'acta-doc'}),P=(t,c)=>h('p',c?{class:c}:{},t);
  if(p.organo==='junta'){const ord=p.tipoJunta==='ordinaria';
    d.append(h('div',{class:'ad-cab'},h('b',{text:SOCX.nombre}),h('span',{text:`CIF ${SOCX.cif} · ${SOCX.domicilio}`}),h('span',{text:SOCX.registro})),
      h('h1',{text:`ACTA DE LA JUNTA GENERAL ${ord?'ORDINARIA':'EXTRAORDINARIA'} Y UNIVERSAL DE SOCIOS`}),
      P(`En ${v.lugar}, a las ${v.hora} horas del día ${fLarga(v.fecha)}, se reúnen los socios que se relacionan a continuación, presentes o representadas, titulares de la totalidad del capital social de ${SOCX.capital}:`),
      h('table',{class:'ad-tab'},h('tbody',{},SOCX.socias.map(s=>h('tr',{},h('td',{text:s.nombre.replace(/^d/,'D')}),h('td',{text:s.part}),h('td',{class:'n',text:s.pct.toLocaleString('es-ES')+' %'}))),h('tr',{},h('td',{},h('b',{text:'Total'})),h('td',{text:SOCX.totalPart}),h('td',{class:'n',text:'100 %'})))),
      P(`Hallándose presente la totalidad del capital social, los asistentes aceptan por unanimidad la celebración de la junta con el carácter de universal (art. 178 LSC) y el siguiente orden del día. Actúa como presidente ${pres.nombre} y como secretario ${secr.nombre}.`),
      h('h2',{text:'Orden del día'}),h('ol',{},T.orden.map(o=>h('li',{text:o}))),
      h('h2',{text:'Deliberación y acuerdos'}),...T.acuerdos.flatMap((a,i)=>[h('h3',{text:`${i+1}. ${a.t}`}),P(a.x),a.vot?P('Votación: '+a.vot,'vot'):null]),
      h('h2',{text:'Aprobación del acta'}),P('No habiendo más asuntos que tratar, se redacta la presente acta, que es leída y aprobada por unanimidad al final de la reunión (art. 202 LSC), y la firma el secretario con el visto bueno del presidente. Las operaciones anteriores a esta fecha se ratifican con efectos desde su fecha; ningún acuerdo se antedata.'),
      h('div',{class:'ad-firmas'},h('div',{},h('div',{class:'linea'}),h('b',{text:'El secretario'}),h('span',{text:secr.nombre.replace(/^d/,'D')})),h('div',{},h('div',{class:'linea'}),h('b',{text:'V.º B.º El presidente'}),h('span',{text:pres.nombre.replace(/^d/,'D')}))))}
  else{d.append(h('div',{class:'ad-cab'},h('b',{text:SOCX.nombre}),h('span',{text:`CIF ${SOCX.cif} · ${SOCX.domicilio}`}),h('span',{text:SOCX.registro})),
      h('h1',{text:'DECISIONES DEL '+String(SOCX.adminCargo).toUpperCase()}),
      P(`En ${v.lugar}, a ${fLarga(v.fecha)}, ${SOCX.admin.replace(/^d/,'D')}, ${SOCX.adminCargo} de la sociedad, en ejercicio de las facultades que le corresponden, adopta las siguientes decisiones:`),
      ...T.acuerdos.flatMap((a,i)=>[h('h3',{text:`${i+1}. ${a.t}`}),P(a.x)]),
      P('Y para que conste, firma la presente en el lugar y la fecha indicados. Ninguna decisión se antedata.'),
      h('div',{class:'ad-firmas'},h('div',{},h('div',{class:'linea'}),h('b',{text:SOCX.adminCargo.charAt(0).toUpperCase()+SOCX.adminCargo.slice(1)}),h('span',{text:SOCX.admin.replace(/^d/,'D')}))))}
  d.append(h('div',{class:'ad-despues'},h('b',{text:'Después de firmar (no forma parte del acta):'}),h('ul',{},T.despues.map(x=>h('li',{text:x})))));
  d.setAttribute('contenteditable','true');d.setAttribute('spellcheck','true');return d}
async function pdfActa(el,titulo,o){const c=el.cloneNode(true);c.removeAttribute('contenteditable');c.style.width='794px';c.style.maxWidth='none';c.style.padding='56px 64px';const ds=c.querySelector('.ad-despues');if(ds)ds.remove();
  const wrap=h('div',{style:'position:fixed;left:-10000px;top:0'});wrap.append(h('style',{},ACTA_CSS),c);document.body.append(wrap);
  try{return await pdfDeInforme(c,titulo,o)}finally{wrap.remove()}}
async function guardarNueva(){if(!db)throw new Error('La base de datos no está disponible en esta vista');const id='acta-'+Date.now().toString(36);
  const d={soc:SOCX.id,plantilla:ACT.pl.id,titulo:ACT.pl.titulo,fecha:ACT.val.fecha,organo:ACT.pl.organo,estado:'borrador',firmas:{},riesgos:ACT.pl.riesgos,valores:ACT.val,html:ACT.el.innerHTML,creada:new Date().toISOString()};
  await db.doc('actas/'+id).set(d);await log('Acta generada: '+ACT.pl.titulo);ST.act=[...(ST.act||[]).filter(x=>x.id!==id),Object.assign({id},d)];pintarActas();return id}
async function guardarActa(id,up){if(!db)return;try{await db.doc('actas/'+id).update(up)}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}
async function riesgosEnCurso(a){if(!db)return;for(const rid of (a.riesgos||[])){const r=ST.rie.find(x=>x.id===rid);if(r&&r.estado==='abierto')try{await db.doc('riesgos/'+rid).update({estado:'en curso',nota:((r.nota||'')+' · Acta «'+a.titulo+'» '+a.estado).trim()})}catch(e){}}await log('Riesgos en curso por el acta: '+a.titulo)}
function reabrirActa(a){const p=PLANT.find(x=>x.id===a.plantilla);if(!p)return;abrirActa(p.id,a.valores);if(a.html){const d=$('.acta-doc');if(d)d.innerHTML=a.html}}
function elActa(a){const d=h('div',{class:'acta-doc'});d.innerHTML=a.html||'';return d}
/* Firma digital: con certificado electrónico (FNMT o DNIe) en VALIDE o AutoFirma, formato PAdES, como las actas firmadas de 2026 */
function panelFirma(a){const est=h('div',{class:'respuesta',text:'Siga los pasos. Cada socio firma con su propio certificado.'});
  const titulo=`Acta · ${GRP.corto} · ${a.titulo} (${a.fecha})`.replace(/[\/\\:]/g,'-');
  const bSub=h('button',{class:'btn oro'},'1 · Descargar el PDF para firmar');
  bSub.onclick=async()=>{bSub.disabled=true;est.textContent='Generando el PDF…';
    try{const blob=await pdfActa(elActa(a),titulo);await window.A360.descargas.save({filename:titulo+' · para firmar.pdf',data:blob});if(a.estado==='borrador'){await guardarActa(a.id,{estado:'para firmar'});a.estado='para firmar'}await log('Acta descargada para firmar: '+a.titulo);
      est.textContent='Descargada. Envíela a los socios por el canal habitual: Atalaya no envía nada por su cuenta.'}catch(e){est.textContent='No se ha podido generar: '+(e.message||e.code)}finally{bSub.disabled=false}};
  const firm=Object.assign({},a.firmas||{});
  const checks=SOCX.socias.map(s=>{const c=h('input',{type:'checkbox',checked:!!firm[s.id]});c.onchange=async()=>{firm[s.id]=c.checked?hoyISO():null;await guardarActa(a.id,{firmas:firm})};return h('label',{class:'fila',style:'gap:8px'},c,h('span',{text:`${s.nombre.replace(/^d/,'D')} ha firmado`}))});
  const bFirm=h('button',{class:'btn oro'},'4 · Registrar el PDF firmado');const inF=h('input',{type:'file',accept:'application/pdf',hidden:true});
  bFirm.onclick=()=>{inF.value='';inF.click()};
  inF.onchange=async()=>{const f=inF.files[0];if(!f)return;est.textContent='Registrando el acta firmada…';
    try{const all=Object.fromEntries(SOCX.socias.map(s=>[s.id,firm[s.id]||hoyISO()]));
      await guardarActa(a.id,{archivo_firmado:{nombre:f.name,bytes:f.size,fecha:new Date().toISOString()},estado:'firmada',firmas:all});a.estado='firmada';await riesgosEnCurso(a);await log('Acta firmada registrada: '+a.titulo);
      est.textContent='Registrada como firmada. Los riesgos que cierra pasan a «en curso». Guarde el PDF firmado en el libro de actas de la sociedad y compruebe las firmas en VALIDE.'}catch(e){est.textContent='No se ha podido registrar: '+(e.message||e.code)}};
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Firma digital'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:a.titulo}),
    h('ol',{class:'pasos-firma'},
      h('li',{},bSub,h('div',{class:'nota',text:'Genera el PDF del acta en su ordenador, listo para firmar.'})),
      h('li',{},h('b',{text:'2 · Cada socio firma con su certificado electrónico'}),bloqueAppsFirma(),h('div',{class:'nota',text:'Con el certificado de la FNMT o el DNIe, en formato PAdES (firma dentro del PDF). El segundo socio firma sobre el PDF ya firmado por el primero, para que queden todas las firmas. Nadie firma por otra persona.'})),
      h('li',{},h('b',{text:'3 · Quién ha firmado'}),...checks),
      h('li',{},bFirm,inF,h('div',{class:'nota',text:'Atalaya anota el nombre, el tamaño y la fecha del PDF firmado; el archivo se queda en su ordenador.'})),
      h('li',{},h('a',{class:'btn',href:URL_VALIDAR,target:'_blank',rel:'noopener'},'5 · Comprobar las firmas en VALIDE ↗'),h('div',{class:'nota',text:'Si el acta modifica estatutos u otorga un poder, después hay que elevarla a público ante notario e inscribirla.'}))),est,(()=>{const el=elActa(a);ACT.pl=PLANT.find(x=>x.id===a.plantilla)||ACT.pl;return chatActa(()=>txtDe(el),a.titulo)})()));
  if(!$('#dlg').open)$('#dlg').showModal()}

/* ---------- actualización general: todas las pestañas a la vez ---------- */
function fechaHora(iso){try{return new Date(iso).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function pintarUltAct(){const e=$('#actTodoFecha');if(e)e.textContent=ST.ultAct?'Última actualización general: '+fechaHora(ST.ultAct):'Sin actualización general todavía'}
async function actualizarTodo(){
  const pasos=[['datos','Datos de todas las pestañas al día'],['faltan','Documentación que falta según el tamaño del mapa'],['estr','Foto de las estrategias y su cuadro de mando'],['rev','Revisión con IA contra todas las escrituras, actas y contratos'],['prop','Propuestas para aprobar']];
  const est={},lista=h('ol',{class:'pasos-act'},pasos.map(([k,t])=>{const li=h('li',{},h('span',{class:'pa-ico',text:'·'}),h('span',{text:t}),h('span',{class:'nota pa-det'}));est[k]=li;return li}));
  const marca=(k,ok,det)=>{const li=est[k];li.className=ok===true?'ok':ok===false?'ko':'run';li.querySelector('.pa-ico').textContent=ok===true?'✓':ok===false?'!':'…';if(det!=null)li.querySelector('.pa-det').textContent=det};
  const zona=h('div');
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',style:'max-width:980px'},h('div',{class:'eyebrow',text:'Actualización general'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Actualizar todas las pestañas'}),
    h('p',{class:'nota',text:'Recalcula el mapa, los riesgos, la documentación, las cuentas, la inspección tributaria, el marco legal, las estrategias, los informes y las actas con lo que hay hoy. Lo que cambie datos se le propone y solo se aplica lo que usted marque. Mandan las escrituras.'}),lista,zona));
  if(!$('#dlg').open)$('#dlg').showModal();
  const P={riesgos:[],faltNuevos:[],faltRecib:[],trib:[],estr:[],actas:[],alertas:[],resumen:''};
  // 1 · datos
  marca('datos');try{repintar();pintarEstrategias&&pintarEstrategias();pintarActas&&pintarActas();marca('datos',true,`${ST.soc.length} sociedades · ${ST.rie.length} riesgos · ${(ST.fal||[]).length} documentos · ${(ST.dso||[]).length} escrituras, actas y contratos`)}catch(e){marca('datos',false,e.message)}
  // 2 · documentación que falta (regla fija del mapa)
  marca('faltan');try{const nuevos=faltanNuevos();P.faltNuevos.push(...nuevos.map(f=>({...f,origen:'regla'})));marca('faltan',true,nuevos.length?`${nuevos.length} documento${nuevos.length===1?'':'s'} nuevo${nuevos.length===1?'':'s'} a pedir`:'Nada nuevo')}catch(e){marca('faltan',false,e.message)}
  // 3 · estrategias
  marca('estr');try{const resumen=(ST.est||[]).map(e=>({id:e.id,titulo:e.titulo,cuadro:cuadroEstrategia(e.id).filas}));if(db)await db.collection('estrategias_hist').add({fecha:new Date().toISOString(),resumen,origen:'actualización general'});marca('estr',true,`${resumen.length} estrategias guardadas en el histórico`)}catch(e){marca('estr',false,e.message)}
  // 4 · revisión con Claude
  marca('rev');
  if(!sample){marca('rev',false,'La IA no está disponible')}
  else{try{const ult=ST.soc.map(c=>({soc:c.corto,cuentas:(typeof ultima==='function'&&ultima(c.id))?(({ejercicio,cifra_negocios,resultado,patrimonio_neto})=>({ejercicio,cifra_negocios,resultado,patrimonio_neto}))(ultima(c.id)):null}));
    const datos={hoy:new Date().toISOString().slice(0,10),sociedades:ST.soc.map(c=>({id:c.id,nombre:c.nombre,socios:c.socios,admin:c.admin})),cuentas:ult,
      riesgos:ST.rie.map(r=>({id:r.id,titulo:r.titulo,que:r.que,accion:r.accion,peso:pesoR(r),estado:r.estado,nota:r.nota||''})),
      faltantes:(ST.fal||[]).map(f=>({id:f.id,documento:f.documento,estado:f.estado})),
      tributaria:(ST.trib||[]).map(t=>({id:t.id,titulo:t.titulo,calificacion:t.calificacion,estado:t.estado,situacion:t.situacion})),
      estrategias:(ST.est||[]).map(e=>({id:e.id,titulo:e.titulo,hoy:e.hoy})),
      actas:(ST.act||[]).map(a=>({id:a.id,titulo:a.titulo,fecha:a.fecha,estado:a.estado}))};
    const r=await sample.json(`Eres abogado mercantilista y asesor fiscal de empresa familiar en España. Revisa el mapa societario de ${GRP.nombre} contra TODA su documentación y propón solo los cambios que la documentación justifique. Mandan las escrituras y los documentos firmados, por orden de fecha: lo que una escritura posterior extinguió o cambió ya no está vigente. No inventes nada; si dudas, no lo propongas. Los riesgos que salen de escrituras se juzgan solo con la Ley de Sociedades de Capital, el Reglamento del Registro Mercantil y el Código de Comercio: no subas el peso de uno sin un artículo concreto de esos textos y no uses las leyes fiscales para ellos. Lo fiscal, a validar con la asesoría. Castellano de España, frases cortas.
Devuelve SOLO JSON:
{"resumen":"3 frases sobre cómo está la sociedad hoy",
 "riesgos":[{"id":"","estado":"abierto|en curso|resuelto","peso":0-100,"motivo":"documento que lo justifica"}],
 "faltantes_recibidos":[{"id":"","motivo":"documento que ya está"}],
 "faltantes_nuevos":[{"documento":"","para":"","prioridad":"alta|media","motivo":""}],
 "tributaria":[{"id":"","estado":"pendiente|en marcha|resuelto","situacion":"texto nuevo si cambia","motivo":""}],
 "estrategias":[{"id":"","hoy":"cómo está hoy, con dato","motivo":""}],
 "actas":[{"id":"","aviso":"qué revisar de esa acta frente a la documentación"}],
 "alertas":["plazo legal o fiscal que vence pronto"]}
Incluye en cada lista solo lo que cambia.
DOCUMENTACIÓN DE LA SOCIEDAD:
${docsTexto()}
DATOS DEL MAPA:
${JSON.stringify(datos)}`,{modelTier:'complex'});
    const okId=(L,id)=>L.some(x=>x.id===id);
    P.resumen=String(r.resumen||'');
    P.riesgos=(r.riesgos||[]).filter(x=>okId(ST.rie,x.id));
    P.faltRecib=(r.faltantes_recibidos||[]).filter(x=>okId(ST.fal||[],x.id));
    P.faltNuevos.push(...(r.faltantes_nuevos||[]).filter(x=>x&&x.documento).map(x=>({id:claveF(GRP.dom,x.documento),soc:GRP.dom,documento:x.documento,para:x.para||'',prioridad:x.prioridad==='alta'?'alta':'media',motivo:x.motivo||'',origen:'claude'})));
    P.trib=(r.tributaria||[]).filter(x=>okId(ST.trib||[],x.id));
    P.estr=(r.estrategias||[]).filter(x=>okId(ST.est||[],x.id)&&x.hoy);
    P.actas=(r.actas||[]).filter(x=>okId(ST.act||[],x.id)&&x.aviso);
    P.alertas=(r.alertas||[]).map(String);
    marca('rev',true,`${P.riesgos.length+P.faltRecib.length+P.trib.length+P.estr.length} cambios propuestos`)}
  catch(e){marca('rev',false,(e.message||e.code))}}
  // 5 · propuestas
  marca('prop');const sel=new Set();let n=0;
  const item=(grupo,key,texto,detalle,marcado=true)=>{const k=grupo+'|'+key;if(marcado)sel.add(k);n++;const c=h('input',{type:'checkbox',checked:marcado});c.onchange=()=>c.checked?sel.add(k):sel.delete(k);return h('label',{class:'prop-it'},c,h('span',{},h('b',{text:texto}),detalle?h('span',{class:'nota',text:' · '+detalle}):null))};
  const grupo=(t,items)=>items.length?h('div',{class:'prop-gr'},h('h3',{text:t}),...items):null;
  const nomR=id=>(ST.rie.find(x=>x.id===id)||{}).titulo||id,nomT=id=>((ST.trib||[]).find(x=>x.id===id)||{}).titulo||id,nomE=id=>((ST.est||[]).find(x=>x.id===id)||{}).titulo||id,nomF=id=>((ST.fal||[]).find(x=>x.id===id)||{}).documento||id,nomA=id=>((ST.act||[]).find(x=>x.id===id)||{}).titulo||id;
  const bloques=[
    grupo('Riesgos',P.riesgos.map(x=>item('rie',x.id,`${nomR(x.id)} → ${x.estado||''}${x.peso!=null?' · '+x.peso+' %':''}`,x.motivo))),
    grupo('Documentación recibida',P.faltRecib.map(x=>item('frec',x.id,nomF(x.id)+' → recibido',x.motivo))),
    grupo('Documentación que falta (nueva)',P.faltNuevos.filter(x=>x.origen!=='regla').map(x=>item('fnew',x.id,x.documento,x.motivo||x.para))),
    grupo('Sugerencias de la regla del mapa (sin marcar: revíselas)',P.faltNuevos.filter(x=>x.origen==='regla').map(x=>item('fnew',x.id,x.documento,x.motivo||x.para,false))),
    grupo('Inspección tributaria',P.trib.map(x=>item('trib',x.id,`${nomT(x.id)}${x.estado?' → '+x.estado:''}`,x.situacion||x.motivo))),
    grupo('Estrategias',P.estr.map(x=>item('estr',x.id,nomE(x.id),x.hoy)))].filter(Boolean);
  const avisos=[P.actas.length?h('div',{class:'prop-gr'},h('h3',{text:'Actas a revisar'}),h('ul',{},P.actas.map(x=>h('li',{},h('b',{text:nomA(x.id)+': '}),x.aviso)))):null,
    P.alertas.length?h('div',{class:'prop-gr'},h('h3',{text:'Plazos y alertas'}),h('ul',{},P.alertas.map(x=>h('li',{text:x})))):null].filter(Boolean);
  const bAp=h('button',{class:'btn oro'},'Aplicar lo marcado'),res=h('div',{class:'respuesta',hidden:true});
  bAp.onclick=async()=>{if(!db){res.hidden=false;res.textContent='La base de datos no está disponible en esta vista.';return}bAp.disabled=true;let k=0;const hoy=new Date().toISOString();
    try{for(const x of P.riesgos)if(sel.has('rie|'+x.id)){const r0=ST.rie.find(y=>y.id===x.id)||{};const up={nota:((r0.nota||'')+' · Actualización general '+hoy.slice(0,10)+': '+(x.motivo||'')).trim()};if(x.estado)up.estado=x.estado;if(x.peso!=null&&!isNaN(+x.peso))up.peso=+x.peso;await db.doc('riesgos/'+x.id).update(up);k++}
      for(const x of P.faltRecib)if(sel.has('frec|'+x.id)){await db.doc('faltantes/'+x.id).update({estado:'recibido',nota:x.motivo||'',fecha:hoy});k++}
      for(const x of P.faltNuevos)if(sel.has('fnew|'+x.id)){await db.doc('faltantes/'+x.id).set({soc:x.soc,documento:x.documento,para:x.para||'',prioridad:x.prioridad||'media',estado:'falta',motivo:x.motivo||'',creado:hoy});k++}
      for(const x of P.trib)if(sel.has('trib|'+x.id)){const up={};if(x.estado)up.estado=x.estado;if(x.situacion)up.situacion=x.situacion;if(Object.keys(up).length){await db.doc('tributaria/'+x.id).update(up);k++}}
      for(const x of P.estr)if(sel.has('estr|'+x.id)){await db.doc('estrategias/'+x.id).update({hoy:x.hoy});k++}
      await cerrarActualizacion(k,P);res.hidden=false;res.textContent=`Aplicado: ${k} cambio${k===1?'':'s'}. Todas las pestañas están al día.`}
    catch(e){res.hidden=false;res.textContent='No se ha podido aplicar todo: '+(e.message||e.code);bAp.disabled=false}};
  const bNo=h('button',{class:'btn'},'Cerrar sin cambios');bNo.onclick=async()=>{await cerrarActualizacion(0,P);$('#dlg').close()};
  zona.replaceChildren(...[P.resumen?h('div',{class:'caja',style:'margin:10px 0'},h('b',{text:'Cómo está hoy: '}),P.resumen):null].filter(Boolean),...bloques,...avisos,
    n?h('div',{class:'fila',style:'margin-top:12px'},bAp,bNo):h('div',{class:'fila',style:'margin-top:12px'},h('p',{class:'nota',text:'No hay cambios que proponer: todo coincide con la documentación.'}),bNo),res);
  marca('prop',true,n?`${n} cambio${n===1?'':'s'} para aprobar`:'Nada que cambiar');
  if(!n)await cerrarActualizacion(0,P)}
async function cerrarActualizacion(k,P){const iso=new Date().toISOString();ST.ultAct=iso;pintarUltAct();
  try{if(db){await cfgGuardar({ultima_actualizacion:iso,ultima_actualizacion_resumen:P.resumen||''});await log(`Actualización general: ${k} cambio${k===1?'':'s'} aplicado${k===1?'':'s'}`)}}catch(e){try{await db.doc('config/general').set({carpetaGrupo:ST.carpetaGrupo||'',ultima_actualizacion:iso})}catch(e2){}}}

/* ---------- informe para la asesoría: cierre, aprobación de cuentas, riesgo y ahorro ---------- */
function calendarioCierre(ej){const n=ej+1;return [
  ['Cierre del ejercicio',`31/12/${ej}`,'Inventario, arqueo de caja y conciliaciones'],
  ['Modelos 303, 111 y 115 del 4.º trimestre',`20/01/${n} (303: 30/01/${n})`,'IVA, retenciones de profesionales y de alquiler'],
  ['Resúmenes anuales 390, 190 y 180',`30–31/01/${n}`,''],
  ['Declaración de operaciones con terceros (347)',`28/02/${n}`,''],
  ['Formulación de las cuentas anuales',`31/03/${n}`,'Firma de la administradora (art. 253 LSC)'],
  ['Legalización de libros',`30/04/${n}`,'Diario, inventarios y cuentas, actas y registro de socios'],
  ['Junta ordinaria: aprobación de cuentas',`30/06/${n}`,'Aplicación del resultado, reserva legal y reservas fiscales'],
  ['Depósito de cuentas en el Registro',`un mes tras la junta (como tarde, 30/07/${n})`,'Con la declaración de titularidad real'],
  ['Impuesto sobre sociedades (200)',`25/07/${n} o siguiente hábil`,'Reservas de capitalización y nivelación'],
  ['Operaciones vinculadas (232)',`noviembre de ${n}, si procede`,'Según importes con personas vinculadas']]}
function preguntaDe(r){return r.pregunta||(r.accion?`Planteamos: ${String(r.accion).replace(/\s*·\s*Plazo:.*$/,'')}. ¿Lo ven así o proponen otro tratamiento?`:'¿Cómo lo ven?')}
async function construirInformeAsesoria(o){
  const ej=+o.ej||new Date().getFullYear(),interna=o.version==='interna',c=socById(GRP.dom)||ST.soc[0];
  const rs=ST.rie.filter(r=>r.estado!=='resuelto').sort((a,b)=>pesoR(b)-pesoR(a));
  const trib=(ST.trib||[]).filter(t=>t.estado!=='resuelto').sort((a,b)=>(a.dias||999)-(b.dias||999));
  const est=(ST.est||[]),fal=(ST.fal||[]).filter(f=>f.estado!=='recibido'),actas=(ST.act||[]);
  const cue=(ST.cue||[]).filter(x=>x.soc===GRP.dom).sort((a,b)=>a.ejercicio-b.ejercicio);
  let preg={};
  if(o.claude&&sample){try{const r=await sample.json(`Eres el consultor de la empresa y escribes a la asesoría contable y fiscal de ${GRP.nombre}. Convierte cada punto en UNA pregunta breve, concreta y respetuosa para la asesoría, en tono de colaboradores (no dirigimos su trabajo), sin obviedades y sin dar lecciones. Castellano de España. Devuelve SOLO JSON {"preguntas":[{"id":"","pregunta":""}]}.
PUNTOS: ${JSON.stringify([...rs.map(r=>({id:r.id,titulo:r.titulo,que:r.que,propuesta:r.accion})),...trib.map(t=>({id:'trib_'+t.id,titulo:t.titulo,que:t.situacion,propuesta:t.solucion})),...est.map(e=>({id:'est_'+e.id,titulo:e.titulo,que:e.hoy,propuesta:e.que}))])}
DOCUMENTACIÓN (manda): ${docsTexto()}`,{modelTier:'complex'});(r.preguntas||[]).forEach(x=>{if(x&&x.id)preg[x.id]=x.pregunta})}catch(e){}}
  const el=h('div',{class:'inf'});el.append(h('style',{text:INF_CSS}));
  el.append(portadaInf({tipo:interna?'Informe interno para la asesoría':'Informe para la asesoría',titulo:`Cierre de ${ej} y aprobación de cuentas · ${GRP.nombre}`,sub:'Situación de la sociedad según las escrituras, lo que hay que registrar, el calendario y los puntos que queremos revisar con ustedes para reducir riesgos y ahorrar.'}));
  const pag=h('div',{class:'pag'});el.append(pag);let n=1;const sec=(t,pb)=>h('h1',{class:'sec'+(pb?' pb':'')},h('span',{class:'n',text:String(n++).padStart(2,'0')}),t);
  pag.append(h('div',{class:'runhead'},h('span',{},h('b',{text:'Atalaya 360°'}),' · '+(interna?'Informe interno para la asesoría':'Informe para la asesoría')),h('span',{text:GRP.nombre})));
  pag.append(h('div',{class:'idea keep',text:`Les enviamos la situación de la sociedad y los puntos que nos gustaría revisar con ustedes de cara al cierre de ${ej} y a la aprobación de las cuentas. Mandan las escrituras y los documentos firmados. Son propuestas: el tratamiento contable y fiscal lo deciden ustedes.`}));
  // 1 · situación
  pag.append(sec('La sociedad hoy'),h('div',{class:'ficha keep'},[['Sociedad',`${c.nombre} · CIF ${c.cif||''}`],['Capital',c.capital?eur(c.capital):'No consta'],['Socias',(c.socios||[]).filter(s=>s.tipo==='familia').map(s=>`${s.nombre.split(' ')[0]} ${pc(s.pct)}`).join(' · ')],['Administración',c.admin||'No consta'],['Participadas',ST.soc.filter(x=>x.id!==c.id).map(x=>`${x.corto} (${pc(((x.socios||[]).find(s=>s.ref===c.id)||{}).pct||0)})`).join(', ')||'Ninguna']].map(([k,v])=>h('div',{},h('b',{text:k}),h('span',{text:v})))));
  if(cue.length)pag.append(juntos(h('h3',{text:'Cifras por ejercicio'}),tablaInf(['Ejercicio','Cifra de negocios','Resultado','Patrimonio neto','Fuente'],cue.map(x=>[String(x.ejercicio),eur(x.cifra_negocios),eur(x.resultado),eur(x.patrimonio_neto),x.fuente||'Cuentas']),[1,2,3])));
  // 2 · hechos de este ejercicio a registrar
  const hechos=docsSoc().filter(d=>String(d.fecha).includes('/'+ej)||String(d.fecha).startsWith(String(ej)));
  pag.append(sec(`Lo que hay que reflejar en ${ej}`,true));
  const notaExt=t=>!t?'':interna?t+' ':String(t).replace(/; la asesoría lo tiene que registrar\.?/,'.')+' ';
  pag.append(tablaInf(['Fecha','Documento','Qué supone para la contabilidad'],hechos.map(d=>{const r=String(d.resumen);return [String(d.fecha).slice(0,10),`${d.tipo}${d.ref?' '+d.ref:''}`,notaExt(d.nota)+(r.length>640?r.slice(0,r.lastIndexOf(' ',640))+'…':r)]})));
  // 3 · calendario
  pag.append(sec(`Calendario de cierre y aprobación (${ej})`,true),tablaInf(['Trámite','Plazo','Nota'],calendarioCierre(ej)),h('p',{class:'nota-inf',text:'Plazos generales; confírmenlos con su calendario.'}));
  // 4 · puntos a revisar
  pag.append(sec('Puntos que queremos revisar con ustedes',true));
  rs.forEach((r,i)=>pag.append(h('div',{class:'riesgo-b keep'},h('h2',{},h('span',{text:`${i+1}. ${r.titulo}`}),interna?h('span',{class:'pr',text:`${pesoR(r)} % · ${tramo(pesoR(r))[3]}`}):null),
    h('span',{class:'lbl',text:'Qué consta'}),h('p',{text:r.que}),interna&&r.peso_motivo?[h('span',{class:'lbl',text:'Por qué pesa'}),h('p',{text:r.peso_motivo})]:null,
    h('span',{class:'lbl',text:'Norma'}),h('p',{text:r.porque}),h('span',{class:'lbl',text:'Pregunta'}),h('p',{class:'preg',text:preg[r.id]||preguntaDe(r)}))));
  // 5 · ahorro y protección
  pag.append(sec('Ahorro fiscal y protección: lo que proponemos para este cierre',true));
  est.forEach(e=>pag.append(h('div',{class:'riesgo-b keep'},h('h2',{},h('span',{text:e.titulo}),h('span',{class:'pr',text:e.objetivo||''})),h('span',{class:'lbl',text:'Cómo está hoy'}),h('p',{text:e.hoy}),
    (e.cuadro||[]).length?tablaInf(['Indicador','Hoy','Con la medida'],e.cuadro.map(r=>[r.indicador,r.hoy,r.con])):null,
    h('span',{class:'lbl',text:'Pregunta'}),h('p',{class:'preg',text:preg['est_'+e.id]||`¿Lo aplicamos en el cierre de ${ej}? ${e.ojo?'Lo que nos preocupa: '+e.ojo:''}`}))));
  // 6 · revisión tributaria
  if(trib.length)pag.append(sec('Revisión tributaria preventiva',true),tablaInf(['Punto','Situación','Propuesta','Plazo'],trib.map(t=>[t.titulo,t.situacion||'',preg['trib_'+t.id]||t.solucion||'',t.plazo||''])));
  // 7 · actas
  if(actas.length)pag.append(sec('Actas preparadas para revisar antes de firmar'),tablaInf(['Fecha','Acta','Estado'],actas.map(a=>[a.fecha,a.titulo,a.estado])),h('p',{class:'nota-inf',text:'¿Pueden revisarlas antes de que las firmen los socios? Las que modifican estatutos u otorgan poderes irán al notario.'}));
  // 8 · documentación
  const paraAse=fal.filter(f=>/200|303|390|111|115|190|180|347|232|dep[oó]sito|libro|cuentas|legaliz|Seguridad Social|extracto|contable/i.test(f.documento));
  pag.append(sec('Documentación que les pedimos',true),tablaInf(['Documento','Para qué'],(paraAse.length?paraAse:fal).map(f=>[f.documento,f.para||''])));
  pag.append(h('div',{class:'idea keep',text:'Gracias. Quedamos a su disposición para verlo juntos cuando les venga bien.'}));
  return el}
async function generarInformeAsesoria(){
  const ejS=h('input',{type:'number',value:new Date().getFullYear(),style:'width:110px'}),verS=h('select',{},[['externa','Versión para la asesoría (en tono de pregunta)'],['interna','Versión interna (con pesos y motivos)']].map(([v,t])=>h('option',{value:v,text:t}))),
    cl=h('input',{type:'checkbox',checked:true}),est=h('div',{class:'respuesta',text:'Elija el ejercicio y la versión.'}),prev=h('div',{class:'inf-prev'}),bGen=h('button',{class:'btn oro'},'Generar el informe'),bPdf=h('button',{class:'btn',disabled:true},'Descargar PDF');
  let el=null;const titulo=()=>`Asesoría · ${GRP.corto} · Cierre de ${ejS.value} y aprobación de cuentas (${verS.value==='interna'?'interno':'versión externa'} v1 ${new Date().toISOString().slice(0,10)})`;
  bGen.onclick=async()=>{bGen.disabled=true;est.textContent=cl.checked&&sample?'La IA está redactando las preguntas…':'Generando…';try{el=await construirInformeAsesoria({ej:ejS.value,version:verS.value,claude:cl.checked});prev.replaceChildren(el);bPdf.disabled=false;est.textContent='Listo. Revíselo y descárguelo en PDF.';await log('Informe para la asesoría generado ('+verS.value+')')}catch(e){est.textContent='No se ha podido generar: '+(e.message||e.code)}finally{bGen.disabled=false}};
  bPdf.onclick=async()=>{if(!el)return;est.textContent='Generando el PDF…';try{const blob=await pdfDeInforme(el,titulo());await window.A360.descargas.save({filename:titulo()+'.pdf',data:blob});est.textContent='Descargado.'}catch(e){est.textContent='No se ha podido: '+(e.message||e.code)}};
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',style:'max-width:1000px'},h('div',{class:'eyebrow',text:'Informe para la asesoría'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Cierre, aprobación de cuentas, riesgos y ahorro'}),
    h('div',{class:'fila',style:'gap:12px;flex-wrap:wrap;align-items:end'},h('label',{class:'campo'},h('span',{class:'nota',text:'Ejercicio que se cierra'}),ejS),h('label',{class:'campo'},h('span',{class:'nota',text:'Versión'}),verS),h('label',{class:'fila',style:'gap:6px'},cl,h('span',{text:'Redactar las preguntas con IA'}))),
    h('div',{class:'fila',style:'margin:10px 0'},bGen,bPdf),est,prev));
  if(!$('#dlg').open)$('#dlg').showModal()}

/* ---------- marco legal ---------- */
function marca(ok,parcial){return h('span',{class:'chip '+(ok?'verde':parcial?'ambar':'neutro'),text:ok?'Cumple':parcial?'Cerca':'No'})}
function pintarLegal(){
  const S2=aplicarSupuesto(ST.soc,supuesto).S;
  const hoy=participacionDe(ST.soc,[GRP.dom]), des=participacionDe(S2,[GRP.dom]);
  const iva=grupoFiscal(S2,GRP.dom,50.0001), is=grupoFiscal(S2,GRP.dom,75);
  $('#testTabla').replaceChildren(...ST.soc.filter(c=>c.documentada&&c.id!==GRP.dom).map(c=>{const a=hoy[c.id]||0,b=des[c.id]||0,vi=iva.pct[c.id]||0,vs=is.pct[c.id]||0;
    return h('tr',{},h('td',{text:c.corto}),h('td',{class:'num',text:pc(a)}),h('td',{class:'num '+(b-a>0.005?'sube':b-a<-0.005?'baja':''),text:pc(b)}),
      h('td',{},marca(b>=5,b>=3)),h('td',{},marca(iva.dentro.has(c.id),vi>=45),h('span',{class:'nota',text:' '+pc(vi)})),h('td',{},marca(is.dentro.has(c.id),vs>=65),h('span',{class:'nota',text:' '+pc(vs)})))}));
  pintarEstrategias();
  $('#listaNormas').replaceChildren(...(ST.nor||[]).map(n=>h('details',{class:'caja'},h('summary',{style:'cursor:pointer'},h('b',{style:'font-size:15.5px',text:n.norma}),' ',h('span',{class:'nota',text:n.ref})),
    h('div',{class:'tabla-wrap',style:'margin-top:10px'},h('table',{},h('thead',{},h('tr',{},h('th',{text:'Artículos'}),h('th',{text:'Qué dice'}),h('th',{text:'Cómo nos afecta'}))),h('tbody',{},(n.articulos||[]).map(a=>h('tr',{},h('td',{style:'white-space:nowrap;font-weight:600',text:a.art}),h('td',{text:a.que}),h('td',{text:a.efecto||''})))))))));
}

/* ---------- movimientos ---------- */
function pintarMovs(){
  const tot=ST.mov.length, hechos=ST.mov.filter(m=>m.estado==='hecho').length;
  $('#progMov').style.width=(tot?hechos/tot*100:0)+'%';$('#movResumen').textContent=`${hechos} de ${tot} hechos`;
  $('#listaMovs').replaceChildren(...ST.mov.map(m=>{const sel=h('select',{'aria-label':'Estado'},['pendiente','en marcha','hecho'].map(o=>h('option',{value:o,selected:m.estado===o,text:o})));
    sel.onchange=async()=>{if(!db)return;try{await db.doc('movimientos/'+m.id).update({estado:sel.value});await log(`Movimiento «${m.titulo}»: ${sel.value}`)}catch(e){toast('No se ha podido guardar')}};
    return h('div',{class:'caja mov'},h('div',{},h('div',{class:'eyebrow',text:`${nombreSoc(m.soc)} · ${m.plazo}`}),h('b',{style:'font-size:16px',text:m.titulo}),h('p',{class:'nota',style:'margin:4px 0 8px',text:m.detalle}),
      h('div',{class:'fila'},(m.riesgos||[]).map(rid=>{const r=ST.rie.find(x=>x.id===rid);return r?h('button',{class:'chip '+(r.estado==='resuelto'?'verde':r.nivel),style:'border:0;cursor:pointer',onclick:()=>abrirRiesgo(rid),text:r.titulo}):null}))),sel)}));
}

/* ---------- Atalaya · multiempresa y empezar en cero ---------- */
// La cabecera del grupo y la familia salen de los datos de la empresa, no del código
function actualizarGRP(){
  const E=window.A360.empresa||{};
  const cfg=ST.cfg||{},g=cfg.grupo||{};
  GRP.nombre=g.nombre||E.nombre||'Grupo';GRP.corto=g.corto||g.nombre||E.corto||GRP.nombre;GRP.contexto=cfg.contexto||E.contexto||'grupo familiar que usa el Mapa societario de Atalaya 360°';GRP.conNombre=!!g.nombre;
  const esSocioDeOtra=new Set(ST.soc.flatMap(c=>(c.socios||[]).map(s=>s.ref)).filter(Boolean));
  const cand=candidatoCabecera(),cab=(cfg.cabecera&&socById(cfg.cabecera))||(cand&&socById(cand.id))||ST.soc[0];
  GRP.dom=cab?cab.id:'';GRP.familia.splice(0,GRP.familia.length,...ST.per.filter(esFamilia).map(p=>p.id));GRP.domCorto=cab?cab.corto:'';GRP.prefijo=(GRP.corto||'').slice(0,10);
  GRP.compradores=[[GRP.dom,'La propia sociedad cabecera'],...ST.per.filter(esFamilia).map(p=>[p.id,p.nombre]),['inversor','Un inversor externo']];
  if(!sel||(!socById(sel)&&!ST.per.find(p=>p.id===sel)))sel=GRP.dom;
  if(!SOCX.id||!socById(SOCX.id))SOCX=socxDe(socById(GRP.dom)||ST.soc.find(c=>c.documentada)||ST.soc[0]);else SOCX=socxDe(socById(SOCX.id));
  const t=$('#titMapa');if(t)t.replaceChildren('Mapa societario ',h('em',{text:GRP.corto}),' ',h('button',{class:'btn tit-editar',type:'button',id:'grupoEditar',title:'Cambiar el nombre del grupo','aria-label':'Cambiar el nombre del grupo',onclick:editarGrupo},'✎'));
  pintarCabecera();
  const sv=$('#red');if(sv)sv.setAttribute('aria-label','Mapa de '+GRP.nombre);
}
/* Quién se dibuja arriba: la familia. Es quien tiene participaciones en la cabecera o quien usted haya marcado; los demás socios
   (compradores, terceros…) se ven al pulsar cada sociedad, en su ficha. Las personas puestas a mano (con su papel o su sitio
   en el dibujo, como en la empresa modelo) se respetan. */
const deLectura=p=>!!p.de_lectura||(String(p.id).startsWith('p-')&&!p.rol);
function esFamilia(p){
  if(p.familia===false)return false;if(!deLectura(p))return true;
  const M=window.A360Reconstruir,marc=(ST.cfg||{}).familia;if(Array.isArray(marc)&&marc.length)return marc.some(n=>M.mismaPersona(n,p.completo||p.nombre));
  const cab=socById(GRP.dom);return !!cab&&(cab.socios||[]).some(x=>x.ref===p.id)}
const perDibujo=()=>ST.per.filter(p=>!deLectura(p)||esFamilia(p));
// Colocación automática: la familia arriba, la cabecera sola debajo y el resto por escalones de propiedad, cada sociedad cerca
// de su dueña. Lo que todavía no enlaza con la cabecera va en una última fila, con su rótulo.
let sinEnlazar=null;
function autoPos(){
  const SOC=socDibujo(),cabS=(socById(GRP.dom)||{}).socios||[],puesto=p=>{const i=cabS.findIndex(x=>x.ref===p.id);return i<0?99:i},PER=perDibujo().sort((a,b)=>puesto(a)-puesto(b));sinEnlazar=null;
  const falta=SOC.some(c=>c.x==null||c.y==null||c._auto)||PER.some(p=>p.x==null||p.y==null||p._auto);if(!falta)return;
  const cab=SOC.find(c=>c.id===GRP.dom),fijas=SOC.some(c=>c.x!=null&&!c._auto),esta=new Set(SOC.map(c=>c.id)),padres=c=>(c.socios||[]).map(x=>x.ref).filter(r=>esta.has(r)&&r!==c.id);
  const dentro=new Set(cab?[cab.id]:[]);for(let mas=true;mas;){mas=false;for(const c of SOC)if(!dentro.has(c.id)&&(padres(c).some(r=>dentro.has(r))||(c.socios||[]).some(x=>PER.some(p=>p.id===x.ref)))){dentro.add(c.id);mas=true}}
  const nivel={},niv=(c,v)=>{if(nivel[c.id]!=null)return nivel[c.id];if(v.includes(c.id))return 1;if(c===cab)return nivel[c.id]=1;const P=padres(c).filter(r=>dentro.has(r)).map(r=>niv(socById(r),v.concat(c.id)));return nivel[c.id]=Math.max(cab?2:1,...P.map(n=>n+1))};
  const filas={};for(const c of SOC){if(cab&&!dentro.has(c.id)){(filas[99]=filas[99]||[]).push(c);continue}const n=niv(c,[]);(filas[n]=filas[n]||[]).push(c)}
  const ks=Object.keys(filas).map(Number).sort((a,b)=>a-b),ancho=Math.max(1000,...ks.map(k=>filas[k].length*185)),x={};
  const y0=PER.length?195:80,poner=(o,px,py)=>{if(o.x==null||o.y==null||o._auto){o.x=Math.round(px);o.y=Math.round(py);if(!fijas)o._auto=true}};
  ks.forEach((k,i)=>{const F=filas[k],bar=c=>{const P=padres(c).filter(r=>x[r]!=null);return P.length?P.reduce((a,r)=>a+x[r],0)/P.length:ancho/2};
    F.sort((a,b)=>bar(a)-bar(b)).forEach((c,n)=>{x[c.id]=ancho*(n+0.5)/F.length;poner(c,x[c.id],y0+i*135)});if(k===99)sinEnlazar=y0+i*135-44});
  const cx=cab&&cab.x!=null?cab.x:ancho/2,paso=Math.min(130,(ancho-60)/Math.max(PER.length,1));PER.forEach((p,i)=>poner(p,cx+(i-(PER.length-1)/2)*paso,60));
}
// Dos sociedades guardadas en el mismo sitio se taparían: la segunda se dibuja justo a la derecha (150 × 64 cada caja)
function separarCajas(){const P=[];for(const c of socDibujo().slice().sort((a,b)=>a.y-b.y||a.x-b.x)){let q;while((q=P.find(o=>Math.abs(o.y-c.y)<68&&Math.abs(o.x-c.x)<154)))c.x=q.x+162;P.push(c)}}
// Ancho del dibujo: 1000 o lo que pidan las posiciones guardadas (un grupo grande no se amontona)
function anchoMapa(){return Math.max(1000,...socDibujo().map(c=>(c.x||0)+95),...perDibujo().map(p=>(p.x||0)+70))}
function altoMapa(){const ys=[...socDibujo().map(c=>c.y||0),...perDibujo().map(p=>p.y||0),600];return Math.max(...ys)+80}
// Estado vacío: la empresa recién creada se construye con sus documentos
function pintarVacio(){
  $('#carga').hidden=true;$$('.vista').forEach(x=>x.hidden=true);$('#tabs').hidden=true;
  let v=$('#vacio');if(!v){v=h('section',{id:'vacio',class:'vacio-empresa'});$('main .wrap').prepend(v)}
  v.hidden=false;
  // Se construye una vez por estado (con o sin nombre de grupo): las actualizaciones del mapa no borran lo que se escribe
  const clave=GRP.conNombre?'con:'+GRP.nombre:'sin';if(v.dataset.clave===clave)return;v.dataset.clave=clave;
  const otras=h('div',{class:'fila',style:'gap:8px;flex-wrap:wrap'});
  const g=(ST.cfg&&ST.cfg.grupo)||{},E=window.A360.empresa||{};
  const inN=h('input',{type:'text',id:'vacioGrupo',value:g.nombre||'','aria-label':'Nombre del grupo',placeholder:'Por ejemplo: Grupo Ribera, o el nombre de la patrimonial'});
  const bN=h('button',{class:'btn oro',type:'button',id:'vacioGrupoGuardar',onclick:async()=>{const n=inN.value.trim();if(!n){toast('Escriba el nombre del grupo.');inN.focus();return}if(!db)return;bN.disabled=true;try{await cfgGuardar({grupo:{nombre:n,corto:n.slice(0,28)}});await log('Nombre del grupo: '+n)}catch(e){toast('No se ha podido guardar: '+(e.message||e.code));bN.disabled=false}}},'Guardar el nombre');
  const paso1=GRP.conNombre?h('div',{class:'paso-grupo hecho'},h('span',{class:'eyebrow',text:'1 · Grupo'}),h('b',{text:GRP.nombre}),h('button',{class:'btn',type:'button',onclick:editarGrupo},'Cambiar el nombre'))
    :h('div',{class:'paso-grupo',id:'vacioPasoGrupo'},h('span',{class:'eyebrow',text:'1 · ¿Cómo se llama el grupo?'}),h('p',{class:'nota',style:'margin:0',text:'El mapa es siempre un grupo: todas las sociedades de la familia o del cliente en el mismo mapa. Ponga el nombre con el que lo conocen (puede ser el de la sociedad patrimonial). Saldrá en el título y en los informes, y se puede cambiar después.'}),h('div',{class:'fila'},inN,bN),E.nombre&&E.nombre!=='Mi empresa'?h('span',{class:'nota',text:'Si no lo escribe, se usa «'+E.nombre+'».'}):null);
  inN.onkeydown=e=>{if(e.key==='Enter')bN.click()};
  v.replaceChildren(h('div',{class:'eyebrow',text:'Empezar en cero'}),h('h2',{text:'Construya el mapa del grupo con sus escrituras'}),paso1,
    h('span',{class:'eyebrow',text:'2 · Escrituras'}),
    h('p',{class:'nota',text:'El mapa se dibuja solo con lo que dicen los documentos: mandan las escrituras. Puede subir todas a la vez (constituciones, compraventas, ampliaciones y nombramientos de todas las sociedades): se ordenan por fecha y «Leer todas» las lee seguidas, todas las páginas de cada una; al terminar se le enseña un solo borrador del mapa con todas y nada se escribe hasta que pulse «Crear el mapa».'}),
    h('ol',{class:'pasos-vacio'},h('li',{},h('b',{text:'Conecte la carpeta'}),' donde guarda las escrituras del grupo (PDF con texto o escaneado, o fotos de las páginas) o súbalas sueltas: puede elegir muchas a la vez, arrastrarlas aquí y añadir más mientras se leen. Al actualizar la carpeta solo se lee lo nuevo o lo modificado.'),h('li',{},h('b',{text:'Revise el borrador del mapa'}),': sociedades, socios a lo largo del tiempo, cargos, lo que no cuadra entre escrituras, la cabecera propuesta y los hallazgos con su página. Si lo prefiere, puede revisarlas una a una.'),h('li',{},h('b',{text:'Cree el mapa'}),' y siga con las líneas a corregir: riesgos, actas, movimientos y documentación, por peso y plazo.')),
    h('div',{class:'fila',style:'gap:10px;flex-wrap:wrap;margin-top:12px'},
      carpetaBloqueada()?null:h('button',{class:'btn oro btn-grande',id:'vacioDesplegar',type:'button',onclick:()=>desplegar(),'data-ayuda':'Elija la carpeta del grupo: se revisa entera, con todas sus subcarpetas, y sus escrituras pasan a la cola por fecha. Le dice cuántas consultas de IA costará y, al confirmar, las lee, prepara el borrador y crea el mapa.'},'Desplegar la estructura desde la carpeta'),
      carpetaBloqueada()?null:h('button',{class:'btn',id:'vacioCarpeta',type:'button',onclick:abrirCarpeta,'data-ayuda':'Elige la carpeta de su ordenador o de Google Drive donde están las escrituras. Sus archivos pasan a la cola; no se leen con IA hasta que pulse «Leer todas».'},'Conectar la carpeta del grupo'),
      h('button',{class:carpetaBloqueada()?'btn oro':'btn',id:'vacioSubir',type:'button',onclick:()=>elegirFichero({}),'data-ayuda':'Elige uno o varios PDF o fotos de su ordenador. Se añaden a la cola de escrituras; no se leen con IA hasta que pulse «Leer todas».'},'Subir escrituras sueltas'),
      h('button',{class:'btn',type:'button',onclick:nuevaSociedadManual,'data-ayuda':'Crea una sociedad escribiendo sus datos, sin escritura. Queda marcada «sin escrituras» hasta que suba su constitución.'},'Crear una sociedad a mano')),
    sample?'':h('p',{class:'aviso-modo',text:SIN_IA}),
    h('p',{class:'nota',text:'Los archivos se leen en su navegador. En Atalaya se guardan el texto de las escrituras, los datos que usted confirme y las imágenes de sus páginas, para enseñarle dónde está cada dato. El PDF original no se sube.'}),otras);
  if(window.A360.otrasConMapa)window.A360.otrasConMapa().then(L=>{if(L.length)otras.replaceChildren(h('span',{class:'nota',text:'Otros grupos de su cuenta con mapa:'}),...L.map(x=>h('button',{class:'btn',onclick:()=>window.Atalaya.platform.empresas.cambiar(x.id)},'Ver el mapa de '+x.nombre)))});
}
function nuevaSociedadManual(){
  const f={nombre:h('input',{type:'text',placeholder:'Denominación social'}),cif:h('input',{type:'text',placeholder:'CIF'}),capital:h('input',{type:'number',placeholder:'Capital (€)'}),part:h('input',{type:'number',placeholder:'Número de participaciones'}),admin:h('input',{type:'text',placeholder:'Administración'})};
  const b=h('button',{class:'btn oro'},'Crear');
  b.onclick=async()=>{const n=f.nombre.value.trim();if(!n){toast('Escriba la denominación');return}const id='s'+Date.now().toString(36);
    try{await db.doc('sociedades/'+id).set({id,nombre:n,corto:n.replace(/,?\s*S\.?[LA]\.?U?\.?$/i,'').slice(0,22),cif:f.cif.value.trim(),capital:+f.capital.value||null,participaciones:+f.part.value||null,nominal:null,admin:f.admin.value.trim(),papel:'Creada a mano: pendiente de escrituras',socios:[],documentada:false,valor:null});
    await log('Sociedad creada a mano: '+n);$('#dlg').close();toast('Sociedad creada. Suba su escritura de constitución para completarla.')}catch(e){toast('No se ha podido crear: '+(e.message||e.code))}};
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Nueva sociedad'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:'Crear una sociedad a mano'}),
    h('p',{class:'nota',text:'Queda marcada «sin escrituras» hasta que suba su constitución: el mapa no da por buenos datos sin documento.'}),
    h('div',{class:'form-g'},...Object.values(f),b)));$('#dlg').showModal();
}
/* Barra de Atalaya: empresa activa y contador de créditos */
function pintarBarraAtalaya(){
  const C=window.A360.contador;const bc=$('#btnCreditos');if(!C||!bc)return;
  if(!sample){bc.hidden=false;$('#credTxt').textContent='IA no disponible';bc.title=SIN_IA;bc.onclick=()=>toast(SIN_IA);return}
  C.onCambio(r=>{$('#credTxt').textContent=r.texto;const bar=$('#credBar');bar.style.width=Math.min(100,r.pct)+'%';bar.style.background=r.pct>=90?'var(--rojo)':r.pct>=70?'var(--ambar)':'var(--gold)';bc.title=r.detalle});
  bc.onclick=()=>{const r=C.resumen();
    $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Uso de IA · '+GRP.nombre}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:`${Math.round(r.pct)} % de la IA disponible`}),
      h('div',{class:'progreso',style:'margin:10px 0'},h('i',{style:`width:${Math.min(100,r.pct)}%`})),
      h('p',{class:'nota',text:r.detalle}),
      h('p',{class:'nota',text:'Es la misma cuota de IA que el resto de Atalaya. En el mapa, una pregunta cuenta como una consulta; leer una escritura o redactar un acta a fondo, como dos; cada cuatro páginas escaneadas que se leen como imagen suman una más, y un documento muy largo, otra (como mucho, seis por lectura). Los PDF con texto se leen sin imágenes y gastan menos.'}),
      h('p',{class:'nota',text:'Al llegar al límite se paran las lecturas con IA; el resto del mapa sigue funcionando.'})));$('#dlg').showModal()};
}
function selSocActas(){const L=ST.soc.filter(c=>c.documentada);if(L.length<2)return null;return h('select',{'aria-label':'Sociedad del acta',style:'width:auto',onchange:e=>{SOCX=socxDe(socById(e.target.value));pintarActas()}},L.map(c=>h('option',{value:c.id,selected:c.id===SOCX.id,text:c.corto})))}
// Cada socio leído de una escritura se enlaza con su nodo: sociedad del mapa o persona
async function refSocio(x){const n=String(x.nombre||'').trim(),nn=slug(n);
  const ns=nrmSoc(n),soc=ST.soc.find(c=>slug(c.nombre)===nn||slug(c.corto)===nn||(ns&&(nrmSoc(c.nombre)===ns||(c.nombres_anteriores||[]).some(a=>nrmSoc(a)===ns))));if(soc)return {ref:soc.id,tipo:'grupo'};
  if(x.es_sociedad)return {ref:null,tipo:'tercero'};
  // Salir en una escritura no hace a nadie de la familia: lo es quien es socio de la cabecera (o quien usted marque)
  const ya=ST.per.find(p=>p.id==='p-'+nn||window.A360Reconstruir.mismaPersona(p.completo||'',n));
  if(ya)return {ref:ya.id,tipo:ya.familia===false?'tercero':'familia'};
  const id='p-'+nn,corto=n.replace(/^(don|doña|d\.|dña\.)\s+/i,'').split(/\s+/)[0];await db.doc('personas/'+id).set({id,nombre:corto,completo:n,familia:false,de_lectura:true});
  return {ref:id,tipo:'tercero'}}
async function sociosConRef(L,nombre){const out=[];for(const x of L){const r=await refSocio(x);out.push({nombre:x.nombre,pct:x.pct==null?null:+x.pct,part:x.participaciones??null,tipo:r.tipo,ref:r.ref,nota:'Leído de '+nombre})}return out}

/* ---------- escrituras: cola de lectura, páginas guardadas y visor ----------
   Cola: se eligen muchas escrituras a la vez y se pueden añadir más mientras se leen (botón «Añadir más escrituras» o
   arrastrándolas). Cada una se prepara en el navegador (texto y posición de cada línea con pdf.js) y «Leer todas» las lee
   con IA seguidas, todas sus páginas (por partes, ver «Lectura completa»), por fecha (la constitución primero): la que no se puede leer se marca y se sigue; sin cuota de IA (429)
   la lectura se para, dice cuántas faltan y sigue después sin volver a leer lo leído (cada propuesta se guarda en
   «config/lectura-<huella del archivo>»). Al terminar se enseña un solo borrador del mapa (ver «lectura en bloque») y nada
   cambia en el mapa hasta «Crear el mapa». La revisión una a una («Revisar una a una») sigue disponible. Al aplicar o registrar una escritura se guardan en Atalaya las imágenes de sus páginas (JPEG
   de unos 1.000 px de ancho, un documento por página «paginas/<escritura>_<n>», con el texto y la posición de cada línea
   para subrayar el pasaje citado). Imágenes guardadas (no confundir con la lectura, que es completa): escrituras de hasta
   PAG_TODAS páginas, todas; más largas, las primeras y las citadas.
   Siempre dentro del espacio del mapa de la empresa (se deja un margen para los datos). */
const hijos=(el,...k)=>el.replaceChildren(...k.flat().filter(x=>x!=null&&x!==false&&x!==''));
const PAG_TODAS=20, PAG_PRIMERAS=3, PAG_ANCHO=1000, PAG_OBJETIVO=220*1024, PAG_MAX_CHARS=300*1024, PAG_RESTO=0.55;
let COLA=[], colaN=0, colaArrancada=false, colaVista=null, cadenaAna=Promise.resolve();
// Lectura en bloque: «Leer todas» lee la cola entera sin parar; al terminar se enseña un solo borrador del mapa
let modoLote=false, lotePausa=null, loteRes=null, colaCreando=false, SIMULANDO=false;
const ESTADO_COLA={preparando:'Abriendo el archivo',pendiente:'Añadida · sin leer',leyendo:'Leyendo con IA',propuesta:'Leída · por revisar',aplicada:'En el mapa',saltada:'Saltada',error:'No se ha podido leer',falta_archivo:'Falta el archivo'};
const CHIP_COLA={preparando:'neutro',pendiente:'neutro',leyendo:'ambar',propuesta:'oro',aplicada:'verde',saltada:'gris',error:'rojo',falta_archivo:'gris'};
const nrm=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const nrmSoc=t=>nrm(t).replace(/\b(s l u|s l|sl|slu|s a u|s a|sa|sau|sociedad limitada|sociedad anonima|unipersonal|ejemplo)\b/g,' ').replace(/\s+/g,' ').trim();
const esEscritura=f=>/pdf$/i.test(f.type||'')||/\.pdf$/i.test(f.name)||/^image\/(jpeg|png|webp)/i.test(f.type||'')||/\.(jpe?g|png|webp)$/i.test(f.name);
async function pdfjs(){await window.A360.lib('pdf');if(!pdfjs.w){try{pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob(["importScripts('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js')"],{type:'text/javascript'}));pdfjs.w=1}catch(e){}}return pdfjsLib}
const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function fechaDeTexto(t){t=String(t||'');let m=t.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+de(?:l)?\s+(\d{4})/i);
  if(m)return `${m[3]}-${String(MESES.indexOf(m[2].toLowerCase().replace('setiembre','septiembre'))+1).padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  m=t.match(/\b(19\d\d|20\d\d)-(\d{2})-(\d{2})\b/);if(m)return m[0];
  m=t.match(/\b(\d{1,2})[\/.](\d{1,2})[\/.]((?:19|20)\d\d)\b/);return m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:null}
// Líneas de texto de una página con su posición (fracciones de la página): [x, y, ancho, alto, texto]
function lineasDe(items,vp,L){const W=vp.width,H=vp.height,out=[],r4=v=>Math.round(v*10000)/10000;
  for(const it of items){if(!it.str||!it.str.trim())continue;const t=L.Util.transform(vp.transform,it.transform),fh=Math.hypot(t[2],t[3])||10,x=t[4],y=t[5]-fh*0.9,w=it.width*(vp.scale||1);
    const u=out[out.length-1];if(u&&Math.abs(u.y-y)<fh*0.5&&x>=u.x-1){u.w=Math.max(u.w,x+w-u.x);u.t+=(/\s$/.test(u.t)||/^\s/.test(it.str)?'':' ')+it.str}else out.push({x,y,w,h:fh*1.25,t:it.str})}
  return out.map(o=>[r4(o.x/W),r4(o.y/H),r4(o.w/W),r4(o.h/H),o.t.trim().slice(0,400)])}
// Dónde está el pasaje citado en las líneas de la página: el texto seguido y, si no aparece tal cual, las líneas con sus palabras
function localizar(lineas,cita){
  if(!lineas||!lineas.length||!cita)return null;const q=nrm(cita);if(q.length<8)return null;
  let txt='';const ini=lineas.map(l=>{const i=txt.length;txt+=nrm(l[4])+' ';return i});
  const pos=txt.indexOf(q);
  if(pos>=0){const fin=pos+q.length;return lineas.filter((l,i)=>{const a=ini[i],b=i+1<ini.length?ini[i+1]:txt.length;return b>pos&&a<fin}).map(l=>l.slice(0,4))}
  const pals=new Set(q.split(' ').filter(w=>w.length>3));if(pals.size<3)return null;
  const sc=lineas.map(l=>{const ws=nrm(l[4]).split(' ').filter(w=>w.length>3);return {hit:ws.filter(w=>pals.has(w)).length,tot:ws.length||1}});
  let bi=0;sc.forEach((x,i)=>{if(x.hit>sc[bi].hit)bi=i});if(sc[bi].hit<3)return null;
  const vale=i=>sc[i].hit>=2&&sc[i].hit/sc[i].tot>=0.5;let a=bi,b=bi;while(a>0&&vale(a-1))a--;while(b<sc.length-1&&vale(b+1))b++;
  const cub=new Set();for(let i=a;i<=b;i++)nrm(lineas[i][4]).split(' ').forEach(w=>{if(pals.has(w))cub.add(w)});
  return cub.size>=pals.size*0.6?lineas.slice(a,b+1).map(l=>l.slice(0,4)):null}
const cajaValida=c=>Array.isArray(c)&&c.length===4&&c.every(v=>typeof v==='number'&&v>=0&&v<=1)&&c[2]>c[0]&&c[3]>c[1];

// Abre un PDF o una foto en el navegador: sus páginas, su texto y qué páginas casi no lo tienen (sin IA)
async function abrirArchivo(f){
  if(!/pdf/i.test(f.type||'')&&!/\.pdf$/i.test(f.name))return {tipo:'imagen',paginas:1,conTexto:false,md:null,chars:0,lineas:[[]]};
  const L=await pdfjs();const pdf=await L.getDocument({data:await f.arrayBuffer()}).promise;const lineas=[],textos=[],sinTexto=[];let md=`# ${f.name}\n`,chars=0;
      for(let i=1;i<=pdf.numPages;i++){const pg=await pdf.getPage(i),vp=pg.getViewport({scale:1}),tc=await pg.getTextContent();
        const t=tc.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('').replace(/[ \t]+/g,' ').trim();chars+=t.length;if(t.length<SIN_TEXTO)sinTexto.push(i);textos.push(`\n## Página ${i}\n\n${t}\n`);md+=textos[i-1];lineas.push(lineasDe(tc.items,vp,L))}
      return {tipo:'pdf',pdf,paginas:pdf.numPages,conTexto:chars/pdf.numPages>300,md,chars,lineas,textos,sinTexto}}
/* Biblioteca de la empresa (js/biblioteca.js): documentos ya convertidos a texto. El mapa lee ese texto en lugar de volver a
   mandar a la IA las imágenes de un escaneo. Las fichas se piden una vez y se renuevan al abrir la cola o «Completar» */
const BIB={docs:null,t:0};
const bibRuta=()=>`/biblioteca/${encodeURIComponent(window.A360.empresaServidor)}`;
async function fichasBib(){if(window.A360.modo!=='atalaya'||esModelo()||!PL())return {};if(!BIB.docs||Date.now()-BIB.t>60000){try{BIB.docs=(await PL().api(bibRuta())).docs||{};BIB.t=Date.now()}catch(e){console.warn('Biblioteca',e);BIB.docs=BIB.docs||{}}}return BIB.docs}
const textoBib=async id=>(await PL().api(`${bibRuta()}/${id}/texto`)).paginas;
// Una página que la IA ya copió cuenta como leída aunque tenga poco texto (una portada, una página en blanco)
function anaBib(ana,d,P){const N=P.length;ana.textos=P.map((t,i)=>`\n## Página ${i+1}\n\n${t}\n`);ana.md=`# ${ana.nombre||''}\n`+ana.textos.join('');ana.chars=P.reduce((a,t)=>a+t.length,0);ana.sinTexto=(d.sin_texto||[]).slice();ana.conTexto=ana.sinTexto.length<N;ana.deBiblioteca=true;return ana}
/* Preparación en el navegador: páginas, texto, posición de las líneas, fecha y tipo aproximados (sin IA) */
async function analizar(it){
  const f=it.file;it.estado='preparando';pintarCola();
  // Huella del archivo: si ya se leyó (antes de un límite de IA o de cerrar la página), no se vuelve a leer
  if(!it.lecId)it.lecId=await huellaDe(f);
  const otro=COLA.find(x=>x!==it&&x.lecId===it.lecId&&x.tipo===it.tipo);
  if(otro){COLA.splice(COLA.indexOf(it),1);
    if(otro.file){toast(`«${it.nombre}» ya está en la cola.`);pintarCola();return}
    otro.file=f;otro.nombre=it.nombre;otro.sinArchivo=false;if(!otro.ctx.archivo&&it.ctx.archivo)otro.ctx=it.ctx;it=otro}
  try{
    it.ana=await abrirArchivo(f);
    // Un escaneo que la biblioteca ya tiene en texto (mismo contenido): se lee ese texto
    if((it.ana.sinTexto&&it.ana.sinTexto.length)||it.ana.tipo==='imagen'){const B=await fichasBib(),h=it.lecId.slice(8),k=h.length>=32&&Object.keys(B).find(k=>B[k].sha&&B[k].sha.startsWith(h)),d=k&&B[k];
      if(d&&d.paginas===it.ana.paginas&&(d.por_ia||[]).length){it.ana.nombre=f.name;if(it.ana.tipo==='imagen'){if(!d.sin_texto.length)it.ana.tipo='pdf',it.ana.foto=true}if(it.ana.tipo!=='imagen')anaBib(it.ana,d,await textoBib(k))}}
    const txt=(it.ana.md||'').slice(0,8000);it.fecha=fechaDeTexto(f.name)||fechaDeTexto(txt);it.constitucion=/constituci[oó]n/i.test(f.name+' '+txt.slice(0,3000));if(!it.anio)it.anio=anioDeRuta(it.ruta||f.name);
    it.paginas=it.ana.paginas;it.error='';
    const g=lecturaGuardada(it.lecId);
    if(it.r&&['propuesta','saltada'].includes(it.estado)){/* lectura recuperada: se le devuelve el archivo */}
    else if(g&&g.r&&['propuesta','saltada'].includes(g.estado)){it.r=g.r;it.estado=g.estado;it.sinLeer=g.sinLeer||null}
    else{it.estado='pendiente';if(!it.parcial&&g&&g.parcial)it.parcial=g.parcial;if(!g||g.estado!=='pendiente')guardarLectura(it)}
  }catch(e){it.estado='error';it.error='No se ha podido abrir el archivo: '+(e.message||e);guardarLectura(it)}
  ordenarCola();pintarCola();trabajarCola();
}
async function huellaDe(f){
  try{const d=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());return 'lectura-'+[...new Uint8Array(d)].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('')}
  catch(e){return ('lectura-'+nrm(f.name).replace(/ /g,'-')).slice(0,90)+'-'+f.size}}
/* Lecturas guardadas: cada propuesta leída se guarda en «config/lectura-<huella>» (no es el mapa: es el borrador de la
   lectura) para que cerrar la página o quedarse sin IA no la pierda. Se borra al aplicarla o al crear el mapa. */
const lecturaGuardada=id=>(ST.lec||[]).find(x=>x.id===id)||null;
function guardarLectura(it){const p=(it._guarda||Promise.resolve()).then(()=>guardarLectura1(it));it._guarda=p;return p}
async function guardarLectura1(it){
  if(it.guarda)return it.guarda(it);
  if(!db||!it.lecId||SIMULANDO)return;
  const cx=it.ctx||{};
  // Una lectura a medias se guarda como pendiente (con lo leído en «parcial»): si se cierra la página, vuelve a la cola
  try{await db.doc('config/'+it.lecId).set({id:it.lecId,nombre:it.nombre,bytes:it.file?it.file.size:(it.bytes||null),tipo:it.tipo,estado:it.estado==='leyendo'?'pendiente':it.estado,r:it.r||null,error:it.error||'',fecha:it.fecha||null,constitucion:!!it.constitucion,paginas:it.paginas||(it.ana&&it.ana.paginas)||null,
    ctx:{soc:cx.soc||'',archivo:cx.archivo||null,faltante:cx.faltante?{id:cx.faltante.id,documento:cx.faltante.documento}:null},parcial:it.parcial||null,sinLeer:it.sinLeer&&it.sinLeer.length?it.sinLeer:null,leida:new Date().toISOString()})}
  catch(e){console.warn('No se ha podido guardar la lectura',e)}}
async function borrarLectura(it){if(!db||!it.lecId||!lecturaGuardada(it.lecId))return;try{await db.doc('config/'+it.lecId).delete()}catch(e){console.warn(e)}}
// Al abrir el mapa vuelven a la cola las lecturas guardadas (sin el archivo: los datos sirven; para ver o guardar las
// páginas hay que volver a añadirlo, y entonces se le une sin leerlo otra vez)
function reconstruirCola(){
  let n=0;
  for(const g of ST.lec||[]){if(!['propuesta','saltada','error','pendiente'].includes(g.estado)||COLA.some(x=>x.lecId===g.id))continue;
    // Una escritura que quedó sin leer (la IA se acabó y se cerró la página) espera a que se vuelva a añadir su archivo
    COLA.push({id:'q'+(++colaN),n:colaN,file:null,sinArchivo:true,lecId:g.id,nombre:g.nombre||'Escritura',bytes:g.bytes,tipo:g.tipo||'escritura',estado:g.estado==='pendiente'?'falta_archivo':g.estado,r:g.r||null,parcial:g.parcial||null,sinLeer:g.sinLeer||null,error:g.error||'',fecha:g.fecha||null,constitucion:!!g.constitucion,paginas:g.paginas||null,ctx:Object.assign({},g.ctx||{}),lote:true});n++}
  if(n){ordenarCola();pintarCola()}}
/* Lectura completa: la IA lee TODAS las páginas de cada escritura, por partes. Un PDF escaneado va en partes de
   LECT_PAGINAS páginas como imagen (el máximo que admite el servidor en una consulta); uno con texto, en partes de páginas
   enteras de hasta LECT_CHARS caracteres. Las partes se leen a la vez, cada una por separado, y el código las une (ver
   leerConIA); cada parte leída se guarda (lectura a medias en «parcial»: un límite de IA a mitad de una escritura no obliga
   a leer otra vez lo ya leído). Una escritura que cabe en una parte se lee con una sola consulta. */
// En un PDF con texto, las páginas casi sin texto (anexos escaneados, firmas) van además como imagen en su parte
const LECT_PAGINAS=20, LECT_CHARS=60000, SIN_TEXTO=80;
function tramosDe(a){
  if(!a||a.tipo==='imagen'||!a.paginas)return [{desde:1,hasta:1}];
  const N=a.paginas,out=[];
  if(!a.conTexto){for(let d=1;d<=N;d+=LECT_PAGINAS)out.push({desde:d,hasta:Math.min(N,d+LECT_PAGINAS-1)});return out}
  const T=a.textos||[],V=new Set(a.sinTexto||[]);if(!T.length||((a.md||'').length<=LECT_CHARS&&V.size<=LECT_PAGINAS))return [{desde:1,hasta:N}];
  let d=1,len=0,im=0;
  for(let i=1;i<=N;i++){const l=(T[i-1]||'').length,v=V.has(i)?1:0;if(i>d&&(len+l>LECT_CHARS||im+v>LECT_PAGINAS)){out.push({desde:d,hasta:i-1});d=i;len=0;im=0}len+=l;im+=v}
  out.push({desde:d,hasta:N});return out}
const imagenesDeTramo=(a,t)=>a&&a.conTexto?(a.sinTexto||[]).filter(n=>n>=t.desde&&n<=t.hasta):[];
// Partes ya leídas de una lectura a medias (solo si es del mismo archivo y con las mismas partes): sus índices
function partesLeidas(it,tr){const a=it.ana;if(!a||!it.parcial)return new Set();return new Set(Object.keys(window.A360Lectura.parcialNormal(it.parcial,a.paginas,tr.length).res).map(Number))}
// Consultas de IA que gastará la lectura (mismos pesos que el servidor: 2 por lectura a fondo y 1 más cada 4 páginas en imagen, por parte)
function costeDe(it){const a=it.ana;if(!a)return 2;if(a.tipo==='imagen')return 3;const tr=tramosDe(a);
  const ya=partesLeidas(it,tr);return tr.filter((t,k)=>!ya.has(k)).reduce((s,t)=>{const n=a.conTexto?imagenesDeTramo(a,t).length:t.hasta-t.desde+1;return s+Math.min(6,2+Math.ceil(n/4))},0)}
function claveCola(it){const r=it.r||{},f=r.fecha||it.fecha,con=/constituci/i.test(r.tipo||'')||(!r.tipo&&it.constitucion);return (f||(con?'0000':it.anio?it.anio+'-99':'9999'))+(con?'0':'1')+String(it.n).padStart(6,'0')}
function ordenarCola(){COLA.sort((a,b)=>claveCola(a).localeCompare(claveCola(b)))}

/* Imagen de una página (JPEG que cabe holgado en un documento del mapa), con caché por elemento de la cola */
async function paginaDe(it,n){
  it.img=it.img||{};if(it.img[n]!==undefined)return it.img[n];
  if(it.traer)return it.img[n]=await it.traer(n);
  const a=it.ana;let src;
  try{if(a.tipo==='imagen'||a.foto)src=await createImageBitmap(it.file);
    else{const pg=await a.pdf.getPage(n),v1=pg.getViewport({scale:1}),vp=pg.getViewport({scale:PAG_ANCHO/v1.width}),cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
      const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);await pg.render({canvasContext:g,viewport:vp}).promise;src=cv}
    // De más calidad a menos hasta unos 220 KB por página (como mucho 300 KB): un documento del mapa admite 512 KB
    let menor=null;
    for(const [ancho,q] of [[PAG_ANCHO,0.55],[PAG_ANCHO,0.42],[850,0.4],[750,0.34],[650,0.3]]){
      const f=Math.min(1,ancho/src.width),cv=document.createElement('canvas');cv.width=Math.round(src.width*f);cv.height=Math.round(src.height*f);
      const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(src,0,0,cv.width,cv.height);
      const url=cv.toDataURL('image/jpeg',q),x={img:url,w:cv.width,h:cv.height};if(url.length<=PAG_OBJETIVO)return it.img[n]=x;if(!menor||url.length<menor.img.length)menor=x}
    if(menor&&menor.img.length<=PAG_MAX_CHARS)return it.img[n]=menor;
  }catch(e){console.warn(e)}
  return it.img[n]=null}
const aBlob=async url=>{const [cab,b]=url.split(','),bin=atob(b),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:(cab.match(/data:([^;]+)/)||[])[1]||'image/jpeg'})};

/* Lectura con IA de un elemento de la cola: todas las páginas, por partes que se leen A LA VEZ (cada una por separado, con
   sus números de página reales) y se unen en el código (A360Lectura.fusionarPartes, en js/mapa/lectura.js). Cada parte
   leída se guarda en «parcial»: un límite de IA, un corte o una parte que falla no pierden las demás, y al seguir o con
   «Reintentar» solo se leen las partes que faltan. */
const vacioL=v=>v==null||v===''||(Array.isArray(v)&&!v.filter(x=>x!=null&&x!=='').length);
const LX=()=>window.A360Lectura;
// Escrituras a la vez (3) y consultas de IA a la vez en total (4); las pruebas los cambian con window.A360_LECTURAS y window.A360_IA_A_LA_VEZ
const cfgLect=()=>window.A360.lecturaCfg||{};
const lecturasALaVez=()=>Math.max(1,+window.A360_LECTURAS||+cfgLect().escrituras||3), iaALaVez=()=>Math.max(1,+window.A360_IA_A_LA_VEZ||+cfgLect().consultas||4);
let cupoIA=null, cupoPrep=null, turnoDibujo=Promise.resolve(), lotePara=null;
function cupos(){if(!cupoIA){cupoIA=LX().cupo(iaALaVez());cupoPrep=LX().cupo(iaALaVez()+2)}}
// Las páginas se dibujan de una en una (pdf.js en el navegador), por orden de petición, mientras otras partes están en la IA
const enTurno=f=>{const p=turnoDibujo.then(f,f);turnoDibujo=p.catch(()=>{});return p};
const parado=()=>Object.assign(new Error('Lectura en pausa'),{code:'parado'});
function parcialDe(it,tr){const a=it.ana;return LX().parcialNormal(it.parcial,a.paginas,tr.length)}
// Imágenes de una parte: JPEG en base64 ya comprimidos (no se vuelven a comprimir); las páginas que no se pueden dibujar se apuntan
async function imagenesDe(it,t){
  const a=it.ana,usaTexto=a.tipo==='pdf'&&a.conTexto;if(a.tipo==='imagen')return {imgs:[it.file],pags:[1],mal:[]};
  const ns=usaTexto?imagenesDeTramo(a,t):Array.from({length:t.hasta-t.desde+1},(_,i)=>t.desde+i),imgs=[],pags=[],mal=[];
  for(const n of ns){const p=await enTurno(()=>paginaDe(it,n));if(p&&p.img){imgs.push({media_type:'image/jpeg',data:p.img.split(',')[1]});pags.push(n)}else mal.push(n)}
  return {imgs,pags,mal}}
// Las páginas de una parte, para la consulta: su texto, las que no se han podido abrir y qué parte es
function paginasDe(it,t,k,T,im){
  const a=it.ana,usaTexto=a.tipo==='pdf'&&a.conTexto,N=a.paginas||1;
  // Una parte de la escritura (o la mitad de una parte que no cupo en la respuesta): solo sus páginas
  let texto='';const entera=t.desde===1&&t.hasta===N,porPartes=T>1||!entera;
  if(usaTexto){texto=porPartes?`# ${it.nombre}\n`+(a.textos||[]).slice(t.desde-1,t.hasta).join('').slice(0,LECT_CHARS+5000):a.md.slice(0,LECT_CHARS);
    if(im.pags.length)texto=`(Las páginas ${im.pags.join(', ')} casi no tienen texto seleccionable, por ejemplo anexos escaneados: van además como imágenes, en ese orden, la primera imagen es la página ${im.pags[0]}.)\n`+texto}
  const salto=!usaTexto&&im.pags.length&&im.pags.some((n,i)=>n!==t.desde+i);
  const mal=im.mal.length?`\nLas páginas ${im.mal.join(', ')} no se han podido abrir y no van en esta consulta: no las supongas.${salto?` Las imágenes son, en orden, las páginas ${im.pags.join(', ')}.`:''}`:'';
  const partes=porPartes?`\n\nLECTURA POR PARTES: la escritura tiene ${N} páginas y se lee en ${Math.max(T,2)} partes a la vez, cada una por separado. Parte ${k+1} de ${Math.max(T,2)}: páginas ${t.desde} a ${t.hasta} de ${N}. Devuelve solo lo que consta en estas páginas: las demás las leen las otras partes. Los números de página son los del documento completo: úsalos tal cual en «pagina»${usaTexto?'':` (la primera imagen es la página ${t.desde}, la segunda la ${t.desde+1} y así)`}.${t.desde>1?' Estas páginas no son el principio de la escritura: deja a null sociedad, cif, domicilio, registro, nominal, tipo, fecha, protocolo y notario salvo que estas páginas los den de esta misma escritura.':''}`:'';
  return {texto,mal,partes,usaTexto}}
function promptLectura(it,t,k,T,im){
  const actual=it.ctx.soc&&socById(it.ctx.soc),{texto,mal,partes,usaTexto}=paginasDe(it,t,k,T,im);
  return `Eres analista societario. Lee estas páginas de una escritura notarial española (pueden ser escaneos) y devuelve SOLO un objeto JSON, sin texto antes ni después y sin vallas de código, con esta forma:
{"sociedad":"denominación","cif":"","denominacion_nueva":null,"domicilio":"","registro":"tomo, folio y hoja","nominal":null,"cargo_admin":"administrador único|administradores mancomunados|consejo…","tipo":"constitución|compraventa de participaciones|ampliación|nombramiento|poder|acta de titular real|otra","fecha":"AAAA-MM-DD","protocolo":"","notario":"","capital_despues":null,"participaciones_despues":null,"socios_despues":[{"nombre":"","participaciones":null,"pct":null,"numeros":[[1,100]],"es_sociedad":false,"pagina":null}],"socios_completo":true,"movimientos":[{"tipo":"transmisión|ampliación|reducción","sociedad":null,"cif":null,"de":null,"de_es_sociedad":false,"a":null,"a_es_sociedad":false,"participaciones":null,"pct":null,"numeros":[[1,100]],"pagina":null}],"administradores":[""],"pagina_administradores":null,"riesgos":[{"titulo":"","que":"","clase":"incumplimiento|revisar|nota","libro":"LSC|RRM|CCom|null","articulo":"número del artículo o null","registro_rechazaria":false,"afecta_familia":true,"pagina":1,"cita":"","caja":null,"nivel":"rojo|ambar","tema":"cuentas|vinculadas|retribucion|administracion|caja|gastos|libros|domicilio|transmision|otro","area":""}],"resumen":"dos frases"}
Si un dato no aparece en estas páginas, pon null (en las listas, []). No inventes nada.
Los datos de la escritura (sociedad, cif, domicilio, registro, tipo, fecha, protocolo, notario) son los de ESTA escritura: su encabezamiento, la comparecencia y el otorgamiento. Nunca los de otra escritura que se cite o se incorpore como antecedente o anexo.
Lee todas las páginas, también los anexos, certificaciones, diligencias y documentos unidos al final: las ampliaciones, transmisiones (compraventas, cesiones, donaciones), nombramientos y ceses que consten ahí cuentan.
En socios_despues van quienes quedan como socios después de lo que hace esta escritura, con su porcentaje si se puede calcular. «socios_completo» es true si estas páginas dan la lista completa de socios y false si solo nombran a algunos. Cada cambio de socios que conste en estas páginas va además en «movimientos» (de quién a quién, cuántas participaciones o qué porcentaje, y la página). «numeros» es la numeración exacta de las participaciones («números 1.511 al 2.230 y 2.641 al 3.000» es [[1511,2230],[2641,3000]]): cópiala siempre que conste; si no consta, []. Si con esta escritura se aportan o se transmiten participaciones de OTRA sociedad (por ejemplo, para desembolsar el capital), añade también ese movimiento con su «sociedad» y su «cif»; en los movimientos de la sociedad de la escritura déjalos a null. Si solo se nombra a compradores y vendedores, «socios_completo» es false. En un acta de titular real no hay movimientos. Si la escritura cambia la denominación, pon la nueva en «denominacion_nueva» y la anterior en «sociedad». «pagina» es el número de página del documento donde consta el dato. En cada riesgo, «cita» es el pasaje que lo muestra copiado tal cual de esa página (de 5 a 30 palabras, sin cambiar ninguna) y, si lees la página como imagen, «caja» es el rectángulo del pasaje en la página como [x0, y0, x1, y1] en fracciones de 0 a 1 desde la esquina superior izquierda (null si no lo sabes). En «riesgos» van todos los hallazgos, cada uno con su clase según este criterio.
${criterioTexto()}
Archivo: ${it.nombre}.
${dirDe(it)?`Carpeta donde estaba: ${dirDe(it)}. Puede ayudar a saber la sociedad, pero manda lo que dice la escritura.\n`:''}${actual?`Sociedad que creemos que es: ${actual.nombre}. Socios que tenemos hoy en el mapa: ${JSON.stringify((actual.socios||[]).map(x=>({nombre:x.nombre,pct:x.pct})))}.`:`Sociedades que ya están en el mapa del grupo: ${JSON.stringify(ST.soc.map(c=>c.nombre))}. Si la escritura es de una de ellas, usa su denominación tal cual.`}${mal}${partes}${usaTexto?'\n\nTEXTO DE LA ESCRITURA (Markdown, por páginas):\n'+texto:''}`}
// Una parte: imágenes (con su turno de dibujo), turno de IA y consulta. Si la respuesta no cabe, se lee en dos mitades.
async function leerTramo(it,t,k,T,mitad){
  if(lotePara)throw parado();
  cupos();const soltarPrep=mitad?()=>{}:await cupoPrep.tomar();
  try{const im=await imagenesDe(it,t);if(lotePara)throw parado();if(!it.prog)it.prog={partes:T,total:it.ana.paginas||1,enCurso:new Map()};
    const usaTexto=it.ana.tipo==='pdf'&&it.ana.conTexto;if(!usaTexto&&!im.imgs.length)throw Object.assign(new Error('sin páginas'),{motivo:'paginas',mal:im.mal});
    const soltar=await cupoIA.tomar();
    try{if(lotePara)throw parado();it.prog.enCurso.set(k+(mitad?'-'+t.desde:''),t);pintarCola();
      const opts=usaTexto?(im.imgs.length?{images:im.imgs,modelTier:'complex',tarea:'lectura de escritura (texto e imagen)'}:{modelTier:'complex',tarea:'lectura de escritura (texto)'}):{images:im.imgs,modelTier:'complex',tarea:'lectura de escritura (imagen)'};
      // Si la IA va saturada (la consulta se reintenta), menos consultas a la vez durante el resto de la tanda
      if(it.tarea)opts.tarea=it.tarea;const alReintentar=({red})=>{if(!red&&cupoIA.tope>1)cupoIA.limitar(Math.floor(cupoIA.tope/2))};
      try{const r=await sample.json((it.prompt||promptLectura)(it,t,k,T,im),Object.assign(opts,{clave:(it.lecId||it.id)+'-'+t.desde+'-'+t.hasta,alReintentar}));if(im.mal.length)(it.sinLeer=it.sinLeer||[]).push(...im.mal);
        // En una escritura larga, las páginas ya leídas no se guardan en memoria (al guardar el mapa solo se usan las primeras y las citadas)
        if(it.ana.paginas>PAG_TODAS&&it.img)for(let n=Math.max(t.desde,PAG_PRIMERAS+1);n<=t.hasta;n++)delete it.img[n];
        return r}
      catch(e){
        // Respuesta demasiado larga: dos mitades (cada una es una consulta)
        if(e&&e.body&&e.body.motivo==='truncada'&&t.hasta>t.desde){const m=Math.floor((t.desde+t.hasta)/2);soltar();
          const [a,b]=await Promise.all([leerTramo(it,{desde:t.desde,hasta:m},k,T,true),leerTramo(it,{desde:m+1,hasta:t.hasta},k,T,true)]);return LX().fusionarPartes([a,b],it.ana.paginas)}
        throw e}}
    finally{soltar();if(it.prog)it.prog.enCurso.delete(k+(mitad?'-'+t.desde:''));pintarCola()}}
  finally{soltarPrep()}}
// Explicación llana de lo que ha fallado en unas páginas y qué hacer
function motivoFallo(e,t){
  const pg=t.desde===t.hasta?`la página ${t.desde}`:`las páginas ${t.desde}–${t.hasta}`,b=(e&&e.body)||{};
  if(e&&e.motivo==='paginas')return `No se ${e.mal.length===1?'ha podido abrir la página':'han podido abrir las páginas'} ${e.mal.join(', ')}: ${e.mal.length===1?'puede estar dañada':'pueden estar dañadas'}. Compruébelas con «Ver la escritura».`;
  if(e&&e.motivo==='peso')return `${pg[0].toUpperCase()+pg.slice(1)} pesan demasiado para enviarlas a la IA.`;
  if(b.motivo==='imagen'&&b.imagen)return `Una página de ${pg} no se puede enviar a la IA: la imagen está dañada o en un formato que no admite.`;
  if(e&&e.status===503)return `La IA está saturada en este momento y no ha leído ${pg} (se ha reintentado sola varias veces).`;
  if(b.motivo==='sin_respuesta'||(e&&e.status===502&&!b.motivo))return `La IA no ha respondido a tiempo con ${pg} (se ha reintentado sola).`;
  if(b.motivo==='ilegible')return `La IA no ha devuelto datos legibles de ${pg}.`;
  if(b.motivo==='rechazo')return `La IA no ha querido leer ${pg}. Compruebe que son páginas de una escritura.`;
  if(b.motivo==='truncada')return `La respuesta de la IA a ${pg} es demasiado larga.`;
  if(e&&e.status===413)return `${pg[0].toUpperCase()+pg.slice(1)} pesan demasiado para enviarlas.`;
  if(e&&e.status&&b.error)return `No se han podido leer ${pg}: ${b.error}`;
  return `No se han podido leer ${pg}.`}
async function leerConIA(it){
  const a=it.ana,tr=tramosDe(a),T=tr.length,N=a.paginas||1,q=parcialDe(it,tr);
  it.parcial=q;it.prog={partes:T,total:N,enCurso:new Map()};it.sinLeer=q.sin=(q.sin||[]).slice(); // las páginas que no se pudieron abrir se guardan con lo leído
  const fallos={},pend=tr.map((_,k)=>k).filter(k=>!(k in q.res));
  try{await Promise.all(pend.map(k=>leerTramo(it,tr[k],k,T).then(async r=>{
      if(!r||typeof r!=='object'||Array.isArray(r))throw Object.assign(new Error('respuesta no válida'),{body:{motivo:'ilegible'}});
      q.res[k]=r;delete q.mal[k];if(T>1){it.parcial=q;await guardarLectura(it)}pintarCola()}).catch(e=>{fallos[k]=e})))}
  finally{it.prog=null}
  const ks=Object.keys(fallos).map(Number);
  if(!ks.length){const r=LX().fusionarPartes(tr.map((_,k)=>q.res[k]),N);it.parcial=null;return r}
  // Lo que pase primero: sin IA (cuota) o sin conexión paran la tanda; lo demás deja la escritura con error y lo leído guardado
  const cuota=ks.map(k=>fallos[k]).find(e=>e&&e.status===429),red=ks.map(k=>fallos[k]).find(e=>e&&e.code==='red'),pausa=ks.every(k=>fallos[k]&&['parado','red'].includes(fallos[k].code)||fallos[k].status===429);
  ks.forEach(k=>{if(!['parado','red'].includes(fallos[k].code)&&fallos[k].status!==429)q.mal[k]=motivoFallo(fallos[k],tr[k])});
  it.parcial=q;
  if(cuota)throw cuota;if(red)throw red;if(pausa)throw parado();
  const malas=ks.filter(k=>q.mal[k]),hechas=LX().partesHechas(q);
  throw Object.assign(new Error(malas.map(k=>q.mal[k]).join(' ')+(hechas?` Lo leído (${hechas} de ${T} partes) está guardado: «Reintentar» lee solo ${malas.length===1?'esas páginas':'las páginas que faltan'}.`:' Pulse «Reintentar».')),{code:'lectura'})}
// Durante la lectura en bloque, la propia cola explica la pausa: el diálogo general de cuota no se abre solo (botón «Ver mis créditos»)
const PL=()=>window.Atalaya&&window.Atalaya.platform;
const LEYENDO=new Set();
if(PL())PL().topeAjeno=()=>LEYENDO.size>0||!!(ACM&&ACM.trab);
/* La tanda: hasta lecturasALaVez() escrituras a la vez, por el orden de la cola (fecha). Sin IA (429 de la cuota) o sin
   conexión, no se empieza nada más; lo que ya está en la IA termina y se guarda; la tanda queda en pausa. */
function trabajarCola(){
  if(!colaArrancada||!iaCola()||lotePara)return;
  while(LEYENDO.size<lecturasALaVez()){const it=COLA.find(x=>x.estado==='pendiente'&&x.tipo!=='cuentas'&&!LEYENDO.has(x));if(!it)break;
    LEYENDO.add(it);it.estado='leyendo';pintarCola();
    leerUna(it).finally(()=>{LEYENDO.delete(it);ordenarCola();if(!lotePara&&colaArrancada)trabajarCola();else if(!LEYENDO.size)finTanda();else pintarCola()})}
  if(!LEYENDO.size)finTanda();else pintarCola()}
async function leerUna(it){
  try{const r=await leerConIA(it);if(!r||typeof r!=='object'||Array.isArray(r))throw new Error('La IA no ha devuelto una propuesta legible.');it.r=r;it.estado='propuesta';it.error='';await guardarLectura(it)}
  catch(e){
    if(e&&e.code==='red'){it.estado='pendiente';if(!lotePara)lotePara={red:true,msg:e.message};await guardarLectura(it)}
    else if(e&&e.status===429){it.estado='pendiente';if(!lotePara||lotePara.red){const b=e.body||{};lotePara={cuerpo:b,msg:e.message||'',creditos:b.creditos!=null&&!isNaN(+b.creditos)?+b.creditos:null,necesarios:b.necesarios!=null&&!isNaN(+b.necesarios)?+b.necesarios:null}}await guardarLectura(it)}
    else if(e&&e.code==='parado'){it.estado='pendiente';await guardarLectura(it)}
    else{it.estado='error';it.error=e&&e.code==='lectura'?e.message:'No se ha podido leer: '+motivoFallo(e,{desde:1,hasta:(it.ana&&it.ana.paginas)||1});await guardarLectura(it)}}}
function finTanda(){
  if(LEYENDO.size)return;
  if(lotePara){const P=lotePara;lotePara=null;colaArrancada=false;lotePausa=Object.assign({},P,{fecha:new Date().toISOString()});
    toast(P.red?P.msg:`Sin IA disponible: faltan ${porLeerCola().length} escrituras. Puede seguir cuando haya cuota o créditos.`)}
  // Sin nada más que leer ni preparar, la lectura se da por terminada: lo que se añada después espera a «Leer todas»
  if(!COLA.some(x=>x.tipo!=='cuentas'&&['pendiente','preparando','leyendo'].includes(x.estado))||lotePausa){
    if(!lotePausa){colaArrancada=false;
      // En bloque, al terminar se abre el borrador del mapa (si no se está revisando una escritura suelta)
      if(modoLote){modoLote=false;if(COLA.some(x=>x.estado==='propuesta')&&(!colaVista||colaVista==='borrador'))colaVista='borrador'}}}
  pintarCola(true);
  if(DESP&&DESP.fase==='leyendo')despuesDeTanda()}
const porLeerCola=()=>COLA.filter(x=>['pendiente','preparando','leyendo'].includes(x.estado)&&x.tipo!=='cuentas');
// La empresa modelo es un ejemplo en el navegador: no se lee con IA
const esModelo=()=>!!(window.A360.empresa&&window.A360.empresa.modelo);
const iaCola=()=>!!sample&&!esModelo();
// Consultas de IA de la revisión general («Actualizar todo»): una lectura a fondo (2) y una más si la documentación es muy larga
function costeRevision(){try{return docsTexto().length>100000?3:2}catch(e){return 2}}
function leerTodas(seguir){if(!iaCola())return;if(DESP&&DESP.fase==='pausa')DESP.fase='leyendo';lotePausa=null;lotePara=null;if(!LEYENDO.size){cupoIA=null;cupoPrep=null}modoLote=true;COLA.forEach(x=>{const p=x.tipo!=='cuentas'&&['pendiente','preparando','leyendo'].includes(x.estado);if(p)x.lote=true;else if(!seguir)x.lote=false});colaArrancada=true;if(colaVista==='borrador'||colaVista==='lineas')colaVista=null;pintarCola(true);trabajarCola()}
// Carpeta (dentro de la conectada) de un archivo de la cola, y el año que dicen su nombre o sus carpetas (para ordenar
// lo que no trae fecha legible: «Ampliaciones/2018/escritura.pdf»)
const dirDe=it=>{const r=(it&&(it.ruta||(it.ctx&&it.ctx.archivo&&it.ctx.archivo.ruta)))||'';return r.includes('/')?r.slice(0,r.lastIndexOf('/')):''};
function anioDeRuta(r){const seg=String(r||'').replace(/\.[^./]+$/,'').split('/').reverse();for(const x of seg){const m=x.match(/(?:^|\D)(19[5-9]\d|20[0-4]\d)(?:\D|$)/);if(m)return m[1]}return null}
// Varios archivos de la carpeta a la vez, cada uno con su procedencia; «abrir:false» no abre la cola (la abre quien llama)
function encolarVarios(P,o){o=o||{};
  const nuevos=P.filter(([f,cx])=>esEscritura(f)||((cx||{}).tipo==='cuentas'&&/\.(xlsx|xls|csv)$/i.test(f.name))).map(([file,cx])=>({id:'q'+(++colaN),n:colaN,file,nombre:file.name,ruta:((cx||{}).archivo&&cx.archivo.ruta)||'',tipo:(cx||{}).tipo==='cuentas'?'cuentas':'escritura',estado:'preparando',lote:modoLote||colaArrancada,ctx:Object.assign({},cx||{})}));
  if(!nuevos.length)return [];
  COLA.push(...nuevos);if(colaVista==='borrador'||colaVista==='lineas')colaVista=null;if(o.abrir!==false)abrirCola();
  nuevos.forEach(it=>{it.anio=anioDeRuta(it.ruta);if(it.tipo==='cuentas'){it.estado='pendiente';it.fecha=null;return}cadenaAna=cadenaAna.then(()=>analizar(it))});ordenarCola();pintarCola();return nuevos}
function encolar(files,ctx){
  const L=[...files].filter(f=>esEscritura(f)||((ctx||{}).tipo==='cuentas'&&/\.(xlsx|xls|csv)$/i.test(f.name)));
  if(!L.length){toast('Solo se pueden añadir escrituras en PDF o fotos de sus páginas (JPG o PNG).');return}
  if(L.length<files.length)toast(`${files.length-L.length} archivo(s) no son PDF ni imágenes: no se añaden.`);
  const nuevos=L.map((file,i)=>({id:'q'+(++colaN),n:colaN,file,nombre:file.name,tipo:(ctx||{}).tipo==='cuentas'?'cuentas':'escritura',estado:'preparando',lote:modoLote||colaArrancada,ctx:i===0?Object.assign({},ctx||{}):{soc:(ctx||{}).soc&&(ctx||{}).soc!=='nueva'?ctx.soc:''}}));
  COLA.push(...nuevos);if(colaVista==='borrador'||colaVista==='lineas')colaVista=null;abrirCola();
  nuevos.forEach(it=>{if(it.tipo==='cuentas'){it.estado='pendiente';it.fecha=null;return}cadenaAna=cadenaAna.then(()=>analizar(it))});ordenarCola();pintarCola();
}
function elegirFichero(ctx){const i=$('#fichero');i._ctx=ctx||{};i.value='';i.click()}

/* Panel de la cola (diálogo propio: la lectura sigue aunque se cierre) */
function dlgCola(){let d=$('#dlgCola');if(d)return d;
  const inp=h('input',{type:'file',id:'colaFichero',accept:'application/pdf,image/*',multiple:true,hidden:true,'aria-label':'Más escrituras en PDF o imagen'});
  inp.onchange=e=>{const L=[...e.target.files];e.target.value='';if(L.length)encolar(L)};
  d=h('dialog',{id:'dlgCola','aria-label':'Escrituras para leer'},h('button',{class:'btn cerrar',type:'button','aria-label':'Cerrar',onclick:()=>d.close()},'Cerrar'),inp,h('div',{id:'colaCuerpo',class:'modal-txt cola'}));
  d.addEventListener('close',()=>{if(DESP&&DESP.fase==='confirmar')DESP=null;colaVista=null;pintarChipCola()});
  soltarEn(d);$('#mapaApp').append(d);return d}
function abrirCola(){const d=dlgCola();if($('#dlg').open)$('#dlg').close();if(!d.open)d.showModal();pintarCola()}
function soltarEn(el){
  el.addEventListener('dragover',e=>{if([...(e.dataTransfer&&e.dataTransfer.types||[])].includes('Files')){e.preventDefault();e.stopPropagation();el.classList.add('soltando')}});
  el.addEventListener('dragleave',e=>{if(e.target===el)el.classList.remove('soltando')});
  el.addEventListener('drop',e=>{const dt=e.dataTransfer,L=[...(dt&&dt.files||[])];el.classList.remove('soltando');
    // Una carpeta soltada se recorre entera, con sus subcarpetas, como la carpeta conectada
    if(AC()&&AC().hayCarpeta&&AC().hayCarpeta(dt)){e.preventDefault();e.stopPropagation();soltarCarpeta(dt);return}
    if(!L.length)return;e.preventDefault();e.stopPropagation();encolar(L)});
}
function pintarChipCola(){
  let c=$('#colaChip');const activos=COLA.filter(x=>['preparando','pendiente','leyendo','propuesta','error','falta_archivo'].includes(x.estado));
  if(!activos.length||($('#dlgCola')&&$('#dlgCola').open)){if(c)c.hidden=true;return}
  if(!c){c=h('button',{id:'colaChip',class:'cola-chip',type:'button',onclick:abrirCola});$('#mapaApp').append(c)}
  const n=k=>COLA.filter(x=>x.estado===k).length;c.hidden=false;
  const listo=n('propuesta')&&!porLeerCola().length,falta=n('falta_archivo');
  c.textContent=falta?`Escrituras: ${n('propuesta')} leídas · faltan ${falta} por leer: vuelva a añadir sus archivos`:lotePausa?`Escrituras: lectura en pausa, ${lotePausa.red?'sin conexión':'sin IA disponible'} · faltan ${porLeerCola().length}`:listo?`Escrituras: ${n('propuesta')} leídas · borrador del mapa listo para revisar`:`Escrituras: ${[n('leyendo')?n('leyendo')+' leyendo':'',n('pendiente')+n('preparando')?(n('pendiente')+n('preparando'))+' en cola':'',n('propuesta')?n('propuesta')+' leídas':'',n('error')?n('error')+' sin poder leer':''].filter(Boolean).join(' · ')}`;
}
const iaCubierta=()=>{const q=window.A360.contador&&window.A360.contador.resumen().cuota;return !!(q&&q.cubierta)};
function iaDisponible(){const q=window.A360.contador&&window.A360.contador.resumen().cuota;if(!q||q.cubierta)return null;let d=q.cuenta.limite-q.cuenta.usado;if(q.empresa)d=Math.min(d,q.empresa.limMes-q.empresa.mes,q.empresa.limDia-q.empresa.dia);
  // Créditos de IA comprados (si el servidor los da): se suman a lo que queda de la cuota
  return Math.max(0,Math.floor(d+(+q.creditos||0)))}
// Qué hace cada botón de la cola (se enseña con el «?» de al lado)
const AYUDA_COLA={
  'Revisar':'Abre lo que la IA ha leído de esta escritura (socios, administración y hallazgos con su página) para aplicarlo al mapa o saltarlo.',
  'Saltar':'La deja fuera: no se aplica al mapa. Puede volver a ponerla en la cola.',
  'Quitar':'La quita de la cola sin leerla. El archivo no se borra de su ordenador.',
  'Reintentar':'Vuelve a enviarla a la IA. Si ya se habían leído algunas partes, solo se leen las páginas que faltan.',
  'Registrar sin leer':'La guarda en la documentación de la sociedad con sus páginas, sin leerla con IA y sin cambiar socios ni riesgos.',
  'Descartar la lectura':'Borra lo que se leyó en otra sesión. Para leerla otra vez, vuelva a añadir el archivo.',
  'Volver a la cola':'La devuelve a la cola para revisarla o leerla.',
  'Leer las cuentas':'Lee con IA el balance y la cuenta de pérdidas y ganancias de este archivo. Antes de guardarlas podrá revisarlas.'};
// Qué está leyendo una escritura: «leyendo a la vez las páginas 1–20, 21–40 y 41–45 de 45 · 1 de 3 partes leídas»
function textoProg(it){const g=it&&it.prog;if(!g)return '';
  if(g.partes<=1)return `leyendo ${g.total===1?'su página':'sus '+g.total+' páginas'}`;
  const L=[...g.enCurso.values()].sort((a,b)=>a.desde-b.desde),hechas=window.A360Lectura.partesHechas(it.parcial);
  return (L.length?`leyendo ${L.length>1?'a la vez ':''}las páginas ${window.A360Lectura.rangos(L)} de ${g.total}`:'preparando las páginas')+` · ${hechas} de ${g.partes} partes leídas`}
// En qué punto está cada escritura de la cola y qué toca hacer, en palabras llanas
function pasoCola(it,ia){
  const N=(it.ana&&it.ana.paginas)||it.paginas||null,pags=N?(N===1?'su página':`sus ${N} páginas`):'todas sus páginas',tr=it.ana?tramosDe(it.ana):null,T=tr?tr.length:1,ya=tr?partesLeidas(it,tr):new Set(),hecho=ya.size,falta=tr?tr.filter((t,k)=>!ya.has(k)):[];
  const mal=[...new Set(it.sinLeer||[])].sort((a,b)=>a-b),sinLeer=mal.length?`No está leída entera: ${mal.length===1?'la página':'las páginas'} ${mal.join(', ')} no se ${mal.length===1?'ha':'han'} podido abrir. Compruebe el archivo y vuelva a añadirlo.`:'';
  if(it.tipo==='cuentas')return it.estado==='aplicada'?'Cuentas guardadas en el cuadro de la sociedad.':'Cuentas anuales: van al cuadro de su sociedad con «Cuentas de cada sociedad».';
  switch(it.estado){
    case 'preparando':return 'Abriendo el archivo en su navegador para contar las páginas. Todavía no se lee con IA.';
    case 'pendiente':return !ia?(esModelo()?'En la empresa modelo no se lee con IA. Puede registrarla sin leer.':'Sin lectura con IA en este servidor. Puede registrarla sin leer.'):
      (hecho?`Leída a medias: ${hecho} de ${T} partes. Al seguir, la IA lee solo las páginas que faltan: ${window.A360Lectura.rangos(falta)} de ${N}.`:`Añadida, sin leer todavía. Con «Leer todas» la IA leerá ${pags}${T>1?` en ${T} partes, a la vez`:''}.`);
    case 'leyendo':return 'La IA está '+(textoProg(it)||'leyendo')+'.';
    case 'propuesta':return `${sinLeer||`Leída entera${N?` (${N} ${N===1?'página':'páginas'})`:''}.`} Es una propuesta: revísela con «Revisar» o en el borrador del mapa. Nada cambia en el mapa hasta que lo confirme.`;
    case 'aplicada':return 'Ya está en el mapa. Con «Ver páginas» ve las páginas guardadas.';
    case 'saltada':return 'Saltada: no se ha aplicado al mapa.';
    case 'error':return 'No se ha podido leer. Pulse «Reintentar» o regístrela sin leer.';
    case 'falta_archivo':return `Se quedó sin leer${hecho?` (leídas ${hecho} de ${T} partes)`:''} y su archivo ya no está abierto en esta página. Vuelva a añadirlo para seguir.`;
    default:return ''}}
function pintarCola(forzar){
  pintarChipCola();const d=$('#dlgCola');if(!d||!d.open)return;const c=$('#colaCuerpo');
  if(colaVista==='creando')return;
  if(colaVista==='cuentas'){if(forzar||c.dataset.vista!=='cuentas')pintarCuentasCola();return}
  if(colaVista==='desplegar'){if(forzar||c.dataset.vista!=='desplegar'||(DESP&&DESP.fase==='revisando'))pintarDesplegar();return}
  if(colaVista==='borrador'||colaVista==='lineas'){if(forzar||c.dataset.vista!==colaVista){if(colaVista==='borrador')pintarBorrador();else pintarLineas()}return}
  if(colaVista){const it=COLA.find(x=>x.id===colaVista);if(it&&(it.estado==='propuesta'||it.registrar)){if(c.dataset.vista!==it.id)revisar(it);else pintarMini();return}colaVista=null}
  c.dataset.vista='';
  const n=k=>COLA.filter(x=>x.estado===k).length, porLeer=COLA.filter(x=>['pendiente','preparando'].includes(x.estado)&&x.tipo!=='cuentas'), coste=porLeer.reduce((a,x)=>a+costeDe(x),0), disp=iaDisponible(), ia=iaCola();
  const revision=costeRevision(), total=coste+revision;
  const bAnadir=h('button',{class:'btn',type:'button',id:'colaAnadir',onclick:()=>$('#colaFichero').click(),'data-ayuda':'Elige más PDF o fotos de su ordenador y los añade a esta cola. Se pueden añadir mientras se leen las demás.'},'Añadir más escrituras');
  const acciones=[];
  if(ia&&!colaArrancada&&!lotePausa&&porLeer.length)acciones.push(h('button',{class:'btn oro',type:'button',id:'colaEmpezar',onclick:()=>leerTodas(false),'data-ayuda':'Envía a la IA todas las páginas de cada escritura de la cola, varias a la vez. Al terminar verá un borrador del mapa: nada cambia hasta que pulse «Crear el mapa».'},`Leer todas (≈ ${coste} consultas de IA)`));
  if(ia&&!colaArrancada&&lotePausa&&porLeer.length)acciones.push(h('button',{class:'btn oro',type:'button',id:'colaSeguir',onclick:()=>leerTodas(true),'data-ayuda':'Sigue leyendo donde se paró, sin volver a leer lo ya leído (tampoco las páginas ya leídas de una escritura a medias).'},`Seguir leyendo (faltan ${porLeer.length})`));
  const leidas=n('propuesta'), quedan=porLeerCola().length, faltaArch=n('falta_archivo');
  if(leidas&&!quedan)acciones.push(h('button',{class:faltaArch?'btn':'btn oro',type:'button',id:'colaBorrador',onclick:()=>{colaVista='borrador';pintarCola(true)},'data-ayuda':'Enseña el mapa que saldría con todas las escrituras leídas, por orden de fecha. Todavía no se guarda nada.'},faltaArch?`Ver el borrador sin las ${faltaArch} que faltan`:'Ver el borrador del mapa'));
  if(leidas)acciones.push(h('button',{class:'btn',type:'button',id:'colaRevisar',onclick:()=>{const it=COLA.find(x=>x.estado==='propuesta');if(it)revisar(it)},'data-ayuda':'Abre las escrituras leídas de una en una para aplicar o saltar cada una.'},`Revisar una a una (${leidas})`));
  if(ST.soc.length&&!leidas&&!quedan&&COLA.some(x=>x.estado==='aplicada'))acciones.push(h('button',{class:'btn',type:'button',id:'colaLineas',onclick:()=>{colaVista='lineas';pintarCola(true)},'data-ayuda':'Lista lo que conviene corregir en el grupo (riesgos, actas, movimientos y documentos), ordenado por peso y plazo.'},'Líneas a corregir'));
  const nCu=colaCuentas().length;if(nCu)acciones.push(h('button',{class:porLeer.length||leidas?'btn':'btn oro',type:'button',id:'colaCuentas',onclick:abrirCuentasCola,'data-ayuda':'Lee los balances, modelos 200 y cuentas de la carpeta y los lleva al cuadro de cada sociedad. Los impresos oficiales no gastan IA.'},`Cuentas de cada sociedad (${nCu})`));
  acciones.push(bAnadir);
  // Progreso de la lectura en bloque: «Leyendo 3 escrituras a la vez · 2 de 8 leídas · 12 de 18 partes» (con una sola, «Leyendo 7 de 23»)
  const lote=COLA.filter(x=>x.lote&&x.tipo!=='cuentas'), hechas=lote.filter(x=>!['pendiente','preparando','leyendo'].includes(x.estado)).length;
  const partesDe=x=>x.ana?tramosDe(x.ana).length:1, partesTot=lote.reduce((a,x)=>a+partesDe(x),0), partesYa=lote.reduce((a,x)=>a+(['pendiente','preparando','leyendo'].includes(x.estado)?(x.ana?partesLeidas(x,tramosDe(x.ana)).size:0):partesDe(x)),0), nLeyendo=COLA.filter(x=>x.estado==='leyendo').length;
  const txtPartes=partesTot>lote.length?` · ${partesYa} de ${partesTot} partes`:'';
  const progreso=lote.length&&(colaArrancada||lotePausa||quedan)?h('div',{class:'lote-prog',id:'colaProgreso'},
    h('p',{class:'lote-prog-t',id:'colaProgresoTxt',text:lotePausa?`Lectura en pausa: ${hechas} de ${lote.length} leídas${txtPartes}`:colaArrancada?(nLeyendo>1?`Leyendo ${nLeyendo} escrituras a la vez · ${hechas} de ${lote.length} leídas${txtPartes}`:`Leyendo ${Math.min(lote.length,hechas+1)} de ${lote.length}${txtPartes}`):`${hechas} de ${lote.length} leídas${txtPartes}`}),
    (()=>{const L=COLA.filter(x=>x.estado==='leyendo'&&x.prog);return L.length?h('p',{class:'nota lote-prog-pag',id:'colaProgresoPag',style:'white-space:pre-line',text:L.map(it=>`«${it.nombre}»: ${textoProg(it)}`).join('\n')}):null})(),
    h('div',{class:'progreso'},h('i',{style:`width:${Math.round((partesTot?partesYa/partesTot:hechas/lote.length)*100)}%`}))):null;
  const pausa=lotePausa&&lotePausa.red?h('div',{class:'aviso-modo lote-pausa',id:'colaPausa'},h('b',{text:`Lectura en pausa: faltan ${quedan} ${quedan===1?'escritura':'escrituras'}.`}),' ',h('span',{text:window.A360.MSG_RED+' Lo ya leído está guardado y no se vuelve a leer. Pulse «Seguir leyendo» cuando vuelva la conexión.'})):lotePausa&&lotePausa.cuerpo&&lotePausa.cuerpo.limiteCubierta?h('div',{class:'aviso-modo lote-pausa',id:'colaPausa'},h('b',{text:`Lectura en pausa: faltan ${quedan} ${quedan===1?'escritura':'escrituras'}.`}),' ',h('span',{text:'Lo ya leído está guardado y no se vuelve a leer. '+(lotePausa.msg||'')})):lotePausa?h('div',{class:'aviso-modo lote-pausa',id:'colaPausa'},h('b',{text:`Sin IA disponible: faltan ${quedan} ${quedan===1?'escritura':'escrituras'}. Puede seguir cuando haya cuota o créditos.`}),' ',h('span',{text:'Lo ya leído está guardado y no se vuelve a leer. '+(lotePausa.msg||'')+(lotePausa.creditos!=null?` Saldo de créditos de IA: ${lotePausa.creditos.toLocaleString('es-ES')}${lotePausa.necesarios!=null?` (hacen falta unos ${lotePausa.necesarios.toLocaleString('es-ES')})`:''}.`:'')+' Puede comprar créditos o pedir más créditos a quien administra su cuenta, o esperar a que se renueve la cuota, y pulsar «Seguir leyendo».'}),PL()&&PL().dialogoTope&&lotePausa.cuerpo&&lotePausa.cuerpo.cuota?h('button',{class:'btn',type:'button',id:'colaCreditos',onclick:()=>PL().dialogoTope(lotePausa.cuerpo)},'Ver mis créditos'):null):null;
  const fila=it=>{const a=it.ana,r=it.r,ac=[];
    const btn=(t,f,cl,ay)=>h('button',Object.assign({class:'btn'+(cl?' '+cl:''),type:'button',onclick:f},ay||AYUDA_COLA[t]?{'data-ayuda':ay||AYUDA_COLA[t]}:{}),t);
    if(it.tipo==='cuentas'&&it.estado==='pendiente')ac.push(btn('Leer las cuentas',()=>{$('#dlgCola').close();leerCuentas(it.file,async()=>{it.estado='aplicada';await registrarArchivo(it,'procesado',null);pintarCola()})},'oro'),btn('Saltar',()=>saltar(it)));
    if(it.estado==='propuesta')ac.push(btn('Revisar',()=>revisar(it),'oro'),btn('Saltar',()=>saltar(it)));
    if(['pendiente','preparando'].includes(it.estado)&&it.tipo!=='cuentas')ac.push(btn('Quitar',()=>{COLA.splice(COLA.indexOf(it),1);borrarLectura(it);if(it.ana&&it.ana.pdf)it.ana.pdf.destroy();pintarCola()}));
    if(it.estado==='error'&&it.ana&&ia)ac.push(btn('Reintentar',()=>{it.estado='pendiente';it.error='';it.lote=true;colaArrancada=true;pintarCola();trabajarCola()}));
    if((it.estado==='error'&&it.ana)||(!ia&&it.estado==='pendiente'))ac.push(btn('Registrar sin leer',()=>{it.registrar=true;revisar(it)}));
    if(it.sinArchivo&&['propuesta','saltada','error','falta_archivo'].includes(it.estado))ac.push(btn('Descartar la lectura',async()=>{await borrarLectura(it);COLA.splice(COLA.indexOf(it),1);pintarCola()}));
    if(it.estado==='saltada')ac.push(btn('Volver a la cola',()=>{it.estado=it.r?'propuesta':'pendiente';guardarLectura(it);pintarCola();trabajarCola()}));
    if(it.estado==='aplicada'&&it.escId)ac.push(btn('Ver páginas',()=>verEscritura(it.escId,1),null,'Abre las páginas de esta escritura guardadas en Atalaya, con el pasaje de cada hallazgo subrayado.'));
    else if(it.ana&&it.file)ac.push(btn('Ver la escritura',()=>visorDialogo(fuenteCola(it),1),null,'Abre el documento aquí mismo, página a página, para comprobar que es el que busca. No gasta IA ni cambia nada.'));
    const info=[it.tipo==='cuentas'?'cuentas de una sociedad':'',it.sinArchivo?'leída en otra sesión: vuelva a añadir el archivo para ver y guardar sus páginas':'',it.ctx.archivo?(it.ctx.archivo.prev?'modificado en la carpeta':'nuevo en la carpeta'):'',a?`${a.paginas} ${a.paginas===1?'página':'páginas'} · ${a.tipo==='imagen'?'imagen':a.conTexto?'PDF con texto':'PDF escaneado'}`:'',(r&&r.fecha)||it.fecha?'fecha '+fechaEs((r&&r.fecha)||it.fecha):'fecha por leer',r?(r.tipo||'escritura')+' · '+(r.sociedad||'sociedad sin nombre'):(it.constitucion?'parece una constitución':''),['pendiente','preparando'].includes(it.estado)&&a&&ia?`≈ ${costeDe(it)} consultas`:''].filter(Boolean).join(' · ');
    const li=h('li',{class:'cola-it','data-estado':it.estado,'data-nombre':it.nombre},h('div',{class:'cola-n'},h('b',{text:it.nombre}),dirDe(it)?h('span',{class:'nota cola-ruta',text:'Carpeta: '+dirDe(it)}):null,h('span',{class:'nota',text:info}),h('span',{class:'cola-paso',text:pasoCola(it,ia)}),it.error?h('span',{class:'nota cola-err',text:it.error}):null),h('span',{class:'chip '+CHIP_COLA[it.estado],text:ESTADO_COLA[it.estado]}),h('div',{class:'cola-ac'},ac));li._it=it;return li};
  repintarCola(c,h('div',{class:'eyebrow',text:'Documentación · '+(GRP.nombre||'grupo')}),h('h2',{class:'cola-tit',text:'Escrituras para leer'}),
    h('ol',{class:'cola-pasos',id:'colaPasos'},
      h('li',{},h('b',{text:'Añadir. '}),'Cada archivo se abre en su navegador para contar sus páginas y sacar su texto. Todavía no se lee con IA ni se cambia nada. Puede abrirlo con «Ver la escritura».'),
      h('li',{},h('b',{text:'Leer. '}),'«Leer todas» envía a la IA todas las páginas de cada escritura, varias escrituras a la vez y por fecha (la constitución primero). Las largas se leen por partes, también a la vez; verá qué páginas se están leyendo. Si la IA está saturada o se corta la conexión, se reintenta sola. La que no se puede leer se marca con el motivo y se sigue con las demás.'),
      h('li',{},h('b',{text:'Revisar y crear. '}),'Al terminar se le enseña un borrador del mapa con todas. Nada cambia en el mapa hasta que pulse «Crear el mapa». Si lo prefiere, puede revisarlas una a una.')),
    colaOrigen?h('p',{class:'aviso-modo',id:'colaOrigen',text:colaOrigen}):null,
    colaArbol?h('p',{class:'nota',id:'colaArbol',text:colaArbol.texto}):null,
    h('p',{class:'cola-resumen',id:'colaResumen',text:`${COLA.length} ${COLA.length===1?'escritura':'escrituras'} · ${n('pendiente')+n('preparando')} en cola · ${n('leyendo')} leyendo · ${n('propuesta')} leídas sin aplicar · ${n('aplicada')} aplicadas · ${n('saltada')} saltadas${n('error')?' · '+n('error')+' sin poder leer':''}`}),
    progreso,pausa,
    faltaArch?h('div',{class:'aviso-modo',id:'colaFaltaArchivo'},h('b',{text:`Faltan ${faltaArch} ${faltaArch===1?'escritura':'escrituras'} por leer.`}),' La lectura se paró antes de leerlas y su archivo ya no está abierto en esta página. Vuelva a añadirlas (o actualice la carpeta) y pulse «Leer todas»: lo ya leído no se vuelve a leer.'):null,
    porLeer.length?(ia?h('div',{class:'aviso-modo',id:'colaCoste',text:`Leer ${porLeer.length===1?'la escritura pendiente':'las '+porLeer.length+' escrituras pendientes'} costará unas ${coste} consultas de IA. El borrador del mapa se hace sin IA. Las líneas a corregir incluyen la revisión general con IA, unas ${revision} consultas más. En total, unas ${total}${disp!=null?` (le quedan ${disp} disponibles)`:''}.${iaCubierta()?' Atalaya cubre el uso de IA de su cuenta: estas lecturas no gastan su cuota ni créditos.':''} La IA lee todas las páginas de cada escritura, por partes: un PDF con texto gasta 2 por cada parte de unos ${LECT_CHARS.toLocaleString('es-ES')} caracteres (más si tiene páginas escaneadas, que van como imagen); uno escaneado, de 3 a 6 por cada ${LECT_PAGINAS} páginas; una foto, 3.${colaArrancada?' La lectura está en marcha: lo que añada se lee a continuación.':''}`}):h('p',{class:'aviso-modo',text:(esModelo()?'En la empresa modelo no se lee con IA: es un ejemplo guardado en este navegador.':SIN_IA)+' Puede registrar cada escritura sin leerla: se guardan sus páginas.'})):null,
    h('div',{class:'fila cola-botones'},acciones),
    h('div',{class:'cola-soltar',text:'O arrastre aquí los PDF o las fotos de las páginas'}),
    h('ol',{class:'cola-lista',id:'colaLista'},COLA.map(fila)),
    cajaCabecera(true));
}
/* La cola se repinta muy a menudo mientras se lee (cada parte que empieza o termina). Repintar es cambiar solo lo que
   cambia: lo que queda igual (los botones de cada escritura, la lista, los textos fijos) sigue siendo el mismo elemento.
   Si se sustituyera, un clic que pilla un repintado entre pulsar y soltar se perdería, y el foco del teclado también. */
function repintarCola(c,...k){
  // (Solo se conserva lo que pintó la propia cola: lo de otra vista, como el borrador, tiene otros botones aunque se parezca)
  const nuevos=k.flat().filter(x=>x!=null&&x!==false&&x!==''),viejos=sinAyudas(c.children).map(x=>x._cola?x:null);
  const L=nuevos.map((n,i)=>{const o=viejos[i];n._cola=true;
    if(n.id==='colaLista'){const ol=viejos.find(x=>x&&x.id==='colaLista');if(ol){fundirFilas(ol,n);return ol}return n}
    // (La caja de la cabecera tiene un desplegable y botones que dependen de la propuesta: se pinta siempre de nuevo)
    return o&&n.id!=='cabPropCola'&&igualQue(o,n)?o:n});
  colocarHijos(c,L)}
// Los «?» de ayuda los pone ayuda.js junto a cada control con data-ayuda: no cuentan al comparar lo pintado con lo nuevo
const sinAyudas=L=>[...L].filter(x=>!x.classList.contains('ayuda-q'));
function igualQue(o,n){if(o.tagName!==n.tagName)return false;const x=o.cloneNode(true);x.querySelectorAll('.ayuda-q').forEach(q=>q.remove());return x.isEqualNode(n)}
// Cada fila es de su escritura: se conserva si es la misma escritura y, si algo cambia dentro (el paso, el estado), se
// cambia solo eso; los botones que siguen igual (p. ej. «Ver la escritura» cuando empieza a leerse) no se sustituyen
function fundirFilas(ol,nueva){
  const porIt=new Map(sinAyudas(ol.children).filter(x=>x._it).map(x=>[x._it,x]));
  colocarHijos(ol,[...nueva.children].map(n=>{const o=porIt.get(n._it);return o?fundirEn(o,n,2):n}))}
function fundirEn(o,n,hondo){
  if(igualQue(o,n))return o;if(!hondo||o.tagName!==n.tagName)return n;
  const libres=sinAyudas(o.children),dentro=[...n.childNodes].map(x=>{if(x.nodeType!==1)return x;
    const i=libres.findIndex(y=>igualQue(y,x)),j=i<0?libres.findIndex(y=>y.tagName===x.tagName&&y.className===x.className&&y.children.length&&x.children.length):-1;
    if(i>=0)return libres.splice(i,1)[0];if(j>=0)return fundirEn(libres.splice(j,1)[0],x,hondo-1);return x});
  [...o.attributes].forEach(a=>{if(!n.hasAttribute(a.name))o.removeAttribute(a.name)});[...n.attributes].forEach(a=>{if(o.getAttribute(a.name)!==a.value)o.setAttribute(a.name,a.value)});
  colocarHijos(o,dentro);return o}
// Deja en «el» exactamente esos hijos, en ese orden, sin mover los que ya están en su sitio (cada control conservado, con su «?»)
function colocarHijos(el,L0){
  const L=L0.flatMap(x=>x._ayudaQ&&x._ayudaQ.parentNode===el?[x,x._ayudaQ]:[x]),quedan=new Set(L);[...el.childNodes].forEach(x=>{if(!quedan.has(x))x.remove()});
  L.forEach((x,i)=>{const y=el.childNodes[i];if(y!==x)el.insertBefore(x,y||null)})}
function pintarMini(){const m=$('#colaMini');if(!m)return;const n=k=>COLA.filter(x=>x.estado===k).length;m.textContent=`Cola: ${n('pendiente')+n('preparando')} en cola · ${n('leyendo')} leyendo · ${n('propuesta')} leídas sin aplicar · ${n('aplicada')} aplicadas`}
function saltar(it){it.estado='saltada';guardarLectura(it);registrarArchivo(it,'saltado');colaVista=null;log(`Escritura saltada sin aplicar: «${it.nombre}»`);siguiente()}
function siguiente(){const it=COLA.find(x=>x.estado==='propuesta');if(it)revisar(it);else{colaVista=null;pintarCola()}}
// Sociedad del mapa a la que corresponde lo leído: la elegida, el CIF o la denominación
function socDeLectura(r,ctx){
  if(ctx&&ctx.soc&&ctx.soc!=='nueva'&&socById(ctx.soc))return ctx.soc;
  const cif=String(r.cif||'').replace(/[^A-Z0-9]/gi,'').toUpperCase();if(cif){const c=ST.soc.find(x=>String(x.cif||'').replace(/[^A-Z0-9]/gi,'').toUpperCase()===cif);if(c)return c.id}
  const n=nrmSoc(r.sociedad);if(!n)return 'nueva';
  const c=ST.soc.find(x=>nrmSoc(x.nombre)===n||nrmSoc(x.corto)===n);return c?c.id:'nueva'}
// Fuente de páginas de un elemento de la cola (antes de guardar nada)
function fuenteCola(it){return {nombre:it.nombre,total:it.ana?it.ana.paginas:1,async pagina(n){const p=await paginaDe(it,n);return p?Object.assign({lineas:(it.ana.lineas||[])[n-1]||[]},p):{falta:'error'}}}}
function revisar(it){
  colaVista=it.id;const c=$('#colaCuerpo');c.dataset.vista=it.id;
  const r=it.r||{},reg=!!it.registrar&&it.estado!=='propuesta';
  const socios=(r.socios_despues||[]).filter(x=>x&&x.nombre), riesgos=(r.riesgos||[]).filter(x=>x&&x.titulo);
  const def=it.sid||socDeLectura(r,it.ctx);
  const selSoc=h('select',{id:'uSoc','aria-label':'Sociedad'},[...ST.soc.map(x=>h('option',{value:x.id,selected:x.id===def,text:x.corto})),reg?null:h('option',{value:'nueva',selected:def==='nueva',text:'Una sociedad nueva'+(r.sociedad?': '+r.sociedad:'')})]);
  if(reg&&!ST.soc.length)selSoc.append(h('option',{value:'',text:'Cree antes una sociedad'}));
  const quien=h('p',{class:'nota'});
  const bAplicar=h('button',{class:'btn oro',type:'button',id:'colaAplicar','data-ayuda':reg?'Guarda la escritura y sus páginas en la documentación de la sociedad elegida, sin cambiar socios ni riesgos.':'Escribe en el mapa lo leído de esta escritura (socios, administración y hallazgos) en la sociedad elegida y guarda sus páginas.'});
  const pon=()=>{const v=selSoc.value;if(reg){bAplicar.textContent='Registrar la escritura';quien.textContent='Se registra en la documentación de la sociedad elegida y se guardan sus páginas, sin cambiar socios ni riesgos.';return}
    bAplicar.textContent=v==='nueva'?'Crear la sociedad en el mapa':'Aplicar al mapa';
    quien.textContent=v==='nueva'?`«${r.sociedad||it.nombre}» no está en el mapa: se creará como sociedad nueva del grupo.`:`La escritura se aplica a «${nombreSoc(v)}»${v===socDeLectura(r,{})?', que ya está en el mapa':''}.`};
  selSoc.onchange=()=>{it.sid=selSoc.value;pon()};pon();
  const verP=(n,cita,caja)=>n?(it.ana?h('button',{class:'enlace-p',type:'button',onclick:()=>visorDialogo(fuenteCola(it),+n,{pagina:+n,cita,caja})},'p. '+n):h('span',{class:'nota',text:'p. '+n})):null;
  const plan=planPaginas(it,citadasDe(r));
  const pendientes=COLA.filter(x=>x.estado==='propuesta'), pos=pendientes.indexOf(it);
  hijos(c,h('div',{class:'fila',style:'justify-content:space-between'},h('button',{class:'btn',type:'button',id:'colaVolver',onclick:()=>{colaVista=null;pintarCola()}},'‹ Volver a la cola'),h('span',{class:'nota',id:'colaMini'})),
    h('div',{class:'eyebrow',text:reg?'Registrar sin leer':`Propuesta ${pos+1} de ${pendientes.length} por revisar`}),h('h2',{class:'cola-tit',text:it.nombre}),
    reg?null:h('h3',{text:`${r.tipo||'Escritura'} · ${r.fecha?fechaEs(r.fecha):'sin fecha'} · protocolo ${r.protocolo||'—'}`}),
    reg?null:h('p',{class:'respuesta',text:r.resumen||'Lectura terminada.'}),
    it.ctx.faltante?h('p',{class:'nota',text:'Para: '+it.ctx.faltante.documento}):null,
    it.ctx.archivo&&it.ctx.archivo.prev?h('p',{class:'aviso-modo',text:`Este archivo de la carpeta ha cambiado desde la lectura del ${it.ctx.archivo.prev.fecha?fechaHora(it.ctx.archivo.prev.fecha):'día anterior'}: al aplicar, los riesgos abiertos y las notas que salieron de él se sustituyen por los de esta lectura.`}):null,
    h('label',{class:'form-g'},'Sociedad',selSoc),quien,
    reg?null:h('div',{class:'tabla-wrap',style:'margin-top:10px'},h('table',{},h('thead',{},h('tr',{},h('th',{text:'Socio según la escritura'}),h('th',{class:'num',text:'%'}),h('th',{text:'Página'}))),h('tbody',{},socios.length?socios.map(x=>h('tr',{},h('td',{text:x.nombre}),h('td',{class:'num',text:x.pct==null?'—':pc(+x.pct)}),h('td',{},verP(x.pagina)))):h('tr',{},h('td',{colspan:3,text:'La escritura no cambia los socios.'}))))),
    !reg&&(r.administradores||[]).filter(Boolean).length?h('p',{class:'nota'},'Administración: '+(r.administradores||[]).filter(Boolean).join(', ')+' ',verP(r.pagina_administradores)):null,
    !reg&&riesgos.length?h('h3',{text:'Lo que ve la IA, con el criterio de los tres textos'}):null,
    !reg?h('div',{class:'lista',id:'colaHallazgos'},riesgos.map(x=>{const k=clasificar(x);return h('div',{class:'accion','data-clase':k.clase},h('span',{},h('b',{text:x.titulo}),' — '+(x.que||'')+' ',x.cita?h('mark',{class:'subraya',text:'«'+x.cita+'»'}):null,' ',verP(x.pagina||1,x.cita,x.caja),k.rebajada?h('span',{class:'nota',text:' Se queda en nota: '+k.motivo+'.'}):null),chipClase(k.clase,k.norma))})):null,
    h('p',{class:'nota',id:'colaPlan',text:plan.texto}),
    reg?null:h('p',{class:'nota',text:'Revise la propuesta antes de aplicarla: la IA puede leer mal un escaneo. Nada cambia en el mapa hasta que pulse el botón.'}),
    h('div',{class:'fila'},bAplicar,h('button',{class:'btn',type:'button',id:'colaSaltar',onclick:()=>saltar(it),'data-ayuda':'La deja sin aplicar y pasa a la siguiente. Puede volver a ponerla en la cola.'},'Saltar esta escritura'),it.ana?h('button',{class:'btn',type:'button','data-ayuda':'Abre el documento página a página. No gasta IA ni cambia nada.',onclick:()=>visorDialogo(fuenteCola(it),1)},'Ver la escritura'):null));
  pintarMini();
  bAplicar.onclick=async()=>{if(!db){toast('La base de datos no está disponible.');return}if(!selSoc.value){toast('Elija la sociedad.');return}
    bAplicar.disabled=true;bAplicar.textContent='Aplicando…';
    try{const res=reg?await registrarEscritura(it,selSoc.value):await aplicarLectura(it,selSoc.value);it.estado='aplicada';it.registrar=false;it.escId=res.escId;await registrarArchivo(it,'procesado',res.escId);await borrarLectura(it);sel=res.soc;
      toast((reg?'Escritura registrada':'Mapa actualizado')+(res.paginas?` · ${res.paginas}`:''));if(it.ana&&it.ana.pdf){it.ana.pdf.destroy();it.ana.pdf=null}it.img=null;siguiente()}
    catch(e){toast('No se ha podido aplicar: '+(e.message||e.code));bAplicar.disabled=false;pon()}};
}
function citadasDe(r){const s=new Set();(r.riesgos||[]).forEach(x=>{if(+x.pagina)s.add(+x.pagina)});(r.socios_despues||[]).forEach(x=>{if(x&&+x.pagina)s.add(+x.pagina)});if(+r.pagina_administradores)s.add(+r.pagina_administradores);return s}
// Qué páginas se guardan: todas si la escritura es corta; si es larga, las citadas y las primeras
function planPaginas(it,citadas){
  const tot=it.ana?it.ana.paginas:(it.paginas||1),largo=tot>PAG_TODAS,cit=[...citadas].filter(n=>n>=1&&n<=tot).sort((a,b)=>a-b);
  const orden=[...new Set([...cit,...Array.from({length:largo?Math.min(PAG_PRIMERAS,tot):tot},(_,i)=>i+1)])];
  const texto=largo?`La escritura tiene ${tot} páginas y la IA las lee todas. Para ahorrar espacio, en Atalaya se guardan como imagen las ${Math.min(PAG_PRIMERAS,tot)} primeras${cit.length?' y las citadas (p. '+cit.join(', ')+')':''}; el resto no se guarda como imagen.`:`Se guardarán en Atalaya las imágenes de ${tot===1?'su página':'sus '+tot+' páginas'}, si caben en el espacio del mapa.`;
  return {orden,largo,total:tot,texto}}
async function guardarPaginas(it,escId,citadas){
  const plan=planPaginas(it,citadas),ok=[];let motivo=plan.largo?'largo':null;
  // Borrador (lectura en bloque): no se pinta ni se guarda nada, solo se cuenta lo que se guardaría
  if(SIMULANDO)return {total:plan.total,ok:[],motivo:null,previstas:plan.orden.length};
  // Lectura guardada de otra sesión sin el archivo abierto: los datos sí, las imágenes no
  if(!it.ana)return {total:plan.total,ok:[],motivo:'sin_archivo'};
  const E=window.A360.espacio||{},lim=E.limite||null,reserva=lim?Math.min(1.5*1024*1024,lim*0.15):0;
  for(const n of plan.orden){
    const p=await paginaDe(it,n);if(!p)continue;
    const doc={esc:escId,n,w:p.w,h:p.h,img:p.img,lineas:(it.ana.lineas||[])[n-1]||[]},tam=JSON.stringify(doc).length;
    const usados=(window.A360.espacio||{}).bytes||0;
    // Las páginas citadas pueden usar todo el espacio (menos el margen); el resto de páginas, solo hasta el 55 % del mapa,
    // para que las escrituras que se lean después tengan sitio para sus páginas citadas
    if(lim&&usados+tam>(citadas.has(n)?lim-reserva:lim*PAG_RESTO)){motivo='espacio';if(citadas.has(n))break;continue}
    try{await db.doc(`paginas/${escId}_${n}`).set(doc);ok.push(n)}catch(e){if(e&&e.code==='red')throw e;motivo='espacio';break}
  }
  ok.sort((a,b)=>a-b);
  return {total:plan.total,ok,motivo:ok.length<plan.total?motivo||'espacio':null}}
function textoPaginas(P){if(!P)return '';return P.ok.length===P.total?`${P.total} ${P.total===1?'página guardada':'páginas guardadas'}`:`${P.ok.length} de ${P.total} páginas guardadas`}
async function nuevaEscritura(it,soc,r){
  // La escritura anterior que esta sustituye: la que salió de este mismo archivo de la carpeta (por su registro o su ruta), la
  // del mismo contenido o, para un archivo suelto, la del mismo nombre que tampoco venga de la carpeta. Dos archivos que se
  // llaman igual en subcarpetas distintas («2020/escritura.pdf» y «2021/escritura.pdf») son dos escrituras.
  const ar=it.ctx.archivo,base=it.nombre.replace(/\.(pdf|jpe?g|png|webp)$/i,'');
  const prev=(ar&&ar.prev&&ar.prev.esc&&ST.esc.find(e=>e.id===ar.prev.esc))||(ar&&ST.esc.find(e=>e.soc===soc&&(e.archivo===ar.id||(e.ruta&&e.ruta===ar.ruta))))||(it.lecId&&ST.esc.find(e=>e.soc===soc&&e.huella===it.lecId))||(!ar&&ST.esc.find(e=>e.soc===soc&&e.nombre===base&&!e.ruta))||null;
  const escId=prev?prev.id:(it._escId||uid('e'));
  // Nombre a la vista: si otra escritura de la sociedad ya se llama así, se le añade su carpeta
  const dir=dirDe(it),nEsc=prev?prev.nombre:(dir&&ST.esc.some(e=>e.soc===soc&&e.id!==escId&&e.nombre===base)?`${base} (${dir.split('/').slice(-2).join('/')})`:base);
  const P=await guardarPaginas(it,escId,citadasDe(r||{}));
  await db.doc('escrituras/'+escId).set(Object.assign({},prev||{},{soc,nombre:nEsc,archivo:it.nombre,bytes:it.file?it.file.size:(it.bytes||null),fecha:(r&&r.fecha)||(prev&&prev.fecha)||it.fecha||null,protocolo:(r&&r.protocolo)||(prev&&prev.protocolo)||'',notario:(r&&r.notario)||'',tipo:(r&&r.tipo)||(prev&&prev.tipo)||'',paginas:P,nueva:!r,archivo:ar?ar.id:null,ruta:ar?ar.ruta:null,huella:it.lecId||null},ar&&ar.drive?{drive:ar.drive,drive_carpeta:ar.drive_carpeta||null}:{}));
  await limpiarProcedencia(it,escId);
  if(it.ctx.faltante)await db.doc('faltantes/'+it.ctx.faltante.id).update({estado:'recibido',archivo:it.nombre,esc:escId,fecha:new Date().toISOString()});
  return {escId,P}}
async function registrarEscritura(it,sid){
  const {escId,P}=await nuevaEscritura(it,sid,null);
  if(it.ana&&it.ana.md)await db.collection('markdown').add({soc:sid,nombre:it.nombre,esc:escId,md:it.ana.md.slice(0,300000),fecha:new Date().toISOString()});
  await log(`Registrada «${it.nombre}» en ${nombreSoc(sid)}${it.ctx.faltante?' (cierra: '+it.ctx.faltante.documento+')':''} · ${textoPaginas(P)}`);
  return {escId,soc:sid,paginas:textoPaginas(P)}}
// En un mapa traído ya revisado, una escritura anterior a otra que ya consta deja su historia, pero no cambia a los socios de hoy
const antiguaEnRevisado=(sid,r)=>!!(ST.cfg||{}).mapa_oficina&&(!r.fecha||ST.esc.some(e=>e.soc===sid&&e.fecha&&e.fecha>r.fecha));
async function aplicarLectura(it,sid,ctxLote){
  const r=it.r||{},socios=(r.socios_despues||[]).filter(x=>x&&x.nombre),riesgos=(r.riesgos||[]).filter(x=>x&&x.titulo),nombre=it.nombre,esNueva=sid==='nueva';
  const admins=(r.administradores||[]).filter(Boolean);
  let id=sid;
  if(esNueva){id=it._sid||uid('s');const nom=r.sociedad||nombre.replace(/\.\w+$/,'');
    await db.doc('sociedades/'+id).set({id,nombre:nom,corto:nom.replace(/,?\s*S\.?[LA]\.?U?\.?$/i,'').slice(0,28),cif:r.cif||'',capital:r.capital_despues||null,participaciones:r.participaciones_despues||null,nominal:r.nominal||null,domicilio:r.domicilio||'',registro:r.registro||'',admin_cargo:r.cargo_admin||'',papel:'Añadida desde una escritura',admin:admins.join(', '),socios:await sociosConRef(socios,nombre),documentada:true,valor:null,carpeta:ST.carpetaGrupo||''})}
  const {escId,P}=await nuevaEscritura(it,id,r);
  const evDe=n=>n?{esc:escId,pagina:+n,nombre}:null;
  // Clave de esta lectura: con ella, los documentos que salen de la escritura tienen id fijo y aplicarla otra vez (al seguir
  // creando el mapa tras un corte) los reescribe en lugar de repetirlos
  const kL=escId+'_'+String(it.lecId||uid('k')).replace(/^lectura-/,'').slice(0,12);
  // Historia: cada escritura deja su foto de socios y de administración (manda la última por fecha; las anteriores se guardan)
  const foto={fecha:r.fecha||it.fecha||null,esc:escId,fuente:nombre,tipo:r.tipo||''};
  const hSoc=socios.length?[Object.assign({},foto,{socios:socios.map(x=>({nombre:x.nombre,pct:x.pct==null?null:+x.pct}))})]:[];
  const hAdm=admins.length?[Object.assign({},foto,{admin:admins.join(', ')})]:[];
  if(esNueva){const c=(await db.doc('sociedades/'+id).get()).data();c.socios=(c.socios||[]).map((x,i)=>Object.assign(x,socios[i]&&socios[i].pagina?{ev:evDe(socios[i].pagina)}:{}));await db.doc('sociedades/'+id).set(Object.assign(c,{socios_hist:hSoc,admin_hist:hAdm},r.pagina_administradores?{admin_ev:evDe(r.pagina_administradores)}:{}));await enlazarSocios(c)}
  else{const c=socById(sid),cambio={};
    // Una lista parcial (solo comprador y vendedor) o un acta de titular real nunca sustituyen a los socios que había
    const suma=socios.every(x=>x.pct!=null&&x.pct!=='')?socios.reduce((a,x)=>a+ +x.pct,0):null,parcial=antiguaEnRevisado(sid,r)||r.socios_completo===false||/titular/i.test(r.tipo||'')||(suma!=null&&suma<98.5);
    if(socios.length&&parcial&&(c.socios||[]).length)Object.assign(cambio,{socios_hist:[...(c.socios_hist||[]).filter(x=>x.esc!==escId),...hSoc.map(x=>Object.assign(x,{parcial:true}))]});
    else if(socios.length){const viejos=c.socios||[];const nuevos=socios.map(x=>{const prev=viejos.find(v=>window.A360Reconstruir.mismaPersona(v.nombre,x.nombre)||(nrmSoc(v.nombre)&&nrmSoc(v.nombre)===nrmSoc(x.nombre)));return {nombre:prev?prev.nombre:x.nombre,pct:x.pct==null?null:+x.pct,part:x.participaciones??null,tipo:prev?prev.tipo:null,ref:prev?prev.ref:null,_x:x,nota:'Actualizado con '+nombre,...(x.pagina?{ev:evDe(x.pagina)}:{})}});
      for(const n of nuevos){if(!n.tipo){const r2=await refSocio(n._x);n.tipo=r2.tipo;n.ref=r2.ref}delete n._x}
      Object.assign(cambio,{socios:nuevos,socios_hist:[...(c.socios_hist||[]).filter(x=>x.esc!==escId),...hSoc]},r.capital_despues?{capital:r.capital_despues}:{},r.participaciones_despues?{participaciones:r.participaciones_despues}:{})}
    // Un nombramiento o una renovación cambian la administración aunque la escritura no toque a los socios
    if(admins.length)Object.assign(cambio,{admin:admins.join(', '),admin_hist:[...(c.admin_hist||[]).filter(x=>x.esc!==escId),...hAdm]},r.cargo_admin?{admin_cargo:r.cargo_admin}:{},r.pagina_administradores?{admin_ev:evDe(r.pagina_administradores)}:{});
    await db.doc('sociedades/'+sid).update(Object.assign({documentada:true},cambio));
    // Si esta sociedad se creó en un intento anterior que se cortó, los socios que la nombran aún no la enlazan
    await enlazarSocios({id:sid,nombre:c.nombre})}
  // Lo que hace falta para recomponer el reparto sin volver a gastar IA
  await guardarReparto(escId,nombre,r,it.fecha,it);if(!ctxLote)await repartoAuto();
  for(const [i,x] of riesgos.entries())await guardarHallazgo(x,id,it.ctx.archivo?it.ctx.archivo.id:null,{nombre,esc:escId,pagina:+x.pagina||1,cita:x.cita||'',caja:cajaValida(x.caja)?x.caja:null},nombre,i,kL);
  await db.doc('docsoc/d_'+kL).set({soc:id,fecha:fechaEs(r.fecha),tipo:r.tipo||'escritura',ref:r.protocolo||'',resumen:r.resumen||'',fuente:nombre,archivo:it.ctx.archivo?it.ctx.archivo.id:null,esc:escId});
  if(!SIMULANDO&&it.ana&&it.ana.md)await db.doc('markdown/md_'+kL).set({soc:id,nombre,esc:escId,md:it.ana.md.slice(0,300000),fecha:new Date().toISOString()});
  if(!SIMULANDO)await log(`Leída «${nombre}» y aplicada a ${esNueva?'una sociedad nueva':nombreSoc(sid)} · ${textoPaginas(P)}`);
  return {escId,soc:id,paginas:textoPaginas(P),P}}
// Una sociedad nueva del grupo enlaza a los socios que ya la nombraban como tercero
async function enlazarSocios(c){const n=nrmSoc(c.nombre);if(!n)return;
  for(const o of ST.soc){if(o.id===c.id)continue;let cambia=false;const L=(o.socios||[]).map(x=>{if(!x.ref&&nrmSoc(x.nombre)===n){cambia=true;return Object.assign({},x,{ref:c.id,tipo:'grupo'})}return x});
    if(cambia)await db.doc('sociedades/'+o.id).update({socios:L})}}

/* ---------- recomponer el reparto con todas las escrituras (js/mapa/reconstruir.js) ----------
   Una escritura no es una foto de los socios, es un movimiento: el reparto de hoy sale de la constitución y de todos los
   movimientos por fecha. De cada escritura leída se guarda lo que hace falta («reparto/<escritura>»; la colección
   «movimientos» es otra cosa: los movimientos recomendados), así que recomponer no gasta IA.
   Solo se toca una sociedad si TODAS sus escrituras tienen guardado su reparto: las que se leyeron con versiones anteriores
   se quedan como estaban hasta volver a leerlas (o cargar sus movimientos ya comprobados). */
const CAMPOS_REP=['sociedad','cif','denominacion_nueva','tipo','fecha','protocolo','capital_despues','participaciones_despues','nominal','socios_despues','socios_completo','movimientos','administradores','cargo_admin'];
async function guardarReparto(escId,nombre,r,fecha,it){const o={id:escId,nombre},N=(it&&(it.paginas||(it.ana&&it.ana.paginas)))||0,mal=new Set((it&&it.sinLeer)||[]).size;if(mal)o.parcial_paginas=`${N-mal} de ${N}`;else if(N)o.paginas_leidas=N;for(const k of CAMPOS_REP)if(r[k]!=null)o[k]=r[k];if(!o.fecha)o.fecha=fecha||null;await db.doc('reparto/'+escId).set(o)}
const socDibujo=()=>ST.soc.filter(c=>!c.fuera_grupo);
// Escrituras sin su reparto guardado que pudieron cambiar a los socios. Un acta de titular real, un poder, un nombramiento o un
// cambio de domicilio que no nombró socios al leerse no mueven participaciones: no impiden recomponer
const sinReparto=()=>{const con=new Set((ST.rep||[]).map(m=>m.id));return ST.esc.filter(e=>{if(con.has(e.id)||e.nueva)return false;const t=nrm(e.tipo||e.acto);
  if(!t||/compraventa|transmis|ampliaci|aumento|reducci|constituci|aportaci|donaci|herencia|permuta|fusion|escisi/.test(t))return true;
  if(/titular|manifestaci|poder|nombramiento|cese|domicilio/.test(t))return false;
  const c=socById(e.soc);return !!(c&&(c.socios_hist||[]).some(x=>x.esc===e.id))})};
// Movimientos que ya cuentan en el mapa pero salieron de una escritura que no se leyó entera: hay que leerla entera
const leidasAMedias=()=>(ST.rep||[]).filter(m=>m.parcial_paginas).map(m=>ST.esc.find(e=>e.id===m.id)).filter(Boolean);
// «Cambio de socios por comprobar» de una lectura anterior: es un movimiento escrito en palabras (textoMovimiento de lectura.js)
function movDeTexto(t){const m=String(t||'').match(/^(.+?)(?: \((?:([\d.]+) participaciones|([\d.,]+) %)\))?\. No se ha podido calcular/);if(!m)return null;
  const q=m[1].match(/^(\S+)(?: de (.+?))?(?: a (.+))?$/);return q&&(q[2]||q[3])?{tipo:q[1],de:q[2]||null,a:q[3]||null,participaciones:m[2]?+m[2]:null,pct:m[3]?+m[3].replace(',','.'):null}:null}
// Lo que ya consta en el mapa, como lecturas: de cada escritura sin movimientos guardados, los socios que nombró (historial de la
// sociedad); de cada sociedad creada a mano, sus socios de hoy; y los porcentajes que usted ha confirmado. No abre ningún documento.
function lecturasDelMapa(falta){
  const out=[];
  for(const e of falta){const c=socById(e.soc);if(!c)continue;const f=(c.socios_hist||[]).find(x=>x.esc===e.id);
    out.push({id:e.id,nombre:e.nombre,sociedad:c.nombre,cif:c.cif||null,tipo:e.tipo||(f&&f.tipo)||'',fecha:e.fecha||(f&&f.fecha)||null,protocolo:e.protocolo||'',socios_despues:f?f.socios:[],movimientos:ST.rie.concat(ST.not||[]).filter(r=>r.titulo==='Cambio de socios por comprobar'&&r.ev&&r.ev.esc===e.id).map(r=>movDeTexto(r.que)).filter(Boolean),aprox:true})}
  for(const c of ST.soc)if(!ST.esc.some(e=>e.soc===c.id&&!e.nueva)&&!(ST.rep||[]).some(m=>m.importada&&nrmSoc(m.sociedad)===nrmSoc(c.nombre)))out.push({id:'mapa-'+c.id,nombre:'el mapa',sociedad:c.nombre,cif:c.cif||null,tipo:'reparto',fecha:'1900-01-01',socios_despues:(c.socios||[]).filter(x=>x.nombre),aprox:true,manual:true});
  for(const [id,v] of Object.entries((ST.cfg||{}).confirmados||{})){const c=socById(id);if(c&&v&&(v.socios||[]).length&&(falta.some(e=>e.soc===id)||out.some(l=>l.id==='mapa-'+id)))out.push({id:'conf-'+id,nombre:'lo confirmado el '+fechaEs(v.fecha),sociedad:c.nombre,cif:c.cif||null,tipo:'confirmado',fecha:v.fecha,socios_despues:v.socios,aprox:true})}
  return out}
function calcularReparto(op){
  op=op||{};const cfg=ST.cfg||{},M=window.A360Reconstruir,cab=op.cabecera?socById(op.cabecera):!op.sinCabecera&&cfg.cabecera_confirmada&&socById(cfg.cabecera),alias=Object.assign({},cfg.alias||{});
  for(const c of ST.soc)for(const a of c.nombres_anteriores||[])alias[a]=c.nombre;
  // Cada escritura es de la sociedad a la que se aplicó en el mapa, se llame como se llame en su texto
  const conEsc=[],sueltas=[];
  for(const m of ST.rep||[]){const e=ST.esc.find(x=>x.id===m.id),c=e&&socById(e.soc);if(e&&!c||!e&&!m.importada)continue;
    const o=Object.assign({},m,{protocolo:(String(m.protocolo||'').replace(/\./g,'').match(/\d+/)||[''])[0]});
    if(c){o.nombre=e.nombre;if(m.sociedad&&nrmSoc(m.sociedad)!==nrmSoc(c.nombre)&&!alias[m.sociedad])alias[m.sociedad]=c.nombre;o.sociedad=c.nombre;o.cif=c.cif||m.cif||null}(c?conEsc:sueltas).push(o)}
  const falta=sinReparto(),delMapa=lecturasDelMapa(falta),manuales=new Set(delMapa.filter(l=>l.manual).map(l=>l.id));
  const r=M.recomponer(conEsc.concat(sueltas,delMapa),{cabecera:cab?cab.nombre:null,familia:op.familia||cfg.familia||null,alias,declarados:cfg.declarados||[]});
  const cif=x=>String(x||'').replace(/[^A-Z0-9]/gi,'').toUpperCase(),usados=new Set(),ids={},todas=r.sociedades.concat(r.fuera),faltaDe=id=>falta.filter(e=>e.soc===id);
  const pon=(s,v)=>{ids[s.id]=v;usados.add(v)};
  for(const s of todas){const m=ST.soc.find(c=>s.escrituras.includes('mapa-'+c.id)&&!usados.has(c.id));if(m){pon(s,m.id);continue}const e=ST.esc.find(x=>s.escrituras.includes(x.id)&&!usados.has(x.soc));if(e)pon(s,e.soc)}
  for(const s of todas)if(!ids[s.id]){const noms=[s.nombre,...s.antes].map(nrmSoc),v=ST.soc.find(c=>!usados.has(c.id)&&((s.cif&&cif(c.cif)===s.cif)||noms.includes(nrmSoc(c.nombre))));pon(s,v?v.id:uid('s'))}
  const pid={};for(const p of r.personas){const y=ST.per.find(q=>M.mismaPersona(q.completo||'',p.completo));pid[p.id]=y?y.id:'p-'+slug(p.completo)}
  const doc=(s,fuera)=>{const v=socById(ids[s.id]),manual=s.escrituras.length>0&&s.escrituras.every(x=>manuales.has(x));
    // Fuera del grupo solo si consta de quién es; si no consta, se queda dibujada, sin enlazar
    if(manual||s.dudosa)fuera=false;return {manual,dudosa:!!s.dudosa,id:ids[s.id],nombre:s.nombre,antes:s.antes,cif:s.cif||'',capital:s.capital,participaciones:s.participaciones,nominal:s.nominal,admin:s.admin,admin_cargo:s.admin_cargo,documentada:manual?!!(v&&v.documentada):s.escrituras.length>0||!!(v&&v.documentada),fuera:!!fuera,completo:s.completa,falta:v?faltaDe(v.id):[],
    socios:s.socios.map(x=>{const g=!x.ref&&ST.soc.find(c=>nrmSoc(c.nombre)===nrmSoc(x.nombre)),ref=x.ref?(ids[x.ref]||pid[x.ref]||null):g?g.id:null;return Object.assign({nombre:x.nombre,pct:x.pct,part:x.part,tipo:g?'grupo':x.tipo,ref,nota:x.ev?'Según '+x.ev.nombre:''},x.numeros&&x.numeros.length?{numeros:x.numeros}:{},x.ev&&x.ev.pagina?{ev:x.ev}:{})})}};
  return {soc:r.sociedades.map(s=>doc(s,false)),fuera:r.fuera.map(s=>doc(s,true)),per:r.personas.map(p=>({id:pid[p.id],nombre:p.nombre,completo:p.completo,familia:true})),avisos:r.avisos,cabecera:ids[r.cabecera]||null,falta}}
// Escribe lo que cambia. Devuelve cuántas sociedades se han tocado
async function escribirReparto(R,incluirTodo){
  const igual=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);let n=0;const intactas=new Set(ST.soc.map(c=>c.id));
  for(const c of [...R.soc,...R.fuera]){
    if(!socById(c.id)&&((ST.apar||{}).soc||[]).some(x=>x.quitada&&nrmSoc(x.nombre)===nrmSoc(c.nombre)))continue; // la quitó una persona: no vuelve sola
    if((c.falta.length||c.manual)&&!incluirTodo)continue; // al añadir escrituras no se toca sola una sociedad con lecturas anteriores ni una hecha a mano
    if(c.manual){const v=socById(c.id);if(v&&(v.fuera_grupo||v.x!=null))await db.doc('sociedades/'+c.id).update({fuera_grupo:false,x:null,y:null});continue}
    // Una sociedad que solo sale nombrada como participada de alguien, sin escrituras propias ni reparto, no se crea sola si queda fuera del grupo
    const v=socById(c.id);if(!v&&c.fuera&&!c.documentada)continue;intactas.delete(c.id);
    const o={socios:c.socios,fuera_grupo:c.fuera,reparto_completo:c.completo,reparto_dudoso:!!c.dudosa};if(incluirTodo){o.x=null;o.y=null} // el dibujo lo coloca todo: familia, cabecera y escalones
    for(const k of ['capital','participaciones','nominal','admin','admin_cargo'])if(c[k]!=null&&c[k]!=='')o[k]=c[k];
    if(c.cif&&!(v&&v.cif))o.cif=c.cif;
    if(!v||nrmSoc(v.nombre)!==nrmSoc(c.nombre)){o.nombre=c.nombre;o.corto=c.nombre.replace(/,?\s*(S\.?\s?[LA]\.?U?\.?|SOCIEDAD (LIMITADA|AN[OÓ]NIMA))$/i,'').slice(0,28);if(v)o.nombres_anteriores=[...new Set([...(v.nombres_anteriores||[]),v.nombre,...c.antes])].filter(x=>nrmSoc(x)!==nrmSoc(c.nombre))}
    if(!v){await db.doc('sociedades/'+c.id).set(Object.assign({id:c.id,papel:c.documentada?'Añadida desde sus escrituras':'La nombra una escritura; faltan las suyas',valor:null,documentada:c.documentada,cif:c.cif||'',admin:''},o));n++;continue}
    const cambia=Object.fromEntries(Object.entries(o).filter(([k,x])=>!igual(typeof x==='boolean'?!!v[k]:v[k],x)));
    if(Object.keys(cambia).length){await db.doc('sociedades/'+c.id).update(cambia);if(cambia.socios||cambia.nombre)n++}}
  // Personas: la familia que sale del cálculo; quien solo venía de una lectura y ya no enlaza a nada se quita del dibujo
  const quedan=new Set([...R.per.map(p=>p.id),...ST.soc.filter(c=>intactas.has(c.id)).flatMap(c=>(c.socios||[]).map(s=>s.ref)).filter(Boolean)]);
  for(const p of ST.per.slice()){if(quedan.has(p.id)||p.rol)continue;if(p.de_lectura||(p.familia!==false&&String(p.id).startsWith('p-')))await db.doc('personas/'+p.id).delete()}
  for(const p of R.per){const v=ST.per.find(q=>q.id===p.id),o=Object.assign({familia:true},incluirTodo?{x:null,y:null}:{});if(!v)await db.doc('personas/'+p.id).set(Object.assign({id:p.id,nombre:p.nombre,completo:p.completo,de_lectura:true},o));else if(Object.entries(o).some(([k,x])=>!igual(v[k],x)))await db.doc('personas/'+p.id).update(o)}
  return n}
async function copiaMapaAnterior(){if(!ST.soc.length||SIMULANDO)return;try{await db.doc('config/mapa-anterior').set({fecha:new Date().toISOString(),oficina:(ST.cfg||{}).mapa_oficina||null,soc:JSON.stringify(ST.soc),per:JSON.stringify(ST.per)})}catch(e){console.warn(e)}}
// Tras aplicar escrituras: recompone lo que se puede, sin preguntar (el borrador ya ha enseñado este mismo resultado)
// Un mapa traído de la herramienta de oficina está revisado por personas: las lecturas nuevas no lo recolocan ni recalculan el resto
async function repartoAuto(){if(!(ST.rep||[]).length||(ST.cfg||{}).mapa_oficina)return 0;const R=calcularReparto(),n=await escribirReparto(R);if(!SIMULANDO)await cfgGuardar({recomposicion:{fecha:new Date().toISOString(),avisos:R.avisos.slice(0,60)}});return n}
async function volverMapaAnterior(){const s=await db.doc('config/mapa-anterior').get(),d=s.exists&&s.data();if(!d||!d.soc){toast('No hay un mapa anterior guardado.');return}
  if(!confirm(`¿Volver a los socios y personas del mapa del ${fechaHora(d.fecha)}? Los riesgos, cuentas y documentos no cambian.`))return;
  const soc=JSON.parse(d.soc),per=JSON.parse(d.per);await copiaMapaAnterior();await cfgGuardar({mapa_oficina:d.oficina||null});
  for(const c of soc){const v=socById(c.id);if(v)await db.doc('sociedades/'+c.id).set(c)}
  for(const p of ST.per)if(!per.some(q=>q.id===p.id))await db.doc('personas/'+p.id).delete();for(const p of per)await db.doc('personas/'+p.id).set(p);
  await log('Se ha vuelto al mapa anterior ('+fechaHora(d.fecha)+')');toast('Mapa anterior recuperado')}
// Movimientos ya comprobados en un archivo (.json): evita volver a leer con IA las escrituras de versiones anteriores
async function importarReparto(f){
  let j;try{j=JSON.parse(await f.text())}catch(e){throw new Error('El archivo no es un JSON válido.')}
  const L=Array.isArray(j&&j.lecturas)?j.lecturas.filter(l=>l&&l.id&&l.sociedad):[];if(!L.length)throw new Error('El archivo no trae «lecturas» con sus movimientos.');
  const prot=x=>(String(x||'').replace(/\./g,'').match(/\d+/)||[''])[0].replace(/^0+/,''),usadas=new Set();let casan=0;
  // Una escritura es la misma por su protocolo (el leído o el que lleva delante el nombre del archivo, «3192.- …») y su fecha o
  // su sociedad; si no, por ser la única de esa sociedad en esa fecha
  const nums=e=>new Set([prot(e.protocolo),prot(String(e.nombre||'').match(/^\s*0*[\d.]+/)||'')].filter(Boolean)),al=Object.assign({},(j.opciones||{}).alias||{}),mismaS=(e,l)=>{const n=nrmSoc(nombreSoc(e.soc)),c=socById(e.soc)||{},cf=x=>String(x||'').replace(/\W/g,'').toUpperCase();return n===nrmSoc(l.sociedad)||n===nrmSoc(al[l.sociedad])||(!!l.cif&&cf(c.cif)===cf(l.cif))||(!!l.denominacion_nueva&&n===nrmSoc(l.denominacion_nueva))};
  const casar=l=>{const L2=ST.esc.filter(e=>!usadas.has(e.id)),p=prot(l.protocolo),a=p?L2.filter(e=>nums(e).has(p)&&(mismaS(e,l)||(l.fecha&&e.fecha===l.fecha))):[];if(a.length)return a.find(e=>mismaS(e,l))||a[0];const b=l.fecha&&p?L2.filter(e=>e.fecha===l.fecha&&mismaS(e,l)):[];return b.length===1?b[0]:null};
  for(const l of L){const e=casar(l);if(e){usadas.add(e.id);casan++}
    const o={};for(const k of CAMPOS_REP)if(l[k]!=null)o[k]=l[k];const id=e?e.id:'imp-'+slug(String(l.id));await db.doc('reparto/'+id).set(Object.assign(o,{id,nombre:e?e.nombre:String(l.nombre||l.id),importada:true}))}
  const op=j.opciones||{};await cfgGuardar(Object.assign({},op.alias?{alias:Object.assign({},(ST.cfg||{}).alias||{},op.alias)}:{},Array.isArray(op.declarados)?{declarados:op.declarados}:{},op.cabecera&&ST.soc.some(c=>nrmSoc(c.nombre)===nrmSoc(op.cabecera))?{cabecera:ST.soc.find(c=>nrmSoc(c.nombre)===nrmSoc(op.cabecera)).id,cabecera_confirmada:true,cabecera_motivo:'viene en el archivo de movimientos'}:{}));
  await log(`Cargados los movimientos de ${L.length} escrituras desde «${f.name}» (${casan} ya estaban en el mapa)`);return {n:L.length,casan}}
let famElegida=null,cabElegida=null;
// Nombre a la vista: «EJEMPLO SERVICIOS, S.L.» → «Ejemplo Servicios»
const bonito=t=>{t=String(t||'').replace(/[,\s]+(S\.?\s?[LA]\.?\s?U?\.?|SOCIEDAD(\s+(LIMITADA|AN[OÓ]NIMA).*)?)?\s*$/i,'').replace(/,\s*SOC\w{0,6}$/i,'').trim()||String(t||'');if(t!==t.toUpperCase())return t;
  return t.split(' ').map((w,i)=>/^(DE|DEL|LA|LAS|LOS|EL|Y|I|E)$/.test(w)&&i?w.toLowerCase():w.length<=3||/\d/.test(w)&&w.length<=4?w:w.charAt(0)+w.slice(1).toLowerCase()).join(' ')};
/* «Recomponer el mapa»: se elige a la familia y de ella cuelga todo. La familia, la sociedad desde la que cuelga el grupo y el
   árbol salen de lo que ya consta en el mapa: no abre documentos, no gasta IA y no pide ningún archivo. */
function abrirRecomponer(){
  const M=window.A360Reconstruir;if(esModelo()&&!(ST.rep||[]).length){toast('El mapa de la empresa modelo ya está completo: aquí no hay nada que recomponer.');return}
  if(!ST.soc.length){toast('Todavía no hay sociedades en el mapa. Conecte la carpeta o añada una escritura.');return}
  const op={};if(famElegida)op.familia=famElegida;if(cabElegida)op.cabecera=cabElegida;else if(famElegida)op.sinCabecera=true;
  const R=calcularReparto(op),pl=(n,a,b)=>`${n} ${n===1?a:b}`,pct=x=>x.pct==null?'% por confirmar':pc(x.pct),txt=L=>(L||[]).map(x=>`${x.nombre} ${pct(x)}`).join(' · ')||'—',firma=L=>(L||[]).map(x=>(nrmSoc(x.nombre)||nrm(x.nombre))+'|'+(x.pct==null?'':Math.round(x.pct*100)/100)).sort().join();
  const todas=[...R.soc,...R.fuera].filter(c=>socById(c.id)||!c.fuera||c.documentada),filas=todas.map(c=>{const v=socById(c.id);return {c,v,cambia:!c.manual&&(!v||firma(v.socios)!==firma(c.socios)||!!v.fuera_grupo!==c.fuera||nrmSoc(v.nombre)!==nrmSoc(c.nombre))}}),cambian=filas.filter(f=>f.cambia);
  const cab=todas.find(c=>c.id===R.cabecera),porId=Object.fromEntries(todas.map(c=>[c.id,c])),nom=c=>bonito(c.nombre);
  const elegir1=o=>{famElegida=o.familia||famElegida;cabElegida=o.cabecera||null;const top=$('#dlg').scrollTop;abrirRecomponer();$('#dlg').scrollTop=top};
  // 1 · La familia: todas las personas que salen como socias, con lo que tienen
  const pers=[];for(const c of todas)for(const x of c.socios){if(x.tipo==='sin_papel'||x.tipo==='grupo'||M.esSociedad(x.nombre))continue;let p=pers.find(y=>M.mismaPersona(y.nombre,x.nombre));if(!p)pers.push(p={nombre:x.nombre,fam:false,tiene:[]});if(x.tipo==='familia')p.fam=true;p.tiene.push({c,x})}
  const chip=p=>h('label',{class:'rec-per'+(p.fam?' si':'')},h('input',{type:'checkbox',checked:p.fam||null,'data-fam':p.nombre,onchange:e=>{const L=pers.filter(y=>y===p?e.target.checked:y.fam).map(y=>y.nombre);if(!L.length){e.target.checked=true;toast('El mapa parte de la familia: deje al menos a una persona.');return}elegir1({familia:L})}}),h('span',{},h('b',{text:bonito(p.nombre)}),h('small',{text:p.tiene.slice(0,3).map(t=>`${nom(t.c)} ${pct(t.x)}`).join(' · ')+(p.tiene.length>3?` y ${p.tiene.length-3} más`:'')})));
  const fam=pers.filter(p=>p.fam),otras=pers.filter(p=>!p.fam),famN=fam.map(p=>p.nombre);
  // 2 · Desde dónde cuelga: una sociedad de la que la familia es socia directa
  const cands=todas.filter(c=>c.id===R.cabecera||c.socios.some(x=>famN.some(n=>M.mismaPersona(n,x.nombre))));
  const selCab=h('select',{id:'recCabecera','aria-label':'Sociedad de la que cuelga el grupo',onchange:e=>elegir1({cabecera:e.target.value,familia:famElegida||famN})},cands.map(c=>h('option',{value:c.id,selected:c.id===R.cabecera||null,text:nom(c)})));
  // 3 · El árbol, de la familia hacia abajo (cada sociedad, una vez: debajo de quien más tiene)
  const enlace=(c,p)=>c.socios.find(x=>x.ref===p.id),puesta=new Set(),dib=R.soc.concat(R.fuera.filter(c=>!c.fuera)).map(c=>porId[c.id]).filter(Boolean);
  const rama=(c,x)=>{puesta.add(c.id);const H=dib.filter(k=>!puesta.has(k.id)&&enlace(k,c)&&!k.socios.some(y=>y.ref&&y.ref!==c.id&&porId[y.ref]&&!puesta.has(y.ref)&&dib.includes(porId[y.ref])&&(y.pct||0)>(enlace(k,c).pct||0)));H.forEach(k=>puesta.add(k.id));
    const directos=c.socios.filter(y=>y.tipo==='familia'&&c.id!==R.cabecera).map(y=>`${bonito(y.nombre).split(' ')[0]} ${pct(y)}`),tb=c.socios.filter(y=>y.ref&&y!==x&&porId[y.ref]).map(y=>`${nom(porId[y.ref])} ${pct(y)}`);
    return h('li',{'data-arbol':c.id},h('span',{class:'rec-nodo'},h('b',{text:nom(c)}),x?h('span',{class:'rec-pct'+(x.pct==null?' duda':''),text:pct(x)}):null,directos.length||tb.length?h('small',{text:'también '+[...directos,...tb].join(' · ')}):null),H.length?h('ul',{},H.map(k=>rama(k,enlace(k,c)))):null)};
  const raiz=cab&&rama(cab,null),extra=[];for(const c of dib)if(!puesta.has(c.id)&&c.socios.some(x=>x.tipo==='familia'))extra.push(rama(c,null));for(const c of dib)if(!puesta.has(c.id)&&c.socios.some(x=>puesta.has(x.ref)))extra.push(rama(c,null));
  const sueltas=dib.filter(c=>!puesta.has(c.id)),fuera=todas.filter(c=>c.fuera);
  // Lo que no consta se completa a mano, sin volver a leer nada
  const dudosas=[...dib].filter(c=>c.dudosa||sueltas.includes(c)&&!c.socios.length);
  const editor=c=>{const L=c.socios.filter(x=>x.tipo!=='sin_papel').map(x=>({nombre:x.nombre,pct:x.pct})),caja=h('div',{class:'rec-edit','data-edita':c.id}),opc=[...pers.map(p=>p.nombre),...todas.filter(k=>k!==c).map(k=>k.nombre)];
    const pinta=()=>{const suma=L.reduce((a,x)=>a+(+x.pct||0),0);caja.replaceChildren(h('b',{text:nom(c)}),...L.map((x,i)=>h('label',{},h('span',{text:bonito(x.nombre)}),h('input',{type:'number',min:0,max:100,step:'0.01',value:x.pct??'',placeholder:'%','aria-label':`Porcentaje de ${x.nombre} en ${c.nombre}`,oninput:e=>{x.pct=e.target.value===''?null:+e.target.value;const s=L.reduce((a,y)=>a+(+y.pct||0),0);tot.textContent=`Suma ${pc(Math.round(s*100)/100)}`}}),h('button',{class:'btn',type:'button','aria-label':'Quitar a '+x.nombre,onclick:()=>{L.splice(i,1);pinta()}},'Ya no es socio'))),
        h('div',{class:'fila'},h('select',{'aria-label':'Añadir socio a '+c.nombre,onchange:e=>{if(e.target.value){L.push({nombre:e.target.value,pct:null});pinta()}}},h('option',{value:'',text:'Añadir socio…'}),opc.filter(n=>!L.some(x=>x.nombre===n)).map(n=>h('option',{value:n,text:bonito(n)}))),tot,
          h('button',{class:'btn oro',type:'button',onclick:async()=>{const s=L.reduce((a,x)=>a+(+x.pct||0),0);if(s>100.5||L.some(x=>x.pct<0)){toast('Los porcentajes no pueden pasar del 100 %.');return}
            try{await cfgGuardar({confirmados:Object.assign({},(ST.cfg||{}).confirmados||{},{[c.id]:{fecha:new Date().toISOString().slice(0,10),socios:L.map(x=>({nombre:x.nombre,pct:x.pct??null}))}})});await log(`Porcentajes de ${c.nombre} confirmados a mano`);setTimeout(()=>elegir1({cabecera:cabElegida}),150)}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Confirmar')));tot.textContent=`Suma ${pc(Math.round(suma*100)/100)}`};
    const tot=h('span',{class:'nota'});pinta();return caja};
  const fila=f=>h('tr',{'data-rec':f.c.id,'data-cambia':f.cambia?'1':'0'},h('td',{},h('b',{text:f.c.nombre}),' ',f.c.fuera?h('span',{class:'chip gris',text:'Fuera del grupo'}):null,!f.v?h('span',{class:'chip ambar',text:'Nueva'}):null,f.v&&nrmSoc(f.v.nombre)!==nrmSoc(f.c.nombre)?h('div',{class:'nota',text:'Antes: '+f.v.nombre}):null),h('td',{class:'rec-t',text:txt(f.v&&f.v.socios)}),h('td',{class:'rec-t',text:f.cambia?txt(f.c.socios):'Sin cambios'}));
  const bOk=h('button',{class:'btn oro btn-grande',type:'button',id:'recAplicar',disabled:!cab||!fam.length||null,onclick:async()=>{bOk.disabled=true;bOk.textContent='Montando el mapa…';
    try{await copiaMapaAnterior();const n=await escribirReparto(R,true);await cfgGuardar({familia:famN,cabecera:R.cabecera,cabecera_confirmada:true,cabecera_motivo:'elegida al recomponer el mapa',mapa_oficina:null,recomposicion:{fecha:new Date().toISOString(),avisos:R.avisos.slice(0,60)}});await log(`Mapa recompuesto desde la familia (${famN.join(', ')}) y ${cab.nombre}: ${pl(n,'sociedad cambiada','sociedades cambiadas')}, ${pl(R.avisos.length,'aviso','avisos')}`);famElegida=cabElegida=null;sel=R.cabecera;$('#dlg').close();repintar();vista('mapa');toast('Mapa recompuesto desde la familia')}
    catch(e){toast('No se ha podido guardar: '+(e.message||e.code));bOk.disabled=false;bOk.textContent='Montar el mapa'}}},'Montar el mapa');
  const inp=h('input',{type:'file',accept:'.json,application/json',id:'recArchivo',hidden:true,onchange:async e=>{const f=e.target.files[0];if(!f)return;try{const r=await importarReparto(f);famElegida=cabElegida=null;toast(`${r.n} escrituras cargadas; ${r.casan} ya estaban en el mapa.`);setTimeout(abrirRecomponer,250)}catch(x){toast(x.message||String(x))}}});
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',id:'recPanel',style:'max-width:1100px'},h('div',{class:'eyebrow',text:GRP.nombre}),h('h2',{class:'cola-tit',text:'Recomponer el mapa'}),
    h('p',{class:'nota',text:'Elija a la familia: el mapa cuelga de ella. Sale de lo que ya está leído; no vuelve a abrir las escrituras ni gasta IA.'}),
    (ST.cfg||{}).mapa_oficina?h('p',{class:'aviso-modo',id:'recOficina',text:'Este mapa se trajo ya revisado de la herramienta de oficina. Si lo monta de nuevo desde aquí, cambiarán los socios y la colocación; con «Volver al mapa anterior» se recupera.'}):null,
    h('section',{id:'recFamilia'},h('h3',{text:'1 · La familia'}),h('div',{class:'rec-fam'},fam.map(chip)),otras.length?h('details',{},h('summary',{text:`Otras personas que salen en las escrituras (${otras.length})`}),h('div',{class:'rec-fam'},otras.map(chip))):null),
    h('section',{},h('h3',{text:'2 · La sociedad de la que cuelga todo'}),cands.length?selCab:h('p',{class:'aviso-modo',text:'Ninguna sociedad tiene como socia a la familia elegida.'})),
    h('section',{id:'recArbol'},h('h3',{text:'3 · Así queda'}),h('p',{class:'rec-raiz',text:fam.map(p=>{const x=cab&&cab.socios.find(y=>M.mismaPersona(y.nombre,p.nombre));return bonito(p.nombre).split(' ')[0]+(x?' '+pct(x):'')}).join(' · ')||'—'}),h('ul',{class:'rec-arbol'},raiz,extra),
      sueltas.length?h('p',{class:'nota',id:'recSueltas',text:`Sin enlazar con la familia, porque no consta quién las tiene: ${sueltas.map(nom).join(', ')}.`}):null,fuera.length?h('p',{class:'nota',id:'recFuera',text:`Fuera del grupo (no son de la familia ni de sus sociedades): ${fuera.map(nom).join(', ')}.`}):null),
    dudosas.length&&R.falta.length?h('section',{id:'recFaltan',class:'aviso-modo'},h('b',{text:`De ${pl(dudosas.length,'sociedad','sociedades')} no se sabe el porcentaje exacto. `}),`Está en ${pl(R.falta.length,'escritura que ya tiene guardada','escrituras que ya tiene guardadas')}: Atalaya puede sacarlo de ahí${(ST.repRev||[]).length?`. Hay ${pl(ST.repRev.length,'lectura','lecturas')} por revisar`:''}.`,h('div',{class:'fila',style:'margin-top:10px'},h('button',{class:'btn',type:'button',id:'recCompletarBtn',onclick:abrirCompletar},'Completar los movimientos'))):leidasAMedias().length?h('section',{id:'recFaltan',class:'aviso-modo'},h('b',{text:`${pl(leidasAMedias().length,'escritura no se leyó entera','escrituras no se leyeron enteras')}. `}),'Lo que falta puede cambiar los porcentajes.',h('div',{class:'fila',style:'margin-top:10px'},h('button',{class:'btn',type:'button',id:'recCompletarBtn',onclick:abrirCompletar},'Leerlas enteras'))):null,
    dudosas.length?h('details',{id:'recDudas'},h('summary',{text:`O escribir los porcentajes a mano (${pl(dudosas.length,'sociedad','sociedades')})`}),h('p',{class:'nota',text:'Puede montar el mapa sin ellos: saldrán como «% ?». Si los conoce, escríbalos aquí; se guardan como confirmados por usted.'}),dudosas.map(editor)):null,
    h('details',{id:'recDetalle'},h('summary',{id:'recResumen',text:`Detalle: ${pl(cambian.length,'sociedad cambia','sociedades cambian')} · ${pl(R.avisos.length,'aviso','avisos')}`}),h('div',{class:'tabla-wrap'},h('table',{id:'recTabla'},h('thead',{},h('tr',{},h('th',{text:'Sociedad'}),h('th',{text:'Hoy en el mapa'}),h('th',{text:'Recompuesto'}))),h('tbody',{},[...cambian,...filas.filter(f=>!f.cambia)].map(fila)))),
      R.avisos.length?h('div',{id:'recAvisos'},h('h3',{text:`Lo que hay que comprobar · ${R.avisos.length}`}),h('ul',{},R.avisos.map(a=>h('li',{},h('b',{text:a.titulo}),` · ${a.sociedad}${a.escritura?' · '+a.escritura:''}: ${a.texto}`)))):null,
      h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'recImportar',onclick:()=>inp.click()},'Tengo los movimientos en un archivo'),inp)),
    h('div',{class:'fila rec-pie'},bOk,h('button',{class:'btn',type:'button',id:'recVolver',onclick:async()=>{await volverMapaAnterior();$('#dlg').close()}},'Volver al mapa anterior'),h('span',{class:'nota',text:'Los riesgos, las cuentas y los documentos siguen en su sociedad.'}))));if(!$('#dlg').open)$('#dlg').showModal()}
/* ---------- completar los movimientos que faltan ----------
   Las escrituras leídas con una versión anterior no guardaron quién vendió a quién. Aquí se vuelven a leer ENTERAS, todas sus
   páginas y por partes (leerConIA): de lo guardado en Atalaya si están todas (su texto o su imagen) y, si falta alguna, del
   archivo original, que se toma de la carpeta conectada o se elige en el ordenador. Una escritura a la que le falta una página no
   da propuesta. La IA propone, usted corrige y da por buena cada escritura, y entonces cuenta en el mapa. Lo propuesto se guarda
   («reparto», sin_revisar) y lo leído de una escritura larga también («a_medias»), para seguir otro día por donde iba. */
let COMP=null;
const MD_MAX=300000;
// Lo guardado de una escritura, página a página. «faltan»: páginas sin texto ni imagen guardados (null: no se sabe ni cuántas son)
function fichaDe(e,docs){
  const B=Object.entries(docs).filter(([,d])=>d.actual),ba=n=>nrm(String(n||'').split('/').pop().replace(/\.(pdf|jpe?g|png|webp)$/i,'')),a=e.archivo&&(ST.arc||[]).find(y=>y.id===e.archivo),ru=(a&&a.ruta)||e.ruta,hu=String(e.huella||'').slice(8);
  let x=B.find(([,d])=>(hu.length>=32&&d.sha&&d.sha.startsWith(hu))||(e.drive&&d.drive===e.drive)||(ru&&d.ruta===ru));if(!x){const L=B.filter(([,d])=>ba(d.ruta)===ba(e.nombre)&&(!e.paginas||!e.paginas.total||e.paginas.total===d.paginas));if(L.length===1)x=L[0]}
  return x||null}
async function guardadoDe(e){
  // Lo primero, la biblioteca: el mismo documento (por su contenido, su identificador de Drive, su ruta o, si es único, su nombre)
  const x=fichaDe(e,await fichasBib());
  if(x&&!x[1].sin_texto.length)try{const P=await textoBib(x[0]);return {faltan:[],total:P.length,biblioteca:true,dudas:x[1].dudas||[],ana:anaBib({tipo:'pdf',paginas:P.length,nombre:e.nombre,lineas:[]},x[1],P)}}catch(err){console.warn(err)}
  if(!e._g)try{e._g=await PL().api(`/mapa/${encodeURIComponent(window.A360.empresaServidor)}/texto/${encodeURIComponent(e.id)}`)}catch(x){return {error:true,faltan:null,total:0}}
  const md=String((e._g&&e._g.md)||''),S=[...md.matchAll(/\n## Página (\d+)\n+([\s\S]*?)(?=\n+## Página \d+\n|$)/g)].map(m=>[+m[1],m[2].trim()]);
  if(md.length>=MD_MAX)S.pop(); // el texto guardado se cortó por aquí: la última página no está entera
  const tx=new Map(S),total=(e.paginas&&e.paginas.total)||(md.length<MD_MAX?S.length:0),ok=new Set((e.paginas&&e.paginas.ok)||[]);if(!total)return {faltan:null,total:0};
  const N=Array.from({length:total},(_,i)=>i+1),corta=n=>(tx.get(n)||'').length<SIN_TEXTO,faltan=N.filter(n=>corta(n)&&!ok.has(n));
  const textos=N.map(n=>`\n## Página ${n}\n\n${tx.get(n)||''}\n`);
  return {faltan,total,ana:{tipo:'pdf',paginas:total,conTexto:N.some(n=>!corta(n)),textos,md:`# ${e.nombre}\n`+textos.join(''),sinTexto:N.filter(n=>corta(n)&&ok.has(n)),lineas:[]}}}
const entera=g=>!!(g&&g.ana&&g.faltan&&!g.faltan.length);
// Consultas de IA que gastará: exactas con lo guardado; si hay que abrir el archivo, como si fuera un escaneo (lo que más gasta)
const costeMov=x=>costeDe({ana:entera(x.g)?x.g.ana:{tipo:'pdf',paginas:(x.g&&x.g.total)||20,conTexto:false},parcial:x.parcial||null});
const conCarpeta=()=>!carpetaBloqueada()&&!!cfgCarpeta().tipo;
// El archivo de una escritura entre los de la carpeta (o los elegidos): por su ruta en el registro o, si no, por su nombre. Si dos
// se llaman igual, el que tenga el mismo contenido; si no se sabe cuál es, ninguno
async function archivoDe(e,L){
  const a=e.archivo&&(ST.arc||[]).find(y=>y.id===e.archivo),abre=async y=>y.file||y.obtener(),ruta=(a&&a.ruta)||e.ruta,uno=(e.drive&&L.find(y=>y.drive===e.drive))||(ruta&&L.find(y=>y.ruta===ruta));if(uno)return {file:await abre(uno)};
  const base=n=>nrm(String(n||'').split('/').pop().replace(/\.(pdf|jpe?g|png|webp)$/i,'')),c=L.filter(y=>esEscritura({name:y.ruta.split('/').pop(),type:''})&&(base(y.ruta)===base(e.nombre)||(ruta&&base(y.ruta)===base(ruta))));
  for(const y of c){const f=await abre(y);if(c.length===1||(e.huella&&await huellaDe(f)===e.huella))return {file:f,porNombre:!(e.huella&&c.length>1)}}
  return null}
const pideMovimientos=(it,t,k,T,im)=>{const e=it.e,{texto,mal,partes,usaTexto}=paginasDe(it,t,k,T,im),c=socById(e.soc)||{},f=(c.socios_hist||[]).find(x=>x.esc===e.id);return `Eres analista societario. De esta escritura notarial española solo interesa una cosa: quién entra y quién sale del capital. Lee todas las páginas, también los anexos, las diligencias y los documentos unidos al final. Devuelve SOLO un objeto JSON con esta forma, sin texto antes ni después:
{"sociedad":"denominación","cif":"","denominacion_nueva":null,"tipo":"constitución|compraventa de participaciones|ampliación|reducción|donación|otra","fecha":"AAAA-MM-DD","protocolo":"","capital_despues":null,"participaciones_despues":null,"nominal":null,"socios_despues":[{"nombre":"","participaciones":null,"pct":null,"numeros":[[1,100]],"es_sociedad":false,"pagina":null}],"socios_completo":true,"movimientos":[{"tipo":"transmisión|ampliación|reducción","sociedad":null,"cif":null,"de":null,"de_es_sociedad":false,"a":null,"a_es_sociedad":false,"participaciones":null,"pct":null,"numeros":[[1,100]],"pagina":null}]}
- «movimientos»: cada cambio de titular que hace esta escritura, con su cantidad y su página. En una constitución, déjalo vacío y pon a los fundadores en «socios_despues» con sus participaciones.
- Si con esta escritura se aportan o se transmiten participaciones de OTRA sociedad (por ejemplo, para desembolsar el capital de una holding), es también un movimiento: pon su «sociedad» y su «cif». En los de la sociedad de la escritura, null.
- «socios_despues» solo si consta quiénes quedan; «socios_completo» es true solo si es la lista entera.
- «numeros»: la numeración exacta de las participaciones si consta; si no, [].
- No cuentes los movimientos de otras escrituras que solo se citan como antecedente o título de propiedad. Si un dato no aparece, null. No inventes nada.
Archivo: ${e.nombre}.
Sociedad de la escritura en el mapa: ${c.nombre||'sin identificar'}. Tipo que se apuntó: ${e.tipo||'—'}. Fecha: ${e.fecha||'—'}. Protocolo: ${e.protocolo||'—'}.${f&&f.socios.length?` Socios que nombró en la primera lectura: ${f.socios.map(x=>x.nombre+(x.pct!=null?' '+x.pct+' %':'')).join(', ')}.`:''}
Sociedades del mapa (usa estos nombres tal cual si son las mismas): ${JSON.stringify(ST.soc.map(x=>x.nombre))}.${mal}${partes}${usaTexto?'\n\nTEXTO DE LA ESCRITURA (Markdown, por páginas):\n'+texto:''}`};
const limpiarMovs=(r,e)=>{const c=socById(e.soc)||{},n=v=>v==null||v===''||!isFinite(+v)?null:+v,o={};if(r&&r.paginas_leidas)o.paginas_leidas=r.paginas_leidas;if(r&&r.a_mano)o.a_mano=true;for(const k of CAMPOS_REP)if(r&&r[k]!=null&&r[k]!=='')o[k]=r[k];
  o.sociedad=c.nombre||o.sociedad;o.tipo=o.tipo||e.tipo||'';o.fecha=o.fecha||e.fecha||null;o.protocolo=o.protocolo||e.protocolo||'';
  o.socios_despues=(Array.isArray(o.socios_despues)?o.socios_despues:[]).filter(x=>x&&x.nombre).map(x=>Object.assign({},x,{participaciones:n(x.participaciones),pct:n(x.pct)}));
  o.movimientos=(Array.isArray(o.movimientos)?o.movimientos:[]).filter(x=>x&&(x.de||x.a)).map(x=>Object.assign({},x,{participaciones:n(x.participaciones),pct:n(x.pct)}));return o};
const guardarPropuesta=(e,r)=>db.doc('reparto/'+e.id).set(Object.assign(limpiarMovs(r,e),{id:e.id,nombre:e.nombre,sin_revisar:true}));
async function abrirCompletar(){
  if(!$('#recPanel')&&!$('#recCompletar'))$('#dlgCuerpo').replaceChildren(h('div',{id:'recPanel'})); // también se abre desde el resultado de «Actualizar el mapa»
  const M=leidasAMedias(),falta=sinReparto().concat(M),prop=ST.repRev||[],med=ST.repMed||[],L=falta.map(e=>({e,g:null,r:prop.find(x=>x.id===e.id)||null,parcial:(med.find(x=>x.id===e.id)||{}).parcial||null,medias:M.includes(e)}));BIB.t=0;COMP={L,trab:false,para:false,msg:'Mirando qué páginas hay guardadas de cada escritura…'};pintarCompletar();
  if(!$('#dlg').open)$('#dlg').showModal();
  for(let i=0;i<L.length;i+=6)await Promise.all(L.slice(i,i+6).map(async x=>{x.g=await guardadoDe(x.e)}));
  COMP.msg='';pintarCompletar()}
// Archivos elegidos en el ordenador (o los de la carpeta): cada uno a su escritura
async function repartirArchivos(L){let n=0;for(const x of COMP.L.filter(y=>!y.r&&!entera(y.g)&&!y.file)){let a=null;try{a=await archivoDe(x.e,L)}catch(e){console.warn(e)}
    if(a){x.file=a.file;x.porNombre=a.porNombre;x.noEsta=false;x.error='';n++}else x.noEsta=true}return n}
async function leerMovimientos(x){
  const e=x.e,it={id:'mov-'+e.id,lecId:'mov-'+e.id,nombre:e.nombre,e,ctx:{},prompt:pideMovimientos,tarea:'movimientos de una escritura',parcial:x.parcial||null};
  if(entera(x.g)){it.ana=x.g.ana;it.traer=async n=>{const d=await db.doc(`paginas/${e.id}_${n}`).get(),p=d.exists&&d.data();return p&&/^data:image\/jpeg/.test(p.img||'')?p:null}}
  else{it.file=x.file;it.ana=await abrirArchivo(x.file);
    if(x.porNombre&&x.g.total&&x.g.total!==it.ana.paginas){x.file=null;x.noEsta=true;throw new Error(`El archivo con ese nombre tiene ${it.ana.paginas} páginas y la escritura, ${x.g.total}: no parece el mismo.`)}}
  // Lo ya leído de una escritura larga se guarda por partes; si sus movimientos ya contaban en el mapa, siguen contando mientras tanto
  it.guarda=async()=>{x.parcial=it.parcial;const v=(ST.rep||[]).find(m=>m.id===e.id);await db.doc('reparto/'+e.id).set(Object.assign({},v||{id:e.id,nombre:e.nombre,sin_revisar:true,a_medias:true},{parcial:it.parcial}))};
  const r=await leerConIA(it),mal=[...new Set(it.sinLeer||[])].sort((a,b)=>a-b);
  if(!r||typeof r!=='object'||Array.isArray(r))throw new Error('La IA no ha devuelto datos legibles.');
  if(mal.length){x.parcial=null;const v=(ST.rep||[]).find(m=>m.id===e.id);if(v)delete v.parcial;await db.doc('reparto/'+e.id)[v?'set':'delete'](v);throw new Error(`No está leída entera: ${mal.length===1?'la página':'las páginas'} ${mal.join(', ')} no se ${mal.length===1?'ha':'han'} podido abrir.`)}
  r.paginas_leidas=it.ana.paginas;x.parcial=null;await guardarPropuesta(e,r);
  // Leída del archivo: su texto y las páginas citadas se quedan en Atalaya para la próxima vez
  if(it.file)try{if(it.ana.conTexto)await db.doc('markdown/md_mov_'+e.id).set({soc:e.soc,nombre:e.nombre,esc:e.id,md:it.ana.md.slice(0,MD_MAX),fecha:new Date().toISOString()});
      const cit=new Set((r.socios_despues||[]).concat(r.movimientos||[]).map(m=>m&&+m.pagina).filter(n=>n>=1&&n<=it.ana.paginas)),P=await guardarPaginas(it,e.id,cit),ok=[...new Set([...((e.paginas&&e.paginas.ok)||[]),...P.ok])].sort((a,b)=>a-b);
      await db.doc('escrituras/'+e.id).update({paginas:{total:P.total,ok,motivo:ok.length<P.total?P.motivo:null}})}catch(err){console.warn(err)}
  x.r=limpiarMovs(r,e);x.error=''}
async function leerCompletar(){
  const C=COMP;if(!C||C.trab)return;C.trab=true;C.para=false;C.msg='';let hechas=0,mal=0;
  // Las que no están enteras en Atalaya se buscan en la carpeta conectada
  if(C.L.some(x=>!x.r&&!entera(x.g)&&!x.file)&&conCarpeta()){C.msg='Buscando en la carpeta las escrituras a las que les faltan páginas…';pintarCompletar();let F=null;try{F=await AC().listar(cfgCarpeta(),empCarpeta(),toast)}catch(e){toast('No se ha podido leer la carpeta: '+(e.message||e))}if(F)await repartirArchivos(F);else C.L.forEach(x=>{if(!x.r&&!entera(x.g)&&!x.file)x.noEsta=true});C.msg=''}
  const q=C.L.filter(x=>!x.r&&(entera(x.g)||x.file));
  const una=async x=>{x.leyendo=true;pintarCompletar();
    try{await leerMovimientos(x);hechas++}
    catch(err){if(err&&err.status===429){C.para=true;C.msg=`Se ha agotado la IA disponible por hoy. Lo leído está guardado: vuelva a pulsar este botón cuando haya cuota y seguirá por donde iba.`}else if(err&&(err.code==='red'||err.code==='parado')){C.para=true;C.msg='Se ha cortado la conexión. Lo leído está guardado; inténtelo de nuevo.'}else{mal++;x.error=(err&&err.message?err.message:'No se ha podido leer.').replace(/ (Lo leído \(|Pulse «Reintentar»)[\s\S]*$/,'')+(x.parcial?' Lo leído está guardado: al volver a pulsar se leen solo las páginas que faltan.':'')}}
    x.leyendo=false;pintarCompletar()};
  // Primero las constituciones, que son la base del reparto, y después por fecha: si la IA se acaba, lo leído ya sirve
  const orden=x=>(/constituc/i.test(x.e.tipo||'')?'0':'1')+(x.e.fecha||'9999'),cola=q.slice().sort((a,b)=>orden(a)<orden(b)?-1:1);await Promise.all([0,1].map(async()=>{while(cola.length&&!C.para)await una(cola.shift())}));
  const sin=C.L.filter(x=>!x.r&&!entera(x.g)&&!x.file).length;
  C.trab=false;if(!C.msg)C.msg=`${hechas} ${hechas===1?'escritura leída entera':'escrituras leídas enteras'}.${mal?` ${mal} no se ${mal===1?'ha':'han'} podido leer.`:''}${sin?` De ${sin} falta el archivo: elíjalo abajo.`:''}${hechas?' Revíselas y délas por buenas.':''}`;if(COMP===C)pintarCompletar()}
// Una lectura pasa a contar en el mapa: porque usted la da por buena o porque cumple las comprobaciones («sola»)
async function contarLectura(x,sola){clearTimeout(x.t);await (x.g1||null);const o=Object.assign(limpiarMovs(x.r,x.e),{id:x.e.id,nombre:x.e.nombre,revisado:new Date().toISOString().slice(0,10)},sola?{comprobada:'sola'}:{});await db.doc('reparto/'+x.e.id).set(o);x.buena=true}
async function darPorBuenas(L){
  try{for(const x of L)await contarLectura(x);
    await log(`Movimientos dados por buenos: ${L.map(x=>'«'+x.e.nombre+'»').join(', ')}`);COMP.L=COMP.L.filter(x=>!x.buena);COMP.msg=`${L.length} ${L.length===1?'escritura cuenta':'escrituras cuentan'} ya para el mapa.`;
    if(COMP.L.length)pintarCompletar();else{COMP=null;setTimeout(abrirRecomponer,250)}}
  catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}
// Qué hay de cada escritura sin leer
function estadoPag(x,carp){const g=x.g;if(x.parcial&&Object.keys(x.parcial.res||{}).length)return 'Leída a medias: se sigue por donde iba.';if(g.biblioteca)return `En la biblioteca, ya en texto (${g.total===1?'1 página':g.total+' páginas'})${g.dudas.length?`; algo no se lee bien en la página ${g.dudas.join(', ')}`:''}.`;if(entera(g))return g.total===1?'Su página está guardada.':`Sus ${g.total} páginas están guardadas.`;
  const q=x.file?'se lee del archivo':carp&&!x.noEsta?'se lee de la carpeta':carp?'no se ha encontrado en la carpeta':'hace falta el archivo';
  return (g.faltan==null||g.faltan.length===g.total?'No tiene páginas guardadas':`Solo hay ${g.total-g.faltan.length} de ${g.total} páginas guardadas`)+': '+q+'.'}
function pintarCompletar(){
  const C=COMP;if(!C||(!$('#recCompletar')&&!$('#recPanel')))return;const ia=iaCola(),carp=conCarpeta(),leer=C.L.filter(x=>!x.r&&x.g&&(entera(x.g)||x.file||(carp&&!x.noEsta))),rev=C.L.filter(x=>x.r),nada=C.L.filter(x=>!x.r&&x.g&&!entera(x.g)&&!x.file&&(!carp||x.noEsta)),coste=leer.reduce((a,x)=>a+costeMov(x),0),listo=C.L.every(x=>x.g),pl=(n,a,b)=>`${n} ${n===1?a:b}`;
  const num=(v,set,et,ph)=>h('input',{type:'number',min:0,step:'any',value:v??'',placeholder:ph,'aria-label':et,oninput:e=>set(e.target.value===''?null:+e.target.value)}),txt=(v,set,et,ph)=>h('input',{type:'text',value:v||'',placeholder:ph,'aria-label':et,list:'compNombres',oninput:e=>set(e.target.value.trim()||null)});
  // Lo que se corrige se guarda solo al momento; al dar por buena se anula lo que quede por guardar (darPorBuenas)
  const sinCantidad=r=>r.movimientos.some(m=>m.participaciones==null&&m.pct==null),guarda=x=>{if(x.av)x.av.hidden=!sinCantidad(x.r);clearTimeout(x.t);x.t=setTimeout(()=>{x.g1=guardarPropuesta(x.e,x.r).catch(()=>{})},700)};
  const ficha=x=>{const e=x.e,r=x.r,cons=/constituc/i.test(r.tipo||''),pag=p=>p&&e.paginas?h('button',{class:'enlace-p',type:'button',onclick:()=>verEscritura(e.id,+p)},'p. '+p):null;
    // De qué sociedad son las participaciones: la de la escritura o, si se aportan a una holding, la de la filial
    const selS=m=>{const otra=m.sociedad&&nrmSoc(m.sociedad)!==nrmSoc(r.sociedad)?m.sociedad:'',noms=ST.soc.map(c=>c.nombre).filter(n=>nrmSoc(n)!==nrmSoc(r.sociedad));if(otra&&!noms.some(n=>nrmSoc(n)===nrmSoc(otra)))noms.push(otra);
      return h('select',{'aria-label':'Sociedad a la que pertenecen',onchange:ev=>{m.sociedad=ev.target.value||null;m.cif=null;guarda(x)}},h('option',{value:'',text:'De '+bonito(r.sociedad)}),noms.map(n=>h('option',{value:n,selected:!!otra&&nrmSoc(n)===nrmSoc(otra)||null,text:'De '+bonito(n)})))};
    const filaM=(m,i)=>h('div',{class:'comp-f'},txt(m.de,v=>{m.de=v;guarda(x)},'Quién transmite',/ampl|aument/i.test(m.tipo||'')?'Participaciones nuevas':'Quién vende'),h('span',{'aria-hidden':'true',text:'→'}),txt(m.a,v=>{m.a=v;guarda(x)},'Quién recibe',/reduc/i.test(m.tipo||'')?'Se amortizan':'Quién compra'),num(m.participaciones,v=>{m.participaciones=v;guarda(x)},'Participaciones','Particip.'),num(m.pct,v=>{m.pct=v;guarda(x)},'Porcentaje','%'),selS(m),h('span',{class:'nota'},pag(m.pagina)),h('button',{class:'btn',type:'button','aria-label':'Quitar este movimiento',onclick:()=>{r.movimientos.splice(i,1);guarda(x);pintarCompletar()}},'Quitar'));
    const filaS=(s,i)=>h('div',{class:'comp-f s'},txt(s.nombre,v=>{s.nombre=v||'';guarda(x)},'Socio','Socio'),num(s.participaciones,v=>{s.participaciones=v;guarda(x)},'Participaciones del socio','Particip.'),num(s.pct,v=>{s.pct=v;guarda(x)},'Porcentaje del socio','%'),h('span',{class:'nota'},pag(s.pagina)),h('button',{class:'btn',type:'button','aria-label':'Quitar a este socio',onclick:()=>{r.socios_despues.splice(i,1);guarda(x);pintarCompletar()}},'Quitar'));
    x.av=h('p',{class:'nota cu-dif',hidden:!sinCantidad(r)||null,text:'Hay un movimiento sin cantidad: así no se podrá calcular el porcentaje.'});const vacia=!r.movimientos.length&&!r.socios_despues.length;
    return h('article',{class:'comp-e','data-comp':e.id},h('div',{class:'fila',style:'justify-content:space-between'},h('div',{},h('b',{text:bonito((socById(e.soc)||{}).nombre)}),h('div',{class:'nota',text:`${r.tipo||'Escritura'} · ${fechaEs(r.fecha)} · ${e.nombre}${r.a_mano?' · escrita a mano':r.paginas_leidas?` · leída entera (${pl(r.paginas_leidas,'página','páginas')})`:''}`})),h('div',{class:'fila'},e.paginas?h('button',{class:'btn',type:'button',onclick:()=>verEscritura(e.id)},'Ver la escritura'):null,h('button',{class:'btn oro',type:'button','data-buena':e.id,onclick:()=>darPorBuenas([x])},'Dar por buena'))),
      cons||r.socios_despues.length?h('div',{},h('div',{class:'nota',text:cons?'Fundadores':'Quedan como socios'+(r.socios_completo===false?' (solo los que nombra)':'')}),r.socios_despues.map(filaS),h('button',{class:'btn',type:'button',onclick:()=>{r.socios_despues.push({nombre:'',participaciones:null,pct:null});pintarCompletar()}},'Añadir socio')):null,
      h('div',{},h('div',{class:'nota',text:cons?'Participaciones de otra sociedad que se aportan':'Quién transmite a quién'}),r.movimientos.map(filaM),h('button',{class:'btn',type:'button',onclick:()=>{r.movimientos.push({tipo:/ampl/i.test(r.tipo||'')?'ampliación':'transmisión',de:null,a:null,participaciones:null,pct:null});pintarCompletar()}},cons?'Añadir aportación':'Añadir movimiento')),
      x.av,x.g&&x.g.dudas&&x.g.dudas.length?h('p',{class:'nota cu-dif',text:`En el escaneo hay algo que no se lee bien en la página ${x.g.dudas.join(', ')}: compruebe las cantidades con el documento.`}):null,vacia?h('p',{class:'nota',text:'No consta ningún cambio de socios en esta escritura. Si es correcto, délo por bueno.'}):null)};
  const inp=h('input',{type:'file',id:'compFich',accept:'application/pdf,.pdf,image/*',multiple:true,hidden:true,'aria-label':'Archivos de las escrituras que faltan',onchange:async ev=>{const L=[...ev.target.files].map(f=>({ruta:f.name,file:f}));if(!L.length)return;const n=await repartirArchivos(L);C.msg=n?`${n===1?'1 archivo encontrado':n+' archivos encontrados'}: ya se ${n===1?'puede':'pueden'} leer.`:'Ninguno de esos archivos se llama como las escrituras que faltan.';pintarCompletar()}});
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',id:'recCompletar',style:'max-width:1100px'},h('div',{class:'eyebrow',text:GRP.nombre}),h('h2',{class:'cola-tit',text:'Completar los movimientos'}),
    h('p',{class:'nota',text:'Para saber los porcentajes hace falta quién vendió a quién. Atalaya lee enteras las escrituras donde consta, todas sus páginas: de lo guardado aquí o, si falta alguna página, del archivo original. Usted lo revisa antes de que cuente.'}),
    C.msg?h('p',{class:'aviso-modo',id:'compMsg',role:'status',text:C.msg}):null,
    leer.length?h('div',{class:'fila'},h('button',{class:'btn oro btn-grande',type:'button',id:'compLeer',disabled:!ia||C.trab||!listo||null,onclick:leerCompletar},C.trab?`Leyendo… quedan ${leer.length}`:leer.length===1?'Leer entera la escritura':`Leer enteras las ${leer.length} escrituras`),C.trab?h('button',{class:'btn',type:'button',onclick:()=>{C.para=true;C.msg='Parado. Lo leído está guardado.'}},'Parar'):null,h('span',{class:'nota',id:'compCoste',text:!ia?'La IA no está disponible en esta cuenta: puede escribirlos a mano.':iaCubierta()?'Atalaya cubre el uso de IA de su cuenta.':`Costará unas ${coste} consultas de IA. Si se acaban las de hoy, sigue otro día por donde iba.`})):null,
    rev.length?h('section',{},h('div',{class:'fila',style:'justify-content:space-between'},h('h3',{text:`Por revisar (${rev.length})`}),rev.length>1&&!C.trab?h('button',{class:'btn',type:'button',id:'compTodas',onclick:()=>darPorBuenas(rev)},`Dar las ${rev.length} por buenas`):null),rev.map(ficha)):null,
    C.L.some(x=>!x.r)?h('details',{open:!rev.length&&!C.trab||null,id:'compFaltan'},h('summary',{text:`Sin leer (${C.L.filter(x=>!x.r).length})`}),h('ul',{class:'comp-l'},C.L.filter(x=>!x.r).map(x=>h('li',{},h('span',{},h('b',{text:bonito((socById(x.e.soc)||{}).nombre)}),` · ${x.e.tipo||'escritura'} · ${fechaEs(x.e.fecha)}`,h('small',{class:'nota',text:x.leyendo?' Leyendo…':x.error?' '+x.error:!x.g?'':' '+estadoPag(x,carp)})),h('button',{class:'btn',type:'button','data-mano':x.e.id,disabled:x.leyendo||null,onclick:()=>{const f=((socById(x.e.soc)||{}).socios_hist||[]).find(y=>y.esc===x.e.id),cons=/constituc/i.test(x.e.tipo||'');x.r=limpiarMovs({a_mano:true,tipo:x.e.tipo,socios_despues:cons&&f?f.socios:[],movimientos:cons?[]:[{tipo:/ampl/i.test(x.e.tipo||'')?'ampliación':'transmisión',de:null,a:(f&&f.socios[0]&&f.socios[0].nombre)||' '}]},x.e);x.r.movimientos.forEach(m=>{if(m.a===' ')m.a=null});pintarCompletar()}},'Escribir a mano')))),
      nada.length&&ia?h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'compArchivos',disabled:C.trab||null,onclick:()=>inp.click()},nada.length===1?'Elegir el archivo que falta':`Elegir los archivos de las ${nada.length} que faltan`),inp,carp||carpetaBloqueada()?null:h('button',{class:'btn',type:'button',id:'compCarpeta',onclick:()=>{COMP=null;$('#dlg').close();abrirCarpeta()}},'Conectar la carpeta')):null):null,
    h('datalist',{id:'compNombres'},[...new Set(ST.soc.flatMap(c=>[c.nombre,...(c.socios||[]).map(s=>s.nombre),...(c.socios_hist||[]).flatMap(f=>(f.socios||[]).map(s=>s.nombre))]).filter(Boolean))].map(v=>h('option',{value:v}))),
    h('div',{class:'fila rec-pie'},h('button',{class:'btn',type:'button',id:'compVolver',disabled:C.trab||null,onclick:()=>{COMP=null;abrirRecomponer()}},'Volver al mapa de la familia'))))}
/* ---------- «Actualizar el mapa»: un solo botón ----------
   Hace seguido, sin abrir ventanas ni pedir validaciones, lo que antes eran varios botones:
   1. Mira la carpeta y pone la biblioteca al día (sin IA). 2. Lee solo lo que falta: escrituras nuevas y las que no tienen sus
   movimientos; lo leído no se repite. Si va a gastar más de ACT_AVISO consultas, lo pregunta una vez. 3. Una lectura cuenta sola si
   cumple las comprobaciones (A360Contraste.fiable); si no, queda «por revisar» con su motivo. 4. Recalcula los socios; en un mapa
   traído ya revisado no cambia porcentajes: los contrasta y dice qué no coincide. 5. Pone a cada porcentaje su documento.
   6. Cuentas de cada sociedad (impresos oficiales, sin IA). 7. Lo que no se sabe se convierte en el documento que falta. */
const ACT_AVISO=15;let ACM=null;
function pintarAct(){const z=$('#actMapa'),b=$('#btnActMapa');if(b){b.disabled=!!(ACM&&ACM.trab);b.textContent=ACM&&ACM.trab?'Actualizando…':'Actualizar el mapa'}if(!z)return;z.hidden=!ACM;if(!ACM){z.replaceChildren();return}
  const pl=(n,a,b)=>`${n} ${n===1?a:b}`,F=ACM.fin;
  if(!F){hijos(z,h('p',{class:'act-txt',role:'status'},h('b',{text:ACM.msg||'Actualizando…'})),ACM.pregunta?h('div',{class:'fila'},h('button',{class:'btn oro',type:'button',id:'actSeguir',onclick:()=>ACM.pregunta(true)},'Leerlas ahora'),h('button',{class:'btn',type:'button',id:'actSinIA',onclick:()=>ACM.pregunta(false)},'Seguir sin leerlas')):h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'actParar',disabled:ACM.para||null,onclick:()=>{ACM.para=true;pintarAct()}},ACM.para?'Parando…':'Parar')));return}
  const det=(id,t,L)=>L.length?h('details',{id},h('summary',{text:t}),h('ul',{},L.map(x=>h('li',{},x)))):null,C=F.cob;
  hijos(z,h('div',{class:'fila',style:'justify-content:space-between'},h('p',{class:'act-txt',role:'status',id:'actFin'},h('b',{text:F.titulo})),h('button',{class:'btn',type:'button','aria-label':'Cerrar el resultado',onclick:()=>{ACM=null;pintarAct()}},'Cerrar')),
    F.aviso?h('p',{class:'aviso-modo',id:'actAviso',text:F.aviso}):null,
    h('p',{class:'nota',id:'actFuentes',text:C.total?`${C.conFuente} de ${pl(C.total,'porcentaje','porcentajes')} con su documento enlazado.`:'Todavía no hay socios en el mapa.'}),
    det('actSinSaber',`${pl(C.sinSaber.length,'porcentaje que no se sabe','porcentajes que no se saben')}: falta el documento`,C.sinSaber.map(x=>`${nombreSoc(x.soc)}: qué parte tiene ${bonito(x.socio)}`)),
    det('actNoCoincide',`${pl(F.dif.length,'dato no coincide','datos no coinciden')} con las escrituras leídas`,F.dif.map(x=>h('span',{},`${nombreSoc(x.soc)} · ${bonito(x.socio)}: ${x.mapa==null?'no está en el mapa':'el mapa dice '+pc(x.mapa)} y las escrituras, ${pc(x.escrituras)} `,enlaceEv(x.ev)))),
    det('actRevisar',`${pl(F.rev.length,'lectura necesita','lecturas necesitan')} que usted la mire`,F.rev),
    det('actSinArchivo',`${pl(F.sinArch.length,'escritura sin leer','escrituras sin leer')}: falta su archivo`,F.sinArch),
    det('actSinFuente',`${pl(C.sinFuente.length,'porcentaje sin','porcentajes sin')} documento enlazado`,C.sinFuente.map(x=>`${nombreSoc(x.soc)} · ${bonito(x.socio)}`)),
    h('div',{class:'fila'},F.revMov?h('button',{class:'btn oro',type:'button',id:'actVerRev',onclick:abrirCompletar},'Revisar los movimientos'):null,F.revCola?h('button',{class:'btn oro',type:'button',id:'actVerCola',onclick:abrirCola},'Revisar las escrituras nuevas'):null,F.sinArch.length&&!F.revMov?h('button',{class:'btn',type:'button',onclick:abrirCompletar},'Elegir los archivos que faltan'):null,C.sinSaber.length?h('button',{class:'btn',type:'button',onclick:()=>vista('docs')},'Ver lo que falta'):null,F.cambios?h('button',{class:'btn',type:'button',id:'actDeshacer',onclick:async()=>{await volverMapaAnterior();ACM=null;pintarAct()}},'Volver a los socios de antes'):null))}
const actDice=t=>{if(ACM){ACM.msg=t;pintarAct()}};
async function actualizarMapa(){
  if(ACM&&ACM.trab)return;if(!db){toast('La base de datos no está disponible.');return}if(esModelo()){toast('En la empresa modelo el mapa es un ejemplo y ya está completo.');return}
  if(colaArrancada||colaCreando){toast('Hay una lectura en marcha: espere a que termine.');abrirCola();return}
  if(!ST.soc.length){desplegar();return}
  ACM={trab:true,para:false,msg:conCarpeta()?'Mirando la carpeta…':'Mirando lo que hay guardado…'};pintarAct();
  const A=ACM,sigue=()=>!A.para,rev=[],K=window.A360Contraste,pl=(n,a,b)=>`${n} ${n===1?a:b}`;let aviso='',corte=false,nuevas=0,leidas=0,cuentas=0,lista=null;
  try{
    // 1 · carpeta y biblioteca
    if(conCarpeta())try{lista=await AC().listar(cfgCarpeta(),empCarpeta(),t=>{aviso=t});
      if(lista){aviso='';const X=window.Atalaya;if(!X.biblioteca)await new Promise((ok,ko)=>{const s0=document.createElement('script');s0.src='js/biblioteca.js';s0.onload=ok;s0.onerror=()=>ko(new Error('no se ha podido cargar la biblioteca'));document.head.append(s0)});
        try{await X.biblioteca.poner(window.A360.empresaServidor,lista,t=>actDice('Convirtiendo documentos a texto, sin IA: '+t),()=>A.para)}catch(e){aviso='La biblioteca no se ha podido poner al día: '+(e.message||e)}
        actDice('Buscando lo nuevo…');await procesarCarpeta(lista,{despliegue:true});await esperarPreparacion()}}
      catch(e){aviso='No se ha podido leer la carpeta: '+(e.message||e)}
    BIB.t=0;const docs=await fichasBib();
    // Una escritura que ya está en el mapa (traída o leída) no es nueva: su archivo se une a su ficha
    for(const it of COLA.filter(x=>x.tipo!=='cuentas'&&x.file&&x.ctx.archivo&&['pendiente','error'].includes(x.estado))){
      const ba=n=>nrm(String(n||'').split('/').pop().replace(/\.(pdf|jpe?g|png|webp)$/i,'')),a=it.ctx.archivo,c=ST.esc.filter(e=>!e.nueva&&((a.drive&&e.drive===a.drive)||(e.huella&&e.huella===it.lecId)||(!e.archivo&&ba(e.nombre)===ba(it.nombre)))),e=c.length===1&&!a.prev?c[0]:null;
      if(e){await db.doc('escrituras/'+e.id).update(Object.assign({archivo:a.id,ruta:a.ruta,huella:it.lecId||null},a.drive?{drive:a.drive,drive_carpeta:a.drive_carpeta||null}:{}));await registrarArchivo(it,'procesado',e.id);await borrarLectura(it);COLA.splice(COLA.indexOf(it),1);if(it.ana&&it.ana.pdf)it.ana.pdf.destroy()}}
    // 2 · qué falta por leer
    actDice('Viendo qué falta por leer…');const nue=COLA.filter(x=>x.tipo!=='cuentas'&&x.estado==='pendiente'&&x.file),M=leidasAMedias(),med=ST.repMed||[],prop=ST.repRev||[];
    const mov=[...new Set(sinReparto().concat(M))].map(e=>({e,g:null,r:prop.find(x=>x.id===e.id)||null,parcial:(med.find(x=>x.id===e.id)||{}).parcial||null}));
    for(let i=0;i<mov.length;i+=6)await Promise.all(mov.slice(i,i+6).map(async x=>{x.g=await guardadoDe(x.e)}));
    if(lista)for(const x of mov)if(!x.r&&!entera(x.g)){try{const a=await archivoDe(x.e,lista);if(a){x.file=a.file;x.porNombre=a.porNombre}}catch(e){console.warn(e)}}
    const porMov=mov.filter(x=>!x.r&&(entera(x.g)||x.file)),coste=nue.reduce((a,x)=>a+costeDe(x),0)+porMov.reduce((a,x)=>a+costeMov(x),0),n=nue.length+porMov.length;let leer=n>0&&iaCola();
    if(n&&!iaCola())aviso=aviso||`Hay ${pl(n,'escritura','escrituras')} por leer y la IA no está disponible.`;
    if(leer&&coste>ACT_AVISO&&!iaCubierta()&&sigue()){const disp=iaDisponible();leer=await new Promise(ok=>{A.pregunta=ok;actDice(`Hay ${pl(n,'escritura','escrituras')} por leer: unas ${coste} consultas de IA${disp!=null?` (le quedan ${disp})`:''}. Se leen una sola vez.`)});A.pregunta=null;if(!leer)aviso=`Quedan ${pl(n,'escritura','escrituras')} por leer.`}
    const enParalelo=async(L,k,f)=>{const q=L.slice();await Promise.all(Array.from({length:k},async()=>{while(q.length&&sigue()&&!corte)await f(q.shift())}))};
    if(leer){let i=0;const orden=x=>(/constituc/i.test(x.e.tipo||x.e.acto||'')?'0':'1')+(x.e.fecha||'9999');
      await enParalelo(porMov.sort((a,b)=>orden(a)<orden(b)?-1:1),2,async x=>{actDice(`Leyendo ${++i} de ${n}: ${x.e.nombre}`);
        try{await leerMovimientos(x);leidas++}catch(e){if(e&&e.status===429){corte=true;aviso='Se ha agotado la IA disponible por hoy. Lo leído está guardado: vuelva a pulsar el botón y seguirá por donde iba.'}else if(e&&(e.code==='red'||e.code==='parado')){corte=true;aviso='Se ha cortado la conexión. Lo leído está guardado: vuelva a pulsar el botón.'}else rev.push(`«${x.e.nombre}»: ${String((e&&e.message)||'no se ha podido leer').replace(/ (Lo leído \(|Pulse «Reintentar»)[\s\S]*$/,'')}`)}});
      if(nue.length&&!corte){lotePara=null;await enParalelo(nue,3,async it=>{actDice(`Leyendo ${++i} de ${n}: ${it.nombre}`);it.estado='leyendo';await leerUna(it);if(it.estado==='propuesta')leidas++;if(lotePara)corte=true});
        if(lotePara){aviso=lotePara.red?'Se ha cortado la conexión. Lo leído está guardado: vuelva a pulsar el botón.':'Se ha agotado la IA disponible por hoy. Lo leído está guardado: vuelva a pulsar el botón y seguirá por donde iba.';lotePara=null}}}
    // 3 · lo leído cuenta solo si cumple las comprobaciones
    actDice('Comprobando lo leído…');await copiaMapaAnterior();let revMov=0,revCola=0;
    for(const x of mov.filter(x=>x.r)){const m=K.fiable(x.r,x.g&&x.g.dudas);if(!m)await contarLectura(x,true);else{revMov++;rev.push(`«${x.e.nombre}»: ${m}`)}}
    for(const it of leidasLote().sort((a,b)=>claveCola(a).localeCompare(claveCola(b)))){const mal=(it.sinLeer||[]).length,m=!identificable(it)?'no dice de qué sociedad es':mal?'no se ha leído entera':it.excluir?'la apartó usted':K.fiable(it.r,[]);
      if(m){revCola++;rev.push(`«${it.nombre}»: ${m}`);continue}
      it._escId=it._escId||uid('e');if(sidLote(it)==='nueva')it._sid=it._sid||uid('s');const res=await aplicarLectura(copiaLote(it),sidLote(it),true);it.estado='aplicada';it.escId=res.escId;nuevas++;await registrarArchivo(it,'procesado',res.escId);await borrarLectura(it);if(it.ana&&it.ana.pdf){it.ana.pdf.destroy();it.ana.pdf=null}it.img=null}
    // 4 y 5 · socios, fuentes y lo que no coincide
    actDice('Recalculando los socios…');if(!(ST.cfg||{}).cabecera_confirmada){const k=candidatoCabecera();if(k)await cfgGuardar({cabecera:k.id,cabecera_confirmada:true,cabecera_motivo:k.motivo,cabecera_ev:k.ev||null,cabecera_fecha:new Date().toISOString()})}
    let cambios=await repartoAuto();const R=calcularReparto(),X=K.contrastar(ST.soc,R.soc.concat(R.fuera),ST.esc);for(const [id,socios] of Object.entries(X.cambios)){await db.doc('sociedades/'+id).update({socios});cambios++}
    // El aviso «por comprobar» de una escritura cuyos movimientos ya cuentan está resuelto
    const cuentan=new Set((ST.rep||[]).filter(m=>!m.parcial_paginas).map(m=>m.id));for(const r of ST.rie.filter(r=>r.titulo==='Cambio de socios por comprobar'&&r.estado!=='resuelto'&&r.ev&&cuentan.has(r.ev.esc)))await db.doc('riesgos/'+r.id).update({estado:'resuelto',nota:'Resuelto al leer sus movimientos'});
    // 6 · cuentas
    if(colaCuentas().length&&sigue()){actDice('Llevando las cuentas a cada sociedad…');await leerCuentasLibres();const f=reunirCuentas().filas.filter(x=>!x.viejo);if(f.length){await guardarCuentasCola(f);cuentas=f.length}}
    // 7 · lo que no se sabe es un documento que falta
    const cob=K.cobertura(ST.soc),pide=new Set();for(const x of cob.sinSaber){const doc=`Escritura o libro registro de socios que diga qué parte de ${nombreSoc(x.soc)} tiene ${bonito(x.socio)}`,id=claveF(x.soc,doc);pide.add(id);if(!(ST.fal||[]).some(f=>f.id===id))await db.doc('faltantes/'+id).set({id,soc:x.soc,documento:doc,para:'Quitar el interrogante del mapa',prioridad:'alta',estado:'falta',origen:'automático',motivo:'El porcentaje no consta en lo leído',creado:new Date().toISOString()})}
    for(const f of (ST.fal||[]).filter(f=>f.para==='Quitar el interrogante del mapa'&&f.estado!=='recibido'&&!pide.has(f.id)))await db.doc('faltantes/'+f.id).update({estado:'recibido',nota:'El porcentaje ya consta',fecha:new Date().toISOString()});
    const sinArch=mov.filter(x=>!x.r&&!entera(x.g)&&!x.file).map(x=>`${nombreSoc(x.e.soc)} · ${x.e.nombre}`),hecho=[nuevas?pl(nuevas,'escritura nueva','escrituras nuevas'):'',leidas-nuevas>0?pl(leidas-nuevas,'escritura leída','escrituras leídas'):'',cambios?pl(cambios,'sociedad cambiada o con fuentes nuevas','sociedades cambiadas o con fuentes nuevas'):'',cuentas?pl(cuentas,'ejercicio de cuentas','ejercicios de cuentas'):''].filter(Boolean);
    await cfgGuardar({mapa_actualizado:new Date().toISOString()});await log('Mapa actualizado: '+(hecho.join(', ')||'sin cambios'));
    A.fin={titulo:(A.para?'Parado. Lo hecho está guardado. ':'')+(hecho.length?'Mapa actualizado: '+hecho.join(', ')+'.':'El mapa ya estaba al día.'),aviso,cob:K.cobertura(ST.soc),dif:X.noCoincide,rev,revMov,revCola,sinArch,cambios}}
  catch(e){console.warn(e);A.fin={titulo:'No se ha podido terminar: '+(e.message||e.code||e),aviso:'Lo hecho hasta aquí está guardado: vuelva a pulsar el botón.',cob:K.cobertura(ST.soc),dif:[],rev,revMov:0,revCola:0,sinArch:[],cambios:0}}
  A.trab=false;pintarCola();repintar();pintarAct()}
/* ---------- organizar las sociedades: quitar, sacar del grupo, mover, ordenar por % de la patrimonial y ver las que faltan ----------
   Los porcentajes salen de las escrituras y no se tocan aquí: esto cambia qué se dibuja y dónde (js/mapa/organizar.js). */
let MOV=null,orgPat='';
const empresasCliente=()=>{const P=window.Atalaya&&window.Atalaya.platform,E=window.A360.empresa||{};try{const L=P&&P.empresas&&P.empresas.delCliente?P.empresas.delCliente(E.id):[],cab=L.length&&P.empresas.reales?P.empresas.reales().find(e=>e.id===E.id):null;return cab&&cab.sociedadNombre?L.concat([{id:cab.id,nombre:cab.sociedadNombre,mapaSoc:cab.mapaSoc}]):L}catch(e){return []}};
const posDe=()=>Object.fromEntries([...socDibujo().map(c=>['sociedades/'+c.id,[c.x,c.y]]),...perDibujo().map(p=>['personas/'+p.id,[p.x,p.y]])]);
async function guardarPos(nuevas,antes){for(const [ruta,p] of Object.entries(nuevas)){const v=antes[ruta];if(v&&v[0]===p[0]&&v[1]===p[1]&&!(ruta.startsWith('sociedades/')&&(socById(ruta.slice(11))||{})._auto))continue;await db.doc(ruta).update({x:p[0],y:p[1]})}
  await cfgGuardar({orden_anterior:{fecha:new Date().toISOString(),pos:antes}})}
// Quitar guarda la sociedad y lo suyo apartado: no se dibuja ni cuenta, y se puede recuperar entera
async function apartarSoc(c,si){const marca=si?{apartado:true,quitada:new Date().toISOString()}:{apartado:false,quitada:null},rie=si?ST.rie.filter(r=>r.soc===c.id):((ST.apar||{}).rie||[]).filter(r=>r.apartado_con===c.id),fal=si?ST.fal.filter(r=>r.soc===c.id):((ST.apar||{}).fal||[]).filter(r=>r.apartado_con===c.id);
  for(const [col,L] of [['riesgos',rie],['faltantes',fal]])for(const r of L)await db.doc(col+'/'+r.id).update({apartado:!!si,apartado_con:si?c.id:null});
  await db.doc('sociedades/'+c.id).update(marca);await log((si?'Quitada del mapa: ':'Vuelve al mapa: ')+c.nombre)}
async function borrarSoc(c){for(const [col,k] of [['riesgos','rie'],['faltantes','fal']])for(const r of ((ST.apar||{})[k]||[]).filter(r=>r.apartado_con===c.id))await db.doc(col+'/'+r.id).delete();await db.doc('sociedades/'+c.id).delete();await log('Borrada: '+c.nombre)}
function abrirOrganizar(){
  const O=window.A360Organizar,D=socDibujo(),d=$('#dlg');if(!orgPat||!socById(orgPat))orgPat=GRP.dom;let ocupado=false,aviso='',confirma=null;
  const hacer=async(f,t)=>{if(ocupado||!db)return;ocupado=true;pinta();try{await f();aviso=t}catch(e){aviso='No se ha podido guardar: '+(e.message||e.code)}ocupado=false;confirma=null;await new Promise(r=>setTimeout(r,60));pinta()};
  const pinta=()=>{const S=socDibujo(),P=O.parte(S,orgPat),MI=O.parte(S,orgPat,true),L=O.orden(S,orgPat,P),pat=socById(orgPat),F=O.faltan({soc:ST.soc,apartadas:(ST.apar||{}).soc||[],registro:empresasCliente()}),nF=F.nombradas.length+F.registro.length+F.fuera.length+F.quitadas.length,ant=(ST.cfg||{}).orden_anterior,b=(t,f,o)=>h('button',Object.assign({class:'btn',type:'button',onclick:f,disabled:ocupado},o||{}),t);
    const hijas=c=>S.filter(x=>(x.socios||[]).some(y=>y.ref===c.id)).map(x=>bonito(x.corto||x.nombre));
    const fila=c=>{const n=riesgosAbiertos(c.id).length,cab=c.id===GRP.dom,H=hijas(c);return h('div',{class:'org-f','data-org':c.id},h('b',{class:'num',text:c.id===orgPat?'Patrimonial':P[c.id]==null?(MI[c.id]>0?'Al menos '+pc(MI[c.id]):'Sin dato'):P[c.id]===0?'No cuelga':pc(P[c.id])}),h('span',{},h('b',{text:bonito(c.corto||c.nombre)}),h('span',{class:'nota',text:[n?`${n} ${n===1?'riesgo':'riesgos'}`:'',c.documentada?'':'sin escrituras'].filter(Boolean).join(' · ')})),
      confirma&&confirma.id===c.id?h('span',{class:'org-c'},h('span',{class:'nota',text:(confirma.que==='quitar'?'¿Quitarla del mapa? Se guarda con sus riesgos y puede recuperarla.':'¿Sacarla del grupo? Seguirá debajo del mapa, con su ficha.')+(H.length?` Es socia de ${H.join(', ')}: lo que la familia tenga a través de ella dejará de contar.`:'')}),b(confirma.que==='quitar'?'Quitar':'Sacar del grupo',()=>hacer(()=>confirma.que==='quitar'?apartarSoc(c,true):db.doc('sociedades/'+c.id).update({fuera_grupo:true}).then(()=>log('Fuera del grupo: '+c.nombre)),`${bonito(c.corto||c.nombre)} ya no está en el dibujo. Puede devolverla más abajo.`),{class:'btn oro','data-si':c.id}),b('Cancelar',()=>{confirma=null;pinta()}))
        :h('span',{class:'org-c'},cab?h('span',{class:'nota',text:'De ella cuelga el mapa'}):[b('Sacar del grupo',()=>{confirma={id:c.id,que:'fuera'};pinta()},{'data-sacar':c.id}),b('Quitar del mapa',()=>{confirma={id:c.id,que:'quitar'};pinta()},{'data-quitar':c.id})]))};
    const falta=(t,sub,bs)=>h('div',{class:'org-f falta'},h('span',{},h('b',{text:t}),h('span',{class:'nota',text:sub})),h('span',{class:'org-c'},bs));
    const alta=(nombre)=>hacer(async()=>{const id=uid('s');await db.doc('sociedades/'+id).set({id,nombre,corto:nombre.replace(/,?\s*(S\.?\s?[LA]\.?U?\.?|SOCIEDAD (LIMITADA|AN[OÓ]NIMA))$/i,'').slice(0,28),papel:'Añadida al organizar el mapa; faltan sus escrituras',documentada:false,cif:'',admin:'',valor:null,socios:[]});for(const c of ST.soc){if((c.socios||[]).some(x=>!x.ref&&O.nrm(x.nombre)===O.nrm(nombre)))await db.doc('sociedades/'+c.id).update({socios:c.socios.map(x=>!x.ref&&O.nrm(x.nombre)===O.nrm(nombre)?Object.assign({},x,{ref:id,tipo:'grupo'}):x)})}await log('Añadida al mapa: '+nombre)},`${nombre} está en el mapa, sin escrituras todavía.`);
    $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',id:'organizar','aria-busy':String(ocupado)},h('div',{class:'eyebrow',text:'Mapa societario'}),h('h2',{style:'font-family:var(--f-display);font-size:28px;margin:4px 0',text:'Organizar sociedades'}),
      h('p',{class:'nota',text:'Los porcentajes salen de las escrituras y aquí no cambian: usted decide qué se dibuja y dónde.'}),aviso?h('p',{class:'aviso-modo',id:'orgAviso',role:'status',text:aviso}):null,
      h('label',{class:'org-pat'},'Patrimonial de referencia ',h('select',{id:'orgPat',onchange:e=>{orgPat=e.target.value;pinta()}},S.map(c=>h('option',{value:c.id,selected:c.id===orgPat||null,text:bonito(c.corto||c.nombre)})))),
      h('div',{class:'fila',style:'margin:10px 0'},b('Ordenar el mapa por %',()=>hacer(async()=>{const antes=posDe(),per=perDibujo().slice().sort((a,b)=>(a.x||0)-(b.x||0)),y0=per.length?195:80,ancho=1000,Q=O.colocar(S,orgPat,P,{y0,ancho}),paso=Math.min(130,(ancho-60)/Math.max(per.length,1)),np={};Object.entries(Q).forEach(([k,p])=>{np['sociedades/'+k]=[p.x,p.y]});per.forEach((p,i)=>{np['personas/'+p.id]=[Math.round(ancho/2+(i-(per.length-1)/2)*paso),60]});await guardarPos(np,antes);await log('Mapa ordenado por % de '+(pat||{}).nombre)},'Mapa ordenado: la patrimonial arriba y las demás de más a menos, de izquierda a derecha.'),{class:'btn oro',id:'orgOrdenar'}),
        b('Mover en el dibujo',()=>{d.close();empezarMover()},{id:'orgMover'}),ant&&ant.pos?b('Volver a la colocación anterior',()=>hacer(async()=>{const hoy=posDe(),np=Object.fromEntries(Object.entries(ant.pos).filter(([r])=>r in hoy));await guardarPos(np,hoy)},'Colocación anterior recuperada.'),{id:'orgDeshacer'}):null),
      h('h3',{text:`En el mapa · ${L.length}`}),h('div',{class:'org-l',id:'orgLista'},L.map(fila)),
      h('h3',{id:'orgFaltan',text:`No están en el mapa · ${nF}`}),!nF?h('p',{class:'nota',text:'No consta ninguna: todas las sociedades que se nombran están dibujadas.'}):h('div',{class:'org-l',id:'orgFuera'},
        F.nombradas.map(x=>falta(x.nombre,`Es socia de ${x.en.join(', ')} y no tiene caja`,b('Ponerla en el mapa',()=>alta(x.nombre),{'data-alta':x.nombre}))),
        F.registro.map(x=>falta(x.nombre,'Está dada de alta como sociedad del cliente',b('Ponerla en el mapa',()=>alta(x.nombre),{'data-alta':x.nombre}))),
        F.fuera.map(c=>falta(bonito(c.corto||c.nombre),'Marcada fuera del grupo',b('Meterla en el grupo',()=>hacer(async()=>{await db.doc('sociedades/'+c.id).update({fuera_grupo:false,x:null,y:null});await log('Dentro del grupo: '+c.nombre)},`${bonito(c.corto||c.nombre)} está en el mapa.`),{'data-dentro':c.id}))),
        F.quitadas.map(c=>confirma&&confirma.id===c.id?falta(bonito(c.corto||c.nombre),'¿Borrarla para siempre, con sus riesgos y lo que tenía pedido? Sus escrituras se conservan. No se puede deshacer.',[b('Borrar para siempre',()=>hacer(()=>borrarSoc(c),`${c.nombre} está borrada.`),{class:'btn oro','data-borrar-si':c.id}),b('Cancelar',()=>{confirma=null;pinta()})]):falta(bonito(c.corto||c.nombre),c.quitada?'Quitada del mapa por usted':'Apartada: venía de una lectura anterior',[b('Recuperar',()=>hacer(()=>apartarSoc(c,false),`${bonito(c.corto||c.nombre)} vuelve a estar en el mapa.`),{'data-recuperar':c.id}),b('Borrar',()=>{confirma={id:c.id,que:'borrar'};pinta()},{'data-borrar':c.id})]))),
      F.sinAlta.length?h('p',{class:'nota',id:'orgSinAlta'},`En el mapa y sin dar de alta como sociedad del cliente: ${F.sinAlta.map(c=>bonito(c.corto||c.nombre)).join(', ')}. `,h('a',{href:'portal.html#empresas'},'Darlas de alta')):null))};
  pinta();if(!d.open)d.showModal()}
/* Mover: se arrastran las cajas (o con las flechas del teclado) y no se guarda nada hasta que se dice */
function empezarMover(){if(!db)return;autoPos();MOV={antes:posDe()};vista('mapa');pintarMapa();pintarBarraMover();$('.lienzo').scrollIntoView({behavior:'smooth',block:'start'})}
function pintarBarraMover(){const z=$('#barraMover');if(!z)return;z.hidden=!MOV;$('#red').classList.toggle('moviendo',!!MOV);if(!MOV)return;const fin=async si=>{const M=MOV,ahora=posDe();MOV=null;pintarBarraMover();if(si)try{await guardarPos(ahora,M.antes);await log('Sociedades movidas en el mapa');toast('Colocación guardada')}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}else{for(const c of ST.soc){const p=M.antes['sociedades/'+c.id];if(p){c.x=p[0];c.y=p[1]}}}pintarMapa()};
  hijos(z,h('span',{text:'Arrastre cada caja a su sitio. Con el teclado: elija una y use las flechas.'}),h('button',{class:'btn oro',type:'button',id:'movGuardar',onclick:()=>fin(true)},'Guardar la colocación'),h('button',{class:'btn',type:'button',id:'movCancelar',onclick:()=>fin(false)},'Cancelar'))}
function moverCaja(e,c,g){if(!MOV)return;e.preventDefault();const svg=$('#red'),T=svg.getScreenCTM().inverse(),pt=ev=>new DOMPoint(ev.clientX,ev.clientY).matrixTransform(T),i=pt(e),x0=c.x,y0=c.y;g.classList.add('arrastra');try{g.setPointerCapture(e.pointerId)}catch(x){}
  const mueve=ev=>{const p=pt(ev);c.x=Math.max(80,Math.round(x0+p.x-i.x));c.y=Math.max(40,Math.round(y0+p.y-i.y));g.setAttribute('transform',`translate(${c.x-75},${c.y-32})`)},suelta=()=>{g.removeEventListener('pointermove',mueve);g.removeEventListener('pointerup',suelta);g.removeEventListener('pointercancel',suelta);if(MOV)pintarMapa()};
  g.addEventListener('pointermove',mueve);g.addEventListener('pointerup',suelta);g.addEventListener('pointercancel',suelta)}
function moverTecla(e,c){const D={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];if(!D)return;e.preventDefault();c.x=Math.max(80,c.x+D[0]);c.y=Math.max(40,c.y+D[1]);pintarMapa();const n=$(`#red .nodo[data-id="${c.id}"]`);if(n)n.focus()}

// Sociedades con escrituras que no son del grupo: no se dibujan, pero siguen a mano debajo del mapa
function pintarFuera(){const d=$('#fueraGrupo');if(!d)return;const L=ST.soc.filter(c=>c.fuera_grupo),A=(ST.apar||{}).soc||[],bot=(c,id,f)=>h('button',{class:'btn',type:'button',[id]:c.id,title:c.nombre,onclick:f},bonito(c.corto||c.nombre).replace(/\s*\(fuera del grupo\)\s*$/i,''));d.hidden=!L.length&&!A.length;
  hijos(d,L.length?[h('span',{class:'nota',text:'Fuera del grupo (no son de la familia ni de sus sociedades): '}),...L.map(c=>bot(c,'data-fuera',()=>elegir(c.id)))]:null,
    A.length?h('details',{id:'apartadas',style:'width:100%'},h('summary',{class:'nota',text:`${A.length} ${A.length===1?'sociedad de una lectura anterior apartada':'sociedades de lecturas anteriores apartadas'} del mapa. Toque una para recuperarla.`}),h('div',{class:'fila'},A.map(c=>bot(c,'data-apartada',async()=>{if(confirm(`¿Volver a poner «${c.nombre}» en el mapa?`))await db.doc('sociedades/'+c.id).update({apartado:false})})))):null)}

/* ---------- lectura en bloque: un borrador del mapa con todas las escrituras, «Crear el mapa» y líneas a corregir ----------
   Borrador: las propuestas leídas se aplican por orden de fecha con la misma lógica que la revisión una a una
   (aplicarLectura: sociedad por CIF o denominación, socios, administración, hallazgos con el criterio de los tres textos),
   pero sobre una copia en memoria del mapa (dbMemoria y ST de borrador). La copia se recorre sin esperar a nada de fuera
   (solo promesas ya resueltas), así que el mapa real no se toca ni se repinta mientras tanto. «Crear el mapa» aplica de
   verdad lo marcado, en el mismo orden, y guarda las páginas de cada escritura. */
function dbMemoria(base){
  const cl=v=>v==null?v:JSON.parse(JSON.stringify(v)),datos={};for(const [k,v] of Object.entries(base||{}))datos[k]=cl(v);
  const refrescar=col=>{const k=COLS[col];if(!k)return;ST[k]=Object.keys(datos).filter(r=>r.startsWith(col+'/')).sort().map(r=>Object.assign({id:r.slice(col.length+1)},cl(datos[r])))};
  const poner=(ruta,v)=>{if(v==null)delete datos[ruta];else datos[ruta]=cl(v);refrescar(ruta.split('/')[0])};
  const doc=ruta=>{const id=ruta.split('/').pop();return {id,path:ruta,async get(){return {id,exists:ruta in datos,data:()=>cl(datos[ruta])}},async set(v,o){poner(ruta,o&&o.merge?Object.assign({},datos[ruta]||{},cl(v)):v)},
    async update(v){if(!(ruta in datos))throw Object.assign(new Error('No existe '+ruta),{code:'not_found'});poner(ruta,Object.assign({},datos[ruta],cl(v)))},async delete(){poner(ruta,null)}}};
  const collection=col=>({path:col,doc:id=>doc(col+'/'+(id||uid('b'))),async add(v){const d=doc(col+'/'+uid('b'));await d.set(v);return d},
    async get(){const docs=Object.keys(datos).filter(r=>r.startsWith(col+'/')).sort().map(r=>({id:r.slice(col.length+1),data:()=>cl(datos[r])}));return {docs,size:docs.length,empty:!docs.length}}});
  return {doc,collection,refrescar}}
// Sociedad a la que va una lectura: la elegida a mano o la que digan el CIF y la denominación (como en la revisión una a una)
const sidLote=it=>(it.sid&&it.sid!=='nueva'&&socById(it.sid))?it.sid:socDeLectura(it.r||{},it.ctx||{});
// Propuesta por la carpeta para una escritura que no dice de qué sociedad es: si las demás escrituras leídas de su misma
// carpeta (o, si no hay, de la carpeta de encima) son todas de una sola sociedad, esa. Mandan las escrituras: solo se
// propone (con un botón en el borrador), nunca se aplica sola.
function socPorCarpeta(it,L){let d=dirDe(it);
  while(d){const otras=L.filter(x=>x!==it&&identificable(x)&&(dirDe(x)===d||dirDe(x).startsWith(d+'/'))),noms=[...new Set(otras.map(x=>nrmSoc(String((x.r||{}).sociedad||''))).filter(Boolean))];
    if(noms.length===1)return String(otras.find(x=>nrmSoc(String((x.r||{}).sociedad||''))===noms[0]).r.sociedad);if(noms.length>1)return null;
    d=d.includes('/')?d.slice(0,d.lastIndexOf('/')):''}
  return null}
// Sin denominación ni CIF no se sabe de qué sociedad es: no se crea una sociedad con el nombre del archivo
const identificable=it=>{const r=it.r||{},cx=it.ctx||{};return !!(String(r.sociedad||'').trim()||String(r.cif||'').trim()||(it.sid&&it.sid!=='nueva')||(cx.soc&&cx.soc!=='nueva'&&socById(cx.soc)))};
// La lectura con los hallazgos que se han desmarcado quitados
function copiaLote(it){const r=it.r||{},q=it.quitar||new Set();return Object.assign({},it,{r:Object.assign({},r,{riesgos:(r.riesgos||[]).filter((x,i)=>!q.has(i))})})}
const leidasLote=()=>COLA.filter(x=>x.estado==='propuesta'&&x.tipo!=='cuentas');
const incluidasLote=()=>leidasLote().filter(x=>identificable(x)&&!x.excluir);
// Una simulación cada vez: cambia «ST» y «db» mientras dura, así que dos a la vez (dos borradores pintándose seguidos) se
// devolverían mal el uno al otro y la segunda podría escribir en el mapa de verdad
let simCadena=Promise.resolve();
function simular(L){const p=simCadena.then(()=>simular1(L));simCadena=p.catch(()=>{});return p}
async function simular1(L){
  const real=ST,realDb=db,mem=dbMemoria(db&&db._datos?db._datos():{});
  ST=Object.assign({},real);db=mem;SIMULANDO=true;
  try{
    Object.keys(COLS).forEach(col=>mem.refrescar(col));
    const traza=[],fotoDe=c=>c?{socios:(c.socios||[]).map(x=>({nombre:x.nombre,pct:x.pct})),admin:c.admin||'',hay:!!(c.socios||[]).length}:{socios:[],admin:'',hay:false};
    for(const it of L){
      const r=it.r||{},sid=sidLote(it),antes=fotoDe(sid!=='nueva'?socById(sid):null);
      const res=await aplicarLectura(copiaLote(it),sid);
      traza.push({it,sid:res.soc,nueva:sid==='nueva',fecha:r.fecha||it.fecha||null,tipo:r.tipo||'',resumen:r.resumen||'',antes,socios:(r.socios_despues||[]).filter(x=>x&&x.nombre).map(x=>({nombre:x.nombre,pct:x.pct==null||x.pct===''?null:+x.pct})),admins:(r.administradores||[]).filter(Boolean),previstas:(res.P&&res.P.previstas)||0,total:(res.P&&res.P.total)||0})}
    return {traza,soc:ST.soc.slice(),esc:ST.esc.slice(),cab:candidatoCabecera(),avisos:calcularReparto().avisos}}
  finally{ST=real;db=realDb;SIMULANDO=false}}
// Lo que no cuadra entre escrituras: se dice, no se arregla solo (manda la última por fecha)
function conflictosDe(T){
  const out=[],por={},nom=t=>'«'+t.it.nombre+'»',clave=x=>nrmSoc(x.nombre)||nrm(x.nombre);
  T.forEach(t=>(por[t.sid]=por[t.sid]||[]).push(t));
  for(const [sid,L] of Object.entries(por)){
    for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(!a.fecha||a.fecha!==b.fecha||!a.socios.length||!b.socios.length)continue;
      const ma=new Map(a.socios.map(x=>[clave(x),x])),dif=[];
      b.socios.forEach(x=>{const y=ma.get(clave(x));if(!y)dif.push(`${x.nombre}: no está en ${nom(a)} y tiene ${pc(x.pct)} en ${nom(b)}`);else if(x.pct!=null&&y.pct!=null&&Math.abs(x.pct-y.pct)>0.01)dif.push(`${x.nombre}: ${pc(y.pct)} en ${nom(a)} y ${pc(x.pct)} en ${nom(b)}`)});
      a.socios.forEach(y=>{if(!b.socios.some(x=>clave(x)===clave(y)))dif.push(`${y.nombre}: ${pc(y.pct)} en ${nom(a)} y no está en ${nom(b)}`)});
      if(dif.length)out.push({tipo:'porcentaje',sid,titulo:'Dos escrituras del mismo día dan porcentajes distintos',texto:`${fechaEs(a.fecha)} · ${dif.join('; ')}. En el borrador manda la que se aplica la última (${nom(b)}): compruebe cuál es la buena.`})}
    L.forEach(t=>{
      const suma=t.socios.length&&t.socios.every(x=>x.pct!=null)?t.socios.reduce((s,x)=>s+x.pct,0):null;
      if(suma!=null&&Math.abs(suma-100)>0.5)out.push({tipo:'suma',sid,titulo:'Los porcentajes no suman el 100 %',texto:`${nom(t)} deja socios que suman ${pc(suma)}.`});
      if(/compraventa|transmisi|donaci|herencia|venta|permuta|aportaci/i.test(t.tipo)&&!t.antes.hay)out.push({tipo:'transmision',sid,titulo:'Transmisión sin la adquisición previa',texto:`${nom(t)} (${fechaEs(t.fecha)}) transmite participaciones, pero ninguna escritura anterior dice quién las tenía: falta la constitución o la compra anterior.`});
      if(/renov|reelec|prorrog/i.test(t.tipo+' '+t.resumen)){const ant=nrm(t.antes.admin),sin=t.admins.filter(a=>!ant||!ant.includes(nrm(a)));if(!ant||sin.length)out.push({tipo:'cargo',sid,titulo:'Cargo renovado sin nombramiento previo',texto:`${nom(t)} renueva a ${(sin.length?sin:t.admins).join(', ')||'un administrador'}, pero ninguna escritura anterior lo nombra.`})}
      if(!t.fecha)out.push({tipo:'fecha',sid,titulo:'Escritura sin fecha',texto:`No se ha leído la fecha de ${nom(t)}: en el borrador va al final.`})})}
  return out}
let borradorTok=0, loteCab=null;
// La cabecera propuesta se confirma con el mapa salvo que ya haya una confirmada (entonces hay que marcarlo a propósito)
const cabLote=()=>loteCab!=null?loteCab:!((ST.cfg||{}).cabecera_confirmada&&socById((ST.cfg||{}).cabecera));
async function pintarBorrador(){
  const c=$('#colaCuerpo'),d=$('#dlgCola');c.dataset.vista='borrador';const tok=++borradorTok,scroll=[d.scrollTop,c.scrollTop];
  const leidas=leidasLote(),sinSoc=leidas.filter(x=>!identificable(x)),ileg=COLA.filter(x=>x.estado==='error'&&x.tipo!=='cuentas'),incl=incluidasLote(),sinLeer=COLA.filter(x=>x.estado==='falta_archivo');
  let S;try{S=await simular(incl)}catch(e){console.error(e);hijos(c,h('h2',{class:'cola-tit',text:'Borrador del mapa'}),h('p',{class:'aviso-modo',text:'No se ha podido preparar el borrador: '+(e.message||e)}),h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'colaVolver',onclick:()=>{colaVista=null;pintarCola(true)}},'‹ Volver a la cola')));return}
  if(tok!==borradorTok||colaVista!=='borrador')return;
  const nomS=id=>{const x=S.soc.find(y=>y.id===id);return x?x.corto||x.nombre:nombreSoc(id)},porIt=new Map(S.traza.map(t=>[t.it,t]));
  // Hallazgos con el criterio de los tres textos (los desmarcados no cuentan)
  const hall=[];for(const it of leidas.filter(identificable))((it.r&&it.r.riesgos)||[]).forEach((x,i)=>{if(x&&x.titulo)hall.push({it,i,x,k:clasificar(x),on:!it.excluir&&!(it.quitar&&it.quitar.has(i))})});
  const cuenta=k=>hall.filter(z=>z.on&&z.k.clase===k).length;
  const tocadas=[...new Set(S.traza.map(t=>t.sid))],grupoIds=new Set(S.soc.map(x=>x.id));
  const socios=new Set();S.soc.forEach(x=>(x.socios||[]).forEach(so=>{if(!(so.ref&&grupoIds.has(so.ref)))socios.add(nrmSoc(so.nombre)||nrm(so.nombre))}));
  const conf=conflictosDe(S.traza);
  const pl=(n,a,b)=>`${n} ${n===1?a:b}`;
  const resumen=[pl(incl.length,'escritura','escrituras'),pl(S.soc.length,'sociedad','sociedades'),pl(socios.size,'socio','socios'),pl(cuenta('incumplimiento'),'incumplimiento','incumplimientos'),pl(cuenta('revisar'),'riesgo a revisar','riesgos a revisar'),pl(cuenta('nota'),'nota','notas')].join(' · ')+(ileg.length+sinSoc.length?` · ${ileg.length+sinSoc.length} sin poder leer`:'')+(sinLeer.length?` · ${sinLeer.length} sin leer`:'');
  const repinta=()=>pintarBorrador();
  const verP=(it,x)=>{const n=+x.pagina||1;return it.ana?h('button',{class:'enlace-p',type:'button',onclick:e=>{e.preventDefault();visorDialogo(fuenteCola(it),n,{pagina:n,cita:x.cita,caja:x.caja})}},'p. '+n):h('span',{class:'nota',text:'p. '+n})};
  // Vista previa del mapa: cada sociedad con sus socios de hoy, su administración y su historia
  const ord=S.soc.slice().sort((a,b)=>(S.cab&&b.id===S.cab.id)-(S.cab&&a.id===S.cab.id)||tocadas.indexOf(a.id)-tocadas.indexOf(b.id));
  const tarjeta=x=>{const T=S.traza.filter(t=>t.sid===x.id),nueva=!socById(x.id),hist=(x.socios_hist||[]).slice(0,-1);
    return h('div',{class:'bor-soc','data-soc':x.nombre},
      h('div',{class:'bor-soc-h'},h('b',{text:x.nombre}),h('span',{class:'chip '+(nueva?'oro':'neutro'),text:nueva?'Nueva':'Ya en el mapa'}),S.cab&&S.cab.id===x.id?h('span',{class:'chip ambar',text:'Cabecera propuesta'}):null,x.cif?h('span',{class:'nota',text:'CIF '+x.cif}):null),
      h('div',{class:'tabla-wrap'},h('table',{},h('thead',{},h('tr',{},h('th',{text:'Socio hoy'}),h('th',{class:'num',text:'%'}))),h('tbody',{},(x.socios||[]).length?(x.socios||[]).map(so=>h('tr',{},h('td',{text:so.nombre+(so.ref&&grupoIds.has(so.ref)?' (del grupo)':'')}),h('td',{class:'num',text:so.pct==null?'—':pc(+so.pct)}))):h('tr',{},h('td',{colspan:2,text:'Sin socios leídos.'}))))),
      h('p',{class:'nota'},h('b',{text:'Administración: '}),x.admin||'sin leer',(x.admin_hist||[]).length>1?` (antes: ${(x.admin_hist||[]).slice(0,-1).map(a=>`${a.admin}, ${fechaEs(a.fecha)}`).join('; ')})`:''),
      hist.length?h('details',{class:'bor-hist'},h('summary',{text:`Socios a lo largo del tiempo (${hist.length+1} momentos)`}),h('ul',{},(x.socios_hist||[]).map((e,i,A)=>h('li',{class:i===A.length-1?'bor-hoy':''},`${fechaEs(e.fecha)} · ${e.tipo||'escritura'} · `,h('i',{text:e.fuente}),': '+(e.socios||[]).map(so=>`${so.nombre} ${so.pct==null?'—':pc(so.pct)}`).join(', ')+(i===A.length-1?' (manda esta)':''))))):null,
      T.length?h('div',{class:'bor-esc'},T.map(t=>h('label',{class:'bor-chk'},h('input',{type:'checkbox',checked:true,'data-esc':t.it.nombre,onchange:e=>{t.it.excluir=!e.target.checked;repinta()}}),` ${fechaEs(t.fecha)} · ${t.tipo||'escritura'} · ${t.it.nombre}${dirDe(t.it)?' ('+dirDe(t.it)+')':''}${t.it.socPorCarpeta?' · sociedad por su carpeta':''}`))):null)};
  const excl=leidas.filter(x=>identificable(x)&&x.excluir);
  // Hallazgos por clase, con su página
  const grupoH=(k,tit)=>{const L=hall.filter(z=>z.k.clase===k&&!z.it.excluir);if(!L.length)return null;
    return h('div',{class:'bor-hall','data-clase':k},h('h4',{text:`${tit} · ${L.filter(z=>z.on).length}`}),h('div',{class:'lista'},L.map(z=>{const t=porIt.get(z.it);return h('label',{class:'accion bor-chk','data-clase':k},
      h('span',{},h('input',{type:'checkbox',checked:z.on,onchange:e=>{z.it.quitar=z.it.quitar||new Set();e.target.checked?z.it.quitar.delete(z.i):z.it.quitar.add(z.i);repinta()}}),' ',h('b',{text:z.x.titulo}),` · ${t?nomS(t.sid):''} — ${z.x.que||''} `,z.x.cita?h('mark',{class:'subraya',text:'«'+z.x.cita+'»'}):null,' ',verP(z.it,z.x),' ',h('span',{class:'nota',text:z.it.nombre}),z.k.rebajada?h('span',{class:'nota',text:' Se queda en nota: '+z.k.motivo+'.'}):null),chipClase(k,z.k.norma))})))};
  // Espacio para las páginas: lo que se guardaría y lo que cabe
  const E=window.A360.espacio||{},lim=E.limite||null,usado=E.bytes||0,previstas=S.traza.reduce((a,t)=>a+t.previstas,0),totalPag=S.traza.reduce((a,t)=>a+t.total,0),sinArch=S.traza.filter(t=>!t.it.ana).length;
  const porPag=200*1024,caben=lim?Math.max(0,Math.floor((lim*PAG_RESTO-usado)/porPag)):null,mb=b=>(b/1048576).toLocaleString('es-ES',{maximumFractionDigits:1})+' MB';
  const espacio=h('div',{class:'aviso-modo',id:'colaEspacio'},`Páginas que se guardarán como imagen: unas ${previstas} de ${totalPag} (≈ ${mb(previstas*porPag)}).`+(lim?` El mapa de esta empresa usa ${mb(usado)} de ${mb(lim)}.`:'')+
    (caben!=null&&caben<previstas?` Con ese límite caben unas ${caben} páginas más, sin contar las citadas, que tienen preferencia: el resto se quedará sin imagen (los datos de las escrituras sí se guardan). Quien administra Atalaya puede ampliar el límite de espacio por empresa.`:'')+
    (sinArch?` ${pl(sinArch,'escritura se leyó','escrituras se leyeron')} en otra sesión y su archivo no está abierto: sus datos entran en el mapa, pero sus páginas no se guardan hasta que vuelva a añadirlas.`:'')+(totalPag>previstas+sinArch?` La IA lee todas las páginas; como imagen, de las escrituras de más de ${PAG_TODAS} páginas se guardan en Atalaya las ${PAG_PRIMERAS} primeras y las citadas, para ahorrar espacio.`:''));
  const bCrear=h('button',{class:'btn oro',type:'button',id:'colaCrear',disabled:!incl.length||!db,onclick:()=>crearMapa(),'data-ayuda':'Escribe en el mapa lo marcado en este borrador, por orden de fecha, y guarda las páginas de cada escritura. Lo desmarcado no entra.'},`Crear el mapa (${pl(incl.length,'escritura','escrituras')})`);
  hijos(c,h('div',{class:'fila',style:'justify-content:space-between'},h('button',{class:'btn',type:'button',id:'colaVolver',onclick:()=>{colaVista=null;pintarCola(true)}},'‹ Volver a la cola'),h('span',{class:'nota',id:'colaMini'})),
    h('div',{class:'eyebrow',text:'Borrador · '+(GRP.nombre||'grupo')}),h('h2',{class:'cola-tit',text:'Borrador del mapa corporativo'}),
    DESP&&DESP.fase==='borrador'?h('p',{class:'aviso-modo',id:'despBorrador',text:DESP.motivo||'Último paso: revise el borrador y pulse «Crear el mapa». Al terminar se abre el mapa.'}):null,
    h('p',{class:'bor-resumen',id:'colaBorResumen',text:resumen}),
    h('p',{class:'nota',text:'Todas las escrituras leídas, aplicadas por orden de fecha sobre un borrador: manda la última y se guarda la historia. Nada se ha escrito todavía en el mapa. Desmarque lo que no quiera incluir y pulse «Crear el mapa». A validar con la asesoría.'}),
    conf.length?h('div',{class:'bor-caja bor-conf',id:'colaConflictos'},h('h3',{text:`Lo que no cuadra entre escrituras · ${conf.length}`}),h('ul',{},conf.map(x=>h('li',{'data-tipo':x.tipo},h('b',{text:x.titulo}),` · ${nomS(x.sid)}: ${x.texto}`)))):h('p',{class:'nota',id:'colaConflictos'},'Las escrituras cuadran entre sí: no hay porcentajes distintos para un mismo momento, transmisiones sin la compra anterior ni cargos renovados sin nombramiento.'),
    ileg.length||sinSoc.length?h('div',{class:'bor-caja bor-ileg',id:'colaIlegibles'},h('h3',{text:`Escrituras que no se han podido leer · ${ileg.length+sinSoc.length}`}),h('p',{class:'nota',text:'No entran en el mapa. Puede reintentarlas, registrarlas sin leer o asignarlas a mano una a una.'}),h('ul',{},
      [...ileg.map(it=>h('li',{'data-nombre':it.nombre},h('b',{text:it.nombre}),' · '+(it.error||'No se ha podido leer.')+' ',it.ana&&iaCola()?h('button',{class:'btn',type:'button',onclick:()=>{it.estado='pendiente';it.error='';colaVista=null;leerTodas(true)}},'Reintentar'):null,it.ana?h('button',{class:'btn',type:'button',onclick:()=>{it.registrar=true;revisar(it)}},'Registrar sin leer'):null)),
       ...sinSoc.map(it=>{const k=socPorCarpeta(it,leidas);return h('li',{'data-nombre':it.nombre},h('b',{text:it.nombre}),dirDe(it)?h('span',{class:'nota',text:' ('+dirDe(it)+')'}):null,' · La lectura no dice de qué sociedad es (ni denominación ni CIF). ',
         k?h('button',{class:'btn oro',type:'button','data-carpeta-soc':k,'data-ayuda':'Las demás escrituras de esta carpeta son de esa sociedad. La escritura no lo dice: compruébelo antes de crear el mapa.',onclick:()=>{it.r=Object.assign({},it.r||{},{sociedad:k});it.socPorCarpeta=dirDe(it);repinta()}},`Es de ${k} (por su carpeta)`):null,' ',h('button',{class:'btn',type:'button',onclick:()=>revisar(it)},'Asignarla a mano'))})])):null,
    sinLeer.length?h('div',{class:'bor-caja bor-ileg',id:'colaSinLeer'},h('h3',{text:`Escrituras sin leer · ${sinLeer.length}`}),h('p',{class:'nota',text:'La lectura se paró antes de leerlas y su archivo no está abierto: no entran en este borrador. Vuelva a añadirlas y pulse «Leer todas».'}),h('ul',{},sinLeer.map(it=>h('li',{'data-nombre':it.nombre,text:it.nombre})))):null,
    h('h3',{text:'Vista previa del mapa'}),h('div',{class:'bor-socs',id:'colaPrevia'},ord.map(tarjeta)),
    excl.length?h('div',{class:'bor-caja'},h('h4',{text:'Escrituras desmarcadas (no entran)'}),excl.map(it=>h('label',{class:'bor-chk'},h('input',{type:'checkbox','data-esc':it.nombre,onchange:e=>{it.excluir=!e.target.checked;repinta()}}),' '+it.nombre))):null,
    S.cab&&!((ST.cfg||{}).cabecera_confirmada&&(ST.cfg||{}).cabecera===S.cab.id)?h('div',{class:'cab-prop',id:'colaCab'},h('div',{class:'eyebrow',text:'Cabecera del grupo'}),h('label',{class:'bor-chk'},h('input',{type:'checkbox',id:'colaCabChk',checked:cabLote(),onchange:e=>{loteCab=e.target.checked}}),' ',h('b',{text:'Confirmar como cabecera a '+nomS(S.cab.id)}),': '+S.cab.motivo+'.'),(ST.cfg||{}).cabecera_confirmada&&socById(ST.cfg.cabecera)?h('p',{class:'nota',text:`Hoy está confirmada ${nombreSoc(ST.cfg.cabecera)}: solo cambia si lo marca.`}):null):null,
    h('h3',{text:'Hallazgos con el criterio de los tres textos'}),
    hall.filter(z=>!z.it.excluir).length?h('div',{id:'colaHallazgos'},grupoH('incumplimiento','Incumplimientos'),grupoH('revisar','Riesgos a revisar'),grupoH('nota','Notas')):h('p',{class:'nota',id:'colaHallazgos'},'Las escrituras no dejan hallazgos.'),
    espacio,
    h('div',{class:'fila cola-botones'},bCrear,h('button',{class:'btn',type:'button',id:'colaRevisar',onclick:()=>{const it=leidas.find(identificable)||leidas[0];if(it)revisar(it)}},'Revisar una a una')));
  pintarMini();d.scrollTop=scroll[0];c.scrollTop=scroll[1]}
// «Crear el mapa»: aplica de verdad lo marcado, en el mismo orden que el borrador, y guarda las páginas.
// Se puede seguir tras un corte: lo aplicado queda «En el mapa» y no se vuelve a aplicar; la escritura en la que se paró se
// aplica otra vez entera con los mismos identificadores (escritura, sociedad nueva, hallazgos, resumen y texto), así que
// no se duplica nada. Sin conexión, primero se reintenta cada guardado y después se espera a que el servidor vuelva.
async function crearMapa(){
  if(colaCreando)return;if(!db){toast('La base de datos no está disponible.');return}
  const L=incluidasLote();if(!L.length){toast('No hay escrituras marcadas para crear el mapa.');return}
  const antes=loteRes&&loteRes.fallo?loteRes:null;
  colaCreando=true;colaVista='creando';
  // Si se está pintando un borrador (una simulación cambia «ST» y «db» mientras dura), se espera a que termine
  await simCadena;
  const c=$('#colaCuerpo');c.dataset.vista='creando';
  const t=h('p',{class:'lote-prog-t',id:'creandoTxt'}),barra=h('i',{style:'width:0%'}),pg=h('p',{class:'nota',id:'creandoPaginas',text:'Páginas guardadas: 0'}),red=h('p',{class:'aviso-modo',id:'creandoRed',hidden:true});
  hijos(c,h('div',{class:'eyebrow',text:'Borrador · '+(GRP.nombre||'grupo')}),h('h2',{class:'cola-tit',text:antes?'Siguiendo con el mapa':'Creando el mapa'}),t,h('div',{class:'progreso'},barra),pg,red,h('p',{class:'nota',text:'No cierre la página hasta que termine: se guardan los datos de cada escritura y las imágenes de sus páginas.'}));
  const tot=antes&&antes.pag?Object.assign({},antes.pag):{ok:0,total:0,largo:0,espacio:0,sin_archivo:0},hechas=[];let fallo=null,cab=null;
  const una=async it=>{const res=await aplicarLectura(copiaLote(it),sidLote(it),true);
    it.estado='aplicada';it.escId=res.escId;hechas.push(it);await registrarArchivo(it,'procesado',res.escId);await borrarLectura(it);
    const P=res.P||{total:0,ok:[]},falta=P.total-P.ok.length;tot.total+=P.total;tot.ok+=P.ok.length;if(falta>0)tot[P.motivo&&tot[P.motivo]!=null?P.motivo:'largo']+=falta;
    pg.textContent=`Páginas guardadas: ${tot.ok} de ${tot.total}`;if(it.ana&&it.ana.pdf){it.ana.pdf.destroy();it.ana.pdf=null}it.img=null};
  try{for(const [i,it] of L.entries()){
    t.textContent=`Aplicando ${i+1} de ${L.length}: ${it.nombre}`;barra.style.width=Math.round(i/L.length*100)+'%';
    // Identificadores fijos de esta escritura (y de su sociedad, si es nueva) para poder repetirla sin duplicar
    it._escId=it._escId||uid('e');if(sidLote(it)==='nueva')it._sid=it._sid||uid('s');
    try{for(let intento=0;;intento++){
        try{await una(it);break}
        catch(e){if(!(e&&e.code==='red')||intento>=2)throw e;
          red.hidden=false;red.textContent=window.A360.MSG_RED+' Se espera a que vuelva para seguir con «'+it.nombre+'»; no hace falta que haga nada.';
          const ok=await window.A360.esperarServidor();red.hidden=true;if(!ok)throw e}}}
    catch(e){console.warn(e);fallo={nombre:it.nombre,msg:e.message||e.code||String(e),red:!!(e&&e.code==='red')};break}}
    barra.style.width='100%';
    if(!fallo){await copiaMapaAnterior();await repartoAuto()}
    if(!fallo&&cabLote()){const k=candidatoCabecera();if(k&&!((ST.cfg||{}).cabecera_confirmada&&ST.cfg.cabecera===k.id)){await cfgGuardar({cabecera:k.id,cabecera_confirmada:true,cabecera_motivo:k.motivo,cabecera_ev:k.ev||null,cabecera_fecha:new Date().toISOString()});cab=k;await log(`Cabecera del grupo confirmada: ${nombreSoc(k.id)} (${k.motivo})`);await repartoAuto()}}
    const n0=antes?antes.hechas:0;
    await log(`Mapa creado con la lectura en bloque: ${n0+hechas.length} de ${n0+L.length} escrituras · páginas guardadas: ${tot.ok} de ${tot.total}`)}
  catch(e){console.warn(e);if(!fallo)fallo={nombre:'la cabecera',msg:e.message||e.code||String(e),red:!!(e&&e.code==='red')}}
  finally{colaCreando=false}
  const n0=antes?antes.hechas:0;
  loteRes={hechas:n0+hechas.length,total:n0+L.length,pag:tot,fallo,cab:cab||(antes&&antes.cab)||null,limite:(window.A360.espacio||{}).limite||null};
  toast(fallo?'El mapa no se ha terminado de crear: '+fallo.msg:`Mapa creado con ${loteRes.hechas} ${loteRes.hechas===1?'escritura':'escrituras'}`);
  colaVista='lineas';pintarCola(true);
  // Con el mapa creado, las pestañas de gestión interna se rellenan solas (sin IA y sin esperar a que se mire)
  if(!fallo){const g=crearGestion();if(DESP)finDespliegue(g)}else if(DESP)DESP.fase='pausa'}
/* Pestañas de gestión interna tras crear el mapa, sin IA: datos al día, lo que falta según el mapa (se añade a «Lo que
   falta», como pendiente de pedir; se puede borrar), foto de las estrategias y líneas a corregir por regla. La revisión
   con IA queda aparte y es opcional. */
async function crearGestion(){
  const R=loteRes;if(!R||R.fallo||!db)return;
  const G=R.gestion={datos:{estado:'run'},faltan:{estado:'run'},estr:{estado:'run'},lineas:{estado:'run'}};
  const pinta=()=>{if(loteRes===R&&colaVista==='lineas')pintarGestion()};
  const paso=async(k,fn)=>{G[k]={estado:'run'};pinta();try{G[k]={estado:'ok',det:await fn()}}catch(e){console.warn(e);G[k]={estado:'ko',det:(e&&e.message)||String(e)}}pinta()};
  await paso('datos',async()=>{repintar();return `${ST.soc.length} ${ST.soc.length===1?'sociedad':'sociedades'} · ${ST.rie.filter(r=>r.estado!=='resuelto').length} riesgos abiertos · ${(ST.esc||[]).length} escrituras`});
  await paso('faltan',async()=>{const N=faltanNuevos(),hoy=new Date().toISOString();
    for(const x of N){const c=socById(x.soc);await db.doc('faltantes/'+x.id).set({id:x.id,soc:x.soc,documento:x.documento,para:x.para||'',prioridad:x.prioridad||'media',estado:'falta',origen:'automático',motivo:x.motivo||'',carpeta:(c&&c.carpeta)||ST.carpetaGrupo||'',creado:hoy})}
    if(N.length)await log(`Lo que falta según el mapa recién creado: ${N.length} documentos`);
    const p=(ST.fal||[]).filter(f=>f.estado!=='recibido').length;return N.length?`${N.length} ${N.length===1?'documento añadido':'documentos añadidos'} a «Lo que falta» · ${p} por pedir`:`Nada nuevo · ${p} por pedir`});
  await paso('estr',async()=>{const E=ST.est||[],fecha=new Date().toISOString();
    // Cuadros de mando recalculados con el mapa (como «Actualizar» en Estrategias, sin la parte de IA)
    await db.doc('config/estrategia').set(Object.assign({},supE(),{actualizado:fecha}));
    if(!E.length)return 'Cuadros recalculados · sin estrategias todavía: las propone la revisión con IA o se añaden en su pestaña';
    await db.collection('estrategias_hist').add({fecha,resumen:E.map(e=>({id:e.id,titulo:e.titulo,cuadro:cuadroEstrategia(e.id).filas})),origen:'mapa creado'});return `${E.length} ${E.length===1?'estrategia guardada':'estrategias guardadas'} en el histórico`});
  await paso('lineas',async()=>{const n=lineasCorregir().length;return n?`${n} ${n===1?'línea':'líneas'} a corregir, de más a menos peso (abajo)`:'Nada que corregir con lo que hay hoy'});
  try{await cfgGuardar({gestion_creada:new Date().toISOString()})}catch(e){/* no es imprescindible */}}
const PASOS_GESTION=[['datos','Datos de todas las pestañas'],['faltan','Documentación que falta según el mapa'],['estr','Foto de las estrategias y su cuadro de mando'],['lineas','Líneas a corregir por regla']];
function pintarGestion(){const caja=$('#lineasGestion');if(!caja||!loteRes)return;const G=loteRes.gestion||{};
  const ko=PASOS_GESTION.some(([k])=>G[k]&&G[k].estado==='ko'),run=PASOS_GESTION.some(([k])=>!G[k]||G[k].estado==='run');
  caja.dataset.estado=ko?'ko':run?'run':'ok';
  hijos(caja,h('h3',{text:'Pestañas de gestión interna'}),
    h('p',{class:'nota',text:run?'Se están preparando con lo que hay en el mapa, sin IA. Puede ver el mapa mientras tanto.':ko?'Una parte no se ha podido preparar. Lo demás ya está en sus pestañas.':'Listas con lo que hay en el mapa, sin IA. Cada cosa está en su pestaña.'}),
    h('ol',{class:'pasos-act'},PASOS_GESTION.map(([k,tx])=>{const g=G[k]||{estado:'run'};return h('li',{class:g.estado==='ok'?'ok':g.estado==='ko'?'ko':'run','data-paso':k},h('span',{class:'pa-ico',text:g.estado==='ok'?'✓':g.estado==='ko'?'!':'…'}),h('span',{text:tx}),h('span',{class:'nota pa-det',text:g.det||''}))})),
    ko&&!run?h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'lineasGestionOtra','data-ayuda':'Vuelve a preparar lo que no se pudo, sin IA. Lo ya preparado no se repite.',onclick:()=>crearGestion()},'Volver a intentarlo')):null)}
// Líneas a corregir de todo el grupo, por peso del riesgo y plazo: riesgos, actas que los cierran, movimientos y documentación
function riesgosTemaDe(soc,t){return ST.rie.filter(r=>r.soc===soc&&r.estado!=='resuelto'&&(r.tema===t||(!r.tema&&TEMAS[t]&&TEMAS[t].test((r.titulo||'')+' '+(r.que||'')))))}
const cerrarCola=()=>{const d=$('#dlgCola');if(d&&d.open)d.close()};
function lineasCorregir(){
  const L=[],plazo=p=>tramo(p)[3];
  for(const r of ST.rie.filter(r=>r.estado!=='resuelto')){const p=pesoR(r);L.push({tipo:'riesgo',chip:r.clase==='revisar'?'Riesgo a revisar':'Riesgo',titulo:r.titulo,soc:r.soc,peso:p,plazo:r.clase==='revisar'?'Prever con tiempo':plazo(p),det:[r.norma,r.accion].filter(Boolean).join(' · '),ir:'Ver el riesgo',fn:()=>{cerrarCola();vista('riesgos');abrirRiesgo(r.id)}})}
  for(const c of ST.soc.filter(x=>x.documentada))for(const p of PLANT){if(!p.tema||(ST.act||[]).some(a=>a.soc===c.id&&a.plantilla===p.id))continue;const rs=riesgosTemaDe(c.id,p.tema);if(!rs.length)continue;const pm=Math.max(...rs.map(pesoR));
    L.push({tipo:'acta',chip:'Acta',titulo:p.titulo,soc:c.id,peso:pm,plazo:plazo(pm),det:`Cierra ${rs.length} ${rs.length===1?'riesgo':'riesgos'}: ${rs.map(r=>r.titulo).join('; ')}`,ir:'Ir a Actas',fn:()=>{cerrarCola();SOCX=socxDe(c);vista('actas');pintarActas()}})}
  for(const m of ST.mov.filter(m=>m.estado!=='hecho')){const rs=(m.riesgos||[]).map(id=>ST.rie.find(r=>r.id===id)).filter(r=>r&&r.estado!=='resuelto'),pm=rs.length?Math.max(...rs.map(pesoR)):30;
    L.push({tipo:'movimiento',chip:'Movimiento',titulo:m.titulo,soc:m.soc,peso:pm,plazo:m.plazo||plazo(pm),det:m.detalle||'',ir:'Ir a Movimientos',fn:()=>{cerrarCola();vista('movs')}})}
  const por={},nuevos=faltanNuevos();[...(ST.fal||[]).filter(f=>f.estado!=='recibido'),...nuevos].forEach(f=>(por[f.soc]=por[f.soc]||[]).push(f));
  for(const [sid,F] of Object.entries(por)){const alta=F.some(f=>f.prioridad==='alta'),pm=alta?60:40,hayNuevos=F.some(f=>nuevos.includes(f));
    L.push({tipo:'documentacion',chip:'Documentación',titulo:`Pedir ${F.length} ${F.length===1?'documento':'documentos'}`,soc:sid,peso:pm,plazo:alta?'En 30 días':'En 60–90 días',det:F.map(f=>f.documento).join(' · '),ir:hayNuevos?'Añadir a lo que falta':'Ver lo que falta',fn:()=>{cerrarCola();vista('docs');if(hayNuevos)actualizarFaltantes()}})}
  const ORD={riesgo:0,acta:1,movimiento:2,documentacion:3};
  return L.sort((a,b)=>b.peso-a.peso||ORD[a.tipo]-ORD[b.tipo])}
function pintarLineas(){
  const c=$('#colaCuerpo');c.dataset.vista='lineas';const R=loteRes,coste=costeRevision();
  const volver=h('div',{class:'fila',style:'justify-content:space-between'},h('button',{class:'btn',type:'button',id:'colaVolver',onclick:()=>{colaVista=null;pintarCola(true)}},'‹ Volver a la cola'),h('span',{class:'nota',id:'colaMini'}));
  // Creación cortada: no se lleva a la revisión general como si el mapa existiera; se ofrece seguir donde se paró
  if(R&&R.fallo){const faltan=incluidasLote().length;
    hijos(c,volver,h('div',{class:'eyebrow',text:'Mapa a medias · '+(GRP.nombre||'grupo')}),h('h2',{class:'cola-tit',text:'El mapa no se ha terminado de crear'}),
      h('p',{class:'aviso-modo',id:'lineasFallo',text:`Se ha parado en «${R.fallo.nombre}»: ${R.fallo.msg}`}),
      h('p',{class:'bor-resumen',id:'lineasResumen',text:`Escritas en el mapa: ${R.hechas} de ${R.total} ${R.total===1?'escritura':'escrituras'}.`}),
      h('p',{class:'nota',text:'Lo que falta sigue leído y guardado: no hay que volver a leerlo con IA. Al seguir, se continúa donde se paró y no se repite nada de lo ya escrito.'}),
      h('div',{class:'fila cola-botones'},faltan?h('button',{class:'btn oro',type:'button',id:'lineasSeguir','data-ayuda':'Sigue escribiendo en el mapa las escrituras que faltan, desde donde se paró. No gasta IA ni duplica lo ya escrito.',onclick:()=>crearMapa()},`Seguir creando el mapa (${faltan} ${faltan===1?'escritura':'escrituras'})`):null,
        h('button',{class:'btn',type:'button',id:'lineasBorrador','data-ayuda':'Vuelve al borrador con las escrituras que faltan por escribir en el mapa. No cambia nada.',onclick:()=>{colaVista='borrador';pintarCola(true)}},'Volver al borrador')));
    pintarMini();return}
  const L=lineasCorregir(),mb=b=>(b/1048576).toLocaleString('es-ES',{maximumFractionDigits:0})+' MB';
  const pag=R&&R.pag?[`Páginas guardadas: ${R.pag.ok} de ${R.pag.total}.`,R.pag.espacio?`${R.pag.espacio} ${R.pag.espacio===1?'página no se ha guardado':'páginas no se han guardado'} porque el mapa de esta empresa ha llegado a su límite de espacio${R.limite?' ('+mb(R.limite)+')':''}: los datos de esas escrituras sí están en el mapa; solo faltan las imágenes. Quien administra Atalaya puede ampliar el límite.`:'',R.pag.largo?`${R.pag.largo} ${R.pag.largo===1?'página es':'páginas son'} de escrituras largas: la IA las ha leído, pero como imagen solo se guardan las primeras y las citadas, para ahorrar espacio.`:'',R.pag.sin_archivo?`${R.pag.sin_archivo} ${R.pag.sin_archivo===1?'página es':'páginas son'} de escrituras leídas en otra sesión sin el archivo abierto: vuelva a añadirlas para guardar sus páginas.`:''].filter(Boolean).join(' '):'';
  const ir=x=>h('button',{class:'btn',type:'button',onclick:x.fn},x.ir);
  const verMapa=h('button',{class:'btn oro btn-grande',type:'button',id:'lineasVerMapa','data-ayuda':'Cierra esta ventana y abre la pestaña «Mapa» con las sociedades dibujadas. Lo demás se sigue preparando solo.',onclick:()=>{cerrarCola();repintar();vista('mapa')}},'Ver el mapa');
  hijos(c,volver,
    h('div',{class:'eyebrow',text:(R?'Mapa creado · ':'')+(GRP.nombre||'grupo')}),h('h2',{class:'cola-tit',text:R?'El mapa está creado':'Líneas a corregir'}),
    R?h('p',{class:'bor-resumen',id:'lineasResumen',text:`Mapa creado con ${R.hechas} de ${R.total} ${R.total===1?'escritura':'escrituras'} · ${ST.soc.length} ${ST.soc.length===1?'sociedad':'sociedades'}${R.cab?' · cabecera: '+nombreSoc(R.cab.id):''}`}):null,
    h('div',{class:'fila cola-botones',id:'lineasAcciones'},verMapa),
    pag?h('p',{class:'nota',id:'lotePaginas',text:pag}):null,
    R?h('div',{class:'bor-caja',id:'lineasGestion'}):null,
    h('div',{class:'bor-caja',id:'lineasRevision'},h('b',{text:'Revisión con IA (opcional)'}),h('p',{class:'nota',text:`Si quiere, contrasta el mapa con todas las escrituras, actas y contratos y le propone cambios en riesgos, documentación, inspección tributaria y estrategias. Solo se aplica lo que usted marque. No hace falta para ver el mapa. Costará unas ${coste} consultas de IA.`}),
      h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'lineasActTodo',disabled:!iaCola(),'data-ayuda':'Abre la revisión con IA de todas las pestañas. Puede hacerla ahora o más tarde desde «Actualizar todo».',onclick:()=>{cerrarCola();actualizarTodo()}},`Revisión con IA (≈ ${coste} consultas)`))),
    h('h3',{text:'Líneas a corregir'}),
    h('p',{class:'nota',text:'Lo que conviene corregir en el grupo, de más a menos peso del riesgo y por plazo. Cada línea lleva a su pestaña. No es un paso obligatorio. A validar con la asesoría.'}),
    L.length?h('ol',{class:'lineas',id:'lineasLista'},L.map(x=>h('li',{class:'linea','data-tipo':x.tipo},h('div',{class:'linea-c'},h('div',{class:'fila linea-chips'},h('span',{class:'chip '+(x.tipo==='riesgo'?(x.chip==='Riesgo a revisar'?'clase-revisar':'clase-incumplimiento'):'neutro'),text:x.chip}),h('span',{class:'chip',style:`background:${colT(x.peso)};color:#fff`,text:`${x.peso} % · ${x.plazo}`}),h('span',{class:'nota',text:nombreSoc(x.soc)})),h('b',{text:x.titulo}),x.det?h('span',{class:'nota',text:x.det}):null),ir(x)))):h('p',{class:'nota',id:'lineasLista',text:'No hay nada que corregir con lo que hay hoy en el mapa.'}));
  pintarGestion();pintarMini()}

/* ---------- visor de escrituras: la página guardada, con el pasaje subrayado en amarillo ---------- */
function fuenteEscritura(e){const P=e.paginas||null;
  return {nombre:e.nombre,total:P?P.total:null,P,async pagina(n){
    if(!P)return {falta:'antigua'};if(!P.ok.includes(n))return {falta:P.motivo||'largo'};
    const d=await db.doc(`paginas/${e.id}_${n}`).get();return d.exists?d.data():{falta:'error'}}}}
function fuenteImagen(nombre,n,img){return {nombre,total:null,sola:n,async pagina(){return {img,w:600,h:820,lineas:[]}}}}
const FALTA={sin_archivo:'Página no guardada en Atalaya: la escritura se leyó en otra sesión y su archivo no estaba abierto al crear el mapa. Vuelva a añadirla para guardar sus páginas.',antigua:'Esta escritura se registró antes de que Atalaya guardara las imágenes de las páginas: súbala otra vez para verlas.',largo:'Página no guardada en Atalaya como imagen: de las escrituras largas solo se guardan como imagen las primeras páginas y las citadas, para ahorrar espacio. La lectura con IA no depende de esto: lee todas las páginas.',espacio:'Página no guardada en Atalaya: no quedaba espacio en el mapa de esta empresa.',error:'No se ha podido cargar la imagen de esta página.'};
function visor(fuente,n,marca){
  const hoja=h('div',{class:'visor-hoja'}),pie=h('p',{class:'nota visor-nota'}),num=h('span',{class:'visor-num'});
  const bA=h('button',{class:'btn',type:'button','aria-label':'Página anterior'},'‹ Anterior'),bS=h('button',{class:'btn',type:'button','aria-label':'Página siguiente'},'Siguiente ›');
  let act=n||1;
  async function ir(k){
    if(fuente.total&&(k<1||k>fuente.total))return;act=k;num.textContent=fuente.sola?`Página ${fuente.sola}`:`Página ${k}${fuente.total?' de '+fuente.total:''}`;
    bA.disabled=!!fuente.sola||k<=1;bS.disabled=!!fuente.sola||!fuente.total||k>=fuente.total;hoja.replaceChildren(h('div',{class:'vacio',text:'Cargando la página…'}));pie.textContent='';pie.className='nota visor-nota';
    let p;try{p=await fuente.pagina(k)}catch(e){p={falta:'error'}}if(act!==k)return;
    if(!p||p.falta){hoja.replaceChildren(h('div',{class:'vacio visor-falta',text:FALTA[(p&&p.falta)||'error']||FALTA.error}));hoja.dataset.pagina=k;hoja.dataset.estado='falta';return}
    const marcas=[];let txt='';
    if(!fuente.sola&&marca&&(marca.pagina||1)===k&&(marca.cita||marca.caja||marca.problema)){
      const rs=localizar(p.lineas,marca.cita)||(cajaValida(marca.caja)?[[marca.caja[0],marca.caja[1],marca.caja[2]-marca.caja[0],marca.caja[3]-marca.caja[1]]]:null);
      if(rs)rs.forEach(q=>marcas.push(h('i',{class:'visor-marca',style:`left:${(q[0]*100-0.6).toFixed(2)}%;top:${(q[1]*100-0.25).toFixed(2)}%;width:${(q[2]*100+1.2).toFixed(2)}%;height:${(q[3]*100+0.5).toFixed(2)}%`})));
      else{txt='Pasaje no localizado en la imagen.';pie.classList.add('visor-aviso')}}
    hoja.dataset.pagina=k;hoja.dataset.estado=marcas.length?'marcada':'ok';
    hoja.replaceChildren(h('div',{class:'visor-pag'},h('img',{src:p.img,alt:`Página ${k} de ${fuente.nombre}`+(marcas.length?', con el pasaje subrayado en amarillo':'')}),...marcas));
    pie.textContent=txt||(marcas.length?'Pasaje subrayado en amarillo.':'');
  }
  bA.onclick=()=>ir(act-1);bS.onclick=()=>ir(act+1);ir(act);
  return h('div',{class:'visor'},h('div',{class:'fila visor-nav'},bA,num,bS),marca&&marca.cita?h('p',{class:'visor-cita'},h('mark',{class:'subraya',text:'«'+marca.cita+'»'})):null,pie,hoja);
}
function dlgVisor(){let d=$('#dlgVisor');if(d)return d;d=h('dialog',{id:'dlgVisor','aria-label':'Escritura'},h('button',{class:'btn cerrar',type:'button','aria-label':'Cerrar',onclick:()=>d.close()},'Cerrar'),h('div',{id:'visorCuerpo',class:'modal-txt'}));$('#mapaApp').append(d);return d}
function visorDialogo(fuente,n,marca,sub,donde){const d=dlgVisor();hijos($('#visorCuerpo'),h('div',{class:'eyebrow',text:'Escrituras'}),h('h2',{class:'cola-tit',text:fuente.nombre}),sub?h('p',{class:'nota',text:sub}):null,donde||null,visor(fuente,n,marca));if(!d.open)d.showModal()}
const escDe=ev=>ev&&((ev.esc&&ST.esc.find(e=>e.id===ev.esc))||ST.esc.find(e=>ev.nombre&&(e.nombre===ev.nombre||e.archivo===ev.nombre||e.nombre===String(ev.nombre).replace(/\.\w+$/,''))));
function fuenteDeEv(ev){const e=escDe(ev);if(e&&e.paginas&&e.paginas.ok.includes(+ev.pagina||1))return fuenteEscritura(e);if(ev&&ev.img)return fuenteImagen(ev.nombre||'Escritura',ev.pagina||1,ev.img);return e?fuenteEscritura(e):null}
function verEv(ev,problema){const f=fuenteDeEv(ev);if(!f){toast('No hay páginas guardadas de este documento.');return}const e=escDe(ev);visorDialogo(f,+ev.pagina||1,{pagina:+ev.pagina||1,cita:ev.cita,caja:ev.caja,problema:!!problema},e?[nombreSoc(e.soc),e.fecha?fechaEs(e.fecha):'',textoPaginas(e.paginas)].filter(Boolean).join(' · '):'',dondeEv(ev))}
/* Dónde está el documento de una fuente: con Google Drive, enlaces a su carpeta y al documento; en el ordenador, su ruta y un
   botón que lo abre (un navegador no puede abrir una carpeta del ordenador desde una página). x: escritura, cuenta, documento
   recibido o fuente de un riesgo ({drive, drive_carpeta, archivo, ruta, soc}) */
const idDrive=v=>/^[\w-]{10,100}$/.test(String(v||''))?String(v):null;
function dondeEsta(x){
  if(!x)return null;const a=(ST.arc||[]).find(y=>(x.archivo&&y.id===x.archivo)||(x.ruta&&y.ruta===x.ruta)||(x.drive&&y.drive===x.drive))||{},doc=idDrive(x.drive||a.drive),s=x.soc&&socById(x.soc),car=idDrive(x.drive_carpeta||a.drive_carpeta||(doc&&s&&s.carpeta)),ruta=x.ruta||a.ruta||'';
  const en=(u,t)=>h('a',{class:'btn',href:u,target:'_blank',rel:'noopener noreferrer'},t);
  if(doc||car)return h('div',{class:'fila donde-esta'},car?en('https://drive.google.com/drive/folders/'+car,'Abrir la carpeta'):null,doc?en('https://drive.google.com/file/d/'+doc+'/view','Abrir el documento'):null);
  if(!ruta)return null;const C=cfgCarpeta(),toda=[a.carpeta||C.nombre,ruta].filter(Boolean).join(' / ').replace(/\s*\/\s*/g,' / ');
  return h('div',{class:'fila donde-esta'},h('span',{class:'nota',text:'Carpeta de su ordenador: '+toda}),h('button',{class:'btn',type:'button',onclick:()=>abrirDeCarpeta(ruta)},'Abrir el documento'),h('button',{class:'btn',type:'button',onclick:async()=>{try{await navigator.clipboard.writeText(toda);toast('Ruta copiada')}catch(e){toast('No se ha podido copiar la ruta')}}},'Copiar la ruta'))}
async function abrirDeCarpeta(ruta){const w=window.open('','_blank');let f=null,m='Este navegador no recuerda la carpeta: búsquelo en su ordenador con la ruta.';try{f=AC()&&await AC().abrirRuta(cfgCarpeta(),empCarpeta(),ruta)}catch(e){m=e&&e.name==='NotFoundError'?'El documento ya no está en esa carpeta: puede haberse movido o cambiado de nombre.':'No se ha podido abrir el documento.'}
  if(!f){if(w)w.close();toast(m);return}
  const u=URL.createObjectURL(f);if(w&&/^(application\/pdf|image\/(png|jpeg|webp))$/.test(f.type))w.location=u;else{if(w)w.close();h('a',{href:u,download:f.name}).click()}setTimeout(()=>URL.revokeObjectURL(u),60000)}
// Fuente de un riesgo: lo que dice ella misma y lo que consta de su escritura
const dondeEv=ev=>{if(!ev)return null;const e=escDe(ev);return dondeEsta(Object.assign({},e?{soc:e.soc,archivo:e.archivo,ruta:e.ruta,drive:e.drive,drive_carpeta:e.drive_carpeta}:{},ev.drive?{drive:ev.drive,drive_carpeta:ev.drive_carpeta||(e&&e.drive===ev.drive?e.drive_carpeta:null)}:{}))};
function verEscritura(id,n){const e=ST.esc.find(x=>x.id===id);if(!e)return;visorDialogo(fuenteEscritura(e),n||(e.paginas&&e.paginas.ok[0])||1,null,[nombreSoc(e.soc),e.fecha?fechaEs(e.fecha):'',textoPaginas(e.paginas)].filter(Boolean).join(' · '),dondeEsta(e))}
const enlaceEv=(ev,t)=>ev&&(ev.esc||ev.img)?h('button',{class:'enlace-p',type:'button',onclick:e=>{e.stopPropagation();verEv(ev)}},t||('p. '+(ev.pagina||1))):null;


/* ---------- criterio de los tres textos para juzgar lo leído en las escrituras ----------
   Solo la Ley de Sociedades de Capital, el Reglamento del Registro Mercantil y el Código de Comercio (js/mapa/conocimiento.js,
   ESCRITURAS). Tres clases: incumplimiento (riesgo con peso), revisar (consecuencia previsible, sin peso) y nota (aparte, sin
   peso). Lo que no cita un artículo válido de esos textos se queda en nota, diga lo que diga la IA. */
const CRIT=()=>(window.A360_CONOCIMIENTO||{}).ESCRITURAS||{libros:{},articulos:[]};
const CLASE={incumplimiento:'Incumplimiento',revisar:'Riesgo a revisar',nota:'Nota'};
function libroDe(t){t=' '+nrm(t)+' ';if(/ lsc |sociedades de capital/.test(t))return 'lsc';if(/ rrm |reglamento del registro/.test(t))return 'rrm';if(/ ccom |codigo de comercio| c com /.test(t))return 'ccom';return null}
const rangos=txt=>{const out=[];String(txt).replace(/(\d+)\s*[–-]\s*(\d+)|(\d+)/g,(m,a,b,c)=>{out.push(c?[+c,+c]:[+a,+b]);return m});return out};
const articuloValido=(libro,n)=>CRIT().articulos.some(([l,r])=>l===libro&&rangos(r).some(([a,b])=>n>=a&&n<=b));
function clasificar(x){
  x=x||{};const ref=[x.libro,x.norma,x.articulo].filter(Boolean).join(' ');
  const libro=libroDe(x.libro||'')||libroDe(ref),m=String(x.articulo||'').match(/\d+/)||String(x.norma||'').match(/art[^\d]{0,8}(\d+)/i),n=m?+(m[1]||m[0]):0;
  const c0=nrm(x.clase||'');let c=/incumpl|irregular|ilegal|infracc/.test(c0)?'incumplimiento':/revis|riesgo/.test(c0)?'revisar':/nota|observ/.test(c0)?'nota':(x.nivel==='rojo'?'incumplimiento':x.nivel==='ambar'?'revisar':'nota');
  const valido=!!libro&&n>0&&articuloValido(libro,n),norma=valido?`Art. ${n} ${CRIT().libros[libro].sigla}`:'';
  if(c!=='nota'&&!valido)return {clase:'nota',norma:'',rebajada:true,motivo:libro?`el artículo citado (${x.articulo||'sin número'}) no está entre los de los tres textos`:(/\b(lis|lgt|tributaria|impuesto)\b/i.test(ref)?'cita una ley fiscal, que no sirve para juzgar una escritura':'no cita un artículo de la LSC, el RRM o el Código de Comercio')};
  if(c!=='nota'&&x.afecta_familia===false)return {clase:'nota',norma:'',rebajada:true,motivo:'no perjudica a la familia'};
  return {clase:c,norma,libro,art:n,rechazo:!!x.registro_rechazaria}}
function criterioTexto(){const C=CRIT();return `CRITERIO PARA JUZGAR LO QUE LEES (obligatorio):
- Juzga solo con estos tres textos: Ley de Sociedades de Capital (LSC, RDL 1/2010), Reglamento del Registro Mercantil (RRM, RD 1784/1996) y Código de Comercio (CCom). Las leyes fiscales (LIS, LGT) no sirven para llamar irregular nada de una escritura: no las uses aquí.
- «incumplimiento»: solo si se incumple un artículo concreto de esos textos, si el Registro Mercantil lo rechazaría (calificación negativa) o si es ilegal o no pertinente. Indica libro, artículo y si el Registro lo rechazaría.
- «revisar»: la escritura es válida, pero con esos textos se prevé una consecuencia concreta (por ejemplo, un cargo con plazo vencido que hay que renovar, art. 221 LSC). Indica libro y artículo.
- «nota»: observación sin incumplimiento: algo que el notario aceptó o de lo que da fe (por ejemplo, identificar a un compareciente con su DNI), lo que consta inscrito en el Registro, una formalidad o una redacción poco habitual. Si la escritura dice que está inscrita, o es un hecho del que da fe el notario, es nota salvo que se incumpla un artículo concreto.
- QUÉ BUSCAMOS: lo que deja sin proteger a la FAMILIA propietaria: que pierda el control o parte de lo suyo (mayorías, derecho de adquisición preferente, transmisiones sin restricción, sindicación, dilución), que responda con su patrimonio (administradores, operaciones con la sociedad), que no pueda decidir o cobrar (cargos caducados, bloqueos, derechos de otros socios, retribución sin cobertura) o que no pueda probar lo que tiene (participaciones que no cuadran, socios no inscritos, titularidad mal declarada). No se trata de examinar el trabajo del notario o del registrador: un defecto de forma, una errata o una redacción mejorable que no perjudica a la familia es nota. En cada hallazgo, «afecta_familia» es true o false, y en «que» di en qué perjudica a la familia.
- Sin un artículo de esta lista, es nota. Todo, a validar con la asesoría.
ARTÍCULOS (lista orientativa):
${C.articulos.map(([l,r,q])=>`${C.libros[l].sigla} arts. ${r}: ${q}`).join('\n')}`}
// Guarda un hallazgo leído de una escritura según su clase: riesgo (incumplimiento o revisar) o nota
async function guardarHallazgo(x,soc,archivo,ev,fuente,i,clave){
  const k=clasificar(x),base={soc,archivo:archivo||null,titulo:x.titulo,que:x.que||'',ev,tema:x.tema||null,area:x.area||null,fuente,fecha_lectura:new Date().toISOString()};
  if(k.clase==='nota'){const id=clave?`nt_${clave}_${i}`:uid('nt')+i;await db.doc('notas/'+id).set(Object.assign({id},base,{motivo:k.rebajada?'Se queda en nota: '+k.motivo+'.':(x.motivo||''),clase_ia:x.clase||null}));return 'nota'}
  const id=clave?`n_${clave}_${i}`:uid('n')+i;
  await db.doc('riesgos/'+id).set(Object.assign({id},base,{clase:k.clase,norma:k.norma,registro_rechaza:k.rechazo,nivel:k.clase==='revisar'?'verde':(x.nivel==='rojo'||k.rechazo?'rojo':'ambar'),alcance:'fisura',porque:k.clase==='revisar'?`La escritura es válida; con el ${k.norma} hay que prever esta consecuencia.`:`Incumple el ${k.norma}${k.rechazo?'; el Registro lo rechazaría':''}. Detectado al leer la escritura con IA: pendiente de revisar.`,accion:'Revisar con el abogado o la asesoría.',estado:'abierto'}));return k.clase}
function chipClase(c,norma){return h('span',{class:'chip clase-'+(c||'incumplimiento'),text:(CLASE[c]||'Riesgo')+(norma?' · '+norma:'')})}
// Revisar los riesgos de escrituras ya guardados con el criterio de los tres textos: propone y solo cambia lo confirmado
async function revisarCriterio(){
  if(!sample){toast(SIN_IA);return}
  const L=ST.rie.filter(r=>r.ev&&(r.ev.esc||/escritura/i.test((r.ev.nombre||'')+' '+(r.fuente||''))));
  const est=h('div',{class:'respuesta',text:L.length?`Revisando ${L.length} ${L.length===1?'riesgo que sale':'riesgos que salen'} de escrituras con la IA…`:'No hay riesgos que salgan de escrituras.'}),zona=h('div');
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Riesgos · '+GRP.nombre}),h('h2',{class:'cola-tit',text:'Revisar con el criterio de los tres textos'}),h('p',{class:'nota',text:'Cada hallazgo de una escritura se juzga solo con la Ley de Sociedades de Capital, el Reglamento del Registro Mercantil y el Código de Comercio. Se le proponen los cambios; nada cambia hasta que los confirme. A validar con la asesoría.'}),est,zona));
  if(!$('#dlg').open)$('#dlg').showModal();if(!L.length)return;
  let r;try{r=await sample.json(`Eres abogado mercantilista en España. Revisa la clasificación de estos hallazgos sacados de escrituras de ${GRP.nombre}.\n${criterioTexto()}\nDevuelve SOLO JSON: {"revision":[{"id":"","clase":"incumplimiento|revisar|nota","libro":"LSC|RRM|CCom|null","articulo":"","registro_rechazaria":false,"afecta_familia":true,"motivo":"una frase"}]}\nHALLAZGOS:\n${JSON.stringify(L.map(x=>({id:x.id,titulo:x.titulo,que:x.que,porque:x.porque,documento:x.ev.nombre,pagina:x.ev.pagina,cita:x.ev.cita||null,norma_actual:x.norma||null})))}`,{modelTier:'complex',tarea:'revisión de riesgos de escrituras'})}
  catch(e){est.textContent='No se ha podido revisar: '+(e.message||e.code);return}
  const props=[];for(const x of (r&&r.revision)||[]){const rie=L.find(y=>y.id===x.id);if(!rie)continue;const k=clasificar(x),antes=rie.clase||'incumplimiento';if(k.clase===antes&&(k.norma||'')===(rie.norma||''))continue;props.push({rie,k,motivo:k.rebajada?'se queda en nota: '+k.motivo:(x.motivo||'')})}
  if(!props.length){est.textContent='Con el criterio de los tres textos no cambia nada.';return}
  est.textContent=`${props.length} ${props.length===1?'cambio propuesto':'cambios propuestos'}. Marque los que quiera aplicar.`;
  const marcas=props.map(()=>h('input',{type:'checkbox',checked:true}));
  const b=h('button',{class:'btn oro',type:'button',id:'critAplicar'},'Aplicar lo marcado');
  zona.replaceChildren(h('div',{class:'lista',id:'critLista'},props.map((p,i)=>h('label',{class:'prop-it'},marcas[i],h('span',{},h('b',{text:p.rie.titulo}),h('br'),`${p.rie.clase?CLASE[p.rie.clase]:'Irregularidad'} → ${CLASE[p.k.clase]}${p.k.norma?' ('+p.k.norma+')':''}: ${p.motivo}`)))),h('div',{class:'fila',style:'margin-top:10px'},b,h('button',{class:'btn',type:'button',onclick:()=>$('#dlg').close()},'Cerrar sin cambios')));
  b.onclick=async()=>{b.disabled=true;let n=0;try{for(const [i,p] of props.entries()){if(!marcas[i].checked)continue;const x=p.rie;
      if(p.k.clase==='nota'){await db.doc('notas/nt'+x.id).set({id:'nt'+x.id,soc:x.soc,titulo:x.titulo,que:x.que||'',ev:x.ev,fuente:x.fuente||x.ev.nombre,motivo:p.motivo,antes:x.clase||'irregularidad'});await db.doc('riesgos/'+x.id).delete()}
      else await db.doc('riesgos/'+x.id).update({clase:p.k.clase,norma:p.k.norma,nivel:p.k.clase==='revisar'?'verde':(x.nivel==='verde'?'ambar':x.nivel)});n++}
    await log(`Revisión con el criterio de los tres textos: ${n} cambios`);toast(`${n} ${n===1?'cambio aplicado':'cambios aplicados'}`);$('#dlg').close()}catch(e){toast('No se ha podido aplicar: '+(e.message||e.code));b.disabled=false}};
}
function tarjetaNota(nt){return h('button',{class:'riesgo nota-esc',type:'button',onclick:()=>abrirNota(nt.id)},h('span',{class:'franja',style:'background:var(--gris)'}),h('span',{},h('b',{text:nt.titulo}),h('span',{text:nombreSoc(nt.soc)+(nt.ev&&nt.ev.pagina?' · p. '+nt.ev.pagina+' de la escritura':'')+(nt.motivo?' · '+nt.motivo:'')})),h('span',{class:'chip neutro',text:'Nota'}))}
function abrirNota(id){const nt=(ST.not||[]).find(x=>x.id===id);if(!nt)return;const fu=nt.ev&&fuenteDeEv(nt.ev);
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-in'},h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:nombreSoc(nt.soc)+' · Nota'}),h('h2',{style:'font-family:var(--f-display);font-size:26px;margin:4px 0',text:nt.titulo}),h('div',{class:'fila'},h('span',{class:'chip neutro',text:'Nota · sin incumplimiento'})),
    h('div',{class:'bloque'},h('b',{text:'Qué dice'}),h('div',{text:nt.que||'—'})),nt.motivo?h('div',{class:'bloque'},h('b',{text:'Por qué es una nota'}),h('div',{text:nt.motivo})):null,
    nt.ev?h('div',{class:'bloque'},h('b',{text:'Dónde está'}),h('div',{text:`${nt.ev.nombre||''}${nt.ev.pagina?' · página '+nt.ev.pagina:''}`}),nt.ev.cita?h('mark',{class:'subraya',text:'«'+nt.ev.cita+'»'}):null):null,
    h('p',{class:'nota',text:'Una nota no es un riesgo: no tiene peso ni cuenta en los indicadores. A validar con la asesoría.'}),
    h('button',{class:'btn',type:'button',onclick:async()=>{try{await db.doc('notas/'+nt.id).delete();toast('Nota archivada');$('#dlg').close()}catch(e){toast('No se ha podido archivar')}}},'Archivar la nota')),
    h('div',{class:'modal-img'},fu?visor(fu,+nt.ev.pagina||1,{pagina:+nt.ev.pagina||1,cita:nt.ev.cita,caja:nt.ev.caja,problema:true}):h('div',{class:'vacio',text:'No hay páginas guardadas de este documento.'}))));
  $('#dlg').showModal()}

/* ---------- carpeta conectada ----------
   Los documentos del mapa vienen de una carpeta que se actualiza entera. Local: File System Access API (solo lectura; el
   acceso se recuerda por empresa en IndexedDB y se vuelve a pedir permiso al actualizar) o, sin ella, <input webkitdirectory>
   elegido cada vez. Google Drive: solo si el servidor publica GOOGLE_CLIENT_ID y GOOGLE_PICKER_API_KEY (/api/health); permiso
   drive.file y el token en la memoria del navegador, nunca en el servidor. «Actualizar» recorre la carpeta con sus
   subcarpetas, saca la huella de cada archivo (SHA-256; en Drive, md5Checksum o fecha de modificación) y la compara con el
   registro de la empresa (colección «archivos»): solo lo nuevo o modificado pasa a la cola. Lo que sale de cada archivo
   lleva su «archivo» (procedencia), para sustituirlo si el archivo cambia. */
let colaOrigen='',colaArbol=null;
const AC=()=>window.AtalayaCarpeta;
// Clasificador del mapa: escrituras (PDF e imágenes) y cuentas (Excel o PDF con nombre de cuentas); lo demás, no reconocido
const TIPO_ARCH0=n=>/\.(pdf|jpe?g|png|webp)$/i.test(n)?(/cuentas|balance|pyg|p[eé]rdidas|ganancias/i.test(n.split('/').pop())?'cuentas':'escritura'):/\.(xlsx|xls|csv)$/i.test(n)?'cuentas':null;
// La carpeta es la de la empresa (js/carpeta-empresa.js): el mapa solo toma lo que el reparto común le da (escrituras; y las
// cuentas en el plan Mapa societario). Listados, plantilla, transcripciones y documentos son de los demás mundos.
const CE=()=>window.Atalaya&&window.Atalaya.carpetaEmpresa;
const TIPO_ARCH1=n=>CE()?CE().destinoMapa(n):TIPO_ARCH0(n);
// Lo que la biblioteca sabe que es (por dentro o porque usted lo ha dicho) manda sobre el nombre: un impuesto no se lee como una
// escritura, y una escritura con un nombre raro sí
const TIPO_ARCH=n=>{const d=BIB.docs&&Object.values(BIB.docs).find(x=>x.actual&&x.ruta===n&&x.seguro),t=d&&window.AtalayaTipos&&window.AtalayaTipos.TIPOS[d.tipo],v=TIPO_ARCH1(n);if(!t)return v;
  if(t[1]==='escritura')return /\.(pdf|jpe?g|png|webp)$/i.test(n)?'escritura':v;return v==='escritura'?null:v};
const soloMapaPlan=()=>{const PL=window.Atalaya&&window.Atalaya.platform;return !!(PL&&PL.soloMapa&&PL.soloMapa())};
const empCarpeta=()=>(window.A360.empresa||{}).id||'principal';
const cfgCarpeta=()=>ST.cfgCarpeta||{};
const GCFG=()=>AC()?AC().google():null;
// La conexión de la carpeta es de la empresa (no del mundo): «config/carpeta» del mapa de la empresa (/api/mapa/<empresa>)
function carpetaBloqueada(){if(!AC())return 'La carpeta conectada no está disponible en esta página.';if(window.A360.empresa&&window.A360.empresa.modelo)return 'En la empresa modelo no se conectan carpetas: el mapa es un ejemplo guardado en este navegador.';return AC().bloqueo(empCarpeta())||(window.A360.modo!=='atalaya'?'Sin el servidor de Atalaya no se puede llevar el registro de la carpeta.':null)}
async function cfgCarpetaGuardar(o){await db.doc('config/carpeta').set(o,{merge:true})}
async function conectarCon(fn,o){let r;try{r=await fn()}catch(e){toast(e.message||String(e));return}if(!r)return;
  try{await cfgCarpetaGuardar(Object.assign({id:null},r.conexion,{conectada:new Date().toISOString()}));if(r.lista)return await procesarCarpeta(r.lista,o)}
  catch(e){console.warn(e);toast('No se ha podido revisar la carpeta: '+(e.message||e));return null}}
const conectarLocal=o=>conectarCon(()=>AC().conectarLocal(empCarpeta()),o);
// Carpeta arrastrada a la página: queda conectada (si el navegador deja recordarla) y se revisa entera
// Con una carpeta ya conectada, lo soltado no la cambia: se revisa con su nombre delante de cada ruta (así una subcarpeta de la
// conectada coincide con lo ya leído y otra carpeta no se confunde con lo de la conectada)
function soltarCarpeta(dt){const motivo=carpetaBloqueada();if(motivo){toast(motivo);return}
  const ya=!!cfgCarpeta().tipo,pr=AC().soltado(dt,empCarpeta(),{conectar:!ya});
  if(!ya)return conectarCon(()=>pr);
  return (async()=>{let r;try{r=await pr}catch(e){toast(e.message||String(e));return null}if(!r)return null;
    toast(`Se revisa «${r.conexion.nombre}» sin cambiar la carpeta conectada.`);
    try{return await procesarCarpeta(r.lista)}catch(e){console.warn(e);toast('No se ha podido revisar la carpeta: '+(e.message||e));return null}})()}
const conectarDrive=()=>conectarCon(()=>AC().conectarDrive(toast));
async function actualizarCarpeta(o){
  const motivo=carpetaBloqueada();if(motivo){toast(motivo);return null}
  const C=cfgCarpeta();if(!C.tipo){abrirCarpeta();return null}
  let L;try{L=await AC().listar(C,empCarpeta(),toast)}catch(e){toast('No se ha podido leer la carpeta: '+(e.message||e));return null}
  if(!L)return null;try{return await procesarCarpeta(L,o)}catch(e){console.warn(e);toast('No se ha podido revisar la carpeta: '+(e.message||e));return null}}
async function procesarCarpeta(L,o){o=o||{};BIB.t=0;await fichasBib();
  const C=cfgCarpeta();
  // Registro común de la empresa: lo que otro mundo ya cargó no vuelve a entrar; una escritura que la carpeta de la empresa dejó
  // «pendiente» para el mapa sí (con su lectura anterior, si la hubo, para sustituir lo que salió de ella)
  if(CE()&&CE().mirarSociedades)CE().mirarSociedades(L); // cuentas de varias sociedades: son del mapa
  // Cuentas que una versión anterior leyó como escritura, o que se cargaron en el simulador: aquí todavía no están leídas
  const otraCosa=a=>TIPO_ARCH(a.ruta||'')==='cuentas'&&!(a.destino==='cuentas'&&a.mundo==='mapa')&&a.estado!=='duplicado';
  const regMapa=(ST.arc||[]).map(a=>otraCosa(a)?null:a.estado==='pendiente'&&['escritura','cuentas'].includes(a.destino)?(a.antes||null):a).filter(Boolean);
  const res=await AC().comparar(L,{clasificar:TIPO_ARCH,registro:regMapa,enCurso:(id,hh)=>COLA.some(it=>it.ctx.archivo&&it.ctx.archivo.id===id&&it.ctx.archivo.huella===hh&&it.estado!=='saltada'&&!it.sinArchivo)});
  let txt=res.texto,noRec=res.noReconocidos,otros=[];
  // Lo que es de otros mundos no es «no reconocido»: se dice adónde va (o que el plan no lo incluye)
  if(CE()){otros=noRec.filter(r=>CE().otroMundo(r));noRec=noRec.filter(r=>!otros.includes(r));
    if(otros.length){const k=noRec.length;txt=`${res.nuevos.length} ${res.nuevos.length===1?'nuevo':'nuevos'} · ${res.modificados.length} ${res.modificados.length===1?'modificado':'modificados'} · ${res.iguales} sin cambios${k?` · ${k} ${k===1?'no reconocido':'no reconocidos'}`:''} · ${otros.length} ${soloMapaPlan()?(otros.length===1?'no incluido en su plan':'no incluidos en su plan'):(otros.length===1?'para otro mundo':'para otros mundos')}`+((res.copias||[]).length?` · ${res.copias.length} ${res.copias.length===1?'copia repetida':'copias repetidas'}`:'')+((res.errores||[]).length?` · ${res.errores.length} sin poder leer`:'')}}
  const nomOtro=r=>{const d=CE().otroMundo(r),D=CE().DEST(d);return `${r} (${D.n.toLowerCase()})`};
  // Lo revisado en toda la carpeta, con sus subcarpetas (no solo lo nuevo): carpetas, archivos y qué es cada uno
  const RA=CE()&&CE().resumenCarpeta?CE().resumenCarpeta(L,res,{destino:TIPO_ARCH}):null;colaArbol=RA;res.arbol=RA;
  // Las copias (mismo contenido que otro archivo de la carpeta, o que uno ya leído) se apuntan como copia: no se leen
  for(const x of res.duplicados||[]){try{await db.doc('archivos/'+x.id).set(AC().entradaRegistro({id:x.id,ruta:x.ruta,huella:x.huella,destino:x.destino},{mundo:'mapa',estado:'duplicado',de:x.de,carpeta:C.nombre||''}))}catch(e){console.warn(e)}}
  await cfgCarpetaGuardar({actualizada:new Date().toISOString(),resultado:{texto:txt,nuevos:res.nuevos.length,modificados:res.modificados.length,iguales:res.iguales,no_reconocidos:noRec.slice(0,40),otros:otros.slice(0,40).map(nomOtro),no_incluidos:soloMapaPlan(),origen:'mapa',
    arbol:RA?RA.texto:null,copias:(res.copias||[]).slice(0,40).map(x=>`${x.ruta} (igual que ${x.de})`),sin_leer:(res.errores||[]).slice(0,40).map(x=>`${x.ruta}: ${x.motivo}`)}});
  await log(`Carpeta «${C.nombre||'carpeta'}» actualizada: ${txt}`);
  // Dónde está cada documento en Drive, también de lo ya leído (para el enlace a su carpeta)
  for(const x of L)if(x.drive){const a=(ST.arc||[]).find(y=>y.ruta===x.ruta);if(a&&(a.drive!==x.drive||a.drive_carpeta!==x.drive_carpeta))try{await db.doc('archivos/'+a.id).update({drive:x.drive,drive_carpeta:x.drive_carpeta||null})}catch(e){console.warn(e)}}
  const pasan=[...res.nuevos,...res.modificados];
  colaOrigen=`Carpeta «${C.nombre||'carpeta'}»: ${txt}.`+(noRec.length?` No reconocidos (se saltan): ${noRec.slice(0,6).join(', ')}${noRec.length>6?'…':''}.`:'')+(otros.length?(soloMapaPlan()?` No incluido en su plan (no son escrituras ni cuentas): ${otros.slice(0,6).map(nomOtro).join(', ')}${otros.length>6?'…':''}.`:` Para otros mundos (se reparten con «Actualizar desde la carpeta» de la empresa): ${otros.slice(0,6).join(', ')}${otros.length>6?'…':''}.`):'');
  if(!pasan.length){if(!o.despliegue)toast(`Carpeta al día: ${txt}. No hace falta leer nada.`);pintarCarpeta();return res}
  const sueltos=[];
  for(const p of pasan){let f;try{f=await p.archivo()}catch(e){toast('No se ha podido descargar '+p.ruta);continue}
    sueltos.push([f,{archivo:{id:p.id,ruta:p.ruta,huella:p.huella,destino:p.destino,drive:p.drive||null,drive_carpeta:p.drive_carpeta||null,prev:p.previo?{esc:p.previo.esc||null,fecha:p.previo.fecha||null}:null},tipo:p.destino}])}
  // Todas a la vez: una sola tanda en la cola (un solo repintado y un solo aviso), ordenadas por fecha después
  encolarVarios(sueltos,{abrir:!o.despliegue});
  return res}
async function registrarArchivo(it,estado,escId){const a=it.ctx&&it.ctx.archivo;if(!a||!db)return;
  try{await db.doc('archivos/'+a.id).set(AC().entradaRegistro({id:a.id,ruta:a.ruta,huella:a.huella,destino:a.destino||it.tipo||'escritura',drive:a.drive,drive_carpeta:a.drive_carpeta},{mundo:'mapa',estado,esc:escId||null,carpeta:cfgCarpeta().nombre||''}))}catch(e){console.warn(e)}}
// Si el archivo ya se leyó antes, lo que salió de él (riesgos y notas abiertos, páginas que sobran) se sustituye
async function limpiarProcedencia(it,escId){const a=it.ctx&&it.ctx.archivo;if(!a||!a.prev)return;
  for(const r of ST.rie)if(r.archivo===a.id&&r.estado==='abierto')await db.doc('riesgos/'+r.id).delete();
  for(const n of (ST.not||[]))if(n.archivo===a.id)await db.doc('notas/'+n.id).delete();
  const e=a.prev.esc&&ST.esc.find(x=>x.id===a.prev.esc);if(e&&e.id!==escId&&e.paginas)for(const n of e.paginas.ok)await db.doc(`paginas/${e.id}_${n}`).delete()}
function pintarCarpeta(){const b=$('#btnCarpeta');if(!b)return;const C=cfgCarpeta(),blq=carpetaBloqueada();
  const pend=(ST.arc||[]).filter(a=>a.estado==='pendiente'&&['escritura','cuentas'].includes(a.destino)).length;
  $('#carpetaTxt').textContent=blq?'Carpeta: no disponible':C.tipo?`Carpeta: ${C.nombre||'conectada'}${C.actualizada?' · '+fechaHora(C.actualizada):''}${pend?` · ${pend} por leer`:''}`:'Carpeta: sin conectar';
  b.title=blq||(C.tipo?`Carpeta conectada${C.tipo==='drive'?' de Google Drive':''}: ${C.nombre}. ${C.resultado?C.resultado.texto:''}`:'Conectar la carpeta con los documentos del grupo');
  const a=$('#btnCarpetaAct');a.hidden=!C.tipo||!!blq;
  const dp=$('#btnDesplegar');if(dp)dp.hidden=!!blq}
function abrirCarpeta(){
  const C=cfgCarpeta(),blq=carpetaBloqueada(),g=GCFG(),hay=!!C.tipo;
  const bAct=h('button',{class:'btn oro',type:'button',id:'carpetaActualizar',disabled:!!blq,onclick:()=>{$('#dlg').close();actualizarCarpeta()}},'Actualizar');
  const bDesp=h('button',{class:hay?'btn':'btn oro',type:'button',id:'carpetaDesplegar',disabled:!!blq,'data-ayuda':'Revisa la carpeta entera, con todas sus subcarpetas, lee sus escrituras y crea el mapa con ellas. Antes de usar IA le dice cuánto costará.',onclick:()=>{$('#dlg').close();desplegar()}},'Desplegar la estructura desde la carpeta');
  const bLocal=h('button',{class:hay?'btn':'btn oro',type:'button',id:'carpetaLocal',disabled:!!blq,onclick:()=>{$('#dlg').close();conectarLocal()}},hay?'Cambiar por una carpeta de este ordenador':'Conectar una carpeta de este ordenador');
  const bDrive=g?h('button',{class:'btn',type:'button',id:'carpetaDrive',disabled:!!blq,onclick:()=>{$('#dlg').close();conectarDrive()}},hay&&C.tipo==='drive'?'Cambiar de carpeta de Google Drive':'Conectar una carpeta de Google Drive'):null;
  const bDes=hay?h('button',{class:'btn',type:'button',id:'carpetaDesconectar',onclick:async()=>{if(!confirm('¿Desconectar la carpeta? Lo ya leído se queda en el mapa.'))return;await AC().olvidar(empCarpeta());await db.doc('config/carpeta').set({});await log('Carpeta desconectada');$('#dlg').close();toast('Carpeta desconectada')}},'Desconectar'):null;
  const R=C.resultado;
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt',id:'carpetaPanel'},h('div',{class:'eyebrow',text:'Documentos del mapa · '+GRP.nombre}),h('h2',{class:'cola-tit',text:hay?'Carpeta conectada':'Conectar la carpeta del grupo'}),
    h('p',{class:'nota',text:'Conecte la carpeta donde guarda las escrituras y las cuentas del grupo. «Actualizar» la recorre entera, con sus subcarpetas, y solo pasa a la cola de lectura lo nuevo o lo modificado: lo que no ha cambiado no gasta IA. Atalaya solo lee la carpeta; nunca escribe en ella.'}),
    blq?h('p',{class:'aviso-modo',text:blq}):(AC().soporte&&AC().soporte())?h('p',{class:'aviso-modo',text:AC().soporte()}):null,
    hay?h('dl',{class:'ficha'},h('dt',{text:'Carpeta'}),h('dd',{text:`${C.nombre}${C.tipo==='drive'?' (Google Drive)':' (este ordenador)'}`}),h('dt',{text:'Última actualización'}),h('dd',{text:C.actualizada?fechaHora(C.actualizada):'Todavía no'}),h('dt',{text:'Último resultado'}),h('dd',{id:'carpetaResultado',text:R?R.texto:'—'})):null,
    R&&R.arbol?h('p',{class:'nota',id:'carpetaArbol',text:R.arbol}):null,
    R&&R.no_reconocidos&&R.no_reconocidos.length?h('p',{class:'nota',text:'No reconocidos (no son escrituras ni cuentas; se saltan): '+R.no_reconocidos.join(', ')}):null,
    R&&R.copias&&R.copias.length?h('p',{class:'nota',id:'carpetaCopias',text:'Copias repetidas (mismo contenido; se leen una sola vez): '+R.copias.join(', ')}):null,
    R&&R.sin_leer&&R.sin_leer.length?h('p',{class:'aviso-modo',id:'carpetaSinLeer',text:'No se han podido leer (compruebe que están descargados en el ordenador y vuelva a actualizar): '+R.sin_leer.join(', ')}):null,
    R&&R.otros&&R.otros.length?h('p',{class:'nota',id:'carpetaOtros',text:(soloMapaPlan()?'No incluido en su plan (su plan solo abre el Mapa societario): ':'Para otros mundos: ')+R.otros.join(', ')}):null,
    CE()&&!soloMapaPlan()?h('p',{class:'nota',text:'Es la carpeta de la empresa: la misma que alimenta los demás mundos. El mapa toma de ella las escrituras y, si hay varias sociedades, las cuentas de cada una; los listados, la plantilla y las transcripciones se reparten con «Actualizar desde la carpeta» en la cartera, en Origen de datos o en la Documentación de la auditoría.'}):null,
    h('div',{class:'fila'},hay?bAct:null,bDesp,bLocal,bDrive,bDes),
    !window.showDirectoryPicker?h('p',{class:'nota',text:'Su navegador no permite recordar una carpeta: en cada actualización tendrá que elegirla de nuevo.'}):null,
    C.tipo==='drive'?h('p',{class:'nota',text:'Con Google Drive se pide el permiso mínimo (solo los archivos que usted elige o que Atalaya abre); el acceso se queda en este navegador.'}):null,
    h('h3',{text:'Archivos sueltos'}),h('p',{class:'nota',text:'También puede añadir escrituras sin carpeta, eligiéndolas o arrastrándolas a la página.'}),
    h('div',{class:'fila'},h('button',{class:'btn',type:'button',id:'carpetaSueltos',onclick:()=>{$('#dlg').close();elegirFichero({})}},'Añadir archivos'))));
  if(!$('#dlg').open)$('#dlg').showModal()}

/* ---------- Desplegar la estructura desde la carpeta (un solo botón) ----------
   1. Conecta la carpeta (o usa la conectada) y la revisa entera, con todas sus subcarpetas: pasan a la cola todas las
      escrituras nuevas o modificadas, por fecha (la constitución primero); las copias y lo que no es escritura se dicen.
   2. Una sola confirmación con lo revisado y lo que costará la lectura (≈ consultas de IA).
   3. «Leer todas» (la lectura en bloque de siempre, varias a la vez) → borrador del mapa con todas.
   4. Por defecto se para en el borrador: se revisa y se pulsa una vez «Crear el mapa» (así se ve antes lo que no cuadra o
      lo que no se ha podido leer; nada se escribe en el mapa sin ese clic). Sin la casilla «Revisar el borrador antes de
      crear el mapa», se crea solo, salvo que el borrador tenga algo que pida una persona (escrituras sin sociedad, sin poder
      leer o que no cuadran entre sí): entonces se para igual en el borrador y dice por qué.
   5. Con el mapa creado se preparan las pestañas de gestión interna y se abre «Ver el mapa».
   Se puede parar y seguir: sin IA disponible o sin conexión, la lectura queda en pausa; pulsar otra vez el botón (o
   «Seguir leyendo») sigue donde se quedó, también tras cerrar la página: lo ya leído no se vuelve a leer y lo ya escrito
   en el mapa no se duplica. */
let DESP=null;
const enDespliegue=()=>!!DESP;
async function esperarPreparacion(){for(let i=0;i<2000&&COLA.some(x=>x.estado==='preparando');i++){await cadenaAna;await new Promise(r=>setTimeout(r,30))}}
async function desplegar(){
  const motivo=carpetaBloqueada();if(motivo){toast(motivo);return}
  if(!iaCola()){toast(esModelo()?'En la empresa modelo no se lee con IA: es un ejemplo guardado en este navegador.':SIN_IA);return}
  if(colaCreando||(DESP&&DESP.fase==='revisando'))return;
  // Un «Crear el mapa» que se cortó sigue donde se paró (sin duplicar nada)
  if(loteRes&&loteRes.fallo&&incluidasLote().length){DESP={fase:'creando',revisar:false};abrirCola();crearMapa();return}
  // La lectura está en marcha: solo se enseña
  if(colaArrancada&&DESP){abrirCola();return}
  DESP={fase:'revisando',revisar:DESP?DESP.revisar:true};
  // El selector de carpetas tiene que abrirse con el clic (antes de cualquier espera)
  const C=cfgCarpeta();
  const res=C.tipo?await actualizarCarpeta({despliegue:true}):await conectarLocal({despliegue:true});
  if(!res){DESP=null;return}
  colaVista='desplegar';abrirCola();
  await esperarPreparacion();
  if(!DESP)return;
  DESP.fase='confirmar';DESP.res=res;pintarCola(true)}
function pintarDesplegar(){
  const c=$('#colaCuerpo');c.dataset.vista='desplegar';const D=DESP||{fase:'confirmar'};
  const pl=(n,a,b)=>`${n} ${n===1?a:b}`;
  const esc=COLA.filter(x=>x.tipo!=='cuentas'),prep=esc.filter(x=>x.estado==='preparando'),porLeer=esc.filter(x=>x.estado==='pendiente'),leidas=esc.filter(x=>x.estado==='propuesta'),sinArch=esc.filter(x=>x.estado==='falta_archivo'),err=esc.filter(x=>x.estado==='error'),cuentas=COLA.filter(x=>x.tipo==='cuentas'&&x.estado==='pendiente');
  const coste=porLeer.reduce((a,x)=>a+costeDe(x),0),disp=iaDisponible();
  const RA=colaArbol;
  const cab=[h('div',{class:'eyebrow',text:'Carpeta · '+(cfgCarpeta().nombre||'carpeta')}),h('h2',{class:'cola-tit',text:'Desplegar la estructura desde la carpeta'}),
    RA?h('p',{class:'aviso-modo',id:'despArbol',text:RA.texto+'.'}):null];
  if(D.fase==='revisando'||prep.length){hijos(c,...cab,h('p',{class:'lote-prog-t',id:'despPreparando',text:`Abriendo las escrituras en su navegador: ${esc.length-prep.length} de ${esc.length}. Todavía no se usa IA.`}));return}
  const lista=h('details',{class:'bor-hist',id:'despLista'},h('summary',{text:`Orden de lectura (${esc.length})`}),h('ol',{},esc.map(it=>h('li',{'data-nombre':it.nombre},`${(it.r&&it.r.fecha)||it.fecha?fechaEs((it.r&&it.r.fecha)||it.fecha):it.anio||'sin fecha'} · ${it.nombre}`,dirDe(it)?h('span',{class:'nota',text:' · '+dirDe(it)}):null,it.estado==='propuesta'?h('span',{class:'nota',text:' · ya leída'}):null))));
  const chk=h('input',{type:'checkbox',id:'despRevisar',checked:D.revisar!==false?true:null,onchange:e=>{if(DESP)DESP.revisar=e.target.checked}});
  const hay=porLeer.length+leidas.length;
  const bOk=h('button',{class:'btn oro btn-grande',type:'button',id:'despEmpezar',disabled:!hay,'data-ayuda':'Lee con IA todas las escrituras de la cola, varias a la vez y por fecha, y prepara el borrador del mapa. Con la casilla marcada, el mapa se crea cuando usted pulse «Crear el mapa» en el borrador.',onclick:()=>empezarDespliegue()},porLeer.length?`Leer ${pl(porLeer.length,'escritura','escrituras')} y preparar el mapa (≈ ${coste} consultas)`:`Preparar el mapa con ${pl(leidas.length,'escritura ya leída','escrituras ya leídas')}`);
  hijos(c,...cab,
    h('p',{class:'bor-resumen',id:'despResumen',text:[pl(porLeer.length,'escritura por leer','escrituras por leer'),leidas.length?pl(leidas.length,'ya leída','ya leídas'):'',sinArch.length?`${sinArch.length} sin su archivo`:'',err.length?`${err.length} sin poder abrir`:'',cuentas.length?pl(cuentas.length,'archivo de cuentas','archivos de cuentas')+' (se leen aparte)':''].filter(Boolean).join(' · ')}),
    hay?h('p',{class:'nota',id:'despCoste',text:porLeer.length?`Leerlas costará unas ${coste} consultas de IA${disp!=null?` (le quedan ${disp})`:''}.${iaCubierta()?' Atalaya cubre el uso de IA de su cuenta.':''} Lo que ya se leyó no se vuelve a leer. Si la IA se acaba o se corta la conexión, la lectura se pone en pausa y sigue donde se quedó.`:'No hace falta IA: ya están leídas.'}):h('p',{class:'aviso-modo',id:'despNada',text:'No hay escrituras nuevas ni modificadas en la carpeta: el mapa ya tiene todo lo que hay en ella.'}),
    sinArch.length?h('p',{class:'aviso-modo',text:`${pl(sinArch.length,'escritura leída a medias en otra sesión no está','escrituras leídas a medias en otra sesión no están')} en esta carpeta: no se leen.`}):null,
    hay?lista:null,
    hay?h('label',{class:'bor-chk',id:'despRevisarCaja'},chk,' Revisar el borrador antes de crear el mapa (recomendado). Sin marcar, el mapa se crea solo si el borrador no tiene nada que revisar.'):null,
    h('div',{class:'fila cola-botones'},hay?bOk:null,!hay&&ST.soc.length&&cuentas.length?h('button',{class:'btn oro',type:'button',id:'despCuentas',onclick:()=>{DESP=null;abrirCuentasCola()}},`Cuentas de cada sociedad (${cuentas.length})`):null,!hay&&ST.soc.length?h('button',{class:cuentas.length?'btn':'btn oro',type:'button',id:'despVerMapa',onclick:()=>{DESP=null;cerrarCola();repintar();vista('mapa')}},'Ver el mapa'):null,h('button',{class:'btn ghost',type:'button',id:'despCancelar',onclick:()=>{DESP=null;colaVista=null;pintarCola(true)}},hay?'Ahora no: ver la cola':'Ver la cola')));
}
function empezarDespliegue(){if(!DESP)DESP={revisar:true};const chk=$('#despRevisar');if(chk)DESP.revisar=chk.checked;DESP.fase='leyendo';colaVista=null;
  if(COLA.some(x=>x.tipo!=='cuentas'&&x.estado==='pendiente'))leerTodas(false);else despuesDeTanda()}
// Al terminar una tanda de lectura (o al no quedar nada por leer): borrador y, si toca, «Crear el mapa»
async function despuesDeTanda(){
  if(!DESP||DESP.fase!=='leyendo'||LEYENDO.size||colaArrancada)return;
  if(lotePausa){DESP.fase='pausa';return}
  if(porLeerCola().length)return;
  DESP.fase='borrador';DESP.motivo=null;
  const incl=incluidasLote();
  if(!incl.length){colaVista='borrador';pintarCola(true);return}
  if(!DESP.revisar){
    const sinSoc=leidasLote().filter(x=>!identificable(x)).length,ileg=COLA.filter(x=>x.estado==='error'&&x.tipo!=='cuentas').length;let conf=0;
    try{conf=conflictosDe((await simular(incl)).traza).filter(x=>x.tipo!=='fecha').length}catch(e){conf=1}
    const m=[sinSoc?`${sinSoc} sin sociedad`:'',ileg?`${ileg} sin poder leer`:'',conf?`${conf} ${conf===1?'cosa que no cuadra':'cosas que no cuadran'} entre escrituras`:''].filter(Boolean);
    if(m.length)DESP.motivo='Se ha parado antes de crear el mapa: '+m.join(', ')+'. Revíselo y pulse «Crear el mapa».';
    else{DESP.fase='creando';return crearMapa()}}
  colaVista='borrador';if(DESP.motivo||$('#colaCuerpo').dataset.vista!=='borrador')pintarCola(true)}
// Con el mapa creado (y las pestañas de gestión preparadas), se abre el mapa
async function finDespliegue(g){if(!DESP)return;DESP.fase='hecho';try{await g}catch(e){/* lo que falte se ve en su pestaña */}
  if(!DESP)return;DESP=null;repintar();vista('mapa');
  // Las cuentas de la carpeta ya tienen sociedad a la que ir: se leen y se enseñan antes de cerrar
  const nCu=colaCuentas().length;if(nCu){await leerCuentasLibres();if(colaCuentas().some(x=>x.ct&&x.ct.r&&(x.ct.r.ejercicios||[]).length)){toast('El mapa está creado. Ahora, las cuentas de cada sociedad.');abrirCuentasCola();return}}
  cerrarCola();toast('Estructura desplegada: el mapa está creado con las escrituras de la carpeta.'+(nCu?` Quedan ${nCu} ${nCu===1?'archivo':'archivos'} de cuentas por leer en la cola.`:''))}

/* ---------- grupo y cabecera ---------- */
async function cfgGuardar(o){await db.doc('config/general').set(o,{merge:true})}
// Propuesta de cabecera con su motivo, sacada del propio mapa (sin IA)
function candidatoCabecera(){
  const docs=ST.soc.filter(c=>c.documentada&&!c.fuera_grupo);if(!docs.length)return null;
  // La que está en lo alto: la que tiene más sociedades debajo, directas o a través de otras
  const debajo=c=>{const v=new Set([c.id]);let mas=true;while(mas){mas=false;for(const x of ST.soc)if(!v.has(x.id)&&(x.socios||[]).some(so=>so.ref&&v.has(so.ref))){v.add(x.id);mas=true}}return v.size-1};
  const cuenta=c=>ST.soc.filter(x=>x.id!==c.id&&(x.socios||[]).some(so=>so.ref===c.id));
  const L=docs.map(c=>({c,de:cuenta(c),n:debajo(c)})).sort((a,b)=>b.n-a.n||b.de.length-a.de.length||(+!!b.c.patrimonial)-(+!!a.c.patrimonial));
  const m=L[0];
  if(m.de.length){const so=m.de.flatMap(x=>(x.socios||[]).filter(s=>s.ref===m.c.id&&s.ev)).map(s=>s.ev)[0]||null,e=so&&escDe(so);
    return {id:m.c.id,motivo:`es socia de ${m.de.length} ${m.de.length===1?'sociedad':'sociedades'} del grupo (${m.de.map(x=>x.corto).join(', ')})`+(e?`; escritura de ${String(e.fecha||'').slice(0,4)||'fecha sin leer'}, p. ${so.pagina}`:''),ev:so}}
  if(docs.length===1)return {id:docs[0].id,motivo:'es la única sociedad del mapa con escrituras',ev:null};
  const pat=docs.find(c=>c.patrimonial);if(pat)return {id:pat.id,motivo:'es la sociedad patrimonial; ninguna sociedad del mapa es socia de otra',ev:null};
  return null}
function cajaCabecera(enCola){
  const cfg=ST.cfg||{},cand=candidatoCabecera();if(!cand&&!cfg.cabecera)return null;
  const conf=!!(cfg.cabecera_confirmada&&cfg.cabecera&&socById(cfg.cabecera));
  if(enCola&&conf&&(!cand||cand.id===cfg.cabecera))return null;
  const opciones=ST.soc.filter(c=>c.documentada);const selC=h('select',{'aria-label':'Sociedad cabecera'},opciones.map(c=>h('option',{value:c.id,selected:c.id===(cand?cand.id:cfg.cabecera),text:c.corto})));
  const bConf=h('button',{class:'btn oro',type:'button',id:enCola?'cabConfirmarCola':'cabConfirmar',onclick:async()=>{const id=selC.value,mot=cand&&cand.id===id?cand.motivo:'elegida a mano';try{await cfgGuardar({cabecera:id,cabecera_confirmada:true,cabecera_motivo:mot,cabecera_ev:cand&&cand.id===id?cand.ev:null,cabecera_fecha:new Date().toISOString()});await log(`Cabecera del grupo confirmada: ${nombreSoc(id)} (${mot})`);toast('Cabecera confirmada: '+nombreSoc(id))}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Confirmar como cabecera');
  const prop=cand&&(!conf||cand.id!==cfg.cabecera);
  return h('div',{class:'cab-prop',id:enCola?'cabPropCola':'cabProp'},h('div',{class:'eyebrow',text:conf&&!prop?'Cabecera del grupo':'Cabecera sin confirmar'}),
    prop?h('p',{},h('b',{text:'Proponemos como cabecera a '+nombreSoc(cand.id)}),': '+cand.motivo+'. ',cand.ev?enlaceEv(cand.ev,'Ver la escritura'):null,conf?h('span',{class:'nota',text:' Hoy está confirmada '+nombreSoc(cfg.cabecera)+'.'}):null):h('p',{text:`${nombreSoc(cfg.cabecera)}${cfg.cabecera_motivo?': '+cfg.cabecera_motivo:''}.`}),
    h('div',{class:'fila'},selC,bConf));
}
function pintarCabecera(){
  const b=$('#cabBar');if(!b)return;const cfg=ST.cfg||{},conf=!!(cfg.cabecera_confirmada&&cfg.cabecera&&socById(cfg.cabecera)),cand=candidatoCabecera();
  if(!ST.soc.length){b.replaceChildren();return}
  const cambiar=h('button',{class:'btn',type:'button',id:'cabCambiar',onclick:()=>{$('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:GRP.nombre}),h('h2',{class:'cola-tit',text:'Cabecera del grupo'}),h('p',{class:'nota',text:'La cabecera es la sociedad que está arriba del grupo: la que tiene las participaciones de las demás. Puede ser una patrimonial. Con ella se calculan el test de estructura, los grupos fiscales y los supuestos.'}),cajaCabecera(false)||h('p',{class:'nota',text:'Aún no hay sociedades con escrituras.'})));$('#dlg').showModal()}},conf?'Cambiar':'Revisar');
  hijos(b,h('span',{class:'chip '+(conf?'neutro':'ambar'),id:'cabChip',text:conf?'Cabecera: '+nombreSoc(cfg.cabecera):'Cabecera sin confirmar'+(cand?': se propone '+nombreSoc(cand.id):'')}),conf&&cand&&cand.id!==cfg.cabecera?h('span',{class:'nota',text:' Las escrituras apuntan a '+nombreSoc(cand.id)+'.'}):null,cambiar);
}
function editarGrupo(){
  const n=h('input',{type:'text',id:'gNombre',value:(ST.cfg&&ST.cfg.grupo&&ST.cfg.grupo.nombre)||'',placeholder:'Por ejemplo: Grupo Ribera, o el nombre de la patrimonial'}),c=h('input',{type:'text',id:'gCorto',value:(ST.cfg&&ST.cfg.grupo&&ST.cfg.grupo.corto)||'',placeholder:'Nombre corto (opcional)'});
  $('#dlgCuerpo').replaceChildren(h('div',{class:'modal-txt'},h('div',{class:'eyebrow',text:'Mapa societario'}),h('h2',{class:'cola-tit',text:'Nombre del grupo'}),h('p',{class:'nota',text:'El mapa es siempre un grupo: todas las sociedades de la familia en un mismo mapa. El nombre sale en el título y en los informes.'}),
    h('div',{class:'form-g'},h('label',{},'Nombre del grupo',n),h('label',{},'Nombre corto',c),h('button',{class:'btn oro',type:'button',id:'gGuardar',onclick:async()=>{const v=n.value.trim();if(!v){toast('Escriba el nombre del grupo.');return}try{await cfgGuardar({grupo:{nombre:v,corto:c.value.trim()||v.slice(0,28)}});await log('Nombre del grupo: '+v);$('#dlg').close();toast('Nombre del grupo guardado')}catch(e){toast('No se ha podido guardar: '+(e.message||e.code))}}},'Guardar'))));
  $('#dlg').showModal()}
// En el mapa, el selector de empresas de la barra común elige el grupo (cliente) cuyo mapa se ve
function etiquetarSelector(){const a=$('#account');if(!a)return;const f=()=>{const b=a.querySelector('.emp-menu .acc-head b');if(b&&b.textContent!=='Grupo / cliente')b.textContent='Grupo / cliente';const eb=a.querySelector('.emp-btn[aria-haspopup]');if(eb&&!/grupo \/ cliente/.test(eb.title)){const t=(eb.querySelector('.nc')||{}).textContent||'';eb.title=t+' · cambiar de grupo / cliente';eb.setAttribute('aria-label',eb.title)}};f();new MutationObserver(f).observe(a,{childList:true,subtree:true})}

/* ---------- navegación y arranque ---------- */
const VISTAS=['mapa','riesgos','supuestos','docs','cta','inm','movs','trib','legal','inf','actas'];
function vista(v){if(!VISTAS.includes(v))v='mapa';$$('#tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.v===v)));$$('.vista').forEach(x=>x.hidden=x.id!=='v-'+v);try{localStorage.setItem('mapa_vista',v)}catch(e){}if(location.hash.slice(1)!==v){try{history.replaceState(null,'','#'+v)}catch(e){}}if(v==='inf')pintarInformes()}
addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(VISTAS.includes(v)&&ST.soc.length)vista(v)});
function repintar(){actualizarGRP();if(!ST.soc.length){if(ST._cargado)pintarVacio();return}if($('#vacio'))$('#vacio').hidden=true;$('#carga').hidden=true;$('#tabs').hidden=false;if($$('.vista').every(x=>x.hidden)){let v=location.hash.slice(1);if(!VISTAS.includes(v)){try{v=localStorage.getItem('mapa_vista')||'mapa'}catch(e){v='mapa'}}vista(v)}
  const fs=$('#fSoc'),prev=fs.value;fs.replaceChildren(h('option',{value:'',text:'Todas las sociedades'}),...ST.soc.filter(c=>c.documentada).map(c=>h('option',{value:c.id,text:c.corto})));fs.value=prev;
  const ss=$('#sSoc'),pv=ss.value;ss.replaceChildren(...ST.soc.filter(c=>c.documentada).map(c=>h('option',{value:c.id,text:c.corto})));ss.value=pv||GRP.dom;if(!$('#sCampos').children.length||pv!==ss.value)camposSupuesto();
  pintarKpis();pintarMapa();pintarMasHallazgos();pintarPanel();pintarRiesgos();pintarSupuesto();pintarGuardados();pintarDocs();pintarMovs();pintarLegal();pintarInmuebles();pintarCuentas();pintarInformes();pintarTributaria();pintarActas();pintarUltAct()}
$$('#tabs button').forEach(b=>b.onclick=()=>vista(b.dataset.v));
$('#verFam').onchange=e=>{verFam=e.target.checked;pintarMapa()};
$('#btnAncho').onclick=()=>{const g=$('.mapa-grid');try{localStorage.setItem(PREF_ANCHO,g&&g.classList.contains('ancho')?'0':'1')}catch(e){}pintarMapa()};
window.addEventListener('resize',()=>{if(ST.soc.length)ajustarAncho(anchoMapa())});
['#fNivel','#fEstado','#fSoc'].forEach(s=>$(s).onchange=pintarRiesgos);
$('#sTipo').onchange=camposSupuesto;$('#sSoc').onchange=camposSupuesto;$('#sAnadir').onclick=anadirAccion;$('#sGuardar').onclick=guardarSupuesto;$('#sLimpiar').onclick=()=>{supuesto=[];pintarSupuesto()};
$('#dlgCerrar').onclick=()=>$('#dlg').close();
$('#subirNueva').onclick=()=>elegirFichero({});$('#btnCarpeta').onclick=abrirCarpeta;$('#btnCarpetaAct').onclick=()=>actualizarCarpeta();if($('#btnDesplegar'))$('#btnDesplegar').onclick=()=>desplegar();soltarEn($('#mapaApp'));
$('#falActualizar').onclick=actualizarFaltantes;$('#estActualizar').onclick=actualizarEstrategias;$('#estActualizar2').onclick=actualizarEstrategias;$('#falDocumento').onclick=documentoFaltantes;
$('#inmNuevo').onclick=()=>nuevoInmueble(sel);
$('#ctaSoc').onchange=e=>{ctaSoc=e.target.value;pintarCuentas()};$('#ctaSubir').onclick=()=>subirCuentas(ctaSoc==='__todas'?'':ctaSoc);
$('#ficheroCuentas').onchange=e=>{const f=e.target.files[0];if(f)leerCuentas(f)};
$('#fichero').onchange=e=>{const L=[...e.target.files],ctx=e.target._ctx||{};e.target.value='';if(L.length)encolar(L,ctx)};

{const b=$('#btnPuesta'),P=window.Atalaya&&window.Atalaya.platform;if(b&&P&&P.puesta){b.onclick=()=>{const t=$('#tabs [aria-selected="true"]');P.puesta({mundo:'mapa',modulo:(t&&t.dataset.v)||'mapa',nombre:(t&&t.firstChild&&t.firstChild.textContent.trim())||'Mapa societario'},b)}}}
$('#btnActMapa').onclick=actualizarMapa;$('#btnRecomponer').onclick=()=>abrirRecomponer();$('#btnOrganizar').onclick=abrirOrganizar;$('#btnActTodo').onclick=actualizarTodo;$('#btnLineas').onclick=()=>{const d=dlgCola();if($('#dlg').open)$('#dlg').close();colaVista='lineas';if(!d.open)d.showModal();pintarCola(true)};$('#btnCriterio').onclick=revisarCriterio;$('#btnInfAse').onclick=generarInformeAsesoria;
const COLS={docsoc:'dso',actas:'act',tributaria:'trib',cuentas:'cue',fiscal:'fis',inmuebles:'inm',normas:'nor',estrategias:'est',sociedades:'soc',personas:'per',riesgos:'rie',faltantes:'fal',movimientos:'mov',escrituras:'esc',supuestos:'sup',historial:'his',notas:'not',archivos:'arc',reparto:'rep',proyectos:'pro'};
let pend=null;function programar(){if(pend)return;pend=requestAnimationFrame(()=>{pend=null;repintar()})}
async function arrancar(){
  const PL=window.Atalaya&&window.Atalaya.platform;
  if(PL){const ok=await PL.guard();if(!ok)return;PL.mountAccount($('#account'));if($('#btnPuesta'))$('#btnPuesta').hidden=soloMapaPlan()||!PL.puesta;etiquetarSelector();
    // Plan sin el Mapa societario (Profesional; el antiguo Esencial): aviso común con el plan que lo incluye (Consultora) y
    // «Ver planes». La empresa modelo lo enseña siempre (datos ficticios); una cuenta con mapa heredado lo conserva
    if(PL.puede&&!PL.puede('mapa')){const top=document.querySelector('#mapaApp > header.top');if(top)top.hidden=true;const c=$('#carga');c.classList.remove('estado-carga');PL.bloqueo('mapa',c);
      const caja=c.firstElementChild;if(caja&&PL.modelo&&!caja.querySelector('[data-bq="modelo"]')){const b=document.createElement('button');b.type='button';b.className='btn';b.dataset.bq='modelo';b.textContent='Verlo en la empresa modelo (datos ficticios)';b.onclick=()=>{try{PL.empresas.cambiar('modelo')}catch(e){location.reload()}};const fila=caja.querySelector('.row');if(fila)fila.insertBefore(b,fila.children[1]||null)}
      return}
    // Plan Mapa societario: el mapa es su casa (la marca no lleva al puesto de mando, que su plan no abre)
    if(PL.soloMapa&&PL.soloMapa()){const b=document.querySelector('.topbar .brand');if(b){b.href='mapa.html';b.title='Mapa societario'}}}
  if(window.Atalaya&&window.Atalaya.sky)window.Atalaya.sky();
  let P;try{P=await window.A360.iniciar(t=>toast(t))}catch(e){$('#carga').textContent='No se ha podido abrir el mapa: '+(e.message||e.code);return}
  db=P.db;sample=P.sample;pintarBarraAtalaya();actualizarGRP();
  if(window.A360.empresa&&window.A360.empresa.modelo){const ej=$('#avisoEjemplo');if(ej){ej.hidden=false;ej.classList.add('aviso-ficticio');ej.replaceChildren(h('b',{text:'Todos los datos que se muestran son ficticios: es un caso creado para la demostración de la aplicación. '}),h('span',{text:'Sociedades, personas, escrituras y cifras son inventadas; el mapa de la empresa modelo se guarda solo en este navegador. '+(window.A360.ejemploAntiguo?'Hay una versión nueva del ejemplo: pulse «Volver al ejemplo de partida» para verla (se pierden sus cambios). ':'')}),h('button',{class:'btn',type:'button',onclick:()=>{if(confirm('¿Volver al grupo de ejemplo de partida? Se pierde lo que haya cambiado en el mapa de la empresa modelo.'))window.A360.restablecerEjemplo()}},'Volver al ejemplo de partida'))}
    // Recordatorio fijo, visible al bajar por cualquier pestaña
    if(!$('#pillFicticio')){const pill=h('div',{class:'pill-ficticio',id:'pillFicticio',role:'note',title:'Todos los datos que se muestran son ficticios: es un caso creado para la demostración de la aplicación.',text:'Datos ficticios · caso de demostración'});$('#mapaApp').append(pill);
      // Se ve cuando el aviso de arriba ya no está en pantalla
      if(ej&&'IntersectionObserver' in window)new IntersectionObserver(es=>{pill.classList.toggle('oculta',es.some(x=>x.isIntersecting))}).observe(ej)}}
  db.doc('config/general').onSnapshot(s=>{const d=(s&&s.data&&s.data())||{};ST.cfg=d;ST.carpetaGrupo='';ST.ultAct=d.ultima_actualizacion||null;pintarUltAct();programar()});
  db.doc('config/carpeta').onSnapshot(s=>{ST.cfgCarpeta=(s&&s.data&&s.data())||{};pintarCarpeta()});
  // Lecturas de escrituras guardadas y aún sin aplicar (lectura en bloque): vuelven a la cola
  db.collection('config').onSnapshot(snap=>{ST.lec=snap.docs.filter(d=>d.id.startsWith('lectura-')).map(d=>({id:d.id,...d.data()}));reconstruirCola()});
  db.doc('config/estrategia').onSnapshot(s=>{const d=s&&s.data&&s.data();if(d){ST.cfgEst=d;ST.estAct=d.actualizado?String(d.actualizado).slice(0,16).replace('T',' '):null;programar()}});
  for(const [col,k] of Object.entries(COLS)){db.collection(col).onSnapshot(snap=>{const todo=snap.docs.map(d=>({id:d.id,...d.data()}));(ST.apar=ST.apar||{})[k]=todo.filter(x=>x.apartado);ST[k]=todo.filter(x=>!x.apartado);if(k==='soc')ST._cargado=true;if(k==='rep'){ST.repRev=ST.rep.filter(x=>x.sin_revisar&&!x.a_medias&&!x.parcial_paginas);ST.repMed=ST.rep.filter(x=>x.parcial);ST.rep=ST.rep.filter(x=>!x.sin_revisar)}if(k==='arc')pintarCarpeta();programar()},err=>{toast('Error al leer '+col+': '+(err.message||err.code))})}
  const AT=window.Atalaya;if(AT&&AT.assistant&&window.top===window.self)AT.assistant.init({page:'mapa'});
  db.hallazgos&&db.hallazgos().then(o=>{ST.ofi=o||{};programar()}).catch(()=>{});
  window.A360.listo=true;
}
window.A360.vista=v=>vista(v);
window.A360.estado=()=>ST;
window.A360.cola=()=>COLA.map(x=>({nombre:x.nombre,fecha:(x.r&&x.r.fecha)||x.fecha||null,anio:x.anio||null,constitucion:!!x.constitucion,ruta:x.ruta||(x.ctx&&x.ctx.archivo&&x.ctx.archivo.ruta)||'',tipo:x.tipo,estado:x.estado,lote:!!x.lote,sinArchivo:!!x.sinArchivo,error:x.error||''}));
window.A360.actualizando=()=>ACM?{trab:!!ACM.trab,fin:ACM.fin?ACM.fin.titulo:null}:null;
window.A360.despliegue=()=>DESP?{fase:DESP.fase,revisar:DESP.revisar,motivo:DESP.motivo||null}:null;
arrancar();
})();
