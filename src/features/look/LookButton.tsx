import { btn2 } from '@/features/portal/styles';

/** Opens the account of a person, a partner's page or the portal as a role, read only (an Admin's button). */
export function LookButton({ customer, partner, role, label = 'View as' }: { customer?: string; partner?: string; role?: string; label?: string }) {
  return (<form method="post" action="/staff/view-as">{customer && <input type="hidden" name="customer_id" value={customer} />}{partner && <input type="hidden" name="partner_id" value={partner} />}{role && <input type="hidden" name="role" value={role} />}
    <button className={btn2}>{label}</button></form>);
}
