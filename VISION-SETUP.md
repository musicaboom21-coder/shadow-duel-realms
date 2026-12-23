# Visión avanzada de cartas
El lector OCR local sigue funcionando sin configurar la IA. La visión avanzada envía la imagen al servicio Supabase y a OpenAI para su análisis. Puede generar costes de API. No se garantiza una lectura perfecta: revisar siempre los resultados.

## Activación
1. Desplegar la función `supabase/functions/card-vision` en el proyecto Supabase existente.
2. Configurar `OPENAI_API_KEY` como secreto de la función (nunca en el código ni en variables VITE). Opcional: `VISION_MODEL` (por defecto gpt-4.1). Supabase proporciona SUPABASE_URL y SUPABASE_ANON_KEY.
3. Configurar `VITE_CARD_VISION_URL` en el entorno de compilación del sitio con la URL HTTPS de la función desplegada, por ejemplo https://<proyecto>.supabase.co/functions/v1/card-vision. Reconstruir y publicar.
4. Antes de habilitar acceso público, restringir la función a administradores y aplicar cuotas y límites de uso en el servidor. La versión inicial valida sesiones, pero las sesiones anónimas no son una autorización de administrador. La función no debe exponerse sin esas restricciones.

El cliente conserva la imagen original y utiliza los datos detectados como metadatos. La lectura de rareza y símbolos puede fallar. No se ha verificado el servicio desplegado.
