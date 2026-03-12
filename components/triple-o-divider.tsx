"use client"

interface TripleODividerProps {
  className?: string
  variant?: "light" | "dark"
}

export function TripleODivider({ className = "", variant = "light" }: TripleODividerProps) {
  const borderColor = variant === "dark" ? "border-white/30" : "border-[#CCCCCC]"
  
  return (
    <div className={`flex justify-center items-center gap-3 py-8 ${className}`}>
      <div className={`w-2 h-2 rounded-full border ${borderColor}`} />
      <div className={`w-2 h-2 rounded-full border ${borderColor}`} />
      <div className={`w-2 h-2 rounded-full border ${borderColor}`} />
    </div>
  )
}
