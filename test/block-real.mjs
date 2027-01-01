// Real-site check of tracker hold-back (manual, needs internet): loads each page in Chromium with the real public/b/core.js put
// in front (banner config block:true), and lists tracker requests seen BEFORE the visitor answers (must be none) and AFTER Accept.
// Known limits it will show: image pixels fired without the vendor script, tags in site-built iframes, Shopify Customer events.
// Run: node test/block-real.mjs https://example.com https://other.example   (WHY=1 prints every tracker request)
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs'; import os from 'os'; import path from 'path'; import { pathToFileURL } from 'url';
import { fileURLToPath } from 'url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require = createRequire(ROOT+'/package.json'); const { chromium } = require('playwright');
const CORE = fs.readFileSync(ROOT+'/public/b/core.js','utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'gn-'));
execFileSync('npx',['esbuild',ROOT+'/src/lib/vendors.ts','--bundle','--platform=node','--format=esm',`--outfile=${tmp}/v.mjs`,'--log-level=error'],{cwd:ROOT});
const { HOLD_LIST, IMG_HOLD_LIST } = await import(pathToFileURL(tmp+'/v.mjs').href);
const HOSTS = /(connect\.facebook\.net\/[^/]+\/fbevents|facebook\.com\/tr|static\.hotjar\.com|script\.hotjar\.com|clarity\.ms|bat\.bing\.com|snap\.licdn\.com|px\.ads\.linkedin\.com|analytics\.tiktok\.com|s\.pinimg\.com\/ct|ct\.pinterest\.com|static\.ads-twitter\.com|analytics\.twitter\.com|t\.co\/i\/adsct)/;
const cfg = { mode:'optin',layout:'box',position:'left',theme:'light',accent:'#1D1A5C',radius:16,lang:'en',texts:{},categories:{preferences:true,analytics:true,marketing:true},policyUrl:'',gcm:false,gpc:true,block:true,reopen:true,icon:true,expiryDays:182,key:'k',dom:'x',home:'https://x',api:'https://gn.invalid/api',sapi:'https://gn.invalid/c.js',rev:1,hash:'h',badge:false,cookies:[],bl:HOLD_LIST,bi:IMG_HOLD_LIST };
const sites = process.argv.slice(2);
const browser = await chromium.launch();
async function run(url, inject, act){
  const ctx = await browser.newContext({ userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36' });
  const page = await ctx.newPage(); const hits=new Set(); const errs=[];
  page.on('request',r=>{const u=r.url(); if(HOSTS.test(u)){ const k=u.replace(/^https?:\/\//,'').split(/[?#]/)[0].slice(0,70); hits.add(k); if(process.env.WHY) console.log('   REQ',r.resourceType(),k,'from',(r.frame()&&r.frame().url().slice(0,60)),'| chain',r.frame()===page.mainFrame()?'main':'subframe');}});
  page.on('pageerror',e=>errs.push(String(e).slice(0,100)));
  await page.route('**/*', async route=>{
    const req=route.request();
    if(req.url().startsWith('https://gn.invalid')) return route.fulfill({status:204,body:''});
    if(inject && req.resourceType()==='document' && req.frame()===page.mainFrame() && req.url().replace(/\/$/,'')===url.replace(/\/$/,'')){
      try{ const res=await route.fetch(); let body=await res.text();
        const tag=`<script>window.__gn_cfg=${JSON.stringify(cfg)};\n${CORE}</script>`;
        body = /<head[^>]*>/i.test(body)? body.replace(/<head[^>]*>/i,m=>m+tag) : tag+body;
        const h=res.headers(); delete h['content-security-policy']; delete h['content-length']; delete h['content-encoding'];
        return route.fulfill({status:res.status(),headers:h,body});
      }catch(e){return route.continue();}
    }
    return route.continue();
  });
  let ok=true; try{ await page.goto(url,{waitUntil:'load',timeout:30000}); await page.waitForTimeout(3500);}catch(e){ok=false}
  const before=[...hits]; let after=[];
  if(act){ const b=page.locator('#gladnod button[data-gn-act="accept"]').first(); console.log('   accept btn count',await b.count()); try{ await b.evaluate(el=>el.click()); await page.waitForTimeout(4000);}catch(e){console.log('   CLICK FAIL',String(e).slice(0,200))} after=[...hits].filter(h=>!before.includes(h)); }
  const banner = await page.evaluate(()=>!!document.getElementById('gladnod')).catch(()=>0);
  await ctx.close(); return {ok,before,after,errs,banner};
}
for(const s of sites){
  const base=await run(s,false,false); console.log('   baseline errors:',base.errs.join('|')||'none');
  if(!base.before.length){console.log(s,'- no held trackers in baseline, skip',base.ok?'':'(load failed)');continue;}
  const blk=await run(s,true,true);
  const leaked=blk.before;
  console.log(s,'\n  baseline:',base.before.map(x=>x.split('/')[0]).join(','),'\n  blocked-before-consent leaks:',leaked.length?leaked.join(' ; '):'NONE','\n  after accept:',blk.after.map(x=>x.split('/')[0]).join(',')||'-','\n  banner shown:',blk.banner,'errors:',blk.errs.length?blk.errs.join('|'):'none');
}
await browser.close();
