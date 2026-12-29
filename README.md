# 🎤 SeatLock: Concert Seat Booking

A booking service for high-demand concerts. People browse concerts, pick exact seats on a live map, **hold** them for a few minutes and **pay**. Holds expire on their own, a seat is sold to **at most one person**, and nobody is charged for a seat they do not get. Every paid seat gets a **signed single-use QR ticket** that staff can scan at the gate.

Built for the "Concert Seat Booking" problem statement: 50,000 seats, hundreds of thousands of users.

## Links

- **Live app:** https://seatlock-lemon.vercel.app/
- **API:** https://seatlock-k6j5.onrender.com (on Render's free tier the first request can take about a minute)
- **GitHub:** https://github.com/DhNovaStrike47/SeatLock

## Screenshots

### Home
![Home page](frontend/public/screenshots/Screenshot_2026-12-29_153230.png)

### Concert list
![Concert list page](frontend/public/screenshots/Screenshot_2026-12-29_153415.png)

### Seat selection
![Seat selection page](frontend/public/screenshots/Screenshot_2026-12-29_153520.png)

### Held seats and price
![Held seats and price page](frontend/public/screenshots/Screenshot_2026-12-29_153528.png)

### Payment code
![Payment code page](frontend/public/screenshots/Screenshot_2026-12-29_153536.png)

### QR tickets
![QR tickets page](frontend/public/screenshots/Screenshot_2026-12-29_153642.png)

### Admin dashboard
![Admin dashboard page](frontend/public/screenshots/Screenshot_2026-12-29_153818.png)

### Ticket scanning
![Ticket scanning page](frontend/public/screenshots/Screenshot_2026-12-29_153906.png)

### Home
![Home page](screenshots/home.png)

### Concert list
![Concert list page](screenshots/concerts.png)

### Seat selection
![Seat selection page](screenshots/seatmap.png)

### Held seats and price
![Held seats and price page](screenshots/checkout.png)

### Payment code
![Payment code page](screenshots/otp.png)

### QR tickets
![QR tickets page](screenshots/tickets.png)

### Admin dashboard
![Admin dashboard page](screenshots/admin.png)

### Ticket scanning
![Ticket scanning page](screenshots/scan.png)

## Features

- **Live seat map** with sections and tiers; pick seats from different sections in one booking
- **Holds** (up to 6 seats by default) for 5 minutes, all-or-nothing, with one attendee name per seat
- **No double selling**, even with hundreds of simultaneous requests (proved by a test script)
- **Live updates** over Socket.IO, **auto-expiring holds** and idempotent requests
- **Payments:** Razorpay (test or live keys, signature check and webhook) or a built-in mock gateway
- **Email OTP** (Brevo API, or SMTP with Nodemailer) for sign-up, payment, password reset and login (turn off with `LOGIN_OTP=false`)
- **First-booking discount** (10% by default)
- **QR e-tickets**, printable tickets and a **PDF receipt**
- **Scan tickets page** for admins: camera or typed number, each ticket works once
- **Admin page** to create concerts with venue, dates, seat layout, prices and poster
- **Concert list** with search, country and city filters, **favourites**, a landing page and **dark and light themes**
- **Finished concerts** are hidden, and their bookings move to "Past concerts"
- **JWT login**, bcrypt passwords and **rate limiting**

| Role | Can do |
|---|---|
| Guest | Browse concerts and seat maps |
| User | Hold seats, pay, see tickets and receipts, save favourites |
| Admin | Everything above, plus manage concerts and scan tickets |

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React (Vite), axios, socket.io-client, qrcode-generator, jsQR |
| Backend | Node.js, Express, Socket.IO |
| Database | MongoDB with Mongoose |
| Auth and email | JWT, bcryptjs, email OTP with Brevo or Nodemailer |
| Payments | Razorpay (Checkout, Orders API, webhook) or mock gateway |
| Protection | express-rate-limit |

## Project structure

```
SeatLock/
├── backend/
│   ├── scripts/        seed, create demo concert, make admin, tests (concurrency, mail, Razorpay)
│   └── src/
│       ├── config/       database and payment provider
│       ├── models/       User, Show, Seat, Booking, Otp, Admission
│       ├── controllers/  thin HTTP layer
│       ├── routes/       API routes
│       ├── services/     business logic: holds, checkout, Razorpay, OTP, mail, offer, tickets
│       ├── jobs/         background sweeper for expired holds
│       ├── sockets/      Socket.IO setup and broadcasts
│       ├── middleware/   auth, rate limits, error handling, hiding finished concerts
│       └── utils/        concert expiry check
└── frontend/
    ├── public/           static files
    └── src/
        ├── api/          axios client
        ├── pages/        concert list, concert page, my bookings, admin, scan
        ├── components/   seat map, checkout, tickets, login pop-up, landing page
        ├── hooks/        sockets, theme, favourites, countdowns, routing
        └── utils/        PDF receipt and image helpers
```

## Getting started

**Requirements:** Node.js 20.19+ or 22.12+ (needed by Vite), MongoDB locally or a MongoDB Atlas URI.

### 1. Backend
```bash
cd backend
npm install
```
Create `backend/.env` from `.env.example`:
```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/concert_booking
HOLD_MINUTES=5
CHECKOUT_MINUTES=5
JWT_SECRET=use-a-long-random-string-of-32-or-more-characters
JWT_EXPIRES_IN=7d
RATE_LIMIT_MAX=1000
HOLD_LIMIT_PER_MIN=15

# payments: "mock" for development, "razorpay" for real test or live payments
PAYMENT_PROVIDER=mock
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your-razorpay-key-secret
RAZORPAY_WEBHOOK_SECRET=any-long-random-string

# first-booking discount (0 percent = off, max 0 = no cap)
FIRST_BOOKING_DISCOUNT_PERCENT=10
FIRST_BOOKING_DISCOUNT_MAX=0

# email codes: Brevo is used if its key is set, otherwise SMTP.
# Leave both empty in development: the code is printed in the backend terminal.
# With Brevo, MAIL_FROM must be a verified sender.
BREVO_API_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASS=your-16-character-app-password
MAIL_FROM=SeatLock <you@gmail.com>
OTP_MINUTES=10
OTP_RESEND_SECONDS=30
LOGIN_OTP=true

# a ticket works until this many hours after the concert starts
TICKET_VALID_HOURS_AFTER_START=6
```
Create the demo concert and start the API:
```bash
npm run seed                       # 50,000 seats for show-1
node scripts/createLegacyShow.js   # concert page for show-1 (seed creates seats only)
npm run dev
```
Make yourself an admin (register in the app first, then log out and in again):
```bash
node scripts/makeAdmin.js you@example.com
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
Open http://localhost:5173. Sessions are stored per tab, so two accounts in two tabs can compete for the same seat.

### 3. Email
**Brevo (needed on Render's free plan, which blocks SMTP ports):** verify your sender address in Brevo, set `BREVO_API_KEY` and `MAIL_FROM`, then restart the backend.

**Gmail SMTP (local alternative):** Turn on 2-Step Verification, create an app password at myaccount.google.com/apppasswords, put the 16 characters (no spaces) in `SMTP_PASS` and set `SMTP_HOST=smtp.gmail.com`. Restart the backend (it reads `.env` only at startup) and test with `node scripts/testMail.js`.

### 4. Razorpay (test mode)
Set `PAYMENT_PROVIDER=razorpay` and your test keys. Check them with `node scripts/testRazorpay.js`. For the webhook, point Razorpay to `https://<your-host>/api/payments/webhook` with the same `RAZORPAY_WEBHOOK_SECRET` (it needs a public URL, not `localhost`).

### 5. Prove there is no double selling
```bash
cd backend
npm run test:concurrency        # use a new seat each run, e.g. -- J10-20-24, or re-seed
```
| Check | Expected |
|---|---|
| Request without a token | 401 |
| 200 users hold the same seat at once | exactly 1 succeeds, 199 get 409 |
| A stranger pays for someone else's booking | 404 |
| Paying without confirming the emailed code | 403 |
| The same payment sent 5 times at once | charged exactly once |
| Holding a sold seat | 409 |

## How to use

1. Register with your email and enter the code you receive (in local development it is printed in the backend terminal).
2. Make that account an admin with `node scripts/makeAdmin.js <email>`, then log in again.
3. As admin, create a concert with venue, dates, seat layout, prices and poster.
4. As a user, pick seats, add attendee names, confirm the payment code and pay.
5. Open **My bookings** for the QR tickets and receipt, then scan a ticket from the admin **Scan tickets** page.

## Deployment

- **Backend (Render):** root `backend`, build `npm install`, start `npm start`. Set the `.env` values in the dashboard, plus `NODE_ENV=production`.
- **Frontend (Vercel):** root `frontend`, preset Vite, with `VITE_API_URL=https://<your-api-host>/api`.
- **Database:** MongoDB Atlas.
- **Webhook:** point Razorpay to `https://<your-api-host>/api/payments/webhook`.

## API

Concerts and seats are public. Bookings, favourites and tickets need `Authorization: Bearer <token>`. Admin routes also need the admin role.

| Area | Endpoints |
|---|---|
| Public | `GET /api/health`, `GET /api/config`, `GET /api/shows`, `GET /api/shows/:showId`, `GET /api/shows/:showId/image`, `GET /api/seats/summary?showId=`, `GET /api/seats?showId=&section=` |
| Auth | `POST /api/auth/register/start` (emails a code), `POST /api/auth/register/verify`, `POST /api/auth/login`, `POST /api/auth/login/verify`, `POST /api/auth/forgot/start`, `POST /api/auth/forgot/verify`, `GET /api/auth/me` |
| Bookings | `POST /api/bookings/hold`, `GET /api/bookings/offer`, `GET /api/bookings/mine`, `GET /api/bookings/:id`, `POST /api/bookings/:id/cancel` |
| Payment | `POST /api/bookings/:id/otp`, `POST /api/bookings/:id/otp/verify`, `POST /api/bookings/:id/order` (Razorpay), `POST /api/bookings/:id/verify` (Razorpay), `POST /api/bookings/:id/pay` (mock), `POST /api/payments/webhook` |
| Favourites | `GET /api/favorites`, `PUT` / `DELETE /api/favorites/:showId` |
| Tickets | `GET /api/tickets/booking/:bookingId`, `POST /api/tickets/scan` (admin) |
| Admin | `GET` / `POST /api/admin/shows`, `PATCH /api/admin/shows/:showId`, `PUT .../layout`, `PATCH .../status`, `PUT` / `DELETE .../image` (JPEG, PNG or WebP, up to 3 MB) |

Socket.IO event: `seats:update { showId, labels, status }`, sent to everyone viewing the concert.

## How it works

- **A seat is never sold twice.** Seats are claimed with one atomic conditional update ("take this seat only if it is available or its hold has expired"). If a user wins only some seats, the won ones are released, so a hold is all-or-nothing.
- **Holds expire on their own.** Expired seats count as free immediately (lazy expiry), and a sweeper job every 10 seconds releases them and tells the browsers.
- **Nobody pays for a seat they do not get.** Payment is a state machine: `pending → processing → paid` (or `failed` / `expired` / `cancelled`). The user confirms an emailed code, then one atomic step moves the booking to `processing`, so duplicate pay requests are charged once. With Razorpay the server checks the payment signature, and the webhook confirms the payment even if the browser closes.
- **Safe retries.** An `Idempotency-Key` on a hold returns the original booking instead of making another one.
- **QR tickets work once.** Each code is `SL1.<bookingId>.<seat>.<signature>`, signed with an HMAC, so it cannot be invented or edited. The scanner checks: genuine, paid, right concert, not used, not expired. Letting someone in writes one `Admission` row with a unique index on booking and seat, so two gates cannot admit the same ticket.
- **First-booking discount.** Applied once, and returned to the user if that booking is cancelled, expires or fails.

## Finished concerts

A concert is over at its start time plus `TICKET_VALID_HOURS_AFTER_START`. Its page and seat map are then hidden, and paid bookings move to "Past concerts" with the receipt. No data is deleted.

## Assumptions

- A concert is over a fixed number of hours after it starts (6 by default).
- The first admin is created with a script, not from the app.
- One booking covers seats from one concert, and every seat has a named attendee.

## Design note: 500,000 people in the first 10 minutes

- Put a **virtual waiting room** in front so the booking system sees steady load.
- Keep holds in **Redis** (`SET key NX EX`) and let the TTL do the expiry; the database stays the source of truth.
- **Partition** seats by concert and section so sections never contend.
- Serve the seat map from a **cache** and batch live updates; scale sockets with the Socket.IO Redis adapter.
- Use idempotency keys and **webhooks** (already done here) plus a reconciliation job for payments.
- Add per-user and per-IP **rate limits** (already done here), bot protection, autoscaling and load tests.

## Known limitations

- Razorpay is meant for **test mode**; the mock gateway's "simulate failure" hook is disabled in production.
- The JWT lives in `sessionStorage`; production should use an httpOnly cookie with refresh tokens.
- Rate limit counters are in memory; several servers would need Redis.
- Posters are stored in MongoDB (up to 3 MB each); production should use object storage and a CDN.
- The camera scanner needs HTTPS or `localhost`; on a phone over plain HTTP use the typed ticket number.
- Email providers limit how many messages you can send per day on free plans.
- Cancelling a concert does not refund buyers automatically.

## AI usage

I used an AI assistant to plan the architecture and to generate code step by step. I reviewed each part, chose the approach for double-sell prevention, and tested it with the concurrency script.

**AI mistake fixed:** an early version of the finished-concert handling removed tickets from My Bookings as soon as a concert ended, which also hid the receipts. It was changed to keep them under "Past concerts".