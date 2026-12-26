import GaleriaPersonajes from './GaleriaPersonajes'
import { EFFECTS, StoryEffects } from './StoryEffects'
import { useState, useEffect } from 'react'
import { DEFAULT_STORY, readStory, loadStory, saveStory, type Story, type Line } from './story'

function imageFile(file: File, done: (s: string) => void, fail: () => void) {
  if (!file.type.startsWith('image/') || file.size > 15*1024*1024) return fail()
  const reader = new FileReader()
  reader.onerror = fail
  // Conservar la resolución y los colores originales sin recomprimir.
  reader.onload = () => {
    if (typeof reader.result !== 'string') return fail()
    const img = new Image()
    img.onerror = fail
    img.onload = () => done(String(reader.result))
    img.src = reader.result
  }
  reader.readAsDataURL(file)
}
const introMedia = import.meta.glob<string>('./assets/intro/*.{jpg,png,webp}', { eager: true, query: '?url', import: 'default' })
function originalBackground(n:number) {
  return Object.entries(introMedia).find(([path])=>path.includes('/escena'+n+'.'))?.[1] || ''
}
function enhanceBackground(src: string): Promise<string> {
  return new Promise((resolve,reject)=>{
    const img=new Image()
    img.onload=()=>{
      try {
        const scale=Math.max(1,1920/img.naturalWidth,1080/img.naturalHeight)
        const canvas=document.createElement('canvas')
        canvas.width=Math.round(img.naturalWidth*scale); canvas.height=Math.round(img.naturalHeight*scale)
        const ctx=canvas.getContext('2d',{willReadFrequently:true})
        if(!ctx) throw new Error('Sin acceso al lienzo')
        ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high'
        ctx.drawImage(img,0,0,canvas.width,canvas.height)
        const frame=ctx.getImageData(0,0,canvas.width,canvas.height)
        const data=frame.data, original=new Uint8ClampedArray(data), w=canvas.width, h=canvas.height
        for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
          const p=(y*w+x)*4
          for(let c=0;c<3;c++) {
            const i=p+c, blur=(original[i-4]+original[i+4]+original[i-w*4]+original[i+w*4])/4
            data[i]=Math.max(0,Math.min(255,original[i]+0.7*(original[i]-blur)))
          }
        }
        ctx.putImageData(frame,0,0)
        resolve(canvas.toDataURL('image/png'))
      } catch(e){reject(e)}
    }
    img.onerror=reject; img.src=src
  })
}
export default function StoryEditor({ close, opponents }: { close: () => void; opponents: { id: string; label: string }[] }) {
  const [story,setStory] = useState<Story>(() => structuredClone(readStory()))
  useEffect(()=>{let active=true;loadStory().then(s=>{if(active)setStory(structuredClone(s))});return ()=>{active=false}},[])
  const [tab,setTab] = useState<'lines'|'characters'|'backgrounds'|'effects'>('lines')
  const [scene,setScene] = useState(1)
  const [notice,setNotice] = useState('')
  const scenes = Array.from(new Set([1,2,3,4,5,...story.lines.map(l=>l.scene),...Object.keys(story.backgrounds).map(Number)])).sort((a,b)=>a-b)
  const updateLine = (i:number, patch:Partial<Line>) => setStory(s=>({...s,lines:s.lines.map((l,j)=>j===i?{...l,...patch}:l)}))
  const move = (i:number, delta:number) => setStory(s=>{const lines=[...s.lines], j=i+delta;if(j<0||j>=lines.length)return s;[lines[i],lines[j]]=[lines[j],lines[i]];return {...s,lines}})
  const upload = (file:File|undefined, done:(v:string)=>void) => { if(file) imageFile(file,done,()=>setNotice('No se pudo abrir la imagen. Usa una imagen de hasta 15 MB.')) }
  const save = async () => {
    if(!story.lines.length || story.lines.some(l=>!l.text.trim()) || story.characters.some(c=>!c.name.trim())) return setNotice('Completa los diálogos y nombres antes de guardar.')
    try { await saveStory(story);setNotice('Historia guardada en este navegador.') } catch { setNotice('No hay espacio suficiente para guardar las imágenes.') }
  }
  const addLine = () => setStory(s=>({...s,lines:[...s.lines,{scene,who:'narrator',text:'Nuevo diálogo'}].sort((a,b)=>a.scene-b.scene)}))
  const addCharacter = () => setStory(s=>({...s,characters:[...s.characters,{id:'personaje-'+Date.now(),name:'Nuevo personaje'}]}))
  const field = {width:'100%',padding:10,boxSizing:'border-box' as const}
  return <div role="dialog" aria-modal="true" aria-label="Editar historia introductoria" style={{position:'fixed',inset:0,zIndex:11000,background:'#101522',color:'#fff',overflowY:'auto',padding:'clamp(16px,4vw,48px)'}}>
    <div style={{maxWidth:1000,margin:'auto',display:'grid',gap:16}}>
      <button onClick={close}>← VOLVER A ADMINISTRACIÓN</button>
      <h1>Editar historia introductoria</h1>
      <p>Personaliza el relato, los letreros, los personajes y los fondos. Los cambios se guardan en este navegador.</p>
      <label>Continuar la historia después de derrotar a <select value={story.gateOpponentId ?? ''} onChange={e=>setStory(s=>({...s,gateOpponentId:e.target.value || undefined}))}><option value=''>Sin oponente asignado</option>{opponents.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
        <button onClick={()=>setTab('lines')}>Diálogos y escenas</button><button onClick={()=>setTab('characters')}>Personajes</button><button onClick={()=>setTab('backgrounds')}>Fondos</button><button onClick={()=>setTab('effects')}>Efectos de fondo</button>
      </div>
      {tab==='lines' && <>
        <label>Escena <select value={scene} onChange={e=>setScene(Number(e.target.value))}>{scenes.map(n=><option key={n} value={n}>Escena {n}</option>)}</select></label>
        <fieldset><legend>Personajes presentes en esta escena</legend>
          {story.characters.map(c=>{
            const present=(story.cast?.[String(scene)] ?? (scene===2?[]:['ishizu'])).includes(c.id)
            return <label key={c.id} style={{display:'block'}}><input type="checkbox" checked={present} onChange={e=>{
              const current=story.cast?.[String(scene)] ?? (scene===2?[]:['ishizu'])
              const next=e.target.checked?[...current,c.id]:current.filter(id=>id!==c.id)
              setStory(s=>({...s,cast:{...s.cast,[String(scene)]:next}}))
            }}/>{c.name}</label>
          })}
          <small>Selecciona los personajes que aparecerán en esta escena.</small>
          <label style={{display:'block'}}><input type="checkbox" checked={!(story.cast?.[String(scene)] ?? []).includes('!hero')} onChange={e=>{
            const current=story.cast?.[String(scene)] ?? (scene===2?[]:['ishizu'])
            const next=e.target.checked?current.filter(id=>id!=='!hero'):[...current,'!hero']
            setStory(s=>({...s,cast:{...s.cast,[String(scene)]:next}}))
          }}/> Tu duelista</label>
        </fieldset>
        <button onClick={()=>{const n=Math.max(...scenes)+1;setStory(s=>({...s,backgrounds:{...s.backgrounds,[n]:''}}));setScene(n)}}>Añadir escena</button>
        {story.lines.map((l,i)=>l.scene!==scene?null:<div key={i} style={{border:'1px solid #555',padding:14,display:'grid',gap:8}}>
          <b>Letrero {i+1}</b>
          <label>Personaje que habla <select value={l.who} onChange={e=>updateLine(i,{who:e.target.value})}><option value="narrator">Narrador</option><option value="hero">Tu duelista</option>{story.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <textarea style={field} rows={3} value={l.text} onChange={e=>updateLine(i,{text:e.target.value})}/>
          <small>Usa { '{nombre}' } para mostrar el nombre del jugador.</small>
          <label>Efecto <select value={l.fx||''} onChange={e=>updateLine(i,{fx:(e.target.value||undefined) as Line['fx']})}><option value="">Ninguno</option><option value="flash">Destello</option><option value="hit">Impacto</option><option value="shatter">Ruptura</option></select></label>
          <label>Escena <select value={l.scene} onChange={e=>updateLine(i,{scene:Number(e.target.value)})}>{scenes.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
          <div><button onClick={()=>move(i,-1)}>↑</button> <button onClick={()=>move(i,1)}>↓</button> <button onClick={()=>setStory(s=>({...s,lines:s.lines.filter((_,j)=>j!==i)}))}>Eliminar letrero</button></div>
        </div>)}
        <button onClick={addLine}>Añadir diálogo o narración</button>
        <button onClick={()=>{
          if(scene<=5) return setNotice('Las escenas originales no se pueden eliminar.')
          if(!window.confirm('¿Eliminar la Escena '+scene+'? También se eliminarán sus diálogos, personajes asignados, fondo y efecto.')) return
          const deleted=scene
          setStory(s=>{
            const backgrounds={...s.backgrounds}; delete backgrounds[String(deleted)]
            const cast={...s.cast}; delete cast[String(deleted)]
            const backgroundEffects={...s.backgroundEffects}; delete backgroundEffects[String(deleted)]
            return {...s,lines:s.lines.filter(l=>l.scene!==deleted),backgrounds,cast,backgroundEffects}
          })
          setScene(5)
          setNotice('Escena '+deleted+' eliminada. Guarda la historia para conservar el cambio.')
        }}>Eliminar escena</button>
      </>}
      {tab==='characters' && <>
        <p>El jugador se selecciona al comenzar. Aquí puedes añadir los demás personajes del relato.</p>
        {story.characters.map((c,i)=><div key={c.id} style={{border:'1px solid #555',padding:14,display:'grid',gap:8}}>
          <label>Nombre <input style={field} value={c.name} onChange={e=>setStory(s=>({...s,characters:s.characters.map((v,j)=>j===i?{...v,name:e.target.value}:v)}))}/></label>
          <GaleriaPersonajes key={c.id} onSelect={image=>setStory(s=>({...s,characters:s.characters.map((v,j)=>j===i?{...v,image}:v)}))}/>
          {c.image && <img src={c.image} alt={c.name} style={{height:180,objectFit:'contain'}}/>}
          <label>Imagen del personaje <input type="file" accept="image/*" onChange={e=>upload(e.target.files?.[0],image=>setStory(s=>({...s,characters:s.characters.map((v,j)=>j===i?{...v,image}:v)})))}/></label>
          <button onClick={()=>setStory(s=>({...s,characters:s.characters.map((v,j)=>j===i?{...v,image:undefined}:v)}))}>Quitar imagen</button>
          <button onClick={()=>{if(story.lines.some(l=>l.who===c.id))return setNotice('Primero cambia los letreros de este personaje.');setStory(s=>({...s,characters:s.characters.filter(v=>v.id!==c.id)}))}}>Eliminar personaje</button>
        </div>)}
        <button onClick={addCharacter}>Añadir personaje</button>
      </>}
      {tab==='backgrounds' && scenes.map(n=><div key={n} style={{border:'1px solid #555',padding:12}}>
        <b>Fondo de escena {n}</b>
        {story.backgrounds[String(n)] && <img src={story.backgrounds[String(n)]} alt={'Escena '+n} style={{display:'block',maxWidth:'100%',height:160,objectFit:'contain'}}/>}
        <input type="file" accept="image/*" onChange={e=>upload(e.target.files?.[0],image=>setStory(s=>({...s,backgrounds:{...s.backgrounds,[n]:image}})))}/>
        <button disabled={!story.backgrounds[String(n)] && !originalBackground(n)} onClick={async()=>{
          try {
            const hd=await enhanceBackground(story.backgrounds[String(n)] || originalBackground(n))
            setStory(s=>({...s,backgrounds:{...s.backgrounds,[n]:hd}}))
            setNotice('Fondo ampliado. Guarda la historia para conservarlo.')
          } catch {setNotice('No se pudo ampliar el fondo.')}
        }}>Mejorar fondo a HD</button>
        <button onClick={()=>setStory(s=>({...s,backgrounds:{...s.backgrounds,[n]:''}}))}>Restaurar fondo</button>
      </div>)}
      {tab==='effects' && <>
        <p>Elige un efecto para cada escena. Se reproducirá detrás de los personajes durante la narración.</p>
        <label>Escena <select value={scene} onChange={e=>setScene(Number(e.target.value))}>{scenes.map(n=><option key={n} value={n}>Escena {n}</option>)}</select></label>
        <label>Efecto de fondo <select value={story.backgroundEffects?.[String(scene)] ?? -1} onChange={e=>{const v=Number(e.target.value);setStory(s=>({...s,backgroundEffects:{...s.backgroundEffects,[String(scene)]:v}}))}}>
          <option value={-1}>Ninguno</option>{EFFECTS.map((fx,i)=><option key={i} value={i}>{fx.name}</option>)}
        </select></label>
        <div style={{position:'relative',height:220,overflow:'hidden',background:'#19132c',border:'1px solid #555'}}>
          {story.backgrounds[String(scene)] && <img src={story.backgrounds[String(scene)]} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/>}
          <StoryEffects effect={story.backgroundEffects?.[String(scene)]}/>
        </div>
      </>}
      <button onClick={save}>GUARDAR HISTORIA</button>
      <button onClick={()=>{if(window.confirm('¿Restaurar toda la historia original?')){setStory(structuredClone(DEFAULT_STORY));setScene(1);setNotice('Historia original cargada. Guarda para confirmar.')}}}>Restaurar historia original</button>
      {notice && <p role="status">{notice}</p>}
    </div>
  </div>
}
