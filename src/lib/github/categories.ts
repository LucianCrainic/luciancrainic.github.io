import type { GitHubApiRepository, RepositoryCategoryId } from '../../types/repository';

export const REPOSITORY_CATEGORIES: ReadonlyArray<{
  id: RepositoryCategoryId;
  label: string;
}> = [
  { id: 'testing-automation', label: 'Testing and Automation' },
  { id: 'high-performance-computing', label: 'High Performance Computing' },
  { id: 'artificial-intelligence', label: 'Artificial Intelligence' },
  { id: 'systems-networking', label: 'Systems and Networking' },
  { id: 'embedded-laboratory-systems', label: 'Embedded and Laboratory Systems' },
  { id: 'academic-work', label: 'Academic Work' },
  { id: 'developer-tools', label: 'Developer Tools' },
  { id: 'personal-projects', label: 'Personal Projects' },
  { id: 'archived-coursework', label: 'Archived Coursework' }
];

const includesAny = (text: string, terms: readonly string[]): boolean =>
  terms.some((term) => text.includes(term));

export const categorizeRepository = (
  repository: Pick<GitHubApiRepository, 'name' | 'description' | 'language' | 'topics' | 'archived'>
): RepositoryCategoryId => {
  const searchable = [
    repository.name,
    repository.description ?? '',
    repository.language ?? '',
    ...(repository.topics ?? [])
  ]
    .join(' ')
    .toLocaleLowerCase();

  if (repository.archived) {
    return 'archived-coursework';
  }

  if (
    includesAny(searchable, [
      'robot framework',
      'robotframework',
      'test automation',
      'testing',
      'test-suite',
      'test suite',
      'pytest',
      'selenium',
      'playwright',
      'quality assurance',
      'hmi test'
    ])
  ) {
    return 'testing-automation';
  }

  if (
    includesAny(searchable, [
      'high performance computing',
      'high-performance-computing',
      'hpc',
      'cuda',
      'openmp',
      'slurm',
      'memory bandwidth',
      'high bandwidth memory',
      'high-bandwidth-memory',
      'benchmark',
      'multi-gpu',
      'multigpu',
      'mpi'
    ])
  ) {
    return 'high-performance-computing';
  }

  if (
    includesAny(searchable, [
      'artificial intelligence',
      'machine learning',
      'deep learning',
      'large language model',
      'llm',
      'inference',
      'neural network',
      'pytorch',
      'tensorflow',
      'vllm'
    ])
  ) {
    return 'artificial-intelligence';
  }

  if (
    includesAny(searchable, [
      'embedded',
      'microcontroller',
      'firmware',
      'instrument',
      'laboratory',
      'pyvisa',
      'rs-485',
      'rs485',
      'serial communication',
      'hardware'
    ])
  ) {
    return 'embedded-laboratory-systems';
  }

  if (
    includesAny(searchable, [
      'systems programming',
      'networking',
      'network',
      'socket',
      'tcp/ip',
      'tcp',
      'linux kernel',
      'operating system',
      'distributed system'
    ])
  ) {
    return 'systems-networking';
  }

  if (
    includesAny(searchable, [
      'thesis',
      'university',
      'academic',
      'coursework',
      'assignment',
      'computer science',
      'fsm2suites'
    ])
  ) {
    return 'academic-work';
  }

  if (
    includesAny(searchable, [
      'developer tool',
      'devtool',
      'command line',
      'command-line',
      'cli',
      'library',
      'plugin',
      'extension',
      'template',
      'generator'
    ])
  ) {
    return 'developer-tools';
  }

  return 'personal-projects';
};

export const getRepositoryCategoryLabel = (category: string): string =>
  REPOSITORY_CATEGORIES.find((candidate) => candidate.id === category)?.label ??
  category
    .split('-')
    .map((part) => `${part.slice(0, 1).toLocaleUpperCase()}${part.slice(1)}`)
    .join(' ');
