export const REGISTRATION_DOCUMENTS = {
  terms: "terms-v2",
  personalData: "personal-data-v2",
  marketing: "marketing-email-v1",
} as const;

export function acceptedRegistrationDocuments(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const choices = value as Record<string, unknown>;
  return choices.terms === REGISTRATION_DOCUMENTS.terms &&
    choices.personalData === REGISTRATION_DOCUMENTS.personalData;
}

export function registrationConsentMetadata(marketing: boolean, at = new Date().toISOString()) {
  return {
    terms_accepted_at: at,
    terms_version: REGISTRATION_DOCUMENTS.terms,
    consent_personal_data: true,
    consent_personal_data_at: at,
    consent_personal_data_version: REGISTRATION_DOCUMENTS.personalData,
    email_marketing_opt_in: marketing,
    email_marketing_opt_in_at: marketing ? at : null,
    email_marketing_consent_version: marketing ? REGISTRATION_DOCUMENTS.marketing : null,
  };
}
