/**
 * El orden de un bloque (UC-17801): quién espera a quién y por dónde partirlo si no cabe en un solo sí. Solo cuentas: ni
 * ficheros ni red. Cada caso es { uc, depende_de: [{ uc, porque }] }.
 */

/** Lo que un caso espera todavía, de su `depende_de`. `hechos`: los UC terminados, también los de fuera del bloque. */
export const pendientes = (caso, hechos) => (hechos.has(caso.uc) ? [] : caso.depende_de.filter((d) => !hechos.has(d.uc)));

/**
 * Los casos que pueden arrancar ya, en su orden: aprobados, sin empezar (los demás llevan `situacion`), sin nada que esperar y con
 * sus accesos. `faltan`: Map(uc → sus accesos pendientes), solo con los casos a los que les falta alguno.
 */
export const casosListos = (casos, hechos, faltan) =>
  casos.filter((c) => c.aprobado && !c.situacion && !pendientes(c, hechos).length && !faltan.has(c.uc));

/** Quiénes esperarían si cada caso se para: los que dependen de él, directamente o por otro. Map(uc → Set). */
export function quienesEsperan(casos) {
  const directos = new Map(casos.map(({ uc }) => [uc, casos.filter((c) => c.uc !== uc && c.depende_de.some((d) => d.uc === uc)).map((c) => c.uc)]));
  return new Map(casos.map(({ uc }) => {
    const esperan = new Set(directos.get(uc));
    // Un Set recorre también lo que se le añade por el camino.
    for (const otro of esperan) for (const suyo of directos.get(otro)) esperan.add(suyo);
    return [uc, esperan];
  }));
}

/** Los grupos de casos que se esperan unos a otros: ninguno podría empezar. */
export function circulos(casos) {
  const esperan = quienesEsperan(casos);
  const grupos = casos.map(({ uc }) => casos.map((c) => c.uc).filter((otro) => esperan.get(uc).has(otro) && esperan.get(otro).has(uc)));
  return [...new Map(grupos.filter((grupo) => grupo.length).map((grupo) => [grupo[0], grupo])).values()];
}

/**
 * Por dónde partir un bloque con más de `tope` casos: el corte con menos dependencias entre las dos partes y, a igualdad, el
 * más cercano a la mitad. `corte` es cuántos casos quedan en la primera, y `cruces`, cuántas dependencias hay entre las dos.
 */
export function dondePartir(casos, tope) {
  const puesto = new Map(casos.map((c, i) => [c.uc, i]));
  const lejos = (corte) => Math.abs(corte - casos.length / 2);
  const desde = Math.min(casos.length - tope, tope);
  return Array.from({ length: tope - desde + 1 }, (_, i) => desde + i)
    .map((corte) => ({ corte, cruces: casos.slice(corte).flatMap((c) => c.depende_de).filter((d) => puesto.get(d.uc) < corte).length }))
    .sort((a, b) => a.cruces - b.cruces || lejos(a.corte) - lejos(b.corte))[0];
}
