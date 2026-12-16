# Migrar una feature de Claude Design a Stitch

Feature a feature, y con las demás donde estaban. Son tres pasos: comprobar, migrar y mirar el resultado en
el lienzo de Stitch. También se puede [volver](#volver-a-claude-design-uc-16806).

## 1. Comprobar (UC-16804)

Dice qué pasaría. Solo lee: no cambia ningún fichero ni llama a Stitch.

```bash
node .claude/skills/design-review/scripts/stitch-migrar.mjs --comprobar [--feature <f>] [--texto]
```

Sin `--feature`, salen todas las que tienen `claude-design.json`. Con `--texto`, una línea por pantalla. En
el JSON, de cada feature:

- `pantallas`: cada una con su brief, su dirección, sus verificaciones y sus artboards. En cada artboard y
  en cada estado, `sube` dice si subiría y `motivo`, por qué no. No salen las opciones descartadas.
- `acciones`: qué pasaría con cada cosa. Los documentos y el lienzo de Claude no cambian.
- `avisos`: lo que se queda fuera porque falta un fichero en la carpeta de la feature, o porque una hoja
  entra con `layer()` o `supports()`, o desde otra hoja. **Enséñalos a la persona.** Casi siempre se arreglan
  repitiendo `/design-review import <feature>`.
- `proveedor`: solo cambia a `stitch` si suben todos los artboards que siguen en el lienzo.
- `mensaje`: la feature ya está en Stitch, o no tiene artboards importados y antes hay que importarlos.

Salida 0: aunque haya artboards que no suben. 1: error de uso, de configuración o de registro (`errores`).

## 2. Migrar (UC-16805)

```bash
node .claude/skills/design-review/scripts/stitch-migrar.mjs --feature <f> [--design-md doc/design/DESIGN.md] \
  [--sin-los-que-faltan] [--texto]
```

- Sube cada artboard y cada estado a `screens/{feature}/`, con sus fuentes y sus imágenes, y le pone un marco
  con su título y su ancho. Solo cambia una cosa del HTML: cada `@import` local pasa a `<link>`, porque el
  lienzo de Stitch no carga los relativos.
- En el disco solo escribe `stitch.json`. Las vistas, los documentos y el lienzo de Claude no cambian.
- **La feature pasa a Stitch cuando ha subido todo.** Si algo falla sigue con Claude Design, sale con 1 y
  `no_subidos` dice qué y por qué. Repite **la misma orden**: sube solo lo que falta.
- Si alguien ha cambiado en Stitch algo ya subido, no se pisa: sale en `avisos` y cuenta como migrado.
- Con `--sin-los-que-faltan` migra aunque a un artboard le falte un fichero en el disco. Queda apuntado en
  `sin_subir`; una vez arreglado, la misma orden lo sube. Un estado sin su fichero se nombra, pero no
  impide migrar.
- Ya migrada, la orden dice «ya migrada» y no sube nada, aunque después cambie el lienzo de Claude.
- Salida 0: migrada o ya migrada. 1: error o algo sin subir. 2: falta la herramienta o la sesión.

`stitch.json` guarda en `artboards` el fichero, la posición, el marco y las huellas de cada uno (la del disco
y la de Stitch), y en `pantallas`, cada artboard de 1440 como una pantalla hecha, con
`origen: "claude_design"`. Por eso sirven con ellas `comments` y `corregir`.

Una pantalla migrada conserva sus dos diseños, el de escritorio y el de móvil (`movil`), y `corregir` cambia
cada uno en su fichero. Sus vistas del disco pasan a ser las corregidas; las de antes siguen en `canvas/` y
en el lienzo de Claude. Los estados no se corrigen solos: si el cambio les afecta, dilo a la persona.

## 3. Mirar el lienzo

Abre el enlace de `proyecto.url` y compara cada pantalla con su vista del disco: los textos con su fuente,
las imágenes y los dos anchos. Que lo mire la persona antes de seguir diseñando en Stitch.

## Volver a Claude Design (UC-16806)

```bash
node .claude/skills/design-review/scripts/stitch-migrar.mjs --volver --feature <f> [--texto]
```

`/plan` vuelve a usar su lienzo de Claude. No llama a Stitch, y en el disco solo cambia `stitch.json`: el
proveedor y una línea en `historial`, como en cada migración. **Enseña a la persona** las dos listas:

- `solo_en_stitch`: pantallas hechas con el agente, que el lienzo de Claude no tiene. Siguen en Stitch
  (`fichero`) y en el disco (`vistas`).
- `cambiadas_en_stitch`: vistas del disco que ya no son las del lienzo, casi siempre por un `corregir`. Para
  traer la del lienzo, primero `antes` (borrar la vista) y después `orden`: el import da por buena la que ya
  está.

Si hay un encargo del agente sin recoger, da error: repite ese encargo y después vuelve. Salida 0: devuelta, o
ya estaba en Claude Design. 1: error, sin cambiar nada.

Para migrar otra vez, la orden del paso 2: sube solo lo que haya cambiado en el disco. Si una página ha cambiado
en los dos sitios se queda la de Stitch, y el aviso dice cómo poner la del disco.
