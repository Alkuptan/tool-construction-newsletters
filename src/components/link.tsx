"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * The tool's link: Next's, without fetching the page in advance (copied from
 * Extra Works Hub, DECISIONS 0061 there). Next fetches every link that
 * scrolls into view; on the free hosting plan that is enough requests to get
 * everybody refused at busy moments. A screen is asked for when it is
 * clicked. Import this, never "next/link".
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
