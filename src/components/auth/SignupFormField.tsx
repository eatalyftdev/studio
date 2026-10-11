'use client';

import React, { useState } from 'react';
import type { FieldDef } from '@/lib/auth/roles';
import type { UseFormRegister, FieldError } from 'react-hook-form';

interface Props {
  field: FieldDef;
  register: UseFormRegister<any>;
  error?: FieldError;
  accent: string;
}

export function SignupFormField({ field, register, error, accent }: Props) {
  const [showPw, setShowPw] = useState(false);

  const baseInputStyle: React.CSSProperties = {
    width: '100%',
    background: 'rgba(255,255,255,0.05)',
    border: `1px solid ${error ? '#ef4444' : 'rgba(255,255,255,0.12)'}`,
    borderRadius: 8,
    padding: '0 1rem',
    height: 44,
    color: '#fff',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    transition: 'border-color 0.15s',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 500,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: '0.35rem',
    marginTop: '1.1rem',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  };

  const hintStyle: React.CSSProperties = {
    fontSize: '0.75rem',
    color: 'rgba(255,255,255,0.35)',
    marginTop: '0.25rem',
  };

  const errorStyle: React.CSSProperties = {
    fontSize: '0.78rem',
    color: '#f87171',
    marginTop: '0.25rem',
  };

  const type = field.type === 'password' && showPw ? 'text' : field.type;

  return (
    <div>
      <label style={labelStyle}>
        {field.label}{field.required && <span style={{ color: accent }}> *</span>}
      </label>

      {field.type === 'select' ? (
        <select
          {...register(field.name)}
          aria-label={field.label}
          style={{ ...baseInputStyle, height: 44, paddingTop: 0, paddingBottom: 0 }}
          defaultValue=""
        >
          <option value="" disabled>Select…</option>
          {(field.options ?? []).map(opt => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea
          {...register(field.name)}
          placeholder={field.placeholder}
          rows={3}
          style={{
            ...baseInputStyle,
            height: 'auto',
            padding: '0.75rem 1rem',
            resize: 'vertical',
          }}
        />
      ) : (
        <div style={{ position: 'relative' }}>
          <input
            {...register(field.name)}
            type={type as React.HTMLInputTypeAttribute}
            placeholder={field.placeholder}
            style={baseInputStyle}
            autoComplete={field.type === 'password' ? 'new-password' : undefined}
          />
          {field.type === 'password' && (
            <button
              type="button"
              onClick={() => setShowPw(v => !v)}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'rgba(255,255,255,0.45)',
                cursor: 'pointer',
                fontSize: '1rem',
                padding: 0,
                lineHeight: 1,
              }}
              tabIndex={-1}
            >
              {showPw ? '🙈' : '👁'}
            </button>
          )}
        </div>
      )}

      {field.hint && <p style={hintStyle}>{field.hint}</p>}
      {error && <p style={errorStyle}>{error.message}</p>}
    </div>
  );
}
