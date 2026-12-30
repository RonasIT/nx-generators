import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { removeGenerator } from '@nx/workspace';
import { askQuestion, selectProject } from '../../shared/utils';
import { libRemoveGenerator } from './generator';

jest.mock('@nx/workspace', () => ({ removeGenerator: jest.fn() }));

jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  askQuestion: jest.fn(),
  selectProject: jest.fn(),
}));

const libName = 'my-lib';
const libPath = `libs/${libName}`;

describe('libRemoveGenerator', () => {
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    // Add a dummy library project to the workspace
    tree.write(
      'workspace.json',
      JSON.stringify(
        {
          version: 2,
          projects: {
            [libName]: {
              root: `libs/${libName}`,
              sourceRoot: `libs/${libName}/src`,
              projectType: 'library',
              targets: {},
            },
          },
        },
        null,
        2,
      ),
    );
  });

  it('removes the provided library if user confirms', async () => {
    jest.mocked(askQuestion).mockResolvedValue('y');

    await libRemoveGenerator(tree, { libName });

    expect(askQuestion).toHaveBeenCalledWith(`Are you sure you want to remove ${libName}? (y/n)`);
    expect(removeGenerator).toHaveBeenCalledWith(tree, { projectName: libName, forceRemove: false, skipFormat: false });
  });

  it('prompts for library name if not provided and removes it after confirmation', async () => {
    jest.mocked(selectProject).mockResolvedValue({ name: libName, path: libPath });
    jest.mocked(askQuestion).mockResolvedValue('yes');

    await libRemoveGenerator(tree, {});

    expect(selectProject).toHaveBeenCalledWith(tree, 'library', 'Select the library to remove: ');
    expect(removeGenerator).toHaveBeenCalledWith(tree, { projectName: libName, forceRemove: false, skipFormat: false });
  });

  it('keeps the library if user declines', async () => {
    jest.mocked(selectProject).mockResolvedValue({ name: libName, path: libPath });
    jest.mocked(askQuestion).mockResolvedValue('n');

    await libRemoveGenerator(tree, {});

    expect(removeGenerator).not.toHaveBeenCalled();
  });

  it('throws an error if no library is selected or provided', async () => {
    jest.mocked(selectProject).mockResolvedValue({ name: '', path: libPath });

    await expect(libRemoveGenerator(tree, {})).rejects.toThrow('No library found!');
  });
});
