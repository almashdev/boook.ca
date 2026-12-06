"use client"

import { useState, useEffect, type CSSProperties } from "react"
import Link from "next/link"
import { motion, AnimatePresence } from "framer-motion"
import { Menu, X } from "lucide-react"
import { SiteMenu } from "@almash/kit/site-menu"
import { MENU } from "./menu"

// REQ-083: the links come from menu.ts and render with the kit's SiteMenu.
const menuVars = { "--sm-fg": "rgba(255,255,255,.85)", "--sm-hover": "#fff", "--sm-panel-bg": "#141414", "--sm-panel-fg": "#fff", "--sm-border": "rgba(255,255,255,.14)", "--sm-gap": "2rem" } as CSSProperties

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50)
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <>
      <motion.header
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled
            ? "bg-[#0A0A0A]/80 backdrop-blur-md border-b border-white/10"
            : "bg-transparent"
        }`}
      >
        <nav className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="text-2xl font-bold tracking-tight text-white flex items-baseline">
            <span>BOO</span>
            <span className="text-[#C9A84C]">O</span>
            <span>K</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:block text-white" style={menuVars}>
            <SiteMenu items={MENU} />
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="lg:hidden p-2 text-white"
            aria-label="Open menu"
          >
            <Menu className="w-6 h-6" />
          </button>
        </nav>
      </motion.header>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[100] bg-[#0A0A0A]"
          >
            <div className="flex flex-col h-full">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
                <Link
                  href="/"
                  className="text-2xl font-bold tracking-tight text-white flex items-baseline"
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  <span>BOO</span>
                  <span className="text-[#C9A84C]">O</span>
                  <span>K</span>
                </Link>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 text-white"
                  aria-label="Close menu"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="px-6 py-6 text-white overflow-y-auto" style={menuVars}>
                <SiteMenu items={MENU} variant="stack" onNavigate={() => setIsMobileMenuOpen(false)} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
