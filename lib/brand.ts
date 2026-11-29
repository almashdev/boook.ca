// This site's brand for emails and the Admin portal. Addresses can be
// changed per environment without a code change (see .env.local.example).
export const BRAND = {
  name: "BOOOK",
  website: "https://boook.ca",
  tagline: "Stays, vehicles and experiences across Toronto, the GTA and US markets.",
  headerBg: "#0A0A0A",
  headerTextColor: "#FFFFFF",
  accentColor: "#C9A84C",
  ctaTextColor: "#0A0A0A",
  from: process.env.EMAIL_FROM ?? "BOOOK <noreply@boook.ca>",
  replyTo: process.env.EMAIL_REPLY_TO ?? "info@boook.ca",
  notifyTo: process.env.LEAD_NOTIFY_TO ?? "info@boook.ca",
}

export type Brand = typeof BRAND
