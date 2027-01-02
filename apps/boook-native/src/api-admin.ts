// Typed calls for the admin slice on the kit client (server: src/server/mobile/admin.ts). Pure TypeScript, no React
// Native import. Shapes are the ones the site's /admin pages read through the database door.
import type { SettingForm } from '../../../src/lib/settings-form';
import { query, seg, type Answer } from '@almash/kit/native-app/api-core';
import type { ReplyChannelRow } from '@almash/kit/reply-watch/model';
import type { AgentOverview } from './screens/Admin/agents-model';
import type { LensOverview } from './screens/Admin/AdminLens';

export type Client = { get: <T>(path: string) => Promise<Answer<T>>; post: <T>(path: string, body?: unknown) => Promise<Answer<T>> };
export type Msg = { message?: string };

export interface ListingRow { id: string; slug: string; title: string; category: string; status: string; is_sample: boolean; city: string | null; price_cents: number; price_unit: string; available: boolean; updated_at: string; image?: string }
export type Listing = Record<string, unknown> & { id: string; title: string };
export interface ListingPage { listing: Listing | null; cities: Array<{ id: string; name: string }>; areas: Array<{ id: string; name: string }>; types: Array<{ id: string; label: string }>;
  feeds: { ical_token: string; feeds: Array<{ id: string; name: string; url: string; last_ok_at: string | null; last_error: string | null; fails_in_row: number; events: number }> } | null; owners: { owners: Array<{ id: string; name: string }> } | null }
export interface AuditRow { id: number; at: string; action: string; subject: string | null; target: string | null; via: string | null; actor: string }
export interface OutboxRow { id: string; subject: string; category: string; status: string; attempts: number; provider: string | null; created_at: string; sent_at: string | null; last_error: string | null }
export interface Health { schema: number; outbox: { queued: number; stale: number; failed_today: number; sent_today: number }; cache: { rows: number; hits: number }; gazetteer: number; line_set: boolean;
  local_admin: { enabled: boolean; last_used_at: string | null }; client_errors: Array<{ at: string; path: string; message: string; count: number }>;
  bugs: Array<{ id: string; page: string; body: string; status: string; created_at: string; by: string | null }>; owner_steps: Array<{ code: string; title: string; detail: string; done_at: string | null }>;
  jobs: Array<{ name: string; last_ok_at: string | null; last_did_at?: string | null; last_did?: string | null; last_error: string | null; last_error_at: string | null }> }
export interface Stuck { settings: { on?: boolean; idle_minutes?: number; errors?: number } | null; routes: Array<{ portal: string; route: string; shown: number; guide: number; snooze: number; idle: number; errors: number; loop: number; last: string }> }
export interface HealthPage { health: Health; stuck: Stuck; cache: { memory: number; database: number; built: number; lastGood: number } }
export interface ScoreCard { staff_id: string; name: string; role: string; [k: string]: unknown }
export interface Kpis { week: string; cards: ScoreCard[]; leaderboard: Array<Record<string, unknown>> }
export interface Payouts { banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; owner: string | null }>; waiting: Array<{ id: string; owner: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean }>; failed: Array<{ id: string; reference: string; amount_cents: number; error: string | null }>; on: boolean }
export interface Tier { code: string; name: string; min_points: number; occasion_pct: number; perks: string[] }
export interface Rewards { settings: Record<string, unknown>; tiers: Tier[]; actions: Array<{ code: string; label: string; points: number; on_off: boolean }>; members: Array<{ id: string; name: string | null; email: string | null; balance: number; points_12m: number; tier: string }>; recent: Array<{ id: number; name: string | null; kind: string; points: number; label: string; at: string; by: string | null }> }
export interface Seo { facts: Array<{ slug: string; name: string; population: number | null; lat: number | null; lng: number | null }>; cities: Array<{ id: string; name: string; region: string; active: boolean; properties: number }>; pages: Array<{ path: string; title: string; lastmod: string }>; indexnow: Array<{ path: string; queued_at: string; sent_at: string | null; outcome: string | null }>; search_console: unknown }
export interface Gsc { link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null; clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; inspected_last: number }; vault: boolean;
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>; queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>; coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>; rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }> }
export interface SeoPage { seo: Seo; gsc: Gsc }
export interface Setting { key: string; value: unknown; label: string; is_public: boolean; updated_at: string; form: SettingForm }
export interface EmailRule { template: string; label: string | null; default: 'now' | 'digest' | 'off'; mine: 'now' | 'digest' | 'off' | null; locked: boolean }
export interface SettingsPage { rows: Setting[]; email_rules: EmailRule[] }
export interface StaffRow { id: string; name: string; role: string; owner: boolean; active: boolean; last_sign_in_at: string | null }
export interface PayTerm { id: string; name: string; role: string; salary_cents: number | null; hourly_cents: number | null; currency: string | null; commission_bps: number | null; note: string | null; updated_at: string | null }
export interface PayTerms { currency: string; rules: { sales_low_bps: number; sales_mid_bps: number; sales_high_bps: number; mid_nights: number; high_nights: number }; people: PayTerm[] }
export interface StaffPage { staff: StaffRow[]; terms: PayTerms }
export interface TaxRule { id: string; city_id: string | null; code: string; label: string; rate_bps: number; base: string; max_nights: number | null; active: boolean }
export interface Taxes { rules: TaxRule[]; cities: Array<{ id: string; name: string }> }
export interface TermsRow { id: number; audience: string; title: string; summary: string; url: string; published_at: string; by: string | null; acks: number }
export interface Scene { caption: string; say?: string; points?: string[]; visual?: unknown; image?: unknown }
export interface Academy { settings: { pass_bps: number; gate: boolean; updated_at: string }; paths: Array<{ code: string; title: string; blurb: string; roles: string[]; sections: string[] }>;
  sections: Array<{ slug: string; title: string; blurb: string; edited: boolean; edited_at: string | null; lessons: Array<{ id: string; sort: number; title: string; scenes: Scene[] }>; questions: Array<{ id: string; sort: number; prompt: string; options: string[]; answer: number; explain: string }> }>;
  progress: Array<{ staff_id: string; name: string; role: string; total: number; passed: number; attempts: number; last_at: string | null }> }
export type Slide = { kind: 'title' | 'points' | 'text' | 'figures' | 'updates'; title: string; subtitle?: string; points?: string[]; body?: string; figures?: Array<{ label: string; value: string; source: string }>; count?: number; note?: string };
export interface Deck { deck: { business: string; title: string; asOf?: string; slides: Slide[] }; updates: Array<{ id: string; title: string; date: string | null; summary: string; points: string[] }> }
export interface LibItem { id: string; title: string; kind: string; version: number; file_kind: 'pdf' | 'link'; updated_at: string; updated_on: string; link_url: string | null; archived?: boolean; history?: Array<{ id: string; version: number; file_kind: string; link_url: string | null; note: string | null; created_at: string; uploaded_by: string | null }> }
export interface Investors { library: { kinds: Array<{ key: string; label: string; items: LibItem[] }> }; investors: Array<{ id: string; name: string; email: string; status: 'active' | 'paused' | 'ended'; note: string | null; created_at: string; last_seen_at: string | null }> }
export interface Incident { id: string; number: number; title: string; detail: string | null; status: 'open' | 'healing' | 'healed' | 'escalated'; money: boolean; last_seen: string; attempts: number; healed_at: string | null; healed_by: string | null; escalation_reason: string | null; resolution_note: string | null; tried: Array<{ at: string; action: string; playbook: string | null; result: string; verified: boolean | null }> }
export interface Heal { enabled: boolean; counts: { open: number; escalated: number; healed_7d: number; healed_by_playbook_7d: number; attempts_7d: number }; incidents: Incident[];
  playbooks: Array<{ id: string; title: string; action_label: string; enabled: boolean; successes: number; failures: number; disabled_reason: string | null }>; actions: Array<{ key: string; label: string }>;
  server: { reported_at: string | null; web_tag: string | null; web_health: string | null; disk_pct: number | null; cert_days: number | null };
  crawlers?: { day: Array<{ engine: 'google' | 'bing'; hits: number; e5xx: number; slow: number; avg_ms: number }>; days: Array<{ day: string; hits: number; e5xx: number }>; failing: Array<{ path: string; status: number; count: number; last: string }> }; note: string }

export type Upload = <T>(path: string, form: FormData) => Promise<Answer<T>>;
export type VersionLink = { kind: 'pdf' | 'link'; url: string };

export function createAdminApi(c: Client, up?: Upload) {
  const A = '/admin';
  return {
    listings: () => c.get<ListingRow[]>(`${A}/listings`),
    addresses: (q: string) => c.get<Array<{ label: string; city_id: string | null }>>(`${A}/addresses?q=${encodeURIComponent(q)}`),
    listing: (id: string) => c.get<ListingPage>(`${A}/listings/${seg(id)}`),
    saveListing: (b: Record<string, unknown>) => c.post<{ id: string }>(`${A}/listings/save`, b),
    setOwner: (listing_id: string, owner_id: string) => c.post<Msg>(`${A}/listings/owner`, { listing_id, owner_id }),
    addFeed: (listing_id: string, name: string, url: string) => c.post<Msg>(`${A}/listings/feeds/add`, { listing_id, name, url }),
    removeFeed: (id: string) => c.post<Msg>(`${A}/listings/feeds/remove`, { id }),
    logs: () => c.get<AuditRow[]>(`${A}/logs`),
    email: () => c.get<OutboxRow[]>(`${A}/email`),
    health: () => c.get<HealthPage>(`${A}/health`),
    ownerStep: (code: string, done: boolean) => c.post<Msg>(`${A}/health/owner-step`, { code, done }),
    bugClose: (id: string, status: 'fixed' | 'closed') => c.post<Msg>(`${A}/health/bug-close`, { id, status }),
    kpis: (week = '') => c.get<Kpis>(`${A}/kpis${query({ week })}`),
    payouts: () => c.get<Payouts>(`${A}/payouts`),
    payoutSwitch: (on: boolean) => c.post<Msg>(`${A}/payouts/switch`, { on }),
    bankVerify: (id: string) => c.post<Msg>(`${A}/payouts/bank-verify`, { id }),
    payoutApprove: (id: string) => c.post<Msg>(`${A}/payouts/approve`, { id }),
    rewards: () => c.get<Rewards>(`${A}/rewards`),
    saveTier: (b: { code: string; name: string; min_points: string; occasion_pct: string; perks: string }) => c.post<Msg>(`${A}/rewards/tier`, b),
    saveAction: (code: string, points: string, on: boolean) => c.post<Msg>(`${A}/rewards/action`, { code, points, on }),
    adjustPoints: (email: string, points: string, reason: string) => c.post<Msg>(`${A}/rewards/adjust`, { email, points, reason }),
    seo: () => c.get<SeoPage>(`${A}/seo`),
    setCity: (id: string, active: boolean) => c.post<Msg>(`${A}/seo/city`, { id, active }),
    saveFacts: (b: { slug: string; population: string; lat: string; lng: string; source: string }) => c.post<Msg>(`${A}/seo/facts`, b),
    gscConnect: () => c.post<{ url: string }>(`${A}/seo/connect`, {}),
    gscDisconnect: () => c.post<Msg>(`${A}/seo/disconnect`, {}),
    settings: () => c.get<SettingsPage>(`${A}/settings`),
    setSetting: (key: string, fields: Record<string, string | boolean | string[]>) => c.post<Msg>(`${A}/settings/set`, { key, fields }),
    setEmailRule: (template: string, mode: string) => c.post<Msg>(`${A}/settings/email-rule`, { template, mode }),
    staff: () => c.get<StaffPage>(`${A}/staff`),
    savePay: (b: Record<string, string>) => c.post<Msg>(`${A}/staff/pay`, b),
    taxes: () => c.get<Taxes>(`${A}/taxes`),
    saveTax: (b: Record<string, unknown>) => c.post<Msg>(`${A}/taxes/save`, b),
    terms: () => c.get<TermsRow[]>(`${A}/terms`),
    publishTerms: (b: { audience: string; url: string; title: string; summary: string }) => c.post<Msg>(`${A}/terms/publish`, b),
    academy: () => c.get<Academy>(`${A}/academy`),
    saveAcademy: (b: Record<string, unknown>) => c.post<Msg>(`${A}/academy/save`, b),
    deck: () => c.get<Deck>(`${A}/deck`),
    investors: () => c.get<Investors>(`${A}/investors`),
    saveInvestor: (b: Record<string, string>) => c.post<{ message: string }>(`${A}/investors/save-investor`, b),
    sendInvestorLink: (id: string, name: string) => c.post<{ message: string }>(`${A}/investors/send-link`, { id, name }),
    saveDocument: (b: Record<string, string>) => c.post<{ message: string }>(`${A}/investors/save-document`, b),
    /** A PDF from the document picker, sent as multipart (the server caps it at 20 MB and reads its type from the bytes). */
    uploadDocument: (form: FormData) => (up ? up<{ message: string }>(`${A}/investors/upload`, form) : Promise.resolve<Answer<{ message: string }>>({ ok: false, code: 'refused', error: 'Uploads are not available in this build of the app.' })),
    investorVersion: (id: string) => c.get<VersionLink>(`${A}/investors/version/${seg(id)}`),
    archiveDocument: (item: string, archived: boolean) => c.post<{ message: string }>(`${A}/investors/archive`, { item, archived: String(archived) }),
    heal: () => c.get<Heal>(`${A}/self-healing`),
    replyChannels: () => c.get<ReplyChannelRow[]>(`${A}/reply-channels`),
    agents: () => c.get<AgentOverview>(`${A}/agents`),
    agentAct: (b: Record<string, string>) => c.post<Msg>(`${A}/agents/act`, b),
    lens: () => c.get<LensOverview>(`${A}/lens`),
    healResolve: (incident: string, note: string) => c.post<{ message: string }>(`${A}/self-healing/resolve`, { incident, note }),
    healSaveFix: (incident: string, action: string) => c.post<{ message: string }>(`${A}/self-healing/save-fix`, { incident, action }),
    healToggle: (id: string, enabled: boolean) => c.post<{ message: string }>(`${A}/self-healing/toggle`, { id, enabled }),
    breakGlassStatus: () => c.get<{ hub_up: boolean }>(`${A}/break-glass`),
    breakGlassSignIn: (password: string, code: string) => c.post<{ token: string; expires_in_minutes: number }>(`${A}/break-glass/sign-in`, { password, code })
  };
}
export type AdminApi = ReturnType<typeof createAdminApi>;
