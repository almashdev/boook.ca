import { Home, Car, Sparkles } from "lucide-react"

const services = [
  {
    icon: Home,
    title: "Property Management",
    description: "Full-service Airbnb management. Listing to payout.",
  },
  {
    icon: Car,
    title: "Vehicle Management",
    description: "Day to day rental operations. Your car earns while it sits.",
  },
  {
    icon: Sparkles,
    title: "Concierge Services",
    description: "Premium experiences for your guests.",
  },
]

export function ServicesSection() {
  return (
    <section className="py-14 md:py-24 px-6 bg-white">
      <div className="container mx-auto">
        <div className="grid md:grid-cols-3 gap-8">
          {services.map((service) => (
            <div
              key={service.title}
              className="p-8 border border-gray-200 bg-white"
            >
              <service.icon className="w-10 h-10 text-[#C9A84C] mb-6" />
              <h2 className="text-xl font-semibold text-[#0A0A0A] mb-3">
                {service.title}
              </h2>
              <p className="text-gray-600">
                {service.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
