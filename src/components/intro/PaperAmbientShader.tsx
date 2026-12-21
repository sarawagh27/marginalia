import { useEffect, useRef } from 'react'
import type { Theme } from '../../lib/sync/storage'
import fragmentSource from '../../shaders/paperAmbient.glsl?raw'

interface Props {
  theme: Theme
  className?: string
}

const VERTEX_SOURCE = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const ROOM_COLORS: Record<Theme, { bg: [number, number, number]; accent: [number, number, number] }> = {
  light: {
    bg: [0.972, 0.961, 0.937],
    accent: [0.541, 0.231, 0.165],
  },
  sepia: {
    bg: [0.953, 0.922, 0.851],
    accent: [0.58, 0.267, 0.141],
  },
  dark: {
    bg: [0.09, 0.086, 0.078],
    accent: [0.851, 0.608, 0.424],
  },
  midnight: {
    bg: [0.047, 0.055, 0.078],
    accent: [0.584, 0.71, 0.847],
  },
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export default function PaperAmbientShader({ theme, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const targetColorsRef = useRef(ROOM_COLORS[theme])
  const drawSingleFrameRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    targetColorsRef.current = ROOM_COLORS[theme]
    drawSingleFrameRef.current?.()
  }, [theme])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let gl: WebGLRenderingContext | null = null
    try {
      gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      })
    } catch {
      return
    }
    if (!gl) return

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SOURCE)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
    if (!vs || !fs) return

    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return
    }
    gl.useProgram(program)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    )

    const posLoc = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(program, 'u_resolution')
    const uTime = gl.getUniformLocation(program, 'u_time')
    const uPointer = gl.getUniformLocation(program, 'u_pointer')
    const uBg = gl.getUniformLocation(program, 'u_bg')
    const uAccent = gl.getUniformLocation(program, 'u_accent')
    const uReduced = gl.getUniformLocation(program, 'u_reduced')

    const mql = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let reduced = mql?.matches ?? false
    let visible = true
    let pointerX = 0.5
    let pointerY = 0.35
    let targetX = 0.5
    let targetY = 0.35
    let curBg = [...targetColorsRef.current.bg]
    let curAccent = [...targetColorsRef.current.accent]
    let rafId = 0
    const startMs = performance.now()

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    const renderFrame = (nowMs: number) => {
      syncSize()
      const target = targetColorsRef.current
      for (let i = 0; i < 3; i += 1) {
        curBg[i] += (target.bg[i] - curBg[i]) * (reduced ? 1 : 0.08)
        curAccent[i] += (target.accent[i] - curAccent[i]) * (reduced ? 1 : 0.08)
      }
      pointerX += (targetX - pointerX) * 0.08
      pointerY += (targetY - pointerY) * 0.08

      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, (nowMs - startMs) * 0.001)
      gl.uniform2f(uPointer, pointerX, pointerY)
      gl.uniform3f(uBg, curBg[0], curBg[1], curBg[2])
      gl.uniform3f(uAccent, curAccent[0], curAccent[1], curAccent[2])
      gl.uniform1f(uReduced, reduced ? 1 : 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    drawSingleFrameRef.current = () => {
      if (reduced) renderFrame(performance.now())
    }

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const tick = (now: number) => {
      if (!visible || reduced || document.hidden) {
        rafId = 0
        return
      }
      renderFrame(now)
      rafId = requestAnimationFrame(tick)
    }

    const startLoop = () => {
      if (reduced) {
        stopLoop()
        renderFrame(performance.now())
        return
      }
      if (visible && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick)
      }
    }

    const parent = canvas.parentElement
    const onPointerMove = (e: PointerEvent) => {
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        targetX = (e.clientX - rect.left) / rect.width
        targetY = (e.clientY - rect.top) / rect.height
      }
    }
    parent?.addEventListener('pointermove', onPointerMove, { passive: true })

    let observer: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting)
          if (visible) startLoop()
          else stopLoop()
        },
        { rootMargin: '160px' },
      )
      observer.observe(canvas)
    }

    const onContentVisibility = (e: Event) => {
      const skipped = (e as Event & { skipped?: boolean }).skipped
      if (typeof skipped === 'boolean') {
        visible = !skipped
        if (visible) startLoop()
        else stopLoop()
      }
    }
    parent?.addEventListener('contentvisibilityautostatechange', onContentVisibility)

    const onVisibility = () => {
      if (document.hidden) stopLoop()
      else startLoop()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches
      startLoop()
    }
    mql?.addEventListener('change', onMotionChange)

    renderFrame(performance.now())
    startLoop()

    return () => {
      drawSingleFrameRef.current = null
      stopLoop()
      observer?.disconnect()
      parent?.removeEventListener('pointermove', onPointerMove)
      parent?.removeEventListener('contentvisibilityautostatechange', onContentVisibility)
      document.removeEventListener('visibilitychange', onVisibility)
      mql?.removeEventListener('change', onMotionChange)
      gl.deleteBuffer(buf)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteProgram(program)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  )
}
