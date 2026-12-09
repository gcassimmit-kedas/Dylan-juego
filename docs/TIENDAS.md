# Publicación en App Store y Google Play

Estado a 7 de noviembre de 2026 (versión 1.0.0). Los requisitos de las tiendas cambian cada año: lo marcado como **(comprobar)**
debe verificarse en la documentación oficial justo antes de enviar.

## Ya cumplido en el código

- [x] Sin emojis; iconos SVG profesionales (Lucide + propios con el mismo estilo).
- [x] El juego va empaquetado entero dentro de la app: funciona sin conexión, sin CDN ni recursos externos (regla 4.2 de Apple: no es una web envuelta).
- [x] Sin cuentas, publicidad, analítica ni SDK de terceros. En solitario no sale ningún dato del dispositivo; el modo en línea (opcional) solo trata lo descrito en la sección "Modo en línea".
- [x] Política de privacidad dentro de la app (`privacidad.html`), accesible desde el menú y desde Ajustes.
- [x] Créditos y licencias completas de las librerías (`creditos.html`).
- [x] Pantalla de Ajustes: sonido, calidad gráfica (automática/alta/baja) y temblor de cámara.
- [x] Pausa manual y automática al pasar a segundo plano. En línea no se puede detener a los demás: al salir de la app el soldado se queda quieto y deja de disparar (el servidor lo hace también si deja de recibir al jugador).
- [x] Accesibilidad básica: botones con `aria-label`, foco visible, "reducir movimiento" desactiva el temblor de cámara.
- [x] Áreas seguras (notch, barra de gestos) y diseño de móvil a escritorio.
- [x] Icono (1024 px, sin transparencia para iOS), icono adaptativo de Android (primer plano + fondo) y pantallas de carga en `resources/`.
- [x] Sin permisos del sistema salvo `INTERNET` en Android, usado solo por el modo en línea.
- [x] Identificador permanente: **`com.dylan.shooter2027`** (fijado el 7 de noviembre de 2026; ya no debe cambiarse).
- [x] Proyectos nativos generados y versionados (`android/`, `ios/`) con iconos y pantallas de carga de todos los tamaños.
- [x] Android: SDK objetivo 36, mínimo Android 7 (API 24); teléfonos, tabletas y Chromebooks; pantalla completa inmersiva.
- [x] iOS: iPhone y iPad (iOS 15 o superior), todas las orientaciones, sin barra de estado, `ITSAppUsesNonExemptEncryption = NO`.
- [x] Navegador (PC, Mac, Linux, Chromebook): instalable y jugable sin conexión tras la primera carga (service worker generado al compilar).
- [x] Mandos (Xbox, PlayStation y genéricos) en PC, Android y iPad; se pausa si el mando se desconecta.
- [x] Probado en 13 tamaños de pantalla, de un iPhone SE en horizontal (568×320) a un monitor de 2560×1440.
- [x] Nombre de la app: **Shooter 2027** (decidido el 7 de noviembre de 2026). La app abre directamente el juego; Tres en Raya 3D va incluido como juego extra en "Otros juegos". "Shooter" es una palabra genérica muy usada en las tiendas: acompañarla de un subtítulo descriptivo en la ficha (por ejemplo, "oleadas de robots") para que se encuentre en las búsquedas.

## Decisiones pendientes (del propietario)

1. **Público objetivo.** Si el público incluye menores de 13 años, Google aplica la política de Familias y Apple la categoría Niños, con requisitos extra. Si no se apunta a niños, declararlo así en ambas tiendas.
2. **Responsable y correo de contacto** para la política de privacidad (marcados en naranja en `privacidad.html`).

## Cuentas y herramientas

- Apple Developer Program: unos 99 USD al año. Compilar iOS exige un Mac con Xcode **(comprobar versión mínima)**.
- Google Play Console: pago único de unos 25 USD. Las cuentas personales nuevas deben hacer una prueba cerrada con testers antes de publicar **(comprobar número de testers y días)**.
- Firma: guardar a salvo la clave de subida de Android y los certificados de Apple. Perder la clave de Android complica las actualizaciones.

## Pasos técnicos para generar las apps

Los proyectos nativos ya existen en el repositorio. Cada vez que cambie el juego:

```bash
npm install
npm run build
npx cap sync                   # copia el juego compilado a android/ e ios/
npx cap open android           # Android Studio: Build > Generate Signed App Bundle (.aab)
npx cap open ios               # Xcode (solo en macOS): Product > Archive
```

- Si cambian los iconos o la pantalla de carga: `node scripts/recursos.cjs` y después `npx @capacitor/assets generate --android --ios`.
- Antes de cada envío, subir la versión: `versionCode`/`versionName` en `android/app/build.gradle` y `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION` en Xcode.
- Este entorno no tiene el SDK de Android ni Xcode: los proyectos están generados y configurados, pero **la primera compilación nativa debe hacerse en un equipo con Android Studio y en un Mac con Xcode**.

## Dispositivos no compatibles

PlayStation, Xbox, Nintendo Switch y televisores inteligentes no son posibles con esta tecnología: cada uno exige su propio motor, kits de desarrollo con licencia del fabricante y una certificación aparte.

## Modo en línea (cooperativo)

Con conexión, **Jugar** crea un **servidor público** en el servidor de partidas con un nombre aleatorio ("Halcón Dorado 27"), de hasta **7 jugadores**. **Multijugador** muestra solo la lista de esas partidas en marcha, con cuántos juegan y qué están haciendo; se entra tocando una, aunque estén en plena batalla. El servidor desaparece de la lista cuando se va el último jugador. Sin conexión (o si el servidor no responde en 3,5 s) se juega solo en el dispositivo, como siempre. La pausa detiene la partida si todos los que están en ella la pausan.

**En el Shooter los jugadores no escriben nada**: el nombre es automático (su soldado y un número, como "Coloso 2"), no hay salas creadas por jugadores ni chat. **En Bloques y Brasas se puede escribir un apodo** (desde el 9 de diciembre de 2026) para buscar amigos en la lista de servidores: pasa por `src/shooter/moderation.ts` en el servidor, se ve en la lista y en la partida, y el servidor de Bloques no lo guarda. Eso es contenido generado por usuarios en sentido amplio (norma 1.2 de Apple): por eso el filtro en el servidor, denunciar y bloquear siguen disponibles. Además:

- [x] **Denunciar** la conducta de un jugador desde el menú de la partida. Con 3 denuncias de jugadores distintos (o 2 en servidores con 3 jugadores) se le retira del servidor; con solo 2 jugadores no se puede echar a nadie.
- [x] **Bloquear** a un jugador: solo afecta a lo que se ve en ese dispositivo.
- [x] `src/shooter/moderation.ts` (filtro de palabras) se aplica en el servidor de Bloques a los apodos (política de privacidad actualizada antes del cambio, apartado 4).
- [x] Las denuncias se guardan como máximo 30 días, sin IP ni identidad de quien denuncia (`server/reports.jsonl`).
- [x] **Contador de jugadores** en la esquina del título (`/api/visitas`): cada aparato suma 1 una sola vez (lo recuerda en `localStorage`, clave `shooter.contado`). No se envía ningún identificador; el servidor guarda solo el total (`server/visits.json`) y, contra abusos, recuerda en memoria durante una hora la IP de cada alta (máximo 30 por IP y hora). Sin servidor, el contador no se muestra.
- [ ] **Contacto para quejas** visible en la ficha y en la política (Apple exige poder contactar con el desarrollador): pendiente del correo del responsable.
- [ ] Revisar las denuncias guardadas de forma periódica.

### Servidor

- `npm run start` compila y arranca el servidor (`server/index.ts`, puerto `PORT`, por defecto 8080). También hay `Dockerfile`.
- **En producción debe ir detrás de HTTPS/WSS** (por ejemplo, un proxy con certificado). Las apps nativas no pueden usar `ws://` sin cifrar.
- Las apps nativas no se sirven desde el servidor: hay que compilar con la dirección del servidor, `VITE_SERVER_URL=wss://tu-servidor/ws npm run build`, y después `npx cap sync`.
- Si el servidor no está disponible, el modo en solitario sigue funcionando sin conexión.

### Servidor de partidas en Render

`render.yaml` deja configurado el servicio: imagen del `Dockerfile`, comprobación en `/health` y publicación automática en cada push a la rama. Render pone el HTTPS.

1. Crear cuenta en Render con GitHub y dar acceso al repositorio `Dylan-juego`.
2. New > Blueprint > elegir el repositorio > Apply. Render da una dirección `https://<servicio>.onrender.com`.
3. La web de `dylanj.kedasrd.com` sigue en su alojamiento actual: se compila con `VITE_SERVER_URL=wss://<servicio>.onrender.com/ws npm run build` y se sube `dist/`. Así el juego de la web (y las apps) se conecta a ese servidor.

Plan gratuito: el servidor se duerme tras 15 minutos sin visitas y tarda alrededor de un minuto en despertar; el fichero de denuncias se pierde al reiniciarse (se guardan menos días, nunca más de 30), y **el contador de jugadores vuelve a cero en cada reinicio o publicación**. Para un servidor siempre despierto y denuncias persistentes, plan de pago con disco.

## Compra "Doble potencia" (Google Play)

Producto **consumible** de Google Play `com.dylan.shooter2027.doble`, a **3 €**: x2 de velocidad y x2 de cadencia de disparo durante **25 minutos de juego** (el tiempo solo corre con la partida en marcha). Cada compra suma 25 minutos. Solo en partidas en solitario: con la potencia activa, Jugar empieza sin conexión.

- [x] Regla en la simulación (`BOOST_SECONDS`, `BOOST_MUL` en `src/shooter/sim.ts`) con tests.
- [x] Compra con Google Play Billing mediante `cordova-plugin-purchase` (`src/shooter/compras.ts`, acreditado en `creditos.html`). El botón solo aparece en la app de Android cuando Google confirma que el producto está a la venta; en la web e iOS no aparece. Cada compra se entrega una sola vez y se consume para poder repetirla.
- [x] Indicador "Doble potencia mm:ss" en la partida; los minutos se guardan en el dispositivo (`shooter.potencia`).
- [x] `privacidad.html` y `docs/FICHA.md` actualizadas.
- [ ] El titular adulto abre la cuenta de Google Play Console con perfil de pagos (banco e impuestos).
- [ ] Crear en Play Console > Monetizar > Productos > Productos de compra única el producto `com.dylan.shooter2027.doble` a 3 € y activarlo.
- [ ] Subir la app a Pruebas internas, añadir una cuenta de "tester de licencias" y comprar de prueba en un móvil Android (no se cobra).
- [ ] Opcional, más adelante: comprobar los pagos en el servidor (API de Google Play con una cuenta de servicio, guardada como secreto en Render, nunca en el repositorio) para que la potencia valga también en línea.
- [ ] iOS: sin compras por ahora. Si se añaden, hace falta el producto en App Store Connect y "Restaurar compras".

## Texturas generadas con Higgsfield

- Suelo de Shooter 2027 (`src/shooter/texturas/suelo.jpg`) y diez texturas de Brasas (`public/brasas/texturas/`), 512 px en JPG (unos 800 KB en total). Van empaquetadas: funcionan sin conexión. Si una no carga, el juego usa la dibujada por código.
- [ ] **Comprobar los derechos de uso comercial** en las condiciones del plan de Higgsfield de la cuenta que las generó antes de publicar en las tiendas.

## Formularios de las tiendas (respuestas según el estado actual)

- **Apple, privacidad de la app:** el apodo de Bloques y Brasas es **"Contenido del usuario: otro contenido del usuario"**, usado para "Funcionalidad de la app", **no vinculado a la identidad** y **sin rastreo**. El de Bloques no se guarda en el servidor (efímero); el de Brasas se guarda con la partida. Declararlo en el formulario. La dirección IP se usa solo para mantener la conexión y no se guarda **(comprobar si Apple pide declararla)**. El contador de jugadores es un total anónimo sin identificador ni vínculo con nadie; según la definición de Apple no debería contar como recopilación, pero **conviene revisarlo al rellenar el formulario** (si se declara, sería "Analítica", no vinculada al usuario y sin rastreo).
- **Google, seguridad de los datos:** declarar el apodo de Bloques y Brasas como **"Otro contenido generado por el usuario"**, recopilado (no compartido), para "Funcionalidad de la app", opcional (si no se escribe se usa uno automático); en Bloques se trata de forma efímera. Fuera de eso no recopila datos personales; los datos de la partida se tratan de forma efímera y cifrados en tránsito (WSS). Las denuncias guardan 30 días el nombre automático del jugador denunciado, sin identificar a nadie **(comprobar si Google pide declararlo)**. El contador de jugadores solo suma un total anónimo; si se declara, "Analítica de la aplicación", no compartida, sin identificar al usuario. La compra Doble potencia la procesa Google Play: el juego no recibe datos de pago y lo que guarda (minutos e identificador de la compra) no sale del dispositivo, así que en principio no se declara como "Historial de compras" **(comprobarlo al rellenar el formulario)**.
- **Clasificación por edades:** violencia de fantasía/dibujos contra robots, sin sangre, sin publicidad, con una compra integrada opcional en Android. **Marcar "los usuarios pueden interactuar"** (juegan juntos en línea y en Bloques y Brasas se ven sus apodos; no hay chat). Resultado probable: 9+ en Apple y PEGI 7 en Google, con el aviso de interacción en línea **(se confirma al rellenar el cuestionario)**.
- **Anuncios:** no contiene anuncios. **Compras integradas:** sí en Android (Doble potencia, consumible, 3 €); en iOS no.

## Ficha de la tienda

Textos, capturas y pasos de envío: ver `docs/FICHA.md`. Capturas en los tamaños de cada tienda con `npm run capturas` (servidor en marcha).

### Material que falta

- Política de privacidad en una **URL pública** (las tiendas no aceptan solo la página interna): basta con publicar `dist/privacidad.html`, por ejemplo con GitHub Pages.
- URL de soporte (Apple la exige).
- Capturas: Apple pide capturas de iPhone de 6,9" y de iPad si se publica para iPad **(comprobar tamaños)**; Google, al menos 2 capturas de teléfono e imagen destacada de 1024×500.
- Texto: nombre (máx. 30 caracteres), subtítulo/descripción breve, descripción completa, palabras clave.

## Si cambia el juego en línea

Cualquier dato nuevo (cuentas, chat, compras, estadísticas en el servidor) exige actualizar antes `privacidad.html`, este documento y los formularios de ambas tiendas. Ver `CLAUDE.md`, sección 3.
