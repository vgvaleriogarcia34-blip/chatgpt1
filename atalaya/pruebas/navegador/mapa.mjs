// Atalaya · prueba en el navegador del Mapa societario (servidor real + IA simulada)
// Cuenta nueva → mapa vacío → subir una escritura ficticia → propuesta de la IA → aplicar → el mapa enseña la sociedad →
// riesgos y actas → informe en PDF. También la empresa modelo (grupo de ejemplo en el navegador) y que el mapa de una
// cuenta no se ve desde otra. Uso: node pruebas/navegador/mapa.mjs
import path from 'node:path';
import { arrancarServidor, RAIZ } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';

const ESCRITURA = path.join(RAIZ, 'pruebas', 'fixtures', 'escritura-ficticia.pdf');
const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Mapa societario');
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'mapa-flujo@example.com', 'mapa');

  await T.paso('el mapa de una empresa nueva empieza vacío', async () => {
    await p.goto('/mapa.html');
    await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    afirmar(await p.isVisible('#vacioSubir'), 'falta «Subir escrituras»');
    afirmar((await p.textContent('#credTxt')).includes('IA'), 'falta el contador de IA');
  });

  await T.paso('subir una escritura ficticia y ver la propuesta de la IA', async () => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles(ESCRITURA);
    // La escritura entra en la cola: se ve la estimación de IA, se empieza a leer y se revisa la propuesta
    await p.waitForSelector('#dlgCola[open] #colaEmpezar', { timeout: 30000 });
    await p.click('#colaEmpezar');
    await p.click('#colaRevisar', { timeout: 30000 });
    await p.getByRole('button', { name: 'Crear la sociedad en el mapa' }).waitFor({ timeout: 30000 });
    const t = await p.textContent('#dlgCola');
    afirmar(t.includes('Clara Fictaria Prueba') && t.includes('60'), 'la propuesta no enseña los socios');
    afirmar(t.includes('Cargo de administrador gratuito'), 'la propuesta no enseña el riesgo');
    const pet = S.ia.peticiones.find((x) => JSON.stringify(x.messages).includes('escritura notarial'));
    afirmar(pet, 'la IA simulada no recibió la escritura');
    afirmar(JSON.stringify(pet.messages).includes('Fictaria Prueba'), 'el texto del PDF no llegó a la IA');
  });

  await T.paso('aprobar la propuesta: el mapa enseña la sociedad', async () => {
    await p.getByRole('button', { name: 'Crear la sociedad en el mapa' }).click();
    await p.waitForSelector('#colaLista .cola-it[data-estado="aplicada"]', { timeout: 15000 });
    await p.click('#dlgCola .cerrar');
    await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 10000 });
    const nodos = await p.locator('#red .nodo').allTextContents();
    afirmar(nodos.some((x) => x.includes('Fictaria')), 'la sociedad no está en el mapa: ' + nodos.join(' | '));
    afirmar(await p.locator('#red .persona').count() >= 2, 'faltan los socios personas');
    const doc = await p.request.get('/api/mapa/principal');
    const d = await doc.json();
    afirmar(Object.keys(d.docs).some((k) => k.startsWith('sociedades/')), 'la sociedad no se guardó en el servidor');
  });

  await T.paso('riesgos y documentación recogen la lectura', async () => {
    await p.click('#tabs [data-v=riesgos]');
    // La IA simulada no cita artículo: con el criterio de los tres textos queda como nota, aparte de los riesgos
    afirmar((await p.textContent('#v-riesgos')).includes('Cargo de administrador gratuito'), 'falta lo leído');
    await p.click('#tabs [data-v=docs]');
    afirmar((await p.textContent('#listaEsc')).includes('escritura-ficticia'), 'falta la escritura registrada');
  });

  await T.paso('acta: preparar, guardar en el registro y abrir la firma', async () => {
    await p.click('#tabs [data-v=actas]');
    await p.locator('#actasCat button', { hasText: 'Preparar acta' }).first().click();
    await p.waitForSelector('#dlg[open] .acta-doc');
    afirmar((await p.textContent('#dlg .acta-doc')).includes('FICTARIA PRUEBA'), 'el acta no lleva la sociedad');
    await p.getByRole('button', { name: 'Guardar en el registro' }).click();
    await p.getByRole('button', { name: '1 · Descargar el PDF para firmar' }).waitFor();
    afirmar((await p.textContent('#dlg')).includes('VALIDE'), 'falta la firma con VALIDE');
    await p.click('#dlgCerrar');
  });

  await T.paso('informe: generar y descargar el PDF', async () => {
    await p.click('#tabs [data-v=inf]');
    await p.locator('#infForm button', { hasText: 'Generar informe' }).click();
    await p.waitForSelector('#dlg[open] .inf .cover');
    afirmar((await p.textContent('#dlg .inf')).includes('a validar'), 'el informe no lleva la advertencia legal');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click('#infDescargar')]);
    afirmar(/\.pdf$/.test(dl.suggestedFilename()), 'la descarga no es un PDF: ' + dl.suggestedFilename());
    const ruta = await dl.path(); afirmar(ruta, 'sin archivo descargado');
  });

  await T.paso('«Actualizar todo» revisa con la IA y propone sin aplicar nada solo', async () => {
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });
    await p.click('#btnActTodo');
    await p.waitForSelector('#dlg[open] .pasos-act li.ok', { timeout: 30000 });
    await p.locator('#dlg button', { hasText: /Cerrar sin cambios|Aplicar lo marcado/ }).first().waitFor({ timeout: 30000 });
    afirmar(S.ia.peticiones.some((x) => JSON.stringify(x.messages).includes('Revisa el mapa societario')), 'no se pidió la revisión a la IA');
    await p.click('#dlgCerrar');
  });

  await T.paso('otra cuenta no ve este mapa', async () => {
    const { pagina: q } = await nuevaPagina(nav, S.url);
    await alta(q, 'mapa-otra@example.com', 'mapa');
    await q.goto('/mapa.html');
    await q.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    afirmar(!(await q.content()).includes('Fictaria'), 'la otra cuenta ve datos ajenos');
  });

  await T.paso('la empresa modelo enseña un grupo de ejemplo sin tocar el servidor', async () => {
    await p.evaluate(() => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify('modelo')); localStorage.setItem('atalaya.empresa.activa', JSON.stringify('modelo')); });
    await p.goto('/mapa.html');
    await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    const t = await p.locator('#red .nodo').allTextContents();
    afirmar(t.some((x) => x.includes('Valdenorte')), 'falta el grupo de ejemplo de la empresa modelo');
    afirmar(await p.isVisible('#avisoEjemplo'), 'falta el aviso de datos de ejemplo');
    afirmar((await p.textContent('#avisoEjemplo')).includes('Todos los datos que se muestran son ficticios'), 'el aviso no dice que los datos son ficticios');
  });

  await T.paso('a 390 px el mapa no tiene desplazamiento horizontal en ninguna pestaña', async () => {
    const { pagina: m, ctx } = await nuevaPagina(nav, S.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await m.request.post('/api/login', { data: { email: 'mapa-flujo@example.com', password: 'contrasena-de-prueba' } });
    await m.goto('/mapa.html'); await m.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    for (const v of ['mapa', 'riesgos', 'supuestos', 'docs', 'cta', 'inm', 'movs', 'trib', 'legal', 'inf', 'actas']) {
      await m.evaluate((x) => window.A360.vista(x), v);
      const [sw, iw] = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      afirmar(sw <= iw, `${v}: ancho ${sw} > ${iw}`);
    }
    await ctx.close();
  });

  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}
T.fin();
