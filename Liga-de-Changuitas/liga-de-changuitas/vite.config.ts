import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import {brand} from './src/brand'
export default defineConfig({
 plugins:[react(),tailwindcss(),VitePWA({
  registerType:'prompt',
  includeAssets:['icons/logo.svg','icons/apple-touch.png'],
  manifest:{id:'/',start_url:'/',scope:'/',name:brand.name,short_name:brand.shortName,description:brand.slogan,lang:'es-CL',display:'standalone',theme_color:brand.theme,background_color:brand.background,icons:[
   {src:'/icons/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
   {src:'/icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
   {src:'/icons/icon-maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
  ]},
  workbox:{navigateFallback:'/index.html',cleanupOutdatedCaches:true,globPatterns:['**/*.{js,css,html,svg,png,webmanifest}'],runtimeCaching:[]}
 })],
 server:{host:'0.0.0.0'}
})
