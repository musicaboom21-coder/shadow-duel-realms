import './DuelCinema.css'
export default function DuelCinema({kind}:{kind:'attack'|'magic'|'fusion'}) {
  return <div className={'duel-cinema cinema-'+kind} aria-hidden="true">
    <i className="cinema-flash"/><i className="cinema-ring"/><i className="cinema-ring" style={{animationDelay:'.12s'}}/>
    {Array.from({length:24},(_,i)=><i key={'r'+i} className="cinema-ray" style={{transform:'rotate('+i*15+'deg)',animationDelay:(i%4)*.025+'s'}}/>)}
    {Array.from({length:40},(_,i)=>{const a=i*2.39996;const d=100+(i%9)*30;return <i key={'s'+i} className="cinema-spark" style={{'--dx':Math.cos(a)*d+'px','--dy':Math.sin(a)*d+'px'} as React.CSSProperties}/>})}
  </div>
}
