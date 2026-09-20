import { SERVICE_SCHEMAS } from '@/lib/seo-config';

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export function ServiceSchema({ route }: { route: keyof typeof SERVICE_SCHEMAS | string }) {
  const service = SERVICE_SCHEMAS[route];
  if (!service) return null;
  return <JsonLd data={{ '@context': 'https://schema.org', ...service }} />;
}