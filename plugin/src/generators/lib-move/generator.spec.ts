import { Tree, addProjectConfiguration } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { moveGenerator } from '@nx/workspace';
import { setEnvironment } from '../../shared/tests-utils/environment';
import { libTagsGenerator } from '../lib-tags/generator';
import { libMoveGenerator } from './generator';

jest.mock('enquirer', () => ({
  Input: jest.fn(),
  AutoComplete: jest.fn(),
}));

jest.mock('@nx/workspace', () => ({ moveGenerator: jest.fn() }));
jest.mock('../lib-tags/generator', () => ({ libTagsGenerator: jest.fn() }));

describe('libMoveGenerator', () => {
  let tree: Tree;

  const libraryDetails = {
    name: 'profile-shared-utils',
    path: 'libs/profile/shared/utils',
  };
  const selectedProject = { name: 'mobile', path: 'apps/mobile' };
  const answer = 'account';

  beforeEach(() => {
    setEnvironment();
    tree = createTreeWithEmptyWorkspace();
    addProjectConfiguration(tree, libraryDetails.name, {
      root: libraryDetails.path,
      projectType: 'library',
    });
    addProjectConfiguration(tree, selectedProject.name, {
      root: selectedProject.path,
      projectType: 'application',
    });

    const { AutoComplete, Input } = require('enquirer');

    jest.mocked(AutoComplete).mockReturnValue({
      run: jest.fn().mockResolvedValue(`${selectedProject.name} (${selectedProject.path})`),
    });
    jest.mocked(Input).mockReturnValue({ run: jest.fn().mockResolvedValue(answer) });
  });

  const runGenerator = (): ReturnType<typeof libMoveGenerator> =>
    libMoveGenerator(tree, { srcLibName: libraryDetails.name, type: 'ui' });

  it('moves the library to the path built from the options', async () => {
    await runGenerator();

    expect(moveGenerator).toHaveBeenCalledWith(tree, {
      projectName: libraryDetails.name,
      newProjectName: 'mobile-account-ui-account',
      destination: 'libs/mobile/account/ui/account',
      importPath: '@proj/mobile/account/ui/account',
      updateImportPath: true,
    });
  });

  it('checks the tags after the move', async () => {
    await runGenerator();

    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [moveOrder] = jest.mocked(moveGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(moveOrder).toBeLessThan(libTagsOrder);
  });

  it('returns the callback of the move', async () => {
    const install = jest.fn();
    jest.mocked(moveGenerator).mockResolvedValue(install);

    expect(await runGenerator()).toBe(install);
  });

  it('uses the source library name when name is omitted in non-interactive mode', async () => {
    setEnvironment({ interactive: false });

    await libMoveGenerator(tree, {
      srcLibName: libraryDetails.name,
      app: selectedProject.name,
      scope: answer,
      type: 'ui',
    });

    const { AutoComplete, Input } = require('enquirer');

    expect(AutoComplete).not.toHaveBeenCalled();
    expect(Input).not.toHaveBeenCalled();
    expect(moveGenerator).toHaveBeenCalledWith(
      tree,
      expect.objectContaining({
        destination: 'libs/mobile/account/ui/utils',
      }),
    );
  });

  it('requires scope in non-interactive mode for a non-shared library', async () => {
    setEnvironment({ interactive: false });

    await expect(
      libMoveGenerator(tree, {
        srcLibName: libraryDetails.name,
        app: selectedProject.name,
        type: 'ui',
      }),
    ).rejects.toThrow(
      'Missing required option --scope in non-interactive mode for a non-shared library. Specify a scope or use --app=shared.',
    );
  });

  it('asks for the application, scope, and name interactively when they are omitted', async () => {
    await runGenerator();

    const { AutoComplete, Input } = require('enquirer');

    expect(AutoComplete).toHaveBeenCalledWith({
      name: 'project',
      message: 'Select the application: ',
      limit: 10,
      choices: [`${selectedProject.name} (${selectedProject.path})`, 'shared (shared)'],
    });
    expect(Input).toHaveBeenCalledWith({
      message: "Enter the scope (e.g: profile) or 'shared': ",
      initial: undefined,
    });
    expect(Input).toHaveBeenCalledWith({
      message: 'If you want to rename the library, enter its new name. Otherwise just press Enter: ',
      initial: 'utils',
    });
  });
});
