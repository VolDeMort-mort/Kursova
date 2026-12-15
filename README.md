# Адаптивна карта морської обстановки

Навчальний проєкт (магістерська робота). Карта району Одеси з цілями берегової РЛС і ГАС: надводні,
підводні, повітряні й наземні, у знаках за APP-6 з належністю «свій / противник / нейтральний /
невідомий». Мета роботи — адаптивне відображення: карта лишається читабельною і при 30 цілях, і при
2000 (групування за масштабом, противник і нові цілі ніколи не групуються, сповіщення про загрози).

```
web/      фронтенд: Vite; інтерфейс — web/public/app/Main.dc.html (+ sea-feed.js, sea-charts.js)
server/   Python: FastAPI + uvicorn, живий генератор обстановки (server/sea) через WebSocket
shared/   schema/sea.schema.json — контракт даних (JSON Schema)
```

Дані дає лише Python-сервер: генератор у реальному часі. Мок-файлів, записів і режиму «без сервера» немає.

## Запуск

Потрібні Python 3.11+ і Node.js 20+. Відкрийте **два** термінали.

Термінал 1, з кореня проєкту:

```bash
pip install -r server/requirements.txt     # один раз
uvicorn server.main:app --reload           # слухає http://localhost:8000
```

Термінал 2:

```bash
cd web
npm i                  # один раз
npm run dev            # http://localhost:5173, потік /ws/sea проксується на сервер
```

Якщо порт 8000 зайнятий (WinError 10013), запустіть сервер з `--port 8010` і створіть
`web/.env.local` з рядком `VITE_WS_URL=ws://localhost:8010/ws`. Vite візьме звідти адресу проксі.

Параметри сторінки (передаються серверу):

| Адреса | Що робить |
|---|---|
| `http://localhost:5173/` | новий випадковий сценарій |
| `http://localhost:5173/?seed=7` | той самий сценарій щоразу (для показу й налагодження) |
| `http://localhost:5173/?load=1000` | сценарій + 1000 фонових цілей (0…2000): перевірка під навантаженням |

## Генератор морської обстановки

Живий потік `ws://localhost:8000/ws/sea?speed=10`: щосекунди положення цілей з аналітикою
зближення, події, рядки водоспаду ГАС і спектрограма вибраної цілі; годинник іде за часом даних.

Контракт і те, як живити кожен віджет: [server/sea/README.md](server/sea/README.md),
JSON Schema: [shared/schema/sea.schema.json](shared/schema/sea.schema.json).
Перевірки: `python -m unittest server.sea.test_sea -v`.

```
server/main.py          FastAPI: /health, /sea/zones, WebSocket /ws/sea (?speed, ?seed, ?load)
server/sea/geo.py       координати, берег, лимани, зони, CPA/TCPA
server/sea/tracks.py    ціль і моделі руху (поворот з обмеженою швидкістю, блукання курсу)
server/sea/scenario.py  початкова обстановка й хвилі нових цілей
server/sea/load.py      фонові цілі навантаження (?load=N)
server/sea/signals.py   доплер, LOFAR, водоспад пеленгів
server/sea/simulator.py крок симуляції, події, повідомлення
```

## Фронтенд

```
web/index.html               перенаправляє на app/Main.dc.html (з параметрами адреси)
web/public/app/Main.dc.html  інтерфейс: карта, групування, картка цілі, панелі, сповіщення
web/public/app/sea-feed.js   підключення до /ws/sea, стан цілей, сліди, застарілі треки, події
web/public/app/sea-charts.js діаграми аналітики (SVG), теми, значення під курсором
web/public/app/_runtime/     рушій шаблонів Main.dc.html (згенерований, не редагувати)
```

| Команда (у `web/`) | Що робить |
|---|---|
| `npm run dev` | UI з даними з Python-сервера |
| `npm run build` | перевірка типів конфігурації і збірка в `web/dist` |
