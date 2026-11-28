/* The privacy officer's address (Quebec Law 25) is never written whole: address harvesters read the HTML and mail it
   directly (krizaka-internal#5222). The mailbox and the domain live apart, and only a reader's click joins them
   (app/components/PrivacyOfficer.tsx). Without JavaScript the line links the contact form with the privacy kind. */

export const PRIVACY_OFFICER_MAILBOX = "confidentialite";
const PRIVACY_OFFICER_DOMAIN = "krizaka.com";

export const privacyOfficerAddress = (): string => [PRIVACY_OFFICER_MAILBOX, PRIVACY_OFFICER_DOMAIN].join("@");
