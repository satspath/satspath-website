import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildPageMetadata } from "../../../lib/site";
import { guides } from "../guides";

type GuidePageProps = { params: Promise<{ slug: string }> };

function getGuide(slug: string) {
  const guide = guides.find(({ path }) => path === `/guides/${slug}`);
  if (!guide) notFound();
  return guide;
}

export function generateStaticParams() {
  return guides.map(({ path }) => ({ slug: path.slice("/guides/".length) }));
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const guide = getGuide((await params).slug);
  return buildPageMetadata(`${guide.title} | SatsPath`, guide.description, guide.path, "article");
}

export default async function GuidePage({ params }: GuidePageProps) {
  const guide = getGuide((await params).slug);

  return (
    <main className="guide-page">
      <nav aria-label="Guide navigation"><Link href="/#journal">← SatsPath guides</Link></nav>
      <article>
        <h1>{guide.title}</h1>
        <p className="guide-intro">{guide.description}</p>
        {guide.sections.map(({ title, body }) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
        <p><a href={guide.source.url}>{guide.source.label} ↗</a></p>
      </article>
      <nav className="guide-related" aria-label="Related guides">
        <h2>Related guides</h2>
        <ul>
          {guides.filter(({ path }) => path !== guide.path).map(({ path, title }) => (
            <li key={path}><a href={path}>{title}</a></li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
