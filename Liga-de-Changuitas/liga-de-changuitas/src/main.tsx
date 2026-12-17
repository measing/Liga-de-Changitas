import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import {useRegisterSW} from 'virtual:pwa-register/react'
import App from './App'
import './styles.css'
import './shell.css'

function Root(){
 const {needRefresh:[needRefresh,setNeedRefresh],updateServiceWorker}=useRegisterSW()
 return <><App/>{needRefresh&&<aside className="shell-actions" aria-label="Actualización disponible">Hay una versión nueva. <button onClick={()=>void updateServiceWorker(true)}>Actualizar</button> <button onClick={()=>setNeedRefresh(false)}>Ahora no</button></aside>}</>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root/></StrictMode>)
