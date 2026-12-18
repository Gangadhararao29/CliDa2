# CliDa

CliDa is an installable Progressive Web App (PWA) for managing client records, tracking credit and debit accounts, managing leases, and calculating interest.

## App layout and features

The app's bottom navigation has four tabs: **Home**, **Clients**, **Calculator**, and **Info**.

### Home

The dashboard brings together:

- Summary statistics for principal, earnings, client count, and total amount
- Four visualizations: a line chart, pie chart, interest distribution, and top clients
- Top earners, upcoming records, recent activity, and outstanding balances
- An introductory screen with sample data when no client records exist
- A tips and updates carousel

### Clients

Manage three record types from the Clients tab:

- **Credits** and **Debits** — Browse records, search by client, use advanced search, and open client details to add or edit records
- **Leases** — Browse and manage lease records
- Add clients or leases from the list, and sort the main list by name or year from Info

### Calculator

- **Interest Calculator** — Select a client record or enter principal, rate, and dates or a duration; set the compounding interval; review the period-by-period calculation and final amount; share results and revisit calculation history
- **Lease Calculator** — Switch from the interest calculator to view and manage leases

### Info

The Info tab contains account, data, and app settings:

- **Local backup** — Export or import data as JSON or Excel (beta)
- **Cloud backup** — Sign in with Google to back up and restore through Firebase; supports manual merge/overwrite and automatic backups
- **Data maintenance** — Sort the client list, fix data errors, clean approved data, or factory reset the app
- **App settings** — Choose light, dark, or automatic theme; view release notes, app logs, and console logs
- **Help and alerts** — Notifications and searchable FAQs

### PWA

CliDa is an installable Progressive Web App. The production build includes the Angular service worker for cached assets and app updates.

## Technology

- Angular 20 and Ionic 8
- TypeScript, RxJS, and Bootstrap
- Angular Service Worker
- LocalBase for browser-side data
- Firebase Authentication and Firestore for cloud backup and sync
- Chart.js with `ng2-charts`

## Development

### Requirements

- Node.js supported by Angular 20
- npm

### Run locally

```sh
git clone https://github.com/Gangadhararao29/CliDa2.git
cd CliDa2
npm install
npm start
```

The development server is available at `http://localhost:4200`.

### Build

```sh
npm run build
npm run build -- --configuration production
```

Build output is written to `www/`. The production build includes the PWA service worker.

### Tests

Run unit tests in watch mode:

```sh
npm test
```

Run the CI test configuration with Chrome or Chromium:

```sh
npm test -- --configuration ci --browsers=ChromeHeadless
```

### Deploy

```sh
npm run deploy
```

This builds the production app and deploys only Firebase Hosting (not Firestore rules) to the configured project. `npm run deploy:hosting` is an explicit alias for the same operation. Firebase CLI authentication and access to the project are required.

Pushes to `master` also build and deploy Hosting through GitHub Actions. Configure the repository secret `FIREBASE_SERVICE_ACCOUNT` with a Google Cloud service account JSON key that has permission to deploy Firebase Hosting.

Firestore security rules are currently managed in the Firebase Console and are not deployed by these commands or the GitHub Actions workflow.

## Repository layout

- `src/app/` — Application pages, components, and services
- `src/assets/` — PWA icons and application assets
- `src/manifest.webmanifest` — PWA name, display settings, and icons
- `ngsw-config.json` — Service worker asset caching configuration
- `firebase.json` — Firebase Hosting configuration
