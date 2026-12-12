# Patentes

Juego de palabras online para 2 a 8 personas. Creá una sala, compartí el enlace o el código de cinco caracteres y, cuando estén todos, tocá **Empezar partida**. No hace falta una cuenta. Para recuperar tu lugar después de recargar, usá la misma pestaña. Usá **Salir de la sala** para ceder tu lugar; si se va el anfitrión, lo reemplaza el siguiente jugador.

## Cómo se juega

- El anfitrión elige de 1 a 99 rondas en la sala de espera (10 por defecto). Todos ven la cantidad elegida. No se puede cambiar durante la partida y se conserva para la revancha.
- Cada ronda dura 60 segundos y todos participan a la vez. Cada patente tiene tres letras de la A a la Z, **sin Ñ**, y tres dígitos. Pueden repetirse letras o números.
- Escribí una palabra por vez. Las letras deben aparecer en orden, en posiciones diferentes, aunque no estén juntas. Con **CRT 123** sirven *carta*, *cortina* y *acróbata*, pero no *tractor*.
- El diccionario español admite plurales y verbos conjugados. No distingue mayúsculas, tildes ni diéresis. La Ñ sí se admite en las **palabras** y es distinta de la N. Solo se cuenta una vez cada palabra por persona y por ronda.
- Cuando termina el tiempo, se revelan las respuestas y el puntaje durante 15 segundos. Cada acierto suma los tres dígitos (mínimo un punto); los errores no restan. Si al final hay empate por el primer puesto, solo juegan quienes empataron hasta que haya un ganador.

## Desarrollo

Usá Node.js 24 con npm. Las salas locales viven en memoria mientras dure el proceso. Para probar con dos jugadores, abrí una ventana común y una privada.

```sh
npm ci
npm run dev
```

Abrí [localhost:3000](http://localhost:3000). Para verificar el proyecto:

```sh
npm test
npm run typecheck
npm run build
npm start
```

## Publicar en Vercel

1. Importá el repositorio como proyecto Next.js en Vercel. Usá la raíz del repositorio y la configuración de compilación predeterminada.
2. Conectá una base [Upstash Redis](https://upstash.com/docs/redis/overall/getstarted) desde el Marketplace o configurá `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` como variables privadas **del servidor**. También se reconoce el par `KV_REST_API_URL` y `KV_REST_API_TOKEN`. Usá el token de lectura y escritura, nunca un prefijo `NEXT_PUBLIC_`. Para pruebas locales con Redis podés usar `.env.local`.
3. Desplegá o volvé a desplegar después de configurar las variables. Comprobá que dos navegadores pueden entrar a la misma sala, que ven la misma patente y que ninguno ve las respuestas del otro antes de tiempo.

El servidor valida las acciones, controla el reloj y determina el puntaje. Los clientes sincronizan el estado por HTTP; no se necesitan procesos permanentes ni tareas programadas. En Vercel es obligatorio usar Redis para compartir el estado entre instancias. Cada modificación se escribe de forma atómica y las salas vencen tras dos horas de inactividad. Los jugadores se identifican con una credencial aleatoria por sala y pestaña; el código de invitación no sirve para recuperar la identidad de otro jugador.

## Fuentes

La mecánica de formar palabras con tres letras en orden figura en [Juega Palermo](https://www.juegapalermo.com/producto/patentes/) y [Polibol](https://www.polibol.com.ar/index.php/productos/detalle/26352/350/0/pd/3). Los tiempos, la fórmula de puntos y los desempates corresponden a la adaptación digital propuesta, no a un reglamento histórico verificado.

Las ilustraciones y la interfaz son originales. La chapa se inspira en el [sistema argentino de 1995](https://www.patentesantiguas.com.ar/galeria/chapa_4.php) y en las [referencias fotográficas de License Plate Mania](https://www.licenseplatemania.com/landenpaginas/argentinie.htm). Las fotos de referencia no se distribuyen.

El [diccionario](lib/lexicon/README.md) se basa en RLA-ES 2.9 (`es_AR`, MPL 1.1). Las 501 combinaciones tienen varias soluciones cortas y se sortean sin repetir hasta agotar el conjunto. La compilación no depende de servicios de diccionario ni de descargar datos externos.
