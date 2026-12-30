import { GeneratorCallback, Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { moveGenerator } from '@nx/workspace';
import { getLibraryDetailsByNameMock, askQuestionMock, getImportPathPrefixMock } from '../../shared/tests-utils';
import { libRenameGenerator } from './generator';

jest.mock('@nx/workspace', () => ({ moveGenerator: jest.fn() }));

jest.mock('../../shared/utils/cli-utils', () => ({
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
    const task = jest.fn();
    jest.mocked(moveGenerator).mockResolvedValueOnce(task);
    const post = await libRenameGenerator(tree, {
      currentLibName: libraryDetails.name,
      newLibName,
    });

    expect(moveGenerator).toHaveBeenCalledWith(tree, {
      projectName: libraryDetails.name,
      newProjectName: newProjectName + newLibName,
      destination: destination + newLibName,
      importPath: importPath + newLibName,
      updateImportPath: true,
    });
    expect(post).toBe(task);
    expect(askQuestionMock).not.toHaveBeenCalled();
  });

  it('returns undefined when the move has no install task', async () => {
    jest.mocked(moveGenerator).mockResolvedValueOnce(undefined as unknown as GeneratorCallback);

    const post = await libRenameGenerator(tree, {
      currentLibName: libraryDetails.name,
      newLibName,
    });

    expect(post).toBeUndefined();
  });

  it('prompts for newLibName if not provided', async () => {
    askQuestionMock.mockResolvedValue(newLibName);

    await libRenameGenerator(tree, {
      currentLibName: libraryDetails.name,
    });

    expect(askQuestionMock).toHaveBeenCalledWith('Enter a new library name: ', libraryDetails.name);
    expect(moveGenerator).toHaveBeenCalledWith(tree, {
      projectName: libraryDetails.name,
      newProjectName: newProjectName + newLibName,
      destination: destination + newLibName,
      importPath: importPath + newLibName,
      updateImportPath: true,
    });
  });
});
