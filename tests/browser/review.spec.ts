import {test,expect} from '@playwright/test';
const preview='http://127.0.0.1:3001';
// Keep fixture checks independent of the public tile service and verify its fallback.
test.beforeEach(async({page})=>{
  await page.route('https://*.tile.openstreetmap.org/**',route=>route.abort());
});
test('signed-out pages never render the sponsor banner',async({page})=>{
  for(const path of ['/','/login','/signup','/listings']){
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('[data-sponsor="chef-on-call"]')).toHaveCount(0);
    await expect(page.getByRole('link',{name:/View current student deals/})).toHaveCount(0);
  }
});
for(const width of [1440,1024,390]){
  test('landing layout and primary CTA at '+width+'px',async({page},info)=>{
    await page.setViewportSize({width,height:1000});
    await page.goto('/');
    await expect(page.locator('main > section')).toHaveCount(4);
    await expect(page.locator('#hero')).toHaveJSProperty('tagName','HEADER');
    await expect(page.locator('#action')).toHaveJSProperty('tagName','ASIDE');
    expect(await page.locator('main > section').evaluateAll(nodes=>nodes.map(n=>n.id))).toEqual(['about','features','how-it-works','faq']);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    const edges=await page.locator('#hero,#about,#features,#how-it-works,#faq,#action').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().left));
    expect(Math.max(...edges)-Math.min(...edges)).toBeLessThan(2);
    await page.getByRole('link',{name:'Find Free Stuff',exact:true}).focus();
    await expect(page.getByRole('link',{name:'Find Free Stuff',exact:true})).toHaveCSS('outline-style','solid');
    await page.screenshot({path:info.outputPath('landing.png'),fullPage:true});
    await page.getByRole('link',{name:'Find Free Stuff',exact:true}).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByLabel('Email', {exact:true})).toBeVisible();
  });
}
test('both-campus map, combined prices, filters, unknown locations and a shared venue detail link',async({page},info)=>{
  await page.goto(preview);
  await expect(page.getByText('Loading map…',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Show both campuses'})).toBeEnabled();
  await expect(page.locator('.community-map').getByRole('alert')).toContainText('Some map tiles could not load.');
  await expect(page.getByRole('link',{name:'Fixture PWYC meal',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Fixture unknown coordinates',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Hidden draft',exact:true})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Expired fixture',exact:true})).toHaveCount(0);
  const markers=page.locator('.leaflet-marker-icon');
  await expect(markers).toHaveCount(2);
  for(const box of await markers.evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height};}))){
    const map=await page.getByRole('region',{name:'Waterloo and Laurier listing map'}).boundingBox();
    expect(box.x).toBeGreaterThan(map!.x);expect(box.x+box.w).toBeLessThan(map!.x+map!.width);
  }
  const order=await page.evaluate(()=>!!(document.querySelector('.community-map')!.compareDocumentPosition(document.querySelector('#community-list')!)&Node.DOCUMENT_POSITION_FOLLOWING));
  expect(order).toBe(true);
  const before=await markers.first().boundingBox();
  await page.getByRole('region',{name:'Waterloo and Laurier listing map'}).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async()=>Math.round((await markers.first().boundingBox())!.x)).not.toBe(Math.round(before!.x));
  await page.getByRole('button',{name:'Show both campuses'}).click();
  await page.getByRole('combobox',{name:'Campus',exact:true}).selectOption('waterloo');
  await expect(markers).toHaveCount(1);
  await markers.first().click();
  const post=page.locator('.leaflet-popup').getByRole('link',{name:'Fixture Waterloo lunch',exact:true});
  await expect(post).toHaveAttribute('href','/listings/11111111-1111-4111-8111-111111111111');
  await page.screenshot({path:info.outputPath('shared-venue.png')});
  await post.click();
  await expect(page).toHaveURL(/\/listings\/11111111-1111-4111-8111-111111111111$/);
  await expect(page.getByRole('heading',{name:'Fixture Waterloo lunch',exact:true})).toBeVisible();
  await page.goto(preview);
  await page.getByRole('combobox',{name:'Category',exact:true}).selectOption('merch');
  await expect(page.getByRole('link',{name:'Fixture merch',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Fixture Waterloo lunch',exact:true})).toHaveCount(0);
  await page.getByRole('combobox',{name:'Campus',exact:true}).selectOption('laurier');
  await expect(page.getByText(/No verified offers match/)).toBeVisible();
  await expect(markers).toHaveCount(0);
});
test('a single pin opens its own internal post',async({page})=>{
  await page.goto(preview);
  await expect(page.getByRole('button',{name:'Show both campuses'})).toBeEnabled();
  await page.getByRole('combobox',{name:'Campus',exact:true}).selectOption('laurier');
  const cluster=page.locator('.leaflet-marker-icon');
  await expect(cluster).toHaveCount(1);
  await cluster.click();
  const single=page.locator('[data-listing-id="44444444-4444-4444-8444-444444444444"]');
  await expect(single).toBeVisible();
  await single.click();
  await expect(page).toHaveURL(/\/listings\/44444444-4444-4444-8444-444444444444$/);
  await expect(page.getByRole('heading',{name:'Fixture upcoming food',exact:true})).toBeVisible();
});
test('mobile sponsor is independent of feed controls and failures keep the official link',async({browser},info)=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.route('https://*.tile.openstreetmap.org/**',route=>route.abort());
  const page=await context.newPage();
  try{
  for(const [scenario,count] of [['two',2],['one',1],['empty',0],['failed',0]] as const){
    await page.goto(preview+'/sponsor?scenario='+scenario);
    const sponsor=page.locator('[data-sponsor="chef-on-call"]');
    await expect(sponsor.getByRole('heading',{name:'Sponsored by Chef On Call',exact:true})).toBeVisible();
    await expect(sponsor.locator(':scope > div')).toHaveCSS('border-left-width','4px');
    await expect(sponsor.locator('article')).toHaveCount(count);
    await expect(sponsor.locator('select,.leaflet-container,[aria-label^="Community votes"]')).toHaveCount(0);
    await expect(sponsor.getByRole('link',{name:/View current student deals/})).toHaveAttribute('href','https://chefoncalldelivery.com/studentdeals');
    expect(await sponsor.evaluate(n=>!!(n.compareDocumentPosition(document.querySelector('#community-heading')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect(page.locator('#community-list article').first()).toContainText('Fixture recurring meal');
    await expect(page.locator('#community-list article').first()).toContainText('Weekdays');
    await expect(page.getByRole('button',{name:'Show both campuses'})).toBeEnabled();
    const canvas=page.getByRole('region',{name:'Waterloo and Laurier listing map'});
    await expect(canvas).toHaveCSS('touch-action','pan-y');
    await page.getByRole('button',{name:'Enable touch pan and pinch zoom'}).click();
    await expect(canvas).toHaveCSS('touch-action','none');
    await page.getByRole('button',{name:'Stop touch interaction'}).click();
    await expect(canvas).toHaveCSS('touch-action','pan-y');
    await page.getByRole('combobox',{name:'Category',exact:true}).selectOption('supplies');
    await expect(sponsor.locator('article')).toHaveCount(count);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    if(scenario==='two')await page.screenshot({path:info.outputPath('sponsor-mobile.png'),fullPage:true});
  }
  }finally{await context.close();}
});
