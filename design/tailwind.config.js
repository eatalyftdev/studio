// Extracted from the Stitch export. Single source of truth for the design.
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
  "extend": {
    "colors": {
      "success": "#15803D",
      "on-success": "#FFFFFF",
      "success-container": "#DCFCE7",
      "on-success-container": "#14532D",
      "warning": "#B45309",
      "on-warning": "#FFFFFF",
      "warning-container": "#FEF3C7",
      "on-warning-container": "#78350F",
      "light-primary": "#005C55",
      "light-on-primary": "#FFFFFF",
      "light-primary-container": "#0F766E",
      "light-on-primary-container": "#A3FAEF",
      "light-secondary": "#466460",
      "light-on-secondary": "#FFFFFF",
      "light-secondary-container": "#C5E6E1",
      "light-on-secondary-container": "#4A6864",
      "light-tertiary": "#913200",
      "light-on-tertiary": "#FFFFFF",
      "light-tertiary-container": "#B94200",
      "light-on-tertiary-container": "#FFE5DC",
      "light-error": "#BA1A1A",
      "light-on-error": "#FFFFFF",
      "light-error-container": "#FFDAD6",
      "light-on-error-container": "#93000A",
      "light-background": "#F7FAF8",
      "light-on-background": "#181C1C",
      "light-surface": "#F7FAF8",
      "light-surface-dim": "#D7DBD9",
      "light-surface-bright": "#F7FAF8",
      "light-surface-container-lowest": "#FFFFFF",
      "light-surface-container-low": "#F1F4F3",
      "light-surface-container": "#EBEFED",
      "light-surface-container-high": "#E5E9E7",
      "light-surface-container-highest": "#E0E3E1",
      "light-on-surface": "#181C1C",
      "light-surface-variant": "#D9E5E2",
      "light-on-surface-variant": "#3E4947",
      "light-outline": "#6E7977",
      "light-outline-variant": "#BDC9C6",
      "light-inverse-surface": "#2D3130",
      "light-inverse-on-surface": "#EEF1F0",
      "light-inverse-primary": "#80D5CB",
      "dark-primary": "#80D5CB",
      "dark-on-primary": "#003733",
      "dark-primary-container": "#0F766E",
      "dark-on-primary-container": "#A3FAEF",
      "dark-secondary": "#ACCDC8",
      "dark-on-secondary": "#173532",
      "dark-secondary-container": "#304E4B",
      "dark-on-secondary-container": "#9EBFBA",
      "dark-tertiary": "#FFB599",
      "dark-on-tertiary": "#5A1C00",
      "dark-tertiary-container": "#B94200",
      "dark-on-tertiary-container": "#FFE5DC",
      "dark-error": "#FFB4AB",
      "dark-on-error": "#690005",
      "dark-error-container": "#93000A",
      "dark-on-error-container": "#FFDAD6",
      "dark-background": "#101414",
      "dark-on-background": "#E0E3E1",
      "dark-surface": "#101414",
      "dark-surface-dim": "#101414",
      "dark-surface-bright": "#363A39",
      "dark-surface-container-lowest": "#0B0F0E",
      "dark-surface-container-low": "#181C1C",
      "dark-surface-container": "#1C2020",
      "dark-surface-container-high": "#262B2A",
      "dark-surface-container-highest": "#313635",
      "dark-on-surface": "#E0E3E1",
      "dark-surface-variant": "#3E4947",
      "dark-on-surface-variant": "#BDC9C6",
      "dark-outline": "#889391",
      "dark-outline-variant": "#3E4947",
      "dark-inverse-surface": "#E0E3E1",
      "dark-inverse-on-surface": "#2D3130",
      "dark-inverse-primary": "#006A63"
    },
    "borderRadius": {
      "sm": "8px",
      "DEFAULT": "12px",
      "md": "12px",
      "lg": "16px",
      "xl": "24px",
      "full": "9999px"
    },
    "spacing": {
      "gutter-xs": "4px",
      "gutter-sm": "8px",
      "gutter-md": "12px",
      "gutter-lg": "16px",
      "gutter-xl": "24px",
      "section": "24px",
      "page-margin": "16px"
    },
    "fontFamily": {
      "display": [
        "Red Hat Display"
      ],
      "headline": [
        "Red Hat Display"
      ],
      "title": [
        "Red Hat Display"
      ],
      "body": [
        "Radio Canada Big"
      ],
      "label": [
        "Radio Canada Big"
      ],
      "mono": [
        "Red Hat Mono"
      ]
    },
    "fontSize": {
      "display-lg": [
        "40px",
        {
          "lineHeight": "46px",
          "letterSpacing": "-0.5px",
          "fontWeight": "700"
        }
      ],
      "display-lg-mobile": [
        "32px",
        {
          "lineHeight": "38px",
          "letterSpacing": "-0.4px",
          "fontWeight": "700"
        }
      ],
      "headline-lg": [
        "28px",
        {
          "lineHeight": "34px",
          "letterSpacing": "-0.25px",
          "fontWeight": "700"
        }
      ],
      "headline-lg-mobile": [
        "24px",
        {
          "lineHeight": "30px",
          "letterSpacing": "-0.2px",
          "fontWeight": "700"
        }
      ],
      "headline-md": [
        "20px",
        {
          "lineHeight": "26px",
          "letterSpacing": "-0.1px",
          "fontWeight": "700"
        }
      ],
      "title-md": [
        "16px",
        {
          "lineHeight": "22px",
          "letterSpacing": "0px",
          "fontWeight": "600"
        }
      ],
      "body-md": [
        "14px",
        {
          "lineHeight": "20px",
          "letterSpacing": "0px",
          "fontWeight": "400"
        }
      ],
      "body-sm": [
        "12px",
        {
          "lineHeight": "16px",
          "letterSpacing": "0.1px",
          "fontWeight": "400"
        }
      ],
      "label-lg": [
        "14px",
        {
          "lineHeight": "20px",
          "letterSpacing": "0.1px",
          "fontWeight": "600"
        }
      ],
      "label-sm": [
        "11px",
        {
          "lineHeight": "14px",
          "letterSpacing": "0.3px",
          "fontWeight": "600"
        }
      ],
      "mono-md": [
        "15px",
        {
          "lineHeight": "20px",
          "letterSpacing": "0px",
          "fontWeight": "600"
        }
      ]
    },
    "transitionDuration": {
      "state-change": "100ms",
      "surface-enter": "220ms",
      "surface-exit": "150ms"
    },
    "transitionDelay": {
      "state-change": "0ms",
      "surface-enter": "0ms",
      "surface-exit": "0ms"
    },
    "transitionTimingFunction": {
      "state-change": "ease-out",
      "surface-enter": "cubic-bezier(0.2, 0, 0, 1)",
      "surface-exit": "cubic-bezier(0.3, 0, 1, 1)"
    }
  }
},
};
