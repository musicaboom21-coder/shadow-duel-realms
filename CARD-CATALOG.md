# Catálogo de cartas
Las cartas base se administran en `public/card-catalog.json`. Está vacío por defecto. Sube las imágenes a `public/cards/` y añade un objeto por carta al arreglo JSON. Los cambios se publican al completar GitHub Pages.

Ejemplo (sustituye los datos y la imagen por los tuyos):
```json
[
  {
    "id": 1001,
    "name": "Mago del Caos Negro",
    "cardType": "ritual",
    "element": "Oscuridad",
    "race": "Lanzador de conjuros",
    "level": 8,
    "atk": 3000,
    "def": 2500,
    "effect": "",
    "rarity": "Ultra rara",
    "cardCode": "",
    "codePrefix": "JHA1 -",
    "serial": "",
    "edition": "",
    "glyph": "✦",
    "fullCardImage": "/cards/Mago del Caos Negro.jpeg",
    "shopPrice": 100
  }
]
```
Cada id debe ser único y estable. No reutilices un id de otra carta: los decks y permisos usan esos identificadores. El número de cartas que posee cada jugador se calcula a partir de su inventario y deck inicial, no se configura aquí. Configura el deck inicial en administración.

Valores de cardType: normal, effect, fusion, ritual, synchro, xyz, link, pendulum, spell, trap.
Valores de element: Oscuridad, Divinidad, Tierra, Fuego, Luz, Agua, Viento.
Para mágicas y trampas se pueden usar spellSubtype (normal, continuous, quick-play, field, equip, ritual) y trapSubtype (normal, continuous, counter).
La imagen completa se muestra sin estirar. Los datos de información se leen del JSON; no se extraen automáticamente de la imagen. El precio shopPrice es opcional; si es mayor que cero aparece en la tienda.
