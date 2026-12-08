# Frontend

React + TypeScript + Vite application, styled with Tailwind CSS v4 and using
Lucide React icons. React Router provides navigation between the authenticated pages.

## Routes

| Route | File |
| --- | --- |
| `/login` | `src/pages/LoginPage.tsx` |
| `/register` | `src/pages/RegisterPage.tsx` |
| `/dashboard` | `src/pages/DashboardPage.tsx` |
| `/games` | `src/pages/GamesPage.tsx` |
| `/games/:gameId` | `src/pages/GamePage.tsx` |
| `/progress` | `src/pages/ProgressPage.tsx` |
| `/profile` | `src/pages/ProfilePage.tsx` |
| `/settings` | `src/pages/SettingsPage.tsx` |

Shared code lives in `src/components` (layout, navigation, playable games and reusable
UI), `src/i18n` (19-locale registry, translations and provider), and `src/data/sampleData.ts`
(the non-patient game catalogue and launch metadata). All patient data, preferences, scores
and sessions come from the authenticated API client in `src/lib/api.ts`; `BackendStatus`
uses it to show API health in the top bar.

Setup, environment variables, deployment and test commands are documented in the
[project README](../README.md) and [deployment guide](../documentation/DEPLOYMENT.md).
