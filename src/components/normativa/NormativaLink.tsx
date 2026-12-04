"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

export function NormativaLink(
  props: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string },
) {
  const pathname = usePathname();

  return (
    <Link
      {...props}
      prefetch={false}
      onNavigate={(event) => {
        if (pathname !== "/normativa") return;
        event.preventDefault();
        const { href } = props;
        if (href !== window.location.pathname + window.location.search) {
          window.history.pushState(null, "", href);
          if (props.scroll !== false) window.scrollTo(0, 0);
        }
      }}
    />
  );
}
