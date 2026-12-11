// The parts of airwallex-payment-react-native 0.5.0 this app uses (its own types are the same). Declared here so the app
// type-checks before the package is installed; npm install of the package (package.json) is a build step.
declare module 'airwallex-payment-react-native' {
  export type PaymentResult = { status: 'success'; paymentConsentId?: string } | { status: 'inProgress' } | { status: 'cancelled' };
  export type PaymentSession = {
    type: 'OneOff' | 'RecurringWithIntent'; customerId?: string; paymentIntentId: string; currency: string; countryCode: string; amount: number; clientSecret: string;
    isBillingRequired?: boolean; autoCapture?: boolean; paymentMethods?: string[]; nextTriggeredBy?: 'merchant' | 'customer'; merchantTriggerReason?: 'scheduled' | 'unscheduled';
  };
  export function initialize(environment?: 'staging' | 'demo' | 'production' | 'preview', enableLogging?: boolean, saveLogToLocal?: boolean): Promise<void>;
  export function presentEntirePaymentFlow(session: PaymentSession): Promise<PaymentResult>;
}
