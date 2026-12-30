import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const root=process.env.KITCHYAR_PLAYWRIGHT_PREFIX;
if(!root)throw new Error('KITCHYAR_PLAYWRIGHT_PREFIX must point to an isolated Playwright installation');
const {chromium}=createRequire(root+'/package.json')('playwright');
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1});
const page=await context.newPage();
const screenshots=process.env.KITCHYAR_UI_SCREENSHOTS||'product-ui-test';
await mkdir(screenshots,{recursive:true});
try {
  await page.goto(process.env.KITCHYAR_TEST_URL||'http://127.0.0.1:4173/kitchyar/');
  await page.getByTestId('welcome-new-project').tap();
  await page.getByLabel('نام پروژه',{exact:true}).fill('Tablet regression fixture');
  await page.getByLabel('نام مالک / مشتری',{exact:true}).fill('Test only');
  await page.getByRole('button',{name:'ایجاد',exact:true}).tap();
  const plan=page.getByTestId('plan-svg');
  await plan.waitFor({state:'visible'});

  // New direct options must work without opening the settings inspector.
  await page.getByTestId('dock-tool-appliance').tap();
  const washing=page.getByTestId('appliance-options-washing');
  await washing.waitFor({state:'visible'});
  await washing.tap();
  assert.equal(await washing.getAttribute('aria-pressed'),'true');
  await page.screenshot({path:screenshots+'/appliance-options.png'});

  // Real two-finger touch input, not an action on application internals.
  const rect=await plan.boundingBox();
  assert.ok(rect && rect.width>250 && rect.height>100,'Plan canvas visible at tablet size');
  const x=Math.round(rect.x+rect.width*.42),y=Math.round(rect.y+rect.height*.28);
  const oldView=await plan.getAttribute('viewBox');
  const cdp=await context.newCDPSession(page);
  const pts=dy=>[{x,y:y+dy,id:1},{x:x+90,y:y+dy,id:2}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts(0)});
  for(const dy of [12,24,36,48])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pts(dy)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(({old})=>document.querySelector('[data-testid="plan-svg"]')?.getAttribute('viewBox')!==old,{old:oldView});
  assert.equal(await washing.getAttribute('aria-pressed'),'true','Two-finger pan must not change selected equipment type');

  // The frame menu exposes the same validated widths directly.
  await page.getByTestId('dock-tool-frame').tap();
  const width=page.getByTestId('frame-options-7');
  await width.waitFor({state:'visible'});
  await width.tap();
  assert.equal(await width.getAttribute('aria-pressed'),'true');
  await page.screenshot({path:screenshots+'/frame-options.png'});

  // Equipment choices and compact styles remain directly accessible.
  await page.getByTestId('dock-tool-gas').tap();
  await page.getByTestId('appliance-model-hob-glass-5').tap();
  assert.equal(await page.getByTestId('appliance-model-hob-glass-5').getAttribute('aria-pressed'),'true');
  await page.getByTestId('dock-tool-fridge').tap();
  await page.getByTestId('fridge-options').waitFor({state:'visible'});
  await page.getByTestId('rail-select').tap();
  await page.getByTestId('open-styles-btn').tap();
  const tabs=page.getByRole('tablist').getByRole('tab');
  assert.equal(await tabs.count(),7);
  const firstTab=await tabs.first().boundingBox();
  for(let i=1;i<7;i++)assert.ok(Math.abs((await tabs.nth(i).boundingBox()).y-firstTab.y)<2);
  await page.getByTestId('style-category-classic').tap();
  await page.screenshot({path:screenshots+'/style-classic.png'});
  await page.getByRole('button',{name:'بستن گالری استایل'}).tap();
  await page.getByTestId('revision-menu-button').tap();
  await page.getByRole('button',{name:/ریویژن جدید/}).tap();
  const rev=page.getByRole('dialog',{name:'ریویژن جدید'});
  await rev.waitFor({state:'visible'});
  assert.ok(await rev.getByLabel('حفظ تجهیزات').isChecked());
  await rev.getByRole('button',{name:'لغو',exact:true}).tap();

  await page.getByTestId('dock-tool-front-cut').tap();
  await page.getByTestId('vertical-pencil').tap();
  assert.equal(await page.getByTestId('vertical-pencil').getAttribute('aria-pressed'),'true');
  // The workshop header remains a project/preview surface, not a legacy constructor.
  await page.getByTestId('rail-select').tap();
  await page.getByTestId('open-unit-builder').tap();
  const unit=page.getByTestId('unit-builder');
  await unit.waitFor({state:'visible'});
  for(const name of ['یونیت کنج','کمدساز کامل و کنج ۴۵°','کنج قدی']){
    assert.equal(await unit.locator('header').getByRole('button',{name,exact:true}).count(),0);
  }
  await unit.getByRole('button',{name:'بازگشت',exact:true}).tap();
  await page.getByTestId('open-cut-master').tap();
  await page.getByText('جدول قطعات (mm)',{exact:true}).waitFor({state:'visible'});
  await page.screenshot({path:screenshots+'/cut-master-protected.png'});
  console.log('Tablet UI interaction checks passed.');
} catch(error){
  await page.screenshot({path:screenshots+'/failure.png',fullPage:true}).catch(()=>{});
  throw error;
} finally {
  await browser.close();
}
