# RepairTech

RepairTrack is a repair intake and ticket-tracking application for small IT repair shops. The current implementation includes an intake form, a persistent SQLite database, and an active-ticket dashboard with adjacent status changes.

## Requirements
- Node.js 20 or newer
- npm

## Run locally in VS Code
1. Open the RepairTech folder in VS Code.
2. Open Terminal → New Terminal.
3. Install dependencies: `npm install`.
4. Start the app: `npm start`.
5. Open [http://localhost:3000](http://localhost:3000).

The SQLite database is created automatically at `data/repairtrack.sqlite`. Keep the server terminal running while using the browser.

## Run tests
```bash
npm test
```

Run the coverage report:
```bash
npm run test:coverage
```

## Project structure
- `src/status.js`: reusable ticket status rules.
- `src/server.js`: Express API and SQLite persistence.
- `src/index.js`: local server startup.
- `public/index.html`: intake form and active-ticket dashboard.
- `test/status.test.js`: status workflow tests.
- `test/app.test.js`: intake and dashboard API tests.
- `spec.md`: original feature specification for status changes.
- `.github/copilot-instructions.md`: project constraints and workshop acceptance criteria.

## Scope and limitations
The project currently uses a simple local technician identity for demonstration. It does not yet implement technician sign-in, customer-facing status lookup, email notifications, ticket archiving, role-based permissions, or production deployment. The workshop's 2-second performance target must be measured in the intended environment before it can be claimed as met. The approved status workflow remains the four statuses in `spec.md`; archiving is a separate future feature.

This is a class-project prototype, not a production-ready system.
