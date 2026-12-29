import { execSync } from 'node:child_process';
import { Tree, getProjects, ProjectConfiguration, formatFiles, output } from '@nx/devkit';
import { noop } from 'lodash';
import { confirm, isInteractive, verifyConstraintsConfig } from '../../shared/utils';
import { LibTagsContext } from './interfaces';
import { LibTagsGeneratorSchema } from './schema';
import { checkApplicationTags, checkLibraryTags } from './utils';

const context: LibTagsContext = {
  log: console.log,
};

export async function libTagsGenerator(tree: Tree, options: LibTagsGeneratorSchema): Promise<void> {
  const hasUnstagedChanges = !options.skipRepoCheck && execSync('git status -s').toString('utf8');

  if (hasUnstagedChanges) {
    if (!isInteractive()) {
      throw new Error(
        'You have unstaged changes. Commit or stash them, or pass --skipRepoCheck to continue in non-interactive mode.',
      );
    }

    const shouldContinue = await confirm('You have unstaged changes. Are you sure you want to continue?');

    if (!shouldContinue) {
      return;
    }
  }

  if (options.silent) {
    context.log = noop;
  }

  output.log({ title: output.bold('Checking Nx module boundaries constraints...') });
  verifyConstraintsConfig(tree);

  // #2 Check project tags
  output.log({ title: output.bold('Checking projects tags...') });

  const projects = getProjects(tree);
  const applications: Array<ProjectConfiguration> = [];
  const libraries: Array<ProjectConfiguration> = [];

  projects.forEach((project) => {
    if (project.projectType === 'application') {
      applications.push(project);
    }

    if (project.projectType === 'library' && project.root.startsWith('libs')) {
      libraries.push(project);
    }
  });

  for (const application of applications) {
    checkApplicationTags(application, tree, context);
  }

  for (const library of libraries) {
    checkLibraryTags(library, tree, context);
  }

  await formatFiles(tree);
}

export default libTagsGenerator;
