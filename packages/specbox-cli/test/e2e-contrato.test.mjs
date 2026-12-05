// UC-14804 AC-03 — la prueba de contrato (`e2e/specbox/contrato.mjs`): la respuesta real de la API y
// la base locales tiene la forma de la simulación que usa el cliente; una simulación con otra forma
// hace fallar la prueba. Sin navegador: corre en el CI local. (La misma comprobación dentro de
// Playwright, en e2e-afectadas.test.mjs.)
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { comprobarContrato, diferencias, forma } from "../../../templates/e2e/specbox/contrato.mjs";
import { crearServidor } from "./fixtures/e2e-proyecto/app/servidor.mjs";
import { pedidos, pedidosConOtraForma } from "./fixtures/e2e-proyecto/app/e2e/simulaciones.mjs";

async function conApiLocal(fn) {
  const dir = mkdtempSync(join(tmpdir(), "specbox-contrato-"));
  const servidor = crearServidor({ base: join(dir, "base.json") });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${servidor.address().port}`;
  try {
    return await fn(url);
  } finally {
    await new Promise((ok) => servidor.close(ok));
    rmSync(dir, { recursive: true, force: true });
  }
}

test("AC-03: la respuesta de la API y la base locales casa con la simulación; con otra forma, la prueba falla", async () => {
  await conApiLocal(async (url) => {
    await fetch(`${url}/api/pedidos`, { method: "POST", body: JSON.stringify({ nombre: "e2e-contrato" }) });
    const real = await (await fetch(`${url}/api/pedidos?nombre=e2e-contrato`)).json();
    assert.equal(real.length, 1, "la base local guarda el pedido");
    assert.deepEqual(comprobarContrato({ nombre: "GET /api/pedidos", real, simulada: pedidos }), { ok: true, diferencias: [] });
    assert.throws(
      () => comprobarContrato({ nombre: "GET /api/pedidos", real, simulada: pedidosConOtraForma }),
      (e) => {
        assert.match(e.message, /El contrato de GET \/api\/pedidos no casa con su simulación \(2\)/);
        assert.deepEqual(e.diferencias, [
          { ruta: "$[].total", motivo: "la API da número y la simulación texto" },
          { ruta: "$[].lineas", motivo: "la API da lista y la simulación objeto" },
        ]);
        return true;
      },
    );
  });
});

test("AC-03: un campo de la simulación que la API no devuelve falla; lo que la API da de más, solo en estricto", () => {
  const real = { id: 1, nombre: "a", extra: true };
  assert.deepEqual(diferencias(forma(real), forma({ id: 2, nombre: "b", total: 3 })), [
    { ruta: "$.total", motivo: "la simulación lo tiene y la API no lo devuelve" },
  ]);
  assert.deepEqual(diferencias(forma(real), forma({ id: 2, nombre: "b" })), []);
  assert.deepEqual(diferencias(forma(real), forma({ id: 2, nombre: "b" }), { estricto: true }), [
    { ruta: "$.extra", motivo: "la API lo devuelve y la simulación no lo tiene" },
  ]);
});

test("AC-03: un null o una lista vacía no deciden el tipo; las listas comparan la forma de sus elementos", () => {
  assert.deepEqual(diferencias(forma({ fecha: null, etiquetas: [] }), forma({ fecha: "2026-12-05", etiquetas: ["a"] })), []);
  assert.deepEqual(diferencias(forma([{ a: 1 }, { a: 2, b: "x" }]), forma([{ b: "y" }])), []);
  assert.deepEqual(diferencias(forma([{ a: 1 }]), forma({ a: 1 })), [{ ruta: "$", motivo: "la API da lista y la simulación objeto" }]);
  assert.deepEqual(diferencias(forma({ n: [1, "2"] }), forma({ n: ["3"] })), []);
});
