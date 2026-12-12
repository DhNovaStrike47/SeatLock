# 🎤 SeatLOCK: Concert Seat Booking

A booking service for high-demand concerts. People can see free seats, **hold** them for a few minutes, and **pay**. Holds expire on their own. When many people go for the same seat at the same moment, the seat is sold to **at most one person**, and nobody is charged for a seat they do not get.

Built for the "Concert Seat Booking" problem statement: 50,000 seats, hundreds of thousands of users.

## Features

- **Seat map** for a show of 50,000 seats, organised as 100 sections of 500 seats
- **Hold seats** (up to 6) for 5 minutes, all-or-nothing
- **Auto-expiring holds**: expired seats go back on sale (lazily on read, and by a background sweeper)
- **Pay** with a mock payment gateway; failed payments release the seats
- **No double selling**, even with hundreds of simultaneous requests (proved by a test script)
- **Idempotent requests**: a hold or payment sent twice has the effect of one
- **Live updates** over Socket.IO: seat changes show up in every open browser instantly
- **JWT login** (register / login), passwords hashed with bcrypt
- **Rate limiting**: global per IP, per user for holds, and strict limits on login attempts

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React (Vite), axios, socket.io-client |
| Backend | Node.js, Express, Socket.IO |
| Database | MongoDB with Mongoose |
| Auth | JWT (jsonwebtoken), bcryptjs |
| Protection | express-rate-limit |

## Project structure

```
tech-ahir/
├── backend/
│   ├── scripts/            seed.js, concurrencyTest.js
│   └── src/
│       ├── config/         database connection
│       ├── models/         User, Seat, Booking
│       ├── controllers/    auth, seat, booking (thin HTTP layer)
│       ├── routes/
│       ├── services/       hold.service.js (core logic), payment.service.js
│       ├── jobs/           expireHolds.js (background sweeper)
│       ├── sockets/        Socket.IO setup and broadcast helper
│       └── middleware/     auth, rateLimit, errorHandler
└── frontend/
    └── src/                api, components, hooks, pages
```

## Getting started

**Requirements:** Node.js 18+, MongoDB running locally (or a MongoDB Atlas URI).

### 1. Backend
```bash
cd backend
npm install
```
Create `backend/.env` (see `.env.example`):
```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/concert_booking
HOLD_MINUTES=5
PAYMENT_FAIL_RATE=0
JWT_SECRET=use-a-long-random-string-of-32-or-more-characters
JWT_EXPIRES_IN=7d
RATE_LIMIT_MAX=1000
HOLD_LIMIT_PER_MIN=15
```
Create the 50,000 seats and start the API:
```bash
npm run seed
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
```
Create `frontend/.env`:
```
VITE_API_URL=http://localhost:5000/api
```
```bash
npm run dev
```
Open the printed URL (usually http://localhost:5173), register an account and book seats. Sessions are stored per browser tab, so you can register two accounts in two tabs and compete for the same seat.

### 3. Prove there is no double selling
With the API running:
```bash
cd backend
npm run test:concurrency
```
It runs these checks (use a different seat each run, e.g. `npm run test:concurrency -- J10-20-24`, or re-seed):

| Check | Expected |
|---|---|
| Request without a token | 401 |
| 200 users hold the same seat at once | exactly 1 succeeds, 199 get 409 |
| A stranger pays for someone else's booking | 404 |
| The owner sends the same payment 5 times at once | charged exactly once |
| Holding a sold seat | 409 |

## API

Seat reading is public. Everything under `/api/bookings` needs `Authorization: Bearer <token>`. The user is read from the token, never from the request body.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account. Body: `name, email, password` |
| POST | `/api/auth/login` | Log in. Body: `email, password` |
| GET | `/api/auth/me` | Current user |
| GET | `/api/seats/summary?showId=` | Free / held / sold counts per section |
| GET | `/api/seats?showId=&section=` | Seats of one section |
| POST | `/api/bookings/hold` | Hold seats. Body: `showId, seats[]`. Optional `Idempotency-Key` header |
| POST | `/api/bookings/:id/pay` | Pay for a held booking |
| POST | `/api/bookings/:id/cancel` | Release a hold early |
| GET | `/api/bookings/:id` | View your booking |

Socket.IO event: `seats:update { showId, labels, status }`, sent to everyone viewing the show.

## How it works

### A seat can never be sold twice
Seats are claimed with **one atomic conditional update**, never "read, then write":

> take this seat **only if** it is `available`, or its previous hold has expired

MongoDB applies this per document atomically, so two requests can never both satisfy the condition for the same seat. If a user only wins some of their seats, the ones they won are released (matched by a unique `holdId`), so a hold is all-or-nothing.

### Holds expire on their own
Every held seat stores `holdExpiresAt`.
1. **Lazy expiry:** a seat whose hold has expired is treated as available immediately, in both the seat list and the hold query.
2. **Sweeper:** a background job runs every 10 seconds, releases expired seats, marks old bookings `expired` and notifies browsers. Running several copies is safe because the release is also conditional.

### Nobody pays for a seat they do not get
Payment is a small state machine: `pending → processing → paid` (or `failed` / `expired` / `cancelled`).
1. Move `pending → processing` in one atomic step, only if the hold is still valid. Only one request can win this step, so duplicate pay requests are not charged twice.
2. Extend the seat hold slightly so the sweeper cannot release it during payment.
3. Charge. On failure, release the seats. On success, mark the seats `sold` and the booking `paid`.

### Safe retries
`Idempotency-Key` on a hold returns the original booking instead of making another one (enforced by a unique index on `userId + idempotencyKey`). Paying a booking that is already paid returns the existing result.

## Design note: 50,000 seats, 500,000 people in the first 10 minutes

- **Flatten the spike with a virtual waiting room.** 500,000 people is roughly 830 users per second on average, but the opening seconds are far worse. Put a queue in front: users receive a signed queue token and are admitted in controlled batches, so the booking system sees steady load.
- **Keep the hot path in Redis.** Holds are short-lived, so store them in Redis (`SET key NX EX`, or a Lua script for all-or-nothing multi-seat holds) and let TTL do the expiry. The relational or document database stays the source of truth for sold seats and bookings. This version uses MongoDB conditional updates, which is correct, but a single hot seat or section would become a bottleneck at this scale.
- **Partition inventory.** Shard seats by show and section so different sections never contend. This project already uses 100 sections of 500 seats, which maps directly to shards or Redis key prefixes.
- **Cheap reads, batched live updates.** Serve the seat map from a cache or CDN with a 1 to 2 second TTL. Instead of one socket message per seat, batch changes every few hundred milliseconds. Scale sockets horizontally with the Socket.IO Redis adapter, and fall back to polling.
- **Make payments reliable.** Use idempotency keys with the payment provider, confirm through provider webhooks, and use an outbox plus a reconciliation job to find "charged but not confirmed" payments (refund) and orphaned holds.
- **Protect and observe.** Per-user and per-IP rate limits (already in place here), bot protection and CAPTCHA on the queue, autoscaled stateless API servers behind a load balancer, load tests (for example k6) before the on-sale, and dashboards for hold conflicts, expiry lag and payment failures.

## Known limitations

- Payments are simulated (`payment.service.js`). A "simulate failure" hook exists for demos and is disabled when `NODE_ENV=production`.
- The JWT lives in `sessionStorage`. A production app would prefer an httpOnly cookie plus refresh tokens.
- Socket.IO broadcasts are public and carry only seat status, never user data.
- Single show and single venue layout (`show-1`), no admin panel, no refunds or ticket delivery.
- Rate limit counters are in memory, so with several servers they would need a shared store such as Redis.

## How AI was used

[Edit this to be accurate.] I used an AI assistant to plan the architecture and to generate code step by step. I reviewed each part, chose the approach for double-sell prevention, and tested it with the concurrency script.