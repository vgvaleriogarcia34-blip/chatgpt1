// Atalaya · pruebas · utilidades de Playwright (Chromium) contra el servidor de pruebas
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// Errores de consola que no son fallos: los 401 de /api/me en páginas sin sesión (la página comprueba si hay sesión)
const IGNORAR = [/status of 401/];

export async function abrirNavegador() {
  // Sin configuración regional UTF-8, Chromium sin ventana descarta los nombres de archivo con tildes y los llama «download»
  if (!/utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '')) process.env.LANG = 'C.UTF-8';
  const navegador = await chromium.launch();
  return navegador;
}
export async function nuevaPagina(navegador, url, opts = {}) {
  const ctx = await navegador.newContext(Object.assign({ baseURL: url, viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'es-ES' }, opts));
  const pagina = await ctx.newPage();
  const errores = [];
  pagina.on('console', (m) => { if (m.type() === 'error' && !IGNORAR.some((r) => r.test(m.text()))) errores.push(`[${pagina.url()}] ${m.text()}`); });
  pagina.on('pageerror', (e) => errores.push(`[${pagina.url()}] ${e.message}`));
  return { ctx, pagina, errores };
}
export async function alta(pagina, email, plan = 'profesional') {
  const r = await pagina.request.post('/api/register', { data: { email, password: 'contrasena-de-prueba', nombre: 'Persona de prueba', empresa: 'Empresa de prueba', plan } });
  if (!r.ok()) throw new Error('Alta fallida: ' + (await r.text()));
}
export async function entrar(pagina, email, password) {
  const r = await pagina.request.post('/api/login', { data: { email, password } });
  if (!r.ok()) throw new Error('Entrada fallida: ' + (await r.text()));
}
/* Mini marco de pruebas: cada paso con su nombre; al final, resumen y código de salida */
export function pasos(nombre) {
  const fallos = [], hechos = [];
  return {
    async paso(t, fn) {
      try { await fn(); hechos.push(t); console.log('  ok   ' + t); } catch (e) { fallos.push(t); console.log('  FALLO ' + t + '\n        ' + String((e && e.stack) || e).split('\n').slice(0, 4).join('\n        ')); }
    },
    fin() { console.log(`${nombre}: ${hechos.length} pasos bien, ${fallos.length} con fallos`); process.exitCode = fallos.length ? 1 : 0; return !fallos.length; }
  };
}
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export function afirmar(cond, msg) { if (!cond) throw new Error(msg || 'Comprobación fallida'); }
