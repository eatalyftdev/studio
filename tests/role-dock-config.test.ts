import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROLE_DOCK } from '../src/components/dock/role-dock-config';

const APP_DIR = join(__dirname, '..', 'src', 'app');

function pageExists(href: string): boolean {
  return existsSync(join(APP_DIR, ...href.split('/').filter(Boolean), 'page.tsx'));
}

for (const [role, config] of Object.entries(ROLE_DOCK)) {
  test(`role dock [${role}]: 3-5 tabs with unique keys and valid hrefs`, () => {
    assert.ok(config.tabs.length >= 3 && config.tabs.length <= 5, `${role} has ${config.tabs.length} tabs`);
    const keys = config.tabs.map((t) => t.key);
    assert.equal(new Set(keys).size, keys.length, `${role} tab keys are unique`);
    for (const tab of config.tabs) {
      assert.ok(tab.label.length > 0, `${role}/${tab.key} has a label`);
      assert.ok(tab.href.startsWith('/'), `${role}/${tab.key} href is internal`);
      assert.ok(pageExists(tab.href), `${role}/${tab.key} href ${tab.href} resolves to a page`);
      assert.ok(
        tab.Icon != null && (typeof tab.Icon === 'function' || typeof tab.Icon === 'object'),
        `${role}/${tab.key} has an icon component`,
      );
    }
  });

  if (config.centerLink) {
    test(`role dock [${role}]: center link resolves to a page`, () => {
      assert.ok(config.centerLink!.label.length > 0, `${role} center has a label`);
      assert.ok(
        pageExists(config.centerLink!.href),
        `${role} center href ${config.centerLink!.href} resolves to a page`,
      );
    });
  }
}

test('agency manager keeps 5 tabs + Scan; sub-agent keeps 3 tabs + Scan', () => {
  assert.equal(ROLE_DOCK.agency_manager.tabs.length, 5);
  assert.equal(ROLE_DOCK.agency_manager.centerLink?.href, '/agency/scan');
  assert.equal(ROLE_DOCK.sub_agent.tabs.length, 3);
  assert.equal(ROLE_DOCK.sub_agent.centerLink?.href, '/agency/scan');
});

test('presence-toggle roles expose no center link (RoleDock attaches the live toggle)', () => {
  for (const role of ['vendor', 'agent', 'hotel', 'handyman', 'nanny'] as const) {
    assert.equal(ROLE_DOCK[role].centerLink, undefined, `${role} has no static center link`);
  }
});
