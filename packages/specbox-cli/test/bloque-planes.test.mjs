// UC-17801 — apuntar el sí en un plan solo cambia sus celdas «Decisión» y «Motivo»: el resto queda byte a byte.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conLasFilas, tablasDeLimites } from "../lib/bloque-datos.mjs";

const PLAN = [
  "# Plan", "", "#### Casos límite · UC-1401", "",
  "| Caso | Clase | Decisión | Motivo | Escenario |", "|---|:---:|---|---|---|",
  "| Llega «a \\| b» |  Vacíos y límites|Propuesto |   Se guarda   | `x.feature` · uno |",
  "| Fila corta | Navegador | Propuesto |",
  "  | Con sangría | Navegador | Propuesto | Va | |  ", "", "Texto con | barras | sueltas.  ", "",
];

for (const [nombre, salto] of [["Linux y macOS", "\n"], ["Windows", "\r\n"]]) {
  test(`Un plan con los saltos de ${nombre}`, () => {
    const texto = PLAN.join(salto);
    const [{ filas }] = tablasDeLimites(texto);
    assert.equal(filas.length, 3);
    // Aceptar sin tocar el motivo solo cambia la decisión, también en una fila que acaba antes.
    const aceptadas = conLasFilas(texto, filas.map((f) => ({ ...f, decision: "Aceptado" })));
    assert.equal(aceptadas, texto.replaceAll("Propuesto", "Aceptado"));
    // Un motivo nuevo lleva sus barras escapadas, y se lee tal cual.
    const [primera] = filas;
    const cambiada = conLasFilas(texto, [{ ...primera, decision: "Rechazado", motivo: "Ana: «no | ahora no»" }]);
    assert.equal(tablasDeLimites(cambiada)[0].filas[0].motivo, "Ana: «no | ahora no»");
    assert.equal(cambiada.split(salto).filter((l, i) => l !== PLAN[i]).length, 1);
  });
}
