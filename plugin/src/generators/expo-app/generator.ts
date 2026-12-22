import { execSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import * as path from 'node:path';
import {
  addDependenciesToPackageJson,
  formatFiles,
  generateFiles,
  readJson,
  removeDependenciesFromPackageJson,
  Tree,
  writeJson,
} from '@nx/devkit';
import { isBoolean } from 'lodash';
import { dependencies, devDependencies } from '../../shared/dependencies';
import { BaseGeneratorType } from '../../shared/enums';
import {
  runApiClientGenerator,
  runAppEnvGenerator,
  runFormUtilsGenerator,
  runNavigationUtilsGenerator,
  runRNStylesGenerator,
  runUiKitGenerator,
  runStorageGenerator,
  runStoreGenerator,
} from '../../shared/generators';
import {
  addNxAppTag,
  confirm,
  formatAppIdentifier,
  formatName,
  getImportPathPrefix,
  isOxlintWorkspace,
  removeDefaultPluginOptions,
  removeEmptyInclude,
  removeInheritedCompilerOptions,
  runNxAddCommand,
  runWithMinReleaseAgeDisabled,
} from '../../shared/utils';
import { generateEasignore } from './easignore';
import { ExpoAppGeneratorSchema } from './schema';
import scripts from './scripts';

export async function expoAppGenerator(tree: Tree, options: ExpoAppGeneratorSchema) {
  const shouldGenerateApiClientLib =
    options.withStore &&
    (isBoolean(options.withApiClient) ? options.withApiClient : await confirm('Do you want to create api client lib?'));
  const shouldGenerateAuthLibs =
    shouldGenerateApiClientLib &&
    (isBoolean(options.withAuth) ? options.withAuth : await confirm('Do you want to create auth lib?'));

  const appRoot = `apps/${options.directory}`;
  const i18nRoot = `i18n/${options.directory}`;
  const appTestFolder = `apps/${options.directory}-e2e`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;
  const tags = [`app:${options.directory}`, 'type:app'];
  const isOxlint = isOxlintWorkspace(tree);

  // Install @nx/expo plugin
  runNxAddCommand('@nx/expo');

  if (!existsSync(appRoot)) {
    runWithMinReleaseAgeDisabled(() => {
      execSync(
        `npx nx g @nx/expo:app ${options.name} --directory=apps/${options.directory} --tags="${tags.join(', ')}" --linter=none --unitTestRunner=none --e2eTestRunner=none`,
        { stdio: 'inherit' },
      );
    });
  }

  // Generate shared libs
  await runAppEnvGenerator(tree, options);
  await runStorageGenerator(tree, options);
  await runRNStylesGenerator(tree, options);

  await runNavigationUtilsGenerator(tree, { appDirectory: options.directory });

  if (options.withStore) {
    await runStoreGenerator(tree, {
      ...options,
      baseGeneratorType: BaseGeneratorType.EXPO_APP,
    });
  }

  if (shouldGenerateApiClientLib) {
    await runApiClientGenerator(tree, { ...options, type: BaseGeneratorType.EXPO_APP });
  }

  if (options.withFormUtils) {
    await runFormUtilsGenerator(tree, options);
  }

  // Workaround: Even with the '--e2eTestRunner=none' parameter, the test folder is created. We delete it manually.
  if (existsSync(appTestFolder)) {
    rmSync(appTestFolder, { recursive: true, force: true });
  }

  const appPackagePath = `${appRoot}/package.json`;

  // Remove unnecessary files and files that will be replaced
  tree.delete(`${appRoot}/src`);
  tree.delete(`${appRoot}/index.js`);
  tree.delete(`${appRoot}/webpack.config.js`);
  tree.delete(`${appRoot}/.eslintrc.json`);
  tree.delete(`${appRoot}/eslint.config.cjs`);
  tree.delete(`${appRoot}/eslint.config.mjs`);
  tree.delete(`${appRoot}/app.json`);
  tree.delete(`${appRoot}/eas.json`);
  tree.delete(`${appRoot}/metro.config.js`);
  tree.delete(`${appRoot}/jest.config.ts`);

  // Update app package.json
  const appPackageJson = readJson(tree, appPackagePath);
  appPackageJson.main = 'expo-router/entry';
  appPackageJson.scripts = {
    ...scripts,
    ...appPackageJson.scripts,
  };
  writeJson(tree, appPackagePath, appPackageJson);

  removeInheritedCompilerOptions(tree, `${appRoot}/tsconfig.json`);
  removeEmptyInclude(tree, `${appRoot}/tsconfig.json`);

  // Remove dependencies with version "*" from @nx/expo template and not required
  const dependenciesToRemove = Object.keys(appPackageJson.dependencies || {}).filter((dependency) =>
    appPackageJson.dependencies[dependency].includes('*'),
  );
  removeDependenciesFromPackageJson(tree, dependenciesToRemove, [], appPackagePath);

  // Add app files
  generateFiles(tree, path.join(__dirname, 'app-files'), appRoot, {
    ...options,
    formatName,
    formatAppIdentifier,
    libPath,
    isStoreEnabled: options.withStore,
    appDirectory: options.directory,
  });

  generateEasignore(tree, options.directory);

  addNxAppTag(tree, options.directory);
  generateFiles(tree, path.join(__dirname, 'i18n'), i18nRoot, {});

  // Generate ui-kit files after app files to avoid conflicts and prevent overwriting
  if (options.withUiKit) {
    await runUiKitGenerator(tree, options);
  }

  // Add dependencies
  addDependenciesToPackageJson(tree, dependencies['expo-app'], devDependencies['expo-app']);
  addDependenciesToPackageJson(tree, dependencies['expo-app'], devDependencies['expo-app'], appPackagePath);

  removeDefaultPluginOptions(tree);

  await formatFiles(tree);

  return (): void => {
    runWithMinReleaseAgeDisabled(() => {
      // NOTE: @nx/expo:app may install older version of Expo SDK before we override to newer version; legacy-peer-deps reconciles the transition.
      execSync('npm install --legacy-peer-deps', { stdio: 'inherit' });

      if (shouldGenerateAuthLibs) {
        execSync(`npx nx g auth --directory=${options.directory} --type=${BaseGeneratorType.EXPO_APP}`, {
          stdio: 'inherit',
        });
      }

      if (options.withSentry) {
        execSync(`npx nx g sentry --directory=${appRoot}`, {
          stdio: 'inherit',
        });
      }

      execSync('npx nx g lib-tags --skipRepoCheck', { stdio: 'inherit' });
      execSync('npx expo install --fix', { stdio: 'inherit' });
      // Note: The second run is needed to align the app's package.json too
      execSync('npx expo install --fix', { stdio: 'inherit', cwd: appRoot });
      // Note: Removes the nested copies npm installed for the app
      execSync('npm dedupe', { stdio: 'inherit' });
      execSync(
        isOxlint
          ? 'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .'
          : 'npx eslint ./ --fix',
        { stdio: 'inherit' },
      );
    });
  };
}

export default expoAppGenerator;
