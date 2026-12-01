# Brief: Cómo se conecta SpecBox (SpecBox Cloud, página pública, modo Inform)

## Producto y contexto real

SpecBox Cloud es el panel web de SpecBox. Esta página es pública: explica a quien va a conectar su ordenador cómo viaja su identidad hasta el tablero, sin pedirle que copie ningún token.

## Quién la usa y para qué

Una persona que desarrolla y va a conectar su editor o su terminal por primera vez, o alguien de seguridad que revisa cómo se identifica cada dispositivo.

Preguntas que la pantalla tiene que contestar:

- ¿Qué pasa cuando inicio sesión desde mi ordenador?
- ¿Dónde se guarda el token y cuánto dura?
- ¿Qué formas hay de conectarse?

## Qué enseña la pantalla

Una entrada corta, los cuatro pasos numerados (dispositivo, token en el almacén seguro, servidor remoto y tablero) y las dos formas de conectarse. Enlace a la versión en inglés.

## Datos reales de la pantalla

Estos son los datos con cifras que la pantalla enseña, tal como están en su fuente. Una cifra que no esté aquí no sale del brief.

- 1. Tu dispositivo
- 2. Token en el almacén seguro
- 3. Servidor remoto
- 4. Tu board

## Restricciones

- Una sola página, que se lee bien a 1440 px y a 390 px de ancho.
- Los nombres de personas son ficticios y los datos son públicos o de demostración.

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- SpecBox
- English

**Cómo se conecta SpecBox**

- El servidor remoto de SpecBox solo habla con quien se identifica. Tu identidad viaja en un token que nadie tiene que ver ni copiar: lo obtiene tu dispositivo al iniciar sesión con GitHub, lo guarda el sistema y se renueva solo.

**Los cuatro pasos**

**1. Tu dispositivo**

- Un dispositivo es un ordenador y un cliente MCP (Claude Code, Cursor…). Lo conectas iniciando sesión con GitHub desde la extensión de VSCode o desde la terminal.

**2. Token en el almacén seguro**

- El token queda en el almacén seguro del sistema (Llavero en macOS, almacén de credenciales en Windows, Secret Service en Linux). Caduca a los 90 días y el dispositivo lo renueva solo 14 días antes. Como mucho cinco dispositivos por cuenta; uno sin uso durante 60 días se desconecta solo.

**3. Servidor remoto**

- Cada conexión al servidor lleva el token. Con él, el servidor sabe quién eres durante toda la sesión; sin un token válido, rechaza la conexión.

**4. Tu board**

- El servidor solo te enseña los proyectos y el board de los que eres miembro. Lo de otras personas y organizaciones no existe para ti.

**Las dos formas de conectarte**

**Extensión de VSCode**

- Ejecuta SpecBox: Iniciar sesión con GitHub desde la paleta de comandos. La extensión guarda el token, configura Claude Code y enseña en la barra de estado con qué cuenta estás conectado y cuándo caduca.

**Terminal**

- Ejecuta npx specbox login. Te mostrará un código; confírmalo en el navegador con tu cuenta de GitHub y el comando guarda el token y configura Claude Code por ti.

**«La conexión desde este dispositivo ha terminado»**

- Tu token caducó o fue revocado (por ti, por el administrador de tu organización o por seguridad). Vuelve a conectar el dispositivo con una de las dos formas de arriba: no hace falta pedir ni pegar ningún token.

**Gestionar tus dispositivos**

- En el panel, Perfil → Dispositivos conectados enseña cada dispositivo con su último uso y su caducidad, y te deja renombrarlo o desconectarlo; avisa cuando a alguno le quedan menos de 14 días y dice qué hacer. Para clientes que no saben iniciar sesión, Avanzado crea un token manual con la configuración exacta para cada cliente.
- Nunca pegues un token en un chat ni se lo pases a una tool: si alguien te lo pide, no es SpecBox.

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Los pasos dicen qué pasa al iniciar sesión, del dispositivo al tablero | «¿Qué pasa cuando inicio sesión desde mi ordenador?» |
| C-02 | 2 | pregunta 2 | sí | Se dice dónde se guarda el token y cuánto dura, con la cifra del brief o un [DATO REAL] | «¿Dónde se guarda el token y cuánto dura?» |
| C-03 | 2 | pregunta 3 | sí | Se ven las dos formas de conectarse | «¿Qué formas hay de conectarse?» |
| C-04 | 2 | pieza | no | Una entrada corta va antes de los pasos | «Una entrada corta» |
| C-05 | 2 | pieza | no | Los cuatro pasos van numerados y en orden: dispositivo, token en el almacén seguro, servidor remoto y tablero | «los cuatro pasos numerados» |
| C-06 | 1 | pieza | no | Hay un enlace a la versión en inglés | «Enlace a la versión en inglés.» |
| C-07 | 1 | restricción | sí | La página no pide copiar ningún token | «sin pedirle que copie ningún token» |
