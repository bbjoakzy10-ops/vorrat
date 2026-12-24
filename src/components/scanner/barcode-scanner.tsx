'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'

export default function BarcodeScanner({
  onDetected,
}: {
  onDetected: (barcode: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<{ stop: () => void } | null>(null)

  const [active, setActive] = useState(false)
  const [error, setError] = useState('')

  async function startScanner() {
    setError('')

    try {
      if (!videoRef.current) return

      const reader = new BrowserMultiFormatReader()

      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result, _error, controls) => {
          if (result) {
            const barcode = result.getText()

            controls.stop()
            controlsRef.current = null
            setActive(false)

            onDetected(barcode)
          }
        }
      )

      controlsRef.current = controls
      setActive(true)
    } catch {
      setError('Kamera konnte nicht geöffnet werden.')
    }
  }

  function stopScanner() {
    controlsRef.current?.stop()
    controlsRef.current = null
    setActive(false)
  }

  useEffect(() => {
    return () => controlsRef.current?.stop()
  }, [])

  return (
    <div className="space-y-3 rounded-xl border bg-white p-4">
      <video
        ref={videoRef}
        className={`w-full rounded-lg ${active ? 'block' : 'hidden'}`}
        muted
        playsInline
      />

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      <button
        type="button"
        onClick={active ? stopScanner : startScanner}
        className="w-full rounded-lg bg-[#315B43] p-3 text-white"
      >
        {active ? 'Scanner stoppen' : 'Kamera öffnen und scannen'}
      </button>
    </div>
  )
}