const {test, expect} = require('@playwright/test')
const fs = require('node:fs')
const passwords = JSON.parse(fs.readFileSync('/run/accounts.json', 'utf8'))
const url = 'http://127.0.0.1:8082'
test.use({baseURL: url, viewport: {width: 1440, height: 980}, locale: 'ca-ES'})

async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({path: '/screens/' + name + '.png', fullPage: true})
}

async function signIn(page, username) {
  await page.goto('/')
  await page.getByLabel('Nom d’usuari').fill(username)
  await page.getByLabel('Contrasenya', {exact: true}).fill(passwords[username])
  await page.getByLabel('Contrasenya', {exact: true}).press('Enter')
  await expect(page.getByRole('heading', {name:'Inici', exact:true})).toBeVisible()
}

async function login(request, user) {
  const response = await request.post('/api/login', {
    headers: {Origin:url}, data: {username:' ' + user.toUpperCase() + ' ', password:passwords[user]}
  })
  expect(response.status()).toBe(200)
  expect(response.headers()['set-cookie']).toMatch(/HttpOnly.*SameSite=strict/i)
  return (await response.json()).csrf
}

test('Titular · alta des de les dues pantalles i cas de gener', async ({page}) => {
  await signIn(page,'pau')
  await expect(page.getByText('Encara no tens subscripcions')).toBeVisible()
  const add = page.getByRole('button', {name:'Afegeix una subscripció'})
  await add.click()
  const service = page.getByLabel('Servei o aplicació')
  await expect(service).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(add).toBeFocused()
  await add.click()
  await service.fill('Música')
  await page.getByLabel('Import per càrrec').fill('10,00')
  await page.getByLabel('Dia de cobrament').selectOption({label:'25'})
  await expect(page.getByLabel('Primer càrrec')).toHaveValue('2027-01-25')
  await page.getByLabel('Categoria').selectOption('new')
  await page.getByLabel('Nom de la categoria').fill('Cultura')
  await page.getByRole('button', {name:'Desa la subscripció'}).click()
  await expect(page.getByRole('link', {name:'Música'})).toBeVisible()
  await page.getByRole('navigation').getByText('Subscripcions').click()
  await add.click()
  await service.fill('Biblioteca digital')
  await page.getByLabel('Import per càrrec').fill('60')
  await page.getByLabel('Periodicitat').selectOption('yearly')
  await page.getByLabel('Dia de cobrament').selectOption({label:'29'})
  await expect(page.getByLabel('Primer càrrec')).toHaveValue('2027-01-29')
  await capture(page, 'alta')
  await page.getByRole('button', {name:'Desa la subscripció'}).click()
  const annual = page.getByRole('row').filter({hasText:'Biblioteca digital'})
  await expect(annual.getByRole('cell').nth(2)).toHaveText('—')
  await annual.getByRole('link').click()
  await page.reload()
  await expect(page.getByRole('heading',{name:'Biblioteca digital'})).toBeVisible()
  await expect(page.locator('.price')).toHaveText('60,00 € a l’any')
  await capture(page, 'fitxa')
  await page.getByRole('navigation').getByText('Inici').click()
  await expect(page.locator('.stat strong')).toHaveText(['70,00 €','180,00 €','2'])
  await expect(page.locator('.stat p')).toHaveText('Del 20 al 31 de gener')
  await expect(page.locator('.breakdown b').last()).toHaveText('70,00 €')
  await capture(page,'gener')
  await page.getByRole('link',{name:'Música'}).click()
  await expect(page.locator('.price')).toHaveText('10,00 € al mes')
  await page.goto('/')
  await page.locator('.plot button').first().focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('.breakdown b').last()).toHaveText('10,00 €')
  await page.getByRole('button',{name:'Compte de Pau'}).click()
  await page.getByText('Tanca la sessió').click()
  await expect(page.getByLabel('Nom d’usuari')).toBeVisible()
})

test('Escriptori i mòbil · llista, inici i validació recuperable', async ({page}) => {
  await page.goto('/')
  await expect(page.getByLabel('Nom d’usuari')).toBeVisible()
  const icon = await page.locator('link[rel="icon"]').getAttribute('href')
  const favicon = await page.request.get(icon)
  expect(favicon.headers()['content-type']).toContain('image/svg+xml')
  await expect(page.locator('.brand img')).toHaveAttribute('src', icon)
  await capture(page,'login')
  for (const width of [360,390]) {
    await page.setViewportSize({width,height:844})
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    if (width === 390) await capture(page,'login-mobil')
  }
  await page.setViewportSize({width:1440,height:980})
  await signIn(page,'mar')
  await expect(page.locator('header .brand img')).toHaveAttribute('src', icon)
  await expect(page.locator('tbody tr')).toHaveCount(9)
  await capture(page,'inici')
  await page.goto('/subscripcions')
  await expect(page.getByText('Spotify')).toBeVisible()
  await expect(page.locator('[data-field="Estat"] .badge', {hasText:'Activa'})).toHaveCount(9)
  await capture(page,'subscripcions')
  for (const width of [360,390]) {
    await page.setViewportSize({width,height:844})
    for (const path of ['/', '/subscripcions']) {
      await page.goto(path)
      await expect(page.getByText('Spotify')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (path === '/') await expect(page.locator('.stat p')).toHaveText('Del 20 al 31 de gener')
      else await expect(page.locator('[data-field="Estat"] .badge').first()).toBeVisible()
      if (width === 390) await capture(page,path === '/' ? 'mobil' : 'subscripcions-mobil')
    }
  }
  await page.getByRole('button',{name:'Afegeix una subscripció'}).click()
  await page.getByLabel('Servei o aplicació').fill('Un nom llarg de servei de prova '.repeat(3))
  await page.getByLabel('Import per càrrec').fill('0,001')
  await page.getByRole('button',{name:'Desa la subscripció'}).click()
  await expect(page.getByRole('alert')).toContainText('decimals')
  await expect(page.getByLabel('Servei o aplicació')).toHaveValue(/Un nom llarg/)
  await page.getByLabel('Import per càrrec').fill('1254,25')
  await page.getByRole('button',{name:'Desa la subscripció'}).click()
  await expect(page.getByRole('link',{name:/Un nom llarg/})).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('Estat · una baixa futura continua activa fins al dia efectiu', async ({page}) => {
  // Simula la resposta de la segona fita sense activar el flux de baixa.
  await signIn(page, 'mar')
  const data = await (await page.request.get('/api/dashboard')).json()
  data.items[0].cancelled = data.today
  data.items[0].next = null
  data.items[1].cancelled = '2027-01-31'
  data.items[1].next = data.today
  await page.route('**/api/dashboard', route => route.fulfill({json:data}))
  await page.goto('/subscripcions')
  const badges = page.locator('[data-field="Estat"] .badge')
  await expect(badges.first()).toHaveText('Cancel·lada')
  await expect(badges.first()).toHaveCSS('background-color', 'rgb(255, 229, 229)')
  await expect(badges.first()).toHaveCSS('color', 'rgb(153, 37, 50)')
  await expect(badges.nth(1)).toHaveText('Activa')
  const today = page.locator('tbody tr').nth(1).getByText('Avui', {exact:true})
  for (const prop of ['background-color','color','padding','border-radius']) {
    await expect(badges.nth(1)).toHaveCSS(prop, await today.evaluate((el,p) => getComputedStyle(el)[p], prop))
  }
})

test('API · aïllament, categoria aliena, origen, CSRF, revocació', async ({request, playwright}) => {
  const other = await playwright.request.newContext({baseURL:url})
  await login(other,'mar')
  const mar = await (await other.get('/api/dashboard')).json()
  const csrf = await login(request,'pau')
  const headers = {Origin:url,'X-CSRF-Token':csrf}
  const response = await request.get('/api/dashboard')
  expect(response.headers()['cache-control']).toBe('no-store')
  const pau = await response.json()
  expect(pau.items.some(s => s.id === mar.items[0].id)).toBeFalsy()
  const detail = '/api/subscriptions/' + mar.items[0].id
  expect((await other.get(detail)).status()).toBe(200)
  expect((await request.get(detail)).status()).toBe(404)
  expect((await request.get('/api/subscriptions/999999')).status()).toBe(404)
  const data = {service:'Prova',day:25,cadence:'monthly',first:'2027-01-25',amount:'1'}
  for (const [extra, expected] of [
    [{category_id:mar.categories[0].id},404], [{owner:1},422],
    [{amount:'-1'},422], [{amount:'0'},422], [{amount:'1.234'},422],
    [{first:'2027-01-26'},422], [{first:'2026-12-25'},422],
    [{cadence:'yearly',month:4,day:31},422], [{website:'javascript:alert(1)'},422]
  ]) {
    expect((await request.post('/api/subscriptions',{headers,data:{...data,...extra}})).status()).toBe(expected)
  }
  for(const bad of [{Origin:url}, {...headers,Origin:'https://example.invalid'}]) {
    expect((await request.post('/api/subscriptions',{headers:bad,data})).status()).toBe(403)
  }
  const cookie = (await request.storageState()).cookies[0]
  expect((await request.post('/api/logout',{headers})).status()).toBe(204)
  expect((await request.get('/api/dashboard',{headers:{cookie:cookie.name+'='+cookie.value}})).status()).toBe(401)
  await other.dispose()
})

test('API · denegació per defecte per a altres rols i sessió anònima', async ({request}) => {
  expect((await request.get('/api/dashboard')).status()).toBe(401)
  for(const user of ['ona','nil']) {
    const csrf = await login(request,user)
    for (const path of ['/api/dashboard','/api/subscriptions/1']) {
      expect((await request.get(path)).status()).toBe(403)
    }
    const response = await request.post('/api/subscriptions',{
      data:{service:'Fora', amount:'12', cadence:'monthly',day:25,first:'2027-01-25'},
      headers:{Origin:url,'X-CSRF-Token':csrf}
    })
    expect(response.status()).toBe(403)
  }
})

test('API · missatge homogeni i límit d’intents', async ({request}) => {
  const attempt = username => request.post('/api/login', {
    headers:{Origin:url}, data:{username,password:require('node:crypto').randomUUID()}
  })
  const known = await attempt('mar')
  const unknown = await attempt('inexistent')
  expect(known.status()).toBe(401)
  expect(unknown.status()).toBe(401)
  expect(await known.json()).toEqual(await unknown.json())
  for(let i=0; i<7; i++) expect((await attempt(' INEXISTENT ')).status()).toBe(401)
  expect((await attempt('inexistent')).status()).toBe(429)
})
