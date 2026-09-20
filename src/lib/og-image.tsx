import { ImageResponse } from 'next/og';

export const OG_DIMENSIONS = { width: 1200, height: 630 } as const;

const BRAND_GRADIENT = 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)';

interface OgImageOptions {
  title: string;
  tagline?: string;
  meta?: string;
}

export function buildOgImage({ title, tagline, meta }: OgImageOptions) {
  return new ImageResponse(
    (
      <div
        style={{
          background: 'linear-gradient(135deg, #120303 0%, #2b0909 55%, #120303 100%)',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'sans-serif',
          position: 'relative',
          overflow: 'hidden',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: -140,
            right: -140,
            width: 440,
            height: 440,
            borderRadius: '50%',
            background: 'rgba(220, 38, 38, 0.16)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: -100,
            left: -100,
            width: 340,
            height: 340,
            borderRadius: '50%',
            background: 'rgba(220, 38, 38, 0.1)',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 34 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: BRAND_GRADIENT,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 38,
              color: '#fff',
              fontWeight: 800,
              boxShadow: '0 8px 32px rgba(220,38,38,0.4)',
            }}
          >
            E
          </div>
          <span style={{ fontSize: 52, fontWeight: 800, color: '#fff', letterSpacing: '-1px' }}>
            EataLyft
          </span>
        </div>

        <div
          style={{
            fontSize: 56,
            fontWeight: 800,
            color: '#fff',
            letterSpacing: '-1px',
            maxWidth: 980,
            lineHeight: 1.1,
          }}
        >
          {title}
        </div>

        {tagline ? (
          <div
            style={{
              marginTop: 18,
              fontSize: 28,
              fontWeight: 600,
              color: '#fca5a5',
              maxWidth: 900,
            }}
          >
            {tagline}
          </div>
        ) : null}

        {meta ? (
          <div
            style={{
              marginTop: 10,
              fontSize: 22,
              color: 'rgba(255,255,255,0.72)',
              maxWidth: 820,
              lineHeight: 1.4,
            }}
          >
            {meta}
          </div>
        ) : null}

        <div
          style={{
            marginTop: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(220,38,38,0.18)',
            border: '1px solid rgba(220,38,38,0.4)',
            borderRadius: 999,
            padding: '10px 26px',
            fontSize: 18,
            color: '#fca5a5',
          }}
        >
          Bamenda · Douala · Yaoundé · All Cameroon
        </div>

        <div
          style={{
            position: 'absolute',
            bottom: 30,
            fontSize: 18,
            color: 'rgba(255,255,255,0.4)',
            letterSpacing: '0.5px',
          }}
        >
          eatalyft.cm
        </div>
      </div>
    ),
    { ...OG_DIMENSIONS }
  );
}