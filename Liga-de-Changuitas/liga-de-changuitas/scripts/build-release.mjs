import process from 'node:process'
import console from 'node:console'

import {readFile,writeFile,stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import {build,loadEnv} from 'vite'

const root=process.cwd()
const out=resolve(root,'release-dist')
const env={...loadEnv('release',root,'VITE_'),...process.env}
const fields=['API_KEY','AUTH_DOMAIN','PROJECT_ID','APP_ID','MESSAGING_SENDER_ID','STORAGE_BUCKET']
for(const field of fields){
 const k='VITE_FIREBASE_'+field
 if(!env[k]?.trim())throw new Error('Falta '+k+' en .env.release.local.')
 process.env[k]=env[k].trim()
}
if(env.VITE_FIREBASE_PROJECT_ID!=='liga-de-changuitas')throw new Error('El lanzamiento debe apuntar al proyecto Firebase de Liga de Changuitas.')
if(env.VITE_FIREBASE_AUTH_DOMAIN!=='liga-de-changuitas.firebaseapp.com')throw new Error('Revisa el authDomain de la aplicación web de Firebase.')
if(!/^1:\d+:web:[a-f\d]+$/i.test(env.VITE_FIREBASE_APP_ID))throw new Error('Revisa el appId público de Firebase.')
if(env.VITE_FIREBASE_EMULATORS==='true')throw new Error('No se permite compilar un lanzamiento con emuladores.')
process.env.VITE_FIREBASE_EMULATORS='false'
process.env.VITE_FIREBASE_PILOT='true'
process.env.VITE_PAGES_BASE_PATH='/'

await build({mode:'release',build:{outDir:out,emptyOutDir:true}})
const read=(name)=>readFile(resolve(out,name))
const manifest=JSON.parse(await read('manifest.webmanifest'))
if(manifest.name!=='Liga de Changuitas'||manifest.display!=='standalone'||manifest.scope!=='/'||manifest.start_url!=='/')
 throw new Error('El manifiesto no es instalable desde la raíz del dominio.')
for(const icon of manifest.icons){
 if(!icon.src.startsWith('/icons/changuitas-'))throw new Error('Ruta de icono inesperada.')
 const png=await read(icon.src.slice(1))
 const [width,height]=icon.sizes.split('x').map(Number)
 if(png.toString('hex',0,8)!=='89504e470d0a1a0a'||png.readUInt32BE(16)!==width||png.readUInt32BE(20)!==height)
  throw new Error('El icono no coincide con sus dimensiones: '+icon.src)
}
if(!manifest.icons.some(i=>i.purpose==='maskable'))throw new Error('Falta el icono adaptable.')
const index=(await read('index.html')).toString('utf8')
const worker=(await read('sw.js')).toString('utf8')
const src=index.match(/<script type="module"[^>]+src="(\/assets\/[^"]+\.js)"/)?.[1]
if(!src||!index.includes('/manifest.webmanifest')||index.includes('/Liga-de-Changitas/'))
 throw new Error('El HTML no apunta a la raíz del dominio.')
const js=(await read(src.slice(1))).toString('utf8')
for(const expected of ['pilotInvites','pilotMatches','intro-logo.mp4','liga-de-changuitas.firebaseapp.com']){
 if(!js.includes(expected))throw new Error('Falta verificar en el paquete: '+expected)
}
if(js.includes('demo-liga-changuitas.firebaseapp.com'))throw new Error('La compilación contiene el proyecto de pruebas.')
if(!worker.includes('intro-logo.mp4')||!(await stat(resolve(out,'intro-logo.mp4'))).size)
 throw new Error('Falta empacar el video de bienvenida.')
await writeFile(resolve(out,'robots.txt'),'User-agent: *\nDisallow: /\n','utf8')
console.log('Lanzamiento verificado: cuenta obligatoria, liga piloto, video e instalación preparados para un dominio raíz.')
