import {useState} from 'react'
import {ArrowLeft, ArrowUpRight, CalendarClock, CalendarRange, ChevronRight, Layers3} from 'lucide-react'
import {calendar, Dashboard, euro, Month, period, rule, Subscription} from './api'

function Initials({name}: {name: string}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('')
  return <span aria-hidden="true" className={'initials tone' + (name.charCodeAt(0) % 6)}>{initials.toUpperCase()}</span>
}

function Due({sub, today}: {sub: Subscription; today: string}) {
  return sub.next ? <>{calendar(sub.next)} {sub.next === today && <span className="badge">Avui</span>}</> : <>Cap càrrec previst</>
}

function Status({cancelled, today}: {cancelled: string | null; today: string}) {
  if (cancelled && cancelled <= today) return <span className="badge cancelled">Cancel·lada</span>
  return <><span className="badge">Activa</span>{cancelled && <div>Baixa el {calendar(cancelled)}</div>}</>
}

export function List({data, detailed = false}: {data: Dashboard; detailed?: boolean}) {
  return <section className={'panel list' + (detailed ? ' detailed' : '')}>
    <div className="between">
      <h2>{detailed ? 'Subscripcions actives' : 'Pròxims cobraments'}</h2>
      {!detailed && <a href="/subscripcions">Veure-les totes <ArrowUpRight size={16}/></a>}
    </div>
    {!data.count ? <div className="empty"><Layers3/><h3>Encara no tens subscripcions</h3>
      Afegeix la primera per veure els cobraments previstos.</div> :
      <table>
        <thead><tr><th>Servei</th>
          {detailed && <><th>Categoria</th><th>Mensual</th><th>Anual equivalent</th></>}
          <th>Pròxim cobrament</th>{!detailed && <th>Import</th>}<th>Periodicitat</th>
          {detailed && <><th>Dia habitual</th><th>Estat</th></>}<th aria-label="Fitxa"/>
        </tr></thead>
        <tbody>{data.items.map(s => <tr key={s.id}>
          <td className="service"><a href={'/subscripcions/' + s.id}><Initials name={s.service}/>{s.service}</a></td>
          {detailed && <>
            <td data-field="Categoria">{s.category}</td>
            <td data-field="Mensual">{s.month ? '—' : euro(s.cents)}</td>
            <td data-field="Anual equivalent">{euro(s.annual)}</td>
          </>}
          <td className="due" data-field="Pròxim cobrament"><Due sub={s} today={data.today}/></td>
          {!detailed && <td className="amount">{s.next ? euro(s.cents) : '—'}</td>}
          <td className="cadence" data-field="Periodicitat"><span className={s.month ? 'annual' : 'monthly'}>{period(s)}</span></td>
          {detailed && <>
            <td data-field="Dia habitual">{rule(s)}</td>
            <td data-field="Estat"><Status cancelled={s.cancelled} today={data.today}/></td>
          </>}
          <td className="chevron"><ChevronRight size={16}/></td>
        </tr>)}</tbody>
      </table>}
  </section>
}

// Les fronteres de la previsió són dates ISO exclusives, independents del fus del navegador.
const previousDay = (iso: string) => new Date(Date.parse(iso) - 86400000).toISOString().slice(0, 10)

function remainingPeriod({today, months}: Dashboard) {
  const end = previousDay(months[1].start)
  const last = calendar(end, {day: 'numeric', month: 'long'})
  return today === end ? 'Avui, ' + last : `Del ${Number(today.slice(-2))} al ${last}`
}

export function Stats({data}: {data: Dashboard}) {
  return <div className="stats">
    {[
      {title: 'Càrrecs que queden aquest mes', value: euro(data.remaining), Icon: CalendarClock, note: remainingPeriod(data)},
      {title: 'Cost anual equivalent', value: euro(data.annual), Icon: CalendarRange},
      {title: 'Subscripcions actives', value: data.count, Icon: Layers3}
    ].map(({title, value, Icon, note}) => <section key={title} className="panel stat">
      <span className="tile"><Icon size={21}/></span><h2>{title}</h2><strong>{value}</strong>
      {note && <p>{note}</p>}
    </section>)}
  </div>
}

const total = (m: Month) => m.monthly + m.yearly
const label = (m: Month) => calendar(m.start, {month: 'long', year: 'numeric'})

export function Forecast({data, full = false}: {data: Dashboard; full?: boolean}) {
  const [selected, select] = useState(0)
  const current = data.months[selected]
  const max = Math.max(100, ...data.months.map(total))
  const step = Math.pow(10, Math.floor(Math.log10(max)) - 1) * 2
  const ceiling = Math.ceil(max / step) * step
  const end = previousDay(data.until)
  return <section className="panel chart">
    <div className="between">
      <h2>Previsió de càrrecs</h2>
      {!full && <a href="/analisi">Anàlisi <ArrowUpRight size={16}/></a>}
    </div>
    <p>{calendar(data.today)} – {calendar(end)}</p>
    <div className="legend"><span>Mensuals</span><span>Anuals</span></div>
    <div className="plot">
      {[1,.75,.5,.25,0].map(r => <div key={r} className="gridline" style={{bottom: r*100 + '%'}}>
        <span>{(r*ceiling/100).toLocaleString("ca-ES", {maximumFractionDigits:2, notation:"compact"})} €</span></div>)}
      {data.months.map((m,i) => <button key={m.start} onFocus={() => select(i)}
        onMouseEnter={() => select(i)} onClick={() => select(i)} aria-pressed={i===selected}
        aria-label={label(m) + ', ' + euro(total(m))}>
        <i style={{height: m.yearly / ceiling * 100 + '%'}}/>
        <i style={{height: m.monthly / ceiling * 100 + '%'}}/>
        <small>{calendar(m.start, {month:'short'}).replace('.', '').slice(0,3)}</small>
      </button>)}
    </div>
    <div className="breakdown" aria-live="polite">
      <div><b>{label(current)}</b><b>{euro(total(current))}</b></div>
      <div>Mensuals <span>{euro(current.monthly)}</span></div>
      <div>Anuals <span>{euro(current.yearly)}</span></div>
    </div>
  </section>
}

export function Detail({s}: {s: Subscription}) {
  return <>
    <a className="back" href="/subscripcions"><ArrowLeft size={17}/> Subscripcions</a>
    <section className="panel detail">
      <div className="identity"><Initials name={s.service}/><h1>{s.service}</h1><span className="badge">Activa</span></div>
      <div className="price">{euro(s.cents)} <small>{s.month ? 'cada any' : 'cada mes'}</small></div>
      <dl>
        <div><dt>Pròxim cobrament</dt><dd>{s.next ? calendar(s.next) : 'Cap càrrec previst'}</dd></div>
        <div><dt>Cost anual equivalent</dt><dd>{euro(s.annual)}</dd></div>
        <div><dt>Periodicitat</dt><dd>{period(s)}</dd></div>
        <div><dt>Dia habitual</dt><dd>{rule(s)}</dd></div>
        <div><dt>Primer càrrec</dt><dd>{calendar(s.first)}</dd></div>
        <div><dt>Categoria</dt><dd>{s.category}</dd></div>
        <div><dt>Web del servei</dt><dd>{s.website ? <a href={s.website} rel="noreferrer" target="_blank">{s.website}</a> : '—'}</dd></div>
        <div><dt>Notes</dt><dd>{s.notes || '—'}</dd></div>
        {s.cancelled && <div><dt>Data de baixa</dt><dd>{calendar(s.cancelled)}</dd></div>}
      </dl>
    </section>
  </>
}
