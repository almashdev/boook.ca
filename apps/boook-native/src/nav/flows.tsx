import type { ComponentType } from 'react';
import { useRoute } from '@react-navigation/native';
import { FlowsBookList } from '../screens/Flows/FlowsBookList';
import { FlowsBookDetail } from '../screens/Flows/FlowsBookDetail';
import { FlowsSaved } from '../screens/Flows/FlowsSaved';
import { FlowsMyRequest } from '../screens/Flows/FlowsMyRequest';
import { FlowsOffer } from '../screens/Flows/FlowsOffer';
import { FlowsPayCard } from '../screens/Flows/FlowsPayCard';
import { FlowsPayTest } from '../screens/Flows/FlowsPayTest';
import { FlowsUnsubscribe } from '../screens/Flows/FlowsUnsubscribe';
import { FlowsContact } from '../screens/Flows/FlowsContact';
import { FlowsList } from '../screens/Flows/FlowsList';
import { FlowsCareers } from '../screens/Flows/FlowsCareers';
import { FlowsManage } from '../screens/Flows/FlowsManage';
import { FlowsSignIn } from '../screens/Flows/FlowsSignIn';
import { FlowsRewards } from '../screens/Flows/FlowsRewards';
import { FlowsAgreement } from '../screens/Flows/FlowsAgreement';
import { FlowsListing } from '../screens/Flows/FlowsListing';
import { FLOW_PATHS } from './flows-paths';

// What App.tsx needs from the flows slice: the screens to register on the stack (name, title, component) and the deep link
// config (screen name to path pattern). A screen reads its own route params, so App.tsx passes nothing.
type P = Record<string, string | undefined>;
const withParams = <C extends object>(C: ComponentType<C>) => function Routed() { const { params } = useRoute(); return <C {...((params ?? {}) as unknown as C)} />; };
const manage = function ManageRouted() { const { params } = useRoute(); const q = (params ?? {}) as P; return <FlowsManage slug={[q.s1, q.s2, q.s3, q.s4, q.s5].filter((x): x is string => !!x)} />; };
/** Local businesses and a person's own listings: one screen that draws what the server sends for the path. */
const listing = (base: string) => function ListingRouted() { const { params } = useRoute(); const q = (params ?? {}) as P; return <FlowsListing path={`${base}${q.slug ?? q.token ?? q.id ?? ''}`} />; };
const unsub = withParams<{ e?: string; t?: string; done?: string }>(FlowsUnsubscribe);

export const FLOW_SCREENS: Array<{ name: string; title: string; component: ComponentType }> = [
  { name: 'FlowsBook', title: 'Book', component: withParams<{ from?: string; to?: string; guests?: string; city?: string }>(FlowsBookList) },
  { name: 'FlowsPlace', title: '', component: withParams<{ slug: string }>(FlowsBookDetail as ComponentType<{ slug: string }>) },
  { name: 'FlowsSaved', title: 'Saved places', component: withParams<{ s?: string }>(FlowsSaved) },
  { name: 'FlowsRequest', title: 'My stay request', component: withParams<{ token: string }>(FlowsMyRequest) },
  { name: 'FlowsOffer', title: 'Your BOOOK offer', component: withParams<{ token: string; paid?: string; pay?: string }>(FlowsOffer) },
  { name: 'FlowsPayCard', title: 'Pay by card', component: withParams<{ id: string; offer?: string; back?: string }>(FlowsPayCard) },
  { name: 'FlowsPayTest', title: 'Test payment', component: withParams<{ id: string; offer?: string; back?: string }>(FlowsPayTest) },
  { name: 'FlowsUnsubscribe', title: 'Unsubscribe', component: unsub },
  { name: 'FlowsUnsubscribeLink', title: 'Unsubscribe', component: unsub },
  { name: 'FlowsContact', title: 'Contact BOOOK', component: withParams<{ role?: string; city?: string; message?: string }>(FlowsContact) },
  { name: 'FlowsList', title: 'List your property', component: FlowsList },
  { name: 'FlowsCareers', title: 'Careers', component: FlowsCareers },
  { name: 'FlowsManageHub', title: 'Guides', component: manage },
  { name: 'FlowsManage1', title: 'Guides', component: manage },
  { name: 'FlowsManage2', title: 'Guides', component: manage },
  { name: 'FlowsManage3', title: 'Guides', component: manage },
  { name: 'FlowsManage4', title: 'Guides', component: manage },
  { name: 'FlowsManage5', title: 'Guides', component: manage },
  { name: 'FlowsSignIn', title: 'Sign in', component: withParams<{ next?: string; deleted?: string; error?: string }>(FlowsSignIn) },
  { name: 'FlowsRewards', title: 'BOOOK Rewards', component: FlowsRewards },
  { name: 'FlowsAgreement', title: 'Agreement', component: withParams<{ token: string }>(FlowsAgreement) },
  { name: 'FlowsPost', title: 'Post a listing', component: listing('/post-a-listing') },
  { name: 'FlowsBusiness', title: 'Local business', component: listing('/find/b/') },
  { name: 'FlowsClaim', title: 'Your business page', component: listing('/claim/') },
  { name: 'FlowsListings', title: 'Your listings', component: listing('/account/listings') },
  { name: 'FlowsListingNew', title: 'Add a listing', component: listing('/account/listings/new') },
  { name: 'FlowsListingEdit', title: 'Your listing', component: listing('/account/listings/') }
];
/** Deep link config for these screens (merge into the `screens` of the linking config). Includes the emailed unsubscribe link. */
export const FLOW_LINKS: Record<string, string> = FLOW_PATHS;
export type { P as FlowParams };
