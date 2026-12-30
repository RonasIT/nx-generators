import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import {
  addDependenciesToPackageJson,
  GeneratorCallback,
  installPackagesTask,
  readJson,
  readNxJson,
  removeDependenciesFromPackageJson,
  runTasksInSerial,
  Tree,
  updateJson,
  updateNxJson,
  visitNotIgnoredFiles,
  writeJson,
} from '@nx/devkit';
import { devDependencies, eslintDependencies } from '../../shared/dependencies';
import { oxlintConfigPath, runNxAddCommand } from '../../shared/utils';
import config from './config';

const graphCommand = 'nx graph --file=.nx/project-graph.json';
const obsoleteConfig =
  /^(?:eslint\.config\.[cm]?[jt]s|\.eslintrc(?:\.[cm]?js|\.json|\.ya?ml)?|\.eslint\.ronasit\.cjs|\.prettierrc(?:\.[cm]?[jt]s|\.json|\.ya?ml|\.toml)?|prettier\.config\.[cm]?[jt]s)$/;
const obsoleteExtensions = new Set(['dbaeumer.vscode-eslint', 'esbenp.prettier-vscode']);

function removeEslintTargets(targets: Record<string, any> = {}): void {
  for (const [name, target] of Object.entries(targets)) {
    if (target.executor?.startsWith('@nx/eslint:')) {
      delete targets[name];
    }
  }
}

export function oxlintGenerator(tree: Tree): GeneratorCallback {
  runNxAddCommand('@nx/oxlint');
  tree.delete('.oxlintrc.json');

  visitNotIgnoredFiles(tree, '.', (file) => {
    const basename = path.posix.basename(file);

    if (obsoleteConfig.test(basename)) {
      tree.delete(file);
    } else if (['package.json', 'project.json'].includes(basename)) {
      const projectConfig = readJson(tree, file);
      const original = JSON.stringify(projectConfig);
      delete projectConfig.eslintConfig;
      delete projectConfig.prettier;
      removeEslintTargets(projectConfig.targets);
      removeEslintTargets(projectConfig.nx?.targets);

      if (JSON.stringify(projectConfig) !== original) {
        writeJson(tree, file, projectConfig);
      }
    }
  });

  updateJson(tree, 'package.json', (updatedPackage) => {
    updatedPackage.scripts = {
      ...updatedPackage.scripts,
      lint: `tsc && ${graphCommand} && oxlint .`,
      format: [
        'oxfmt --write .',
        'npm run lint -- --fix',
        ...(updatedPackage.scripts?.['lint:css'] ? ['npm run lint:css'] : []),
      ].join(' && '),
    };

    updatedPackage['lint-staged'] = config['lint-staged'];

    return updatedPackage;
  });

  const nxJson = readNxJson(tree) ?? {};
  nxJson.plugins =
    nxJson.plugins?.filter((plugin) => (typeof plugin === 'string' ? plugin : plugin.plugin) !== '@nx/eslint/plugin') ??
    [];

  for (const plugin of nxJson.plugins) {
    if (typeof plugin !== 'string' && plugin.plugin === '@nx/oxlint') {
      plugin.options = { ...(plugin.options as object), targetName: 'lint' };
    }
  }

  nxJson.targetDefaults ??= {};

  for (const name of Object.keys(nxJson.targetDefaults)) {
    if (name.startsWith('@nx/eslint:')) {
      delete nxJson.targetDefaults[name];
    }
  }

  nxJson.targetDefaults.lint = { cache: false };
  nxJson.targetDefaults['@nx/oxlint:lint'] = { cache: false };

  for (const generator of Object.values<Record<string, any>>(nxJson.generators ?? {})) {
    if (generator.linter === 'eslint') {
      generator.linter = 'none';
    }

    for (const defaults of Object.values<any>(generator)) {
      if (defaults?.linter === 'eslint') {
        defaults.linter = 'none';
      }
    }
  }

  updateNxJson(tree, nxJson);

  if (!tree.exists(oxlintConfigPath)) {
    const template = readFileSync(path.join(__dirname, `files/${oxlintConfigPath}.template`), 'utf-8');
    tree.write(oxlintConfigPath, template.replace(/\r\n/g, '\n'));
  }

  const extensionsPath = '.vscode/extensions.json';

  if (tree.exists(extensionsPath)) {
    const extensions = readJson(tree, extensionsPath);
    const recommendations = extensions.recommendations?.filter(
      (extension: string) => !obsoleteExtensions.has(extension.toLowerCase()),
    );

    if (recommendations && recommendations.length !== extensions.recommendations.length) {
      writeJson(tree, extensionsPath, { ...extensions, recommendations });
    }
  }

  const formatterDefaults = JSON.parse(readFileSync(path.join(__dirname, 'files/.oxfmtrc.json.template'), 'utf-8'));
  const formatterConfig = tree.exists('.oxfmtrc.json') ? readJson(tree, '.oxfmtrc.json') : {};
  writeJson(tree, '.oxfmtrc.json', {
    ...formatterDefaults,
    ...formatterConfig,
  });
  tree.delete('.prettierignore');

  const gitignore = tree.read('.gitignore', 'utf-8') ?? '';

  if (!gitignore.split(/\r?\n/).includes('.nx/project-graph.json')) {
    tree.write('.gitignore', `${gitignore.trimEnd()}\n.nx/project-graph.json\n`);
  }

  const preCommit = tree.read('.husky/pre-commit', 'utf-8');

  if (preCommit?.includes('lint-staged') && !preCommit.includes(graphCommand)) {
    tree.write('.husky/pre-commit', preCommit.replace(/(?:npx\s+)?lint-staged/, `${graphCommand} && lint-staged`));
  }

  const dependenciesToRemove = [
    '@nx/eslint',
    '@nx/eslint-plugin',
    'prettier',
    ...Object.values(eslintDependencies).flatMap((dependencies) => Object.keys(dependencies)),
  ];
  removeDependenciesFromPackageJson(tree, dependenciesToRemove, dependenciesToRemove);
  addDependenciesToPackageJson(tree, {}, devDependencies.oxlint);

  return runTasksInSerial(
    () => {
      installPackagesTask(tree);
    },
    () => {
      execSync('npx oxfmt --write .', { stdio: 'inherit', cwd: tree.root });
    },
  );
}

export default oxlintGenerator;
