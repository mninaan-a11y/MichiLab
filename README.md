# MichiLab Web 2 · Maybis

Versión experimental independiente. No reemplaza ni modifica MichiLab_MEJORADO.

## Abrir en Windows
1. Extrae el ZIP y abre la carpeta MichiLab_Web_2 en VS Code (File > Open Folder).
2. Terminal > New Terminal. Ejecuta: `python -m http.server 8000`
3. Abre http://localhost:8000 en Chrome o Edge. Permite el micrófono.
4. Copia el **contenido** de tu carpeta animaciones de MichiLab_MEJORADO dentro de la carpeta animaciones de esta web. Nombres reconocidos mediante importación: dormido/dormida, atento/atenta, bailarin/bailarina, emocionado/emocionada y feliz. Para carga automática usa dormido.gif, atento.gif, bailarin.gif, emocionado.gif y feliz.gif. Si no quieres copiar, pulsa Importar animaciones y escoge tu carpeta local (la selección no permanece tras recargar).
5. Opcional: copia normal.png y noche.png de tu carpeta fondos. Si no los tienes, se usa el fondo lavanda integrado.
6. Activa micrófono y calibra silencio.

## Reconocimiento
Los cuatro estímulos centrales son silencio (dormida), voz (atenta), música (bailarina), palmada (emocionada). Se utiliza un umbral de ruido, análisis por tramas, cresta, periodicidad y espectro. El modo opcional Maybis Maybis usa reconocimiento de voz del navegador; puede enviar audio a su proveedor, requiere permiso explícito, disponibilidad e Internet según navegador. No es un modelo de voz entrenado propio. La detección de música y voz por rasgos es experimental. No se promete precisión perfecta.

En Validación puedes grabar voz y música varias veces (mínimo recomendado: 3 grabaciones variadas por categoría), el entrenamiento queda local en el navegador. Luego prueba con grabaciones diferentes, personas distintas y canciones nuevas. Para las palmadas deja breves pausas. La validación evalúa por mayoría en ventanas de 5 segundos; para palmada registra la presencia del evento en al menos dos ventanas. No confundas los resultados de entrenamiento con pruebas independientes.

## Laboratorio
Señal PCM normalizada, frecuencia de muestreo real, tramas de 25 ms, salto de 10 ms, energía, RMS, espectro FFT con Hann, centroide, actividad. El espectro mostrado corresponde a la última trama de 2048 muestras. El gráfico RMS muestra el umbral calibrado. Exportación CSV de mediciones y de ensayos. Los gráficos y los resultados no son simulados. No se guarda audio crudo.
 
## Publicar
Los archivos son estáticos. Se pueden alojar en un servidor HTTPS como GitHub Pages, después de añadir las animaciones que quieras compartir. No se ha publicado en esta entrega.
