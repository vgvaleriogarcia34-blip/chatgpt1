// Atalaya · pruebas · el histórico de transcripciones va en orden cronológico (sin navegador)
// Por la fecha de la sesión; a igual fecha, por orden de subida. Conversaciones inventadas.
// Uso: node --test pruebas/historico-orden.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargar, json, conversacion, confirmada, escucha } from './util/intervencion-aislada.mjs';

/* ---------- 1) Histórico en orden cronológico ---------- */
function historico(trs) {
  const { ctx, E } = escucha();
  const ST = { transcripciones: [], objetivos: [], sesiones: [] };
  trs.forEach(([nombre, fecha, frase]) => {
    const t = confirmada(E, conversacion([['Elena Prueba', '¿Cómo ha ido el mes con los cobros y la caja?'], ['Julián Ficticio', frase], ['Elena Prueba', '¿Y con el equipo, quién decide las compras?'], ['Julián Ficticio', 'Las compras grandes las sigo decidiendo yo, como siempre.']]), { id: nombre, nombre, fecha });
    ST.transcripciones.push(t);
  });
  const D = ctx.Atalaya.intervDatos;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  ctx.Atalaya.informe = {};
  ctx.Atalaya.interv = {
    informes: {},
    cruce: { clientesDe: (tr) => E.empresaDe(tr), soloEmpresa: (t) => t, estimar: () => ({}), FASE_N: { primera: 'Diagnóstico inicial' } },
    int: { D, $: () => null, esc: (s) => String(s), norm, pl: (n, a, b) => `${n} ${n === 1 ? a : b}`, fCorta: (s) => s || '—', guardar() {}, toast() {}, render() {}, VISTAS: {}, st: () => ST, hoy: () => '2026-01-01', get: () => null, E }
  };
  cargar(ctx, ['js/intervencion/historico.js']);
  return ctx.Atalaya.interv.historico;
}

test('1 · el histórico ordena las sesiones por fecha aunque se suban desordenadas (a igual fecha, por orden de subida)', () => {
  const H = historico([
    ['Sesión de marzo', '2025-03-20', 'Ya cobramos a sesenta días y por fin tenemos la caja ordenada cada lunes.'],
    ['Sesión de enero', '2025-01-10', 'La caja no llega a final de mes y no sabemos cuánto nos deben los clientes.'],
    ['Sesión de febrero (a)', '2025-02-15', 'Hemos empezado a llamar a los clientes que deben más de treinta días.'],
    ['Sesión de febrero (b)', '2025-02-15', 'La póliza la seguimos teniendo dispuesta casi entera todo el mes.']
  ]).calcular();
  assert.deepEqual(json(H.filas.map((f) => f.tr.nombre)), ['Sesión de enero', 'Sesión de febrero (a)', 'Sesión de febrero (b)', 'Sesión de marzo'], 'la secuencia debe ir de la más antigua a la más reciente');
  assert.deepEqual(json(H.filas.map((f) => f.i)), [0, 1, 2, 3], 'el número de cada sesión sigue el orden cronológico');
});
