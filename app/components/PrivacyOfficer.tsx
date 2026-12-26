"use client";

/* The privacy officer's contact line (Quebec Law 25): the address appears on a reader's click, never in the HTML; the contact
   form (kind « privacy ») is the way for a reader without JavaScript. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@krizaka/ui/button";
import { useI18n } from "./I18nProvider";
import { INLINE_LINK } from "./PageParts";
import { useContactHref } from "./useContactHref";
import { privacyOfficerAddress } from "@/lib/privacy-officer";

export default function PrivacyOfficer() {
  const { t } = useI18n();
  const words = t.site.legal.privacy.officer;
  const formHref = useContactHref("privacy");
  const [address, setAddress] = useState<string | null>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (address) {
      linkRef.current?.focus();
    }
  }, [address]);

  const form = (
    <Link href={formHref} className={INLINE_LINK}>
      {words.form}
    </Link>
  );

  return (
    <p>
      {address ? (
        <>
          <span>{words.revealed} : </span>
          <a ref={linkRef} href={`mailto:${address}`} className={INLINE_LINK}>
            {address}
          </a>
        </>
      ) : (
        <>
          <Button type="button" variant="secondary" size="md" onClick={() => setAddress(privacyOfficerAddress())}>
            {words.reveal}
          </Button>{" "}
          <noscript>{form}</noscript>
        </>
      )}
    </p>
  );
}
