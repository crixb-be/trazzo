import { ExternalLink } from "@/components/ui/icons";
import type { OfficialLink } from "@/lib/normativa/library";

export function OfficialSourceLinks({ links }: { links: readonly OfficialLink[] }) {
  return (
    <ul className="norm-source-links" aria-label="Fuentes oficiales">
      {links.map(({ href, label }) => (
        <li key={href}>
          <a href={href} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} aria-hidden="true" /> {label}
          </a>
        </li>
      ))}
    </ul>
  );
}
