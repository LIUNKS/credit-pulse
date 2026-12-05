# Tokens y componentes (v9)
Fuente: `design/mockups/Tokens.dc.html`. Definidos en `web/src/index.css` (`@theme`) -> clases Tailwind (`bg-plugin-acento`, `text-critico`, `font-display`...).

## Fuentes (@fontsource, offline)
| Token | Familia | Uso |
|---|---|---|
| font-sans (default) | Inter 400-700 | cuerpo 13-14px, overline 11px/600 +6% |
| font-display | Space Grotesk 500-700 | cifras grandes (52/30), h1 26, h2 17 |
| font-mono | JetBrains Mono 400/500 | datos, IDs, montos 12-13px |
| font-core / font-core-mono | Arimo / Cousine | solo panel Core Banco Andino, 12px |

## Colores plug-in (`plugin-*`)
| Token | Hex | Uso |
|---|---|---|
| primario / ink2 | #0B1A1E / #13282E | header, titulares / superficies sobre ink |
| acento / acento-hover | #0F766E / #0B5953 | botones, enlaces, v9 |
| acento-claro | #5EEAD4 | texto sobre ink |
| tinte | #E6F4F2 | fondos de apoyo, hover |
| lima | #B6F03C | pulso, paso activo; SOLO sobre ink |
| fondo / panel / borde / input | #F4F6F6 / #FFF / #D9E1E2 / #C3CED0 | pagina / cards / bordes / inputs |
| texto / suave | #0B1A1E / #4B5E63 | texto / secundario |
| ink-linea, sobre-ink, nav | #2A444B, #D5E2E4, #A9BCC0 | cosas sobre header |
| esqueleto, esqueleto2 | #E4EAEB, #EDF1F2 | skeletons |
| grafico1, grafico2 | #B9C7C9, #5E7A80 | series de graficos (v1/aleatorio) |

## Core legado (`core-*`)
fondo #D4D0C8 (chrome), panel #ECE9D8, borde #9C9789, titulo #4B2142 (ciruela), texto #1A1A1A, etiqueta #4A463C, ciruela2 #6B3360 (hover/seleccion), sombra #7E7A6E. Radio 0, sombra `shadow-bevel`.

## Semaforo (+ `-tinte`)
| Nivel | Hex | Tinte | Rango |
|---|---|---|---|
| critico | #B42318 | #FEE4E2 | >=70% |
| alto | #C2540A | #FDEAD7 | 50-69.9% |
| medio | #F2C230 (texto `medio-texto` #3A2A00) | #FEF7C3 | 25-49.9% |
| bajo | #067647 | #DCFAE6 | <25% |
Siempre con texto/flecha, nunca solo color.

## Radios / sombras / espaciado
rounded-sm 4, md 8 (botones/inputs), lg 10, xl 12 (cards), full (chips/pills). shadow-sm, shadow-card (plug-in), shadow-hero (v9), shadow-bevel (core). Espaciado base 4 (escala Tailwind).

## Componentes (`web/src/componentes/`)
- `ui.tsx`: `Card {core?, className}`; `Badge {nivel}` (pill semaforo, hijos opcionales); `Overline`; `SectionTitle`; `Kpi {valor, etiqueta, nivel?, grande?}`; `Boton {variante: primario|secundario|neutro}` (+props button); `Chip {activo}`; tipo `Nivel`.
- `Aviso {mensaje, titulo?, onReintentar?}`: error tarjeta roja con icono (role=alert).
- `Cargando {texto?}`: spinner teal (role=status).
## Assets (`web/public/assets/`)
`logo-creditpulse.svg` (horizontal, wordmark como texto SVG), `logo-creditpulse-icon.svg`, `logo-banco-andino.svg`. Para wordmark HTML usar `font-display` con `Credit<span class="text-plugin-acento-claro">Pulse` sobre ink.
