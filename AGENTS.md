# AGENTS.md

## Project overview

This repository is an Angular 20 + Ionic 8 + Capacitor 8 application for managing client records and financial workflows. It uses NgModules and Ionic pages, with page modules lazy-loaded from the tabs shell. Client and lease records use LocalBase; Firebase Auth/Firestore support cloud sync, and browser preferences/logs use local storage.

## Working commands

- Install dependencies: `npm install`
- Start dev server: `npm start` (`ng serve --host=0.0.0.0`)
- Build: `npm run build` (`ng build`, development configuration)
- Production build: `ng build --configuration production`
- Unit tests: `npm test` (Karma/Jasmine, Chrome, watch mode)
- Headless tests: `npm test -- --configuration ci --browsers=ChromeHeadless` (requires Chrome/Chromium)
- Lint: `npx ng lint` (there is no npm lint script)
- Deploy Hosting: `npm run deploy` or `npm run deploy:hosting` (production build followed by `firebase deploy --only hosting`)
- Pushes to `master` deploy Hosting through GitHub Actions; configure the `FIREBASE_SERVICE_ACCOUNT` repository secret

## Project-specific quickstart

- Firebase providers are configured in [src/app/app.module.ts](src/app/app.module.ts). [src/app/about/about.module.ts](src/app/about/about.module.ts) still has a legacy compat initialization; do not copy or extend that exception.
- Use [src/app/services/data-base.service.ts](src/app/services/data-base.service.ts) for client CRUD, [src/app/services/lease.service.ts](src/app/services/lease.service.ts) for lease CRUD, and [src/app/services/firebase.service.ts](src/app/services/firebase.service.ts) for cloud sync.
- Route changes belong in [src/app/app-routing.module.ts](src/app/app-routing.module.ts) for the root shell and [src/app/tabs/tabs-routing.module.ts](src/app/tabs/tabs-routing.module.ts) for page routes.
- Use [src/app/shared/local-storage.ts](src/app/shared/local-storage.ts) for browser storage instead of adding ad hoc localStorage access.

## Key repository layout

- [src/app](src/app): feature modules, pages, pipes, services, and shared code
- [src/app/tabs](src/app/tabs): tab shell and lazy-loaded page routes
- [src/app/services](src/app/services): business logic, persistence, and helpers
- [src/app/pipes](src/app/pipes): custom Angular pipes
- [src/app/shared](src/app/shared): shared utilities and cross-cutting features
- [src/environments](src/environments): Angular environment config, including Firebase settings
- [www](www): generated build output; make source changes under [src](src), not in `www`

## Architectural conventions

- Prefer the repository’s feature-based layout instead of creating new top-level app patterns.
- Keep the existing NgModule and Ionic page structure. Do not convert features to standalone APIs unless explicitly requested.
- Business logic that touches data, validation, or operations should usually live in services, not in page components.
- Reuse existing naming patterns such as `*.service.ts`, `*.pipe.ts`, and `*.module.ts` when adding code.
- Keep route definitions centralized in the root and tabs routing modules.

## Data and app patterns

- LocalBase access follows async CRUD methods in root-provided services; follow the existing client and lease service patterns.
- When changing persistence, keep cloud sync and local data responsibilities distinct; check [src/app/services/firebase.service.ts](src/app/services/firebase.service.ts) before altering backup/restore flows.
- Reuse existing shared helpers and preserve the owning feature's current data flow.

## Common pitfalls

- Treat explicit behavior and UI constraints as requirements. Keep edits scoped, avoid unnecessary abstractions, and reuse existing helpers.
- Do not introduce a state-management pattern or broad refactor unless the task requires it; the app is service-driven and route-oriented.
- `npm test` opens Chrome and watches by default; use the CI configuration for a non-watch run.
- Angular builds write to `www`; do not hand-edit generated bundles there.

## Guidance for AI agents

 Start with the closest feature, owning service, and neighboring test before editing.
 Keep business rules, validation, persistence, and record transforms in services; components should orchestrate UI and use the feature's existing inputs/events.
 Follow established NgModule, Ionic page, routing, Bootstrap, and SCSS patterns.
 Keep patches small and validate with the narrowest relevant build, test, or lint command.
