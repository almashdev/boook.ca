"use client"

import { useState, useEffect, useRef } from "react"
import { motion } from "framer-motion"
import Link from "next/link"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Slider } from "@/components/ui/slider"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const managementTiers: Record<string, number> = {
  "1": 35,
  "2-3": 28,
  "4-6": 22,
  "7-10": 18,
  "11+": 15,
}

const portfolioOptions = ["1", "2-3", "4-6", "7-10", "11+"]

function AnimatedNumber({ value, prefix = "" }: { value: number; prefix?: string }) {
  const [displayValue, setDisplayValue] = useState(value)
  const previousValue = useRef(value)
  
  useEffect(() => {
    const startValue = previousValue.current
    const endValue = value
    const duration = 400
    const startTime = Date.now()
    
    const animate = () => {
      const now = Date.now()
      const progress = Math.min((now - startTime) / duration, 1)
      const easeProgress = 1 - Math.pow(1 - progress, 3) // Ease out cubic
      
      const currentValue = startValue + (endValue - startValue) * easeProgress
      setDisplayValue(Math.round(currentValue))
      
      if (progress < 1) {
        requestAnimationFrame(animate)
      } else {
        previousValue.current = endValue
      }
    }
    
    requestAnimationFrame(animate)
  }, [value])
  
  return (
    <span>
      {prefix}{displayValue.toLocaleString()}
    </span>
  )
}

export function IncomeCalculator() {
  // Property Tab State
  const [propertyCity, setPropertyCity] = useState("Toronto")
  const [propertyType, setPropertyType] = useState("1BR")
  const [nightlyRate, setNightlyRate] = useState(180)
  const [occupancyRate, setOccupancyRate] = useState(72)
  const [cleaningFee, setCleaningFee] = useState(80)
  const [propertyPortfolio, setPropertyPortfolio] = useState("1")

  // Vehicle Tab State
  const [vehicleType, setVehicleType] = useState("Standard")
  const [dailyRate, setDailyRate] = useState(95)
  const [daysRented, setDaysRented] = useState(18)
  const [monthlyInsurance, setMonthlyInsurance] = useState(200)
  const [vehiclePortfolio, setVehiclePortfolio] = useState("1")

  // Property Calculations
  const propertyManagementPercent = managementTiers[propertyPortfolio]
  const grossMonthlyProperty = nightlyRate * (30 * (occupancyRate / 100))
  const estBookingsProperty = Math.round((30 * (occupancyRate / 100)) / 3.5)
  const cleaningRevenue = cleaningFee * estBookingsProperty
  const boookFeeProperty = grossMonthlyProperty * (propertyManagementPercent / 100)
  const netOwnerPayout = grossMonthlyProperty + cleaningRevenue - boookFeeProperty
  const annualProjectionProperty = netOwnerPayout * 12

  // Vehicle Calculations
  const vehicleManagementPercent = managementTiers[vehiclePortfolio]
  const grossMonthlyVehicle = dailyRate * daysRented
  const boookFeeVehicle = grossMonthlyVehicle * (vehicleManagementPercent / 100)
  const netMonthlyVehicle = grossMonthlyVehicle - boookFeeVehicle - monthlyInsurance
  const annualProjectionVehicle = netMonthlyVehicle * 12

  return (
    <section id="calculator" className="py-24 px-6 bg-background">
      <div className="container mx-auto max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-4">
            What could you be earning?
          </h2>
        </motion.div>

        <Tabs defaultValue="property" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-8">
            <TabsTrigger value="property">Property</TabsTrigger>
            <TabsTrigger value="vehicle">Vehicle</TabsTrigger>
          </TabsList>

          {/* Property Tab */}
          <TabsContent value="property">
            <div className="grid lg:grid-cols-2 gap-8">
              {/* Inputs */}
              <div className="flex flex-col gap-6 p-6 bg-card border border-border">
                {/* City */}
                <div className="flex flex-col gap-2">
                  <Label>City</Label>
                  <Select value={propertyCity} onValueChange={setPropertyCity}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Toronto">Toronto</SelectItem>
                      <SelectItem value="GTA">GTA</SelectItem>
                      <SelectItem value="USA Market">USA Market</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Property Type */}
                <div className="flex flex-col gap-2">
                  <Label>Property Type</Label>
                  <Select value={propertyType} onValueChange={setPropertyType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Studio">Studio</SelectItem>
                      <SelectItem value="1BR">1BR</SelectItem>
                      <SelectItem value="2BR">2BR</SelectItem>
                      <SelectItem value="3BR+">3BR+</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Nightly Rate */}
                <div className="flex flex-col gap-2">
                  <Label>Avg Nightly Rate: ${nightlyRate}</Label>
                  <div className="flex items-center gap-4">
                    <Input
                      type="number"
                      value={nightlyRate}
                      onChange={(e) => setNightlyRate(Number(e.target.value))}
                      className="w-24"
                      min={50}
                      max={1500}
                    />
                    <Slider
                      value={[nightlyRate]}
                      onValueChange={([v]) => setNightlyRate(v)}
                      min={50}
                      max={1500}
                      step={10}
                      className="flex-1"
                    />
                  </div>
                </div>

                {/* Occupancy Rate */}
                <div className="flex flex-col gap-2">
                  <Label>Occupancy Rate: {occupancyRate}%</Label>
                  <Slider
                    value={[occupancyRate]}
                    onValueChange={([v]) => setOccupancyRate(v)}
                    min={50}
                    max={95}
                    step={1}
                  />
                </div>

                {/* Cleaning Fee */}
                <div className="flex flex-col gap-2">
                  <Label>Cleaning Fee</Label>
                  <Input
                    type="number"
                    value={cleaningFee}
                    onChange={(e) => setCleaningFee(Number(e.target.value))}
                    className="w-full"
                    min={0}
                  />
                </div>

                {/* Number of Properties */}
                <div className="flex flex-col gap-2">
                  <Label className="flex items-center gap-2">
                    Number of Properties
                    <span className="px-2 py-0.5 text-xs font-medium bg-accent text-accent-foreground">
                      {propertyManagementPercent}% fee
                    </span>
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {portfolioOptions.map((option) => (
                      <button
                        key={option}
                        onClick={() => setPropertyPortfolio(option)}
                        className={`px-4 py-2 text-sm font-medium border transition-colors ${
                          propertyPortfolio === option
                            ? "bg-foreground text-background border-foreground"
                            : "bg-background text-foreground border-border hover:border-foreground"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Results */}
              <div className="flex flex-col gap-4 p-6 bg-[#0A0A0A] text-white">
                <h3 className="text-lg font-semibold text-white/60 mb-2">Estimated Results</h3>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">Gross Monthly Revenue</span>
                  <span className="text-xl font-bold">
                    <AnimatedNumber value={Math.round(grossMonthlyProperty)} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">Est. Bookings/Month</span>
                  <span className="text-xl font-bold">
                    <AnimatedNumber value={estBookingsProperty} />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">Cleaning Revenue</span>
                  <span className="text-xl font-bold">
                    <AnimatedNumber value={cleaningRevenue} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">BOOOK Fee ({propertyManagementPercent}%)</span>
                  <span className="text-xl font-bold text-accent">
                    -<AnimatedNumber value={Math.round(boookFeeProperty)} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-4 border-b border-white/10">
                  <span className="text-white font-semibold">Net Owner Payout</span>
                  <span className="text-2xl font-bold text-white">
                    <AnimatedNumber value={Math.round(netOwnerPayout)} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-4 bg-white/5 -mx-6 px-6 mt-2">
                  <span className="text-white font-semibold">Annual Projection</span>
                  <span className="text-3xl font-bold text-accent">
                    <AnimatedNumber value={Math.round(annualProjectionProperty)} prefix="$" />
                  </span>
                </div>

                <p className="text-xs text-white/40 mt-4">
                  Estimates are illustrative. Actual results vary by market, season, and property condition.
                </p>

                <Link
                  href="/contact"
                  className="mt-4 w-full py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors text-center"
                >
                  Get a Custom Estimate
                </Link>
              </div>
            </div>
          </TabsContent>

          {/* Vehicle Tab */}
          <TabsContent value="vehicle">
            <div className="grid lg:grid-cols-2 gap-8">
              {/* Inputs */}
              <div className="flex flex-col gap-6 p-6 bg-card border border-border">
                {/* Vehicle Type */}
                <div className="flex flex-col gap-2">
                  <Label>Vehicle Type</Label>
                  <Select value={vehicleType} onValueChange={setVehicleType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Economy">Economy</SelectItem>
                      <SelectItem value="Standard">Standard</SelectItem>
                      <SelectItem value="Premium">Premium</SelectItem>
                      <SelectItem value="Luxury">Luxury</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Daily Rate */}
                <div className="flex flex-col gap-2">
                  <Label>Daily Rental Rate: ${dailyRate}</Label>
                  <div className="flex items-center gap-4">
                    <Input
                      type="number"
                      value={dailyRate}
                      onChange={(e) => setDailyRate(Number(e.target.value))}
                      className="w-24"
                      min={20}
                      max={500}
                    />
                    <Slider
                      value={[dailyRate]}
                      onValueChange={([v]) => setDailyRate(v)}
                      min={20}
                      max={500}
                      step={5}
                      className="flex-1"
                    />
                  </div>
                </div>

                {/* Days Rented */}
                <div className="flex flex-col gap-2">
                  <Label>Days Rented/Month: {daysRented}</Label>
                  <Slider
                    value={[daysRented]}
                    onValueChange={([v]) => setDaysRented(v)}
                    min={0}
                    max={30}
                    step={1}
                  />
                </div>

                {/* Monthly Insurance */}
                <div className="flex flex-col gap-2">
                  <Label>Monthly Insurance</Label>
                  <Input
                    type="number"
                    value={monthlyInsurance}
                    onChange={(e) => setMonthlyInsurance(Number(e.target.value))}
                    className="w-full"
                    min={0}
                  />
                </div>

                {/* Number of Vehicles */}
                <div className="flex flex-col gap-2">
                  <Label className="flex items-center gap-2">
                    Number of Vehicles
                    <span className="px-2 py-0.5 text-xs font-medium bg-accent text-accent-foreground">
                      {vehicleManagementPercent}% fee
                    </span>
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {portfolioOptions.map((option) => (
                      <button
                        key={option}
                        onClick={() => setVehiclePortfolio(option)}
                        className={`px-4 py-2 text-sm font-medium border transition-colors ${
                          vehiclePortfolio === option
                            ? "bg-foreground text-background border-foreground"
                            : "bg-background text-foreground border-border hover:border-foreground"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Results */}
              <div className="flex flex-col gap-4 p-6 bg-[#0A0A0A] text-white">
                <h3 className="text-lg font-semibold text-white/60 mb-2">Estimated Results</h3>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">Gross Monthly Revenue</span>
                  <span className="text-xl font-bold">
                    <AnimatedNumber value={grossMonthlyVehicle} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">BOOOK Fee ({vehicleManagementPercent}%)</span>
                  <span className="text-xl font-bold text-accent">
                    -<AnimatedNumber value={Math.round(boookFeeVehicle)} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-white/70">Insurance</span>
                  <span className="text-xl font-bold text-red-400">
                    -<AnimatedNumber value={monthlyInsurance} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-4 border-b border-white/10">
                  <span className="text-white font-semibold">Net Monthly Payout</span>
                  <span className="text-2xl font-bold text-white">
                    <AnimatedNumber value={Math.round(netMonthlyVehicle)} prefix="$" />
                  </span>
                </div>
                
                <div className="flex justify-between items-center py-4 bg-white/5 -mx-6 px-6 mt-2">
                  <span className="text-white font-semibold">Annual Projection</span>
                  <span className="text-3xl font-bold text-accent">
                    <AnimatedNumber value={Math.round(annualProjectionVehicle)} prefix="$" />
                  </span>
                </div>

                <p className="text-xs text-white/40 mt-4">
                  Estimates are illustrative. Actual results vary by market, season, and property condition.
                </p>

                <Link
                  href="/contact"
                  className="mt-4 w-full py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors text-center"
                >
                  Get a Custom Estimate
                </Link>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  )
}
