# MeetCircle

A community events platform. Organisers publish events, people register for seats, volunteers apply to help, and every event gets its own private group chat. Built with the MERN stack (MongoDB, Express, React, Node.js) plus Socket.IO.

- Project plan and phases: [PLAN.md](PLAN.md)
- Architecture and workflow diagrams: open [docs/flowcharts.html](docs/flowcharts.html) in a browser
- Project report (BCA): [docs/REPORT.md](docs/REPORT.md). Viva preparation: [docs/VIVA.md](docs/VIVA.md)

## Features

- **Accounts and roles**: register and log in with JWT. Everyone starts as a participant; an admin promotes users.
- **Events**: create, edit, cancel and delete events with a category, dates, location, capacity and a draft/published/completed/cancelled status. Search, filter and paginate.
- **Registration without overbooking**: seats are claimed with a single atomic database update, so two people can never take the last seat. Leaving frees the seat.
- **Volunteers**: volunteers apply to an event, the organiser approves or rejects, marks attendance and exports a CSV.
- **Event group chat**: one chat per event, created automatically. Real-time over authenticated WebSockets, members only, file sharing (JPG, PNG, GIF, MP4, PDF), moderation by the organiser, and a video room.
- **Notifications**: a bell in the navbar tells people when a volunteer application arrives or is decided, when an event they joined is cancelled, or when they are removed. It refreshes every 30 seconds.
- **Admin dashboard**: admins get an overview (users by role, events by status, seats filled, waiting volunteer applications, top organisers), see every organiser's events with an organiser label and filter, and can narrow the list to events with pending volunteers. Core members see only their own events.
- **Add to calendar**: every published event has a `.ics` download that works in Google, Apple and Outlook calendars.
- **Event Prep**: an AI assistant that drafts a planning checklist (needs an OpenAI key; without one it returns a clearly labelled static template). Plans can be saved and linked to an event.

## Roles

| Action | Participant | Volunteer | Core | Admin |
|---|:-:|:-:|:-:|:-:|
| Browse events, join, leave | yes | yes | yes | yes |
| Apply to volunteer | | yes | | |
| Create events | | | yes | yes |
| Edit/cancel/delete events | | | own events | all |
| Review volunteers, attendance, CSV | | | own events | all |
| Chat in an event group | if registered | if approved | own events | all |
| Delete chat messages | | | own events | all |
| Event Prep (view) | | linked events only | own plans and linked events | all |
| Event Prep (create AI plan) | | | yes | yes |
| Change user roles | | | | yes |
| Dashboard | | | own events | all events, overview numbers, organiser filter |

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, react-router 7, axios, socket.io-client, react-markdown, Jitsi |
| Backend | Node.js, Express 5, Mongoose 9, Socket.IO 4 |
| Security | JWT, bcryptjs, helmet, express-rate-limit, express-validator, multer with content checks |
| Database | MongoDB |
| Tests | Jest, Supertest, socket.io-client (backend); Jest via react-scripts (frontend) |

## Getting started

You need Node.js 20 or newer and a running MongoDB (local or Atlas).

```bash
# 1. Backend
cd backend
cp .env.example .env        # then edit .env (see the table below)
npm install
npm run seed:admin          # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
npm install
npm start                   # http://localhost:3000
```

The backend refuses to start if `JWT_SECRET` (at least 16 characters) or `MONGO_URI` is missing.

Optional demo data (5 users, 4 events, never used in production):

```bash
cd backend
npm run seed:demo           # add demo data, safe to repeat
npm run seed:demo -- --reset   # remove only the demo data, then add it again
```

Demo accounts are `core@`, `volunteer@`, `asha@`, `ravi@`, `meera@` with the domain `demo.meetcircle.local`, all with the password printed by the script.

### Environment variables (`backend/.env`)

| Name | Required | Purpose |
|---|:-:|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Secret used to sign tokens (16+ characters, keep private) |
| `PORT` | no | Server port, default 5000 |
| `CLIENT_URL` | no | Allowed frontend origin for CORS and sockets |
| `NODE_ENV` | no | `development`, `test` or `production` |
| `OPENAI_API_KEY` | no | Enables the real AI assistant in Event Prep |
| `OPENAI_MODEL` | no | Model name for the AI assistant |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | Used only by `npm run seed:admin` |

`.env` is git-ignored. Never commit it.

## Scripts

| Where | Command | What it does |
|---|---|---|
| backend | `npm run dev` | Start with auto-reload |
| backend | `npm start` | Start normally |
| backend | `npm test` | Run the API and chat tests |
| backend | `npm run seed:admin` | Create or promote the admin account |
| backend | `npm run seed:demo` | Add demo users and events |
| backend | `npm run sync:groups` | Create missing chat groups for existing events |
| backend | `npm run migrate:registrations` | One-off migration from the old participants array |
| frontend | `npm start` / `npm run build` / `npm test` | Dev server, production build, unit tests |

## Testing

```bash
cd backend && npm test
```

86 tests cover authentication, role checks, event rules, seat limits including simultaneous requests, volunteers, chat access (REST and sockets), file upload safety and Event Prep visibility, notifications and the calendar file. They run against a separate database, `meetcircle-test` on local MongoDB, or set `MONGO_URI_TEST`. The test setup refuses any database whose name does not end in `test`, and the development database is never touched.

## API overview

All routes are under `/api`. Routes marked 🔒 need `Authorization: Bearer <token>`.

| Area | Routes |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, 🔒 `GET /auth/me`, 🔒 `PUT /auth/password` |
| Admin | 🔒 `GET /admin/stats`, 🔒 `GET /admin/users`, 🔒 `PATCH /admin/users/:id/role` |
| Events | `GET /events`, `GET /events/:id`, 🔒 `POST /events/create`, 🔒 `PUT /events/:id`, 🔒 `DELETE /events/:id`, 🔒 `GET /events/managed` |
| Registration | 🔒 `POST /events/join/:eventId`, 🔒 `DELETE /events/:id/registration`, 🔒 `GET /events/my-events`, 🔒 `GET /events/joined-events` |
| Volunteers | 🔒 `POST /events/:id/volunteer`, 🔒 `GET /events/:id/registrations`, 🔒 `PATCH /events/:id/registrations/:userId/review`, 🔒 `PATCH /events/:id/registrations/:userId/attendance`, 🔒 `GET /events/:id/attendees.csv` |
| Chat | 🔒 `GET /groups`, 🔒 `GET /groups/:id/messages`, 🔒 `POST /groups/:id/messages/upload`, 🔒 `GET /groups/:id/files/:filename`, 🔒 `DELETE /groups/:id/messages/:messageId` |
| Extras | `GET /events/:id/calendar.ics`, 🔒 `GET /notifications`, 🔒 `PATCH /notifications/read-all`, 🔒 `PATCH /notifications/:id/read` |
| Event Prep | 🔒 `GET /event-prep/status`, `/mine`, `/:id`; `POST /event-prep/chat`, `/save`; `PUT` and `DELETE /event-prep/:id` |

Socket.IO events (the JWT is sent in the handshake): `joinRoom`, `leaveRoom`, `sendMessage` from the client; `message` and `messageDeleted` from the server.

## Project structure

```
meetcircle/
  backend/
    app.js            Express app, Socket.IO, middleware wiring (no listen)
    server.js         Loads config, connects to MongoDB, starts listening
    config/           env validation and database connection
    controllers/      request handlers
    middleware/       auth, validation, rate limits, group access, errors
    models/           User, Event, Registration, Group, Message, EventPrep
    routes/           route definitions with input rules
    sockets/          authenticated chat events
    utils/            helpers and services
    scripts/          seeding and maintenance
    tests/            Jest + Supertest suites
  frontend/src/
    api/ context/ hooks/ components/ pages/ utils/ styles/
  docs/               flowcharts and screenshots
  PLAN.md             phased build plan
```

## Security notes

- Passwords are hashed with bcrypt; tokens expire after 7 days.
- Roles are enforced on the server for every route. Registration always creates a participant, so a user cannot choose a higher role.
- Input is validated on every write route; rate limits protect login and AI calls; helmet sets secure headers.
- Chat sockets require a valid token, rooms are checked against real membership, and files are served only to members. Uploaded files are checked by content, not by the name the browser sends, and stored under random names.
- CSV exports neutralise spreadsheet formulas.
- Secrets live in `backend/.env` only. If a key is ever committed, revoke it at the provider; deleting it from the code does not remove it from git history.

## Screenshots

Add screenshots of the home page, event details, dashboard, chat and Event Prep to `docs/screenshots/` and link them here before submission.
