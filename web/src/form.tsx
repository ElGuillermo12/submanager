import {FormEvent, useEffect, useRef, useState} from 'react'
import {CalendarDays, X} from 'lucide-react'
import {api, calendar, Dashboard, months} from './api'

type Props = {data: Dashboard; csrf: string; close: () => void; saved: () => void}

export function AddForm({data, csrf, close, saved}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [day, setDay] = useState(+data.today.slice(-2))
  const [month, setMonth] = useState(+data.today.slice(5, 7))
  const [yearly, setYearly] = useState(false)
  const [category, setCategory] = useState(String(data.categories[0].id))
  const [first, setFirst] = useState('')
  const [min, setMin] = useState('')
  const [error, setError] = useState('')
  const [ruleError, setRuleError] = useState('')
  const [busy, setBusy] = useState(false)
  const cadence = yearly ? 'yearly' : 'monthly'
  const schedule = {cadence, day, month: yearly ? month : null}

  useEffect(() => {
    const modal = dialog.current!
    const trigger = document.activeElement as HTMLElement | null
    modal.showModal()
    modal.querySelector<HTMLInputElement>('input[name=service]')?.focus()
    return () => { modal.close(); trigger?.focus() }
  }, [])

  useEffect(() => {
    let current = true
    setFirst('')
    setMin('')
    setRuleError('')
    setError('')
    api<{first: string}>('preview', schedule, csrf).then(({first}) => {
      if (current) { setMin(first); setFirst(first) }
    }).catch(e => { if (current) setRuleError(e.message) })
    return () => { current = false }
  }, [day, month, yearly, csrf])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !min) return
    const values = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api('subscriptions', {
        ...schedule, first, service: values.get('service'), amount: values.get('amount'),
        category_id: category === 'new' ? null : +category, new_category: values.get('new'),
        website: values.get('website') || null, notes: values.get('notes'),
      }, csrf)
      saved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return <dialog ref={dialog} onCancel={e => {e.preventDefault(); if (!busy) close()}} aria-labelledby="add-title">
    <form onSubmit={submit}>
      <div className="between">
        <h2 id="add-title">Afegeix una subscripció</h2>
        <button type="button" className="icon" aria-label="Tanca" onClick={close} disabled={busy}><X/></button>
      </div>
      <label>Servei o aplicació<input required name="service" maxLength={120} placeholder="Nom del servei"/></label>
      <div className="pair">
        <label>Import per càrrec (€)<input name="amount" required inputMode="decimal" placeholder="0,00"/></label>
        <label>Periodicitat<select value={cadence} onChange={e => setYearly(e.target.value === 'yearly')}>
          <option value="monthly">Mensual</option><option value="yearly">Anual</option>
        </select></label>
      </div>
      <div className="pair">
        <label>Dia de cobrament<select value={day} onChange={e => setDay(+e.target.value)}>
          {Array.from({length: 31}, (_, i) => <option key={i}>{i+1}</option>)}
        </select></label>
        {yearly && <label>Mes de cobrament<select value={month} onChange={e => setMonth(+e.target.value)}>
          {months.map((label, i) => <option key={label} value={i+1}>{label}</option>)}
        </select></label>}
      </div>
      <label>Primer càrrec a preveure<input type="date" required min={min} max="9998-12-31"
        value={first} onChange={e => setFirst(e.target.value)} disabled={!min}/></label>
      {ruleError && <p role="alert">{ruleError}</p>}
      {first && <div className="preview" aria-live="polite"><CalendarDays size={17}/> Primer càrrec · {calendar(first)}</div>}
      <label>Categoria<select value={category} onChange={e => setCategory(e.target.value)}>
        {data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        <option value="new">+ Crea una categoria</option>
      </select></label>
      {category === 'new' && <label>Nom de la categoria<input required name="new" maxLength={60}/></label>}
      <details>
        <summary>Web i notes opcionals</summary>
        <label>Web del servei<input type="url" name="website" maxLength={1024} placeholder="https://"/></label>
        <label>Notes<textarea name="notes" maxLength={2000}/></label>
      </details>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={close}>Cancel·la</button>
        <button disabled={busy || !min}>{busy ? 'Desant…' : 'Desa la subscripció'}</button>
      </div>
    </form>
  </dialog>
}
