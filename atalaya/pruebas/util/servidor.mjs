// Atalaya · pruebas · arranca el servidor real de Atalaya en un puerto libre, con una base de datos temporal y la API de
// Anthropic simulada. Sin secretos: las contraseñas son de prueba y solo viven en el proceso de la prueba.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { arrancarAnthropicFalso } from './anthropic-falso.mjs';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CLAVE_ADMIN = 'administracion-de-prueba-1';
export const CLAVE_DEMO = 'demostracion-de-prueba-1';
export const CORREO_DEMO = 'demo-pruebas@example.com';

const libre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });

export async function arrancarServidor(extra = {}) {
  const ia = await arrancarAnthropicFalso();
  const puerto = await libre();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-pruebas-'));
  const env = Object.assign({}, process.env, {
    PORT: String(puerto), ATALAYA_DATA: datos, APP_URL: `http://127.0.0.1:${puerto}`,
    ANTHROPIC_API_KEY: 'clave-falsa-de-prueba', ANTHROPIC_BASE_URL: ia.url, ADMIN_PASSWORD: CLAVE_ADMIN,
    DEMO_PASSWORD: CLAVE_DEMO, DEMO_EMAIL: CORREO_DEMO, REGISTROS_HORA: '1000', STRIPE_SECRET_KEY: '', SMTP_HOST: '', HUBSPOT_TOKEN: ''
  }, extra);
  delete env.ANTHROPIC_AUTH_TOKEN;
  let proc, salida = '';
  const url = `http://127.0.0.1:${puerto}`;
  async function lanzar() {
    proc = spawn(process.execPath, ['server.mjs'], { cwd: path.join(RAIZ, 'server'), env, stdio: ['ignore', 'pipe', 'pipe'] });
    proc.stdout.on('data', (d) => { salida += d; }); proc.stderr.on('data', (d) => { salida += d; });
    for (let i = 0; i < 100; i++) {
      try { const r = await fetch(url + '/api/health'); if (r.ok) break; } catch (e) { /* aún arrancando */ }
      if (proc.exitCode != null) throw new Error('El servidor no arranca:\n' + salida);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  // Para el proceso sin perder nada pendiente de guardar (SIGTERM; el servidor guarda al salir) y espera a que termine
  const terminar = async () => { if (proc.exitCode != null) return; const fin = new Promise((r) => proc.once('exit', r)); proc.kill(); await fin; };
  await lanzar();
  return {
    url, ia, datos, salida: () => salida, pid: () => proc.pid,
    // Espera a que el proceso termine por su cuenta (tras una señal enviada desde la prueba); devuelve el código de salida
    esperarSalida: () => (proc.exitCode != null ? Promise.resolve(proc.exitCode) : new Promise((r) => proc.once('exit', (c) => r(c)))),
    // Reinicio con la misma base de datos (para comprobar que algo se guarda de verdad). «entre» (opcional) se ejecuta con el
    // servidor parado, p. ej. para tocar la base temporal como lo haría una versión anterior
    async reiniciar(entre) { await terminar(); if (entre) await entre(); await lanzar(); },
    async parar() { await terminar(); await ia.cerrar(); fs.rmSync(datos, { recursive: true, force: true }); }
  };
}

/* Cliente HTTP con su propia cookie de sesión (una cuenta por cliente) */
export function cliente(url) {
  let cookie = '';
  async function api(ruta, metodo = 'GET', cuerpo, cab = {}) {
    const r = await fetch(url + '/api' + ruta, { method: metodo, headers: Object.assign({ 'Content-Type': 'application/json', Cookie: cookie }, cab), body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    let body = null; try { body = await r.json(); } catch (e) { /* sin cuerpo */ }
    return { status: r.status, body };
  }
  return {
    api,
    alta: (email, plan = 'profesional') => api('/register', 'POST', { email, password: 'contrasena-de-prueba', nombre: 'Persona de prueba', empresa: 'Empresa de prueba', plan }),
    entrar: (email, password) => api('/login', 'POST', { email, password }),
    get cookie() { return cookie; }
  };
}
