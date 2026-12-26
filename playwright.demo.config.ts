import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
 testDir:'./demo/soma-teacher/tests',
 reporter:process.env.CI?'github':'list',
 fullyParallel:true,
 retries:process.env.CI?1:0,
 use:{baseURL:'http://127.0.0.1:4174',trace:'retain-on-failure',screenshot:'only-on-failure'},
 projects:[
   {name:'desktop',use:{...devices['Desktop Chrome']}},
   {name:'mobile',use:{...devices['Pixel 7']}}
 ],
 webServer:{
   command:'node scripts/build-soma-teacher-demo.mjs && python3 -m http.server 4174 --bind 127.0.0.1 --directory dist-soma-teacher-demo',
   url:'http://127.0.0.1:4174',reuseExistingServer:!process.env.CI,timeout:60000
 }
});
