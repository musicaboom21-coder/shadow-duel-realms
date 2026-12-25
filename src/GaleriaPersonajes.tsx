import { useState } from 'react'
const files = import.meta.glob<string>('./assets/full-hd/*.png', { eager: true, query: '?url', import: 'default' })
export default function GaleriaPersonajes({onSelect}:{onSelect:(url:string)=>void}) {
  const [selected,setSelected]=useState('')
  return <div style={{display:'grid',gap:8}}>
    <label>Imágenes de recursos
      <select value={selected} onChange={e=>{setSelected(e.target.value);if(e.target.value)onSelect(e.target.value)}}>
        <option value="">Seleccionar imagen</option>
        {Object.entries(files).map(([path,url])=><option key={path} value={url}>{path.split('/').pop()?.replace(/\.png$/i,'')}</option>)}
      </select>
    </label>
    {selected && <img src={selected} alt="Vista previa" style={{height:180,maxWidth:'100%',objectFit:'contain'}}/>}
  </div>
}
