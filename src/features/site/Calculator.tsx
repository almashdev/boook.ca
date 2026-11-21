"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { tierLabel, useSite } from "@/features/site/SiteContext"

// The fee by number of listings and the slider defaults come from Admin, Settings (fee_tiers, calculator); these are
// the same numbers, used only when settings cannot be read.
const DEFAULT_TIERS = [
  { label: "1", min: 1, max: 1, pct: 0.35 },
  { label: "2 to 3", min: 2, max: 3, pct: 0.28 },
  { label: "4 to 6", min: 4, max: 6, pct: 0.22 },
  { label: "7 to 10", min: 7, max: 10, pct: 0.18 },
  { label: "11+", min: 11, max: Infinity, pct: 0.15 },
]

type Tier = (typeof DEFAULT_TIERS)[number]
function useTiers(): Tier[] {
  const { feeTiers } = useSite()
  return feeTiers.length ? feeTiers.map((t) => ({ label: tierLabel(t), min: t.from, max: t.to ?? Infinity, pct: t.pct / 100 })) : DEFAULT_TIERS
}
function getMgmtPct(label: string, tiers: Tier[]) {
  return tiers.find((t) => t.label === label)?.pct ?? tiers[0]?.pct ?? 0.35
}

function fmt(n: number) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(n)
}

function useCountUp(target: number, duration = 400) {
  const [display, setDisplay] = useState(target)
  const prevRef = useRef(target)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    const start = prevRef.current
    const end = target
    const startTime = performance.now()

    if (rafRef.current) cancelAnimationFrame(rafRef.current)

    const animate = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const current = start + (end - start) * progress
      setDisplay(current)
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate)
      } else {
        prevRef.current = end
      }
    }
    rafRef.current = requestAnimationFrame(animate)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [target, duration])

  return display
}

function ResultRow({ label, value, negative }: { label: string; value: number; negative?: boolean }) {
  const display = useCountUp(value)
  return (
    <div className="flex justify-between items-center py-3 border-b border-gray-100 last:border-0">
      <span className="text-gray-600 text-sm">{label}</span>
      <span className={`font-semibold ${negative ? "text-red-500" : "text-[#0A0A0A]"}`}>{negative ? `-${fmt(display)}` : fmt(display)}</span>
    </div>
  )
}

function SegmentedGroup({
  tiers,
  value,
  onChange,
  mgmtPct,
}: {
  tiers: Tier[]
  value: string
  onChange: (v: string) => void
  mgmtPct: number
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {tiers.map((t) => (
        <button
          key={t.label}
          type="button"
          onClick={() => onChange(t.label)}
          className={`relative px-4 py-2 text-sm font-medium border transition-colors ${
            value === t.label
              ? "bg-[#0A0A0A] text-white border-[#0A0A0A]"
              : "bg-white text-[#0A0A0A] border-gray-200 hover:border-[#0A0A0A]"
          }`}
        >
          {t.label}
          {value === t.label && (
            <span className="absolute -top-2 -right-2 bg-[#C9A84C] text-white text-xs px-1.5 py-0.5 rounded-full leading-none">
              {Math.round(mgmtPct * 100)}%
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

function PropertyTab() {
  const MGMT_TIERS = useTiers()
  const d = useSite().calculator.property
  const [city, setCity] = useState("Toronto")
  const [propType, setPropType] = useState("1BR")
  const [nightlyRate, setNightlyRate] = useState(d.rate ?? 180)
  const [occupancy, setOccupancy] = useState(d.occupancy ?? 72)
  const [cleaningFee, setCleaningFee] = useState(d.cleaning_fee ?? 80)
  const [portfolioSize, setPortfolioSize] = useState("1")

  const mgmtPct = getMgmtPct(portfolioSize, MGMT_TIERS)
  const gross = nightlyRate * (30 * occupancy / 100)
  const bookings = (30 * occupancy / 100) / 3.5
  const cleaningRev = cleaningFee * bookings
  const boookFee = gross * mgmtPct
  const netOwner = gross + cleaningRev - boookFee
  const annual = netOwner * 12

  return (
    <div className="grid md:grid-cols-2 gap-12">
      {/* Inputs */}
      <div className="flex flex-col gap-6">
        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-2">City</label>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full border border-gray-200 p-3 text-sm bg-white"
          >
            <option>Toronto</option>
            <option>GTA</option>
            <option>USA Market</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-2">Property Type</label>
          <select
            value={propType}
            onChange={(e) => setPropType(e.target.value)}
            className="w-full border border-gray-200 p-3 text-sm bg-white"
          >
            <option>Studio</option>
            <option>1BR</option>
            <option>2BR</option>
            <option>3BR+</option>
          </select>
        </div>

        <div>
          <div className="flex justify-between mb-2">
            <label className="text-sm font-medium text-[#0A0A0A]">Avg Nightly Rate</label>
            <input
              type="number" inputMode="decimal"
              value={nightlyRate}
              min={50}
              max={1500}
              onChange={(e) => setNightlyRate(Number(e.target.value))}
              className="w-24 border border-gray-200 p-1 text-sm text-right"
            />
          </div>
          <input
            type="range"
            min={50}
            max={1500}
            value={nightlyRate}
            onChange={(e) => setNightlyRate(Number(e.target.value))}
            className="w-full accent-[#C9A84C]"
          />
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>$50</span><span>$1,500</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between mb-2">
            <label className="text-sm font-medium text-[#0A0A0A]">Occupancy Rate</label>
            <span className="text-sm font-semibold text-[#C9A84C]">{occupancy}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={95}
            value={occupancy}
            onChange={(e) => setOccupancy(Number(e.target.value))}
            className="w-full accent-[#C9A84C]"
          />
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>50%</span><span>95%</span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-2">Cleaning Fee / Turnover</label>
          <input
            type="number" inputMode="decimal"
            value={cleaningFee}
            min={0}
            onChange={(e) => setCleaningFee(Number(e.target.value))}
            className="w-full border border-gray-200 p-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-3">Portfolio Size</label>
          <SegmentedGroup tiers={MGMT_TIERS} value={portfolioSize} onChange={setPortfolioSize} mgmtPct={mgmtPct} />
        </div>
      </div>

      {/* Results */}
      <div>
        <div className="bg-gray-50 p-8">
          <h3 className="font-semibold text-[#0A0A0A] mb-6">Your Estimate</h3>
          <ResultRow label="Gross Monthly Revenue" value={gross} />
          <ResultRow label="Est. Bookings / Month" value={bookings} />
          <ResultRow label="Cleaning Revenue" value={cleaningRev} />
          <ResultRow label={`BOOOK Fee (${Math.round(mgmtPct * 100)}%)`} value={boookFee} negative />
          <ResultRow label="Net Owner Payout" value={netOwner} />
          <div className="mt-6 p-4 bg-[#0A0A0A]">
            <div className="flex justify-between items-center">
              <span className="text-white/70 text-sm">Annual Projection</span>
              <span className="text-2xl font-bold text-[#C9A84C]">{fmt(annual)}</span>
            </div>
          </div>
        </div>
        <p className="mt-4 text-xs text-gray-400 leading-relaxed">
          Estimates are illustrative. Actual results vary by market, season, and property condition.
        </p>
        <div className="mt-4">
          <Link
            href="/contact"
            className="inline-block px-6 py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/90 transition-colors"
          >
            Get a Custom Estimate
          </Link>
        </div>
      </div>
    </div>
  )
}

function VehicleTab() {
  const MGMT_TIERS = useTiers()
  const d = useSite().calculator.vehicle
  const [vehicleType, setVehicleType] = useState("Standard")
  const [dailyRate, setDailyRate] = useState(d.rate ?? 95)
  const [daysRented, setDaysRented] = useState(d.days ?? 18)
  const [monthlyInsurance, setMonthlyInsurance] = useState(d.insurance ?? 200)
  const [portfolioSize, setPortfolioSize] = useState("1")

  const mgmtPct = getMgmtPct(portfolioSize, MGMT_TIERS)
  const gross = dailyRate * daysRented
  const boookFee = gross * mgmtPct
  const net = gross - boookFee - monthlyInsurance
  const annual = net * 12

  return (
    <div className="grid md:grid-cols-2 gap-12">
      <div className="flex flex-col gap-6">
        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-2">Vehicle Type</label>
          <select
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value)}
            className="w-full border border-gray-200 p-3 text-sm bg-white"
          >
            <option>Economy</option>
            <option>Standard</option>
            <option>Premium</option>
            <option>Luxury</option>
          </select>
        </div>

        <div>
          <div className="flex justify-between mb-2">
            <label className="text-sm font-medium text-[#0A0A0A]">Daily Rental Rate</label>
            <input
              type="number" inputMode="decimal"
              value={dailyRate}
              min={20}
              max={500}
              onChange={(e) => setDailyRate(Number(e.target.value))}
              className="w-24 border border-gray-200 p-1 text-sm text-right"
            />
          </div>
          <input
            type="range"
            min={20}
            max={500}
            value={dailyRate}
            onChange={(e) => setDailyRate(Number(e.target.value))}
            className="w-full accent-[#C9A84C]"
          />
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>$20</span><span>$500</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between mb-2">
            <label className="text-sm font-medium text-[#0A0A0A]">Days Rented / Month</label>
            <span className="text-sm font-semibold text-[#C9A84C]">{daysRented} days</span>
          </div>
          <input
            type="range"
            min={0}
            max={30}
            value={daysRented}
            onChange={(e) => setDaysRented(Number(e.target.value))}
            className="w-full accent-[#C9A84C]"
          />
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>0</span><span>30</span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-2">Monthly Insurance</label>
          <input
            type="number" inputMode="decimal"
            value={monthlyInsurance}
            min={0}
            onChange={(e) => setMonthlyInsurance(Number(e.target.value))}
            className="w-full border border-gray-200 p-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0A0A0A] mb-3">Fleet Size</label>
          <SegmentedGroup tiers={MGMT_TIERS} value={portfolioSize} onChange={setPortfolioSize} mgmtPct={mgmtPct} />
        </div>
      </div>

      <div>
        <div className="bg-gray-50 p-8">
          <h3 className="font-semibold text-[#0A0A0A] mb-6">Your Estimate</h3>
          <ResultRow label="Gross Monthly Revenue" value={gross} />
          <ResultRow label={`BOOOK Fee (${Math.round(mgmtPct * 100)}%)`} value={boookFee} negative />
          <ResultRow label="Insurance" value={monthlyInsurance} negative />
          <ResultRow label="Net Monthly Payout" value={net} />
          <div className="mt-6 p-4 bg-[#0A0A0A]">
            <div className="flex justify-between items-center">
              <span className="text-white/70 text-sm">Annual Projection</span>
              <span className="text-2xl font-bold text-[#C9A84C]">{fmt(annual)}</span>
            </div>
          </div>
        </div>
        <p className="mt-4 text-xs text-gray-400 leading-relaxed">
          Estimates are illustrative. Actual results vary by market, season, and property condition.
        </p>
        <div className="mt-4">
          <Link
            href="/contact"
            className="inline-block px-6 py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/90 transition-colors"
          >
            Get a Custom Estimate
          </Link>
        </div>
      </div>
    </div>
  )
}

export function Calculator() {
  const [tab, setTab] = useState<"property" | "vehicle">("property")

  return (
    <section id="calculator" className="py-24 px-6" style={{backgroundColor:"#F8F7F5"}}> 
      <div className="container mx-auto">
        <div className="mb-12">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-[#0A0A0A] mb-4">
            What could you be earning?
          </h2>
          <p className="text-gray-500 mt-3">Estimate your monthly income from properties or vehicles.</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 mb-12 border-b border-gray-200">
          {(["property", "vehicle"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-8 py-3 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
                tab === t
                  ? "border-[#C9A84C] text-[#0A0A0A]"
                  : "border-transparent text-gray-500 hover:text-[#0A0A0A]"
              }`}
            >
              {t === "property" ? "Property" : "Vehicle"}
            </button>
          ))}
        </div>

        {tab === "property" ? <PropertyTab /> : <VehicleTab />}
      </div>
    </section>
  )
}
