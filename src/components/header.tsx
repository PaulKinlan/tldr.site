export interface HeaderProps {
  currentPath: string;
}

const NAV_LINKS = [
  { href: "/", label: "Summarize Search" },
  { href: "/news", label: "Summarize News" },
  { href: "/about", label: "About" },
];

export function Header({ currentPath }: HeaderProps) {
  const normalized = currentPath.split("?")[0] || "/";

  return (
    <header>
      <a href="#content" class="skip-link">
        Skip to content
      </a>
      <nav aria-label="Primary">
        {NAV_LINKS.map(({ href, label }) => (
          <a
            key={href}
            href={href}
            aria-current={normalized === href ? "page" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}
