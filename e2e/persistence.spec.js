const {test, expect} = require('@playwright/test')
const fs = require('node:fs')
const passwords = JSON.parse(fs.readFileSync('/run/accounts.json', 'utf8'))
const url = 'http://127.0.0.1:8082'

test('MariaDB · persistència després del reinici', async ({request}) => {
  const login = await request.post(url + '/api/login', {
    headers: {Origin:url}, data: {username:'pau', password:passwords.pau}
  })
  expect(login.status()).toBe(200)
  const data = await (await request.get(url + '/api/dashboard')).json()
  expect([data.count,data.remaining,data.annual]).toEqual([2,7000,18000])
  expect(data.items[0].category).toBe('Cultura')
})
