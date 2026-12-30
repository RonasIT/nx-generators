import { execSync } from 'node:child_process';
import * as path from 'node:path';
import {
  GeneratorCallback,
  formatFiles,
  installPackagesTask,
  runTasksInSerial,
  generateFiles,
  readJson,
  removeDependenciesFromPackageJson,
  Tree,
  writeJson,
} from '@nx/devkit';
import { dependencies, devDependencies } from '../../shared/dependencies';
import { BaseGeneratorType } from '../../shared/enums';
import {
  runApiClientGenerator,
  runAppEnvGenerator,
  runAuthGenerator,
  runFormUtilsGenerator,
  runNavigationUtilsGenerator,
  runRNStylesGenerator,
  runUiKitGenerator,
  runStorageGenerator,
  runStoreGenerator,
} from '../../shared/generators';
import {
  addNxAppTag,
  addRootAndAppDependencies,
  confirm,
  formatAppIdentifier,
  formatName,
  getImportPathPrefix,
  isOxlintWorkspace,
  removeDefaultPluginOptions,
  removeEmptyInclude,
  removeInheritedCompilerOptions,
  ensureNxPackage,
  withMinReleaseAgeDisabled,
  withNpmConfig,
} from '../../shared/utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { sentryGenerator } from '../sentry/generator';
import { generateEasignore } from './easignore';
import { ExpoAppGeneratorSchema } from './schema';
import scripts from './scripts';

export async function expoAppGenerator(tree: Tree, options: ExpoAppGeneratorSchema): Promise<GeneratorCallback> {
  options.withStore ??= false;
  options.withUiKit ??= false;
  options.withFormUtils ??= false;
  options.withSentry ??= false;

  const shouldGenerateApiClientLib =
    options.withStore && (options.withApiClient ?? (await confirm('Do you want to create api client lib?')));
  const shouldGenerateAuthLibs =
    shouldGenerateApiClientLib && (options.withAuth ?? (await confirm('Do you want to create auth lib?')));

  const appRoot = `apps/${options.directory}`;
  const i18nRoot = `i18n/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;
  const tags = [`app:${options.directory}`, 'type:app'];
  const isOxlint = isOxlintWorkspace(tree);

  const tasks: Array<GeneratorCallback> = [];

  if (!tree.exists(appRoot)) {
    const { expoApplicationGenerator } = await ensureNxPackage<typeof import('@nx/expo')>('@nx/expo');
    tasks.push(
      await expoApplicationGenerator(tree, {
        directory: appRoot,
        tags: tags.join(', '),
        linter: 'none',
        unitTestRunner: 'none',
        e2eTestRunner: 'none',
        skipFormat: true,
        js: false,
      }),
    );
  }

  // Generate shared libs
  tasks.push(await runAppEnvGenerator(tree, options));
  tasks.push(await runStorageGenerator(tree, options));
  tasks.push(await runRNStylesGenerator(tree, options));

  tasks.push(await runNavigationUtilsGenerator(tree, { skipFormat: true, appDirectory: options.directory }));

  if (options.withStore) {
    tasks.push(
      await runStoreGenerator(tree, { ...options, skipFormat: true, baseGeneratorType: BaseGeneratorType.EXPO_APP }),
    );
  }

  if (shouldGenerateApiClientLib) {
    tasks.push(await runApiClientGenerator(tree, { ...options, type: BaseGeneratorType.EXPO_APP }));
  }

  if (options.withFormUtils) {
    tasks.push(await runFormUtilsGenerator(tree, options));
  }

  const appPackagePath = `${appRoot}/package.json`;

  // Remove unnecessary files
  tree.delete(`${appRoot}/src`);
  tree.delete(`${appRoot}/index.js`);
  tree.delete(`${appRoot}/webpack.config.js`);
  tree.delete(`${appRoot}/.eslintrc.json`);
  tree.delete(`${appRoot}/eslint.config.cjs`);
  tree.delete(`${appRoot}/eslint.config.mjs`);
  tree.delete(`${appRoot}/app.json`);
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
    tasks.push(await runUiKitGenerator(tree, options));
  }

  // Add dependencies
  addRootAndAppDependencies(tree, appRoot, dependencies['expo-app'], devDependencies['expo-app']);

  removeDefaultPluginOptions(tree);

  if (shouldGenerateAuthLibs) {
    tasks.push(
      await runAuthGenerator(tree, {
        skipFormat: true,
        directory: options.directory,
        type: BaseGeneratorType.EXPO_APP,
      }),
    );
  }

  if (options.withSentry) {
    tasks.push(await sentryGenerator(tree, { directory: appRoot, skipFormat: true }));
  }

  await libTagsGenerator(tree, { skipRepoCheck: true, skipFormat: true });
  await formatFiles(tree);

  return runTasksInSerial(
    () =>
      withNpmConfig('npm_config_legacy_peer_deps', 'true', () =>
        withMinReleaseAgeDisabled(() => installPackagesTask(tree, true)),
      ),
    ...tasks,
    () =>
      withMinReleaseAgeDisabled(() => {
        execSync('npx expo install --fix', { stdio: 'inherit' });
        // Note: The second run is needed to align the app's package.json too
        execSync('npx expo install --fix', { stdio: 'inherit', cwd: appRoot });
        // Note: Removes the nested copies npm installed for the app
        execSync('npm dedupe', { stdio: 'inherit' });
      }),
    () => {
      execSync(
        isOxlint
          ? 'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .'
          : 'npx eslint ./ --fix',
        { stdio: 'inherit' },
      );
    },
  );
}

export default expoAppGenerator;
