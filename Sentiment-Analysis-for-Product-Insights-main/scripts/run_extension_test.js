const puppeteer = require('puppeteer');
const path = require('path');
const os = require('os');
const fs = require('fs');

(async () => {
  const extensionPath = path.resolve(__dirname, '..', 'chrome-extension');
  console.log('Loading extension from:', extensionPath);

  const userDataDir = path.join(os.tmpdir(), `puppeteer_profile_${Date.now()}`);
  try { fs.mkdirSync(userDataDir, { recursive: true }); } catch (e) {}

  // Try to use system Chrome if available to improve reliability
  const possibleChrome = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  let executablePath = null;
  for (const p of possibleChrome) {
    if (fs.existsSync(p)) { executablePath = p; break; }
  }
  // Force using Puppeteer's bundled Chromium to avoid system Chrome extension loading quirks
  executablePath = null;
  const launchOptions = {
    headless: false,
    userDataDir,
    timeout: 60000,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--disable-translate',
      '--enable-automation',
      '--disable-infobars',
      '--remote-debugging-port=0',
      '--enable-logging=stderr',
      '--v=1'
    ],
    defaultViewport: null
  };
  if (executablePath) launchOptions.executablePath = executablePath;

  console.log('Launching Chrome with options:', { executablePath, userDataDir });
  const browser = await puppeteer.launch(launchOptions);

  console.log('Browser launched. PID:', browser.process() ? browser.process().pid : 'n/a');
  console.log('WebSocket endpoint:', browser.wsEndpoint());

  // Poll for chrome-extension targets for up to 30s
  const maxWait = 30000;
  const interval = 1000;
  let elapsed = 0;
  let extUrl = null;
  while (elapsed < maxWait) {
    const targets = await browser.targets();
    const extTargets = targets.filter(t => t.url() && t.url().startsWith('chrome-extension://'));
    console.log(`Poll ${elapsed}ms - found ${extTargets.length} extension targets`);
    extTargets.forEach(t => console.log(' ->', t.url()));
    if (extTargets.length) { extUrl = extTargets[0].url(); break; }
    await new Promise(r => setTimeout(r, interval));
    elapsed += interval;
  }

  if (!extUrl) {
    console.error('No chrome-extension targets detected after polling. Capturing extensions page for debugging.');
    try {
      const page = await browser.newPage();
      await page.goto('chrome://extensions/');
      const content = await page.content();
      console.log('chrome://extensions/ content length:', content.length);
      // try to find our extension name in the page
      const hasName = content.includes('Customer Sentiment Intelligence System');
      console.log('Extension name present on extensions page?', hasName);
    } catch (e) {
      console.error('Failed to open extensions page:', e.message);
    }
    await browser.close();
    process.exit(1);
  }

  console.log('Detected extension URL:', extUrl);

  const targets = await browser.targets();
  const extTargets = targets.filter(t => t.url() && t.url().startsWith('chrome-extension://'));
  console.log('Found chrome-extension targets:', extTargets.map(t => t.url()));
  let extensionId = null;
  if (extTargets.length) {
    for (const t of extTargets) {
      try {
        const url = t.url();
        const m = url.match(/^chrome-extension:\/\/([a-z0-9]{32})/i);
        if (m) { extensionId = m[1]; break; }
      } catch (e) {}
    }
  }

  console.log('Detected extension id:', extensionId);
  if (!extensionId) {
    console.error('Could not determine extension id. Extension may not have loaded.');
    process.exit(1);
  }

  const popupUrl = `chrome-extension://${extensionId}/popup.html`;
  const page = await browser.newPage();
  console.log('Opening popup URL:', popupUrl);
  await page.goto(popupUrl);

  console.log('Popup opened. You can interact with the extension window now.');

  // Keep the browser open so you can interact manually; exit after 60s
  await new Promise(resolve => setTimeout(resolve, 60000));
  await browser.close();
})();
