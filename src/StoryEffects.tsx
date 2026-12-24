import type { CSSProperties } from 'react'
import './storyEffects.css'
export const EFFECTS = [{"name":"Lluvia","color":"#a4d8ff"},{"name":"Nieve","color":"#ffffff"},{"name":"Fuego","color":"#ff681c"},{"name":"Magia violeta","color":"#bc64ff"},{"name":"Relámpagos","color":"#d9e9ff"},{"name":"Luces mágicas","color":"#f6aaff"},{"name":"Viaje en el tiempo","color":"#62dfff"},{"name":"Luces celestiales","color":"#fff3b5"},{"name":"Tormenta","color":"#8dafff"},{"name":"Lluvia dorada","color":"#ffd25c"},{"name":"Cenizas","color":"#a66b55"},{"name":"Hojas al viento","color":"#a7bb57"},{"name":"Burbujas","color":"#91eaff"},{"name":"Polvo de estrellas","color":"#fff2c4"},{"name":"Aurora boreal","color":"#65ffc5"},{"name":"Niebla","color":"#cbd4df"},{"name":"Humo","color":"#777888"},{"name":"Arena","color":"#d4a66c"},{"name":"Cristales","color":"#a6eaff"},{"name":"Energía azul","color":"#348dff"},{"name":"Energía roja","color":"#ff304d"},{"name":"Portales","color":"#9a65ff"},{"name":"Runas","color":"#f0c45d"},{"name":"Cometas","color":"#c3eaff"},{"name":"Meteoritos","color":"#ff784a"},{"name":"Ondas de agua","color":"#5edfff"},{"name":"Rayos de sol","color":"#ffe39a"},{"name":"Luna y estrellas","color":"#e5d9ff"},{"name":"Chispas","color":"#ffac39"},{"name":"Oscuridad","color":"#583d88"},{"name":"Partículas verdes","color":"#54ed83"},{"name":"Pétalos","color":"#ff9cc8"}] as const
export function StoryEffects({effect}:{effect?:number}) {
  if(effect === undefined || !EFFECTS[effect]) return null
  const color=EFFECTS[effect].color
  const kind=([0,8,9,17,23,24].includes(effect)?'rain':[2,10,16,28].includes(effect)?'rise':[4,18,22].includes(effect)?'flash':[6,14,19,20,21,25,26,27,29].includes(effect)?'rings':[15].includes(effect)?'mist':'float')
  return <div aria-hidden="true" className={'story-fx story-fx-'+kind+' story-fx-id-'+effect} style={{'--fx-color':color} as CSSProperties}>
    {Array.from({length:42},(_,i)=><i key={i} style={{'--x':(i*37+11)%100,'--y':(i*53+7)%100,'--delay':-(i%11)*0.37+'s','--dur':2+(i%7)*0.45+'s','--sz':3+(i%6)*2+'px'} as CSSProperties}/>)}
  </div>
}
