# MeetCircle – Phase-wise Build Plan

Assumed decisions (change any before Phase 1 starts):
- Roles: participant, volunteer, core, admin. Admin is seeded; admin promotes core. No self-selected core.
- Capacity limit per event (replaces "1 event at a time").
- One chat group per event, auto-created.
- Build the core version first (Phases 0–7); extras in Phase 8.

Target structure:
```
backend/  config/ models/ routes/ controllers/ services/ middleware/ utils/ scripts/ tests/
frontend/src/  api/ context/ components/ pages/ routes/ styles/
```

## Progress

| Phase | Status |
|---|---|
| 0 Foundation | Done |
| 1 Auth, roles, admin | Done |
| 2 Events and registrations | Done |
| 3 Frontend restructure | Done |
| 4 Volunteer workflow | Done |
| 5 Secure chat | Done |
| 6 AI prep | Done |
| 7 Tests and docs | Done |
| 8 Extras | Partly done (notifications, calendar). Email, feedback, forgot-password left as future scope |
| 9 Deploy and report | Report and viva material done; deployment not started (by choice) |

Work happens on the `refactor` branch; commits are pushed after every 5 changed files and at the end of each phase.

---

## Phase 0 – Foundation and cleanup
**Goal:** a safe, clean base to build on.
- Back up current code; commit to git on a `refactor` branch.
- Backend: add `helmet`, `express-rate-limit`, `express-validator`, `morgan`; central error handler + `asyncHandler`; remove `'dev-secret'` fallback (server refuses to start without `JWT_SECRET`); restrict CORS to `CLIENT_URL`.
- Auto-create `uploads/`; add `uploads/` to `.gitignore`.
- Update `.env.example` (PORT, MONGO_URI, JWT_SECRET, CLIENT_URL, OPENAI_API_KEY, ADMIN_EMAIL, ADMIN_PASSWORD).
- **Done when:** server won't start without secrets, errors return consistent JSON, app still runs.

## Phase 1 – Auth, roles, admin
**Goal:** correct identity and permissions.
- User model: roles `participant | volunteer | core | admin`; default `participant`.
- Register ignores any `role` sent by the client.
- Seed script `scripts/seedAdmin.js` creates the admin from `.env`.
- Admin endpoints: list users, promote/demote role (`PATCH /api/admin/users/:id/role`).
- Middleware `authorize(...roles)`; `/me` endpoint; password change.
- Frontend: `AuthContext`, Axios instance with token interceptor and 401 auto-logout, Logout button, protected routes, admin "Manage Users" page.
- **Done when:** nobody can become core except via admin; token expiry logs the user out.

## Phase 2 – Events and registrations
**Goal:** the main business logic, done right.
- Event model: title, description, category (enum), startDate, endDate, location, capacity, status (`draft|published|completed|cancelled`), createdBy.
- New `Registration` model: event, user, type (`participant|volunteer`), status (`pending|confirmed|rejected|cancelled`), attended. Unique index on (event, user).
- Endpoints: list (search, category, date filters, pagination), get one, create/update/delete (creator or admin only), register, cancel registration, my registrations.
- Rules: only published, upcoming events; capacity check done atomically; no duplicate registration; cancelled events block registration.
- Migration script: move old `participants[]` into Registrations.
- **Done when:** seats count down correctly, double-clicks cannot overbook, only the owner can edit.

## Phase 3 – Frontend restructure
**Goal:** break up the 1,200-line `App.js`.
- Pages: Landing, Login/Register, Home (events list with search/filter/pagination), EventDetails, MyEvents, Create/Edit Event, Dashboard (core), Profile, Admin Users.
- Reusable components: EventCard, Navbar (role-aware), Modal, Spinner, Alert, ProtectedRoute.
- Use react-router properly (remove hand-rolled `PATH_TO_PAGE`). Move inline styles to CSS.
- Format dates; loading and empty states everywhere.
- **Done when:** `App.js` is only providers and routes; every role sees only the menu items it can use.

## Phase 4 – Volunteer workflow
**Goal:** volunteers apply, core approves.
- "Volunteer for this event" creates a Registration of type volunteer with status `pending`.
- Core sees pending requests per event; approve or reject.
- Dashboard tabs per event: Participants, Volunteers, Pending.
- Attendance marking and CSV export of the attendee list.
- **Done when:** the volunteer sees the status; only approved volunteers appear in volunteer lists.

## Phase 5 – Secure real-time chat
**Goal:** fix the chat security holes.
- Group model: one per event, created automatically with the event; members = confirmed registrants + core.
- Membership sync: joining or leaving an event adds or removes the user from the group.
- Socket.IO: JWT in the handshake; the sender comes from the token; `joinRoom` verifies membership; server-side delete/remove events (clients can't fake them).
- REST message routes check membership; uploads are served only through an authenticated route (not public static); delete the file from disk when its message is deleted.
- Frontend: chat page lists "my event groups", online/typing optional, file preview.
- **Done when:** a non-member can't read, post or join; spoofing the sender is impossible.

## Phase 6 – AI Event Prep
**Goal:** a useful, honest planner.
- Link a blueprint to an event; visibility: creator + core + approved volunteers of that event.
- Fix the ownership logic (list and open use the same rules); edit and delete saved plans.
- Remove the fake keyword "AI" replies; if no API key, show "AI not configured" with one static template.
- Validate input length; rate-limit the endpoint; handle OpenAI errors.
- Render Markdown properly; "Download as PDF/Markdown".
- **Done when:** the list and open actions agree, and the planner works or says clearly it cannot.

## Phase 7 – Quality, testing, documentation
**Goal:** make it submission-ready.
- Jest + Supertest tests: auth, role guards, registration capacity, chat membership (target ~25 tests).
- Input validation on every route; consistent error messages; fix every 500 caused by a bad ID.
- README: overview, features, screenshots, setup, env variables, API table, role matrix.
- Diagrams: architecture, ER diagram, use-case, DFD (for the report).
- Seed script with demo data (admin, 2 core, volunteers, participants, 6 events).
- **Done when:** `npm test` passes and a stranger can run the project from the README.

## Phase 8 – Extras (pick what time allows)
- Notifications (in-app): registration confirmed, volunteer approved, event cancelled.
- Email via Nodemailer. Event feedback and ratings. Calendar (.ics) download.
- Profile picture. Forgot-password flow. Dark-mode polish. PWA.

## Phase 9 – Deployment and project report
- MongoDB Atlas, backend on Render/Railway, frontend on Netlify/Vercel; environment variables; CORS set to the deployed URL.
- Report chapters: introduction, objectives, feasibility, SRS, design (diagrams), implementation, testing (test cases table), screenshots, limitations, future scope.
- Viva prep: a security-decisions list and a Q&A of likely questions.

---

## Order and effort

| Phase | Depends on | Effort |
|---|---|---|
| 0 Foundation | – | Small |
| 1 Auth/roles | 0 | Medium |
| 2 Events/registrations | 1 | Large |
| 3 Frontend restructure | 2 | Large |
| 4 Volunteers | 2, 3 | Medium |
| 5 Secure chat | 2, 3 | Medium |
| 6 AI prep | 2 | Small |
| 7 Tests and docs | 1–6 | Medium |
| 8 Extras | 7 | Optional |
| 9 Deploy and report | 7 | Medium |

Working rule: at the end of each phase we run the app, test it by hand, and commit before moving on.
