import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from './api.ts';
import { createContentApi } from './api-content.ts';
import { PIC_MAX } from '@almash/kit/glance';
import { isPicture, quickItems } from '@almash/kit/native-app/glance';
import { QUICK } from './quick.ts';

interface SavedSite { people: Array<{ who: string; live: string | null }>; menu: string; serve: (port: number) => Promise<{ port: number; show: (who: string) => void; close: () => Promise<void> }> }

// The widget check on a Simulator (REQ-120) looks at the app on this saved site, so the app's own calls run against it here.
test('the saved site of the widget check answers as the real site does, with a day that has a photo', async () => {
  const { people, menu, serve } = (await import('../scripts/sim-site.mjs' as string)) as SavedSite;
  const site = await serve(0);
  const base = `http://127.0.0.1:${site.port}`;
  const api = createApi(`${base}/api/m/v1`, 1, async () => 'saved');
  try {
    const home = await createContentApi(`${base}/api/m/v1`, 1, async () => 'saved').page('/');
    assert.ok(home.ok && home.data.blocks.length > 0, 'the first tab has a page to draw');
    assert.equal((await api.places()).ok, false, 'no saved answer is a refusal, never an empty page');
    for (const [n, { who, live }] of people.entries()) {
      site.show(who);
      const g = await api.glance({});
      assert.ok(g.ok, who);
      assert.equal(g.data.view.board === null, who === 'nothing', who);
      assert.equal(g.data.view.live[0]?.title ?? null, live, who);
      if (n === 0) {
        const pic = g.data.view.board?.lead.pic;
        assert.ok(pic, 'the first day has a photo');
        const text = Buffer.from(await (await fetch(new URL(pic, base))).arrayBuffer()).toString('base64');
        assert.ok(isPicture(text) && text.length <= PIC_MAX, 'a picture the widget can draw');
      }
    }
    assert.equal(quickItems(QUICK, ['guest'], 'ios').map((x) => x.title).join('|'), menu);
  } finally { await site.close(); }
});
