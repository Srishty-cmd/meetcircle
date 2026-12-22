# MeetCircle: A Community Events Platform

**Project report (BCA)**

| | |
|---|---|
| Student | _your name_ |
| Roll / enrolment no. | _fill in_ |
| Guide | _fill in_ |
| University / college | _fill in_ |
| Year | _fill in_ |

> How to use this file: it is written from the real project. Replace the fields in italics, add your screenshots in chapter 8, and export to Word or PDF (for example with VS Code "Markdown PDF" or `pandoc docs/REPORT.md -o report.docx`). The diagrams are in `docs/flowcharts.html`; take screenshots of them for chapter 5.

---

## 1. Introduction

### 1.1 Background
Student clubs, colleges and community groups run many small events: workshops, hackathons, clean-up drives and cultural nights. They usually manage them with chat groups, spreadsheets and paper forms. Seats get double-booked, volunteers are chosen informally, and discussions about an event are scattered across apps.

### 1.2 Problem statement
There is no single place where an organiser can publish an event with a fixed number of seats, where people can register without overbooking, where volunteers can be approved, and where everyone involved can talk in a private space tied to that event.

### 1.3 Proposed system
MeetCircle is a web application with four kinds of user (participant, volunteer, core member, admin). Organisers publish events. Participants register for seats. Volunteers apply and are approved by the organiser. Every event automatically gets a private real-time group chat. An optional AI assistant drafts an event plan, and in-app notifications and calendar files keep people informed.

### 1.4 Scope
Included: accounts and roles, event management, seat registration, volunteer workflow, attendance and CSV export, event group chat with file sharing, event planning assistant, notifications, calendar download.
Not included: online payments, ticketing with QR codes, native mobile apps, email delivery (see future scope).

## 2. Objectives

1. Let organisers create and manage events with a strict seat limit.
2. Make it impossible to take more seats than the capacity, even when many people click at once.
3. Give each role only the actions it needs, enforced on the server.
4. Provide a private chat per event, available only to people who are really part of it.
5. Provide a volunteer approval and attendance workflow.
6. Keep the system secure (passwords, tokens, uploads, input) and tested.

## 3. Feasibility study

| Type | Finding |
|---|---|
| Technical | Uses widely supported, free technologies (Node.js, Express, React, MongoDB, Socket.IO). Runs on an ordinary laptop. |
| Economic | All tools are open source. The only optional paid item is the AI key; the system works without it. Hosting can use free tiers. |
| Operational | The interface is simple and role-based; no training is needed beyond a short guide. |
| Legal / ethical | Passwords are hashed, personal data is limited to name and email, and uploaded files are private to group members. |

## 4. System requirements specification (SRS)

### 4.1 Users and roles

| Role | How obtained | Main abilities |
|---|---|---|
| Participant | Default after registration | Browse events, register, leave, chat in joined events |
| Volunteer | Promoted by admin | Apply to volunteer; see event plans for approved events |
| Core member | Promoted by admin | Create and manage own events, review volunteers, mark attendance, export CSV, moderate chat, use the AI planner |
| Admin | Created with a seed script | Everything, plus changing roles and an overview dashboard |

### 4.2 Functional requirements

| ID | Requirement |
|---|---|
| FR1 | A visitor can register and log in with email and password. |
| FR2 | Registration always creates a participant; roles change only through an admin. |
| FR3 | Core members and admins can create, edit, cancel and delete events (owners and admins only). |
| FR4 | Events have a title, description, date, optional end date, location, category, capacity and status (draft, published, completed, cancelled). |
| FR5 | Anyone can search, filter and page through published events. Drafts are visible only to their owner and admins. |
| FR6 | A logged-in user can register for an event while seats remain, and can leave to free the seat. |
| FR7 | A user cannot register twice for one event, and cannot register for a cancelled or finished event. |
| FR8 | Volunteers can apply to an event; applications do not use a seat. |
| FR9 | The event owner can approve or reject volunteers, mark attendance, and download the attendee list as CSV. |
| FR10 | Each event has one group chat. Only registered participants, approved volunteers, the owner and admins can read or write. |
| FR11 | Chat supports text and files (JPG, PNG, GIF, MP4, PDF). The owner or an admin can delete messages. |
| FR12 | The chat closes when the event is cancelled and is removed when the event is deleted. |
| FR13 | Core members and admins can generate and save an event plan with an AI assistant, and link it to their event. Approved volunteers can read linked plans. |
| FR14 | Users receive in-app notifications for volunteer applications and decisions, event cancellation, and removal from an event. |
| FR15 | Any published event can be downloaded as a calendar (.ics) file. |
| FR16 | Admins see a dashboard overview (user, event, seat and volunteer numbers), every organiser's events with an organiser filter, and can filter to events with pending volunteer applications. |

### 4.3 Non-functional requirements

| Area | Requirement |
|---|---|
| Security | Hashed passwords, expiring tokens, server-side role checks, input validation, rate limits, safe file handling |
| Reliability | Seat counting must be correct under concurrent requests |
| Performance | List endpoints are paginated; chat history is loaded in pages |
| Usability | Responsive layout, light and dark theme, clear error messages |
| Maintainability | Layered code (routes, controllers, services, models) and an automated test suite |

### 4.4 Software and hardware requirements

| Item | Requirement |
|---|---|
| Server runtime | Node.js 20 or newer |
| Database | MongoDB 6 or newer (local or Atlas) |
| Browser | Any current Chrome, Edge, Firefox or Safari |
| Development machine | 4 GB RAM or more |

## 5. System design

The diagrams are in `docs/flowcharts.html` (open it in a browser and take screenshots):

1. System architecture
2. Who can do what
3. Sign-in and the guard on every request
4. Registering for an event
5. Volunteer approval
6. Secure chat
7. AI event prep
8. Event lifecycle
9. Data model

### 5.1 Architecture
A React single-page application talks to an Express REST API over HTTPS and to a Socket.IO server for chat. The API stores data in MongoDB through Mongoose. Uploaded chat files are stored on the server disk under random names and served only through an authenticated route.

### 5.2 Database design

| Collection | Important fields | Notes |
|---|---|---|
| User | name, email (unique), password (hash), role | Four roles |
| Event | title, description, date, endDate, location, category, capacity, seatsTaken, status, createdBy | Seats are changed only with atomic updates |
| Registration | event, user, type (participant or volunteer), status (pending, confirmed, rejected, cancelled), attended | Unique on (event, user) |
| Group | event (unique), members, closed, meetingRoom | One per event, created automatically |
| Message | groupId, sender, text, fileUrl, fileType | Indexed by group and id for paging |
| EventPrep | title, details, blueprint, createdBy, linkedEvent | Saved plans |
| Notification | user, message, event, read | Expires after 60 days |

### 5.3 Key design decisions

| Decision | Reason |
|---|---|
| A separate Registration collection instead of an array inside Event | One registration per user per event is enforced by a unique index, and volunteers and participants share one model |
| Atomic seat claim (`findOneAndUpdate` with a condition that seats taken is below capacity) | Two simultaneous requests can never take the last seat |
| Role assigned only by an admin | A user can no longer make themselves an admin by sending a role at registration |
| Identity of a chat sender taken from the token, never from the message | Messages cannot be forged |
| Membership checked in the database each time a chat room is joined | Removed people lose access immediately |
| No-key mode for the AI assistant returns one labelled template | The system never pretends a fixed template is an AI answer |

## 6. Implementation

### 6.1 Technology stack

| Layer | Tools |
|---|---|
| Frontend | React 19, react-router, axios, socket.io-client, react-markdown |
| Backend | Node.js, Express 5, Mongoose, Socket.IO |
| Security | JWT, bcryptjs, helmet, express-rate-limit, express-validator, multer |
| Testing | Jest, Supertest |

### 6.2 Backend structure
`config` (environment and database), `models`, `routes` (URL and input rules), `controllers` (request logic), `middleware` (auth, validation, limits, errors), `sockets` (chat), `utils` (helpers and services), `scripts` (seeding), `tests`.

### 6.3 Frontend structure
`api` (axios client with token and automatic logout), `context` (login state), `components`, `pages`, `hooks`, `utils`.

### 6.4 Notable implementation points
- **Seat safety**: joining runs one conditional update; if it matches nothing, the event is full.
- **Chat access**: sockets must present a valid token; joining a room is checked against the group's member list; a message is accepted only from a socket that joined; flooding is rate limited.
- **File safety**: files are checked by their first bytes (file signature), not by the name or type the browser claims; they are stored under random names and downloaded only by group members.
- **CSV safety**: cells starting with `=`, `+`, `-` or `@` are neutralised so spreadsheets do not run them as formulas.
- **Notifications** never block the action that triggers them: a failure is logged and ignored.

## 7. Testing

### 7.1 Strategy
- Automated API tests with Jest and Supertest run against a separate test database (`meetcircle-test`). The test setup refuses to run against any database whose name does not end in `test`.
- Socket tests use a real Socket.IO client against a real server.
- Frontend helper functions have unit tests.
- Result at the time of writing: **86 backend tests and 8 frontend tests, all passing.**

### 7.2 Test cases
The full table of backend test cases is in **Appendix A**.

### 7.3 Defects found by testing
- Creating an event with capacity 0 was silently turned into 100 seats. It now returns a clear error.
- A deprecated database option produced warnings on every run; it was replaced.
- After a dependency security update, tests could not connect to the database because the new driver loads a module in a way the test runner does not support. The tests now hand that module to the driver directly; application code was not affected.

### 7.4 Manual testing checklist
Register and log in; promote a user as admin; create an event; join from two accounts until it is full; apply as a volunteer and approve; chat between two browsers; upload an image and try a renamed text file; cancel the event and check that chat is closed and a notification arrives; download the calendar file.

## 8. Screenshots
Add screenshots (save them in `docs/screenshots/`):

1. Landing page
2. Home with event cards and filters
3. Event details (participant view and organiser view)
4. Create event form
5. Dashboard
6. Volunteer review panel
7. Group chat
8. Event Prep
9. Admin user management
10. Notification bell

## 9. Limitations
- No email delivery; notifications appear inside the app and refresh every 30 seconds rather than instantly.
- Uploaded files are stored on the server disk, which does not suit hosts with temporary storage.
- AI features need a paid API key and could not be verified against the real provider in development.
- No password reset by email.
- The frontend has unit tests only for helper functions; the screens were not covered by automated browser tests.

## 10. Future scope
Email notifications and password reset; event feedback and ratings; QR-code check-in; cloud file storage; real-time notifications over sockets; payments for paid events; a mobile app; automated browser tests.

## 11. Conclusion
MeetCircle replaces scattered tools with one secure platform for running community events. It guarantees seat limits, separates responsibilities by role, protects private conversations and is covered by automated tests. The phased approach (foundation, roles, events, interface, volunteers, chat, AI planner, tests, extras) made each part verifiable before the next was built.

## 12. Bibliography
- Node.js documentation: https://nodejs.org/docs
- Express documentation: https://expressjs.com
- MongoDB and Mongoose documentation: https://www.mongodb.com/docs , https://mongoosejs.com/docs
- React documentation: https://react.dev
- Socket.IO documentation: https://socket.io/docs
- OWASP Top Ten: https://owasp.org/www-project-top-ten/

---

## Appendix A. Backend test cases

### Accounts and roles

| ID | Test case | Result |
|---|---|---|
| TC01 | Registration and login always creates a participant, even if the client asks for core | Pass |
| TC02 | Registration and login rejects a duplicate email | Pass |
| TC03 | Registration and login rejects a weak password | Pass |
| TC04 | Registration and login rejects an invalid email | Pass |
| TC05 | Registration and login rejects a missing name | Pass |
| TC06 | Registration and login logs in with the right password and returns a token | Pass |
| TC07 | Registration and login refuses a wrong password with the same message as an unknown email | Pass |
| TC08 | Token guard rejects requests without a token | Pass |
| TC09 | Token guard rejects a garbage token | Pass |
| TC10 | Token guard returns the profile for a valid token | Pass |
| TC11 | Password change needs the current password and a strong new one | Pass |
| TC12 | Admin role management blocks non-admins from the user list | Pass |
| TC13 | Admin role management lets the admin promote a user, but not change their own role | Pass |

### Events and registration

| ID | Test case | Result |
|---|---|---|
| TC14 | Creating events is limited to core and admin | Pass |
| TC15 | Creating events creates an event with seats and a status | Pass |
| TC16 | Creating events rejects a past date | Pass |
| TC17 | Creating events rejects an unknown category | Pass |
| TC18 | Creating events rejects a short title | Pass |
| TC19 | Creating events rejects zero capacity | Pass |
| TC20 | Creating events rejects an end date before the start | Pass |
| TC21 | Joining and leaving takes a seat, rejects a double join, and frees the seat on leave | Pass |
| TC22 | Joining and leaving refuses to join a full event | Pass |
| TC23 | Joining and leaving never oversells the last seat under simultaneous requests | Pass |
| TC24 | Joining and leaving counts a user once when they click twice at the same time | Pass |
| TC25 | Joining and leaving closes registration when the event is cancelled | Pass |
| TC26 | Ownership lets only the creator or an admin edit | Pass |
| TC27 | Ownership will not shrink capacity below the seats already taken | Pass |
| TC28 | Ownership lets the creator remove a participant but not another core member | Pass |
| TC29 | Ownership only lets the creator or an admin delete | Pass |
| TC30 | Listing hides drafts from the public but shows them to the owner | Pass |
| TC31 | Listing filters by search text and category, and paginates | Pass |
| TC32 | Listing returns 400 for a malformed id | Pass |
| TC33 | Listing shows core members only their own events on the dashboard, and admins everything | Pass |

### Volunteers

| ID | Test case | Result |
|---|---|---|
| TC34 | Volunteer applications is only open to users with the volunteer role | Pass |
| TC35 | Volunteer applications creates a pending application that does not use a seat | Pass |
| TC36 | Volunteer applications rejects a duplicate application | Pass |
| TC37 | Volunteer applications keeps the registration list private to the organiser | Pass |
| TC38 | Review and attendance only the organiser can review, and only confirmed/rejected are accepted | Pass |
| TC39 | Review and attendance cannot review the same application twice | Pass |
| TC40 | Review and attendance marks attendance for the organiser only | Pass |
| TC41 | Review and attendance refuses attendance for someone who is not registered | Pass |
| TC42 | CSV export is organiser-only and neutralises spreadsheet formulas | Pass |

### Group chat

| ID | Test case | Result |
|---|---|---|
| TC43 | Group access over REST creates one group per event with the right members | Pass |
| TC44 | Group access over REST hides the group from people who did not join | Pass |
| TC45 | Group access over REST requires a login | Pass |
| TC46 | Realtime chat rejects a socket without a valid token | Pass |
| TC47 | Realtime chat keeps non-members out of the room | Pass |
| TC48 | Realtime chat refuses to send before joining | Pass |
| TC49 | Realtime chat delivers a message to members with the real sender, and stores it | Pass |
| TC50 | Realtime chat rejects empty and oversized messages | Pass |
| TC51 | Realtime chat rate limits a flood | Pass |
| TC52 | Files and moderation accepts an image by content and rejects a fake one | Pass |
| TC53 | Files and moderation serves the file to members only, and blocks path tricks | Pass |
| TC54 | Files and moderation lets only the event owner or an admin delete a message | Pass |
| TC55 | Lifecycle stops new messages when the event is cancelled | Pass |
| TC56 | Lifecycle removes a participant from the chat when they leave the event | Pass |
| TC57 | Lifecycle deletes the group when the event is deleted | Pass |

### Event Prep

| ID | Test case | Result |
|---|---|---|
| TC58 | AI assistant without a key reports that AI is not configured | Pass |
| TC59 | AI assistant without a key returns one clearly labelled static template | Pass |
| TC60 | AI assistant without a key refuses follow-up questions instead of faking an answer | Pass |
| TC61 | AI assistant without a key validates a missing name | Pass |
| TC62 | AI assistant without a key validates an oversized detail field | Pass |
| TC63 | AI assistant without a key validates a bad message role | Pass |
| TC64 | AI assistant without a key is limited to core and admin | Pass |
| TC65 | Saving and visibility saves a plan, optionally linked to the author’s own event | Pass |
| TC66 | Saving and visibility refuses to link to someone else’s event or save an empty blueprint | Pass |
| TC67 | Saving and visibility shows an approved volunteer only plans for events they volunteer at | Pass |
| TC68 | Saving and visibility gives pending volunteers and other core members nothing | Pass |
| TC69 | Saving and visibility lets the author and admin see everything, and keeps participants out | Pass |
| TC70 | Editing and deleting marks only the author as able to edit | Pass |
| TC71 | Editing and deleting blocks edits and deletes by non-authors | Pass |
| TC72 | Editing and deleting lets the author edit and unlink | Pass |
| TC73 | Editing and deleting lets an admin delete, and the plan is gone | Pass |
| TC74 | Editing and deleting returns 400 for a malformed id | Pass |

### Notifications and calendar

| ID | Test case | Result |
|---|---|---|
| TC75 | Notifications requires a login | Pass |
| TC76 | Notifications tells the organiser about a volunteer application, and the volunteer about the decision | Pass |
| TC77 | Notifications tells registered people when an event is cancelled, but not outsiders | Pass |
| TC78 | Notifications tells a participant they were removed | Pass |
| TC79 | Notifications marks notifications read, and only your own | Pass |
| TC80 | Calendar download returns a valid .ics file for a published event, with special characters escaped | Pass |
| TC81 | Calendar download hides drafts and rejects bad ids | Pass |

### Admin dashboard
| ID | Test case | Result |
|---|---|---|
| TC82 | Admin stats is for admins only | Pass |
| TC83 | Admin stats starts with zero events and counts users by role | Pass |
| TC84 | Admin stats counts events, seats, registrations and volunteer applications | Pass |
| TC85 | Admin stats lists the busiest organisers first | Pass |
| TC86 | Dashboard scope shows the admin every organiser's events with the organiser name | Pass |
