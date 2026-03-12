"use client"

import { useState, useMemo } from "react"
import { motion } from "framer-motion"
import Link from "next/link"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Slider } from "@/components/ui/slider"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// Property fee tiers
const propertyFeeTiers = {
  "1": 35,
  "2-3": 28,
  "4-6": 22,
  "7-10": 18,
  "11+": 15,
}

// Vehicle fee tiers (same as property)
const vehicleFeeTiers = {
  "1": 35,
  "2-3": 28,
  "4-6": 22,
  "7-10": 18,
  "11+": 15,
}

export default function CalculatorPage() {
  // Property calculator state
  const [propertyCity, setPropertyCity] = useState("toronto")
  const [propertyType, setPropertyType] = useState("1br")
  const [nightlyRate, setNightlyRate] = useState([150])
  const [occupancyRate, setOccupancyRate] = useState([72])
  const [cleaningFee, setCleaningFee] = useState([75])
  const [propertyCount, setPropertyCount] = useState("1")

  // Vehicle calculator state
  const [vehicleType, setVehicleType] = useState("standard")
  const [dailyRate, setDailyRate] = useState([75])
  const [daysRented, setDaysRented] = useState([18])
  const [insuranceCost, setInsuranceCost] = useState([200])
  const [vehicleCount, setVehicleCount] = useState("1")

  // Property calculations
  const propertyResults = useMemo(() => {
    const nightsPerMonth = 30
    const bookedNights = Math.round(nightsPerMonth * (occupancyRate[0] / 100))
    const turnovers = Math.round(bookedNights / 3) // Assume average 3-night stays
    
    const grossRevenue = bookedNights * nightlyRate[0]
    const cleaningRevenue = turnovers * cleaningFee[0]
    const totalGross = grossRevenue + cleaningRevenue
    
    const feePercent = propertyFeeTiers[propertyCount as keyof typeof propertyFeeTiers]
    const managementFee = totalGross * (feePercent / 100)
    const netPayout = totalGross - managementFee
    const annualProjection = netPayout * 12

    return {
      grossMonthly: totalGross,
      feePercent,
      managementFee,
      netPayout,
      annualProjection,
    }
  }, [nightlyRate, occupancyRate, cleaningFee, propertyCount])

  // Vehicle calculations
  const vehicleResults = useMemo(() => {
    const grossRevenue = daysRented[0] * dailyRate[0]
    const feePercent = vehicleFeeTiers[vehicleCount as keyof typeof vehicleFeeTiers]
    const managementFee = grossRevenue * (feePercent / 100)
    const netPayout = grossRevenue - managementFee - insuranceCost[0]
    const annualProjection = netPayout * 12

    return {
      grossMonthly: grossRevenue,
      feePercent,
      managementFee,
      insuranceDeduction: insuranceCost[0],
      netPayout,
      annualProjection,
    }
  }, [dailyRate, daysRented, insuranceCost, vehicleCount])

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency: 'CAD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value)
  }

  return (
    <div className="pt-20">
      {/* Hero */}
      <section className="py-16 px-6 bg-background">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4"
          >
            Income Calculator
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-lg text-muted-foreground"
          >
            Estimate your potential earnings with BOOOK management.
          </motion.p>
        </div>
      </section>

      {/* Calculator */}
      <section className="py-12 px-6 bg-secondary">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <Tabs defaultValue="property" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-8 bg-background">
                <TabsTrigger value="property" className="data-[state=active]:bg-foreground data-[state=active]:text-background">
                  Property
                </TabsTrigger>
                <TabsTrigger value="vehicle" className="data-[state=active]:bg-foreground data-[state=active]:text-background">
                  Vehicle
                </TabsTrigger>
              </TabsList>

              {/* Property Tab */}
              <TabsContent value="property">
                <div className="grid lg:grid-cols-2 gap-8">
                  {/* Inputs */}
                  <div className="bg-card border border-border p-8">
                    <h3 className="text-lg font-semibold text-foreground mb-6">
                      Property Details
                    </h3>
                    
                    <div className="flex flex-col gap-6">
                      {/* City */}
                      <div className="flex flex-col gap-2">
                        <Label>City / Market</Label>
                        <Select value={propertyCity} onValueChange={setPropertyCity}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="toronto">Toronto</SelectItem>
                            <SelectItem value="gta">GTA (Other)</SelectItem>
                            <SelectItem value="usa">USA Market</SelectItem>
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
                            <SelectItem value="studio">Studio</SelectItem>
                            <SelectItem value="1br">1 Bedroom</SelectItem>
                            <SelectItem value="2br">2 Bedroom</SelectItem>
                            <SelectItem value="3br">3+ Bedroom</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Nightly Rate */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <Label>Average Nightly Rate</Label>
                          <span className="text-sm font-medium text-foreground">
                            {formatCurrency(nightlyRate[0])}
                          </span>
                        </div>
                        <Slider
                          value={nightlyRate}
                          onValueChange={setNightlyRate}
                          min={50}
                          max={500}
                          step={10}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>$50</span>
                          <span>$500</span>
                        </div>
                      </div>

                      {/* Occupancy Rate */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <Label>Occupancy Rate</Label>
                          <span className="text-sm font-medium text-foreground">
                            {occupancyRate[0]}%
                          </span>
                        </div>
                        <Slider
                          value={occupancyRate}
                          onValueChange={setOccupancyRate}
                          min={50}
                          max={95}
                          step={1}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>50%</span>
                          <span>95%</span>
                        </div>
                      </div>

                      {/* Cleaning Fee */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <Label>Cleaning Fee per Turnover</Label>
                          <span className="text-sm font-medium text-foreground">
                            {formatCurrency(cleaningFee[0])}
                          </span>
                        </div>
                        <Slider
                          value={cleaningFee}
                          onValueChange={setCleaningFee}
                          min={25}
                          max={200}
                          step={5}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>$25</span>
                          <span>$200</span>
                        </div>
                      </div>

                      {/* Number of Properties */}
                      <div className="flex flex-col gap-2">
                        <Label>Number of Properties</Label>
                        <Select value={propertyCount} onValueChange={setPropertyCount}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">1 property</SelectItem>
                            <SelectItem value="2-3">2-3 properties</SelectItem>
                            <SelectItem value="4-6">4-6 properties</SelectItem>
                            <SelectItem value="7-10">7-10 properties</SelectItem>
                            <SelectItem value="11+">11+ properties</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          More properties = lower management fee
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Results */}
                  <div className="bg-[#0A0A0A] p-8 text-white">
                    <h3 className="text-lg font-semibold mb-6">
                      Estimated Earnings
                    </h3>

                    <div className="flex flex-col gap-6">
                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-white/60">Gross Monthly Revenue</span>
                        <span className="text-xl font-semibold">
                          {formatCurrency(propertyResults.grossMonthly)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-white/60">
                          BOOOK Management Fee ({propertyResults.feePercent}%)
                        </span>
                        <span className="text-white/80">
                          -{formatCurrency(propertyResults.managementFee)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-lg font-medium">Net Monthly Payout</span>
                        <span className="text-2xl font-bold text-[#C9A84C]">
                          {formatCurrency(propertyResults.netPayout)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-white/60">Annual Projection</span>
                        <span className="text-xl font-semibold">
                          {formatCurrency(propertyResults.annualProjection)}
                        </span>
                      </div>
                    </div>

                    <p className="mt-8 text-xs text-white/40">
                      Estimates are illustrative. Actual results vary by market, season, and property condition.
                    </p>
                  </div>
                </div>
              </TabsContent>

              {/* Vehicle Tab */}
              <TabsContent value="vehicle">
                <div className="grid lg:grid-cols-2 gap-8">
                  {/* Inputs */}
                  <div className="bg-card border border-border p-8">
                    <h3 className="text-lg font-semibold text-foreground mb-6">
                      Vehicle Details
                    </h3>
                    
                    <div className="flex flex-col gap-6">
                      {/* Vehicle Type */}
                      <div className="flex flex-col gap-2">
                        <Label>Vehicle Type</Label>
                        <Select value={vehicleType} onValueChange={setVehicleType}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="economy">Economy</SelectItem>
                            <SelectItem value="standard">Standard</SelectItem>
                            <SelectItem value="premium">Premium</SelectItem>
                            <SelectItem value="luxury">Luxury / Exotic</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Daily Rate */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <Label>Daily Rental Rate</Label>
                          <span className="text-sm font-medium text-foreground">
                            {formatCurrency(dailyRate[0])}
                          </span>
                        </div>
                        <Slider
                          value={dailyRate}
                          onValueChange={setDailyRate}
                          min={30}
                          max={500}
                          step={5}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>$30</span>
                          <span>$500</span>
                        </div>
                      </div>

                      {/* Days Rented */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <Label>Days Rented per Month</Label>
                          <span className="text-sm font-medium text-foreground">
                            {daysRented[0]} days
                          </span>
                        </div>
                        <Slider
                          value={daysRented}
                          onValueChange={setDaysRented}
                          min={0}
                          max={30}
                          step={1}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>0</span>
                          <span>30</span>
                        </div>
                      </div>

                      {/* Insurance Cost */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <Label>Monthly Insurance Cost</Label>
                          <span className="text-sm font-medium text-foreground">
                            {formatCurrency(insuranceCost[0])}
                          </span>
                        </div>
                        <Slider
                          value={insuranceCost}
                          onValueChange={setInsuranceCost}
                          min={50}
                          max={500}
                          step={10}
                          className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>$50</span>
                          <span>$500</span>
                        </div>
                      </div>

                      {/* Number of Vehicles */}
                      <div className="flex flex-col gap-2">
                        <Label>Number of Vehicles</Label>
                        <Select value={vehicleCount} onValueChange={setVehicleCount}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">1 vehicle</SelectItem>
                            <SelectItem value="2-3">2-3 vehicles</SelectItem>
                            <SelectItem value="4-6">4-6 vehicles</SelectItem>
                            <SelectItem value="7-10">7-10 vehicles</SelectItem>
                            <SelectItem value="11+">11+ vehicles</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          More vehicles = lower management fee
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Results */}
                  <div className="bg-[#0A0A0A] p-8 text-white">
                    <h3 className="text-lg font-semibold mb-6">
                      Estimated Earnings
                    </h3>

                    <div className="flex flex-col gap-6">
                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-white/60">Gross Monthly Revenue</span>
                        <span className="text-xl font-semibold">
                          {formatCurrency(vehicleResults.grossMonthly)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-white/60">
                          BOOOK Fee ({vehicleResults.feePercent}%)
                        </span>
                        <span className="text-white/80">
                          -{formatCurrency(vehicleResults.managementFee)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-white/60">Insurance Deduction</span>
                        <span className="text-white/80">
                          -{formatCurrency(vehicleResults.insuranceDeduction)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center pb-4 border-b border-white/10">
                        <span className="text-lg font-medium">Net Monthly Payout</span>
                        <span className="text-2xl font-bold text-[#C9A84C]">
                          {formatCurrency(vehicleResults.netPayout)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-white/60">Annual Projection</span>
                        <span className="text-xl font-semibold">
                          {formatCurrency(vehicleResults.annualProjection)}
                        </span>
                      </div>
                    </div>

                    <p className="mt-8 text-xs text-white/40">
                      Estimates are illustrative. Actual results vary by vehicle type, market demand, and condition.
                    </p>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-6 bg-background">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-4">
              Want a custom estimate?
            </h2>
            <p className="text-muted-foreground mb-8">
              Our team can provide a detailed analysis based on your specific property or vehicle.
            </p>
            <Link
              href="/contact"
              className="inline-block px-8 py-4 bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors"
            >
              Get a Custom Estimate
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
