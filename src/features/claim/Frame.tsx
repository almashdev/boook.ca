/** The narrow page of every step of a claim, and of a document to sign (`wide`: the PDF needs the room). */
export const ClaimFrame = ({ title, lead, wide, children }: { title: string; lead?: string; wide?: boolean; children?: React.ReactNode }) => (
  <div className="min-h-dvh bg-white pt-28 pb-16"><div className={`container mx-auto ${wide ? 'px-4 md:px-6 max-w-3xl' : 'px-6 max-w-xl'} grid grid-cols-1 gap-5`}>
    <h1 className="text-3xl font-bold text-[#0A0A0A] [overflow-wrap:anywhere]">{title}</h1>{lead && <p className="text-lg text-gray-700">{lead}</p>}{children}
  </div></div>);
