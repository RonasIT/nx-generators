/// <reference types="jest" />
import * as child_process from 'node:child_process';
import * as fs from 'node:fs';
import * as devkit from '@nx/devkit';
import * as cliUtils from '../utils/cli-utils';
import * as configUtils from '../utils/config-utils';
import * as nxUtils from '../utils/nx-utils';
import { mockGenerateFiles } from './utils';

// Mock child_process.execSync globally
jest.mock('node:child_process', () => ({
  ...jest.requireActual('node:child_process'),
  execSync: jest.fn(),
}));

// Mock fs methods commonly used
jest.mock('node:fs', () => {
  const actualFs = jest.requireActual('node:fs');

  return {
    ...actualFs,
    existsSync: jest.fn(),
    readdirSync: actualFs.readdirSync,
    readFileSync: actualFs.readFileSync,
  };
});

// Mock @nx/devkit utilities commonly used in generators
jest.mock('@nx/devkit', () => ({
  readJson: jest.fn(),
  writeJson: jest.fn(),
  updateJson: jest.fn((tree, path, updater) => {
    const { readJson, writeJson } = jest.requireMock('@nx/devkit');
    writeJson(tree, path, updater(readJson(tree, path)));
  }),
  readNxJson: jest.fn(),
  updateNxJson: jest.fn(),
  generateFiles: jest.fn((tree, src, dest, vars) => {
    mockGenerateFiles(tree, src, dest, vars);
  }),
  formatFiles: jest.fn(),
  addDependenciesToPackageJson: jest.fn(),
  addProjectConfiguration: jest.fn(),
  removeDependenciesFromPackageJson: jest.fn(),
  installPackagesTask: jest.fn(),
  readProjectConfiguration: jest.fn(),
  updateProjectConfiguration: jest.fn(),
  getProjects: jest.fn(),
  names: require(require.resolve('@nx/devkit/package.json').replace(/package\.json$/, 'dist/src/utils/names.js')).names,
  output: {
    log: jest.fn(),
    warn: jest.fn(),
    bold: (text: string) => text,
  },
  Tree: jest.fn(),
}));

// Mock enquirer AutoComplete used in some generators
jest.mock('enquirer', () => ({
  Confirm: jest.fn().mockReturnValue({
    run: jest.fn().mockResolvedValue(true), // simulate user confirmed "yes"
  }),
  AutoComplete: jest.fn().mockReturnValue({
    run: jest.fn().mockResolvedValue('libs/shared/ui'),
  }),
}));

// Mock cli-utils common functions partially
jest.mock('../utils/cli-utils', () => {
  const actualUtils = jest.requireActual('../utils/cli-utils');

  return {
    ...actualUtils,
    confirm: jest.fn(() => Promise.resolve(true)),
    askQuestion: jest.fn(),
    getLibraryDetailsByName: jest.fn(),
  };
});

// Mock config-utils common functions partially
jest.mock('../utils/config-utils', () => {
  const actualUtils = jest.requireActual('../utils/config-utils');

  return {
    ...actualUtils,
    getImportPathPrefix: jest.fn(() => '@proj'),
  };
});

jest.mock('../utils/get-app-framework-name', () => ({
  ...jest.requireActual('../utils/get-app-framework-name'),
  getAppFrameworkName: jest.fn(),
}));

export const installPackagesTaskMock = jest.mocked(devkit.installPackagesTask);
export const execSyncMock = jest.mocked(child_process.execSync);
export const nxAddCommandMock = jest.mocked(nxUtils.runNxAddCommand);

export const existsSyncMock = jest.mocked(fs.existsSync);
export const generateFilesMock = jest.mocked(devkit.generateFiles);
export const formatFilesMock = jest.mocked(devkit.formatFiles);
export const outputLogMock = jest.mocked(devkit.output.log);
export const addDependenciesMock = jest.mocked(devkit.addDependenciesToPackageJson);
export const readJsonMock = jest.mocked(devkit.readJson);
export const writeJsonMock = jest.mocked(devkit.writeJson);
export const readProjectConfigurationMock = jest.mocked(devkit.readProjectConfiguration);
export const getProjectsMock = jest.mocked(devkit.getProjects);
export const confirmMock = jest.mocked(cliUtils.confirm);
export const askQuestionMock = jest.mocked(cliUtils.askQuestion);
export const getLibraryDetailsByNameMock = jest.mocked(cliUtils.getLibraryDetailsByName);
export const getImportPathPrefixMock = jest.mocked(configUtils.getImportPathPrefix);
