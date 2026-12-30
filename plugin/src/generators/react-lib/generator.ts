import { execSync } from 'node:child_process';
import * as path from 'node:path';
import { formatFiles, generateFiles, GeneratorCallback, getProjects, Tree } from '@nx/devkit';
import { isEqual } from 'lodash';
import { Node, Project, SyntaxKind } from 'ts-morph';
import { scaffoldTestSuite } from '../../shared/generators/next-tests/suites';
import { configureTestWorkspace } from '../../shared/generators/next-tests/workspace';
import {
  addNxScopeTag,
  constants,
  formatName,
  isNextApp,
  isOxlintWorkspace,
  LibraryType,
  normalizeLibPath,
  removeAssetTypings,
  removeEmptyInclude,
  removeInheritedCompilerOptions,
  removeJsPatterns,
  removeJsxOption,
  removeMissingJestConfigExcludes,
  resolveBooleanOption,
  resolveLibraryOptions,
  runWithMinReleaseAgeDisabled,
} from '../../shared/utils';
import { ReactLibGeneratorSchema } from './schema';

function isEslintEntryWithoutRules(entry: Node): boolean {
  const object = entry.asKind(SyntaxKind.ObjectLiteralExpression);

  if (!object) {
    return false;
  }

  const propertyNames = object
    .getProperties()
    .map((property) => property.asKind(SyntaxKind.PropertyAssignment)?.getName());

  const rules = object
    .getProperty('rules')
    ?.asKind(SyntaxKind.PropertyAssignment)
    ?.getInitializer()
    ?.asKind(SyntaxKind.ObjectLiteralExpression);

  return isEqual(propertyNames.sort(), ['files', 'rules']) && rules?.getProperties().length === 0;
}

function removeEslintEntriesWithoutRules(tree: Tree, configPath: string): void {
  const project = new Project({ useInMemoryFileSystem: true });
  const file = project.createSourceFile('eslint.config.js', tree.read(configPath, 'utf-8') ?? '');
  const entries = file
    .getDescendantsOfKind(SyntaxKind.BinaryExpression)
    .find((expression) => expression.getLeft().getText() === 'module.exports')
    ?.getRight()
    .asKind(SyntaxKind.ArrayLiteralExpression);

  entries
    ?.getElements()
    .filter(isEslintEntryWithoutRules)
    .forEach((entry) => entries.removeElement(entry));

  tree.write(configPath, file.getFullText());
}

function removeEmptyBabelPlugins(tree: Tree, configPath: string): void {
  const config = JSON.parse(tree.read(configPath, 'utf-8') ?? '{}');

  if (Array.isArray(config.plugins) && config.plugins.length === 0) {
    delete config.plugins;
    tree.write(configPath, `${JSON.stringify(config, null, 2)}\n`);
  }
}

function removeEmptyTargets(tree: Tree, configPath: string): void {
  const config = JSON.parse(tree.read(configPath, 'utf-8') ?? '{}');

  if (isEqual(config.targets, {})) {
    delete config.targets;
    delete config['// targets'];
    tree.write(configPath, `${JSON.stringify(config, null, 2)}\n`);
  }
}

function removeEmptyConfigEntries(tree: Tree, libPath: string): void {
  const eslintConfigPath = `${libPath}/eslint.config.cjs`;
  const babelConfigPath = `${libPath}/.babelrc`;
  const projectConfigPath = `${libPath}/project.json`;

  if (tree.exists(eslintConfigPath)) {
    removeEslintEntriesWithoutRules(tree, eslintConfigPath);
  }

  if (tree.exists(babelConfigPath)) {
    removeEmptyBabelPlugins(tree, babelConfigPath);
  }

  if (tree.exists(projectConfigPath)) {
    removeEmptyTargets(tree, projectConfigPath);
  }
}

function removeUiOptions(
  tree: Tree,
  libPath: string,
  { type, withComponent }: Pick<ReactLibGeneratorSchema, 'type' | 'withComponent'>,
): void {
  if (type !== LibraryType.DATA_ACCESS && type !== LibraryType.UTILS) {
    return;
  }

  removeAssetTypings(tree, `${libPath}/tsconfig.lib.json`);

  if (!withComponent) {
    removeJsxOption(tree, `${libPath}/tsconfig.json`);
  }
}

async function generateReactLib(
  tree: Tree,
  options: ReactLibGeneratorSchema,
  forMantine: boolean,
): Promise<GeneratorCallback | undefined> {
  await resolveLibraryOptions(tree, options);

  const isSharedLib = options.app === constants.sharedValue;

  if (options.type === LibraryType.FEATURES || options.type === LibraryType.UI) {
    options.withComponent = await resolveBooleanOption(options.withComponent, 'Generate component inside lib folder?');
  }

  const scopeTag = options.scope || constants.sharedValue;
  const tags = [`app:${options.app}`, `scope:${scopeTag}`, `type:${options.type}`];

  const libName = normalizeLibPath(`${options.app}/${options.scope}/${options.type}/${options.name}`);
  const libPath = `libs/${libName}`;
  const linter = isOxlintWorkspace(tree) ? 'none' : 'eslint';
  const command = `npx nx g @nx/react:library --skipPackageJson --unitTestRunner=none --tags="${tags.join(', ')}" --name=${libName} ${libPath} --linter=${linter} --component=false --bundler=none --style=scss`;

  execSync(options.dryRun ? `${command} --dry-run` : command, { stdio: 'inherit' });

  if (options.dryRun) {
    return;
  }

  removeEmptyConfigEntries(tree, libPath);

  const substitutions = {
    ...options,
    libName,
    name: formatName(options.name, true),
  };

  removeJsPatterns(tree, libPath);
  removeInheritedCompilerOptions(tree, `${libPath}/tsconfig.json`);
  removeEmptyInclude(tree, `${libPath}/tsconfig.json`);
  removeMissingJestConfigExcludes(tree, `${libPath}/tsconfig.lib.json`);

  removeUiOptions(tree, libPath, options);

  generateFiles(tree, path.join(__dirname, 'files/base'), libPath, substitutions);

  if (options.withComponent) {
    generateFiles(tree, path.join(__dirname, 'files/component'), libPath, substitutions);
  }

  addNxScopeTag(tree, scopeTag);

  let install: GeneratorCallback | undefined;

  if (!forMantine && !isSharedLib && isNextApp(tree, `apps/${options.app}`)) {
    const project = getProjects(tree).get(libName);

    if (scaffoldTestSuite(tree, { suite: 'unit', root: libPath, projectName: libName, project })) {
      install = configureTestWorkspace(tree, ['unit']);
    }
  }

  await formatFiles(tree);

  return install && (() => runWithMinReleaseAgeDisabled(install));
}

export function reactLibGenerator(
  tree: Tree,
  options: ReactLibGeneratorSchema,
): Promise<GeneratorCallback | undefined> {
  return generateReactLib(tree, options, false);
}

export async function generateMantineUiKit(tree: Tree, directory: string): Promise<void> {
  await generateReactLib(
    tree,
    { app: directory, scope: 'shared', type: 'ui', name: 'ui-kit', withComponent: false },
    true,
  );
}

export default reactLibGenerator;
