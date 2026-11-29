from playwright.sync_api import sync_playwright
import subprocess,time,urllib.request,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','server.mjs'],cwd=ROOT,stdout=subprocess.DEVNULL)
base='http://127.0.0.1:4173'
results=[]
try:
 for i in range(50):
  try: urllib.request.urlopen(base+'/health',timeout=.5);break
  except Exception: time.sleep(.1)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  for width,height in [(390,844),(1440,900),(320,700)]:
   page=browser.new_page(viewport={'width':width,'height':height});errors=[];external=[]
   page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:external.append(r.url) if not r.url.startswith(base) and not r.url.startswith('blob:') else None)
   for route in ['/','/property','/pricing','/careers','/privacy','/admin','/app']:
    page.goto(base+route);page.wait_for_timeout(100);assert page.locator('body').inner_text();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2'),(width,route,'overflow')
   def tab(t): page.locator(f'button[data-tab="{t}"]:visible').first.click()
   tab('money');page.locator('#tx-form input[name=note]').fill('<img src=x onerror=alert(1)>');page.locator('#tx-form input[name=amount]').fill('123000');page.locator('#tx-form button').click();assert page.get_by_text('<img src=x onerror=alert(1)>',exact=True).count()==1
   page.locator('#quick-form textarea').fill('65k ca phe');page.locator('#quick-form button').click();page.locator('[data-confirm-draft]').click();assert page.get_by_text('65k ca phe',exact=True).count()==1
   tab('assets');page.locator('#asset-form input[name=name]').fill('Tai san mau');page.locator('#asset-form input[name=value]').fill('1000000');page.locator('#asset-form button').click();assert page.get_by_text('Tai san mau',exact=True).count()==1
   page.goto(base+'/app?tab=property');page.locator('#property-form button').click();assert 'Chưa đủ dữ liệu' in page.locator('#property-report').inner_text();page.locator('#property-form input[name=manualPrice]').fill('75000000');page.locator('#property-form button').click();assert 'Khoảng giả định' in page.locator('#property-report').inner_text();page.locator('[data-save-watch]').click();assert page.locator('[data-own]').count()==1;page.locator('[data-save-watch]').click();assert page.locator('[data-own]').count()==1;page.locator('#afford-form button').click();assert page.locator('#afford-output').inner_text().strip()
   tab('together');assert page.get_by_text('Bữa tối cuối tuần',exact=True).count()==1
   tab('plan');assert page.locator('#budget-form').count()==1
   page.goto(base+'/admin');assert '68.000.000' in page.locator('#pnl-output').inner_text();assert page.locator('#jobs .list-row').count()==8
   assert page.evaluate('localStorage.getItem("vioi.alpha.v1")===null && localStorage.getItem("vioi.admin.demo")===null');assert not errors,errors;assert not external,external
   results.append({'viewport':width,'routes':7,'transaction_escape':True,'draft':True,'property':True,'watch_dedup':True,'affordability':True,'admin':True,'no_external_requests':True,'page_errors':0});page.close()
  browser.close()
 print(json.dumps(results,indent=2))
finally: server.terminate();server.wait(timeout=5)
