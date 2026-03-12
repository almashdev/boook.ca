"use client"

import { motion } from "framer-motion"

export default function TermsPage() {
  return (
    <div className="pt-20">
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-3xl">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-8">
              Terms of Service
            </h1>
            <p className="text-muted-foreground mb-12">
              Last updated: January 2025
            </p>

            <div className="prose prose-lg text-foreground max-w-none">
              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                1. Acceptance of Terms
              </h2>
              <p className="text-muted-foreground mb-6">
                By accessing and using the BOOOK website and services, you accept and agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our services.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                2. Services Description
              </h2>
              <p className="text-muted-foreground mb-6">
                BOOOK provides property management, vehicle rental management, and concierge services. Specific terms for each service are outlined in individual service agreements provided upon engagement.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                3. User Responsibilities
              </h2>
              <p className="text-muted-foreground mb-6">
                You agree to provide accurate information when using our services and to comply with all applicable laws and regulations. You are responsible for maintaining the confidentiality of any account credentials.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                4. Fees and Payment
              </h2>
              <p className="text-muted-foreground mb-6">
                Management fees are calculated based on portfolio size and service type as outlined in our fee schedules. Payment terms are specified in individual service agreements.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                5. Limitation of Liability
              </h2>
              <p className="text-muted-foreground mb-6">
                BOOOK shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising from your use of our services. Our liability is limited to the fees paid for the specific service in question.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                6. Termination
              </h2>
              <p className="text-muted-foreground mb-6">
                Either party may terminate services in accordance with the terms specified in individual service agreements. Upon termination, all outstanding fees become immediately due and payable.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                7. Governing Law
              </h2>
              <p className="text-muted-foreground mb-6">
                These Terms of Service shall be governed by and construed in accordance with the laws of the Province of Ontario, Canada.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                8. Contact
              </h2>
              <p className="text-muted-foreground mb-6">
                For questions about these Terms of Service, please contact us at hello@boook.ca.
              </p>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
