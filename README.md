
# Shadow Duel Realms

Juego web inspirado en duelos de cartas, creado con React y TypeScript.

## Desarrollo

```bash
npm install
npm run dev
```

## Tienda y guardado compartido

Las compras de cartas iniciales, la colección y el saldo local funcionan en el navegador. El catálogo compartido, los mazos sincronizados y las recompensas compartidas requieren una instancia de Supabase:

1. Crea un proyecto de Supabase y habilita el acceso anónimo en **Authentication → Sign In / Providers**.
2. Ejecuta [`supabase/setup.sql`](supabase/setup.sql) en el SQL Editor del proyecto.
3. En los ajustes del repositorio GitHub, define la variable de Actions `VITE_SUPABASE_URL` y el secreto `VITE_SUPABASE_ANON_KEY` con los datos del proyecto. Solo se usa la clave pública anon/publishable; nunca agregues la service-role key.
4. Ejecuta el workflow **Deploy to GitHub Pages**. El workflow compila el sitio con esas variables y publica `docs`.

El creador de cartas y la tienda aparecen como opciones independientes en el menú, y el creador está disponible para todos los jugadores. Los jugadores anónimos conservan su perfil y mazo en el navegador donde iniciaron sesión; las cartas publicadas en la tienda sí son visibles para todos. El cliente del juego no puede demostrar criptográficamente una victoria, así que las recompensas de monedas son una función de prototipo y no una economía resistente a trampas. Al publicar una carta se eligen sus metadatos de la colección y se ajusta la imagen JPEG a 1388 × 2026 px; no se extrae automáticamente texto o estadísticas de la imagen.
