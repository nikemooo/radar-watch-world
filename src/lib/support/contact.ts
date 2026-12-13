import { LEGAL_CONTACT_EMAIL } from "@/components/legal-page";

/**
 * Separate inbox for Pro customers, read first. Set this to the address once it
 * exists. While it is null, Pro customers use the normal support address.
 */
export const PRIORITY_SUPPORT_EMAIL: string | null = null;

export function supportEmailFor(isPro: boolean): string {
  return isPro && PRIORITY_SUPPORT_EMAIL ? PRIORITY_SUPPORT_EMAIL : LEGAL_CONTACT_EMAIL;
}
