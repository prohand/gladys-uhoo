# uHoo

Lleve sus monitores de calidad del aire [uHoo](https://getuhoo.com) a Gladys: temperatura, humedad, CO2, PM2,5, COVT, monóxido de carbono, presión atmosférica, ozono, dióxido de nitrógeno y los índices de virus, moho y gripe de uHoo. La integración los lee en la nube de uHoo, como la integración uHoo de Home Assistant.

## Antes de empezar

La API en la nube de uHoo está reservada a las cuentas **uHoo Premium**. Necesita:

1. la aplicación uHoo, una cuenta y al menos un monitor registrado en ella;
2. una suscripción uHoo Premium;
3. una clave de API: inicie sesión en el [panel web de uHoo](https://premium.getuhoo.com/), haga clic en el icono **Account** abajo a la izquierda, abra **API Key**, introduzca su contraseña y cree la clave.

uHoo no tiene API local: Gladys necesita acceso a Internet para leer los monitores.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **uHoo** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Clave de API de uHoo**: pegue la clave creada en el panel web de uHoo (obligatoria);
- **Intervalo de actualización**: frecuencia de lectura de cada monitor, en segundos (5 minutos por defecto, 1 minuto como mínimo);
- **Umbrales de alerta**: CO2 (1000 ppm), PM2,5 (35 µg/m³), COVT (400 ppb) y monóxido de carbono (9 ppm) por defecto. Controlan los disparadores de escena descritos abajo.

Guarde y haga clic en **Probar la conexión**: el mensaje indica el número de monitores encontrados. El estado de conexión de la integración señala una clave no válida o una nube inaccesible.

## Uso

Abra la pestaña **Descubrimiento**: cada monitor de su cuenta uHoo aparece con su nombre de la aplicación uHoo. Añada los que quiera. Cada monitor tiene doce funciones de solo lectura, con su historial, para sus paneles y escenas. Una medición que el modelo no realiza (el ozono en un uHoo Aura sin ese sensor, por ejemplo) queda vacía.

Los valores son la media de los últimos cinco minutos enviados por el monitor. La temperatura siempre está en grados Celsius, sea cual sea la unidad elegida en la aplicación uHoo.

## Escenas y paneles

**Disparadores de escena**

- **Alerta de calidad del aire**: un contaminante (CO2, PM2,5, COVT o monóxido de carbono) superó su umbral. Filtros: monitor y contaminante. Variables: nombre del monitor, contaminante, valor medido, umbral.
- **Calidad del aire normal de nuevo**: un contaminante en alerta volvió a bajar del 90 % de su umbral (el margen evita una alerta en cada actualización alrededor del umbral). Mismos filtros y variables.
- **Monitor sin conexión**: un monitor no ha enviado ninguna medición a la nube de uHoo en 15 minutos. Variables: nombre del monitor, fecha de la última medición.

Cada evento se emite una vez por cambio, no en cada actualización.

**Acciones de escena**

- **Actualizar las mediciones uHoo**: lee ahora un monitor, o todos si no se elige ninguno. Salidas: número de monitores leídos, número de contaminantes por encima de su umbral.
- **Obtener la calidad del aire**: las últimas mediciones de un monitor (temperatura, humedad, CO2, PM2,5, COVT, monóxido de carbono, índices de virus y de moho), si está en línea, y los contaminantes en alerta, para usarlos en las siguientes acciones (un mensaje, una condición…).

**Widget de panel**

- **Calidad del aire uHoo**: CO2, PM2,5, COVT, temperatura, humedad e índice de virus en directo de un monitor (el primero por defecto, o el elegido en los ajustes del widget), los contaminantes por encima de su umbral, si el monitor está en línea, la antigüedad de la última medición y un botón **Actualizar**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-uhoo/issues).
