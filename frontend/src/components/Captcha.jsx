import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { useIdioma } from '../lib/i18n'

/**
 * Captcha de Cloudflare Turnstile para el acceso, el alta y la recuperación.
 *
 * Sin él, un programa puede crear cuentas falsas en bucle o probar
 * contraseñas sin parar. Cada alta manda un correo por Resend, así que
 * además nos gastaría el cupo y la reputación del dominio.
 *
 * Quien lo impone de verdad es Supabase (Authentication → Attack Protection),
 * que comprueba el vale con la clave secreta. Aquí solo se consigue el vale.
 *
 * Casi siempre es invisible: Cloudflare decide por su cuenta si la visita es
 * de una persona y solo enseña la casilla cuando duda.
 *
 * Si no hay clave de sitio (VITE_TURNSTILE_SITE_KEY), no pinta nada y las
 * pantallas funcionan como antes. Así se puede publicar el código antes de
 * activar el captcha en Supabase, y en local no estorba.
 */

const CLAVE_SITIO = import.meta.env.VITE_TURNSTILE_SITE_KEY

export const CAPTCHA_ACTIVO = Boolean(CLAVE_SITIO)

const URL_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

// El script se carga una sola vez, aunque se monten varias pantallas.
let cargando = null
function cargarTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!cargando) {
    cargando = new Promise((resolver, rechazar) => {
      const s = document.createElement('script')
      s.src = URL_SCRIPT
      s.async = true
      s.onload = () => resolver(window.turnstile)
      s.onerror = () => {
        cargando = null
        rechazar(new Error('turnstile-no-carga'))
      }
      document.head.appendChild(s)
    })
  }
  return cargando
}

/**
 * @param {(vale: string|null) => void} onVale  recibe el vale, o null cuando caduca
 * @param {() => void} onError                    Cloudflare no ha podido comprobar
 *
 * Con `ref` se expone `reiniciar()`: cada vale sirve para un solo intento,
 * así que tras un fallo (contraseña mal, correo repetido…) hay que pedir otro.
 */
const Captcha = forwardRef(function Captcha({ onVale, onError }, ref) {
  const caja = useRef(null)
  const widget = useRef(null)
  const { idioma } = useIdioma()

  // Las funciones cambian en cada render; Turnstile se queda con las primeras.
  const avisos = useRef({ onVale, onError })
  avisos.current = { onVale, onError }

  useImperativeHandle(ref, () => ({
    reiniciar() {
      avisos.current.onVale(null)
      if (widget.current != null) window.turnstile?.reset(widget.current)
    },
  }))

  useEffect(() => {
    if (!CAPTCHA_ACTIVO) return
    let vivo = true

    cargarTurnstile()
      .then((turnstile) => {
        if (!vivo || !caja.current) return
        widget.current = turnstile.render(caja.current, {
          sitekey: CLAVE_SITIO,
          language: idioma,
          theme: 'light',
          size: 'flexible',
          appearance: 'interaction-only',
          callback: (vale) => avisos.current.onVale(vale),
          'expired-callback': () => avisos.current.onVale(null),
          'error-callback': () => {
            avisos.current.onVale(null)
            avisos.current.onError?.()
          },
        })
      })
      .catch(() => vivo && avisos.current.onError?.())

    return () => {
      vivo = false
      if (widget.current != null) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [idioma])

  if (!CAPTCHA_ACTIVO) return null
  return <div className="captcha" ref={caja} />
})

export default Captcha
