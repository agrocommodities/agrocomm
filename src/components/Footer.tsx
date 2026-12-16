import Image from "next/image";
import Link from "next/link";
import { footerSections, legalLinks, siteSlogan, socialLinks } from "@/config";

export default function Footer() {
  const activeSocialLinks = socialLinks.filter((s) => s.href);

  return (
    <footer className="bg-alt-background border-t border-white/10 text-sm">
      <div className="max-w-7xl mx-auto px-4 xl:px-0">
        <div className="grid gap-10 py-10 lg:grid-cols-[2fr_3fr] lg:py-12">
          <div className="flex flex-col items-start gap-4">
            <Link href="/" className="flex items-center gap-3">
              <Image src="/images/logo.svg" alt="" width={48} height={48} />
              <span>
                <span className="block text-2xl font-bold leading-tight">
                  AgroComm
                </span>
                <span className="block text-green-400">{siteSlogan}</span>
              </span>
            </Link>
            <p className="max-w-sm leading-relaxed text-white/60">
              Cotações, notícias e classificados do agronegócio brasileiro em um
              só lugar.
            </p>

            {activeSocialLinks.length > 0 && (
              <ul aria-label="Redes sociais" className="flex flex-wrap gap-2">
                {activeSocialLinks.map((social) => (
                  <li key={social.name}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${social.name} (abre em nova aba)`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/5 text-white/70 transition-colors hover:bg-green-500/15 hover:text-green-400"
                    >
                      <social.icon className="h-5 w-5" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <nav
            aria-label="Rodapé"
            className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3"
          >
            {footerSections.map((section) => (
              <section key={section.name} aria-label={section.name}>
                <h2 className="mb-2 font-bold">{section.name}</h2>
                <ul>
                  {section.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        prefetch={false}
                        className="inline-block py-1.5 text-white/60 transition-colors hover:text-green-400"
                      >
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/10 py-5 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} AgroComm. Todos os direitos
            reservados.
          </p>
          <ul className="flex gap-5">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  prefetch={false}
                  className="inline-block py-1 transition-colors hover:text-green-400"
                >
                  {link.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
