import * as fs from 'node:fs';
import * as path from 'node:path';
import { getProjects, ProjectType, Tree } from '@nx/devkit';
import { compact } from 'lodash';
import { constants } from './constants';

export const isInteractive = (): boolean =>
  process.env.NX_INTERACTIVE === 'true' && !!process.stdout.isTTY && !(process.env.CI && process.env.CI !== 'false');

export const askQuestion = async (question: string, defaultAnswer?: string): Promise<string> => {
  if (!isInteractive()) {
    throw new Error(`Cannot prompt for input in non-interactive mode: ${question}`);
  }

  const { Input } = require('enquirer');
  const prompt = new Input({
    message: question,
    initial: defaultAnswer,
  });

  return await prompt.run();
};

export const confirm = async (confirmationMessage: string): Promise<boolean> => {
  if (!isInteractive()) {
    throw new Error(`Cannot prompt for confirmation in non-interactive mode: ${confirmationMessage}`);
  }

  const { Confirm } = require('enquirer');

  const prompt = new Confirm({
    name: 'question',
    message: confirmationMessage,
  });

  return await prompt.run();
};

export const resolveBooleanOption = async (value: boolean | undefined, message: string): Promise<boolean> => {
  if (typeof value === 'boolean') {
    return value;
  }

  return isInteractive() ? await confirm(message) : false;
};

interface ResolveChoiceOptions {
  name?: string;
  message: string;
  choices: Array<string>;
  optionName: string;
  limit?: number;
}

const normalizeChoice = (choice: string): string => choice.replace(/^\.\//, '').replace(/\/+$/, '');

export const resolveChoice = async (
  selected: string | undefined,
  { name = 'selection', message, choices, optionName, limit = 10 }: ResolveChoiceOptions,
): Promise<string> => {
  if (selected !== undefined) {
    const normalizedSelected = normalizeChoice(selected);
    const matchingChoice = choices.find((choice) => normalizeChoice(choice) === normalizedSelected);

    if (!matchingChoice) {
      const availableOptions = choices.length ? ` Available options: ${choices.join(', ')}` : '';

      throw new Error(`Invalid value "${selected}" for --${optionName}.${availableOptions}`);
    }

    return matchingChoice;
  }

  if (!choices.length) {
    throw new Error(`No options available for --${optionName}.`);
  }

  if (choices.length === 1) {
    return choices[0];
  }

  if (!isInteractive()) {
    throw new Error(
      `Missing required option --${optionName} in non-interactive mode. Available options: ${choices.join(', ')}`,
    );
  }

  const { AutoComplete } = require('enquirer');

  return await new AutoComplete({
    name,
    message,
    limit,
    choices,
  }).run();
};

export const LibraryType = {
  UI: 'ui',
  DATA_ACCESS: 'data-access',
  FEATURES: 'features',
  UTILS: 'utils',
} as const;

export type LibraryType = (typeof LibraryType)[keyof typeof LibraryType];

const parseLibsPaths = (tree: Tree): Record<string, Array<string>> => {
  const tsconfigPath = fs.existsSync(path.join(tree.root, 'tsconfig.base.json'))
    ? path.join(tree.root, 'tsconfig.base.json')
    : path.join(tree.root, 'tsconfig.json');

  const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf8'));

  return tsconfig.compilerOptions.paths;
};

export const getNxLibsPaths = (tree: Tree, types: Array<LibraryType>): Array<string> => {
  const libs = parseLibsPaths(tree);

  return Object.values(libs)
    .map((value) => value[0])
    .filter((value) => value.endsWith('/index.ts'))
    .map((value) => value.replace('/index.ts', ''))
    .filter((value) => types.some((type) => value.includes(type)));
};

export const searchNxLibsPaths = (
  paths: Array<string>,
  input: string,
  method: 'includes' | 'startsWith' | 'endsWith' = 'includes',
): Array<string> => {
  return paths.filter((libPath) => libPath[method](input));
};

export const searchAliasPath = (tree: Tree, input: string): string | undefined => {
  const libs = parseLibsPaths(tree);

  return Object.keys(libs).find((key) => libs[key][0].includes(input));
};

export const updateFileContent = (filePath: string, updater: (fileContent: string) => string, tree: Tree): void => {
  const fileContent = tree.read(filePath, 'utf-8');

  tree.write(filePath, updater(fileContent || ''));
};

export const appendFileContent = (filePath: string, endContent: string, tree: Tree): void => {
  updateFileContent(filePath, (fileContent) => fileContent + endContent, tree);
};

export const getProjectsDetails = (tree: Tree, projectType: ProjectType): Array<{ name: string; path: string }> =>
  Array.from(getProjects(tree))
    .filter(([_, project]) => project.projectType === projectType)
    .map(([name, project]) => ({ name, path: project.root }));

export const selectProject = async (
  tree: Tree,
  projectType: ProjectType,
  message: string,
  optionName: string,
  applicationsOnly: boolean = false,
): Promise<{ name: string; path: string }> => {
  const projects = getProjectsDetails(tree, projectType);

  if (!projects.length) {
    throw new Error(`No projects of type ${projectType} found.`);
  }

  const records = compact([
    ...projects,
    projectType === 'application' &&
      !applicationsOnly && {
        name: constants.sharedValue,
        path: constants.sharedValue,
      },
  ]).map((project) => {
    const value = {
      ...project,
      name: projectType === 'application' ? project.path.replace('apps/', '') : project.name,
    };

    return {
      name: `${project.name} (${project.path})`,
      optionValue: projectType === 'application' && applicationsOnly ? project.path : value.name,
      value,
    };
  });

  if (!isInteractive()) {
    if (records.length === 1) {
      return records[0].value;
    }

    const availableProjects = records.map((record) => record.optionValue).join(', ');
    const projectTypePlural = projectType === 'library' ? 'libraries' : 'applications';

    throw new Error(
      `Multiple ${projectTypePlural} found: ${availableProjects}. ` +
        `Specify one with --${optionName} when running in non-interactive mode.`,
    );
  }

  const { AutoComplete } = require('enquirer');

  const selectedProjectName = await new AutoComplete({
    name: 'project',
    message,
    limit: 10,
    choices: records.map((record) => record.name),
  }).run();

  const selectedProject = records.find((record) => record.name === selectedProjectName)?.value;

  if (!selectedProject) {
    throw new Error(`Project ${selectedProjectName} not found.`);
  }

  return selectedProject;
};

export const getLibraryDetailsByName = async (
  tree: Tree,
  libraryName: string | undefined,
  optionName: string,
): Promise<{ name: string; path: string }> => {
  if (!libraryName) {
    return await selectProject(tree, 'library', 'Select the library: ', optionName);
  }

  const library = getProjectsDetails(tree, 'library').find(({ name }) => name === libraryName);

  if (!library) {
    throw new Error(`Library ${libraryName} not found`);
  }

  return library;
};

export const resolveLibraryOptions = async (
  tree: Tree,
  options: {
    app?: string;
    scope?: string;
  },
): Promise<void> => {
  options.app ||= (await selectProject(tree, 'application', 'Select the application: ', 'app')).name;

  if (options.app === constants.sharedValue) {
    options.scope ||= '';
  } else if (!options.scope) {
    if (!isInteractive()) {
      throw new Error(
        `Missing required option --scope in non-interactive mode for a non-shared library. ` +
          `Specify a scope or use --app=${constants.sharedValue}.`,
      );
    }

    options.scope = await askQuestion(`Enter the scope (e.g: profile) or '${constants.sharedValue}': `);
  }
};
