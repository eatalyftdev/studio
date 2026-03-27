import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'EataLyft – Ride-Hailing, Food & Delivery in Cameroon';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: 'linear-gradient(135deg, #1a0505 0%, #2d0a0a 50%, #1a0505 100%)',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'sans-serif',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Background accent circles */}
        <div
          style={{
            position: 'absolute',
            top: -120,
            right: -120,
            width: 400,
            height: 400,
            borderRadius: '50%',
            background: 'rgba(220, 38, 38, 0.15)',
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: -80,
            left: -80,
            width: 300,
            height: 300,
            borderRadius: '50%',
            background: 'rgba(220, 38, 38, 0.1)',
            display: 'flex',
          }}
        />

        {/* Logo area */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            marginBottom: 32,
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              background: 'linear-gradient(135deg, #dc2626, #991b1b)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 36,
              color: 'white',
              fontWeight: 800,
              boxShadow: '0 8px 32px rgba(220,38,38,0.4)',
            }}
          >
            E
          </div>
          <span
            style={{
              fontSize: 52,
              fontWeight: 800,
              color: 'white',
              letterSpacing: '-1px',
            }}
          >
            EataLyft
          </span>
        </div>

        {/* Tagline */}
        <div
          style={{
            fontSize: 28,
            fontWeight: 600,
            color: '#f87171',
            marginBottom: 16,
            textAlign: 'center',
            maxWidth: 900,
          }}
        >
          Ride · Food · Parcel · Bus · Handyman · Nanny · Hotels
        </div>

        {/* Description */}
        <div
          style={{
            fontSize: 22,
            color: 'rgba(255,255,255,0.75)',
            textAlign: 'center',
            maxWidth: 800,
            lineHeight: 1.4,
          }}
        >
          Cameroon's #1 super-app for mobility & smart services
        </div>

        {/* Location badge */}
        <div
          style={{
            marginTop: 36,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(220,38,38,0.2)',
            border: '1px solid rgba(220,38,38,0.4)',
            borderRadius: 50,
            padding: '10px 24px',
          }}
        >
          <span style={{ fontSize: 18, color: '#fca5a5' }}>
            📍 Bamenda · Douala · Yaoundé · All Cameroon
          </span>
        </div>

        {/* Domain */}
        <div
          style={{
            position: 'absolute',
            bottom: 32,
            fontSize: 18,
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          eatalyft.cm
        </div>
      </div>
    ),
    { ...size }
  );
}
