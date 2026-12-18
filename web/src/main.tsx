import {createRoot} from 'react-dom/client'
import {FormEvent, useEffect, useState} from 'react'
import {ArrowRight, BarChart3, CalendarCheck2, ChevronDown, Eye, EyeOff, Headphones, House,
  Layers3, LogOut, Play, Plus, Wallet} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import './style.css'
import {api, ApiError, calendar, Dashboard, Profile, Subscription} from './api'
import {Detail, Forecast, List, Stats} from './views'
import {AddForm} from './form'

const path = location.pathname
const detailId = path.match(/^\/subscripcions\/(\d+)$/)?.[1]
const routes = [
  {url: '/', title: 'Inici', Icon: House},
  {url: '/subscripcions', title: 'Subscripcions', Icon: Layers3},
  {url: '/analisi', title: 'Anàlisi', Icon: BarChart3}
]
const route = routes.find(r => r.url === (detailId ? '/subscripcions' : path))

function Brand() {
  return <a className="brand" href="/">
    <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="11" fill="currentColor"/>
      <path d="M10 22a9 9 0 0 1 14-11l2 2m0-6v6h-6" fill="none" stroke="white" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M26 14a9 9 0 0 1-14 11l-2-2m0 6v-6h6" fill="none" stroke="#cfc8ff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>SubManager
  </a>
}

function Login({message, onLogin}: {message: string; onLogin: (user: Profile) => void}) {
  const [show, toggle] = useState(false)
  const [error, setError] = useState(message)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      onLogin(await api<Profile>('login', Object.fromEntries(new FormData(event.currentTarget))))
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return <main className="login">
    <div className="loginBox">
      <form onSubmit={submit}>
        <Brand/>
        <h1>Inicia la sessió</h1>
        <p>Accedeix a les teves subscripcions.</p>
        <label>Nom d’usuari<input required name="username" autoComplete="username" maxLength={100}/></label>
        <label htmlFor="password">Contrasenya</label>
        <div className="password">
          <input required id="password" type={show ? 'text' : 'password'} name="password" autoComplete="current-password" maxLength={256}/>
          <button type="button" className="icon" aria-label={(show ? 'Amaga' : 'Mostra') + ' la contrasenya'} onClick={() => toggle(!show)}>
            {show ? <EyeOff size={19}/> : <Eye size={19}/>}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy ? 'Entrant…' : 'Inicia la sessió'} <ArrowRight size={18}/></button>
      </form>
      <aside aria-hidden="true">
        <div className="orbit">
          <div className="paper"><CalendarCheck2 size={92} strokeWidth={1.5}/><div/><div/><div/></div>
          <span><Headphones/></span><span><Play/></span><span><Wallet/></span>
        </div>
        <strong>Totes les teves quotes,<br/>en un sol lloc.</strong>
      </aside>
    </div>
  </main>
}

function Header({user}: {user: Profile}) {
  const [open, toggle] = useState(false)
  const [error, setError] = useState('')
  async function logout() {
    try {
      await api('logout', {}, user.csrf)
      location.replace('/')
    } catch (e) { setError((e as Error).message) }
  }
  return <header><div className="wrap">
    <Brand/>
    {user.role === 'titular' && <nav>{routes.map(({url, title, Icon}) =>
      <a key={url} href={url} aria-current={route?.url === url ? 'page' : undefined}><Icon size={18}/>{title}</a>
    )}</nav>}
    <div className="account" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) toggle(false) }}
      onKeyDown={e => { if (e.key === 'Escape') { toggle(false); e.currentTarget.querySelector('button')?.focus() } }}>
      <button className="icon" aria-expanded={open} aria-label={'Compte de ' + user.name} onClick={() => toggle(!open)}>
        <span className="avatar">{user.name[0]}{user.surname[0]}</span><b>{user.name} {user.surname}</b><ChevronDown size={16}/>
      </button>
      {open && <div className="dropdown panel"><button className="icon" onClick={logout}><LogOut size={17}/>Tanca la sessió</button>
        {error && <p role="alert">{error}</p>}</div>}
    </div>
  </div></header>
}

function Content({user}: {user: Profile}) {
  const [data, setData] = useState<Dashboard>()
  const [sub, setSub] = useState<Subscription>()
  const [error, setError] = useState('')
  const [add, showForm] = useState(false)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    if (user.role !== 'titular') return
    let current = true
    async function load() {
      try {
        if (detailId) {
          const s = await api<Subscription>('subscriptions/' + detailId)
          if (current) setSub(s)
        } else {
          const d = await api<Dashboard>('dashboard')
          if (current) setData(d)
        }
      } catch (e) { if (current) setError((e as Error).message) }
    }
    load()
    return () => { current = false }
  }, [revision, user])
  if (user.role !== 'titular') return <p>Aquesta versió només permet consultar les quotes amb un compte de titular.</p>
  if (!route || error) return <><p role="alert">{error || 'No s’ha trobat la pàgina.'}</p><a href="/">Torna a Inici</a></>
  if (sub) return <Detail s={sub}/>
  if (!data) return <p role="status">Carregant…</p>
  return <>
    <div className="heading between">
      <div><h1>{route.title}</h1><p>{calendar(data.today, {dateStyle:'full'})}</p></div>
      {path !== '/analisi' && <button onClick={() => showForm(true)}><Plus size={19}/> Afegeix una subscripció</button>}
    </div>
    {revision > 0 && <p className="success" role="status">Subscripció desada.</p>}
    {path === '/' && <><Stats data={data}/><div className="columns"><List data={data}/><Forecast data={data}/></div></>}
    {path === '/subscripcions' && <List data={data} detailed/>}
    {path === '/analisi' && <Forecast data={data} full/>}
    {add && <AddForm data={data} csrf={user.csrf} close={() => showForm(false)}
      saved={() => { showForm(false); refresh(n => n+1) }}/>}
  </>
}

function App() {
  const [user, setUser] = useState<Profile | null>()
  const [message, setMessage] = useState('')
  useEffect(() => {
    api<Profile>('session').then(setUser).catch(e => {
      if (!(e instanceof ApiError && e.status === 401)) setMessage(e.message)
      setUser(null)
    })
    const expired = () => { setMessage('La sessió ha caducat. Torna a entrar.'); setUser(null) }
    const restore = (e: PageTransitionEvent) => { if (e.persisted) location.reload() }
    window.addEventListener('expired', expired)
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('expired', expired)
      window.removeEventListener('pageshow', restore)
    }
  }, [])
  if (user === undefined) return <main className="wrap" role="status">Carregant…</main>
  if (!user) return <Login message={message} onLogin={setUser}/>
  return <><Header user={user}/><main className="wrap"><Content user={user}/></main></>
}

createRoot(document.getElementById('root')!).render(<App/>)
