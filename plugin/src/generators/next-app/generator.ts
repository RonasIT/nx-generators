import { execSync } from 'node:child_process';
import * as path from 'node:path';
import {
  GeneratorCallback,
  addDependenciesToPackageJson,
  formatFiles,
  generateFiles,
  runTasksInSerial,
  Tree,
  updateJson,
} from '@nx/devkit';
import { dependencies, devDependencies } from '../../shared/dependencies';
import { BaseGeneratorType } from '../../shared/enums';
import {
  runApiClientGenerator,
  runAuthGenerator,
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
  createInstallPackagesTask,
  ensureNxPackage,
} from '../../shared/utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { nextTestsGenerator } from '../next-tests/generator';
import { runNuqsGenerator } from '../nuqs';
import { sentryGenerator } from '../sentry/generator';
import { NextAppGeneratorSchema } from './schema';

export async function nextAppGenerator(tree: Tree, options: NextAppGeneratorSchema): Promise<GeneratorCallback> {
  options.withStore ??= false;
  options.withFormUtils ??= false;
  options.withSentry ??= false;
  options.withNuqs ??= false;
  options.withMantine ??= false;

  const shouldGenerateApiClientLib =
    options.withStore && (options.withApiClient ?? (await confirm('Do you want to create api client lib?')));
  const shouldGenerateAuthLibs =
    shouldGenerateApiClientLib && (options.withAuth ?? (await confirm('Do you want to create auth lib?')));

  const appRoot = `apps/${options.directory}`;
  const i18nRoot = `i18n/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;
  const tags = [`app:${options.directory}`, 'type:app'];
  const sharedTranslationsKey = `${options.directory}-shared`;
  const isOxlint = isOxlintWorkspace(tree);

  const tasks: Array<GeneratorCallback> = [];

  if (!tree.exists(appRoot)) {
    const { applicationGenerator } = await ensureNxPackage<typeof import('@nx/next')>('@nx/next');
    tasks.push(
      await applicationGenerator(tree, {
        directory: appRoot,
        tags: tags.join(', '),
        linter: 'none',
        unitTestRunner: 'none',
        e2eTestRunner: 'none',
        skipFormat: true,
        js: false,
        appDir: true,
        style: 'scss',
        src: false,
        swc: true,
      }),
    );
  }

  addGitignoreEntries(tree, ['next-env.d.ts']);

  tasks.push(await runI18nNextGenerator(tree, options));
  tasks.push(await runNavigationUtilsGenerator(tree, { skipFormat: true, appDirectory: options.directory }));

  if (options.withStore) {
    tasks.push(
      await runStoreGenerator(tree, { ...options, skipFormat: true, baseGeneratorType: BaseGeneratorType.NEXT_APP }),
    );
  }

  if (shouldGenerateApiClientLib) {
    tasks.push(await runApiClientGenerator(tree, { ...options, type: BaseGeneratorType.NEXT_APP }));
  }

  if (options.withFormUtils) {
    tasks.push(await runFormUtilsGenerator(tree, options));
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
  const nextTypesInclude = '.next/types/**/*.ts';

  updateJson(tree, appTsconfigPath, (appTsconfigJson) => {
    if (!appTsconfigJson.include.includes(nextTypesInclude)) {
      appTsconfigJson.include.push(nextTypesInclude);
    }

    delete appTsconfigJson.compilerOptions?.paths;
    delete appTsconfigJson.compilerOptions?.rootDir;
    delete appTsconfigJson.compilerOptions?.forceConsistentCasingInFileNames;

    return appTsconfigJson;
  });
  removeInheritedCompilerOptions(tree, appTsconfigPath);
  removeMissingJestConfigExcludes(tree, appTsconfigPath);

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

  if (shouldGenerateAuthLibs) {
    tasks.push(
      await runAuthGenerator(tree, {
        skipFormat: true,
        directory: options.directory,
        type: BaseGeneratorType.NEXT_APP,
      }),
    );
  }

  if (options.withNuqs) {
    tasks.push(await runNuqsGenerator(tree, { directory: options.directory, skipFormat: true }));
  }

  if (options.withMantine) {
    tasks.push(
      await runMantineGenerator(tree, { directory: options.directory, withFormComponents: options.withFormUtils }),
    );
  }

  addNxAppTag(tree, options.directory);
  addEslintRulesOverride(tree, {
    files: [`${appRoot}/**/*.{ts,tsx}`, `libs/${options.directory}/**/*.{ts,tsx}`],
    rules: { 'react-native/no-raw-text': 'off' },
  });
  generateFiles(tree, path.join(__dirname, 'i18n'), i18nRoot, {
    ...options,
    formatName,
  });

  // Add dependencies
  const appDevDependencies: Record<string, string> = { ...devDependencies['next-app'] };

  if (isOxlint) {
    delete appDevDependencies['eslint-config-next'];
  }

  addDependenciesToPackageJson(tree, dependencies['next-app'], appDevDependencies);

  const nextTestsTask = await nextTestsGenerator(tree, { skipFormat: true, directory: options.directory });

  if (nextTestsTask) {
    tasks.push(nextTestsTask);
  }

  removeDefaultPluginOptions(tree);

  if (options.withSentry) {
    tasks.push(await sentryGenerator(tree, { directory: appRoot, skipFormat: true }));
  }

  await libTagsGenerator(tree, { skipRepoCheck: true, skipFormat: true });
  await formatFiles(tree);

  return runTasksInSerial(createInstallPackagesTask(tree), ...tasks, () => {
    execSync(
      isOxlint
        ? 'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .'
        : 'npx eslint ./ --fix',
      { stdio: 'inherit' },
    );
  });
}

export default nextAppGenerator;
