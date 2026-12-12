---
name: actualizar
description: >
  Pone SpecBox al día con la última versión publicada (la copia del engine, las skills, la extensión de VSCode,
  la CLI y los hooks, agentes y sensores del proyecto) y enseña el informe de la orden: de qué versión a cuál y
  qué hizo. Pregunta solo si hay hooks que retocaste o ficheros que ya no se publican. Use when the user says
  "actualizar", "actualiza SpecBox", "pon SpecBox al día", "hay una versión nueva de SpecBox", "update SpecBox",
  "upgrade SpecBox", o con --satelites (el orquestador y sus satélites), --todos (todos los proyectos de la
  máquina) o --rama (cada proyecto en su rama con un commit).
context: direct
argument-hint: "[--satelites | --todos] [--rama]"
allowed-tools: Bash(command -v *), Bash(npx -y specbox@latest actualizar*), AskUserQuestion
---

# /actualizar — SpecBox al día con una orden (US-160 · UC-16006)

Esta skill no decide nada: lanza `specbox actualizar` y enseña lo que dice. La orden hace todo el trabajo y escribe
el informe. Tú no rehaces cifras, no resumes el resumen y no añades pasos que la orden no pida.

## Opciones

De `$ARGUMENTS` solo pasan a la orden `--satelites`, `--todos` y `--rama`. Cualquier otra cosa se ignora, y lo dices
en una línea.

- `--satelites`: el orquestador y cada satélite de su configuración multirepo.
- `--todos`: todos los proyectos SpecBox que Claude Code conoce en esta máquina.
- `--rama`: los cambios de cada proyecto quedan en `chore/specbox-<versión>` con un commit. Nunca se sube nada.

`--satelites` y `--todos` no van juntas: si llegan las dos, pregunta cuál.

## Paso 1 — ¿Hay npx?

```bash
command -v npx
```

Si no sale nada, para y di:

> Falta Node.js, que trae `npx`, para actualizar SpecBox. Instálalo desde https://nodejs.org/es/download (la
> versión LTS), abre una terminal nueva y vuelve a lanzar `/actualizar`.

## Paso 2 — Qué cambiaría

Lanza la comprobación dos veces con las mismas opciones: en texto, para enseñarla, y en JSON, para decidir. Ninguna
toca nada.

```bash
npx -y specbox@latest actualizar --comprobar <opciones>
npx -y specbox@latest actualizar --comprobar --json <opciones>
```

- **Enseña el texto tal como sale**, en un bloque de código.
- **Si la orden sale con error** (no sabe la última versión, o ya hay una actualización en marcha), enseña su
  mensaje tal cual y para.
- **Si el JSON trae `hay_cambios: false`**, di «SpecBox ya está al día» y para.

## Paso 3 — Preguntar solo si hace falta

En las `operaciones` del JSON busca:

- **Retocados**: las de `tipo: "conservar"`. Son hooks, agentes o sensores que cambiaste. La orden los deja y pone
  al lado la versión nueva como `.new`.
- **Retirados**: las de `tipo: "ya_no_se_publica"`. SpecBox ya no los publica y nunca los borra.

Con varios proyectos, cada operación lleva su `proyecto`: nombra cada fichero con su proyecto.

**Si no hay ni retocados ni retirados**, no preguntes: pasa al Paso 4.

**Si hay retocados**, pregunta con `AskUserQuestion`. Nombra los ficheros en la pregunta y, si también hay
retirados, añádelos en una línea («Además, ya no se publican: …; SpecBox no los borra»). Las opciones son:

1. «Dejar los míos (Recomendado)»: la orden se lanza sin `--overwrite`.
2. «Sobrescribir todos»: `--overwrite` con todos los nombres, separados por comas.
3. «Elegir»: con 4 retocados o menos, una segunda pregunta `multiSelect` con uno por opción. Con más de 4, pide la
   lista en texto. Lo elegido va en `--overwrite`.

**Si solo hay retirados**, pregunta con `AskUserQuestion` si sigues, con la lista en la pregunta. Las opciones son
«Seguir (Recomendado)», que no borra nada, y «Parar».

Para `--overwrite` usa el `nombre` de cada operación tal como viene, separados por comas
(`--overwrite spec-guard.mjs,agents/specbox-fase.md`). Con varios proyectos, vale para todos los que lo tengan.

## Paso 4 — Actualizar

Di en una línea «Actualizando SpecBox…» y lanza:

```bash
npx -y specbox@latest actualizar <opciones> [--overwrite <nombres>]
```

Puede tardar un par de minutos: mueve la copia del engine e instala la CLI y la extensión.

## Paso 5 — El informe

- **Enseña la salida tal como sale**, en un bloque de código: versiones de antes y de después, skills, hooks,
  proyectos, changelog, la ruta del informe y «Te queda».
- **No la rehagas ni la traduzcas.** Si alguien pide el detalle, la línea «Informe» lleva la ruta del `.md`.
- **Si la orden sale con error**, enseña su salida y su mensaje tal cual. La orden ya dice qué falló y qué hacer.

Después solo puedes añadir una línea: si «Te queda» pide `/reload-skills`, recuerda que es una orden de Claude Code
que lanza la persona.
