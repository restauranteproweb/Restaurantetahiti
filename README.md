# Carta web — Bar-Restaurante Tahití

Carta móvil del Bar-Restaurante Tahití (Almendricos, Lorca): platos por categoría, cantidades, nota por plato y pantalla del pedido para el camarero. Precios por plato visibles, sin total acumulado.

## Cómo funciona
- `data/platos.json` es la base de datos: nombre, categoría, precio, ingredientes, foto, alérgenos, disponibilidad y orden. Lo que no consta va `null` y no se muestra.
- `fotos/` guarda las fotos propias de los platos. Solo los platos con foto llevan botón «Ver imagen».
- `data/cambios.md` registra cada cambio: fecha, quién lo pidió y el mensaje original.
- La web lee `data/platos.json` al abrirse. Actualizar la carta = actualizar ese archivo y publicar; no se toca el diseño.

## Probar en local
Sin build: `index.html` + `styles.css` + `app.js` leen `data/platos.json` con fetch, así que hay que servir la carpeta por HTTP (abrir el archivo suelto no carga los platos):

```sh
cd ~/workspace/tahiti-carta/repo
python3 -m http.server 8000
# abrir http://localhost:8000
```

Antes de publicar, `python3 validar.py` comprueba la base de datos.

## Flujo de cambios
1. El bar manda el cambio por mensaje a Antonio.
2. Antonio lo reenvía a su IA (Muse).
3. La IA actualiza `data/platos.json`, anota el cambio en `data/cambios.md`, valida con `python3 validar.py` y publica.
4. Alérgenos solo se rellenan confirmados por cocina. Precios ambiguos se confirman antes de publicar.

## Publicación prevista (gratis)
- Repositorio en GitHub (cuenta de Antonio o del bar) como fuente y base de datos versionada.
- Cloudflare Pages conectado al repositorio: cada cambio publicado en GitHub actualiza la web sola, con HTTPS y dirección `*.pages.dev` gratis; dominio propio opcional.
- GitHub Pages queda descartado para el negocio: sus condiciones no lo permiten como alojamiento gratuito de un negocio en línea.

## Pendiente antes de publicar en abierto
- Permiso o fotos propias para sustituir las fotos de clientes de Google.
- Reconfirmar precios (la carta fotografiada era de hace un año).
- Alérgenos confirmados por cocina.
- Bebidas con precios reales.
