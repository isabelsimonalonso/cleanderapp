import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Política de seguridad de contenido (CSP).
 *
 * Le dice al navegador de dónde puede cargar cosas la web. Si algún día se
 * colara código ajeno (un fallo nuestro, una dependencia comprometida), no
 * podría ni cargar scripts de otro sitio ni mandar los datos a otro servidor.
 *
 * Lo normal es mandarla como cabecera, pero GitHub Pages no deja poner
 * cabeceras. Por eso va en una etiqueta <meta>, que hace casi lo mismo: lo
 * único que no admite es `frame-ancestors` (impedir que nos metan en un iframe).
 *
 * Solo se añade al construir: en local, Vite inyecta código en línea para
 * recargar en caliente y la política lo bloquearía.
 *
 * Si se añade un servicio externo nuevo (otra fuente, analítica…), hay que
 * darlo de alta aquí o el navegador lo bloqueará sin más aviso que la consola.
 */
function politicaSeguridad(supabaseUrl) {
  const supabase = supabaseUrl ? new URL(supabaseUrl).origin : ''
  const cloudflare = 'https://challenges.cloudflare.com'   // el captcha

  const reglas = {
    'default-src': ["'self'"],
    'script-src': ["'self'", cloudflare],
    // 'unsafe-inline' en estilos: Turnstile se pinta con estilos en línea.
    // Los estilos no ejecutan código, así que el riesgo es mínimo.
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    // blob: es la foto elegida, que se recorta en el navegador antes de subirla.
    'img-src': ["'self'", 'data:', 'blob:', supabase],
    'connect-src': ["'self'", supabase],
    'frame-src': [cloudflare],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  }
  const contenido = Object.entries(reglas)
    .map(([k, v]) => [k, ...v.filter(Boolean)].join(' '))
    .join('; ')

  return {
    name: 'politica-seguridad',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contenido }, injectTo: 'head-prepend' },
    ],
  }
}

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), politicaSeguridad(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],

  // Rutas relativas al construir.
  //
  // La web puede acabar en dos sitios: en el dominio propio
  // (cleanderapp.com/) o en la dirección de GitHub, que cuelga de una
  // subcarpeta (isabelsimonalonso.github.io/cleanderapp/). Con rutas
  // relativas funciona en los dos sin tener que tocar nada, y se puede
  // cambiar de uno a otro sin reconstruir.
  //
  // Es seguro porque usamos HashRouter: todas las rutas van después del
  // «#», así que el navegador nunca pide una dirección más profunda que
  // index.html y «./» siempre apunta a donde están los archivos.
  //
  // En local se sirve desde la raíz, para que baste con http://localhost:3000
  base: command === 'build' ? './' : '/',

  server: {
    port: 3000,
    open: false,
  },
}))
