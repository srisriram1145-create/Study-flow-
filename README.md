# StudyFlow Pro 2.0 — Student Productivity Workspace

A responsive full-stack student task manager with account registration, sign-in, personal task data, and a productivity dashboard.

## Features
- Create an account and sign in
- Passwords stored as salted scrypt hashes
- Separate task lists for each user
- Add, edit, complete, and delete tasks
- Assignment, Study, Exam, Project, Personal categories
- Low, Medium, High priorities and due dates
- Search, category filter, sorting
- Overview, Due Today, Upcoming, Completed views
- Progress statistics and responsive interface
- Node.js REST API and JSON-file persistence

## Tech stack
HTML5 · CSS3 · Vanilla JavaScript · Node.js · REST API · JSON

## Run locally
1. Install Node.js LTS.
2. Extract this repository and open the root folder in VS Code.
3. Open Terminal → New Terminal.
4. Run `npm start`.
5. Open `http://localhost:3000`.

Do not open `public/index.html` directly or use Live Server. Run the Node.js server.

## API
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/tasks`
- `POST /api/tasks`
- `PUT /api/tasks/:id`
- `DELETE /api/tasks/:id`

## Demo security notes
This is a local educational project, not production-ready authentication. Passwords are hashed using Node.js scrypt and session cookies are HttpOnly/SameSite=Lax. Sessions are held in memory and are cleared when the server restarts. For public deployment, add HTTPS, persistent sessions, a production database, rate limiting, CSRF protection, and a security review.
