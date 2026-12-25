/** The narrow page of every step of a claim. */
export const ClaimFrame = ({ title, lead, children }: { title: string; lead?: string; children?: React.ReactNode }) => (
  <div className="min-h-dvh bg-white pt-28 pb-16"><div className="container mx-auto px-6 max-w-xl grid grid-cols-1 gap-5">
    <h1 className="text-3xl font-bold text-[#0A0A0A] [overflow-wrap:anywhere]">{title}</h1>{lead && <p className="text-lg text-gray-700">{lead}</p>}{children}
  </div></div>);
