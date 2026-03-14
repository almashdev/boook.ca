import { ImageResponse } from 'next/og'

export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        background: '#0A0A0A',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '6px',
      }}
    >
      <div style={{ display: 'flex', color: 'white', fontSize: 11, fontWeight: 800, letterSpacing: '-0.3px' }}>
        <span>BOO</span>
        <span style={{ color: '#C9A84C' }}>O</span>
        <span>K</span>
      </div>
    </div>,
    { ...size }
  )
}
