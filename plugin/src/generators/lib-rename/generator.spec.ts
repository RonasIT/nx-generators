import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import {
  execSyncMock,
  getLibraryDetailsByNameMock,
  askQuestionMock,
  getImportPathPrefixMock,
} from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
import { libRenameGenerator } from './generator';

jest.mock('../../shared/utils/cli-utils', () => ({
  ...jest.requireActual('../../shared/utils/cli-utils'),
  getLibraryDetailsByName: jest.fn(),
  askQuestion: jest.fn(),
  getImportPathPrefix: jest.fn(() => 'libs'),
}));

describe('libRenameGenerator', () => {
  let tree: Tree;
  const libraryDetails = {
    name: 'old-lib',
    path: 'libs/app/scope/type/old-lib',
  };

  const newLibName = 'new-lib';
  const newProjectName = 'app-scope-type-';
  const destination = 'libs/app/scope/type/';
  const importPath = 'libs/app/scope/type/';

  beforeEach(() => {
    setEnvironment();
    tree = createTreeWithEmptyWorkspace();

    // Add dummy library project to workspace
    tree.write(
      'workspace.json',
      JSON.stringify(
        {
          version: 2,
          projects: {
            [libraryDetails.name]: {
              root: libraryDetails.path,
              sourceRoot: `${libraryDetails.path}/src`,
              projectType: 'library',
              targets: {},
            },
          },
        },
        null,
        2,
      ),
    );

    getImportPathPrefixMock.mockReturnValue('libs');
    getLibraryDetailsByNameMock.mockResolvedValue(libraryDetails);
  });

  it('renames using provided newLibName without prompting', async () => {
    await libRenameGenerator(tree, {
      currentLibName: libraryDetails.name,
      newLibName,
    });

    expect(execSyncMock).toHaveBeenCalledWith(
      expect.stringContaining(
        `--projectName=${libraryDetails.name} ` +
          `--newProjectName=${newProjectName}${newLibName} ` +
          `--destination=${destination}${newLibName} ` +
          `--importPath=${importPath}${newLibName}`,
      ),
      { stdio: 'inherit' },
    );
    expect(getLibraryDetailsByNameMock).toHaveBeenCalledWith(tree, libraryDetails.name, 'currentLibName');
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('prompts for newLibName if not provided', async () => {
    askQuestionMock.mockResolvedValue(newLibName);

    await libRenameGenerator(tree, {
      currentLibName: libraryDetails.name,
    });

    expect(askQuestionMock).toHaveBeenCalledWith('Enter a new library name: ', libraryDetails.name);
    expect(execSyncMock).toHaveBeenCalledWith(
      expect.stringContaining(
        `--projectName=${libraryDetails.name} ` +
          `--newProjectName=${newProjectName}${newLibName} ` +
          `--destination=${destination}${newLibName} ` +
          `--importPath=${importPath}${newLibName}`,
      ),
      { stdio: 'inherit' },
    );
  });

  it.each([
    ['when newLibName matches the current name', libraryDetails.name],
    ['when the default name is accepted', undefined],
  ])('does not invoke the move generator %s', async (_, providedName) => {
    if (providedName === undefined) {
      askQuestionMock.mockResolvedValue(libraryDetails.name);
    }

    await libRenameGenerator(tree, {
      currentLibName: libraryDetails.name,
      newLibName: providedName,
    });

    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it('fails with a descriptive error when newLibName is omitted in non-interactive mode', async () => {
    setEnvironment({ interactive: false });

    await expect(
      libRenameGenerator(tree, {
        currentLibName: libraryDetails.name,
      }),
    ).rejects.toThrow('Missing required option --newLibName in non-interactive mode.');

    expect(askQuestionMock).not.toHaveBeenCalled();
  });
});
