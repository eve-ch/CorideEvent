# CorideEvent

## Background

In Sweden, we are poor at ridesharing; often, there is only one person in the car - the driver. Can ridesharing lead to saved resources for both the environment and the wallet? The threshold for starting to rideshare and changing current habits can be high, so the question is: how can we encourage more people to rideshare?

We want to develop a prototype of a feature, based on an existing system, that enables user matching for carpooling to events. The event organizer should be able to create a carpooling opportunity prior to an event and share it via a link. Users should be able to easily click the link and fill in information regarding how they wish to carpool to and from the event. Afterwards, a summary of the trips should be generated. This, in turn, will lower the barrier for people to start carpooling and encourage more companies to use Coride's existing services.

## Technology
- Frontend: React and TypeScript
- Backend: Node.js, Express and TypeScript
- Database: SQLite with Prisma
- Automated checks with GitHub Actions

## Project setup
### Requirements:
- Node.js 22
- Git
### How to start:
  
1. Download the project.
2. Install dependencies.

   Run from the project root:

```sh
npm ci
npm --prefix Frontend/react ci
```
3. Create a `.env` file in the project root and add:

```dotenv
   DATABASE_URL="file:./dev.db"
   SESSION_SECRET="replace-with-your-own-secret"
   LOCAL_ACCESS_LINKS="true"
   ACCESS_TOKEN_ENCRYPTION_KEY="replace-with-your-own-encryption-key"
```
   Generate a session key/secret:

```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
   Copy the result into `SESSION_SECRET`. Do not commit `.env`.

   Generate an encryption key: 
```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
   Copy the result into `ACCESS_TOKEN_ENCRYPTION_KEY`. Do not commit `.env`.
   
4. Set up the database and test account:

```sh
   npx prisma generate
   npx prisma migrate deploy
   npm run setup-account
```
5. Build and start:
```sh
   npm run build
   npm start
```
   Open http://localhost:3000. When you are finished stop the server with `Ctrl+C`.

## Demo data

To demonstrate the application using predefined data, complete
the setup instructions and stop the server before running:

```sh
npx tsx Backend/scripts/createDemoData.ts
```

The script creates two demo events:

- An open event where participants can register for carpooling.
- An event with an expired registration deadline for demonstrating matching.

Personal access links are printed in the terminal.

Start the application again:

```sh
npm start
```

Open http://localhost:3000 and log in using the test organizer account.

### Test organizer account

- Email: `test@example.com`
- Password: `CorideTest2026!`

These credentials are intended for local testing only.
Creating demo data does not reset an existing organizer's password.

### Reset demo events

Stop the server and run:

```sh
npx tsx Backend/scripts/removeDemoData.ts
npx tsx Backend/scripts/createDemoData.ts
```

Existing demo participants and their personal access links are preserved.

## Running tests

Run the following commands from the project root:

```sh
npm run test:unit
npm run test:integration
npx playwright install chromium
npm run build
npm run test:playwright
```

Stop the application server before running Playwright.