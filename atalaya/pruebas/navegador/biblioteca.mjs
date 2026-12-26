// Atalaya · Biblioteca de documentos (servidor real, datos inventados): convierte cada documento una sola vez, entero y sin IA; lo
// que no cambia no se vuelve a abrir; una versión nueva conserva la anterior; confirmar o cambiar el tipo; aislamiento, límites,
// copia de datos, borrado y 390 px. Uso: node pruebas/navegador/biblioteca.mjs (BIB_CAPTURAS=<carpeta>)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';
const DEST = process.env.BIB_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const igual = (a, b, m) => afirmar(JSON.stringify(a) === JSON.stringify(b), `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
const b64 = (b) => Buffer.from(b).toString('base64'), PDF = 'application/pdf', larga = Array.from({ length: 65 }, (_, i) => [`PAGINA MARCA ${i + 1}`, ...RELLENO]); larga[0].unshift('ESCRITURA DE COMPRAVENTA DE PARTICIPACIONES SOCIALES. ANTE MI, NOTARIO, COMPARECEN Y OTORGAN. PROTOCOLO 10');
const C = { 'Alfa SL/5433 Alfa.pdf': { b64: b64(pdfTexto(larga)), type: PDF }, 'Alfa SL/11.- CONSTITUCION ALFA.pdf': { b64: b64(pdfEscaneado(4)), type: PDF }, 'Alfa SL/copia.pdf': { b64: b64(pdfEscaneado(4)), type: PDF }, 'Contabilidad/Ventas 2025.csv': { b64: b64('Cliente;Importe;Mes\nUno;10;1\nDos;20;2\nTres;30;3\n'), type: 'text/csv' }, 'Análisis/Informe de situación.txt': { b64: b64('Texto de trabajo ficticio '.repeat(20)), type: 'text/plain' }, 'Papeles varios.txt': { b64: b64('Un texto cualquiera sin ninguna pista '.repeat(10)), type: 'text/plain' }, 'foto.zip': { b64: b64('x'), type: 'application/zip' } };
const FALSA = () => {
  const est = () => JSON.parse(localStorage.getItem('prueba.carpeta') || '{}'); window.__abiertos = [];
  const fileDe = (r, x) => { const bin = atob(x.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], r.split('/').pop(), { type: x.type }); };
  const dir = (pref, nombre) => ({ kind: 'directory', name: nombre, async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; }, async *values() { const A = est(), v = new Set(); for (const r of Object.keys(A)) { if (!r.startsWith(pref)) continue; const [p0, ...mas] = r.slice(pref.length).split('/'); if (mas.length) { if (!v.has(p0)) { v.add(p0); yield dir(pref + p0 + '/', p0); } } else yield { kind: 'file', name: p0, getFile: async () => fileDe(r, A[r]) }; } } });
  window.showDirectoryPicker = async () => dir('', 'Carpeta Ficticia');
};
const IA = await arrancarIAEscrituras({}), S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, BIBLIOTECA_MAX_MB: '1' }), nav = await abrirNavegador(), T = pasos('Biblioteca de documentos');
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S.url); p.setDefaultTimeout(6000); await ctx.addInitScript(FALSA); await alta(p, 'biblio@example.com', 'consultora');
  const poner = (c) => p.evaluate((x) => localStorage.setItem('prueba.carpeta', JSON.stringify(x)), c), docs = async () => (await (await p.request.get('/api/biblioteca/principal')).json()).docs, por = (D, r) => Object.entries(D).filter(([, d]) => d.ruta.endsWith(r));
  const foto = async (n) => { if (!DEST) return; await p.evaluate(() => document.querySelectorAll('.at-prueba,.tst,.toast').forEach((x) => x.remove())); await espera(200); await p.screenshot({ path: path.join(DEST, n + '.png') }); };
  const abrir = async () => { await p.goto('/portal.html'); await p.waitForFunction(() => window.Atalaya && Atalaya.carpetaEmpresa); await p.evaluate(async () => { await Atalaya.platform.ready; await new Promise((r) => setTimeout(r, 900)); document.querySelectorAll('.pa-back').forEach((x) => x.remove()); Atalaya.carpetaEmpresa.panel('principal'); }); await p.waitForSelector('#ceLocal'); };
  const alDia = async () => { await p.click('#bibPoner'); await p.waitForFunction(() => /ya estaban/.test(document.querySelector('#bibMsg').textContent), null, { timeout: 40000 }); return p.textContent('#bibMsg'); };

  await T.paso('convierte cada documento entero, dice qué es, separa lo escaneado y no gasta IA', async () => {
    await p.goto('/portal.html'); await poner(C); await abrir(); igual(await p.locator('#ceBiblioteca').count(), 0, 'sin carpeta no se ofrece'); await p.click('#ceLocal'); await p.click('#ceBiblioteca'); await p.waitForSelector('#bibPanel');
    afirmar(/5 documentos convertidos · 0 ya estaban/.test(await alDia()), await p.textContent('#bibMsg')); const D = await docs(); igual(Object.keys(D).length, 5, 'la copia no se duplica');
    const [id, e] = por(D, '5433 Alfa.pdf')[0]; igual([e.tipo, e.seguro, e.por, e.paginas, e.sin_texto.length], ['transmision', true, 'contenido', 65, 0], 'por dentro, y todas sus páginas'); const x = await (await p.request.get(`/api/biblioteca/principal/${id}/texto?desde=65&hasta=65`)).json(); igual([x.total, x.paginas.length], [65, 1]); afirmar(/PAGINA MARCA 65/.test(x.paginas[0]), 'la última página está');
    const s = Object.values(D).find((d) => d.sin_texto.length); igual([s.sin_texto, s.paginas], [[1, 2, 3, 4], 4], 'escaneado'); igual(por(D, 'Ventas 2025.csv')[0][1].sin_texto, []); igual(por(D, 'situación.txt')[0][1].origen, 'trabajo'); igual(por(D, 'varios.txt')[0][1].tipo, 'sin_identificar'); igual(IA.peticiones.length, 0, 'consultas de IA'); await foto('1-biblioteca');
  });
  await T.paso('confirmar o cambiar el tipo queda guardado', async () => {
    const [id] = por(await docs(), 'varios.txt')[0]; await p.selectOption(`[data-tipo="${id}"]`, 'contrato'); await p.waitForFunction(() => /Contrato/.test(document.querySelector('#bibMsg').textContent)); const d = (await docs())[id]; igual([d.tipo, d.a_mano, d.seguro], ['contrato', true, true]);
  });
  await T.paso('otra vez: nada se vuelve a abrir; una versión nueva conserva la anterior y lo corregido a mano se respeta', async () => {
    afirmar(/0 documentos convertidos · 5 ya estaban/.test(await alDia()), await p.textContent('#bibMsg')); await poner(Object.assign({}, C, { 'Contabilidad/Ventas 2025.csv': { b64: b64('Cliente;Importe;Mes\nUno;11;1\nDos;22;2\nTres;33;3\n'), type: 'text/csv' } })); await abrir(); await p.click('#ceBiblioteca'); await p.waitForSelector('#bibResumen'); afirmar(/1 documento convertido · 4 ya estaban/.test(await alDia()), await p.textContent('#bibMsg'));
    const D = await docs(), v = por(D, 'Ventas 2025.csv').map(([, d]) => d.actual).sort(); igual(v, [false, true], 'historial'); afirmar(/1 versión anterior guardada/.test(await p.textContent('#bibResumen')), await p.textContent('#bibResumen')); igual(por(D, 'varios.txt')[0][1].tipo, 'contrato'); igual(IA.peticiones.length, 0);
  });
  await T.paso('cada cuenta ve lo suyo; límites, datos no válidos, copia y borrado', async () => {
    const o = await nuevaPagina(nav, S.url); await alta(o.pagina, 'otra-biblio@example.com', 'consultora'); const q = o.pagina.request; igual((await (await q.get('/api/biblioteca/principal')).json()).docs, {}); const [id] = por(await docs(), '5433 Alfa.pdf')[0]; igual((await q.get(`/api/biblioteca/principal/${id}/texto`)).status(), 404); igual((await q.get('/api/biblioteca/ajena')).status(), 403);
    const f = { ruta: 'x.txt', tipo: 'otro' }; igual((await q.put('/api/biblioteca/principal/documento1', { data: { ficha: f } })).status(), 400, 'sin texto'); igual((await q.put('/api/biblioteca/principal/documento1', { data: { ficha: f, paginas: [1] } })).status(), 400); igual((await q.put('/api/biblioteca/principal/documento1', { data: { ficha: f, paginas: ['a'.repeat(1100000)] } })).status(), 413, 'límite'); await o.ctx.close();
    igual(Object.keys((await (await p.request.get('/api/mapa/principal/copia')).json()).biblioteca).length, 6, 'copia de datos'); igual((await p.request.get('/api/data/biblio')).ok(), false, 'no se lee por otra puerta');
  });
  await T.paso('390 px: la biblioteca no se desborda', async () => { await p.setViewportSize({ width: 390, height: 844 }); await espera(200); igual(await p.evaluate(() => { const c = document.querySelector('#bibPanel'); return c.scrollWidth <= c.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }), true); await foto('2-movil'); });
  await T.paso('borrar la empresa borra su biblioteca; sin errores de consola', async () => { igual(await p.evaluate(async () => (await Atalaya.platform.api('/mapa/principal', { method: 'DELETE' })).ok), true); igual(await docs(), {}); afirmar(!errores.length, errores.join('\n')); });
} finally { await nav.close(); await S.parar(); await IA.cerrar(); }
T.fin();
