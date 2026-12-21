import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/browser',
  fullyParallel:false,
  workers:1,
  timeout:60000,
  expect:{timeout:15000},
  outputDir:'test-results',
  reporter:'list',
  use:{baseURL:'http://127.0.0.1:3000',browserName:'chromium',channel:process.env.PLAYWRIGHT_CHANNEL||(process.platform==='win32'?'msedge':'chromium'),headless:true,trace:'retain-on-failure'},
  webServer:[
    {command:'npm run start -- --hostname 127.0.0.1 --port 3000',url:'http://127.0.0.1:3000',reuseExistingServer:false,timeout:120000,env:{NEXT_PUBLIC_SUPABASE_URL:'',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'',TYPEFORM_SUBMISSIONS_ENABLED:'false',IMPORTS_ENABLED:'false',SPONSOR_SYNC_ENABLED:'false'}},
    {command:'npm run preview:map',url:'http://127.0.0.1:3001',reuseExistingServer:false,timeout:120000},
  ],
});
