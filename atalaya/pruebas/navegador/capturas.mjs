// Atalaya · capturas del Mapa societario (escritorio 1440 px y móvil 390 px): la página del producto, el mapa con los datos
// de la demostración, el paso de la propuesta de una escritura y un informe. No es una prueba: deja PNG en la carpeta que
// se le pase. Uso: node pruebas/navegador/capturas.mjs <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, RAIZ, CLAVE_DEMO, CORREO_DEMO } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, espera } from '../util/navegador.mjs';

const DEST = path.resolve(process.argv[2] || 'capturas');
fs.mkdirSync(DEST, { recursive: true });
const S = await arrancarServidor({ DEMO_PLAN: 'grupos' });
const nav = await abrirNavegador();
const TAM = { escritorio: { viewport: { width: 1440, height: 900 } }, movil: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };
const foto = (p, n, completa) => p.screenshot({ path: path.join(DEST, n + '.png'), fullPage: !!completa });
try {
  for (const [k, o] of Object.entries(TAM)) {
    const { pagina: p } = await nuevaPagina(nav, S.url, o);
    await p.goto('/mapa-societario.html'); await p.waitForSelector('#mlPlanes .ml-plan'); await espera(600);
    await foto(p, `portada-${k}`); await foto(p, `portada-${k}-completa`, true);
    // El mapa con la demostración (plan Grupos: Grupo Teralba)
    await entrar(p, CORREO_DEMO, CLAVE_DEMO);
    await p.goto('/mapa.html'); await p.waitForSelector('#red .nodo', { state: 'attached' }); await espera(1500);
    await p.evaluate(() => document.querySelectorAll('.demo-aviso, .banda').forEach((x) => x.remove()));
    await foto(p, `mapa-demo-${k}`);
    await p.click('#tabs [data-v=riesgos]'); await espera(400); await foto(p, `riesgos-demo-${k}`);
    // Propuesta de una escritura (cuenta nueva, IA simulada)
    const { pagina: q } = await nuevaPagina(nav, S.url, o);
    await alta(q, `capturas-${k}@example.com`, 'mapa');
    await q.goto('/mapa.html'); await q.waitForSelector('#vacioSubir');
    await foto(q, `mapa-vacio-${k}`);
    const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#vacioSubir')]);
    await fc.setFiles(path.join(RAIZ, 'pruebas', 'fixtures', 'escritura-ficticia.pdf'));
    await q.waitForSelector('#colaEmpezar', { timeout: 30000 }); await q.click('#colaEmpezar'); await q.click('#colaRevisar', { timeout: 30000 });
    await q.getByRole('button', { name: 'Crear la sociedad en el mapa' }).waitFor({ timeout: 30000 }); await espera(500);
    await foto(q, `propuesta-escritura-${k}`);
    // Informe con los datos de la demostración
    await p.click('#tabs [data-v=inf]');
    await p.locator('#infForm button', { hasText: 'Generar informe' }).click();
    await p.waitForSelector('#dlg[open] .inf .cover'); await espera(800);
    await foto(p, `informe-${k}`);
    await p.context().close(); await q.context().close();
  }
  console.log('Capturas en ' + DEST + ':\n  ' + fs.readdirSync(DEST).filter((f) => f.endsWith('.png')).sort().join('\n  '));
} finally {
  await nav.close(); await S.parar();
}
