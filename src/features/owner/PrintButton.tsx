'use client';
/** Print, or save as PDF from the print window. */
export function PrintButton() { return <button type="button" onClick={() => window.print()} className="px-4 py-2 border border-[#0A0A0A] bg-white text-sm font-medium">Print or save as PDF</button>; }
