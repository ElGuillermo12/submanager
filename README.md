# SubManager

Primera fita del recorregut de titular. La web en català permet iniciar sessió, afegir quotes mensuals i anuals, consultar totes les actives i obrir la fitxa de cadascuna. Inici presenta els totals i una previsió interactiva de dotze mesos naturals. Anàlisi amplia aquest primer gràfic.

![Inici amb dades fictícies](docs/inici.png)

## Arrencada de DEV

Calen Linux amb Docker Compose, OpenSSL i accés als registres de dependències. Executa les ordres des de l’arrel. El primer pas crea la configuració si encara no existeix. El segon és només per a una base de DEV buida.

```sh
sh dev.sh up -d --wait --build
sh dev.sh seed-dev
sh dev.sh ps
curl -fsS http://127.0.0.1:8081/api/health
```

Obre [SubManager a la VM](http://127.0.0.1:8081). Utilitza exactament aquest origen. Només s’exposa el port de la web a la interfície local. Nginx serveix React i envia `/api` a FastAPI. MariaDB queda a la xarxa interna.

La configuració és a `~/.config/submanager/.env` i les contrasenyes aleatòries de prova, a `~/.config/submanager/.env.accounts`. Si existeix `XDG_CONFIG_HOME`, substitueix `~/.config`. Guarda els dos fitxers en privat. El primer té els camps de [.env.example](.env.example). La data normal és la d’Europa/Madrid. `DEV_DATE` permet fixar-la en format ISO per a proves. `WEB_PORT` modifica el port i l’origen acceptat.

| Usuari fictici | Ús |
| --- | --- |
| mar | Titular amb nou quotes de mostra |
| pau | Titular sense quotes, per provar les altes |
| ona, nil | Consultor i administrador, sense accés a quotes en aquesta fita |

Per crear manualment un administrador en una instal·lació sense sembra, executa `sh dev.sh exec api python manage.py create-admin`. Introdueix una contrasenya única de 12 a 256 caràcters quan es demani. No es passa a la línia d’ordres. La gestió de comptes des de la web correspon a la segona fita.

## Proves a la VM

```sh
sh check.sh
```

Reserva temporalment el port local 8082. El guió crea un projecte Compose separat amb volum nou i data 2027-01-20, compila TypeScript i Vite, executa les migracions, sembra dades i passa les proves de Python i Playwright. Reaplica Alembic amb dades, comprova el model, reinicia els contenidors i torna a entrar. Regenera les captures de `docs/`. En acabar retira el projecte temporal i el seu volum. El runner de Chromium fa servir la xarxa de l’amfitrió Linux.

El cas de control afegeix des d’Inici una mensual de 10 € el dia 25 i des de Subscripcions una anual de 60 € el 29 de gener. El resultat ha de ser **180 € anuals equivalents**, **70 € al gener** i **10 € al febrer**. Les proves de l’API intenten llegir una fitxa aliena, assignar una categoria d’un altre titular i reutilitzar la cookie després de tancar sessió.

[Login](docs/login.png) · [Alta](docs/alta.png) · [Cas de gener](docs/gener.png) · [Subscripcions](docs/subscripcions.png) · [Fitxa](docs/fitxa.png) · [Mòbil](docs/mobil.png)

## Operació

```sh
sh dev.sh logs --tail 80 api web db
sh dev.sh exec api alembic current
sh dev.sh exec api alembic check
sh dev.sh restart
sh dev.sh up -d --wait
```

Per actualitzar, conserva la configuració i el volum `submanager_data`. Revisa les migracions, fes còpia abans de canviar l’esquema i executa `sh dev.sh up -d --wait --build` amb la versió triada. L’API espera la base i aplica `alembic upgrade head`. Per aturar el projecte conservant les dades, fes servir `sh dev.sh down`. L’opció `-v` eliminaria el volum. No regeneris les claus de la base existent.

## Contracte i límits

- [OpenAPI de DEV](http://127.0.0.1:8081/api/openapi.json). Les dates són de calendari `YYYY-MM-DD`. Els límits finals són exclusius. El dia original es conserva quan el venciment s’ajusta a un mes curt.
- `POST /api/login` rep `username` i `password`. `GET /api/session` recupera el perfil i el token CSRF. Les mutacions requereixen l’origen exacte i, amb sessió, la capçalera `X-CSRF-Token`. `POST /api/logout` revoca la sessió.
- `POST /api/preview` calcula la primera data possible a partir de `cadence`, `day` i, si és anual, `month`. `POST /api/subscriptions` rep també `service`, `first` i `amount` com a text en euros (fins a nou dígits enters i dos decimals). Admet una categoria existent o una de nova. Si s’omet, s’assigna Sense categoria.
- `GET /api/dashboard` retorna el context del titular autenticat. `remaining`, `annual`, `months[].monthly` i `months[].yearly` són cèntims sencers. `items` i `GET /api/subscriptions/{id}` comparteixen el model de fitxa amb `cents` per cobrament i `next` com a data o nul.
- Errors amb `detail` en català. 401 indica sessió absent o caducada, 403 permís, origen o CSRF denegat, 404 recurs desconegut o aliè, 409 categoria duplicada, 422 validació i 429 límit d’intents.
- Argon2id amb 64 MiB, tres iteracions i paral·lelisme dos. Cookie opaca HttpOnly i SameSite Strict amb resum SHA-256 al servidor. Inactivitat de 30 minuts amb actualització cada 30 segons, màxim absolut de 12 hores. HTTP sense Secure només a DEV. Límit per minut de vuit intents per usuari i trenta per origen, en memòria d’un procés. Cal revisar el proxy i els límits abans d’exposar el servei.
- La fita següent cobreix edició, filtres, baixes, arxiu, icones, anàlisi completa, perfils, permisos de consulta i demo. Aquesta configuració és de DEV. La preparació i la validació del VPS corresponen a la revisió de llançament.
