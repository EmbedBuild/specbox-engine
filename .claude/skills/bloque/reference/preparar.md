# /bloque · Preparar el bloque: Pasos 1 a 4

> Referencia de `/bloque` (US-178 · UC-17801). Se lee al preparar `bloque.json`.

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
  "pantallas": [{ "nombre": "Reparto", "donde": "doc/design/reparto/reparto.html", "casos": ["UC-1401"] }]
}
```

`idioma` es el de la persona que aprueba («es» o «en»). `idioma`, `epica`, `fuera`, `pantallas` y `limite_semana` son opcionales.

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

## Qué cubre el sí

Pide lo justo. Lo normal es subir ramas, abrir PR y fusionarlas (`push_branches`, `open_prs`, `merge_prs`). Con un entorno de pruebas,
y solo si el bloque lo necesita, publicar en él (`deploy_test`) y rehacer sus datos de ejemplo (`reset_test_data`). Cualquier otro
permiso se rechaza.

`limite_semana` es el tanto por ciento de la semana de uso a partir del que no arranca ningún caso más: 90 si no se dice otra cosa.

## Las pantallas

Las que tienen dibujo van con dónde verlo. La orden avisa de un caso con pantalla y sin dibujo: hazlo antes con `/plan`, o deja que la
página lo diga.
