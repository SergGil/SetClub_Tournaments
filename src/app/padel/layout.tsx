import type { Metadata } from "next";

import { PADEL_IS_PUBLIC } from "@/lib/site";

/**
 * Only here for the metadata: while padel is closed to visitors, every
 * /padel page is `noindex` (see PADEL_IS_PUBLIC). Pages don't set `robots`
 * themselves, so they inherit this. `follow` stays on - their links lead to
 * public pages too.
 */
export const metadata: Metadata = PADEL_IS_PUBLIC ? {} : { robots: { index: false, follow: true } };

export default function PadelLayout({ children }: { children: React.ReactNode }) {
  return children;
}
