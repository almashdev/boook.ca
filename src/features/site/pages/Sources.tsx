/** Where the rules on a guide were read, and the day they were checked. */
export const Sources = ({ checked, links, limit }: { checked: string; limit: string; links: Array<[label: string, href: string]> }) => (
  <>
    <h2>Where we read this</h2>
    <p>Checked on {checked}. {limit}</p>
    <ul>{links.map(([label, href]) => <li key={href}><a href={href} rel="noopener">{label}</a></li>)}</ul>
  </>
);
