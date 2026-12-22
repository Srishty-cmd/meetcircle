# MeetCircle: viva preparation

Read this twice and be able to say each answer in your own words. Examiners respect honest answers more than memorised ones.

## 1. The 60-second pitch
"MeetCircle is a MERN web app for running community events. Organisers publish events with a fixed number of seats, people register without overbooking, volunteers apply and are approved, and every event gets a private real-time chat. There are four roles, and every permission is checked on the server. The project has 86 automated backend tests."

## 2. Demo order (5 minutes)
1. Log in as the admin and show Users: promote someone to core.
2. As core: create an event with capacity 2.
3. As two participants (two browsers): join; show the third gets "full".
4. As a volunteer: apply; as core: approve; notification bell on the volunteer side.
5. Open the event chat in both browsers; send a message and an image.
6. Cancel the event: chat closes, registered people get a notification.
7. Run `npm test` in the backend.

Prepare the data beforehand with `npm run seed:demo` (accounts `core@`, `volunteer@`, `asha@`, `ravi@`, `meera@demo.meetcircle.local`). Have the app running before you walk in.

## 3. Security decisions (know these well)

| Decision | Why |
|---|---|
| Passwords hashed with bcrypt | Even if the database leaks, passwords are not readable |
| JWT with 7-day expiry; the server refuses to start without a secret | No default secret that an attacker could guess |
| Role is never accepted from the registration form | Otherwise anyone could register as admin |
| Every protected route checks the role on the server | Hiding a button in React is not security |
| Login errors are identical for wrong email and wrong password | Stops attackers discovering which emails exist |
| Input validated on every write (express-validator) | Blocks bad data and many injection attempts |
| Rate limits on login, API and AI calls | Slows brute force and protects the paid AI key |
| helmet security headers, CORS limited to the frontend URL | Standard browser-side protections |
| Atomic seat update in the database | Prevents two people taking the last seat |
| Chat sockets need a token; the sender comes from the token | Nobody can send as someone else |
| Chat membership is checked in the database when joining | A removed user loses access |
| Files checked by their first bytes, stored with random names, downloaded only by members | A renamed script cannot pass as an image; no guessable URLs; no path tricks |
| CSV cells starting with `=` `+` `-` `@` are neutralised | Stops "CSV injection" in Excel |
| Tests use a separate database that must end in "test" | Tests can never wipe real data |
| `.env` is git-ignored | Secrets stay out of the repository |

## 4. Likely questions and answers

**What is MERN?** MongoDB (database), Express (web framework on Node), React (frontend), Node.js (runtime). I added Socket.IO for real-time chat.

**Why MongoDB and not SQL?** Event and chat data are document-shaped and the schema changed as I added features. Mongoose still gives me schemas, validation and unique indexes. SQL would also have worked; relations such as registrations are handled with references and a unique index.

**How do you stop overbooking?** Joining is one database operation: update the event only if seats taken is less than capacity, and add one in the same step. If two requests arrive together, only one can match the condition. There is a test that fires several simultaneous joins for one seat and checks exactly one succeeds.

**Why a separate Registration collection?** It enforces one registration per user per event with a unique index, supports participants and volunteers in one model, and lets me store status and attendance.

**How does login work?** The server checks the password with bcrypt and returns a signed JWT. The frontend stores it and sends it in the Authorization header. A middleware verifies it on every protected route. If the server answers 401, the frontend logs the user out.

**Is localStorage safe for tokens?** It is simple, but it can be read by injected scripts (XSS). I reduce that risk by rendering user text safely and using helmet; the safer alternative is an httpOnly cookie with CSRF protection, which I list as future work.

**How do roles work?** A user has one role. `authorize('core','admin')` middleware allows or refuses a route. Ownership rules (only the creator or an admin may edit an event) are checked in the controller.

**How does real-time chat work?** Socket.IO keeps a WebSocket open. The client connects with its token. It asks to join a group's room; the server checks membership in the database. Messages go to the server, are validated, saved, and then broadcast to everyone in the room.

**How do you stop someone reading another group's chat?** They cannot join the room (membership check), the REST history route checks membership, and file downloads check membership too. There are tests for each.

**How do you prevent malicious uploads?** Size limit, allowed types checked by reading the file's first bytes, random stored name, served only through an authenticated route, and deleted when the message is deleted.

**What is the AI feature, and does it work?** Event Prep sends the event details to the OpenAI API and shows a plan. Without a key it returns a clearly labelled template and says so. I tested everything except the live call, because I did not have a paid key during development. Say this honestly.

**What did testing find?** A real bug: capacity 0 was silently changed to 100. After a security update of dependencies the test runner could not connect to the database; I fixed the test setup. Tests also protect against future breakage.

**What are the limitations?** No email, notifications refresh every 30 seconds, chat files are stored on the server disk, no automated browser tests, AI call unverified. (Chapter 9 of the report.)

**What would you add next?** Email notifications and password reset, ratings and feedback, QR check-in, cloud file storage, real-time notifications.

**What did you learn?** Plan first; keep validation on the server; write tests for the risky parts (permissions, concurrency); never commit secrets.

## 5. Questions about mistakes (answer calmly)

**"An API key was found in your Git history."** Yes. An earlier version of the project had a key pasted into a source file, and it stays in the history of the public repository even after the file is fixed. I removed it from the code and the key must be revoked at the provider; I learned to keep secrets only in `.env`. (Do this before the viva: revoke the key.)

**"Why is the default admin password in the example?"** It is not in the repository; it is in the local `.env`, which is git-ignored. Change it before the demo.

## 6. Numbers to remember
- 4 roles, 7 data collections
- 86 backend tests, 8 frontend tests, all passing
- 9 diagrams in `docs/flowcharts.html`
- Rate limits: 20 login attempts per 15 minutes; 8 chat messages per 10 seconds; 20 AI requests per hour
- Chat message limit 2000 characters; file types JPG, PNG, GIF, MP4, PDF

## 7. Before the viva checklist
- [ ] Revoke the leaked OpenRouter key
- [ ] Change the admin password in `backend/.env`
- [ ] `npm run seed:demo` and test every demo login
- [ ] MongoDB running; backend and frontend start without errors
- [ ] Screenshots added to the report; personal details filled in
- [ ] Report exported to PDF/Word
- [ ] Practise the demo once with a timer
