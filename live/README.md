# JUNGLE Race Live

Esta rama añade un modo independiente de evento. El cliente Next y el servidor Socket.IO previos se mantienen para comparación. Las nuevas funciones requieren iniciar Race Live desde la raíz. No mezclar sus URL ni sus resultados con los de Firebase.

## Ensayo en Windows

Node 24. No requiere npm install. Desde PowerShell en la raíz del repositorio:

```powershell
npm.cmd test
$env:ADMIN_KEY = [guid]::NewGuid().ToString('N')
$env:ADMIN_KEY
$env:REHEARSAL = '1'
npm.cmd start
```

Guardar la clave en privado. Abrir http://localhost:4080/admin en dirección. En los otros equipos usar la IP LAN del notebook y puerto 4080. Pantalla en /race-screen, animación en /host y tablets en /participant. Red privada dedicada y equipos de confianza, sin aislamiento entre clientes. El servidor local usa HTTP. Para redes compartidas usar HTTPS mediante un proxy, limitar el acceso y proteger el disco. No exponer el puerto directamente a Internet.

1. Revisar el editor JSON antes de repartir los PIN. Aplicar renueva credenciales. Hay dos casos de muestra, una ronda por caso y entre 2 y 24 equipos. Conservar la estructura de las preguntas. Los puntos por alternativa son enteros de 0 a 100. Cambiar marca, color hexadecimal, nombres, roles, premio y porcentajes pole y drs. Para logo y película copiar archivos a .race-live/media y usar /media/logo.png y /media/intro.mp4. El video se reproduce silenciado.
2. Una tablet por equipo. Repartir los roles rotativos por asiento. Si se cierra la pestaña liberar la tablet en dirección y volver a ingresar. El borrador está en el navegador del mismo dispositivo. Verificar conexión LED y equipos, probar video y audio antes del show.
3. F6 inicia, F7 pausa o reanuda, F8 cierra, F9 revela y F10 prepara el siguiente sector. Asignables como teclas en Stream Deck con el administrador enfocado. Hold congela la vista LED, no el servidor. Volver cambia escena, no revierte puntos. Replay no recalcula. El intervalo de consulta es de un segundo.
4. Verificar la estrategia antes de contestar. Base de 1000 puntos proporcional a la suma máxima. Pole para los perfectos más rápidos, incluidos empates. DRS desde la segunda ronda para perfectos rezagados sin pole. Blando premia rapidez y precisión, duro compensa la penalización de 50 que deja una base inferior a 700 en la siguiente ronda. Sin recepción a tiempo se asigna cero. Un ajuste manual modifica el total y registra el motivo.
5. Exportar CSV y guardar el registro JSON en privado. Los archivos de estado contienen sesiones y PIN. Para recuperar, reiniciar el mismo comando desde la misma carpeta, sin borrar .race-live. El reloj sigue durante una caída. Archivar y reiniciar conserva la configuración y genera nuevos PIN. Respaldar el directorio en almacenamiento privado.
6. Para evento detener con Ctrl+C, ejecutar `$env:REHEARSAL='0'` y arrancar otra vez. Los datos de ensayo y evento están separados. Repetir la configuración en evento y verificar que no aparezca ENSAYO.

## Integraciones opcionales

- Radio manual con síntesis del navegador si hay voz instalada y permisos. Para sugerencias generativas instalar un modelo local en Ollama y definir RADIO_MODEL con su nombre antes de iniciar. El operador revisa el texto antes de enviarlo. Sin modelo permanece disponible el modo manual.
- Definir DEVICE_KEY distinta de ADMIN_KEY para un pulsador. Consultar POST /api con Content-Type application/json y cuerpo {"op":"state"}. Al completar el desafío enviar {"op":"pit","key":"CLAVE_DEL_DISPOSITIVO","id":0,"round":"UUID_OBTENIDO"}. El id comienza en cero. Un bono de 50 por equipo y ronda activa. No registrar la clave en Git. Validar con el dispositivo físico antes de usar.
- Un solo proceso Node con disco persistente. Esta versión no sincroniza con la nube ni importa campeonatos anteriores. No ejecutarla como función efímera.

## Alcance de las pruebas

npm test llama al manejador de solicitudes con diez equipos, reimporta el módulo desde disco y verifica cierre, duplicados y modo evento. No mide WiFi, audio, compatibilidad táctil ni rendimiento gráfico. Ensayar con los equipos reales, incluyendo desconexión durante el envío, rechazo tardío, reinicio y corrección manual antes de entregar premios.
