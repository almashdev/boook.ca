
const steps = [
  {
    number: "1",
    title: "You List",
    description: "Share your property or vehicle with us",
  },
  {
    number: "2",
    title: "We Manage",
    description: "We handle everything. Guests, logistics, maintenance.",
  },
  {
    number: "3",
    title: "You Earn",
    description: "Receive monthly payouts and reporting.",
  },
]

export function HowItWorks() {
  return (
    <section className="py-14 md:py-24 px-6 bg-[#0A0A0A]">
      <div className="container mx-auto">
        <div
          className="text-center mb-10 md:mb-16"
        >
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white mb-4">
            How It Works
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-12">
          {steps.map((step) => (
            <div
              key={step.number}
              className="relative"
            >
              <span className="text-8xl font-bold text-white/8 absolute -top-4 -left-2 select-none">
                {step.number}
              </span>
              <div className="relative pt-10">
                <h3 className="text-2xl font-semibold text-white mb-4">
                  {step.title}
                </h3>
                <p className="text-white/60 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
