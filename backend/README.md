# Backend (MVP)

Базовый API для фазы 1 (MVP): офисы, этажи, рабочие места и бронирования.

## Запуск

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Роли

- Для операций создания офисов/этажей/мест требуется заголовок `X-Role: admin`.
- Бронирование доступно всем пользователям.

## Примеры запросов

```bash
curl -X POST http://localhost:8000/offices \
  -H 'Content-Type: application/json' \
  -H 'X-Role: admin' \
  -d '{"name": "HQ", "address": "Main st."}'

curl -X POST http://localhost:8000/floors \
  -H 'Content-Type: application/json' \
  -H 'X-Role: admin' \
  -d '{"office_id": 1, "name": "1 этаж"}'

curl -X POST http://localhost:8000/desks \
  -H 'Content-Type: application/json' \
  -H 'X-Role: admin' \
  -d '{"floor_id": 1, "label": "A-01", "type": "flex"}'

curl -X PATCH http://localhost:8000/desks/1 \
  -H 'Content-Type: application/json' \
  -H 'X-Role: admin' \
  -d '{"type": "fixed", "assigned_to": "ivan"}'

curl -X POST http://localhost:8000/reservations \
  -H 'Content-Type: application/json' \
  -d '{"desk_id": 1, "user_id": "ivan", "reservation_date": "2024-08-01", "start_time": "09:00", "end_time": "18:00"}'

curl -X DELETE http://localhost:8000/desks/1 \
  -H 'X-Role: admin'
```
