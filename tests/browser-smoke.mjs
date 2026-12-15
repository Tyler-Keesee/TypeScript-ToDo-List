import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const browser = await chromium.launch();
try {
  for (const folder of [root,path.join(root,'dist')]) {
    const server = createServer(async (req,res) => {
      try {
        const url = new URL(req.url,'http://localhost');
        const file = path.resolve(folder,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if (!file.startsWith(folder+path.sep)) {res.writeHead(403).end();return;}
        const content = await readFile(file);
        res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(content);
      } catch {res.writeHead(404).end();}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    const context=await browser.newContext({serviceWorkers:'block'});
    try {
      const page=await context.newPage();
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await page.goto(origin);
      await page.locator('#taskInput').fill('<b>literal task</b>');
      await page.locator('#tagInput').fill('<i>tag</i>');
      await page.locator('#dueDateInput').fill('2027-01-01');
      await page.locator('#addTaskBtn').click();
      assert.equal(await page.locator('.task-text').textContent(),'<b>literal task</b>');
      assert.equal(await page.locator('.tag').textContent(),'#<i>tag</i>');
      assert.equal(await page.locator('.task-text b, .tag i').count(),0);
      await page.locator('.star-btn').click();
      await page.locator('.task-content input').check();
      assert.equal(await page.locator('#completedCount').textContent(),'1');
      await page.reload();
      assert.equal(await page.locator('#importantCount').textContent(),'1');
      assert.equal(await page.locator('.task-content input').isChecked(),true);
      await page.locator('#filterSelect').selectOption('active');
      assert.equal(await page.locator('.task-item').count(),0);
      await page.locator('#filterSelect').selectOption('completed');
      await page.locator('#clearCompletedBtn').click();
      assert.equal(await page.locator('#totalCount').textContent(),'0');
      assert.deepEqual(errors,[]);
      console.log('Passed task workflows for '+folder);
    } finally {await context.close();await new Promise(r=>server.close(r));}
  }
} finally {await browser.close();}
