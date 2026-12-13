# InmoCapt — Análisis de tráfico, SEO y conversión (sep–dic 2026)

> Fecha del análisis: 7-dic-2026.
> Objetivo: convertir más visitas en usuarios con suscripción.

## Fuentes

| Fuente | Período | Qué contiene |
| --- | --- | --- |
| Umami (PDF «Traffic report») | 8-sep → 7-dic-2026 (90 días) | Visitantes, páginas, entradas/salidas, canales, referentes, entorno, geografía, mapa de horas |
| Search Console, rendimiento | Últimos 3 meses y últimos 16 meses (datos desde 12-feb-2026) | Clics, impresiones, CTR, posición por fecha, consulta, página, país y dispositivo |
| Search Console, cobertura | 14-sep → 4-dic-2026 | Páginas indexadas y no indexadas, con su motivo |
| Código del repo + comprobación en producción | 7-dic-2026 | `index.html`, `sitemap.xml`, `robots.txt`, `vercel.json`, landing, precios, dashboard y redirecciones reales de `inmocapt.com` |

Falta: registros, pruebas, pagos y bajas (base de datos y Stripe), y los **eventos** de Umami. El PDF solo trae páginas, así que el embudo de abajo se calcula con páginas. Ver §7.

---

## 1. Resumen

1. **El tráfico de Google lleva diez meses sin crecer.** Recibe entre 80 y 170 impresiones y entre 3 y 10 clics al mes desde marzo. El aumento que muestra Umami viene del tráfico directo, de las redes sociales y de ChatGPT.
2. **ChatGPT ya trae tantas visitas como Google.** Hubo 33 visitantes con `?utm_source=chatgpt.com` frente a 31 con `google.com` como referente. La web es un SPA cuyo HTML llega vacío, y los rastreadores de los LLM no ejecutan JavaScript, así que ni siquiera la leen.
3. **El dominio da señales contradictorias, y es el problema técnico más grave.** Producción sirve `www.inmocapt.com` y redirige `inmocapt.com` hacia allí con un **307 temporal**. En cambio, el canonical, el sitemap, `og:url` y el JSON-LD dicen que la principal es `inmocapt.com`. Google ha partido la home en dos URLs y nunca ha indexado `/pricing`.
4. **Solo hay una página que pueda posicionar.** Búsquedas con intención de compra se quedan en las páginas 2 y 3 de resultados: «captación de propietarios madrid» tiene 142 impresiones en la posición 18 y «captación de particulares» está en la 24.
5. **El embudo pierde a la gente entre la home y los precios.** Solo el 23 % de quienes ven la home pasa a precios, y el 67 % de quienes ven precios se va desde esa página. En 90 días hubo **2 vueltas desde Stripe Checkout**.
6. **La landing no responde a las dos preguntas que se hace cualquier agente:** si hay datos de su zona y cuánto le cuesta probarlo. Las zonas no aparecen en ningún sitio público, y la prueba gratis sin tarjeta no se menciona hasta la cuarta sección.
7. **Riesgo:** la valoración de 4,8 con 3 reseñas del JSON-LD sale como estrellas en Google, y los testimonios con nombre están en el código desde febrero. Si no son de clientes reales, hay que quitarlos (§5.5).

---

## 2. Calidad de los datos: léelo antes que los números

- **El «+336 % de visitantes» no es crecimiento real.** Umami se integró el 11 de agosto y entró en `main` el 18. El «período anterior» (8-jun → 7-sep) solo tiene unas 3 semanas de datos.
- **Se cuenta tu propio tráfico.** Lo único que se excluye es *Do Not Track*. Hay indicios de tráfico interno: Linux aparece con 40 visitantes (el 16,7 %, una cifra rarísima para agentes inmobiliarios), Capellades con 10, hay entradas directas a `/app/admin/requests`, y el pico del 28 de octubre (9 visitantes, 72 vistas) coincide con el día del merge de equipos.
- **Hay bots que ejecutan JavaScript.** Llegan 48 visitantes desde EE. UU. (el 20,7 %): Boardman/Oregón (AWS), Springfield y Nebraska. Llegan otros 7 desde Falkenstein (Alemania), donde tiene sus centros de datos Hetzner.
- **Estimación:** de los 240 visitantes, entre **150 y 170 son personas reales** que no eres tú. Todos los porcentajes sobre 240 subestiman la conversión real.

---

## 3. Search Console

### 3.1 Tendencia mensual (16 meses, búsqueda web)

| Mes | Clics | Impresiones | CTR | Posición media* |
| --- | ---: | ---: | ---: | ---: |
| feb-26 | 6 | 25 | 24,0 % | 2,3 |
| mar-26 | 3 | 77 | 3,9 % | 14,5 |
| abr-26 | 5 | 65 | 7,7 % | 10,8 |
| may-26 | 6 | 117 | 5,1 % | 9,2 |
| jun-26 | 5 | 96 | 5,2 % | 9,5 |
| jul-26 | 3 | 82 | 3,7 % | 7,7 |
| ago-26 | 10 | 128 | 7,8 % | 6,4 |
| sep-26 | 8 | 173 | 4,6 % | 9,1 |
| oct-26 | 10 | 119 | 8,4 % | 7,4 |
| nov-26 | 6 | 102 | 5,9 % | 7,1 |
| dic-26 (1–5) | 3 | 22 | — | — |
| **Total** | **65** | **1.006** | **6,5 %** | |

\* Media diaria ponderada por impresiones.

En los últimos 3 meses hubo 25 clics y 396 impresiones (CTR del 6,3 %). Es una meseta: la web no gana visibilidad.

### 3.2 Indexación

- **4 páginas indexadas y 5 sin indexar**, y no ha cambiado nada desde septiembre:
  - 3 están como «Página alternativa con etiqueta canónica adecuada».
  - 2 están como «Página con redirección».
- Las únicas URLs que reciben impresiones son estas:

| URL | Clics | Impr. | CTR | Pos. |
| --- | ---: | ---: | ---: | ---: |
| `https://inmocapt.com/` | 44 | 527 | 8,4 % | 11,3 |
| `https://www.inmocapt.com/` | 15 | 498 | 3,0 % | 5,9 |
| `https://inmocapt.com/legal/terminos` | 3 | 97 | 3,1 % | 5,5 |
| `https://www.inmocapt.com/legal/aviso-legal` | 3 | 88 | 3,4 % | 4,7 |
| `https://inmocapt.com/legal/privacidad` | 1 | 56 | 1,8 % | 4,7 |

**`/pricing` no ha aparecido nunca en Google.** Los textos legales reciben más impresiones que la página de precios.

**Lo que devuelve producción hoy:**

| Petición | Respuesta |
| --- | --- |
| `http://inmocapt.com/` | 308 → `https://inmocapt.com/` → **307** → `https://www.inmocapt.com/` (dos saltos, el último temporal) |
| `https://inmocapt.com/pricing` | **307** → `https://www.inmocapt.com/pricing` |
| HTML de `https://www.inmocapt.com/pricing` | `<link rel="canonical" href="https://inmocapt.com/">` (el de la home), `<div id="root"></div>` vacío y el JSON-LD de la home |
| `https://www.inmocapt.com/no-existe-xyz` | **200** con la home (*soft 404*) |
| `sitemap.xml` | URLs sin `www`, **sin `/pricing`**, y los 4 textos legales |

Google recibe tres señales distintas. El canonical dice «la buena es `inmocapt.com`», el servidor dice «`inmocapt.com` es temporalmente `www`», y cada ruta dice en su HTML inicial «soy la home». Por eso divide la home en dos URLs y trata `/pricing` como un duplicado de la home.

### 3.3 Consultas, agrupadas por intención (16 meses)

**Núcleo del negocio (intención de compra). Ninguna ha dado un solo clic:**

| Consulta | Impr. | Pos. |
| --- | ---: | ---: |
| captación de propietarios madrid | 142 | 18,4 |
| captación de particulares (con y sin tilde) | 36 | ~24 |
| contactos directos inmobiliaria | 11 | 7,1 |
| captar inmuebles de particular(es) | 8 | ~48 |
| software para captar particulares | 3 | 31,3 |
| programa de captación de particulares | 2 | 42,5 |
| captar propietarios alquiler vacacional | 2 | 83 |
| captador inmobiliario | 1 | 61 |

**Ruido local:** «inmobiliaria» (15 impresiones, posición 3, 1 clic), «inmobiliaria capellades», «inmobiliaria cerca de mí», «real estate agent near me» y «venta oficinas en la torre de claramunt». Google te relaciona en parte con una inmobiliaria local de la zona de Capellades, no con un software para agentes. Es otro síntoma de que la web tiene muy poco texto que explique qué es.

**Otras marcas:** inmocat, inmoxat, inmoalte, inmoexpertos, inmofact, immocapture, inmorealservices e «info@inmocapitan.es». Son búsquedas de otras marcas y no aportan nada.

**Los clics no vienen de ninguna de estas consultas.** 64 de los 65 clics proceden de consultas que Search Console no desglosa porque cada una tiene poco volumen. Lo más probable es que sean búsquedas de marca («inmocapt»). **Hoy el SEO solo sirve a quien ya te conoce.**

### 3.4 Otros datos

- **Dispositivos:** en ordenador hubo 39 clics y 506 impresiones (posición 11,5); en móvil, 26 clics y 496 impresiones (posición 6,1). Las impresiones se reparten a medias, pero quien acaba usando el producto lo hace desde un portátil (§4).
- **Aparición «Fragmento de reseña»:** 190 impresiones y 6 clics (CTR del 3,2 %). Son las estrellas del JSON-LD, que se muestran en Google y aun así tienen un CTR inferior a la media del sitio.

---

## 4. Umami: comportamiento (90 días)

**Visión general:** 240 visitantes, 342 visitas, 938 vistas, rebote del 52 % y duración media de 2 min 51 s.

### 4.1 De dónde llegan

| Canal | Visitantes | % |
| --- | ---: | ---: |
| Directo | 125 | 49,6 % |
| Búsqueda orgánica | 55 | 21,8 % |
| Redes sociales orgánicas | 48 | 19,0 % |
| LLM | 13 | 5,2 % |
| Referencias | 6 | 2,4 % |
| Anuncios | 5 | 2,0 % |

Principales referentes: google.com (31), accounts.google.com (17, el login con Google), chatgpt.com (12), bing.com (9), facebook (9 entre m. y www.), docai.eu.auth0.com (5), Gmail (3), checkout.stripe.com (2) e instagram.com (2).

- **ChatGPT queda infravalorado.** Umami solo clasifica 13 visitantes como «LLM», pero la URL `/?utm_source=chatgpt.com` registra **33 visitantes**. Es el 14 % del total y alrededor del 20 % de las personas reales. La app de ChatGPT no envía referente, así que el resto cae en «Directo». **ChatGPT ya iguala a Google como fuente de visitas nuevas.**
- **Bing (9) cuenta más de lo que parece.** ChatGPT search se apoya en buena parte en el índice de Bing.
- **Redes sociales (48) es la segunda fuente de personas reales.** Solo unas 11 llegan con referente identificable. El resto vendrá de los navegadores internos de Facebook e Instagram. Sin UTM no se puede saber qué publicaciones o grupos funcionan.
- **Anuncios (5):** la etiqueta de Google Ads (`AW-17965718683`) se carga en `index.html`, pero **no se envía ninguna conversión**. Ver §5.5.

### 4.2 Páginas y embudo aproximado

| Paso (visitantes únicos por página) | Visitantes |
| --- | ---: |
| Total | 240 |
| Home `/` | 180 |
| Precios `/pricing` | 42 |
| Vuelta del login de Auth0 (`/?code=…&state=…`)* | 42 |
| Dashboard `/app/dashboard` | 45 |
| Planes `/app/plans` | 16 |
| Vuelta desde Stripe Checkout (referente) | 2 |

\* Incluye a los usuarios que vuelven a iniciar sesión y a ti. No equivale a registros nuevos.

**Entradas:** `/` 176 (69 %), `/app/dashboard` 36 (usuarios recurrentes) y `/pricing` 11.
**Salidas:** `/` 146 (62 %), `/pricing` 28 y `/app/dashboard` 24.

Qué significan estas cifras:

- **Home → precios: 23 %** (42 de 180). Tres de cada cuatro personas que ven la home no llegan a ver cuánto cuesta.
- **Salida en precios: 67 %** (28 de 42). Es la mayor fuga en proporción. Quien llega a precios ya tiene interés, y aun así se va.
- **Planes → Stripe:** 16 personas abren `/app/plans` y solo 2 vuelven de Stripe en 90 días. No se puede saber si esas 2 son suscripciones o packs de créditos.

### 4.3 Cuándo y desde dónde

- **Horario de oficina.** El pico está el miércoles de 11 a 13 h (17 y 12 visitantes por franja), seguido del jueves a las 10 h y de las mañanas de martes a jueves. El fin de semana casi no hay actividad. Publicaciones, emails y campañas, entre martes y jueves de 9 a 13 h.
- **Dispositivo:** portátil 67 %, móvil 27 % y sobremesa 6 %.
- **Regiones (España):** Cataluña 66 (38,8 %), Madrid 36 (21,2 %), Comunidad Valenciana 16 (9,4 %), Andalucía 8 y Murcia 7.
- **Ciudades:** Madrid 25, Barcelona 18, Valencia 10 y Capellades 10 (probablemente interno).

Madrid es la segunda región por visitas y la consulta con más impresiones, pero ninguna página habla de Madrid.

---

## 5. Por qué pasa: lo que se ve en la web

### 5.1 Dominio y canonical (crítico)

- `packages/web/index.html` declara `canonical`, `og:url` y JSON-LD con `https://inmocapt.com/`, y Vercel tiene `www` como dominio principal con un 307.
- Ese `canonical` es estático y llega en el HTML de **todas** las rutas. `useSEO` lo cambia después con JavaScript, pero el HTML inicial de `/pricing` dice «soy la home».
- `vercel.json` reescribe todo (`/(.*)`) a `index.html`, de modo que cualquier URL inventada devuelve 200.

### 5.2 Un SPA sin HTML por ruta (crítico para los LLM y Bing)

El HTML que se sirve tiene unos 8 KB, con el `<div id="root"></div>` vacío y el mismo `<title>` y `description` en todas las rutas. Google renderiza JavaScript, aunque tarde y no siempre. GPTBot, OAI-SearchBot, PerplexityBot y ClaudeBot no lo ejecutan, y Bing lo hace con limitaciones. **Para ellos, InmoCapt es una página en blanco con un título.** Aun así, ChatGPT te recomienda, seguramente a partir de menciones de terceros o de los fragmentos de Bing. Con contenido legible, recomendaría mejor y más a menudo.

### 5.3 Una sola página con contenido

No hay páginas por zona, ni guías, ni comparativas. Todo el peso SEO recae en la home, que intenta posicionar a la vez para «captación de particulares», para «captación de propietarios madrid» y para todo lo demás. Las búsquedas por ciudad tienen intención de compra, y no existe ninguna página que las responda.

### 5.4 Mensaje de la landing y de precios

- **La prueba gratis no aparece en el hero.** El botón dice «Empezar ahora» y lleva directo a Auth0 sin explicar qué pasará. La oferta («Prueba gratis 7 días · 3 créditos · sin tarjeta») no aparece hasta la cuarta sección.
- **Las zonas no aparecen en ninguna parte pública.** El producto es geográfico: una agente de Valencia no sabe si hay lista de Valencia hasta que se registra. Dentro de la app ya existe «Solicitar nueva lista», pero fuera no hay nada equivalente.
- **Faltan respuestas a las objeciones habituales:** de dónde salen los datos, cada cuánto se actualizan, cuántos inmuebles hay por zona, si es legal llamar a esos particulares (RGPD y el derecho de oposición, que ya gestionas con `no_contactar`) y qué pasa cuando acaba la prueba.
- **Precios explica bien qué es un crédito, pero no lo que vale.** No compara el coste por contacto (Starter ≈ 0,97 €, Pro ≈ 0,69 €, Unlimited ≈ 0,50 €) con lo que deja una sola captación cerrada, que son varios miles de euros de comisión. Sin ese ancla, 69 €/mes parece caro en abstracto.
- **La prueba puede quedarse corta.** Con 3 créditos en 7 días, el agente ve como mucho 3 contactos. No hay **ningún email** entre el de bienvenida y el final de la prueba. `trialExpirationJob` solo hace caducar los créditos. Al terminar, el dashboard muestra un genérico «No tienes un plan activo».

### 5.5 Prueba social, datos estructurados y cumplimiento (riesgo)

- **Los testimonios** de `Landing.tsx` («Jordi Puig, Igualada», «Laura Martín, Barcelona» y «Marc Ferrer, Tarragona») existen desde el commit del 13 de febrero, antes del modelo de planes. El JSON-LD (`AggregateRating` 4,8 / 3 reseñas, añadido el 20 de febrero) los convierte en estrellas en Google. **Si no son de clientes reales:**
  - Las directrices de datos estructurados de Google lo consideran spam, y puede llegar una acción manual que te quite los fragmentos enriquecidos o algo peor.
  - Las reseñas falsas son una práctica desleal según la normativa española de competencia desleal y consumo, reforzada con la directiva Ómnibus.
  - En un sector pequeño y local como el de los agentes de Igualada (al lado de Capellades), alguien puede comprobarlo.
  - Lo mismo vale para la frase «Únete a agentes que ya triplicaron sus captaciones».
- **El JSON-LD tiene el `offers` sin precio.** Google lo exige para `SoftwareApplication`.
- **La etiqueta de Google Ads** se carga antes de cualquier consentimiento, no hay banner de cookies y la política de cookies no la menciona. Además no mide conversiones, así que hoy solo aporta riesgo.

---

## 6. Plan de acción

Ordenado por impacto y esfuerzo. Lo marcado como **P0** son cambios pequeños que desbloquean todo lo demás.

### P0 — esta semana

1. **Unificar el dominio en `inmocapt.com`** (coincide con el código y es la URL que más clics tiene en Search Console).
   - En Vercel, marca `inmocapt.com` como dominio principal y redirige `www` → apex con **308 permanente**.
   - Antes, añade `https://inmocapt.com` en Auth0 (*Allowed Callback/Logout URLs* y *Web Origins*) y revisa las URLs de éxito y cancelación de Stripe.
   - Después, en Search Console, inspecciona `/` y `/pricing` y pide su indexación.
   - Alternativa: dejar `www` y cambiar a `www` todas las URLs del código. Lo único que no sirve es dejarlo como está.
2. **Corregir el canonical estático.** Quita el `<link rel="canonical">` fijo de `index.html` (o sustitúyelo por prerender, ver el punto 12) para que ninguna ruta diga en su HTML inicial que es la home.
3. **Rehacer el sitemap** con `/pricing` y `lastmod`. Envíalo en Search Console y en **Bing Webmaster Tools**, que hoy no está dado de alta y alimenta a ChatGPT.
4. **Limpiar la medición:**
   - Ejecuta `localStorage.setItem("umami.disabled", "1")` en tus navegadores. El tracker de Umami lo respeta.
   - Segmenta los informes por `role = agent` (ya se envía con `identify`).
   - Añade UTM a todo lo que publiques en redes y grupos, por ejemplo `?utm_source=facebook&utm_campaign=grupo-agentes-bcn`.
5. **Testimonios y rating:** si no son reales, quítalos ya, junto con el `aggregateRating` y la frase de «triplicaron». Sustitúyelos por datos verificables: número de inmuebles de particulares activos, zonas y frecuencia de actualización. Añade `price` al `offers` del JSON-LD (Starter 29 €, o `AggregateOffer` de 29 a 149 €).
6. **Google Ads:** o lo quitas, o lo pones detrás de un consentimiento y envías conversiones de registro y de pago. Tal como está no sirve para optimizar campañas.

**Estado de P0 (rama `fix/seo-urgentes`, 7-dic-2026):**

| # | Acción | Estado |
| --- | --- | --- |
| 1 | Dominio principal `inmocapt.com` con 308 | **Pendiente, manual** (Vercel, Auth0 y `FRONTEND_URL` de la API). Comprobado el 13-dic: la API ya acepta `https://inmocapt.com` por CORS, pero Auth0 lo rechaza como callback (403). Hay que añadirlo en Auth0 **antes** de cambiar el dominio en Vercel |
| 2 | Canonical fijo fuera de `index.html`, y 404 con `noindex` para las URLs que no existen | Hecho |
| 3 | Sitemap con `/pricing` y `lastmod` | Hecho. **Pendiente, manual:** enviarlo en Search Console y en Bing Webmaster Tools |
| 4 | Exclusión del tráfico interno | Hecho: las cuentas de administración se excluyen solas (`docs/ANALYTICS.md`). **Pendiente, manual:** UTM en las publicaciones |
| 5 | Testimonios inventados, frase de «triplicaron» y `aggregateRating` | Quitados. `offers` con precio de 29 € |
| 6 | Etiqueta de Google Ads | Quitada (no había campañas) |

### P1 — 2 a 4 semanas: convertir mejor a quien ya llega

7. **Hero con la oferta.** Por ejemplo: «Prueba 7 días gratis · sin tarjeta · 3 contactos incluidos». Cambia el botón a «Probar gratis 7 días» y añade debajo «Sin permanencia. Cancela cuando quieras».
8. **Sección pública «Zonas disponibles».** Usa las listas reales: nombre, inmuebles activos, nuevos esta semana y fecha de la última actualización, servidos por un endpoint público agregado y sin datos personales. Añade un formulario «¿No está tu zona? Avísame» (email + zona) que reutilice `list_requests`. Así captas el contacto aunque su zona no exista todavía, y sabes dónde abrir la siguiente lista.
9. **FAQ en la landing y en precios.** Debe responder:
   - de dónde salen los datos y cada cuánto se actualizan;
   - si es legal contactar a esos particulares (RGPD y derecho de oposición);
   - qué es un crédito;
   - qué pasa al acabar la prueba;
   - cómo se cancela.

   Google ya no muestra resultados enriquecidos de FAQ para webs como esta, pero el texto sirve a Google, a Bing y a los LLM.
10. **Página de precios orientada al valor.**
    - Añade un bloque «¿Qué plan me conviene?» (una zona y pocas llamadas → Starter; dos zonas y prospección diaria → Pro; agencia → Unlimited).
    - Muestra el coste por contacto de cada plan.
    - Añade un ancla de retorno: «una sola captación cerrada paga años de plan».
    - Repite el banner de prueba gratis encima de las tarjetas, no solo al final.
11. **Activar la prueba.** Es donde más se gana por usuario registrado.
    - **Secuencia de emails de prueba,** reutilizando `emailService` y el cron `/api/automation/run-jobs`:
      - D0: tres pasos para empezar.
      - D2: «aún no has revelado ningún contacto» (solo si es así).
      - D5: «te quedan 2 días; has revelado X contactos y han entrado Y inmuebles nuevos en tu zona».
      - D7: «tu prueba ha terminado», con el plan recomendado.
      - D12: email de recuperación.
    - **Pantalla tras la prueba:** cambia «No tienes un plan activo» por un resumen de lo conseguido (contactos revelados, inmuebles nuevos en su lista desde que entró) y un único plan recomendado.
    - **Créditos de la prueba:** valora subir de 3 a unos 10. Decídelo con los datos de §7: cuántos usuarios de prueba agotan los 3 créditos y si convierten más quienes los agotan.

### P2 — 1 a 3 meses: descubribilidad

12. **HTML real para las páginas públicas.**
    - Recomendación: llevar la parte pública (home, precios, zonas, guías y textos legales) a **Astro**, que ya usas en AstroPages, y dejar el SPA de React solo en `/app/*`. El callback de Auth0 pasaría de `/` a `/app/callback`, y en Vercel solo se reescribiría `/app/(.*)`, de modo que el resto de URLs inexistentes darían un 404 real.
    - Mínimo si no quieres migrar todavía: prerenderizar `/` y `/pricing` al compilar, con su `title`, `description`, `canonical` y JSON-LD en el HTML.
13. **Páginas por zona,** con una URL por lista real (`/captacion-particulares/madrid`, `/barcelona`, `/valencia`…).
    - Datos propios de cada zona: anuncios de particulares activos, nuevos por semana, precio medio, barrios y un ejemplo anonimizado.
    - Nada de plantillas vacías, que Google trata como páginas puerta.
    - Empieza por **Madrid**: 142 impresiones en la posición 18 solo con la home.
14. **Contenido para cada intención de búsqueda,** enlazado a las zonas y a la prueba:
    - «Cómo captar inmuebles de particulares» (hoy en la posición 45–51).
    - «¿Es legal llamar a particulares que venden su piso?» (RGPD).
    - «Guion de llamada para captar particulares».
    - «Software de captación de particulares: qué mirar» (hoy en la posición 31–42).
15. **LLM y Bing.** Bing Webmaster Tools + IndexNow, contenido legible sin JavaScript (el punto 12) y, sobre todo, **menciones en terceros**: directorios de software inmobiliario, grupos y foros de agentes, formadores de captación y colaboraciones. Los LLM recomiendan lo que ven citado fuera de tu web.
16. **Redes, con medición.** Ya son la segunda fuente de visitas reales. Con UTM sabrás qué grupos y formatos traen registros, y no solo visitas.

---

## 7. Datos que faltan para cerrar el análisis

Con estos datos se pasa de un embudo estimado a uno real:

1. **Base de datos y Stripe (8-sep → 7-dic):** usuarios nuevos, pruebas iniciadas, pruebas con al menos 1 contacto revelado, pruebas convertidas a pago (y a qué plan), suscripciones activas y bajas.
2. **Eventos de Umami** del mismo período: `landing_cta_click`, `auth_login_start`, `auth_session_start` (por `role`), `pricing_plan_select`, `plan_checkout_start`, `plan_checkout_success`, `property_reveal_success` y `scroll_depth` de la landing y de precios. Los embudos ya están definidos en `docs/ANALYTICS.md`.
3. **Search Console:** la inspección de URL de `/pricing` y de `https://www.inmocapt.com/`, que confirma qué canonical eligió Google.

## 8. Indicadores para el seguimiento mensual

| Indicador | Valor actual | Fuente |
| --- | --- | --- |
| Páginas indexadas | 4 | Search Console, cobertura |
| Impresiones de Google al mes | ~110 | Search Console |
| Consultas sin marca con clic | 1 | Search Console |
| Visitantes desde ChatGPT y otros LLM | ~33 / 90 días | Umami (`utm_source=chatgpt.com` + canal LLM) |
| Home → precios | 23 % | Umami |
| Salida en precios | 67 % | Umami |
| Visitante → registro | ? | Base de datos y Umami (§7) |
| Prueba → pago | ? | Base de datos y Stripe (§7) |
| Pruebas con al menos 1 contacto revelado | ? | Base de datos (§7) |

Cuando el dominio y el canonical estén corregidos (P0), deja pasar 3 o 4 semanas antes de comparar las cifras de Search Console. Google tarda en consolidar las URLs.
