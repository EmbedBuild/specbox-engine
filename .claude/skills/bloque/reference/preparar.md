# /bloque · Preparar el bloque: Pasos 1 a 4

> Referencia de `/bloque` (US-178 · UC-17801 y UC-17802). Se lee al preparar `bloque.json`.

## Un `bloque.json` entero

```json
{
  "formato": 1,
  "bloque": "EP-03",
  "titulo": "El reparto",
  "idioma": "es",
  "epica": "EP-03",
  "que": "Los pedidos se reparten solos entre quienes están de turno, y nadie tiene que llamar por teléfono.",
  "para_quien": "Quien reparte y quien lleva la tienda.",
  "no_se_hace": ["Cobrar al entregar", "El mapa en directo"],
  "hecho_cuando": ["Un pedido llega a quien lo reparte en menos de un minuto", "Quien lleva la tienda ve cuáles nadie ha cogido"],
  "cubre": ["push_branches", "open_prs", "merge_prs"],
  "limite_semana": 90,
  "casos": [
    { "uc": "UC-1401" },
    { "uc": "UC-1402", "depende_de": [{ "uc": "UC-1401", "porque": "Usa la lista de pedidos que crea" }] }
  ],
  "fuera": [{ "uc": "UC-1409", "porque": "Va con los cobros, en el bloque siguiente" }],
  "decisiones": [
    {
      "que": "Qué pasa si nadie coge un pedido",
      "recomendada": "Vuelve a la lista a los 10 minutos y se avisa a la tienda",
      "porque": "Así ningún pedido se queda esperando sin que nadie lo sepa",
      "si_se_cambia": "Es un ajuste: no hay que tocar el código"
    }
  ],
  "accesos": [
    { "id": "github-api", "nombre": "Subir ramas a tienda_api", "clase": "github", "repo": "Acme/tienda_api", "casos": "todos" },
    { "id": "aws", "nombre": "Sesión de AWS de pruebas", "clase": "aws", "perfil": "pruebas", "casos": ["UC-1401"] },
    {
      "id": "apple",
      "nombre": "Cuenta de Apple Developer",
      "clase": "a_mano",
      "como": "https://developer.apple.com/account",
      "casos": ["UC-1402"]
    }
  ],
  "duracion_horas": 8,
  "pantallas": [{ "nombre": "Reparto", "donde": "doc/design/reparto/reparto.html", "casos": ["UC-1401"] }]
}
```

`idioma` es el de la persona que aprueba («es» o «en»). `idioma`, `epica`, `fuera`, `pantallas`, `limite_semana`, `accesos` y
`duracion_horas` son opcionales.

## Qué, para quién, qué no y cuándo está hecho

Sale de los PRD, en dos o tres frases que se entienden sin haberlos leído. En «qué no se hace» va lo que alguien esperaría encontrar
y no está. «Cuándo está hecho» es lo que se podrá comprobar al acabar, no una lista de tareas.

## Las dependencias

**«Va después» no es «depende de».** Pon una dependencia solo si el caso no puede empezar sin que el otro esté cerrado, y di por qué.
El orden de la lista ya dice cuál va primero, también dentro de un mismo repositorio.

Se nota al leer la columna «Si se para, esperan»: si parar un caso deja esperando a casi todos, seguramente sobran dependencias, y
una sola espera pararía el bloque entero. Primero, los casos de los que dependen más.

Una dependencia de un caso de fuera del bloque solo vale si ya está hecho.

## Las decisiones

Van las que la persona podría haber tomado de otra manera, no todas las del plan. Sácalas de los PRD y de las tablas de decisiones y
alternativas de los planes.

- Arriba, lo que nota quien usa el producto. Lo técnico, al final y solo si cuesta cambiarlo.
- «Si se cambia» dice lo que cuesta de verdad: un ajuste, una pantalla, migrar datos.
- Con más de veinte, junta las que son la misma.

Si algo no se puede recomendar (un precio, un compromiso con un cliente, un dato que solo sabe la persona), pregúntalo antes de hacer
la página, todo junto.

## Los accesos

Un acceso es algo que un caso necesita para construirse o probarse y que da la persona: una cuenta, una clave, un permiso, una sesión
abierta o un programa instalado. Se le piden todos con la página, antes de empezar.

Sácalos caso a caso, con su plan delante:

- **Para construirlo:** a qué repositorios sube ramas, qué programas lanza y en qué servicios entra.
- **Para probarlo:** qué cuentas, qué claves y qué entorno usan sus pruebas, y qué permiso tiene que dar alguien.

Cada uno lleva `id` (hasta 64 letras sin tilde, números, puntos y guiones, sin repetir), `nombre` (lo que lee la persona), `clase` y
`casos` (la lista de los que lo necesitan, o `"todos"`). Los demás campos son los de su clase, y uno que no es suyo no vale.

| Clase | Campos | Cuándo se usa |
|---|---|---|
| `llavero` | `servicio`. Opcionales: `cuenta` y `como`, de dónde sale la clave | Una clave guardada en el llavero del sistema. Se mira si está, nunca su valor |
| `variable` | `variable` y `como` | Una variable de entorno que el caso lee |
| `github` | `repo` (`propietario/nombre`). Opcional: `cuenta`, la que tiene que estar activa | Subir ramas a un repositorio |
| `aws` | Opcionales: `perfil` y `dura_horas`, lo que dura la sesión (de 1 a 36; si no se dice, 12) | Una sesión de AWS abierta |
| `claude` | Ninguno | Claude Code con la sesión abierta en la suscripción, no con una clave de API |
| `docker` | Ninguno | Docker en marcha |
| `programa` | `programa` y `como` | Un programa instalado. Se busca, no se lanza: si además pide una sesión, es otro acceso |
| `web` | `url`. Opcional: `como` | Una dirección que tiene que contestar, como la del entorno de pruebas. No dice si una cuenta vale en ella |
| `a_mano` | `como` | Lo que ningún programa puede comprobar: una cuenta en una tienda de aplicaciones, un permiso que da otra persona |

- **`"todos"`, solo si de verdad lo necesitan todos.** Un acceso pendiente no deja arrancar los casos que lo necesitan: con uno de más
  en `"todos"`, no arranca ninguno.
- **`como` es un enlace o una orden** que se le enseña a la persona y nunca se lanza. En las clases que no lo piden, `specbox` ya sabe
  cómo se da el acceso.
- **Nunca el valor de una clave**, en ningún campo. Una dirección con usuario, contraseña o una clave (`?token=…`) no vale.
- **Si no hace falta ninguno**, `"accesos": []`. Sin `accesos`, la página avisa de que el bloque no dice cuáles necesita.

`duracion_horas` es lo que calculas que va a tardar el bloque entero, como mucho 720. Con ella, la página avisa solo de la sesión de
Claude o de AWS que caduca antes de que acabe; sin ella, dice cuándo caduca cada una.

## Qué cubre el sí

Pide lo justo. Lo normal es subir ramas, abrir PR y fusionarlas (`push_branches`, `open_prs`, `merge_prs`). Con un entorno de pruebas,
y solo si el bloque lo necesita, publicar en él (`deploy_test`) y rehacer sus datos de ejemplo (`reset_test_data`). Cualquier otro
permiso se rechaza.

`limite_semana` es el tanto por ciento de la semana de uso a partir del que no arranca ningún caso más: 90 si no se dice otra cosa.

## Las pantallas

Las que tienen dibujo van con dónde verlo. La orden avisa de un caso con pantalla y sin dibujo: hazlo antes con `/plan`, o deja que la
página lo diga.
