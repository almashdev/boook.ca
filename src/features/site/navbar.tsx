"use client"

import { useEffect, useRef, type CSSProperties } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Heart, Menu, X } from "lucide-react"
import { SiteMenu } from "@almash/kit/site-menu"
import { SiteSearch } from "@almash/kit/search/widget"
import "@almash/kit/search/search.css"
import { GROUPS } from "@/features/search/groups"
import { MENU } from "./menu"

// REQ-083: the links come from menu.ts and render with the kit's SiteMenu. The bar is always solid dark, so the logo and
// the buttons read on every page, light or dark (the header contrast check in tests/browser/header.cjs holds this).
const menuVars = { "--sm-fg": "rgba(255,255,255,.85)", "--sm-hover": "#fff", "--sm-panel-bg": "#141414", "--sm-panel-fg": "#fff", "--sm-border": "rgba(255,255,255,.14)", "--sm-gap": "1.75rem" } as CSSProperties

const Logo = ({ onClick }: { onClick?: () => void }) => (
  <Link href="/" onClick={onClick} data-testid="site-logo" aria-label="BOOOK, home" className="text-2xl font-bold tracking-tight text-white flex items-center min-h-11">
    <span>BOO</span><span className="text-[#C9A84C]">O</span><span>K</span>
  </Link>
)
const SavedLink = () => <Link href="/saved" aria-label="Saved places" title="Saved places" className="flex items-center justify-center w-[44px] h-[44px] text-white"><Heart className="w-5 h-5" aria-hidden="true" /></Link>

export function Navbar() {
  const menu = useRef<HTMLDialogElement>(null)
  const path = usePathname(), router = useRouter()
  const close = () => menu.current?.close()
  useEffect(() => { menu.current?.close() }, [path])
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#0A0A0A] border-b border-white/10" data-testid="site-header">
      <nav aria-label="Main" className="container mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
        <Logo />
        <div className="hidden lg:block text-white" style={menuVars}><SiteMenu items={MENU} /></div>
        <div className="flex items-center gap-1 text-white bk-search">
          <SiteSearch brand="BOOOK" groups={GROUPS} navigate={(h) => router.push(h)} placeholder="A place, a city, a question" hint="Try Toronto, parking or deposit." />
          <SavedLink />
          <button type="button" onClick={() => menu.current?.showModal()} className="lg:hidden flex items-center justify-center w-[44px] h-[44px] text-white" aria-label="Open menu" aria-haspopup="dialog" data-testid="menu-button"><Menu className="w-6 h-6" /></button>
        </div>
      </nav>
      <dialog ref={menu} aria-label="Menu" className="bk-menu bg-[#0A0A0A] text-white">
        <div className="flex items-center justify-between px-4 sm:px-6 h-16 border-b border-white/10">
          <Logo onClick={close} />
          <button type="button" onClick={close} className="flex items-center justify-center w-[44px] h-[44px] text-white" aria-label="Close menu"><X className="w-6 h-6" /></button>
        </div>
        <div className="px-6 py-6 overflow-y-auto" style={menuVars}><SiteMenu items={MENU} variant="stack" onNavigate={close} /></div>
      </dialog>
    </header>
  )
}
