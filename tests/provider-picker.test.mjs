import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {PROVIDER_PROMPT} from '../site/court-kings/provider-prompts.mjs';

test('research picker copies one shared prompt without credential fields on desktop and mobile', async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined});
  try {
    const page = await browser.newPage();
    await page.route('**/*',route=>{
      if(!route.request().url().startsWith('https://local.test/')) return route.abort();
      const path = new URL(route.request().url()).pathname;
      if (!['/install.html','/settings.html','/court-kings/provider-picker.js','/court-kings/provider-prompts.mjs'].includes(path)) return route.abort();
      return route.fulfill({body:readFileSync(new URL('../site'+path,import.meta.url)),contentType:path.endsWith('html')?'text/html':'text/javascript'});
    });
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}}));
    for(const [width,file] of [[390,'install'],[1440,'settings']]){
      await page.setViewportSize({width,height:850});
      await page.goto('https://local.test/install.html');
      if(file==='settings'){
        // Settings redirects when navigated directly. The dashboard imports its sections.
        await page.evaluate(async()=>{
          const doc=new DOMParser().parseFromString(await (await fetch('/settings.html')).text(),'text/html');
          const section=doc.querySelector('main > section[data-testid="settings-ai-mode"]');
          document.body.replaceChildren(document.importNode(section,true));
        });
      }
      const picker = page.locator('ck-provider-picker');
      await picker.locator('summary').click({timeout:4000});
      assert.match(await picker.innerText(),/Never paste passwords/);
      assert.equal(await picker.locator('input').count(),0);
      assert.equal(await picker.locator('select').count(),0);
      await picker.locator('button').click();
      assert.equal(await page.evaluate(()=>window.copied),PROVIDER_PROMPT);
    }
  } finally {await browser.close();}
});
