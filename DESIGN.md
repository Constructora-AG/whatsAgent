---
name: AG Constructora · Agentes IA de WhatsApp
source: logo de AG Constructora (lima + gris) y sitio agconstructora.com
colors:
  brand: "#6F7508"        # oliva (del lima del logo): acción principal, selección, enlaces (4,9:1 sobre blanco)
  brand-dark: "#5C6106"   # hover / texto oliva sobre tinte
  lime: "#CAD30E"         # lima del logo: solo acentos y superficies, nunca texto sobre blanco
  brand-tint: "#EFF2C4"   # fondo de selección, chips, ítem activo
  carbon: "#1C1F1D"       # texto principal (foreground)
  muted-text: "#5E625B"   # texto secundario
  logo-gray: "#717070"    # gris del logo; serie secundaria #6A6969
  border: "#DFE0DA"
  input-border: "#C8CAC2"
  surface: "#FFFFFF"
  background: "#F6F6F3"
  success: "#16A34A"
  danger: "#DC2626"
typography:
  family: "Jost (next/font, variable --font-brand)"
  weights: [400, 500, 600, 700]
radius:
  base: 12px
  control: pill
---

# Sistema visual

Heredado de la app de 2020Home con la paleta de AG. La estructura (navegación en dos niveles, tarjetas de radio 28 px sin borde, botones en píldora, formularios, estados) no cambió; solo colores, tipografía, logo y la pantalla de acceso.

**Estrategia de color: contenida.** Fondo blanco/grafito muy claro, texto carbón, un solo acento: el oliva/lima de AG. El verde #16A34A queda solo para estados (en línea, conectado).

**Escalas heredadas.** En `globals.css` la escala `emerald-*` es la del oliva/lima (400 = lima del logo #CAD30E, 500 = oliva #6F7508) y los grises `gray/zinc/slate/neutral` son grafito. Código nuevo: usar tokens (`bg-primary`, `text-foreground`, `text-muted-foreground`, `border-border`), no hex sueltos.

**Acceso (login, olvidé y restablecer contraseña).** `AuthShell`: campo grafito #2A2D2B a sangre; volumen blanco con el techo a dos aguas del logo (cumbrera al centro, aleros a 0,45·r) y, desde xl, un anexo lima a la izquierda (la «a»). El logo completo va bajo el techo. A la derecha, titular en blanco y `LoginFeed` con conversaciones de ejemplo de vivienda.

**Íconos de plantilla de agente.** Asesor comercial = edificio, Servicio al cliente = diadema, Desde cero = lápiz (`src/lib/ai-agent-icons.ts`).

**Gráficas.** Series: oliva de marca, carbón #1C1F1D y gris #6A6969 (punteada la de menor peso).

**Móvil.** Toda rejilla de varias columnas lleva `grid-cols-1 [&>*]:min-w-0`.
