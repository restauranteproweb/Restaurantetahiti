# Carta web — Bar-Restaurante Tahití

Carta móvil del Bar-Restaurante Tahití (Almendricos, Lorca): platos por categoría, cantidades, nota por plato y pantalla del pedido para el camarero. Precios por plato visibles, sin total acumulado.

## Cómo funciona
- **Fuente principal: la hoja de Google** «Carta Bar-Restaurante Tahití — base de datos» (https://docs.google.com/spreadsheets/d/1qcuonbDEoMbf_8PJjvPXwwEN9Wrg7zLXAl9MEtcyWno/edit), pestaña «Platos»: una fila por plato con grupo, precio, ingredientes, foto (enlace), alérgenos, disponibilidad y orden. Antonio o el bar editan una celda y la carta lo lee al abrirse, sin tocar código. Para que la web pueda leerla, la hoja debe estar compartida en modo lectura con enlace; editar solo quien tenga permiso.
- `data/platos.json` queda de **respaldo**: si la hoja no responde o aún no es pública, la web carga ese archivo para que la carta nunca quede en blanco. Lo que no consta va `null` y no se muestra.
- La foto de cada plato va como enlace en la hoja; si es de Google Drive, la web lo convierte sola a imagen mostrable. Solo los platos con foto llevan botón «Ver imagen».
- `data/cambios.md` registra cada cambio: fecha, quién lo pidió y el mensaje original.

## Probar en local
Sin build: `index.html` + `styles.css` + `app.js` leen la hoja de Google con fetch (y `data/platos.json` de respaldo), así que hay que servir la carpeta por HTTP (abrir el archivo suelto no carga los platos):

```sh
cd ~/workspace/tahiti-carta/repo
python3 -m http.server 8000
# abrir http://localhost:8000
```

Antes de publicar, `python3 validar.py` comprueba la base de datos.

## Flujo de cambios
1. Antonio o el bar editan la hoja de Google directamente (pestaña «Cómo editar» de la propia hoja): precio, agotado con Disponible = no, foto pegando su enlace, plato nuevo copiando una fila.
2. La carta lee la hoja al abrirse; no hay que publicar nada para un cambio de datos.
3. `data/platos.json` solo se actualiza como respaldo cuando convenga igualarlo a la hoja, validando con `python3 validar.py`.
4. Alérgenos solo se rellenan confirmados por cocina (los de prueba llevan su estado marcado). Precios ambiguos se confirman antes de cambiarlos.

## Publicación prevista (gratis)
- Repositorio en GitHub (cuenta de Antonio o del bar) como fuente y base de datos versionada.
- Cloudflare Pages conectado al repositorio: cada cambio publicado en GitHub actualiza la web sola, con HTTPS y dirección `*.pages.dev` gratis; dominio propio opcional.
- GitHub Pages queda descartado para el negocio: sus condiciones no lo permiten como alojamiento gratuito de un negocio en línea.

## Pendiente antes de publicar en abierto
- Permiso o fotos propias para sustituir las fotos de clientes de Google.
- Reconfirmar precios (la carta fotografiada era de hace un año).
- Alérgenos confirmados por cocina.
- Bebidas con precios reales.
