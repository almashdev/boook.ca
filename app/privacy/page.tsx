"use client"

import { motion } from "framer-motion"

export default function PrivacyPage() {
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
              Privacy Policy
            </h1>
            <p className="text-muted-foreground mb-12">
              Last updated: January 2025
            </p>

            <div className="prose prose-lg text-foreground max-w-none">
              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                1. Information We Collect
              </h2>
              <p className="text-muted-foreground mb-6">
                We collect information you provide directly to us, including your name, email address, phone number, and any other information you choose to provide when using our services or contacting us.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                2. How We Use Your Information
              </h2>
              <p className="text-muted-foreground mb-6">
                We use the information we collect to provide, maintain, and improve our services, to communicate with you about our services, and to respond to your inquiries and requests.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                3. Information Sharing
              </h2>
              <p className="text-muted-foreground mb-6">
                We do not sell, trade, or otherwise transfer your personal information to third parties without your consent, except as described in this policy or as required by law.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                4. Data Security
              </h2>
              <p className="text-muted-foreground mb-6">
                We implement appropriate technical and organizational measures to protect the security of your personal information against unauthorized access, alteration, disclosure, or destruction.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                5. Your Rights
              </h2>
              <p className="text-muted-foreground mb-6">
                You have the right to access, correct, or delete your personal information. You may also request that we restrict the processing of your personal information or provide it to you in a portable format.
              </p>

              <h2 className="text-2xl font-semibold text-foreground mt-8 mb-4">
                6. Contact Us
              </h2>
              <p className="text-muted-foreground mb-6">
                If you have any questions about this Privacy Policy, please contact us at hello@boook.ca or via WhatsApp.
              </p>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
