const fs = require('fs');
const path = require('path');

const root = 'src';
const targets = [
  'InstallPrompt',
  'PWAInstallBanner',
  'PWAInstallCard',
  'pwa-install-button',
  'PWAInstallButton',
  'PWAInstallCard2',
  'PWAInstallCardOld',
  'InstallPromptCard',
  'pwa-install-banner-small',
  'InstallPromptContainer',
  'InstallPromptContext',
  'install-prompt',
  'InstallPrompts',
  'PWAInstallButton',
  'pwa-install-card',
  'pwa-install',
  'use-pwa-install',
  'usePWAInstall',
  'usePWAInstallUpdated',
  'PWAInstall',
];
const out = new Set();
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts|mjs)$/.test(e.name)) {
      try {
        const c = fs.readFileSync(p, 'utf8');
        for (const t of targets) {
          if (c.includes(t)) {
            // determine if it's an import of the component or a usage
            const imp = /(?:import\s+).*?\\b/.test(t) ;
            out.add(`${p.replace(/\//g, '\\')} :: ${t}`);
          }
        }
      } catch (err) {}
    }
  }
};
walk(root);
console.log([...out].sort().join('\n'));
