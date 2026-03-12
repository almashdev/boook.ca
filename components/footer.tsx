"use client"

import Link from "next/link"
import { Instagram, Linkedin, Twitter } from "lucide-react"

const footerLinks = {
  owners: [
    { href: "/owners#property-owners", label: "Property" },
    { href: "/owners#vehicle-owners", label: "Vehicles" },
    { href: "/owners#investors", label: "Investors" },
  ],
  guests: [
    { href: "/book", label: "Browse Listings" },
    { href: "/#calculator", label: "Calculator" },
  ],
  company: [
    { href: "/contact", label: "About & Contact" },
  ],
  legal: [
    { href: "/privacy", label: "Privacy" },
    { href: "/terms", label: "Terms" },
  ],
}

function TripleODivider({ className = "" }: { className?: string }) {
  return (
    <div className={`flex justify-center items-center gap-3 ${className}`}>
      <div className="w-2 h-2 rounded-full border border-[#CCCCCC]" />
      <div className="w-2 h-2 rounded-full border border-[#CCCCCC]" />
      <div className="w-2 h-2 rounded-full border border-[#CCCCCC]" />
    </div>
  )
}

export function Footer() {
  return (
    <footer className="bg-[#0A0A0A] text-white">
      <div className="container mx-auto px-6 py-16">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 mb-12">
          {/* Logo & Tagline */}
          <div className="col-span-2">
            <Link href="/" className="text-2xl font-bold tracking-tight mb-4 block">
              <span className="text-white">BO</span>
              <span className="text-[#C9A84C]">O</span>
              <span className="text-white">OK</span>
            </Link>
            <p className="text-white/60 text-sm leading-relaxed">
              Book with more. Premium hospitality and mobility management across the GTA and US markets.
            </p>
          </div>

          {/* Owners */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Owners
            </h4>
            <ul className="flex flex-col gap-3">
              {footerLinks.owners.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Guests */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Guests
            </h4>
            <ul className="flex flex-col gap-3">
              {footerLinks.guests.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Company
            </h4>
            <ul className="flex flex-col gap-3">
              {footerLinks.company.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Legal
            </h4>
            <ul className="flex flex-col gap-3">
              {footerLinks.legal.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Social Icons */}
        <div className="flex items-center gap-4 mb-8">
          <a
            href="https://instagram.com"
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 text-white/60 hover:text-white transition-colors"
            aria-label="Instagram"
          >
            <Instagram className="w-5 h-5" />
          </a>
          <a
            href="https://twitter.com"
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 text-white/60 hover:text-white transition-colors"
            aria-label="Twitter"
          >
            <Twitter className="w-5 h-5" />
          </a>
          <a
            href="https://linkedin.com"
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 text-white/60 hover:text-white transition-colors"
            aria-label="LinkedIn"
          >
            <Linkedin className="w-5 h-5" />
          </a>
        </div>

        {/* Triple O Divider */}
        <TripleODivider className="py-6" />

        {/* Bottom Bar */}
        <div className="pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-white/40">
            &copy; 2026 BOOOK. All rights reserved.
          </p>
          <p className="text-sm text-white/40">
            boook.ca
          </p>
        </div>
      </div>
    </footer>
  )
}
