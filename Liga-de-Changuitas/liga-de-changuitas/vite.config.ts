import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import {brand} from './src/brand'
const pagesPath = process.env.VITE_PAGES_BASE_PATH?.replace(/^\/+|\/+$/g, '')
const base = pagesPath ? `/${pagesPath}/` : '/'
export default defineConfig(({mode})=>{
 if(mode==='pages'){
  const env=loadEnv(mode,process.cwd(),'VITE_')
  if(env.VITE_FIREBASE_PROJECT_ID!=='liga-de-changuitas'||
     env.VITE_FIREBASE_AUTH_DOMAIN!=='liga-de-changuitas.firebaseapp.com'||
     !env.VITE_FIREBASE_API_KEY||!env.VITE_FIREBASE_APP_ID||
     env.VITE_FIREBASE_PILOT!=='true'||env.VITE_FIREBASE_EMULATORS!=='false'||
     base!=='/Liga-de-Changitas/')
   throw new Error('GitHub Pages requiere Firebase real, el modo privado y la ruta correcta.')
 }
 return {
 base,
 plugins:[react(),tailwindcss(),VitePWA({
  registerType:'prompt',
  includeAssets:['icons/changuitas-favicon-v2.png','icons/changuitas-touch-v2.png'],
  manifest:{id:base,start_url:base,scope:base,name:brand.name,short_name:brand.shortName,description:brand.slogan,lang:'es-CL',display:'standalone',theme_color:brand.theme,background_color:brand.background,icons:[
   {src:base+'icons/changuitas-logo-v2.png',sizes:'192x192',type:'image/png',purpose:'any'},
   {src:base+'icons/changuitas-large-v2.png',sizes:'512x512',type:'image/png',purpose:'any'},
   {src:base+'icons/changuitas-mask-v2.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
  ]},
  workbox:{navigateFallback:base+'index.html',cleanupOutdatedCaches:true,globPatterns:['**/*.{js,css,html,svg,png,jpg,ttf,mp4,webmanifest}'],runtimeCaching:[]}
 })],
 server:{host:'0.0.0.0'}
 }
})
