import type { ComponentType, ReactNode } from 'react';

/** The head of a staff portal's first screen (almash REQ-157): date and greeting, what needs a person, the buttons used
 *  most and one tile per queue. Server safe, no script. Colours come from the brand's tokens (today.css). */
export interface TodayTile { label: string; value: number; href: string; note?: string; icon?: ReactNode; urgent?: boolean }
export interface TodayAction { label: string; href: string }
type LinkLike = ComponentType<{ href: string; className?: string; children: ReactNode }> | 'a';

export function TodayHero({ eyebrow, title, lead, actions = [], tiles, link: A = 'a' }: { eyebrow: string; title: string; lead: string; actions?: TodayAction[]; tiles: TodayTile[]; link?: LinkLike }) {
  return (
    <section className="today-hero">
      <p className="today-hero__eyebrow">{eyebrow}</p>
      <h1 className="today-hero__title">{title}</h1>
      <p className="today-hero__lead">{lead}</p>
      {actions.length > 0 && <div className="today-hero__actions">{actions.map((a) => <A key={a.href} href={a.href} className="today-hero__action">{a.label}</A>)}</div>}
      <div className="today-hero__tiles">{tiles.map((t) => (
        <A key={t.label} href={t.href} className={`today-tile${t.urgent && t.value > 0 ? ' is-urgent' : ''}${t.value === 0 ? ' is-clear' : ''}`}>
          {t.icon && <span className="today-tile__icon" aria-hidden="true">{t.icon}</span>}
          <span className="today-tile__label">{t.label}</span>
          <span className="today-tile__value">{t.value}</span>
          {t.note && <span className="today-tile__note">{t.note}</span>}
        </A>))}</div>
    </section>
  );
}
