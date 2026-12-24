'use client';
import { useEffect, useRef, useState } from 'react';

// REQ-186 (CarmaCars 5420): the signature is drawn with a finger, a pen or the mouse; a typed name alone is refused by the
// database. The drawing goes as a PNG in the hidden field `drawn` with the same form post as the name (REQ-671: nothing
// saves on leaving a field, so a finger on the box never loses the name).
export function SignaturePad({ label = 'Draw your signature' }: { label?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [png, setPng] = useState('');
  const [asked, setAsked] = useState(false);
  // An empty box is caught here, so the name and the tick are not lost on a round trip; the database refuses it too.
  useEffect(() => {
    const form = canvas.current?.closest('form');
    if (!form || png) return;
    const stop = (e: Event) => { e.preventDefault(); setAsked(true); canvas.current?.scrollIntoView({ block: 'center' }); };
    form.addEventListener('submit', stop);
    return () => form.removeEventListener('submit', stop);
  }, [png]);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.preventDefault(); canvas.current!.setPointerCapture(e.pointerId); last.current = at(e); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const ctx = canvas.current!.getContext('2d')!, p = at(e);
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#0A0A0A';
    ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last.current = p;
  };
  const up = () => { if (!last.current) return; last.current = null; setPng(canvas.current!.toDataURL('image/png')); };
  const clear = () => { const c = canvas.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setPng(''); };
  return (
    <div className="grid gap-1">
      <span className="text-sm font-medium" id="sigpad-label">{label}</span>
      <canvas ref={canvas} width={600} height={180} aria-labelledby="sigpad-label" role="img" data-testid="signature-pad"
        className="w-full h-36 border border-gray-400 bg-white touch-none cursor-crosshair"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
      <input type="hidden" name="drawn" value={png} />
      <span className="flex items-center justify-between text-xs text-gray-600">
        {!png && asked ? <span role="alert" className="text-red-700 font-medium">Draw your signature in the box to sign.</span> : <span>{png ? 'Signature drawn.' : 'Sign in the box above.'}</span>}
        <button type="button" onClick={clear} className="underline min-h-11 px-2">Draw again</button>
      </span>
    </div>
  );
}
