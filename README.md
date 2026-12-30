# Nx Generators

[![Test](https://github.com/RonasIT/nx-generators/actions/workflows/test.yml/badge.svg)](https://github.com/RonasIT/nx-generators/actions/workflows/test.yml)
[![E2E](https://github.com/RonasIT/nx-generators/actions/workflows/e2e.yml/badge.svg)](https://github.com/RonasIT/nx-generators/actions/workflows/e2e.yml)

<!-- stack badges: update with plugin/src/shared/dependencies.ts -->

![Nx](https://img.shields.io/badge/Nx-24.1.1-143055?logo=nx)
![Expo SDK](https://img.shields.io/badge/Expo%20SDK-58-000020?logo=expo)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js)
![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript)

**Nx plugin that scaffolds production-ready Expo and Next.js monorepos** — consistent structure, module boundaries, Redux/RTK Query, i18n, and code quality out of the box.

[Features](#features) • [Usage](#usage) • [Generators](#generators-overview) • [Contributing](https://github.com/RonasIT/nx-generators/blob/main/CONTRIBUTING.md)

---

This package provides a set of [Nx](https://nx.dev/getting-started/intro) generators that help maintain a consistent project structure, enforce best practices, and automate common development tasks. It is designed to streamline and standardize the development workflow for monorepos with React Native and/or Next.js apps.

## Features

- **Automated setup**: Quick setup of new projects with pre-configured [best practices](#best-practices)
- **Cross-platform support**: Generators for both web (Next.js) and mobile (RN Expo) applications
- **Code quality tools**: Built-in configuration for ESLint, Prettier, and TypeScript pre-commit checks
- **Library management**: Tools for creating, moving, renaming, and managing libraries with pre-defined boundaries
- **Component generation**: Automated creation of components, form interaction, and other utility tools
- **Data access setup**: State management and API interaction setup using [Redux Toolkit](https://redux-toolkit.js.org/) and [RTKQ Entity API](https://github.com/RonasIT/rtkq-entity-api)
- **Authentication**: Auth libraries and Redux store integration for both Next.js and RN Expo applications
- **Internationalization**: Built-in support for i18n in both Next.js and RN Expo applications
- **Testing**: Unit (Vitest/jsdom), component screenshot, and E2E (Playwright) setups for Next.js apps,
  with a passing example test for each

See full list of generators [below](#generators-overview).

## Best Practices

The generators enforce several best practices according to [Nx concepts](https://nx.dev/concepts/decisions):

- Scalable [monorepo organization](https://nx.dev/concepts/decisions/why-monorepos)
- Consistent [project structure](https://nx.dev/concepts/decisions/folder-structure)
- Clear [libraries hierarchy](https://nx.dev/concepts/decisions/project-dependency-rules)
- Proper [module boundaries](https://nx.dev/features/enforce-module-boundaries)
- Streamlined [dependency management](https://nx.dev/concepts/decisions/dependency-management)

## Usage

1. Create a monorepo using [Nx Typescript preset](https://nx.dev/docs/technologies/typescript):

```sh
npx create-nx-workspace@24.1.1 my-project --preset=empty --formatter=prettier --linter=eslint --ci=skip
```

2. Install this package:

```sh
npm i @ronas-it/nx-generators --save-dev
```

3. Run generators:

Configure workspace:

```sh
npx nx g repo-config && npx nx g code-checks
```

Then run app generators:

**Expo app:**

```sh
npx nx g expo-app
```

**Next.js app:**

```sh
npx nx g next-app
```

4. Start the app:

**Expo app:**

```sh
npx nx start mobile
```

**Next.js app:**

```sh
npx nx dev web
```

5. Continue developing your app by generating libraries and components:

```sh
npx nx g react-lib --app=mobile --scope=account --type=features --name=profile-settings --withComponent
npx nx g react-component
```

## Generators overview

Note: each generator accepts the `--help` argument to see generator instructions. Example: `npx nx g react-lib --help`.

Also, you can run unit tests using `npx nx test nx-generators`

### Repository

### 1. `repo-config`

Sets up the monorepo structure for development.

#### Options

1. `name` (optional) - name of the workspace, used as the scope of the root package (e.g: `my-project` gives `@my-project/source`).
   If omitted, the workspace directory name is used, unless the root `package.json` already has a custom name.

#### Example

```sh
npx nx g repo-config --name=my-project
```

### 2. `code-checks`

Configures code checks and formatting with pre-commit hook.

### 3. `oxlint`

Optionally replaces ESLint and Prettier with oxlint and oxfmt. Run after `code-checks`. Updates the lint/format scripts, lint-staged, and the existing pre-commit hook. Removes ESLint/Prettier configuration files.

#### Example

```sh
npx nx g oxlint
```

### Apps

### 4. `expo-app`

Generates and configures an Expo React Native app.
Also generates [navigation utilities](#navigation-utilities) and `.easignore` file for optimized [EAS Build](https://docs.expo.dev/build-reference/easignore/) uploads.

#### Options

1. `name` - name of the app for `app.config.ts` (e.g: `my-app`)

2. `directory` - name of the directory in the `apps/` folder (e.g: `mobile`)

3. `withStore` (optional) - generates the Redux store library and adds it to the app

4. `withUiKit` (optional) - generates a UI-kit library with pre-built components

5. `withFormUtils` (optional) - generates a form utils library

6. `withSentry` (optional) - adds [Sentry](https://sentry.io/) integration (see [`sentry`](#14-sentry))

7. `withApiClient` (optional) - generates an API client library (requires `withStore`)

8. `withAuth` (optional) - generates auth libraries and configures the store (requires `withApiClient`)

#### Example

```sh
npx nx g expo-app --name=my-app --directory=mobile
```

or

```sh
npx nx g expo-app my-app mobile
```

### 5. `next-app`

Generates and configures a Next.js app.
Also generates [navigation utilities](#navigation-utilities) and sets up tests (see
[`next-tests`](#20-next-tests)).

#### Options

1. `name` - name of the app (e.g: `my-app`)

2. `directory` - name of the directory in the `apps/` folder (e.g: `web`)

3. `withStore` (optional) - generates the Redux store library and adds it to the app

4. `withFormUtils` (optional) - generates a form utils library

5. `withSentry` (optional) - adds [Sentry](https://sentry.io/) integration (see [`sentry`](#14-sentry))

6. `withNuqs` (optional) - installs and configures nuqs for the app (see [`nuqs`](#17-nuqs))

7. `withApiClient` (optional) - generates an API client library (requires `withStore`)

8. `withAuth` (optional) - generates auth libraries and configures the store (requires `withApiClient`)

9. `withMantine` (optional) - generates a UI-kit library based on the [Mantine](https://mantine.dev/) theme and components

#### Example

```sh
npx nx g next-app --name=my-app --directory=web
```

or

```sh
npx nx g next-app my-app web
```

### Libraries

### 6. `react-lib`

Generates a library according to [Nx notation](https://nx.dev/concepts/decisions/project-dependency-rules).

#### Options

1. `app` (optional) - name of an app or `shared`.

1. `scope` (optional) - name of a scope or `shared`.
   This option is for a library, related to an app.

1. `type` - type of library.
   Possible values are `features`, `data-access`, `ui` and `utils`.

1. `name` - name of a library.

1. `withComponent` (optional) - generate the library with `lib/component.tsx` file.
   This option is for `features` or `ui` library.

1. `dryRun` (optional) - generate the library without creating files

#### Example

```sh
npx nx g react-lib --app=mobile --scope=account --type=features --name=profile-settings --withComponent --dryRun
```

or

```sh
npx nx g react-lib --dryRun
```

### 7. `lib-rename`

Renames an existing library and updates imports

#### Options

1. `currentLibName` (optional) - name of the library (e.g.: `mobile-account-features-profile-settings`)

2. `newLibName` (optional) - new name of the library (e.g.: `user-settings`, project name will be `mobile-account-features-user-settings`)

#### Example

```sh
npx nx g lib-rename --currentLibName="mobile-account-features-profile-settings" --newLibName="user-settings"
```

### 8. `lib-move`

Moves the library to a new destination. This utility also calls `lib-tags` generator.

#### Options

1. `srcLibName` (optional) - name of the library (e.g.: `mobile-account-features-profile-settings`)

2. `app` (optional) - name of an app or `shared`.

3. `scope` (optional) - name of a scope or `shared`.
   This option is for a library, related to an app.

4. `type` - type of library.
   Possible values are `features`, `data-access`, `ui` and `utils`.

5. `name` (optional) - name of a library.

#### Example

```sh
npx nx g lib-move --srcLibName="mobile-account-features-profile-settings" --app=mobile --scope=settings --type=features --name="user-settings"
```

### 9. `lib-remove`

Removes the library. Before deleting a library you must remove all references to it.
In non-interactive mode, pass both `--libName` and `--confirm`.

#### Options

1. `libName` (optional) - name of the library (e.g.: `mobile-account-features-profile-settings`)

2. `confirm` (optional) - confirm library removal without prompting (required together with `libName` in non-interactive mode)

#### Example

```sh
npx nx g lib-remove --libName="mobile-account-features-profile-settings" --confirm
```

### 10. `lib-tags`

Checks and configures [Nx library tags](https://nx.dev/features/enforce-module-boundaries). If your project does not already use library tags, you can add them using this generator.

#### Options

1. `silent` (optional) - disables detailed log messages

2. `skipRepoCheck` (optional) - skips the repository status check for staged changes, unstaged changes, and untracked files

#### Example

```sh
npx nx g lib-tags
```

### Components

### 11. `react-component`

Creates a React component in particular library.

#### Options

1. `name` - name of the component (e.g. `AppButton`)

2. `subcomponent` (optional) - generate a folder for components

#### Example

```sh
npx nx g react-component --name=AppButton --subcomponent
```

or

```sh
npx nx g react-component AppButton --subcomponent
```

### 12. `form`

Generates a form schema class and adds its usage to a component or a hook.

#### Options

1. `name` - name of the form (e.g: `profile-settings`)

2. `placeOfUse` (optional) - name of the component or hook, where the form should be
   (e.g: `ProfileSettings` or `useProfileSettings`)

#### Example

```sh
npx nx g form --name=profile-settings --placeOfUse=ProfileSettings
```

or

```sh
npx nx g form profile-settings ProfileSettings
```

### Services

### 13. `entity-api`

Creates an API with related entities in API library. It also updates redux store middlewares, reducers.
Requires the Redux store, API client, and API libraries to exist in the app.

#### Options

1. `name` - name of the entity (e.g. `User`)

2. `baseEndpoint` - name of used endpoint in your API (e.g. `/users`)

#### Example

```sh
npx nx g entity-api --name=User --baseEndpoint=users
```

### 14. `sentry`

Creates [Sentry](https://sentry.io/) integration for Expo/Next application.

#### Options

1. `directory` (optional) - path to the application directory that uses Sentry (e.g: `apps/mobile`)

2. `dsn` (optional) - [Data Source Name](https://docs.sentry.io/concepts/key-terms/dsn-explainer/) of your Sentry project

#### Example

```sh
npx nx g sentry --directory=apps/mobile --dsn=http://your-dsn.ingest.sentry.io/112233
```

### 15. `dockerfile`

Generates a deployment-ready Dockerfile for Next.js applications in the monorepo.

### 16. `auth`

Creates authentication data-access libraries (API and auth libs; for Next.js applications, also
a cookie lib and proxy middleware) and configures the Redux store.
Requires the Redux store and API client libraries to exist in the app (they are created by the app
generators when the `withStore` and `withApiClient` options are enabled).

#### Options

1. `directory` - the application directory

2. `type` - required application type, can be `next-app` or `expo-app`.

#### Example

```sh
npx nx g auth --directory=mobile --type=expo-app
```

### 17. `nuqs`

Installs [nuqs](https://nuqs.dev/) and adds the `NuqsAdapter` to a
Next.js application.

If a `providers.tsx` file already exists, the adapter is added there.
If it doesn't exist yet, the `NuqsAdapter` is added directly to `layout.tsx`.

Can be run standalone, or as part of [`next-app`](#5-next-app) by answering "yes" to the query
parameters prompt.

#### Options

1. `directory` - the application directory

#### Example

```sh
npx nx g nuqs --directory=web
```

### 18. `store`

Creates and configures the Redux store library. Used by [`expo-app`](#4-expo-app) and
[`next-app`](#5-next-app) when the `withStore` option is enabled, and can also be run standalone
on an existing app.

#### Options

1. `directory` - name of the directory in the `apps/` folder (e.g: `mobile`)

2. `baseGeneratorType` - type of the base application generator, can be `expo-app` or `next-app`

#### Example

```sh
npx nx g store --directory=mobile --baseGeneratorType=expo-app
```

### 19. `navigationUtils`

Creates the navigation utilities library. Used by [`expo-app`](#4-expo-app) and
[`next-app`](#5-next-app), and can also be run standalone on an existing app
(see [navigation utilities](#navigation-utilities)).

#### Options

1. `appDirectory` - name of the directory in the `apps/` folder (e.g: `mobile`)

#### Example

```sh
npx nx g navigationUtils --appDirectory=mobile
```

### 20. `next-tests`

Adds unit ([Vitest](https://vitest.dev/)), component screenshot (Vitest browser mode, requires the Mantine
UI kit, see [`withMantine`](#5-next-app)), and E2E ([Playwright](https://playwright.dev/)) tests to a
Next.js app, with a passing example for each; E2E lives in a separate `apps/<directory>-e2e` project.
[`next-app`](#5-next-app) runs this generator automatically; on an existing app it only adds the missing
setup and never overwrites existing tests.

#### Options

1. `directory` - directory of an existing Next.js app relative to `apps/` (e.g: `web`)

#### Example

```sh
npx nx g next-tests --directory=web
```

## Navigation utilities

The generators `next-app` and `expo-app` also create customizable utilities for navigation
and a basic `navigationConfig` object, where routes should be stored.
You can also add these utilities to an existing app with the [`navigationUtils`](#19-navigationutils) generator.
There are utilities, which may help to create routes

### getLinkBuilder

It's a function for building URLs based on a base path and optional query parameters.
Library - `navigation`.

#### Parameters

- `basePath` — the initial URL. It may contain placeholders for dynamic substitution (e.g., `[id]`).

#### Returns

`() => string` or `(args?: TRootParams) => string` - a function that constructs a URL by replacing placeholders in the `basePath`
with values from an optional args object and appends query parameters.

#### Example of usage

```ts
export class ItemSearchParams {
  @Expose()
  public categoryId?: number;

  @Expose()
  public tags?: Array<string>;
}

const navigationConfig = {
  routes: {
    items: getLinkBuilder<ItemSearchParams>('/items'),
  },
};

// /items
const allItemsLink = navigationConfig.routes.items();
// /items?categoryId=1&tags=fiction&tags=newest
const filteredItemsLink = navigationConfig.routes.items({
  categoryId: 1,
  tags: ['fiction', 'newest'],
});
```

### getResourcePaths

It's a function that generates an object of URL paths related to a specific resource:
list, single view, creation, and editing.
Library - `navigation`.

#### Parameters

- `basePath` - the root path for the resource.
- `options` (optional) - an object to enable additional paths.
  - `withCreation` (optional) includes a path for creation a new resource.
  - `withEditing` (optional) includes a path for editing an existing resource.

#### Returns

`ResourcePaths<TRootParams>` - an object containing URL path builders for various resource operations:

- `list` - a function to generate the listing URL, supporting query parameters like a result of [getLinkBuilder](#getlinkbuilder).
- `view` - a function to generate a URL for viewing a specific resource by its id.
- `create` (optional) - URL string for the creation page, if `withCreation` is enabled.
- `edit` (optional) - a function to generate a URL for editing a specific resource by its id, if `withEditing` is enabled.

#### Example of usage

```ts
export class ItemSearchParams {
  @Expose()
  public categoryId?: number;

  @Expose()
  public tags?: Array<string>;
}

const navigationConfig = {
  routes: {
    items: getResourcePaths<ItemSearchParams>('/items', {
      withCreation: true,
      withEditing: true,
    }),
  },
};

const allItemsLink = navigationConfig.routes.items.list(); // /items
const filteredItemsLink = navigationConfig.routes.items.list({
  // /items?categoryId=1&tags=fiction&tags=newest
  categoryId: 1,
  tags: ['fiction', 'newest'],
});
const viewLink = navigationConfig.routes.items.view(1); // /items/1
const creationLink = navigationConfig.routes.items.create; // /items/create
const editingLink = navigationConfig.routes.items.edit?.(1); // /items/1/edit
```

---

<div align="center">

**Built with ❤️ by [Ronas IT](https://ronasit.com/services/cross-platform-app-development/)**

_Professional monorepo & cross-platform development • Open source contributors_

[Website](https://ronasit.com) • [GitHub](https://github.com/RonasIT) • [Email](mailto:hello@ronasit.com)

</div>
