import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as path from 'node:path';
import {
  GeneratorCallback,
  addDependenciesToPackageJson,
  formatFiles,
  generateFiles,
  installPackagesTask,
  readJson,
  Tree,
  writeJson,
} from '@nx/devkit';
import { isBoolean } from 'lodash';
import { dependencies, devDependencies } from '../../shared/dependencies';
import { BaseGeneratorType } from '../../shared/enums';
import {
  runApiClientGenerator,
  runFormUtilsGenerator,
  runI18nNextGenerator,
  runMantineGenerator,
  runNavigationUtilsGenerator,
  runStoreGenerator,
} from '../../shared/generators';
import {
  addEslintRulesOverride,
  addGitignoreEntries,
  addNxAppTag,
  confirm,
  formatName,
  getImportPathPrefix,
  isOxlintWorkspace,
  removeDefaultPluginOptions,
  removeInheritedCompilerOptions,
  removeMissingJestConfigExcludes,
  runNxAddCommand,
  runWithMinReleaseAgeDisabled,
} from '../../shared/utils';
import { nextTestsGenerator } from '../next-tests/generator';
import { runNuqsGenerator } from '../nuqs';
import { NextAppGeneratorSchema } from './schema';

export async function nextAppGenerator(tree: Tree, options: NextAppGeneratorSchema): Promise<GeneratorCallback> {
  const shouldGenerateApiClientLib =
    options.withStore &&
    (isBoolean(options.withApiClient) ? options.withApiClient : await confirm('Do you want to create api client lib?'));
  const shouldGenerateAuthLibs =
    shouldGenerateApiClientLib &&
    (isBoolean(options.withAuth) ? options.withAuth : await confirm('Do you want to create auth lib?'));

  const appRoot = `apps/${options.directory}`;
  const i18nRoot = `i18n/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;
  const tags = [`app:${options.directory}`, 'type:app'];
  const sharedTranslationsKey = `${options.directory}-shared`;
  const isOxlint = isOxlintWorkspace(tree);

  // Install @nx/next plugin
  runNxAddCommand('@nx/next');

  if (!existsSync(appRoot)) {
    runWithMinReleaseAgeDisabled(() => {
      execSync(
        `npx nx g @nx/next:app ${options.name} --directory=apps/${options.directory} --tags="${tags.join(', ')}" --linter=none --appDir=true --style=scss --src=false --unitTestRunner=none --e2eTestRunner=none`,
        { stdio: 'inherit' },
      );
    });
  }

  addGitignoreEntries(tree, ['next-env.d.ts']);

  await runI18nNextGenerator(tree, options);
  await runNavigationUtilsGenerator(tree, { appDirectory: options.directory });

  if (options.withStore) {
    await runStoreGenerator(tree, {
      ...options,
      baseGeneratorType: BaseGeneratorType.NEXT_APP,
    });
  }

  if (shouldGenerateApiClientLib) {
    await runApiClientGenerator(tree, { ...options, type: BaseGeneratorType.NEXT_APP });
  }

  if (options.withFormUtils) {
    await runFormUtilsGenerator(tree, options);
  }

  const hasProviders = options.withStore;

  // Remove unnecessary files and files that will be replaced
  tree.delete(`${appRoot}/public/.gitkeep`);
  tree.delete(`${appRoot}/app/api`);
  tree.delete(`${appRoot}/app/page.tsx`);
  tree.delete(`${appRoot}/app/page.module.scss`);
  tree.delete(`${appRoot}/app/global.css`);
  tree.delete(`${appRoot}/app/layout.tsx`);
  tree.delete(`${appRoot}/eslint.config.cjs`);
  tree.delete(`${appRoot}/eslint.config.mjs`);

  // Update app tsconfig.json to skip automatic reconfiguration during the first application run
  const appTsconfigPath = `${appRoot}/tsconfig.json`;
  const appTsconfigJson = readJson(tree, appTsconfigPath);
  const nextTypesInclude = '.next/types/**/*.ts';

  if (!appTsconfigJson.include.includes(nextTypesInclude)) {
    appTsconfigJson.include.push(nextTypesInclude);
  }

  delete appTsconfigJson.compilerOptions?.paths;
  delete appTsconfigJson.compilerOptions?.rootDir;
  writeJson(tree, appTsconfigPath, appTsconfigJson);
  removeInheritedCompilerOptions(tree, appTsconfigPath);
  removeMissingJestConfigExcludes(tree, appTsconfigPath);

  // Add app files
  generateFiles(tree, path.join(__dirname, 'files'), appRoot, {
    ...options,
    formatName,
    libPath,
    hasProviders,
    isStoreEnabled: options.withStore,
    sharedTranslationsKey,
  });

  if (!hasProviders) {
    tree.delete(`${appRoot}/app/[locale]/providers.tsx`);
  }

  if (options.withNuqs) {
    await runNuqsGenerator(tree, { directory: options.directory });
  }

  if (options.withMantine) {
    await runMantineGenerator(tree, { directory: options.directory, withFormComponents: options.withFormUtils });
  }

  addNxAppTag(tree, options.directory);
  addEslintRulesOverride(tree, {
    files: [`apps/${options.directory}/**/*.{ts,tsx}`, `libs/${options.directory}/**/*.{ts,tsx}`],
    rules: { 'react-native/no-raw-text': 'off' },
  });
  generateFiles(tree, path.join(__dirname, 'i18n'), i18nRoot, {
    ...options,
    formatName,
    sharedTranslationsKey,
  });

  // Add dependencies
  const appDevDependencies: Record<string, string> = { ...devDependencies['next-app'] };

  if (isOxlint) {
    delete appDevDependencies['eslint-config-next'];
  }

  addDependenciesToPackageJson(tree, dependencies['next-app'], appDevDependencies);

  await nextTestsGenerator(tree, { directory: options.directory });

  removeDefaultPluginOptions(tree);

  await formatFiles(tree);

  return (): void => {
    runWithMinReleaseAgeDisabled(() => {
      installPackagesTask(tree);

      if (shouldGenerateAuthLibs) {
        execSync(`npx nx g auth --directory=${options.directory} --type=${BaseGeneratorType.NEXT_APP}`, {
          stdio: 'inherit',
        });
      }

      if (options.withSentry) {
        execSync(`npx nx g sentry --directory=${appRoot}`, {
          stdio: 'inherit',
        });
      }

      execSync('npx nx g lib-tags --skipRepoCheck', { stdio: 'inherit' });
      execSync(
        isOxlint
          ? 'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .'
          : 'npx eslint ./ --fix',
        { stdio: 'inherit' },
      );
    });
  };
}

export default nextAppGenerator;
