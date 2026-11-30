import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  addProjectConfiguration,
  generateFiles,
  output,
  OverwriteStrategy,
  ProjectConfiguration,
  readJson,
  TargetConfiguration,
  Tree,
  updateProjectConfiguration,
} from '@nx/devkit';
import { addEslintRulesOverride } from '../../utils';
import { configExtensions, getTestTarget, TestSuite } from './workspace';

const templates = path.join(__dirname, 'files');

type SuiteOptions = {
  root: string;
  projectName: string;
  project?: ProjectConfiguration;
  inferredTargets?: ProjectConfiguration['targets'];
} & (
  { suite: 'unit' } | { suite: 'browser'; globalStyles: string } | { suite: 'e2e'; directory: string; appName: string }
);

export function findTestConfig(tree: Tree, root: string, suite: TestSuite, ignore?: string): string | undefined {
  const runners =
    suite === 'e2e'
      ? ['playwright.config', 'cypress.config']
      : ['vitest.config', 'vite.config', 'jest.config', 'vitest.workspace'];
  const legacy = suite === 'e2e' ? 'cypress.json' : 'jest.config.json';

  return [...runners.flatMap((runner) => configExtensions.map((ext) => `${runner}.${ext}`)), legacy]
    .map((file) => `${root}/${file}`)
    .find((file) => file !== ignore && tree.exists(file));
}

function targetConflict(
  tree: Tree,
  root: string,
  name: string,
  target: string,
  project?: ProjectConfiguration,
): string | undefined {
  const packagePath = `${root}/package.json`;
  const pkg = tree.exists(packagePath)
    ? readJson<{ scripts?: Record<string, string>; nx?: { targets?: Record<string, TargetConfiguration> } }>(
        tree,
        packagePath,
      )
    : {};

  if (pkg.scripts?.[target]) {
    return `${packagePath} already defines the "${target}" script for ${name}.`;
  }

  const existing = project?.targets?.[target] ?? pkg.nx?.targets?.[target];

  if (existing && Object.keys(existing).some((key) => key !== 'cache')) {
    return `${root} already defines the Nx target ${name}:${target}.`;
  }
}

function templateFiles(directory: string, prefix = ''): Array<string> {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? templateFiles(path.join(directory, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name.replace(/\.template$/, '')}`],
    );
}

function keepFiles(tree: Tree, template: string, root: string, substitutions: Record<string, string>): Array<string> {
  const templateDir = path.join(templates, template);
  const files = templateFiles(templateDir).map((file) => `${root}/${file}`);
  const skipped = files.filter((file) => tree.exists(file));

  if (skipped.length < files.length) {
    generateFiles(tree, templateDir, root, substitutions, {
      overwriteStrategy: OverwriteStrategy.KeepExisting,
    });
  }

  return skipped;
}

function reportSkipped(suite: TestSuite, root: string, files: Array<string>): void {
  if (!files.length) {
    return;
  }

  output.log({
    title: `Keeping existing ${suite} test files in ${root}:`,
    bodyLines: [...files].sort(),
  });
}

export function warnTestConflict(suite: TestSuite, projectName: string, message: string): void {
  output.warn({ title: `Skipping ${suite} tests for ${projectName}: ${message}` });
}

function conflict(suite: TestSuite, projectName: string, message: string): false {
  warnTestConflict(suite, projectName, message);

  return false;
}

export function scaffoldTestSuite(tree: Tree, options: SuiteOptions): boolean {
  const { suite, root, projectName, project, inferredTargets } = options;
  const config = `${root}/${suite === 'e2e' ? 'playwright.config.mts' : 'vite.config.mts'}`;
  const hasConfig = tree.exists(config);

  if (tree.exists(`${root}/tests`) && tree.isFile(`${root}/tests`)) {
    return conflict(suite, projectName, `the file ${root}/tests prevents creating the tests directory.`);
  }

  const existingConfig = findTestConfig(tree, root, suite, config);

  if (existingConfig) {
    return conflict(suite, projectName, `found existing config ${existingConfig}.`);
  }

  if (suite !== 'e2e' && !tree.exists(`${root}/tsconfig.json`) && !tree.exists(`${root}/tsconfig.lib.json`)) {
    return conflict(suite, projectName, `could not find ${root}/tsconfig.json or ${root}/tsconfig.lib.json.`);
  }

  const target = getTestTarget(tree, suite, config);

  if (!target) {
    return conflict(suite, projectName, `nx.json disables or excludes the test target for ${config}.`);
  }

  const targetIssue = targetConflict(tree, root, projectName, target, project);

  if (targetIssue) {
    return conflict(suite, projectName, targetIssue);
  }

  if (!hasConfig && inferredTargets?.[target] && !project?.targets?.[target]) {
    return conflict(suite, projectName, `${root} already has an inferred Nx target ${projectName}:${target}.`);
  }

  const uncachedTargets = suite === 'unit' ? {} : { [target]: { cache: false } };

  if (suite === 'e2e' && !project) {
    addProjectConfiguration(tree, projectName, {
      root,
      sourceRoot: `${root}/tests`,
      projectType: 'application',
      implicitDependencies: [options.appName],
      tags: [`app:${options.directory}`, 'type:app'],
      targets: uncachedTargets,
    });
  } else if (suite !== 'unit' && project && project.targets?.[target]?.cache !== false) {
    updateProjectConfiguration(tree, projectName, {
      ...project,
      targets: { ...project.targets, ...uncachedTargets },
    });
  }

  const substitutions = {
    projectName: JSON.stringify(projectName),
    ...(suite === 'e2e' && {
      directory: options.directory,
      appName: JSON.stringify(options.appName),
    }),
    ...(suite === 'browser' && {
      globalStyles: path.posix.relative(`${root}/tests`, options.globalStyles).replace(/\.scss$/, ''),
    }),
    workspacePath: path.posix.relative(root, '.'),
    extendsConfig: tree.exists(`${root}/tsconfig.lib.json`) ? 'tsconfig.lib.json' : 'tsconfig.json',
  };

  const skipped = [
    ...keepFiles(tree, suite, root, substitutions),
    ...keepFiles(tree, `${suite}-example`, root, substitutions),
  ];

  reportSkipped(suite, root, skipped);
  addEslintRulesOverride(tree, {
    configPath: `${root}/eslint.config.cjs`,
    files: ['tests/**/*.{ts,tsx}'],
    rules: { 'react-native/no-raw-text': 'off' },
  });

  return true;
}
