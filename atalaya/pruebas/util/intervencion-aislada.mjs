// Atalaya · pruebas · utilidades para probar los módulos de la auditoría integral sin navegador
// Carga los archivos de js/intervencion en un contexto aislado (vm), con lo mínimo simulado alrededor. Conversaciones inventadas.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const cargar = (ctx, archivos) => archivos.forEach((f) => vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), ctx, { filename: f }));
export const nuevoCtx = (extra) => { const ctx = Object.assign({ console, setTimeout, clearTimeout }, extra || {}); ctx.window = ctx; vm.createContext(ctx); return ctx; };
// Los objetos del contexto aislado son de otro «realm»: se comparan por su JSON
export const json = (x) => JSON.parse(JSON.stringify(x));
// Una conversación inventada con el consultor (Elena Prueba) y la empresa (Julián Ficticio), con los papeles confirmados
export const conversacion = (turnos) => turnos.map(([h, t]) => `${h}: ${t}`).join('\n');
export const confirmada = (E, texto, o) => { const t = E.nuevaTranscripcion(texto, Object.assign({ consultores: ['Elena Prueba'] }, o || {})); t.rolesConfirmados = true; E.reanalizar(t); return t; };
// Contexto con la escucha (datos.js + escucha.js); «extra» añade lo simulado (Atalaya.ia, Atalaya.platform, claude…)
export function escucha(extra) {
  const ctx = nuevoCtx(extra);
  cargar(ctx, ['js/intervencion/datos.js', 'js/intervencion/escucha.js']);
  return { ctx, E: ctx.Atalaya.intervEscucha };
}
